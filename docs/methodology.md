# Methodology: Common Ground

*Proofr founding full-stack internship assignment · Aman Shukla*

Answers to the submission questions. Each section can be pasted into the matching form field. The full technical write-up is in the [README](../README.md).

---

## 1. Your startup database: how many startups in India did you collect, how did you source them, and how did you decide they are ones you would want to work at?

**The numbers.** 255 Indian startups and 524 founders.
- **Emails:** 428 founders have one. 185 are confirmed: 179 verified by the company's own mail server, and 6 more published on the company's website. The other 242 are labelled "likely": unconfirmed guesses, shown as such.
- **LinkedIn:** 518 founders and 238 companies have a direct profile link; the rest get a LinkedIn search link (LinkedIn itself is never fetched).
- **Every fact has a source.** Each founder's college or past employer is stored with the exact sentence it came from and the URL of that page.

**Sourcing.** I used only public sources whose terms allow it. LinkedIn, Crunchbase, Tracxn and Wellfound forbid scraping, so I never touched them.

| Source | What it gave | Companies |
|---|---|---|
| Y Combinator (the open YC dataset, filtered to companies headquartered in India, plus each company's public YC page) | company, batch, one-liner, team size, hiring flag, founders with titles, bios and LinkedIn | 161 |
| Elevation Capital's portfolio (read from the page's embedded JSON) | company, sector, stage, founders | 104 |
| Each company's own website (about, team and careers pages; robots.txt respected, slow requests) | founders, published emails, careers pages, LinkedIn/X links | enrichment |
| Wikipedia API | education of notable founders (34 company and 5 founder articles) | enrichment |

That gave 274 companies, 265 after de-duplicating by domain. I then removed non-profits, companies without named founders, and entries whose "website" was a platform page (YouTube, Play Store and similar) that had wrongly merged unrelated companies, leaving 255 (160 from YC, 98 from Elevation, 3 in both). Everything runs as a Python pipeline in seven re-runnable steps that share one SQLite file: collect → enrich → extract facts → find emails → check emails → score → export.

**Founder facts.** Colleges and past employers are pulled from founder bios with rules and a table of about 150 colleges and 120 companies with their spellings (for example, "IITD" and "Indian Institute of Technology, Delhi" both become IIT Delhi). Each fact is marked as being about this founder or the whole founding team. A spot-check of an early version found 6 of 10 employer facts were wrong; for example, it read "funded by Google" as "worked at Google". I fixed this by:
- assigning sentences to the founder they name;
- masking product names;
- rejecting phrases like "funded by", "customers include" and "become the next".

**Would I want to work there?** Each company gets a score out of 100, stored with its reasons. These are the signals I'd look for myself as an early engineer:

| Signal | Points | Why |
|---|---|---|
| Stage: seed, early or Series A / growth / public | 25 / 15 / 5 | Early means ownership and shaping the product |
| Founded 2019 or later / 2014–2018 | 15 / 8 | Young companies are still deciding things |
| Team of 11–200 / 1–10 or 201–500 | 15 / 8 | Small enough to matter, big enough to learn from |
| Hiring right now (YC flag or a real careers page) | 15 | They can actually take someone on |
| Tech-heavy product (AI, dev tools, fintech, B2B SaaS, deep tech) | 15 (otherwise 5) | Hard engineering problems |
| Public GitHub organisation | 5 | Engineering culture you can see |
| A founder's email is confirmed | 10 | You can actually reach them |
| Non-profit | excluded | Not what this tool is for |

Scores run from 20 to 100 (average 63). The mix is mostly early stage (134 early, 50 seed, 37 Series A, 38 growth, 2 public), led by AI/ML (89), fintech (64) and commerce (27). In the app, this score is only 10% of a user's ranking. The rest is fit to *that user* and real shared background.

**Quality checks before export.** I wrote data-integrity tests, and they caught real problems, which I fixed at the source:
- A company whose "website" was a YouTube video would have produced `@youtube.com` email guesses. Platform domains now get no guesses.
- 10 companies were flagged as hiring only because of bad careers links (a Play Store page, a blog post). Careers links now must be on the company's own domain or a known job board.
- LinkedIn URLs had typos like `htpp://`, country subdomains and tracking parameters, and one Instagram link was filed as LinkedIn. They are normalised now, and anything that isn't a real profile becomes a clearly labelled LinkedIn search link.

---

## 2. How would you find founder emails, and how would you check them? What would it cost per 1,000 founders?

**Finding.**
1. **Published addresses first.** If the company's own site shows an address that fits the founder's name, use it and learn the company's pattern from it.
2. **Pattern guesses.** Try 9 common patterns (`first@`, `first.last@`, `flast@`, `firstlast@`, …), starting with any pattern already learned for that company.
3. **Never store an untested guess.**

**Checking, without sending anything.**
1. Look up the domain's mail server (MX record).
2. Open an SMTP conversation and stop at `RCPT TO`. The company's own server says whether that mailbox exists, and no email is ever sent.
3. **Catch-all test first:** try a random address like `k3j9x2q8zz@company.com`. If the server accepts it, it accepts everything, so a "yes" proves nothing. Those addresses are labelled *Likely*, not *Verified*.
4. **Confidence:** server-verified 0.92; catch-all with a pattern learned from that company's own published or verified addresses 0.55 (7 addresses); catch-all with no pattern, so the default `first@` guess, 0.35 (235 addresses).

**Results.** All 524 founders were run through the pipeline, not a sample.

| Outcome | Founders |
|---|---|
| Verified by the mail server | 179 |
| Published on the company's site | 7 (1 also server-verified) |
| Likely (catch-all server, unconfirmed guess) | 242 |
| None found | 96 (plus 1 found but not checked) |

Most of the 242 "likely" addresses are an **unconfirmed guess** at `first@company.com`: where a pattern could be learned, about 91% of startups use it, so it's the best single guess, but it can bounce. The app says this plainly next to the amber LIKELY stamp, and the stamp is never shown as verified. The app shows each email with a VERIFIED, PUBLISHED or LIKELY stamp and explains what it means.

**Cost per 1,000 founders.**

| Approach | Cost per 1,000 founders | Notes |
|---|---|---|
| This pipeline, from a home connection (what I ran) | **₹0** | Free sources; about 1.5 hours of machine time |
| The same pipeline on a small VPS | **under $1** | About $5–6 a month, with port 25 open and reverse DNS set |
| **Hybrid (what I'd do at scale)** | **about $15–20** | The pipeline, then a paid email finder (Hunter, Apollo, Snov at about $0.02–0.03 per lookup) only for the roughly 46% on catch-all servers or missing |
| Fully paid tools | about $35–60 | A finder for everyone, plus a verifier |

Key insight: a paid *verifier* (ZeroBounce, NeverBounce) can't see through catch-all servers either; it just answers "accept-all". So the money is better spent on a *finder*, which has seen addresses in real use, and only for the founders the free check can't settle. In cost per confirmed email, that's about ₹0 for the pipeline and about $0.03 for the hybrid. Prices are approximate, as of December 2026.

**Limits I hit.**
- My home IP is on a residential blocklist (Spamhaus PBL), so one mail server refused to talk to it. Production should run from a VPS with proper reverse DNS.
- About half the domains are catch-all, which is why "likely" is a separate label instead of being presented as verified.

---

## 3. Which AI tools did you use, and how did you use them?

| Tool | What I used it for |
|---|---|
| **Claude Code (Anthropic, Claude Opus)** | My pair programmer for the whole build. I set the direction, decisions and constraints; it helped me plan the architecture, research which sources were allowed, write the Python pipeline, the React app, the serverless API and the tests, and spot-check data quality. I reviewed the output. Every plan, decision and mistake is logged in Markdown files in the repo's planning folder, so the reasoning is traceable. |
| **Groq API, Llama 3.3 70B (`llama-3.3-70b-versatile`), inside the product** | (1) **CV reading:** turns CV text into education, experience, projects, skills, interests and suggested roles. It must quote the exact CV line for every item, and the server drops any item whose quote isn't really in the CV. (2) **Email drafting:** writes the email *only* from a list of sourced facts. A checker rejects any draft that names a college, company or number not in those facts, or cites a fact that doesn't exist. It gets one retry with the errors, then a template takes over. |
| **No AI where rules are better** | Ranking is a transparent, deterministic score, so every point can be explained. Founder fact extraction in the pipeline is rule-based with an alias table, so every fact is traceable to a sentence. Email checking is plain SMTP. |

Why Groq: a free tier, very fast responses, an OpenAI-compatible JSON mode, and a strong open model. The tool works fully **without** a key: CV reading falls back to a manual form, and emails fall back to the fact-based template.

---

## 4. What tech stack did you use?

| Layer | Choice |
|---|---|
| **Frontend** | React 19, TypeScript, Vite 8, Tailwind CSS 4, React Router 7, zustand (state, persisted to localStorage), motion (animation), pdf.js (CV text read in the browser), lucide icons; fonts Playfair Display, Space Grotesk and Space Mono |
| **Backend** | Vercel serverless functions (Node, TypeScript): `/api/extract` (AI CV reading plus quote check), `/api/draft` (facts → AI → checker → template), `/api/health`. Rate limit of 20 requests a minute per IP and a 100 KB body cap. The server rebuilds facts itself and never trusts the browser's. |
| **Shared logic** | One `shared/` folder used by both browser and server: ranking, fact building, the email template, the draft checker, and the name-alias table |
| **Database** | The startup data is a static JSON file built by the pipeline and shipped with the app (no database server to run or secure). User data (profile, drafts, outreach) stays in the user's own browser, with export, import and delete. |
| **Data pipeline** | Python with requests, BeautifulSoup, dnspython (MX lookups and SMTP checks) and SQLite. Outputs CSV and JSON. |
| **AI model** | Groq, Llama 3.3 70B (configurable through `GROQ_MODEL`) |
| **Sending** | A Gmail compose link (`mail.google.com/?view=cm…`) pre-filled with To, Subject and Body; the user presses send. Also a `mailto:` option and copy. Test mode is locked on: the email goes to the user, with the founder named in the subject. |
| **Hosting** | Vercel (static app plus functions) |
| **Testing** | 28 automated tests using node:test, run through Vite: data integrity, ranking, template and checker, test-mode sending, and every API path including the AI paths with a stubbed Groq. Plus headless-browser checks of every screen at desktop and phone widths. |

---

## 5. Optional: how would you go beyond this product, what would you add, and how would you shape its direction as the founder?

**The direction:** a cold-email tool wins on **replies per email sent**, and that only lasts if founders *want* to receive these emails. So I'd build both sides: make every email more specific to the person, and protect founders' inboxes so emails from this tool stay worth opening.

**Next 4 weeks: make every email better**
1. **Fresh signals as openers.** Recent funding, launches, blog posts, open roles (from the public Greenhouse, Lever and Ashby job APIs) and HN posts, each stored as a sourced fact so the checker still applies. "Saw you're hiring your first ML engineer" beats any template.
2. **A bigger, fresher database.** More accelerator and VC portfolios where their terms allow, a weekly refresh, a paid finder only for catch-all domains, and AI-assisted fact extraction with the same must-quote-the-source rule. The goal is 2,000+ companies, with background facts for over half the founders (today it's 19%).
3. **Optional Gmail sign-in.** Send from the app, thread follow-ups, and detect replies and bounces automatically. The manual flow stays for people who won't grant inbox access.
4. **Sequences with restraint.** At most two follow-ups, stopped automatically on a reply, with daily send caps.

**Next quarter: turn cold into warm**
5. **Intro paths.** Find a fellow alum who already works at the startup and ask them for an intro. Shared background is most valuable as a bridge.
6. **Proof of work, attached.** A one-click page with a mini-project or a teardown of the founder's product, linked in the email. For a student this is the strongest possible signal, and it fits Proofr's name.
7. **Reply analytics.** Which openers, lengths and subjects actually get replies, by sector and stage. Learn from outcomes, not opinions.

**Trust: the founder side**
8. **Founder controls.** Founders can claim their profile, correct facts, set what they're open to ("not hiring until Q3", "happy to give advice"), or opt out completely. That improves data quality and follows India's DPDP Act 2023 (purpose limitation, a right to object, deletion on request).
9. **Quality gates on senders.** Per-account limits, a minimum profile before sending, and blocking identical mass emails. If founders start ignoring emails from this tool, every user loses.

**Business model.** Free for browsing and a few emails a week. Paid for unlimited drafts, signals, sequences and analytics. Later, a two-sided marketplace: startups pay to meet motivated candidates who have already shown proof of work, with matching in both directions.

---

## 6. From assignment to market product: what it would take

The prototype proves the core loop: real data, an honest match, a true email, sent by the user. To sell it, three things have to grow: **the database**, **the product around the loop**, and **the engineering underneath**.

### 6.1 Growing the database: from 255 to 10,000+ Indian startups

**More sources, each used within its terms:**

| Source | What it adds | How |
|---|---|---|
| **DPIIT / Startup India recognised startups** | The widest official list of Indian startups (sector, city, recognition date) | The public directory, where its terms allow automated access; otherwise a data request or partnership |
| **MCA company master data** (Ministry of Corporate Affairs) | Legal name, incorporation date, registered state and **directors' names**, which confirms who the founders are | Public company records, or licensed bulk data from an authorised provider |
| **Accelerator and VC portfolios** (Antler India, 100X.VC, Surge, Blume, Accel, Lightspeed, Kalaari, …) | Credible, recently funded companies | Public portfolio pages, many of which render with JavaScript; a headless browser, slowly, with robots.txt respected |
| **Public job boards' APIs** (Greenhouse, Lever, Ashby, Workable) | Who is hiring right now, which roles, the tech stack | Official public JSON endpoints per company |
| **GitHub** | The engineering stack, active open source, sometimes founder emails in commits | The official API (with a token: 5,000 requests an hour) |
| **Product Hunt, Hacker News ("Who's hiring", Show HN), YC Launches** | New companies, launches, hiring posts | Official APIs (Product Hunt GraphQL, the Algolia HN API) |
| **Funding news** (news RSS feeds, press releases, GDELT) | Recent rounds, which make the best email openers | RSS and open news datasets; AI extraction with an evidence quote, as for CVs |
| **Common Crawl** | Team and about pages for thousands of company sites, without hitting each site | Open web-crawl archive; filter by the domains we already know |
| **The users and the founders** | Corrections, new companies, founders claiming their profile | In-product "suggest an edit" and "claim profile", which is also the highest-quality data |
| **Licensed data** (Crunchbase, Tracxn, Apollo APIs) | Coverage and funding history, when revenue justifies it | Paid licences, never scraping |

**Making it reliable at that size:**
- **Entity resolution:** one company, many spellings and domains. Match on the domain first, then the legal name (MCA), then fuzzy name plus city, with a review queue for unclear cases.
- **AI-assisted fact extraction with the same rule as CV reading:** the model must quote the sentence, and the quote must exist on the page. This would take founder background coverage from 19% to well over half without letting a single unsupported fact in.
- **Freshness:** re-check hiring and funding weekly, emails every quarter, and the whole company every six months. Track a "last verified" date on every field and show it.
- **Quality metrics on a dashboard:** the share of facts with evidence, emails verified, bounce rate from real sends, and the error rate of a weekly hand-checked sample of 50 facts. These are numbers to watch, not just to report.

**Emails at scale:**
- Run the checks from a few dedicated VPS IPs with reverse DNS and a polite rate per mail provider, and cache results per domain (pattern, catch-all, provider).
- Pay a finder only for catch-all and missing founders (the hybrid model: about $15–20 per 1,000).
- **Feed real outcomes back:** a bounce demotes an address and its pattern, and a reply confirms it. After a few thousand sends, our own data beats any guess.

### 6.2 The product around the loop

| Area | What to add | Why |
|---|---|---|
| **Accounts and sync** | Sign-in (Google), with profile, drafts and outreach stored server-side and encrypted | Use it on any device; no lost data |
| **Real sending** | Send through the user's own Gmail (OAuth) or Outlook, with a daily cap and spacing | The email comes from *them*, which is better for trust and delivery |
| **Reply and bounce detection** | Read only replies to the emails we sent, then auto-update statuses and stop follow-ups | Tracking without manual clicks |
| **Sequences** | At most two follow-ups, automatically stopped on a reply | Most replies come after a follow-up |
| **Fresh signals** | "Raised a Series A last week", "hiring an ML engineer", "launched X" as openers | Timely beats generic |
| **Intro paths** | A fellow alum who already works at the startup | Warm intros beat cold emails |
| **Proof-of-work pages** | A shareable page with a mini-project for that company, linked in the email | The strongest signal a candidate can send |
| **Analytics** | Reply rate by opener, length, sector and stage | Learn what works |
| **Founder side** | Claim a profile, correct facts, set preferences ("advice only", "not hiring"), opt out | Better data, legal compliance, goodwill |
| **Billing** | Free tier (browse, a few emails a week); paid (unlimited drafts, signals, sequences, analytics); later, recruiter plans for startups | A business, not a demo |
| **Mobile and a browser extension** | "Save this founder" from any company website | Capture intent where it happens |

### 6.3 The engineering underneath

**Data and backend**
- **Postgres** (for example Supabase or Neon) as the main store for companies, founders, facts with evidence, emails, users and outreach; **pgvector** for semantic company search once there are thousands of companies. The ranking stays the transparent score, with an embedding search narrowing the candidates first.
- **A job queue and workers** (for example a Redis-backed queue, or a managed scheduler like Inngest or Trigger.dev) for the pipeline, signals, email checks, sending and reply polling. Every job retries, is rate-limited per external site, and is idempotent.
- **The pipeline as scheduled jobs** instead of scripts run by hand, with each step writing into staging tables and a validation gate before publishing (the integrity tests that already exist become the gate).
- **An API layer** with authentication, per-user rate limits and input validation (zod) on every endpoint.

**AI**
- **Model routing and cost control:** a small, fast model for CV reading, a stronger one for drafts; cache by input hash; a fallback provider if one is down; a per-user token budget.
- **An evaluation set:** 200 real (profile, founder) pairs with human-graded drafts. Every prompt or model change must keep the checker pass rate and the human score from falling.
- **Keep the guardrails:** quote-checked extraction and the fact checker on every draft. These are the product's moat, and they guard against the AI making things up.

**Email delivery and Google's rules**
- Sending through the user's own Gmail needs the `gmail.send` scope, which is a **sensitive scope**: the app must go through Google's OAuth verification. Reading replies needs a **restricted scope**, which also requires an independent security assessment, renewed yearly. Plan the time and cost; a narrower alternative is to ask users to forward replies or BCC a tracking address.
- If we ever send from our own domain (for notifications only, never on the user's behalf): set up SPF, DKIM and DMARC, use a warmed-up sending service, and process bounces and complaints.

**Security, privacy and compliance**
- **India's DPDP Act 2023:** a stated purpose for founder data, a way for founders to see, correct and delete their data, a grievance contact, data minimisation, and breach notification. Similar rules apply to EU founders (GDPR).
- Encrypt CVs and drafts at rest, delete CVs after extraction unless the user keeps them, and log who accessed what.
- Secrets in a manager rather than in env files on laptops; dependency scanning; OWASP checks on the API; abuse limits on sending.

**Reliability and team practice**
- CI on every pull request (typecheck, tests, data-integrity gate, build); preview deployments; end-to-end browser tests of the main flows.
- Error tracking (Sentry), product analytics (PostHog), uptime checks and structured logs. Alerts on the metrics that matter: bounce rate, draft checker failures, AI error rate, pipeline freshness.
- Feature flags to roll out sending, sequences and new models gradually.

**Rough running cost at launch** (about 5,000 users, 10,000 founders): around $100–300 a month. Most of it goes on the database, the workers, the AI calls and the paid email finder for catch-all domains; hosting on Vercel's free or pro tier is a small part.
