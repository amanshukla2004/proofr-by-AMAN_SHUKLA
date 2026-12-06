// POST /api/extract  { text } -> the user's profile facts, parsed by AI and checked against the resume.
// The AI must quote the resume for every item; anything it can't back with a quote is dropped.
import { body, clientIp, fail, HttpError, requirePost, send, type Req, type Res } from "./_lib/http.js";
import { aiEnabled, groqJson } from "./_lib/groq.js";
import { limit } from "./_lib/ratelimit.js";
import { EXTRACT_SYSTEM } from "./_lib/prompts.js";
import { canon, safeHttpUrl, squash } from "../shared/normalize.js";
import { ROLES, SECTOR_IDS } from "../shared/sectors.js";

interface RawItem { [k: string]: unknown; evidence?: string }
interface Raw {
  name?: string; email?: string; location?: string; headline?: string;
  links?: Record<string, string>;
  education?: RawItem[]; experience?: RawItem[]; projects?: RawItem[]; achievements?: RawItem[];
  skills?: string[]; interests?: { sector?: string; why?: string }[]; roles?: string[]; best_project?: string;
}

const MIN_CHARS = 200;
const MAX_CHARS = 20_000;
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/** Is this quote really in the resume? Case, spacing and punctuation are ignored; a near-complete match also counts. */
export function quoteInText(quote: string, text: string): boolean {
  const q = squash(quote);
  if (q.length < 4) return false;
  const t = ` ${squash(text)} `;
  if (t.includes(` ${q} `) || t.includes(q)) return true;
  const words = q.split(" ").filter((w) => w.length > 2);
  if (words.length < 3) return false;
  const found = words.filter((w) => t.includes(` ${w} `)).length;
  return found / words.length >= 0.85;
}

const nameInText = (name: string, text: string) => !!name && ` ${squash(text)} `.includes(` ${squash(name)} `);

export default async function handler(req: Req, res: Res) {
  try {
    requirePost(req);
    limit(`extract:${clientIp(req)}`, 6, 60_000);
    const { text: rawText } = body<{ text?: string }>(req);
    const text = str(rawText).slice(0, MAX_CHARS);
    if (text.length < MIN_CHARS) {
      // An AI given almost nothing invents a plausible resume, so we don't call it at all.
      throw new HttpError(422, "unreadable", "We couldn't read enough text from this file. It may be a scanned image.", { fallback: "form" });
    }
    if (!aiEnabled()) throw new HttpError(503, "ai_unavailable", "AI parsing is switched off.", { fallback: "form" });

    const raw = await groqJson<Raw>(EXTRACT_SYSTEM, `RESUME:\n"""\n${text}\n"""`, { temperature: 0, timeoutMs: 25_000 });
    if (!raw) throw new HttpError(503, "ai_failed", "The AI couldn't read this resume right now.", { fallback: "form" });

    let dropped = 0;
    const keep = <T>(items: RawItem[] | undefined, nameKey: string, build: (x: RawItem) => T): T[] =>
      (items || []).flatMap((x) => {
        const ok = quoteInText(str(x.evidence), text) && nameInText(str(x[nameKey]), text);
        if (!ok) { dropped++; return []; }
        return [build(x)];
      });

    const education = keep(raw.education, "institution", (x) => ({
      id: crypto.randomUUID(),
      institution: canon(str(x.canonical) || str(x.institution), "institution"),
      degree: str(x.degree) || undefined, field: str(x.field) || undefined,
      end_year: Number(x.end_year) || null, evidence: str(x.evidence),
    }));
    const experience = keep(raw.experience, "company", (x) => ({
      id: crypto.randomUUID(),
      company: canon(str(x.canonical) || str(x.company), "company"),
      title: str(x.title) || undefined, start: str(x.start) || undefined, end: str(x.end) || undefined,
      summary: str(x.summary) || undefined, evidence: str(x.evidence),
    }));
    const normUrl = (u: string) => u.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/+$/, "");
    const urlInText = (u: string) => {
      const clean = normUrl(u);
      if (!clean) return false;
      return text.toLowerCase().includes(clean.toLowerCase()) || nameInText(clean, text);
    };

    const projects = keep(raw.projects, "name", (x) => {
      const link = str(x.link);
      const safeLink = link && urlInText(link) ? safeHttpUrl(link) : null;
      return {
        id: crypto.randomUUID(), name: str(x.name), description: str(x.description) || undefined,
        tech: Array.isArray(x.tech) ? (x.tech as unknown[]).map(str).filter(Boolean).slice(0, 8) : [],
        link: safeLink || undefined, evidence: str(x.evidence),
      };
    });
    const achievements = (raw.achievements || []).flatMap((x) => {
      const title = str(x.title);
      const ev = str(x.evidence);
      if (!title || !quoteInText(ev, text)) { dropped++; return []; }
      return [{ id: crypto.randomUUID(), title, detail: str(x.detail) || undefined, evidence: ev }];
    }).slice(0, 6);
    const skills = [...new Set((raw.skills || []).map(str).filter((s) => s && nameInText(s, text)))].slice(0, 15);
    const interests = (raw.interests || []).map((i) => str(i.sector)).filter((s) => SECTOR_IDS.includes(s)).slice(0, 4);
    const roles = (raw.roles || []).map(str).filter((r) => ROLES.some((x) => x.id === r)).slice(0, 3);
    const links = Object.fromEntries(
      Object.entries(raw.links || {}).flatMap(([k, v]) => {
        const s = str(v);
        const safe = s && urlInText(s) ? safeHttpUrl(s) : null;
        return safe ? [[k, safe]] : [];
      }),
    );
    const rawEmail = str(raw.email).replace(/^mailto:/i, "");

    return send(res, 200, {
      profile: {
        name: nameInText(str(raw.name), text) ? str(raw.name) : "",
        email: rawEmail && text.toLowerCase().includes(rawEmail.toLowerCase()) ? rawEmail : "",
        location: str(raw.location),
        headline: str(raw.headline),
        links, education, experience, projects, achievements, skills, interests,
      },
      suggestions: { roles, proudProject: str(raw.best_project) },
      checked: { dropped },
      extracted_by: "llm",
    });
  } catch (err) {
    return fail(res, err);
  }
}
