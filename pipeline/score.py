"""Assign sectors from the fixed list and compute the "would I want to work here" score.

The criteria were written down before any data was collected (see project-context/04-database.md):
  stage (early beats late), recent founding, team size 11-200, actively hiring, tech-heavy product,
  an open GitHub org, and whether we can actually reach a founder (a checked email).
Each point added stores a human-readable reason, so the UI and emails can explain the score.
"""
import json
import re

from db import RAW, connect, domain_of, jload

SECTORS = {
    "ai-ml": r"\b(ai|a\.i\.|artificial intelligence|machine learning|ml|generative|genai|llm|computer vision|nlp|deep learning)\b",
    "devtools": r"\b(developer tools?|devtools|api|apis|infrastructure|devops|open source|sdk|cloud|database|security|cybersecurity)\b",
    "fintech": r"\b(fintech|financial|finance|payments?|banking|lending|credit|insurance|insurtech|wealth|investing|crypto|neobank|nbfc|accounting|tax)\b",
    "saas-b2b": r"\b(b2b|saas|enterprise|sales|marketing|crm|productivity|workflow|analytics|hr tech|operations)\b",
    "ecommerce-d2c": r"\b(e-?commerce|d2c|retail|marketplace|consumer brands?|fashion|beauty|grocery|quick commerce)\b",
    "consumer-social": r"\b(consumer social|social network\w*|social media|community|creators?|dating|entertainment)\b",
    "edtech": r"\b(edtech|education|learning|upskilling|test prep|students?)\b",
    "healthtech": r"\b(health|healthcare|medical|healthtech|diagnostics|pharma|biotech|fitness|wellness|clinic)\b",
    "climate-energy": r"\b(climate|energy|ev|electric vehicles?|solar|clean ?tech|sustainab\w+|carbon)\b",
    "mobility-logistics": r"\b(logistics|supply chain|mobility|transport\w*|trucking|delivery|fleet|travel)\b",
    "gaming-media": r"\b(gaming|games?|esports|video|music|streaming)\b",
    "hrtech-careers": r"\b(recruit\w*|hiring|jobs?|talent|careers?|workforce|staffing|hr)\b",
    "deeptech-hardware": r"\b(hardware|robotics|semiconductors?|deep ?tech|drones?|space|manufacturing|iot)\b",
    "agritech": r"\b(agri\w*|farm\w*|food ?tech)\b",
    "web3": r"\b(web3|blockchain|defi|nft)\b",
}
SECTOR_RE = {k: re.compile(v, re.I) for k, v in SECTORS.items()}
TECH_HEAVY = {"ai-ml", "devtools", "fintech", "saas-b2b", "deeptech-hardware"}


def sectors_for(c):
    text = " ".join(jload(c["tags"])) + " " + (c["one_liner"] or "")
    found = [k for k, rx in SECTOR_RE.items() if rx.search(text)]
    return found[:4] or ["other"]


def main():
    con = connect()
    yc_all = json.loads((RAW / "yc_all.json").read_text(encoding="utf-8"))
    nonprofit = {domain_of(c.get("website")) for c in yc_all if c.get("nonprofit")}
    reach = {r[0] for r in con.execute(
        """SELECT DISTINCT p.company_id FROM emails e JOIN people p ON p.id=e.person_id
           WHERE e.is_primary=1 AND e.confidence >= 0.9""")}
    for c in con.execute("SELECT * FROM companies").fetchall():
        sec = sectors_for(c)
        score, why = 0, []
        st = (c["stage"] or "").lower()
        if st in ("seed", "early", "series-a"):
            score += 25; why.append("Early stage: high ownership, you'd shape the product")
        elif st == "growth":
            score += 15; why.append("Growth stage: proven product, scaling fast")
        elif st == "public":
            score += 5; why.append("Public company: stable, but less ownership")
        fy = c["founded_year"]
        if fy and fy >= 2019:
            score += 15; why.append(f"Young company (founded {fy})")
        elif fy and fy >= 2014:
            score += 8; why.append(f"Founded {fy}")
        band = c["team_size_band"]
        if band in ("11-50", "51-200"):
            score += 15; why.append(f"Team of {band}: small enough to matter, big enough to learn from")
        elif band in ("1-10", "201-500"):
            score += 8; why.append(f"Team of {band}")
        if c["is_hiring"]:
            score += 15; why.append("Actively hiring" + (" (careers page)" if c["careers_url"] else ""))
        tech = [s for s in sec if s in TECH_HEAVY]
        if tech:
            score += 15; why.append("Tech-heavy product: " + ", ".join(tech))
        else:
            score += 5
        if c["github_org"]:
            score += 5; why.append(f"Open GitHub org (github.com/{c['github_org']})")
        if c["id"] in reach:
            score += 10; why.append("A founder's email is checked and reachable")
        if c["domain"] in nonprofit:
            score = 0; why = ["Non-profit: excluded from recommendations"]
        con.execute("UPDATE companies SET sectors=?, want_score=?, want_reasons=? WHERE id=?",
                    (json.dumps(sec), score, json.dumps(why, ensure_ascii=False), c["id"]))
    con.commit()
    for r in con.execute("SELECT name, want_score, sectors FROM companies ORDER BY want_score DESC LIMIT 10"):
        print(f"  {r['want_score']:>3.0f}  {r['name']}  {r['sectors']}")
    from collections import Counter
    cnt = Counter(s for (x,) in con.execute("SELECT sectors FROM companies") for s in json.loads(x))
    print("sectors:", dict(cnt.most_common()))


if __name__ == "__main__":
    main()
