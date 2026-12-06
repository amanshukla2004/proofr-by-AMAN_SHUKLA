"""Find and check founder emails. No email is ever sent.

For each founder, in order:
  1. Published: a personal address on the company's own site whose local part fits the founder's name.
  2. Pattern guesses: {first}@, {first}.{last}@, {first}{last}@, {f}{last}@, ... A pattern already learned
     for the company (from a published or checked address) is tried first.
  3. SMTP check per domain over one connection: EHLO, MAIL FROM:<>, RCPT TO:<candidate>, QUIT.
     First a random address is tried. If the server accepts it, the domain is catch-all and
     "accepted" proves nothing. Guessing stops at the first address the server confirms.
Rate: one connection per domain, about 1 s between RCPTs, 4 domains in parallel.
"""
import json
import random
import re
import smtplib
import socket
import string
import sys
import time
import unicodedata
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone

import dns.resolver

from db import connect

PATTERNS = ["{first}", "{first}.{last}", "{first}{last}", "{f}{last}", "{f}.{last}",
            "{first}_{last}", "{last}", "{first}{l}", "{last}.{first}"]
HELO = socket.getfqdn() or "localhost"


def norm(s):
    s = unicodedata.normalize("NFKD", s or "").encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z]", "", s)


def render(pattern, first, last):
    if "{last}" in pattern or "{l}" in pattern:
        if not last:
            return None
    if len(first) < 2:
        return None
    return pattern.format(first=first, last=last or "", f=first[:1], l=(last or "")[:1])


def pattern_of(local, first, last):
    for p in PATTERNS:
        if render(p, first, last) == local:
            return p
    return None


def mx_host(domain):
    try:
        recs = sorted(dns.resolver.resolve(domain, "MX", lifetime=8), key=lambda r: r.preference)
        return recs[0].exchange.to_text().rstrip(".")
    except Exception:
        return None


class Prober:
    """One SMTP conversation with a domain's mail server."""

    def __init__(self, host):
        self.s = smtplib.SMTP(host, 25, timeout=20)
        self.s.ehlo(HELO)
        code, msg = self.s.mail("<>")
        if code >= 400:
            raise smtplib.SMTPException(f"MAIL FROM refused {code} {msg!r}")
        self.n = 0

    def rcpt(self, addr):
        self.n += 1
        if self.n > 1:
            time.sleep(1.0)
        code, msg = self.s.rcpt(addr)
        return code, msg.decode(errors="ignore")[:200]

    def close(self):
        try:
            self.s.quit()
        except Exception:
            pass


def status_of(code, catch_all):
    if 200 <= code < 300:
        return "catch_all" if catch_all else "valid"
    if code in (550, 551, 553, 554) or 500 <= code < 600:
        return "invalid"
    return "unknown"  # 4xx: greylisting / rate limiting


def conf(method, status, mx_ok, pattern_known):
    if not mx_ok:
        return 0.05
    if method == "published":
        return 0.97 if status in ("valid", "catch_all", None, "unknown") else 0.3
    return {"valid": 0.92, "catch_all": 0.55 if pattern_known else 0.35,
            "unknown": 0.3, "invalid": 0.02}.get(status, 0.2)


def work_domain(args):
    company, people, site_emails = args
    domain = company["domain"]
    now = datetime.now(timezone.utc).isoformat(timespec="seconds")
    rows, learned, log = [], company["email_pattern"], []
    host = mx_host(domain)
    mx_ok = host is not None

    # 1. published, personal addresses on the company site
    published = {}
    for e in site_emails:
        local = e["email"].split("@")[0]
        for p in people:
            f, l = norm(p["first_name"]), norm(p["last_name"])
            pat = pattern_of(local, f, l) if f else None
            if pat:
                published[p["id"]] = (e["email"], e["source_url"], pat)
                learned = learned or pat

    # 2. candidate guesses per founder
    order = ([learned] if learned else []) + [p for p in PATTERNS if p != learned]
    cands = {}
    for p in people:
        f, l = norm(p["first_name"]), norm(p["last_name"])
        lst = []
        if p["id"] in published:
            lst.append((published[p["id"]][0], "published", published[p["id"]][2], published[p["id"]][1]))
        for pat in order:
            loc = render(pat, f, l)
            if loc:
                addr = f"{loc}@{domain}"
                if all(addr != x[0] for x in lst):
                    lst.append((addr, "pattern", pat, None))
        cands[p["id"]] = lst

    # 3. SMTP checks
    catch_all = None
    results = {}  # addr -> (status, code, msg)
    if mx_ok:
        prober = None
        try:
            prober = Prober(host)
            junk = "".join(random.choices(string.ascii_lowercase + string.digits, k=14)) + f"@{domain}"
            code, msg = prober.rcpt(junk)
            catch_all = 200 <= code < 300
            if 400 <= code < 500:
                catch_all = None
            for pid, lst in cands.items():
                for addr, method, pat, _src in lst:
                    if prober.n >= 14:  # cap probes per connection
                        break
                    code, msg = prober.rcpt(addr)
                    st = status_of(code, catch_all)
                    results[addr] = (st, code, msg)
                    if st == "valid":
                        learned = learned or pat
                        break
                    if st == "unknown" or catch_all:
                        break  # the server won't tell us more; don't keep probing
        except Exception as e:
            log.append(f"{domain}: smtp error {type(e).__name__}: {str(e)[:120]}")
        finally:
            if prober:
                prober.close()

    # 4. pick the best address per founder
    for p in people:
        best = None
        for addr, method, pat, src in cands[p["id"]]:
            st, code, msg = results.get(addr, (None, None, None))
            if method == "pattern" and st is None:
                continue  # never tested: don't store a bare guess
            c = conf(method, st, mx_ok, pattern_known=(learned == pat))
            row = dict(person_id=p["id"], email=addr, method=method, pattern_used=pat, source_url=src,
                       mx_ok=int(mx_ok), smtp_status=st, smtp_code=code, smtp_message=msg,
                       confidence=c, checked_at=now)
            rows.append(row)
            if st != "invalid" and (best is None or c > best["confidence"]):
                best = row
        if best:
            best["is_primary"] = 1
    return company["id"], domain, rows, learned, catch_all, log


def main(limit=None):
    con = connect()
    companies = con.execute("""SELECT c.* FROM companies c
        WHERE EXISTS (SELECT 1 FROM people p WHERE p.company_id=c.id) ORDER BY c.id""").fetchall()
    if limit:
        companies = companies[:limit]
    jobs = []
    for c in companies:
        people = con.execute("SELECT * FROM people WHERE company_id=?", (c["id"],)).fetchall()
        site = con.execute("SELECT * FROM site_emails WHERE company_id=? AND is_generic=0", (c["id"],)).fetchall()
        jobs.append((c, people, site))
    done = 0
    with ThreadPoolExecutor(4) as ex:
        for cid, domain, rows, learned, catch_all, log in ex.map(work_domain, jobs):
            done += 1
            for l in log:
                print(" ", l)
            for r in rows:
                con.execute("""INSERT INTO emails (person_id, email, method, pattern_used, source_url, mx_ok,
                        smtp_status, smtp_code, smtp_message, confidence, is_primary, checked_at)
                    VALUES (:person_id,:email,:method,:pattern_used,:source_url,:mx_ok,:smtp_status,:smtp_code,
                        :smtp_message,:confidence,:is_primary,:checked_at)
                    ON CONFLICT(person_id, email) DO UPDATE SET smtp_status=excluded.smtp_status,
                        smtp_code=excluded.smtp_code, smtp_message=excluded.smtp_message,
                        confidence=excluded.confidence, is_primary=excluded.is_primary,
                        checked_at=excluded.checked_at""", {"is_primary": 0, **r})
            con.execute("UPDATE companies SET email_pattern=?, is_catch_all=? WHERE id=?",
                        (learned, None if catch_all is None else int(catch_all), cid))
            con.commit()
            if done % 20 == 0:
                print(f"  {done}/{len(jobs)} domains", flush=True)
    print(json.dumps(report(con), indent=1))


def report(con):
    q = lambda s: con.execute(s).fetchone()[0]
    return {
        "founders": q("SELECT count(*) FROM people"),
        "founders_with_primary_email": q("SELECT count(DISTINCT person_id) FROM emails WHERE is_primary=1"),
        "by_method_status": [dict(r) for r in con.execute(
            """SELECT method, smtp_status, count(*) n FROM emails WHERE is_primary=1
               GROUP BY method, smtp_status ORDER BY n DESC""")],
        "catch_all_domains": q("SELECT count(*) FROM companies WHERE is_catch_all=1"),
        "verifiable_domains": q("SELECT count(*) FROM companies WHERE is_catch_all=0"),
        "learned_patterns": [dict(r) for r in con.execute(
            "SELECT email_pattern, count(*) n FROM companies WHERE email_pattern IS NOT NULL GROUP BY 1 ORDER BY n DESC")],
    }


if __name__ == "__main__":
    main(int(sys.argv[1]) if len(sys.argv) > 1 else None)
