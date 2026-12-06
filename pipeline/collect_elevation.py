"""Collect Elevation Capital's India portfolio (public page; robots.txt has no disallow rules).

The /portfolio page embeds its data as Next.js __NEXT_DATA__ JSON: companies, stage, sector,
founders (with LinkedIn links) and a bio. One request, cached in raw/vc/elevation.html.
"""
import json
import re

from db import RAW, connect, domain_of, fetch, jmerge, split_name

URL = "https://www.elevationcapital.com/portfolio"
STAGE = {"seed": "seed", "series-a": "series-a", "growth-stage": "growth", "public": "public"}


def text_of(block):
    out = []
    for b in (block or {}).get("text") or []:
        for ch in b.get("children") or []:
            out.append(ch.get("text") or "")
    return " ".join(out).replace("�", "'").strip()


def main():
    cache = RAW / "vc" / "elevation.html"
    if not cache.exists():
        cache.parent.mkdir(exist_ok=True)
        cache.write_text(fetch(URL).text, encoding="utf-8")
    s = cache.read_text(encoding="utf-8")
    data = json.loads(re.search(r'<script id="__NEXT_DATA__"[^>]*>(.*?)</script>', s, re.S).group(1))
    slices = data["props"]["pageProps"]["data"]["page"]["slices"]
    items = next(sl["portfolios"] for sl in slices if sl.get("portfolios"))

    con = connect()
    nc = npl = 0
    for p in items:
        site = None
        for l in p.get("links") or []:
            for c in l.get("cta_link") or []:
                if c.get("url", "").startswith("http"):
                    site = c["url"].strip()
        dom = domain_of(site)
        if not dom:
            continue
        social = {s_["title"].lower(): s_["url"] for s_ in p.get("socialLinks") or [] if s_.get("url")}
        bio = text_of(p.get("bio"))
        yr = re.search(r"\b(?:Founded|founded|started)\s+in\s+(20\d\d|19\d\d)", bio)
        stage = STAGE.get(((p.get("stageType") or {}).get("slug")) or "", None)
        tags = [t["title"] for t in p.get("tags") or []]
        src = f"https://www.elevationcapital.com/portfolio/{p.get('slug')}"
        con.execute(
            """INSERT INTO companies (name, domain, website, one_liner, description, tags, founded_year,
                 stage, investors, linkedin_url, twitter_url, sources, source_urls)
               VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)
               ON CONFLICT(domain) DO UPDATE SET
                 one_liner=COALESCE(companies.one_liner, excluded.one_liner),
                 description=COALESCE(companies.description, excluded.description),
                 founded_year=COALESCE(companies.founded_year, excluded.founded_year),
                 stage=COALESCE(excluded.stage, companies.stage),
                 updated_at=CURRENT_TIMESTAMP""",
            (p["title"].strip(), dom, site, (p.get("short_description") or "").strip() or None, bio or None,
             json.dumps(tags), int(yr.group(1)) if yr else None, stage, json.dumps(["Elevation Capital"]),
             social.get("linkedin"), social.get("twitter"), json.dumps(["elevation"]), json.dumps([src])),
        )
        row = con.execute("SELECT * FROM companies WHERE domain=?", (dom,)).fetchone()
        con.execute(
            "UPDATE companies SET sources=?, source_urls=?, investors=?, tags=? WHERE id=?",
            (jmerge(row["sources"], ["elevation"]), jmerge(row["source_urls"], [src]),
             jmerge(row["investors"], ["Elevation Capital"]), jmerge(row["tags"], tags), row["id"]),
        )
        nc += 1
        founders = p.get("founders") or []
        if isinstance(founders, str):  # one record stores founders as newline-separated text
            founders = [{"title": n} for n in founders.splitlines()]
        for f in founders:
            name = (f.get("title") or "").strip()
            if not name:
                continue
            li = next((l["url"] for l in f.get("link") or [] if "linkedin" in (l.get("url") or "")), None)
            first, last = split_name(name)
            con.execute(
                """INSERT INTO people (company_id, full_name, first_name, last_name, title, bio, linkedin_url, source_url)
                   VALUES (?,?,?,?,?,?,?,?)
                   ON CONFLICT(company_id, full_name) DO UPDATE SET
                     linkedin_url=COALESCE(people.linkedin_url, excluded.linkedin_url)""",
                (row["id"], name, first, last, "Founder", None, li, src),
            )
            npl += 1
        con.commit()
    print(f"Elevation: {nc} companies, {npl} founders")


if __name__ == "__main__":
    main()
