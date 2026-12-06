"""Pull founders' education and past employers out of public text, keeping the evidence.

Text used:
  - each founder's own bio (YC founder_bio), which is assigned to that founder
  - company-level stories (YC long_description and founder Q&A answers, Elevation bio), split into sentences:
      * a sentence that names a founder by first name is assigned to that founder
      * a sentence about "the founders / alums / both / we" is assigned to every founder, marked scope=team
Every fact stores {name, scope, evidence (the sentence), source_url}, so an email can cite it truthfully.
"""
import json
import re

from aliases import alias_rows, compile_patterns
from db import RAW, connect, jload

PATTERNS = compile_patterns()
TEAM_WORDS = re.compile(r"\b(founders|co-?founders|alums|alumni|both|we|they|the team|team of)\b", re.I)
# A team-level sentence only counts if it reads like a background statement, not "we work with Google".
BACKGROUND = re.compile(
    r"(\bex-|\balums?\b|\balumni\b|\bgraduat|\bstudied\b|\bformer(ly)?\b|\bpreviously\b|\bprior to\b|"
    r"\bmet (at|in|while|during)\b|\bdrop-?outs?\b|\bbackground\b|\bbefore (starting|founding)\b|"
    r"\byears (at|in)\b|\bspent\b|\bworked\b|\bveterans?\b|\bfrom (IIT|IIM|BITS)\b)", re.I)
WORK_CONTEXT = re.compile(
    r"(\bex-|\bformer(ly)?\b|\bpreviously\b|\bprior to\b|\bworked\b|\bworking (at|with)\b|\balums?\b|"
    r"\balumni\b|\bled\b|\bheaded\b|\bspent\b|\byears (at|in)\b|\bwas (at|with)\b|\bwere (at|with)\b|"
    r"\bearly employee\b|\bfounding (team|member|engineer)\b|\bjoined\b|\bveterans?\b|\bcareer\b|"
    r"\bbefore (starting|founding)\b|\b(engineer|manager|director|head|VP|consultant|analyst|scientist)\s+(at|of)\b)", re.I)
SENT_SPLIT = re.compile(r"(?<=[.!?])\s+|\n+")


# Product names and investor / customer wording that look like employers but aren't.
PRODUCT_NAMES = re.compile(r"Google (Play|Cloud|Maps|Ads|Sheets|Workspace|Pay)|Play Store|App Store|Meta Ads|"
                           r"Facebook Ads|Amazon (Prime|Alexa)|Microsoft (Teams|Azure|Excel)|Apple Pay", re.I)
NOT_EMPLOYER_BEFORE = re.compile(r"(funded by|backed by|invest\w*|customers?|clients?|partner\w*|used by|"
                                 r"trusted by|integrat\w*|available on|listed on|acquired by|becom\w*|the next|"
                                 r"(folks|people|engineers|team members) who)[^.]{0,60}$", re.I)


def find(text):
    """Return [(canonical, type, start, end)], longest names first, without overlapping matches."""
    hits, taken = [], [m.span() for m in PRODUCT_NAMES.finditer(text)]
    for pat, canon, typ in PATTERNS:
        for m in pat.finditer(text):
            if any(m.start() < e and s < m.end() for s, e in taken):
                continue
            taken.append((m.start(), m.end()))
            hits.append((canon, typ, m.start(), m.end()))
    return hits


def yc_story(slug):
    p = RAW / "yc" / f"{slug}.json"
    if not p.exists():
        return ""
    page = json.loads(p.read_text(encoding="utf-8"))
    parts = []
    for qa in page.get("free_response_question_answers") or []:
        parts.append(qa.get("answer") or "")
    return "\n".join(parts)


def add(lst, item):
    key = (item["name"], item["scope"])
    if not any((x["name"], x["scope"]) == key for x in lst):
        lst.append(item)


def main():
    con = connect()
    # Every startup in our own database is also a possible past employer ("ex-Rupeek").
    # Case-sensitive, and only names of 4+ characters that aren't ordinary words.
    global PATTERNS
    known = {canon for _, canon, _ in PATTERNS}
    extra = []
    for (name,) in con.execute("SELECT name FROM companies"):
        name = name.strip()
        if len(name) >= 4 and name not in known and not name.islower() and " " not in name.strip(".") or \
                (len(name) >= 6 and " " in name and name not in known):
            extra.append((len(name), re.compile(r"(?<![\w-])" + re.escape(name) + r"(?![\w-])"), name, "company"))
    PATTERNS = sorted([(0, p, c, t) for p, c, t in PATTERNS] + extra, key=lambda x: -max(x[0], len(x[2])))
    PATTERNS = [(p, c, t) for _, p, c, t in PATTERNS]
    con.executemany("INSERT OR IGNORE INTO aliases (canonical, alias, type) VALUES (?,?,?)", list(alias_rows()))
    companies = con.execute("SELECT * FROM companies").fetchall()
    n_edu = n_co = 0
    for c in companies:
        people = con.execute("SELECT * FROM people WHERE company_id=?", (c["id"],)).fetchall()
        if not people:
            continue
        own = {c["name"].lower()}
        texts = []  # (text, source_url, kind): kind "site" is marketing copy, so it gets no team-level facts
        urls = jload(c["source_urls"])
        for u in urls:
            if "ycombinator.com/companies/" in u:
                texts.append((yc_story(u.rstrip("/").split("/")[-1]), u, "story"))
        texts.append((c["description"] or "", urls[0] if urls else None, "story"))
        # the company's own website (about / team pages), split per page
        site = RAW / "site" / f"{c['domain']}.txt"
        if site.exists():
            for block in site.read_text(encoding="utf-8").split("### ")[1:]:
                url, _, body = block.partition("\n")
                texts.append((body, url.strip(), "site"))
        # the company's Wikipedia article
        wc = RAW / "wiki" / f"c_{c['id']}.txt"
        if wc.exists():
            url, _, body = wc.read_text(encoding="utf-8").partition("\n")
            texts.append((body, url, "story"))

        facts = {p["id"]: {"education": [], "past_companies": []} for p in people}

        def record(pid, sentence, scope, src, span=None):
            """span=(a, b): only facts inside that part of the sentence belong to this founder."""
            nonlocal n_edu, n_co
            for canon, typ, a, b in find(sentence):
                if canon.lower() in own:
                    continue
                if span and not (span[0] <= a < span[1]):
                    continue
                if typ == "company" and NOT_EMPLOYER_BEFORE.search(sentence[:a]):
                    continue
                item = {"name": canon, "scope": scope, "evidence": sentence.strip()[:300], "source_url": src}
                if typ == "institution":
                    add(facts[pid]["education"], item)
                elif WORK_CONTEXT.search(sentence):
                    add(facts[pid]["past_companies"], item)

        # 1. the founder's own bio, and their own Wikipedia article (every sentence is about them)
        for p in people:
            if p["bio"]:
                for s in SENT_SPLIT.split(p["bio"]):
                    record(p["id"], s, "self", p["source_url"])
            wp = RAW / "wiki" / f"p_{p['id']}.txt"
            if wp.exists():
                url, _, body = wp.read_text(encoding="utf-8").partition("\n")
                body = body.split("\n== References")[0].split("\n== External links")[0]
                for s in SENT_SPLIT.split(body):
                    if len(s) >= 15:
                        record(p["id"], s, "self", url)
        # 2. company-level stories
        for text, src, kind in texts:
            for s in SENT_SPLIT.split(text or ""):
                if len(s) < 15:
                    continue
                # where each founder's first name appears in the sentence
                pos = []
                for p in people:
                    if p["first_name"] and len(p["first_name"]) > 1:
                        m = re.search(rf"\b{re.escape(p['first_name'])}\b", s)
                        if m:
                            pos.append((m.start(), p))
                pos.sort(key=lambda x: x[0])
                if len(pos) == 1:
                    record(pos[0][1]["id"], s, "self", src)
                elif len(pos) > 1:
                    # "A (ex-X, Y) and B (ex-Z)": a fact belongs to the founder named just before it
                    for i, (start, p) in enumerate(pos):
                        end = pos[i + 1][0] if i + 1 < len(pos) else len(s)
                        record(p["id"], s, "self", src, span=(start, end))
                elif kind != "site" and TEAM_WORDS.search(s) and BACKGROUND.search(s):
                    for p in people:
                        record(p["id"], s, "team", src)

        for pid, f in facts.items():
            n_edu += len(f["education"])
            n_co += len(f["past_companies"])
            con.execute("UPDATE people SET education=?, past_companies=?, updated_at=CURRENT_TIMESTAMP WHERE id=?",
                        (json.dumps(f["education"], ensure_ascii=False),
                         json.dumps(f["past_companies"], ensure_ascii=False), pid))
    con.commit()
    total = con.execute("SELECT count(*) FROM people").fetchone()[0]
    with_edu = con.execute("SELECT count(*) FROM people WHERE education != '[]'").fetchone()[0]
    with_co = con.execute("SELECT count(*) FROM people WHERE past_companies != '[]'").fetchone()[0]
    print(f"facts: {n_edu} education, {n_co} past-company | founders with edu {with_edu}/{total}, with past co {with_co}/{total}")


if __name__ == "__main__":
    main()
