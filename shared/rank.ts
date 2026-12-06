// Matching and ranking. A pure function of (profile, database), so it's instant, explainable and deterministic.
// Design: project-context/12-matching-and-ranking.md
import type { Company, Founder, Match, Overlap, Profile, ScorePart } from "./types.js";
import { canon, city, squash } from "./normalize.js";
import { ROLES, TECH_HEAVY, sectorLabel } from "./sectors.js";

export type StageBucket = "tiny" | "early" | "growth";

export function stageBucket(c: Company): StageBucket {
  if (c.team_size && c.team_size <= 10) return "tiny";
  const s = (c.stage || "").toLowerCase();
  if (s === "growth" || s === "public") return "growth";
  if (c.team_size && c.team_size > 300) return "growth";
  return "early";
}

export function stageLabel(c: Company): string {
  const s = (c.stage || "").toLowerCase();
  const map: Record<string, string> = { seed: "Seed", early: "Early stage", "series-a": "Series A", growth: "Growth", public: "Public" };
  return map[s] ?? "Early stage";
}

const GENERIC_SKILLS = new Set(["c", "r", "go", "git", "ai", "ml", "excel", "english", "communication", "leadership", "teamwork", "html", "css"]);

function userSkillWords(p: Profile): string[] {
  const raw = [...p.skills, ...p.projects.flatMap((x) => x.tech ?? [])];
  return [...new Set(raw.map((s) => s.trim()).filter((s) => s.length >= 3 && !GENERIC_SKILLS.has(s.toLowerCase())))];
}

function companyText(c: Company) {
  return ` ${squash([c.one_liner, c.description, c.sectors.join(" ")].filter(Boolean).join(" "))} `;
}

const isTechnicalTitle = (t: string | null) => /cto|tech|engineer|architect|chief technology/i.test(t || "");
const isCeoTitle = (t: string | null) => /ceo|chief executive/i.test(t || "");

/** What a user and one founder (and their company) genuinely share. */
export function overlapsFor(p: Profile, c: Company, f: Founder): Overlap[] {
  const out: Overlap[] = [];
  const myColleges = new Set(p.education.map((e) => squash(canon(e.institution, "institution"))));
  for (const e of f.education) {
    if (myColleges.has(squash(e.name)) && !out.some((o) => o.kind === "college" && o.label === e.name && o.scope === "self")) {
      out.push({ kind: "college", label: e.name, strength: e.scope === "self" ? "strong" : "medium",
        scope: e.scope, evidence: e.evidence, source_url: e.source_url });
    }
  }
  const myCompanies = new Set(p.experience.map((x) => squash(canon(x.company, "company"))));
  for (const pc of f.past_companies) {
    if (myCompanies.has(squash(pc.name)) && !out.some((o) => o.kind === "company" && o.label === pc.name)) {
      out.push({ kind: "company", label: pc.name, strength: pc.scope === "self" ? "strong" : "medium",
        scope: pc.scope, evidence: pc.evidence, source_url: pc.source_url });
    }
  }
  const wanted = new Set([...p.answers.sectorsYes, ...p.interests]);
  const sec = c.sectors.find((s) => wanted.has(s));
  if (sec) out.push({ kind: "sector", label: sectorLabel(sec), strength: p.answers.sectorsYes.includes(sec) ? "medium" : "weak" });
  const text = companyText(c);
  const skills = userSkillWords(p).filter((s) => text.includes(` ${squash(s)} `)).slice(0, 3);
  if (skills.length) out.push({ kind: "skill", label: skills.join(", "), strength: "weak" });
  const cc = city(c.hq_city);
  if (cc && p.answers.locations.includes(cc)) out.push({ kind: "city", label: cc, strength: "weak" });
  if (p.answers.stage && p.answers.stage !== "any" && p.answers.stage === stageBucket(c)) {
    out.push({ kind: "stage", label: stageLabel(c), strength: "weak" });
  }
  return out;
}

function connectionPoints(ov: Overlap[]): number {
  let pts = 0;
  for (const o of ov) {
    if (o.kind === "college") pts += o.scope === "self" ? 20 : 12;
    if (o.kind === "company") pts += o.scope === "self" ? 15 : 9;
  }
  return Math.min(30, pts);
}

/** Which founder at a company the user should write to. */
function pickFounder(p: Profile, c: Company): { founder: Founder; overlaps: Overlap[] } {
  const technical = p.answers.roles.some((r) => ROLES.find((x) => x.id === r)?.technical);
  const scored = c.founders.map((f) => {
    const ov = overlapsFor(p, c, f);
    let s = connectionPoints(ov) * 10;
    if (technical && isTechnicalTitle(f.title)) s += 6;
    if (!technical && isCeoTitle(f.title)) s += 6;
    if ((c.team_size ?? 99) <= 20 && isCeoTitle(f.title)) s += 4;
    s += (f.email?.confidence ?? 0) * 5;
    return { founder: f, overlaps: ov, s };
  });
  scored.sort((a, b) => b.s - a.s);
  return scored[0];
}

export function personalisation(p: Profile | null): Match["personalised"] {
  if (!p) return "none";
  const facts = p.education.length + p.experience.length + p.skills.length > 0;
  const a = p.answers;
  const prefs = a.sectorsYes.length + a.roles.length + a.locations.length > 0 || (!!a.stage && a.stage !== "any");
  if (facts && prefs) return "full";
  if (prefs) return "preferences";
  if (facts) return "resume";
  return "none";
}

export function scoreCompany(p: Profile, c: Company): Match | null {
  const a = p.answers;
  // hard filter: the company's main sector is one the user asked to skip
  if (c.sectors[0] && a.sectorsNo.includes(c.sectors[0])) return null;
  if (!c.founders.length) return null;

  const { founder, overlaps } = pickFounder(p, c);
  const parts: ScorePart[] = [];
  const add = (label: string, points: number) => { if (points) parts.push({ label, points: Math.round(points) }); };

  // fit (≤ 55)
  const yes = c.sectors.find((s) => a.sectorsYes.includes(s));
  const inferred = !yes && c.sectors.find((s) => p.interests.includes(s));
  if (yes) add(`${sectorLabel(yes)}: a sector you chose`, 20);
  else if (inferred) add(`${sectorLabel(inferred)}: from your background`, 10);
  const technical = a.roles.some((r) => ROLES.find((x) => x.id === r)?.technical);
  if (technical && c.sectors.some((s) => TECH_HEAVY.has(s))) add("Tech-heavy product, fits your role", 5);
  if (c.is_hiring) add("Hiring right now", 5);
  if (a.stage && a.stage !== "any" && a.stage === stageBucket(c)) add(`${stageLabel(c)}: your preferred stage`, 10);
  const skill = overlaps.find((o) => o.kind === "skill");
  if (skill) add(`Builds with ${skill.label}`, Math.min(10, 4 * skill.label.split(",").length));
  const cc = city(c.hq_city);
  if (cc && a.locations.includes(cc)) add(`Based in ${cc}`, 5);

  // personal connection (≤ 30)
  const conn = connectionPoints(overlaps);
  if (conn) add("Shared background", conn);

  // quality (≤ 10) and reachability (±5)
  add("Worth working at (our research)", (c.want_score || 0) * 0.1);
  const st = founder.email?.status;
  if (founder.email && (st === "valid" || founder.email.method === "published")) add("Verified email", 5);
  else if (founder.email) add("Likely email", 2);
  else add("No email found", -5);

  const score = parts.reduce((s, x) => s + x.points, 0);
  return { company: c, founder, score, parts, overlaps, reasons: reasonsFor(c, founder, overlaps), personalised: personalisation(p) };
}

function reasonsFor(c: Company, f: Founder, ov: Overlap[]): string[] {
  const r: string[] = [];
  for (const o of ov) {
    if (o.kind === "college") r.push(o.scope === "self" ? `Fellow ${o.label} alum` : `${o.label} founding team`);
    if (o.kind === "company") r.push(o.scope === "self" ? `Both ex-${o.label}` : `Team from ${o.label}`);
  }
  const sec = ov.find((o) => o.kind === "sector");
  if (sec) r.push(`${sec.label}, your interest`);
  const bits = [stageLabel(c), c.accelerator, c.is_hiring ? "hiring" : null].filter(Boolean);
  r.push(bits.join(" · "));
  const sk = ov.find((o) => o.kind === "skill");
  if (sk && r.length < 4) r.push(`Uses ${sk.label}`);
  return r.slice(0, 4);
}

/** Cold start: no usable profile, so rank by our research only, mixing sectors so it's explorable. */
function coldStart(companies: Company[]): Match[] {
  const base = companies
    .filter((c) => c.founders.length)
    .map((c): Match => {
      const f = [...c.founders].sort((a, b) => (b.email?.confidence ?? 0) - (a.email?.confidence ?? 0))[0];
      const reach = f.email ? (f.email.status === "valid" ? 5 : 2) : -5;
      return { company: c, founder: f, score: Math.round(c.want_score * 0.6 + reach),
        parts: [{ label: "Worth working at (our research)", points: Math.round(c.want_score * 0.6) }, { label: "Reachability", points: reach }],
        overlaps: [], reasons: reasonsFor(c, f, []), personalised: "none" };
    })
    .sort((a, b) => b.score - a.score);
  // no more than 2 in a row from the same main sector
  const out: Match[] = [];
  const pool = [...base];
  while (pool.length) {
    const last2 = out.slice(-2).map((m) => m.company.sectors[0]);
    const i = pool.findIndex((m) => !(last2.length === 2 && last2.every((s) => s === m.company.sectors[0])));
    out.push(pool.splice(i === -1 ? 0 : i, 1)[0]);
  }
  return out;
}

export function rank(p: Profile | null, companies: Company[]): Match[] {
  if (!p || personalisation(p) === "none") return coldStart(companies);
  return companies
    .map((c) => scoreCompany(p, c))
    .filter((m): m is Match => !!m)
    .sort((a, b) => b.score - a.score || b.company.want_score - a.company.want_score);
}
