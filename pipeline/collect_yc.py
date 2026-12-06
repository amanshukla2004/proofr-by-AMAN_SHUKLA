"""Collect Indian YC startups and their founders.

Sources:
  1. yc-oss open dataset (https://yc-oss.github.io/api/companies/all.json): the company list.
  2. Public YC company pages (ycombinator.com/companies/<slug>): founders.
     robots.txt allows /companies/<slug>; it only disallows /companies?*.
     Fetched at about 1 request every 2 s and cached in raw/yc/.
"""
import html
import json
import re
import sys

from db import RAW, connect, domain_of, fetch, jmerge, size_band, split_name

YC_ALL = "https://yc-oss.github.io/api/companies/all.json"
CACHE = RAW / "yc"
CACHE.mkdir(exist_ok=True)


def is_india(c):
    regs = c.get("regions") or []
    return "India" in regs or "India" in (c.get("all_locations") or "")


def batch_short(b):
    # "Winter 2021" -> "YC W21"
    if not b:
        return None
    m = re.match(r"(Winter|Summer|Spring|Fall|X)\w*\s+(\d{4})", b)
    if not m:
        return f"YC {b}"
    return f"YC {m.group(1)[0]}{m.group(2)[2:]}"


def company_page(slug):
    path = CACHE / f"{slug}.json"
    if path.exists():
        return json.loads(path.read_text(encoding="utf-8"))
    r = fetch(f"https://www.ycombinator.com/companies/{slug}", delay=2.0)
    if r.status_code != 200:
        return None
    m = re.search(r'data-page="([^"]+)"', r.text)
    if not m:
        return None
    comp = json.loads(html.unescape(m.group(1)))["props"]["company"]
    for f in comp.get("founders") or []:
        f.pop("avatar_thumb_url", None)  # signed URLs expire; don't keep them
    path.write_text(json.dumps(comp, ensure_ascii=False), encoding="utf-8")
    return comp


def main(limit=None):
    raw_all = RAW / "yc_all.json"
    if not raw_all.exists():
        raw_all.write_bytes(fetch(YC_ALL).content)
    allc = json.loads(raw_all.read_text(encoding="utf-8"))
    india = [c for c in allc if is_india(c) and c.get("status") == "Active"]
    print(f"YC: {len(india)} active companies with an India presence")
    if limit:
        india = india[:limit]

    con = connect()
    n_people = 0
    for i, c in enumerate(india, 1):
        dom = domain_of(c.get("website"))
        if not dom:
            continue
        page = company_page(c["slug"]) or {}
        src = c["url"]
        con.execute(
            """INSERT INTO companies (name, domain, website, logo_url, one_liner, description,
                 tags, hq_city, founded_year, stage, accelerator, team_size, team_size_band,
                 linkedin_url, twitter_url, github_org, is_hiring, hiring_source, sources, source_urls)
               VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
               ON CONFLICT(domain) DO UPDATE SET
                 one_liner=COALESCE(companies.one_liner, excluded.one_liner),
                 description=COALESCE(companies.description, excluded.description),
                 accelerator=excluded.accelerator, team_size=excluded.team_size,
                 team_size_band=excluded.team_size_band, is_hiring=excluded.is_hiring,
                 updated_at=CURRENT_TIMESTAMP""",
            (
                c["name"], dom, c.get("website"), c.get("small_logo_thumb_url"),
                c.get("one_liner"), c.get("long_description"),
                json.dumps((c.get("tags") or []) + (c.get("industries") or []), ensure_ascii=False),
                page.get("city") or (c.get("all_locations") or "").split(",")[0] or None,
                page.get("year_founded"), (c.get("stage") or "").lower() or None,
                batch_short(c.get("batch")), c.get("team_size"), size_band(c.get("team_size")),
                page.get("linkedin_url"), page.get("twitter_url"),
                (page.get("github_url") or "").rstrip("/").split("/")[-1] or None,
                1 if c.get("isHiring") else 0, "yc_directory" if c.get("isHiring") else None,
                json.dumps(["yc"]), json.dumps([src]),
            ),
        )
        cid = con.execute("SELECT id, sources, source_urls FROM companies WHERE domain=?", (dom,)).fetchone()
        con.execute("UPDATE companies SET sources=?, source_urls=? WHERE id=?",
                    (jmerge(cid["sources"], ["yc"]), jmerge(cid["source_urls"], [src]), cid["id"]))

        for f in page.get("founders") or []:
            if not f.get("full_name"):
                continue
            first, last = split_name(f["full_name"])
            con.execute(
                """INSERT INTO people (company_id, full_name, first_name, last_name, title, bio,
                     linkedin_url, twitter_url, source_url)
                   VALUES (?,?,?,?,?,?,?,?,?)
                   ON CONFLICT(company_id, full_name) DO UPDATE SET
                     title=excluded.title, bio=COALESCE(excluded.bio, people.bio)""",
                (cid["id"], f["full_name"].strip(), first, last, f.get("title"),
                 f.get("founder_bio"), f.get("linkedin_url"), f.get("twitter_url"), src),
            )
            n_people += 1
        con.commit()
        if i % 20 == 0:
            print(f"  {i}/{len(india)} companies, {n_people} founders")
    print(f"done: {len(india)} companies, {n_people} founders")


if __name__ == "__main__":
    main(int(sys.argv[1]) if len(sys.argv) > 1 else None)
