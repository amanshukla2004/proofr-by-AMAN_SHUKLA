-- Proofr cold-email tool: startup database schema (v2)
-- List fields are stored as JSON text.

CREATE TABLE IF NOT EXISTS companies (
  id                     INTEGER PRIMARY KEY,
  name                   TEXT NOT NULL,
  domain                 TEXT UNIQUE,          -- dedupe key, e.g. razorpay.com
  website                TEXT,
  logo_url               TEXT,
  one_liner              TEXT,
  description            TEXT,
  sectors                TEXT DEFAULT '[]',    -- fixed list, see sectors.py
  tags                   TEXT DEFAULT '[]',    -- raw tags from sources
  business_model         TEXT,
  hq_city                TEXT,
  founded_year           INTEGER,
  stage                  TEXT,                 -- early | growth | public | ...
  last_round             TEXT,
  last_round_amount_usd  REAL,
  last_round_date        TEXT,
  investors              TEXT DEFAULT '[]',
  accelerator            TEXT,                 -- e.g. "YC W21"
  team_size              INTEGER,
  team_size_band         TEXT,
  tech_stack             TEXT DEFAULT '[]',
  github_org             TEXT,
  linkedin_url           TEXT,
  twitter_url            TEXT,
  careers_url            TEXT,
  is_hiring              INTEGER,
  hiring_source          TEXT,
  email_pattern          TEXT,                 -- learned, e.g. {first}
  mx_provider            TEXT,                 -- google | microsoft | zoho | other | none
  is_catch_all           INTEGER,
  want_score             REAL,
  want_reasons           TEXT DEFAULT '[]',
  sources                TEXT DEFAULT '[]',
  source_urls            TEXT DEFAULT '[]',
  created_at             TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at             TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS people (
  id               INTEGER PRIMARY KEY,
  company_id       INTEGER NOT NULL REFERENCES companies(id),
  full_name        TEXT NOT NULL,
  first_name       TEXT,
  last_name        TEXT,
  title            TEXT,
  is_founder       INTEGER DEFAULT 1,
  education        TEXT DEFAULT '[]',   -- [{institution, degree, field, year}]
  past_companies   TEXT DEFAULT '[]',   -- [{company, role}]
  expertise        TEXT DEFAULT '[]',
  location         TEXT,
  bio              TEXT,
  linkedin_url     TEXT,
  twitter_url      TEXT,
  github_username  TEXT,
  source_url       TEXT,
  updated_at       TEXT DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(company_id, full_name)
);

CREATE TABLE IF NOT EXISTS emails (
  id            INTEGER PRIMARY KEY,
  person_id     INTEGER NOT NULL REFERENCES people(id),
  email         TEXT NOT NULL,
  method        TEXT,      -- published | github_commit | hn_post | pattern
  pattern_used  TEXT,
  source_url    TEXT,
  mx_ok         INTEGER,
  smtp_status   TEXT,      -- valid | invalid | catch_all | unknown
  smtp_code     INTEGER,
  smtp_message  TEXT,
  confidence    REAL,
  is_primary    INTEGER DEFAULT 0,
  checked_at    TEXT,
  UNIQUE(person_id, email)
);

CREATE TABLE IF NOT EXISTS aliases (
  canonical  TEXT NOT NULL,
  alias      TEXT NOT NULL,
  type       TEXT NOT NULL,   -- institution | company
  UNIQUE(alias, type)
);
