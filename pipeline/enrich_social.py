"""Fill missing LinkedIn (and X/Twitter) links from each company's own website.

We never fetch linkedin.com (its terms forbid scraping). We only read links that the
company publishes on its own site: the footer usually links the company page, and team or about
pages often link founders' /in/ profiles. A founder link is accepted only if the URL slug
contains the founder's first and last name.
"""
import re
import unicodedata
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urljoin

from bs4 import BeautifulSoup

from db import UA, connect, domain_of
from enrich_web import LINK_HINT, get_page, robots_for


def norm(s):
    s = unicodedata.normalize("NFKD", s or "").encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z]", "", s)


def clean(url):
    return url.split("?")[0].split("#")[0].rstrip("/")


def scan(job):
    c, people = job
    base = c["website"] if (c["website"] or "").startswith("http") else f"https://{c['domain']}"
    rp = robots_for(base)
    r, _ = get_page(base, rp)
    out = {"id": c["id"], "company_li": None, "company_x": None, "people": {}}
    if not r:
        return out
    pages, seen = [r], {r.url}
    soup = BeautifulSoup(r.text, "html.parser")
    for a in soup.find_all("a", href=True):
        u = urljoin(r.url, a["href"]).split("#")[0]
        if domain_of(u) and domain_of(u).endswith(c["domain"]) and LINK_HINT.search((a.get_text() or "") + u) \
                and u not in seen and len(seen) < 4:
            seen.add(u)
            p, _ = get_page(u, rp)
            if p:
                pages.append(p)
    for p in pages:
        for a in BeautifulSoup(p.text, "html.parser").find_all("a", href=True):
            h = a["href"]
            if "linkedin.com/company/" in h or "linkedin.com/school/" in h:
                out["company_li"] = out["company_li"] or clean(h)
            elif re.search(r"(twitter|x)\.com/[A-Za-z0-9_]+/?$", h) and "/intent" not in h and "/share" not in h:
                out["company_x"] = out["company_x"] or clean(h)
            elif "linkedin.com/in/" in h:
                slug = norm(clean(h).split("/in/")[-1])
                for person in people:
                    f, l = norm(person["first_name"]), norm(person["last_name"])
                    if f and l and f in slug and l in slug:
                        out["people"].setdefault(person["id"], clean(h))
    return out


def main():
    con = connect()
    jobs = []
    for c in con.execute("SELECT * FROM companies").fetchall():
        people = con.execute("""SELECT * FROM people WHERE company_id=?
                                AND (linkedin_url IS NULL OR linkedin_url='')""", (c["id"],)).fetchall()
        if not (c["linkedin_url"] or "").strip() or people:
            jobs.append((c, people))
    print(f"{len(jobs)} companies to scan")
    found_c = found_p = 0
    with ThreadPoolExecutor(6) as ex:
        for out in ex.map(scan, jobs):
            if out["company_li"]:
                n = con.execute("UPDATE companies SET linkedin_url=? WHERE id=? AND (linkedin_url IS NULL OR linkedin_url='')",
                                (out["company_li"], out["id"])).rowcount
                found_c += n
            if out["company_x"]:
                con.execute("UPDATE companies SET twitter_url=? WHERE id=? AND (twitter_url IS NULL OR twitter_url='')",
                            (out["company_x"], out["id"]))
            for pid, url in out["people"].items():
                found_p += con.execute("UPDATE people SET linkedin_url=? WHERE id=?", (url, pid)).rowcount
            con.commit()
    q = lambda s: con.execute(s).fetchone()[0]
    print(f"filled: {found_c} company LinkedIn, {found_p} founder LinkedIn")
    print("coverage: companies", q("SELECT count(*) FROM companies WHERE linkedin_url LIKE '%linkedin.com%'"), "/",
          q("SELECT count(*) FROM companies"), "| founders",
          q("SELECT count(*) FROM people WHERE linkedin_url LIKE '%linkedin.com%'"), "/", q("SELECT count(*) FROM people"))


if __name__ == "__main__":
    main()
