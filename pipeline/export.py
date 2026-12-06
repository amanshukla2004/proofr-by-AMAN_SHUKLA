"""Export the database for the app (JSON) and for humans (CSV).

  export/startups.json    companies with their founders nested inside; each fact has a stable id
                          (p12.edu.0, p12.co.1, c5.round) so email drafts can cite the facts they used
  export/companies.csv    one row per company
  export/founders.csv     one row per founder, with the primary email, method, status and confidence
  export/stats.json       the numbers for the methodology doc
"""
import csv
import json
import re
from urllib.parse import quote, unquote, urlparse
from datetime import date
from pathlib import Path

from db import connect, jload
from find_emails import report

OUT = Path(__file__).parent / "export"
OUT.mkdir(exist_ok=True)
APP = Path(__file__).parent.parent / "src" / "data"
SHARED = Path(__file__).parent.parent / "shared"


ATS_HOSTS = ("lever.co", "greenhouse.io", "ashbyhq.com", "workable.com", "keka.com", "zohorecruit.com",
             "freshteam.com", "darwinbox.in", "notion.site", "ycombinator.com", "instahyre.com", "cutshort.io")


# a "domain" that is really a platform (the source listed a YouTube video or a Play Store page as the website):
# pattern emails on it would go to strangers at that platform, so such companies get no email guesses at all
PLATFORM_DOMAINS = {"youtube.com", "youtu.be", "play.google.com", "apps.apple.com", "google.com", "linkedin.com", "facebook.com",
                    "instagram.com", "twitter.com", "x.com", "medium.com", "github.com", "notion.site", "linktr.ee"}


# --- quality rules found by an independent audit (2026-12-06); each one is documented in project-context/07-mistakes.md ---

# not Indian startups (US company, hospital chain, 1996 listed directory business)
EXCLUDE_COMPANIES = {"Journeyfront", "Just Dial", "MOC Cancer Care & Research Centre"}

# Elevation's data gives the stage *Elevation invested at*, not today's. These are well-known scaled companies (hand-checked).
ESTABLISHED = {"Paytm", "Meesho", "MakeMyTrip", "Ixigo", "FirstCry", "XpressBees", "Swiggy", "Urban Company", "Acko",
               "NoBroker", "Spinny", "Unacademy", "ShareChat", "Toppr", "BookMyShow", "Wakefit", "Country Delight",
               "Treebo", "FarEye", "Tracxn", "Indiamart", "Rupeek", "Chaayos", "SUGAR Cosmetics", "Mintifi"}

HONORIFICS = {"dr", "dr.", "mr", "mr.", "ms", "ms.", "mrs", "mrs.", "prof", "prof.", "ca", "er", "er."}

# evidence that mentions a name without saying the founder studied / worked there
WEAK_EVIDENCE = re.compile(
    r"offers? from|students|working with|board of|innovators under|\blist\b|\(\s*\w+ of india\s*\)|founded by|now part of|"
    r"top scientists|backed by|funded by|customers|partnered|partners? with|clients|featured", re.I)

# individual facts the audit found wrong that no general rule catches: (founder full name, fact name)
BAD_FACTS = {("Snehanshu Gandhi", "Credit Suisse"), ("Nikhil Shah", "Amazon"), ("Vijay Shekhar Sharma", "NSUT Delhi"),
             ("Abhishek Humbad", "MIT"), ("Rachit Puri", "Stripe"), ("Rishi Laddha", "Zomato"), ("Dinesh Agarwal", "TCS"),
             ("Swapnil Daga", "Microsoft"), ("Apoorve Singhal", "Stanford"), ("Apoorve Singhal", "Adobe")}


def first_name_of(p):
    """First name without an honorific ("Dr. Abhijit Salvekar" -> "Abhijit")."""
    parts = [x for x in (p["full_name"] or "").split() if x.lower() not in HONORIFICS]
    fn = (p["first_name"] or "").strip()
    if not fn or fn.lower() in HONORIFICS:
        fn = parts[0] if parts else fn
    return fn


def keep_fact(fact, p, company_name):
    """Drop facts whose evidence doesn't support them, and Wikipedia facts from a page about someone else."""
    if (p["full_name"], fact.get("name")) in BAD_FACTS:
        return False
    if WEAK_EVIDENCE.search(fact.get("evidence") or ""):
        return False
    src = fact.get("source_url") or ""
    if "wikipedia.org/wiki/" in src:
        title = unquote(src.rsplit("/wiki/", 1)[1]).replace("_", " ").lower()
        names = [x.lower() for x in (p["full_name"] or "").split() if len(x) >= 3 and x.lower() not in HONORIFICS]
        if not (any(n in title for n in names) or company_name.lower() in title):
            return False  # e.g. a founder called "S G" picked up facts from the Neil Armstrong article
    return True


def https(url):
    """Normalise a LinkedIn URL from the source data, or None if it isn't really LinkedIn.
    Fixes what we saw: missing scheme, "htpp://", country subdomains (ae., uk.), tracking query strings."""
    url = (url or "").strip()
    if not url:
        return None
    url = re.sub(r"^[a-z]{3,6}:/+", "", url, flags=re.I)  # any scheme, including typos like "htpp://"
    u = urlparse("https://" + url)
    host = (u.hostname or "").lower()
    path = re.sub(r"^/mwlite/", "/", u.path)  # mobile-lite links
    if not (host == "linkedin.com" or host.endswith(".linkedin.com")) or not re.match(r"^/(in|pub|company|school)/[^/]+", path):
        return None  # e.g. instagram.com, or linkedin.com/feed/ (not a profile)
    return "https://www.linkedin.com" + path.rstrip("/") + "/"


def clean_careers(url, domain):
    """Keep a careers link only if it is on the company's own site (not a blog post) or a known job board."""
    if not url or domain in PLATFORM_DOMAINS:
        return None
    try:
        u = urlparse(url)
    except ValueError:
        return None
    host = (u.hostname or "").lower()
    own = domain and (host == domain or host.endswith("." + domain))
    if own and "/blog" not in u.path.lower():
        return url.split("?utm_")[0].split("&utm_")[0]
    if any(host == h or host.endswith("." + h) for h in ATS_HOSTS):
        return url
    return None


def main():
    con = connect()
    companies = con.execute("SELECT * FROM companies WHERE want_score > 0 ORDER BY want_score DESC, name").fetchall()
    out, frows = [], []
    for c in companies:
        # platform "domains" merged unrelated companies at collection time (e.g. 4 Elevation companies on youtu.be): drop them
        if c["domain"] in PLATFORM_DOMAINS or c["name"] in EXCLUDE_COMPANIES:
            continue
        people = con.execute("SELECT * FROM people WHERE company_id=? ORDER BY id", (c["id"],)).fetchall()
        if not people:
            continue
        founders = []
        for p in people:
            em = None if c["domain"] in PLATFORM_DOMAINS else                 con.execute("SELECT * FROM emails WHERE person_id=? AND is_primary=1", (p["id"],)).fetchone()
            edu = [{"id": f"p{p['id']}.edu.{i}", **e} for i, e in enumerate(x for x in jload(p["education"]) if keep_fact(x, p, c["name"]))]
            pco = [{"id": f"p{p['id']}.co.{i}", **e} for i, e in enumerate(x for x in jload(p["past_companies"]) if keep_fact(x, p, c["name"]))]
            fn = first_name_of(p)
            if em and em["email"].split("@")[0].lower() in HONORIFICS:
                em = None  # "dr@polymerize.io": the name parser took the title as the first name
            f = {
                "id": f"p{p['id']}", "name": p["full_name"], "first_name": fn,
                "last_name": p["last_name"], "title": p["title"], "bio": p["bio"],
                "education": edu, "past_companies": pco,
                "linkedin_url": https(p["linkedin_url"]),
                # no profile found: a LinkedIn *search* link, labelled as such in the UI (never a guessed profile URL)
                "linkedin_search_url": None if https(p["linkedin_url"]) else
                    "https://www.linkedin.com/search/results/people/?keywords=" + quote(f"{p['full_name']} {c['name']}"),
                "twitter_url": p["twitter_url"], "source_url": p["source_url"],
                "email": None if not em else {
                    "address": em["email"], "method": em["method"], "status": em["smtp_status"],
                    "confidence": em["confidence"], "source_url": em["source_url"], "checked_at": em["checked_at"]},
            }
            founders.append(f)
            frows.append({"company": c["name"], "domain": c["domain"], "founder": p["full_name"], "title": p["title"],
                          "education": "; ".join(e["name"] for e in edu),
                          "past_companies": "; ".join(e["name"] for e in pco),
                          "email": em["email"] if em else "", "email_method": em["method"] if em else "",
                          "email_status": em["smtp_status"] if em else "",
                          "email_confidence": em["confidence"] if em else "",
                          "linkedin_url": p["linkedin_url"] or "", "source_url": p["source_url"]})
        out.append({
            "id": f"c{c['id']}", "name": c["name"], "domain": c["domain"],
            "website": None if "youtube.com" in (c["website"] or "") else c["website"],
            "logo_url": c["logo_url"], "one_liner": c["one_liner"], "description": c["description"],
            "sectors": jload(c["sectors"]), "tags": jload(c["tags"]), "hq_city": c["hq_city"],
            "founded_year": c["founded_year"], "stage": "growth" if c["name"] in ESTABLISHED else c["stage"], "accelerator": c["accelerator"],
            "investors": jload(c["investors"]), "team_size": c["team_size"], "team_size_band": c["team_size_band"],
            "is_hiring": bool(c["is_hiring"]) and not (c["hiring_source"] == "careers_page" and not clean_careers(c["careers_url"], c["domain"])),
            "careers_url": clean_careers(c["careers_url"], c["domain"]), "github_org": c["github_org"],
            "linkedin_url": https(c["linkedin_url"]),
            "linkedin_search_url": None if https(c["linkedin_url"]) else
                "https://www.linkedin.com/search/results/companies/?keywords=" + quote(c["name"]),
            "twitter_url": c["twitter_url"],
            "email_pattern": c["email_pattern"], "mx_provider": c["mx_provider"],
            "is_catch_all": None if c["is_catch_all"] is None else bool(c["is_catch_all"]),
            "want_score": c["want_score"], "want_reasons": jload(c["want_reasons"]),
            "sources": jload(c["sources"]), "source_urls": jload(c["source_urls"]),
            "founders": founders,
        })

    # one mailbox, one person: if two founders got the same address (e.g. Avinash Anand's {f}{last} guess "aanand@"
    # hit Aanand Srinivas's real mailbox), keep it only for the founder whose first name is the mailbox name
    by_addr = {}
    for c in out:
        for f in c["founders"]:
            if f["email"]:
                by_addr.setdefault(f["email"]["address"].lower(), []).append(f)
    for addr, fs in by_addr.items():
        if len(fs) < 2:
            continue
        local = addr.split("@")[0]
        owner = next((f for f in fs if (f["first_name"] or "").lower() == local), fs[0])
        for f in fs:
            if f is not owner:
                f["email"] = None
    frows = [r for r in frows if r["company"] not in EXCLUDE_COMPANIES]

    payload = {"generated": date.today().isoformat(), "count": len(out), "companies": out}
    (OUT / "startups.json").write_text(json.dumps(payload, ensure_ascii=False, indent=1), encoding="utf-8")

    ccols = ["name", "domain", "one_liner", "sectors", "hq_city", "founded_year", "stage", "accelerator",
             "investors", "team_size_band", "is_hiring", "careers_url", "github_org", "mx_provider",
             "email_pattern", "is_catch_all", "want_score", "want_reasons", "sources"]
    with open(OUT / "companies.csv", "w", newline="", encoding="utf-8-sig") as fh:
        w = csv.DictWriter(fh, ccols)
        w.writeheader()
        for c in out:
            w.writerow({k: "; ".join(map(str, c[k])) if isinstance(c[k], list) else c[k] for k in ccols})
    with open(OUT / "founders.csv", "w", newline="", encoding="utf-8-sig") as fh:
        w = csv.DictWriter(fh, list(frows[0].keys()))
        w.writeheader()
        w.writerows(frows)

    stats = report(con)
    stats.update({
        "companies_exported": len(out),
        "founders_exported": len(frows),
        "founders_with_education": sum(1 for c in out for f in c["founders"] if f["education"]),
        "founders_with_past_companies": sum(1 for c in out for f in c["founders"] if f["past_companies"]),
        "companies_hiring": sum(1 for c in out if c["is_hiring"]),
        "by_source": {s: sum(1 for c in out if s in c["sources"]) for s in ("yc", "elevation")},
        "in_both_sources": sum(1 for c in out if {"yc", "elevation"} <= set(c["sources"])),
        "founders_with_linkedin": sum(1 for c in out for f in c["founders"] if f["linkedin_url"]),
        "companies_with_linkedin": sum(1 for c in out if c["linkedin_url"]),
    })
    (OUT / "stats.json").write_text(json.dumps(stats, indent=1), encoding="utf-8")

    # --- app copy: slim (no raw tags, description capped) + headline stats ---
    by = {(r["method"], r["smtp_status"]): r["n"] for r in stats["by_method_status"]}
    verified = sum(n for (m, st), n in by.items() if st == "valid")
    published = sum(n for (m, st), n in by.items() if m == "published")
    slim = []
    for c in out:
        c2 = {k: v for k, v in c.items() if k not in ("tags",)}
        if c2.get("description") and len(c2["description"]) > 700:
            c2["description"] = c2["description"][:700].rsplit(" ", 1)[0] + "…"
        slim.append(c2)
    ems = [f["email"] for c in out for f in c["founders"]]
    app_payload = {
        "generated": payload["generated"],
        "stats": {
            "companies": len(out), "founders": len(frows),
            "emails": sum(1 for e in ems if e), "verified": sum(1 for e in ems if e and e["status"] == "valid"),
            "published": sum(1 for e in ems if e and e["method"] == "published"),
            "confirmed": sum(1 for e in ems if e and (e["status"] == "valid" or e["method"] == "published")),
            "likely": sum(1 for e in ems if e and e["status"] == "catch_all" and e["method"] != "published"),
            "hiring": stats["companies_hiring"], "linkedin": stats["founders_with_linkedin"],
            "with_education": stats["founders_with_education"], "sources": ["YC (India)", "Elevation Capital"],
        },
        "companies": slim,
    }
    APP.mkdir(parents=True, exist_ok=True)
    (APP / "startups.json").write_text(json.dumps(app_payload, ensure_ascii=False), encoding="utf-8")

    # --- name variants for the app + API (one source of truth with the pipeline) ---
    from aliases import COMPANIES, INSTITUTIONS
    SHARED.mkdir(parents=True, exist_ok=True)
    header = "// GENERATED by pipeline/export.py from pipeline/aliases.py. Do not edit by hand.\n"
    body = json.dumps({"institution": INSTITUTIONS, "company": COMPANIES}, ensure_ascii=False)
    (SHARED / "aliases.ts").write_text(header + "export const ALIASES: { institution: Record<string, string[]>; "
                                       "company: Record<string, string[]> } = " + body + ";\n", encoding="utf-8")
    print(json.dumps(app_payload["stats"], indent=1))


if __name__ == "__main__":
    main()
