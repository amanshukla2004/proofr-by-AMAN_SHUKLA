# Common Ground

**Cold emails to Indian startup founders that open with something true.**

*Proofr founding full-stack internship assignment · Aman Shukla* · **Methodology: [docs/methodology.md](docs/methodology.md)**

Upload your CV and **Common Ground** finds Indian startup founders you genuinely share something with (college, past employer, sector, or technical problems), then drafts a concise email that cites only verifiable facts. Nothing is auto-sent: Gmail opens pre-filled in **Test Mode** (addressed to you), and you track replies and follow-ups in your browser.

![Landing page](docs/screenshots/01-landing.png)

| | |
|---|---|
| ![Discover](docs/screenshots/02-discover.png) | ![Compose](docs/screenshots/04-compose.png) |
| **Discover:** ranked founders with transparent score breakdowns | **Compose:** letter editor + style/tone controls + cited facts |
| ![Founder dossier](docs/screenshots/03-founder.png) | ![CV review](docs/screenshots/05-review.png) |
| **Founder profile:** evidence sentences & numbered sources | **CV review:** extracted items & links highlighted on your CV |

---

## Quick Start

```bash
git clone <this-repo>
cd proofr-by-AMAN_SHUKLA
npm install

# Optional: enable Groq AI (the app also works fully without it via manual form + template)
cp .env.example .env    # set GROQ_API_KEY=gsk_... (optional: GROQ_MODEL=openai/gpt-oss-120b)

npm run dev             # http://localhost:5173 (frontend + local /api routes)
```

| Command | What it does |
|---|---|
| `npm run dev` | Runs Vite frontend + local `/api` serverless routes |
| `npm test` | Runs 36 tests (data integrity, ranking, checker, template, API, store) |
| `npm run typecheck` | TypeScript check (`tsc --noEmit`) |
| `npm run build` | Typecheck + production build to `dist/` |

**Deploy (Vercel):** Import the repo into Vercel (`vercel.json` configures Vite, SPA routing, and `api/` functions with `src/data/startups.json`), optionally set `GROQ_API_KEY` + `GROQ_MODEL`, and deploy.

---

## System Design

### High-Level Architecture

```mermaid
flowchart LR
    subgraph Browser["Browser (Client-Only State)"]
        UI["React 19 + Vite + Tailwind 4"]
        PDF["pdfjs-dist (Text + Link Annotations)"]
        RANK["shared/rank.ts (Instant Scoring)"]
        STORE["Zustand + localStorage"]
        UI --> PDF
        UI --> RANK
        UI <--> STORE
    end

    subgraph API["Vercel Serverless /api (Node)"]
        EXT["POST /api/extract"]
        DRF["POST /api/draft"]
        CHK["shared/check.ts (Anti-Hallucination)"]
        TPL["shared/template.ts (Fallback)"]
        DRF --> CHK
        CHK -. "on fail / no key" .-> TPL
    end

    subgraph Data["Static Data & AI"]
        JSON[("src/data/startups.json<br/>255 startups · 524 founders")]
        GROQ["Groq API<br/>(openai/gpt-oss-120b)"]
        PY["pipeline/ (Python + SQLite)<br/>YC · Elevation · Sites · Wiki · SMTP"]
        PY --> JSON
    end

    PDF -- "CV text + URLs" --> EXT
    UI -- "Profile + Style + Tone" --> DRF
    EXT <--> GROQ
    DRF <--> GROQ
    RANK --> JSON
    DRF --> JSON

    classDef client fill:#e3ebe8,stroke:#3d7068,color:#1c1c1c,stroke-width:2px
    classDef server fill:#f3e9d6,stroke:#8a5d12,color:#1c1c1c,stroke-width:2px
    classDef external fill:#ede9fe,stroke:#6d28d9,color:#1c1c1c,stroke-width:2px
    class UI,PDF,RANK,STORE client
    class EXT,DRF,CHK,TPL server
    class JSON,GROQ,PY external
```

### CV Parsing, Grounding & Email Flow

```mermaid
flowchart TD
    A["Upload PDF / Paste CV"] --> B["pdfjs-dist extracts text + PDF hyperlinks"]
    B --> C["/api/extract -> Groq JSON"]
    C --> D{"Every item has exact<br/>quote in CV?"}
    D -- "Yes" --> E["/start/review: Edit & Confirm"]
    D -- "No / AI off" --> F["Drop unverified items / Manual form"]
    F --> E
    E --> G["/start/questions: Role, Sector, Stage, City"]
    G --> H["/discover: Deterministic Ranker (shared/rank.ts)"]
    H --> I["/compose: /api/draft rebuilds facts from startups.json"]
    I --> J["Groq writes draft (5 styles · 3 tones)"]
    J --> K{"checkDraft(): No invented<br/>colleges, numbers, or IDs?"}
    K -- "Pass" --> L["Append sign-off + public links -> Gmail (Test Mode)"]
    K -- "Fail (retry 1x)" --> M["Fallback to shared/template.ts"]
    M --> L
    L --> N["/outreach: Read-only Sent View, Notes & 5-day Follow-up"]

    classDef step fill:#fbfaf7,stroke:#3d7068,color:#1c1c1c,stroke-width:1.5px
    classDef gate fill:#f3e9d6,stroke:#8a5d12,color:#1c1c1c,stroke-width:2px
    classDef out fill:#e3ebe8,stroke:#2f5a53,color:#1c1c1c,stroke-width:2px
    class A,B,C,E,F,G,H,I,J step
    class D,K gate
    class L,M,N out
```

---

## The Database (Pre-Built & Bundled)

**255 Indian startups · 524 founders · 428 emails (185 confirmed, 242 likely) · 518 LinkedIn links · 96 founders with sourced colleges · 126 hiring**

| Component | How it works |
|---|---|
| **Sources** | Open YC dataset (India) + YC pages, Elevation Capital portfolio, company websites (`robots.txt` respected), Wikipedia. Never scrapes LinkedIn, Crunchbase, Tracxn, or Wellfound. |
| **Sourced Facts** | Colleges, past employers, and achievements keep the exact evidence sentence, source URL, and `self` vs. `team` scope. |
| **Email Verification** | Published site emails first, then common patterns checked via SMTP `RCPT TO` (no email sent) with catch-all detection (`VERIFIED`, `PUBLISHED`, or amber `LIKELY` for unconfirmed catch-all guesses). |

---

## Privacy & Safety
- **Zero server user storage:** Profiles, CV text, drafts, and outreach live in your browser's `localStorage` (`common-ground.v1`).
- **Test mode locked on:** `TEST_MODE = true` in `src/lib/gmail.ts` — every email opens in Gmail addressed to **you**, never a real founder.
- **No-AI fallback:** Works end-to-end without `GROQ_API_KEY` via manual profile entry and deterministic templates.

---

## Folder Structure

```text
proofr-by-AMAN_SHUKLA/
├── src/            React 19 app (features: welcome, onboarding, discover, compose, outreach, startups, profile, settings)
├── api/            Vercel serverless functions (health, extract, draft) + _lib (groq, prompts, ratelimit, data)
├── shared/         Shared TS used by browser & API (rank, facts, template, check, normalize, aliases, sectors, types)
├── pipeline/       Python + SQLite data pipeline & exported JSON/CSV (pipeline/export/)
├── docs/           Methodology write-up (docs/methodology.md) & screenshots
└── tests/          36 automated tests (npm test)
```
