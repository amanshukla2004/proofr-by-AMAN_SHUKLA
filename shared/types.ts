// Shared types: the database (exported by pipeline/export.py) and the user's profile.

export type Scope = "self" | "team";

export interface SourcedFact {
  id: string;
  name: string;          // canonical name, e.g. "IIT Delhi"
  scope: Scope;          // "self" = stated about this founder; "team" = about the founding team
  evidence: string;      // the exact sentence it came from
  source_url: string | null;
}

export interface FounderEmail {
  address: string;
  method: "published" | "pattern" | "github_commit" | "hn_post";
  status: "valid" | "catch_all" | "unknown" | "invalid" | null;
  confidence: number;
  source_url: string | null;
  checked_at: string | null;
}

export interface Founder {
  id: string;
  name: string;
  first_name: string | null;
  last_name: string | null;
  title: string | null;
  bio: string | null;
  education: SourcedFact[];
  past_companies: SourcedFact[];
  linkedin_url: string | null;
  linkedin_search_url: string | null;
  twitter_url: string | null;
  source_url: string | null;
  email: FounderEmail | null;
}

export interface Company {
  id: string;
  name: string;
  domain: string;
  website: string | null;
  logo_url: string | null;
  one_liner: string | null;
  description: string | null;
  sectors: string[];
  hq_city: string | null;
  founded_year: number | null;
  stage: string | null;
  accelerator: string | null;
  investors: string[];
  team_size: number | null;
  team_size_band: string | null;
  is_hiring: boolean;
  careers_url: string | null;
  github_org: string | null;
  linkedin_url: string | null;
  linkedin_search_url: string | null;
  twitter_url: string | null;
  email_pattern: string | null;
  mx_provider: string | null;
  is_catch_all: boolean | null;
  want_score: number;
  want_reasons: string[];
  sources: string[];
  source_urls: string[];
  founders: Founder[];
}

export interface DatabaseStats {
  companies: number; founders: number; emails: number; verified: number; published: number; confirmed: number;
  likely: number; hiring: number; linkedin: number; with_education: number; sources: string[];
}

export interface Database {
  generated: string;
  stats: DatabaseStats;
  companies: Company[];
}

// ---------------- the user ----------------

export interface Evidence { evidence?: string }

export interface Education extends Evidence {
  id: string; institution: string; degree?: string; field?: string; end_year?: number | null;
}
export interface Experience extends Evidence {
  id: string; company: string; title?: string; start?: string; end?: string; summary?: string;
}
export interface Project extends Evidence {
  id: string; name: string; description?: string; tech?: string[]; link?: string;
}
export interface Achievement extends Evidence {
  id: string; title: string; detail?: string;
}

export type LookingFor = "internship" | "full-time" | "founding" | "advice";
export type StagePref = "tiny" | "early" | "growth" | "any";

export interface Answers {
  lookingFor: LookingFor | null;
  roles: string[];
  sectorsYes: string[];
  sectorsNo: string[];
  stage: StagePref | null;
  locations: string[];
  proudProject: string;
  availability: string;
}

export interface Profile {
  version: 1;
  source: "resume" | "sample" | "manual";
  name: string;
  email: string;
  location: string;
  headline: string;
  links: { github?: string; linkedin?: string; portfolio?: string };
  education: Education[];
  experience: Experience[];
  projects: Project[];
  achievements?: Achievement[];
  skills: string[];
  interests: string[];            // sector ids
  answers: Answers;
  resumeText?: string;            // kept only in the browser, for the evidence highlight view
  updatedAt: string;
}

// ---------------- matching ----------------

export type OverlapKind = "college" | "company" | "sector" | "skill" | "city" | "stage";

export interface Overlap {
  kind: OverlapKind;
  label: string;                  // "IIT Delhi"
  strength: "strong" | "medium" | "weak";
  scope?: Scope;
  evidence?: string;
  source_url?: string | null;
}

export interface ScorePart { label: string; points: number }

export interface Match {
  company: Company;
  founder: Founder;
  score: number;
  parts: ScorePart[];
  reasons: string[];              // short, true, human lines for the card
  overlaps: Overlap[];
  personalised: "full" | "preferences" | "resume" | "none";
}

// ---------------- drafting ----------------

export interface DraftFact {
  id: string;
  text: string;                   // a plain, true sentence
  kind: "shared" | "company" | "user" | "ask";
  source_url?: string | null;
  evidence?: string;
}

export interface Draft {
  subject: string;
  body: string;
  used_fact_ids: string[];
  generated_by: "llm" | "template";
  warnings?: string[];
}
