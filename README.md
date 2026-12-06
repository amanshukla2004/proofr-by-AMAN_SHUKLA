# Common Ground

**Cold emails to Indian startup founders that open with something true.**

*Proofr founding full-stack internship assignment · Aman Shukla* · **Methodology answers: [docs/methodology.md](docs/methodology.md)**

Upload your CV and Common Ground finds the founders you genuinely share something with: the same college, the same old employer, the problem you've already built for. It then helps you write them a short email that opens with that connection. Every claim in the email links back to the public page it came from, and nothing is sent for you: Gmail opens with the email ready and you press send.

![Landing page](docs/screenshots/01-landing.png)

| | |
|---|---|
| ![Discover](docs/screenshots/02-discover.png) | ![Compose](docs/screenshots/04-compose.png) |
| **Discover:** ranked founders, each score showing its working | **Compose:** the letter on one side, the facts it's allowed to use on the other |
| ![Founder dossier](docs/screenshots/03-founder.png) | ![CV review](docs/screenshots/05-review.png) |
| **Founder dossier:** evidence sentences and numbered sources | **CV review:** every extracted item is highlighted where it was found |

---

## Contents
1. [Try it in one minute](#try-it-in-one-minute)
2. [Set up the project](#set-up-the-project)
3. [The approach](#the-approach)
   - [The database (the crux)](#1-the-database-the-crux)
   - [Finding and checking founder emails](#2-finding-and-checking-founder-emails)
   - [Cost per 1,000 founders](#3-cost-per-1000-founders)
   - [Reading the CV](#4-reading-the-cv)
   - [Matching and ranking](#5-matching-and-ranking)
   - [Writing the email without making things up](#6-writing-the-email-without-making-things-up)
   - [Sending and tracking without inbox access](#7-sending-and-tracking-without-inbox-access)
   - [Design](#8-design)
4. [Architecture](#architecture)
5. [Testing](#testing)
6. [Limitations and trade-offs](#limitations-and-trade-offs)
7. [What I'd build next, as a founder](#what-id-build-next-as-a-founder)
8. [Folder structure](#folder-structure)

---

## Try it in one minute

1. Open the app and click **Try a sample profile**. This loads a fictional final-year IIT Delhi student who interned at Microsoft. IIT Delhi and Microsoft are the most common college and employer among founders in the database, so you'll see real, sourced overlaps straight away.
2. **Discover** lists all 255 startups ranked for that student. Use `J`/`K` to move through them and read the dossier on the right.
3. Press `Enter` to write to a founder. Enter your own Gmail address under **Send**, then click **Open in Gmail**.
4. **Test mode is locked on:** the email is addressed to *you*, and the subject names the founder it would have gone to: `[TEST → Ankit Khandelwal <ankit@…>] …`. No founder is ever emailed.
5. Come back to the tab and the app asks *"Did you send it?"*. The email then appears in **Outreach**, which reminds you to follow up after five days.

To try your own CV, click **Add your background** instead.

---

## Set up the project

### Requirements
- **Node.js 20+** (developed on Node 26) and npm.
- Optional: a free **Groq API key** from [console.groq.com](https://console.groq.com) for AI CV reading and AI email drafts. **The app works fully without it:** you fill in your profile by hand, and emails come from a template built on the same facts.
- Only to rebuild the database: **Python 3.11+**, plus a network that allows outbound port 25 (for the mailbox checks).

### Run the app
```bash
git clone <this repo>
cd proofr-by-AMAN_SHUKLA
npm install

# optional: turn on the AI
cp .env.example .env          # then put your key in .env:  GROQ_API_KEY=gsk_...
                              # optional: GROQ_MODEL=llama-3.3-70b-versatile (the default)

npm run dev                   # http://localhost:5173 (the /api functions run inside the dev server too)
```

| Command | What it does |
|---|---|
| `npm run dev` | App and API together, with hot reload |
| `npm test` | 36 tests: data integrity, ranking, template, the hallucination checker, test-mode sending, and every API path including the AI paths (with a stubbed Groq) |
| `npm run typecheck` | TypeScript, no emit |
| `npm run build` | Typecheck, then a production build into `dist/` |

`.env` is git-ignored. Never commit a key.

### Deploy (Vercel)
1. Import the repo into Vercel. `vercel.json` already sets the framework (Vite), the SPA rewrite, and the three functions in `api/`, which bundle `src/data/startups.json`.
2. Optional: in **Settings → Environment Variables**, add `GROQ_API_KEY` (and `GROQ_MODEL` if you want a different model).
3. Deploy. There is no database server to provision: the startup data ships with the app, and each user's data lives in their own browser.

### Rebuild the database (optional)
The exported database is committed (`pipeline/export/` and `src/data/startups.json`), so you don't need this step to run the app.
```bash
cd pipeline
python -m venv .venv
.venv/Scripts/python -m pip install -r requirements.txt     # macOS/Linux: .venv/bin/python
.venv/Scripts/python collect_yc.py          # YC companies headquartered in India
.venv/Scripts/python collect_elevation.py   # Elevation Capital portfolio
.venv/Scripts/python enrich_web.py          # each company's own site: team, careers, socials (robots.txt respected)
.venv/Scripts/python enrich_social.py       # LinkedIn / X links published on company sites
.venv/Scripts/python enrich_wiki.py         # Wikipedia (slow on purpose: it rate-limits)
.venv/Scripts/python enrich_text.py         # extract colleges and past employers, with evidence
.venv/Scripts/python find_emails.py         # find + check emails (needs outbound port 25; never sends)
.venv/Scripts/python score.py               # sectors and the "would I work here" score
.venv/Scripts/python export.py              # → pipeline/export/*.csv|json and src/data/startups.json
```
Every step reads and writes one SQLite file (`startups.db`) and is safe to re-run. Please don't run `find_emails.py` repeatedly from a home connection: mail servers notice, and a residential IP can end up on a blocklist.

---

## The approach

The brief says the database is the crux, and I agree. A cold-email tool is only as good as two things: **who** it suggests and **what true thing** it can say to them. So the work went into the data first, and every product decision follows one rule: **never say anything we can't point to a source for.**

### 1. The database (the crux)

**255 Indian startups · 524 founders · 428 founder emails (185 confirmed) · 518 founder LinkedIn links · every fact sourced.**

| Step | How |
|---|---|
| **Companies** | The open YC dataset filtered to companies headquartered in India, plus each company's public YC page. Elevation Capital's portfolio, read from the page's embedded JSON. 274 found, 265 after de-duplicating by domain; 255 kept after removing non-profits, companies without named founders, and entries whose website was a platform page (YouTube, Play Store and similar) rather than their own domain. |
| **Founders** | Names, titles and bios from YC pages, Elevation's data and the "about/team" pages of the companies' own websites. |
| **Background facts** | Colleges and past employers pulled from bios with rules and a table of ~150 colleges and ~120 companies with their spellings ("IITD", "Indian Institute of Technology, Delhi" → IIT Delhi). **Every fact keeps the exact sentence it came from and its URL**, and whether it's about this founder or the whole founding team. Wikipedia fills gaps for notable founders. |
| **Social links** | LinkedIn and X only where a public source publishes them (YC, Elevation, the company's own site). Where none exists, a clearly labelled *LinkedIn search* link, never a guessed profile URL. |
| **"Would I work here" score** | Recent funding or accelerator, stage, team size, tech-heavy product, hiring signals, based in India, with the reasons stored alongside. |

**Sources avoided on purpose:** LinkedIn, Crunchbase, Tracxn and Wellfound all forbid scraping, so they were never fetched. Everything else was read slowly, with robots.txt respected.

**Quality checks at export.** These came from spot-checks and tests, and each was fixed at the source:
- A company whose "website" in the source data was a YouTube video would have produced `@youtube.com` email guesses. Platform domains now get no guesses at all.
- Careers links must be on the company's own domain or a known job board. This removed 10 bad "hiring" flags.
- LinkedIn URLs are normalised: typos like `htpp://`, country subdomains and tracking parameters are fixed. An Instagram link filed as LinkedIn was dropped.
- An earlier version of fact extraction got 6 of 10 sampled employer facts wrong (it read "funded by Google" as "worked at Google"). It now assigns sentences to the named founder, masks product names, and rejects phrases like *funded by*, *customers include* and *become the next*.

### 2. Finding and checking founder emails

1. **Published first:** an address on the company's own site that fits the founder's name is used directly, and its pattern is learned for that company.
2. **Pattern guesses:** 9 common patterns (`first@`, `first.last@`, `flast@`, …), trying first any pattern already learned for the company.
3. **Check with the mail server itself, without sending anything:** an SMTP conversation that stops at `RCPT TO`. The company's server says whether the mailbox exists.
4. **Catch-all detection:** a random address like `k3j9x2q8zz@company.com` is tried first. If the server accepts that, it accepts everything, so a "yes" proves nothing. Those addresses are labelled **Likely**, not Verified.

| Result | Founders | Shown as |
|---|---|---|
| Server confirmed the mailbox | 179 | **VERIFIED** stamp |
| Published on the company's site | 7 (1 also server-confirmed) | **PUBLISHED** stamp |
| Catch-all server: unconfirmed guess (`first@` for almost all) | 242 | **LIKELY** stamp (dashed, amber) |
| Nothing found | 96 | "No email" |

Most of the 242 "likely" addresses are an **unconfirmed guess** at `first@company.com`: where a pattern could be learned, about 91% of startups use it, so it's the best single guess, but it can bounce. The app says this plainly next to the amber LIKELY stamp, and the stamp is never shown as verified. One more address was found but never checked.

### 3. Cost per 1,000 founders

| Approach | Cash cost per 1,000 founders | Notes |
|---|---|---|
| **This pipeline, home connection (what I ran)** | **₹0** | Free sources, about 1.5 hours of machine time |
| Same pipeline on a small VPS | < $1 | Port 25 open, reverse DNS set; scales to tens of thousands a month |
| **Hybrid (recommended at scale)** | **≈ $15–20** | The pipeline, then a paid email finder only for the ~46% on catch-all servers or missing |
| Fully paid tools | ≈ $35–60 | A finder for everyone, plus a verifier |

A paid *verifier* can't see through catch-all servers either (it just answers "accept-all"), so at scale the money is best spent on a *finder* that has seen addresses in real use, and only for the founders the free check can't settle. Prices are approximate as of December 2026.

### 4. Reading the CV

Hand-written CV parsing breaks on every second layout, so the AI does it. But an AI reading a CV can also invent a degree, so its output is checked:
- The PDF is turned into text **in the browser** (pdf.js). Only the text is sent, once, and nothing is stored on a server.
- The model (Groq, `llama-3.3-70b-versatile`, JSON mode) must return, for every college, job and project, **the exact line of the CV it found it on**.
- The server checks every quote against the CV text, allowing for PDF spacing. **An item whose quote isn't in the CV is dropped**, and so is a skill that doesn't appear in it. Interests and roles must come from fixed lists.
- The review screen shows the CV as paper with each kept item's line highlighted, so you can check it at a glance and edit anything.

Without a key, or if the AI fails, you land on the same screen with an empty form and your CV text alongside to copy from.

**Six short questions** follow: what you're looking for, roles, sectors to target or skip, team size, cities, and the thing you're proudest of building. The CV says where you've been; these say where you want to go.

### 5. Matching and ranking

Ranking is a **deterministic, explainable score**, computed in the browser in about 15 ms for the whole database:

| Part | Points |
|---|---|
| **Fit** (≤ 55) | a sector you chose +20 (or one inferred from your CV +10) · technical role × tech-heavy company +5 · hiring +5 · your preferred stage +10 · their product uses your skills up to +10 · your city +5 |
| **Personal connection** (≤ 30) | same college: founder +20, founding team +12 · same past employer: founder +15, team +9 |
| **Quality** (≤ 10) | the "would I work here" research score |
| **Reachability** (±5) | verified email +5, likely +2, none −5 |

Sectors you said to skip are filtered out entirely. Each company shows one founder, the one you share the most with (then best title fit, then best email). With a blank profile, the list falls back to research quality and mixes sectors so it's still worth browsing.

**Why not embeddings or RAG?** At this size a transparent score is faster, free and easy to explain ("+20 because you both went to IIT Delhi"), and the strongest signal, a shared college or employer, is an exact match, not a semantic one. Past a few thousand founders I'd keep this score as the final ranker and add an embedding-based first pass over company descriptions.

### 6. Writing the email without making things up

```
the server rebuilds the facts → the AI writes from those facts only → a checker verifies the draft
        (never trusts the browser)       (70–120 words, one ask)       → one retry with the errors
                                                                        → otherwise the template
```
- **Facts** are short true sentences with IDs: `shared.edu.0: You and Ankit both studied at IIT Delhi`, `c.oneliner`, `u.project`, `ask`… The server builds them from the database and a cleaned-up copy of the profile, so a crafted request can't inject claims.
- **The checker** rejects a draft that cites a fact ID that doesn't exist, names any college or company that isn't in the facts (using the alias table, so "IITB" counts), contains a year or number that isn't in the facts, doesn't greet the founder by name, is the wrong length, or contains placeholders.
- **The template** uses the same facts. It opens with the strongest overlap, adds one line on the company, one on you, why it fits, and one clear ask. If there's nothing to say about you, it leaves a visible `[Add one line about yourself…]`, and sending stays disabled until you fill it in.
- In Compose you can switch tone (warm, formal, brief), ask for a change ("shorter", "mention my project"), or edit freely. Drafts autosave. The margin shows which facts were used, with their sources.

### 7. Sending and tracking without inbox access

- **Send = open Gmail, filled in.** A `mail.google.com/?view=cm…` link with To, Subject and Body set, opened in the right account if you're signed into several. You press send. There's also a mail-app (`mailto:`) option and Copy.
- **Test mode is locked on** for this submission: the recipient is always you, and the subject is prefixed with the founder's name and address.
- **Tracking without Gmail integration:** when you return from Gmail the app asks *"Did you send it?"*. Statuses run from Drafted, Opened in Gmail and Sent to Replied or Meeting (or Not interested or Bounced). Follow-ups come due after five days, with a pre-written follow-up. **Check reply** opens a Gmail search for messages from that founder. There are notes and CSV export.
- **Your data stays in your browser** (localStorage): profile, drafts and outreach. You can export everything to a JSON file, import it elsewhere, or delete it all from the **You** page.

### 8. Design

An editorial look, so the tool feels like a well-made dossier rather than a dashboard: a cream paper background, near-black ink and one muted teal accent; Playfair Display for headlines, Space Grotesk for text, Space Mono for labels and numbers; 1px rules instead of shadows; no rounded corners above 2px; a faint structural grid; and slow, eased reveals. The product moments come from that theme: marker highlights on your CV, numbered footnotes to sources, rubber-stamp email badges, facts as margin notes, and a blue scan-line only while the AI is working.

---

## Architecture

```
                         ┌──────────────── browser ────────────────┐
  CV (PDF) ── pdf.js ──► │ React 19 + Vite + Tailwind 4             │
                         │ zustand store ⇄ localStorage             │
                         │ shared/rank.ts   (ranking, in-browser)   │
                         │ shared/template  (offline fallback)      │
                         └──────┬───────────────────────┬──────────┘
                                │ /api/extract          │ /api/draft
                       ┌────────▼───────────────────────▼────────┐
                       │ Vercel functions (Node)                  │      ┌──────────┐
                       │  extract: AI + quote check               │ ───► │ Groq API │
                       │  draft:   facts → AI → checker → template│      └──────────┘
                       │  health · rate limit 20/min/IP · 100KB   │
                       └────────────────────┬────────────────────┘
                                            │ reads
                                 src/data/startups.json  ◄── pipeline/ (Python, run locally)
                                                              YC · Elevation · company sites · Wikipedia
                                                              → facts with evidence → emails + SMTP check
```

- **No database server.** The startup data is static (rebuilt by the pipeline), user data is per-browser, so there's nothing to run or secure besides two stateless functions.
- **`shared/` is one source of truth.** The browser and the API import the same ranking, fact, template and checker code, so the offline fallback and the server always agree.
- **Stack:** React 19, TypeScript, Vite 8, Tailwind CSS 4, React Router 7, zustand, motion, pdf.js, lucide icons; Vercel serverless functions; Groq (OpenAI-compatible API); Python with requests, BeautifulSoup, dnspython and SQLite for the pipeline.

---

## Testing

`npm test` runs 36 tests (about 2 seconds):

| Area | What's checked |
|---|---|
| **Data** | Stats match the data; IDs are unique; every email is on the company's own domain (never a platform); every founder fact has its evidence sentence; LinkedIn links are real profile or search URLs; careers links are on the company's site |
| **Ranking** | The sample profile's top match has a real connection; the score equals the sum of the parts shown; skipped sectors never appear; cold start never shows three of a sector in a row; deterministic and fast |
| **Email** | The template passes the checker for the top 40 matches; subjects fit the ask and start with a capital; no double "and"; cut-off or emoji one-liners are never quoted; an empty profile leaves a visible gap; the checker catches an invented college, an invented number, a missing greeting, placeholders and unknown fact IDs |
| **Sending** | Test mode always addresses the user and names the founder in the subject |
| **Saved data** | A corrupted, hand-edited, null-filled or old-version backup is repaired, never crashes the app |
| **Safety** | No startup uses a webmail domain; one mailbox belongs to one founder; Wikipedia facts must name the founder or company |
| **API** | Method, validation, unknown founder, bad JSON (including Vercel's throwing body getter), junk inside the profile (clean 200, never a 500) and rate-limit errors; the no-key fallbacks. **With a stubbed Groq:** a good AI draft is used; a hallucinated one ("IIT Bombay", "$50 million") is retried once and then replaced by the template; a Groq outage falls back; CV items whose quote isn't in the CV are dropped |

The UI was also checked end to end in a real (headless) Edge browser: profile, draft, test address, notes, follow-ups and skips surviving a reload; delete-all; backup export and import; corrupted, null-filled and old-version storage; two tabs editing at once; bad uploads. An independent audit pass found 19 issues (wrong facts, a duplicate mailbox, an autosave race, overwrite bugs, accessibility contrast and more); all are fixed, and each fix is logged in `project-context/07-mistakes.md`.

---

## Privacy

- Your profile, CV text, drafts and outreach live only in your browser's `localStorage`. There is no database of users and no account.
- When the AI is on, the CV text is sent to `/api/extract` and a trimmed profile (no email, no links) to `/api/draft`; both forward it to Groq to get a response and store nothing. With no key, nothing leaves the browser except the draft request, which is answered by the template.
- Emails are never sent by the app. It opens Gmail with a pre-filled draft that you send yourself, and in test mode the only recipient is your own address. An address that belongs to a startup in the database is refused as a test address.
- **Export everything** and **Delete all my data** are on the profile page.

---

## Limitations and trade-offs

- **255 companies, not thousands.** I chose fewer companies with verified, sourced data over a long list of guesses. The pipeline scales; only the sources need adding.
- **Background facts cover 18% of founders** (96 with a sourced college). Many founders don't publish their education anywhere we're allowed to read. LinkedIn has it, but scraping it is against its terms.
- **57% of emails (242 of 428) are "likely", not verified**, because their mail servers accept every address. The hybrid cost model above is the fix at scale.
- **The SMTP checks ran from a home connection.** One server refused it (the home IP is on a residential blocklist). A VPS with proper reverse DNS is the production answer.
- **Rule-based fact extraction** is precise but misses unusual phrasing. An AI pass with the same quote check as CV reading would raise coverage.
- **No accounts:** data lives in one browser (export and import cover moving it).
- **Reply tracking is manual,** by design, to avoid asking for inbox access.
- **The AI is a free tier.** Rate limits are handled by the template fallback, but drafts are then less varied.

---

## What I'd build next, as a founder

*The full plan for turning this into a market product (growing the database to 10,000+ startups, the product features, and the engineering it needs) is in [docs/methodology.md § 6](docs/methodology.md#6-from-assignment-to-market-product-what-it-would-take).*

Ordered by what I think moves the core metric, **replies per email sent**, while keeping the product trustworthy to both sides.

**Next 4 weeks: make every email better**
1. **Fresh signals as openers.** Recent funding rounds, launches, blog posts, open roles (from public Greenhouse/Lever/Ashby job APIs) and HN posts. "Saw you're hiring your first ML engineer" beats any template. Each signal is stored as a sourced fact, so the checker still applies.
2. **A bigger, fresher database.** More accelerator and VC portfolios (where their terms allow), a weekly refresh, a paid finder only for catch-all domains, and AI-assisted fact extraction with the same quote check, aiming for 2,000+ companies with background facts for over 50% of founders.
3. **Gmail sign-in (optional).** Send from the app, thread the follow-ups, detect replies and bounces automatically. The manual flow stays for people who won't grant inbox access.
4. **Sequences with restraint.** At most two follow-ups, spaced out, stopping automatically on a reply. A daily send cap, to protect the user's sender reputation and founders' inboxes.

**Next quarter: turn cold into warm**
5. **Intro paths.** Find a fellow alum *who already works at the startup* and ask them for an intro instead. Shared background is most valuable as a bridge.
6. **Reply analytics.** Which openers, lengths and subjects get replies, by sector and stage. Learn from outcomes, not opinions.
7. **Proof of work, attached.** A one-click "here's what I built for you" page (a mini-project or teardown of their product), linked in the email. This is the strongest signal a student can send, and it fits Proofr's name.

**Trust and scale: the founder side**
8. **Founder controls.** Founders can claim their profile, correct facts, say what they're open to ("not hiring until Q3", "happy to give advice"), or opt out entirely. That improves data quality and keeps us welcome. It also follows India's **DPDP Act 2023** (purpose limitation, a way to object, deletion on request).
9. **Quality gates on senders.** Rate limits per account, a minimum profile completeness before sending, and blocking mass, identical emails. If founders start ignoring emails from this tool, every user loses.
10. **Business model.** Free: browsing and a few emails a week. Paid: unlimited drafts, signals, sequences and analytics. Later, startups pay to be matched with motivated candidates who've already shown proof of work, with the matching running both ways.

---

## Folder structure
```
proofr-by-AMAN_SHUKLA/
├── src/                        React app
│   ├── app/                      routes (App.tsx) and the layout: nav, background grid, "Did you send it?"
│   ├── features/
│   │   ├── welcome/                landing page
│   │   ├── onboarding/             Start (upload/paste), Review (CV + editor), Questions
│   │   ├── discover/               ranked list + dossier preview, founder page, shared dossier parts
│   │   ├── compose/                the email: letter, facts, rewrite, send
│   │   ├── outreach/               tracker: statuses, follow-ups, notes, CSV
│   │   ├── startups/               database explorer + "About the data"
│   │   ├── profile/                "You": profile editor, export/import/delete
│   │   └── settings/               Gmail address, tone, AI status
│   ├── components/ui/          Button, Stamp, ScanLine, WordReveal, Chip, …
│   ├── lib/                    store (localStorage), api client, gmail links, pdf → text, hooks
│   ├── data/                   startups.json (generated) and the sample profile
│   └── styles/                 design tokens and global CSS
├── api/                        Vercel functions: health, extract, draft (+ _lib: groq, http, prompts, rate limit)
├── shared/                     used by browser and API: types, rank, facts, template, check, aliases, sectors
├── pipeline/                   Python data pipeline (see "Rebuild the database")
│   └── export/                   the database as CSV + JSON, and stats.json
├── tests/run.mjs               the test suite (npm test)
├── docs/screenshots/
├── vercel.json · vite.config.ts · tsconfig.json · .env.example
```

---

*No founder was emailed while building this. All test emails go to the user's own address.*
