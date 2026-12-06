"""Find Wikipedia articles for founders and companies (free MediaWiki API, CC BY-SA text).

To avoid attaching the wrong page (namesakes), an article is accepted only when:
  - founder article: the title contains the founder's last name AND the text mentions the company name
  - company article: the text mentions a founder's last name or the company's domain
Accepted plain text is saved to raw/wiki/{p|c}_<id>.txt (URL on the first line) for enrich_text.py.
"""
import re
import sys

from db import RAW, connect, fetch

API = "https://en.wikipedia.org/w/api.php"
WIKI = RAW / "wiki"
WIKI.mkdir(exist_ok=True)


def api(params):
    """Call the API politely; back off and retry when it is rate-limited."""
    import time
    for attempt in range(5):
        r = fetch(API, delay=2.0, params={**params, "format": "json"})
        if r.status_code == 200 and r.headers.get("content-type", "").startswith("application/json"):
            return r.json()
        # honour Retry-After from Wikimedia's rate limiter
        time.sleep(int(r.headers.get("retry-after") or 10 * (attempt + 1)) + 1)
    raise RuntimeError(f"wikipedia api failed: {r.status_code}")


def search(q, n=3):
    j = api({"action": "query", "list": "search", "srsearch": q, "srlimit": n})
    return [h["title"] for h in j.get("query", {}).get("search", [])]


def extract(title):
    j = api({"action": "query", "prop": "extracts", "explaintext": 1, "redirects": 1, "titles": title})
    pages = j.get("query", {}).get("pages", {})
    for p in pages.values():
        return p.get("title"), p.get("extract") or ""
    return None, ""


def url_of(title):
    return "https://en.wikipedia.org/wiki/" + title.replace(" ", "_")


def main(limit=None):
    con = connect()
    companies = con.execute("SELECT * FROM companies ORDER BY id").fetchall()
    if limit:
        companies = companies[:limit]
    np = nc = 0
    for c in companies:
        people = con.execute("SELECT * FROM people WHERE company_id=?", (c["id"],)).fetchall()
        cname = c["name"].strip()
        stem = c["domain"].split(".")[0]
        # company article
        if not (WIKI / f"c_{c['id']}.txt").exists():
            try:
                for t in search(f'"{cname}" company India', 2):
                    title, txt = extract(t)
                    low = txt.lower()
                    if not txt or cname.lower() not in (title or "").lower() + low[:500]:
                        continue
                    if stem in low or any(p["last_name"] and p["last_name"].lower() in low for p in people):
                        (WIKI / f"c_{c['id']}.txt").write_text(url_of(title) + "\n" + txt, encoding="utf-8")
                        nc += 1
                        break
            except Exception as e:
                print("company err", cname, e)
        # founder articles: only where one plausibly exists (bigger or later-stage companies,
        # or the company itself has an article). This saves hundreds of pointless API calls.
        notable = (WIKI / f"c_{c['id']}.txt").exists() or (c["team_size"] or 0) >= 100             or (c["stage"] or "") in ("growth", "public")
        for p in (people if notable else []):
            if not p["last_name"] or (WIKI / f"p_{p['id']}.txt").exists():
                continue
            try:
                for t in search(f'"{p["full_name"]}" {cname}', 2):
                    if p["last_name"].lower() not in t.lower():
                        continue
                    title, txt = extract(t)
                    if txt and re.search(re.escape(cname), txt, re.I):
                        (WIKI / f"p_{p['id']}.txt").write_text(url_of(title) + "\n" + txt, encoding="utf-8")
                        np += 1
                        break
            except Exception as e:
                print("person err", p["full_name"], e)
    print(f"wikipedia: {nc} company articles, {np} founder articles")


if __name__ == "__main__":
    main(int(sys.argv[1]) if len(sys.argv) > 1 else None)
