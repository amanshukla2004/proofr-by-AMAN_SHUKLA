"""Enrich each company from its own website and DNS.

For each company domain:
  - MX lookup: which provider handles mail (google / microsoft / zoho / other / none)
  - homepage plus up to 4 linked pages (about / team / careers / contact), only where robots.txt allows
      * published emails at the company domain (mailto links and plain-text addresses)
      * careers URL, GitHub org
      * page text saved to raw/site/<domain>.txt for enrich_text.py
Runs 8 domains in parallel, with at most one request every 1.5 s per host.
"""
import json
import re
import sys
import urllib.robotparser
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urljoin, urlparse

import dns.resolver
from bs4 import BeautifulSoup

from db import RAW, UA, connect, domain_of, fetch

SITE = RAW / "site"
SITE.mkdir(exist_ok=True)
LINK_HINT = re.compile(r"about|team|founder|people|leadership|story|career|jobs|join|contact|company", re.I)
EMAIL_RE = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
GENERIC = re.compile(r"^(info|hello|hi|contact|support|help|care|sales|team|admin|careers?|jobs|hr|hiring|"
                     r"press|media|partners?|privacy|legal|grievance|grievances|feedback|business|marketing|"
                     r"enquir(y|ies)|queries|noreply|no-reply|security|abuse|compliance|nodal|ops|billing|"
                     r"accounts|finance|investors?|ir|dpo|cs|customercare|customer\.?care|office|founders?)$", re.I)


def mx_provider(domain):
    try:
        recs = sorted(dns.resolver.resolve(domain, "MX", lifetime=8), key=lambda r: r.preference)
    except Exception:
        return "none", None
    host = recs[0].exchange.to_text().rstrip(".").lower()
    if "google" in host or "googlemail" in host:
        prov = "google"
    elif "outlook" in host or "protection.outlook" in host:
        prov = "microsoft"
    elif "zoho" in host:
        prov = "zoho"
    else:
        prov = "other"
    return prov, host


def robots_for(base):
    rp = urllib.robotparser.RobotFileParser()
    try:
        r = fetch(urljoin(base, "/robots.txt"), delay=0.5, timeout=10)
        rp.parse(r.text.splitlines() if r.status_code == 200 else [])
    except Exception:
        rp.parse([])
    return rp


def get_page(url, rp):
    if not rp.can_fetch(UA, url):
        return None, "robots"
    try:
        r = fetch(url, delay=1.5, timeout=15)
    except Exception as e:
        return None, type(e).__name__
    if r.status_code != 200 or "html" not in r.headers.get("content-type", ""):
        return None, str(r.status_code)
    return r, None


def visible_text(soup):
    for t in soup(["script", "style", "noscript", "svg"]):
        t.decompose()
    lines = [l.strip() for l in soup.get_text("\n").splitlines()]
    return "\n".join(l for l in lines if len(l) > 2)


def crawl(row):
    cid, domain, website = row["id"], row["domain"], row["website"]
    out = {"id": cid, "domain": domain, "emails": {}, "careers": None, "github": None, "pages": [], "err": None}
    out["mx"], out["mx_host"] = mx_provider(domain)
    base = website if website and website.startswith("http") else f"https://{domain}"
    rp = robots_for(base)
    r, err = get_page(base, rp)
    if not r:
        out["err"] = err
        return out
    base = r.url
    queue, seen, texts = [(base, r)], {base}, []
    soup = BeautifulSoup(r.text, "html.parser")
    for a in soup.find_all("a", href=True):
        u = urljoin(base, a["href"]).split("#")[0]
        label = (a.get_text() or "") + " " + u
        if domain_of(u) and domain_of(u).endswith(domain) and LINK_HINT.search(label) and u not in seen and len(queue) < 5:
            seen.add(u)
            queue.append((u, None))
    for url, resp in queue:
        if resp is None:
            resp, _ = get_page(url, rp)
            if not resp:
                continue
        s = BeautifulSoup(resp.text, "html.parser")
        for a in s.find_all("a", href=True):
            h = a["href"]
            if h.startswith("mailto:"):
                e = h[7:].split("?")[0].strip().lower()
                out["emails"].setdefault(e, url)
            elif "github.com/" in h and not out["github"]:
                parts = urlparse(h).path.strip("/").split("/")
                if parts and parts[0] and parts[0] not in ("features", "about", "orgs", "sponsors"):
                    out["github"] = parts[0]
            elif re.search(r"career|jobs|join-us|joinus|work-with-us", h, re.I) and not out["careers"]:
                out["careers"] = urljoin(url, h)
        txt = visible_text(s)
        for e in EMAIL_RE.findall(txt):
            out["emails"].setdefault(e.lower().rstrip("."), url)
        texts.append(f"### {url}\n{txt[:20000]}")
        out["pages"].append(url)
    # only addresses at the company's own domain
    out["emails"] = {e: u for e, u in out["emails"].items() if e.split("@")[-1].endswith(domain)}
    (SITE / f"{domain}.txt").write_text("\n\n".join(texts), encoding="utf-8")
    return out


def main(limit=None):
    con = connect()
    con.execute("""CREATE TABLE IF NOT EXISTS site_emails (
        company_id INTEGER, email TEXT, source_url TEXT, is_generic INTEGER, UNIQUE(company_id, email))""")
    rows = con.execute("SELECT id, domain, website FROM companies ORDER BY id").fetchall()
    if limit:
        rows = rows[:limit]
    done = 0
    with ThreadPoolExecutor(8) as ex:
        for out in ex.map(crawl, rows):
            done += 1
            con.execute("UPDATE companies SET mx_provider=?, careers_url=COALESCE(careers_url, ?), "
                        "github_org=COALESCE(github_org, ?), updated_at=CURRENT_TIMESTAMP WHERE id=?",
                        (out["mx"], out["careers"], out["github"], out["id"]))
            if out["careers"]:
                con.execute("UPDATE companies SET is_hiring=1, hiring_source=COALESCE(hiring_source,'careers_page') "
                            "WHERE id=? AND (is_hiring IS NULL OR is_hiring=0)", (out["id"],))
            for e, u in out["emails"].items():
                local = e.split("@")[0]
                con.execute("INSERT OR IGNORE INTO site_emails VALUES (?,?,?,?)",
                            (out["id"], e, u, 1 if GENERIC.match(local) else 0))
            con.commit()
            if done % 25 == 0:
                print(f"  {done}/{len(rows)}", flush=True)
    print("done")
    print(json.dumps({k: con.execute(q).fetchone()[0] for k, q in {
        "companies": "SELECT count(*) FROM companies",
        "mx_none": "SELECT count(*) FROM companies WHERE mx_provider='none'",
        "mx_google": "SELECT count(*) FROM companies WHERE mx_provider='google'",
        "mx_microsoft": "SELECT count(*) FROM companies WHERE mx_provider='microsoft'",
        "with_careers": "SELECT count(*) FROM companies WHERE careers_url IS NOT NULL",
        "with_github": "SELECT count(*) FROM companies WHERE github_org IS NOT NULL",
        "site_emails": "SELECT count(*) FROM site_emails",
        "personal_site_emails": "SELECT count(*) FROM site_emails WHERE is_generic=0",
    }.items()}, indent=1))


if __name__ == "__main__":
    main(int(sys.argv[1]) if len(sys.argv) > 1 else None)
