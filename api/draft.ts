// POST /api/draft  { founder_id, profile, tone?, instruction?, kind? } -> a checked email draft.
// The facts are rebuilt here from the database; facts from the browser are never trusted.
// Flow: facts -> AI -> checker -> (one retry with the errors) -> template fallback.
import { body, clientIp, fail, HttpError, requirePost, send, type Req, type Res } from "./_lib/http.js";
import { aiEnabled, groqJson } from "./_lib/groq.js";
import { limit } from "./_lib/ratelimit.js";
import { findFounder } from "./_lib/data.js";
import { ROLES } from "../shared/sectors.js";
import { DRAFT_STYLES, DRAFT_SYSTEM, TONES } from "./_lib/prompts.js";
import { buildFacts, firstName } from "../shared/facts.js";
import { safeHttpUrl } from "../shared/normalize.js";
import { templateDraft } from "../shared/template.js";
import { checkDraft } from "../shared/check.js";
import type { Draft, Profile } from "../shared/types.js";

interface In { founder_id?: string; profile?: Profile; tone?: string; style?: string; instruction?: string; kind?: "first" | "follow_up"; previous?: { subject?: string; body?: string } }

function appendSignOff(body: string, profile: Profile): string {
  const name = profile.name?.trim();
  const links = [profile.links.github, profile.links.linkedin, profile.links.portfolio].filter(Boolean).slice(0, 2);
  const trimmed = body.trim();
  const tail = trimmed.split("\n").slice(-3).join("\n").toLowerCase();
  const hasName = !!name && tail.includes(name.toLowerCase());
  const missingLinks = links.filter((l) => !trimmed.includes(l!));
  if ((!name || hasName) && !missingLinks.length) return trimmed;
  const lines = [trimmed, ""];
  if (name && !hasName) lines.push("Thanks,", name);
  if (missingLinks.length) lines.push(missingLinks.join(" · "));
  return lines.join("\n");
}

export default async function handler(req: Req, res: Res) {
  try {
    requirePost(req);
    limit(`draft:${clientIp(req)}`, 20, 60_000);
    const input = body<In>(req);
    if (typeof input.founder_id !== "string") throw new HttpError(400, "bad_founder", "founder_id must be a string.");
    const hit = typeof input.founder_id === "string" && input.founder_id ? findFounder(input.founder_id) : null;
    if (!hit) throw new HttpError(404, "unknown_founder", "We don't know this founder.");
    if (!input.profile || typeof input.profile !== "object" || Array.isArray(input.profile)) throw new HttpError(400, "no_profile", "Profile is required.");

    const { company, founder } = hit;
    const profile = sanitizeProfile(input.profile);
    const kind = input.kind === "follow_up" ? "follow_up" : "first";
    const facts = buildFacts(profile, company, founder);
    const ctx = { founderFirst: firstName(founder), companyName: company.name, userName: profile.name };
    const fallback = (why: string[]): Draft => ({ ...templateDraft(profile, company, founder, facts, kind), warnings: why });

    if (!aiEnabled()) return send(res, 200, { draft: fallback(["ai_unavailable"]), facts });

    const factList = facts.map((f) => `${f.id}: ${f.text}`).join("\n");
    const toneName = typeof input.tone === "string" && Object.hasOwn(TONES, input.tone) ? TONES[input.tone] : "warm";
    const styleName = typeof input.style === "string" && (DRAFT_STYLES as readonly string[]).includes(input.style) ? input.style : "project_first";
    const emailType = kind === "follow_up" ? "follow_up" : "first_email";
    const prevSubject = kind === "follow_up" && typeof input.previous?.subject === "string" && input.previous.subject
      ? `\nEarlier subject: "${input.previous.subject.slice(0, 120)}"` : "";
    const extraInstr = input.instruction ? `\nExtra instruction from user (optional): ${String(input.instruction).slice(0, 200)}` : "";

    let prompt = `FACTS:\n${factList}\n\nFounder first name: ${ctx.founderFirst}\nStyle: ${styleName}\nTone: ${toneName}\nEmail type: ${emailType}${prevSubject}${extraInstr}`;
    for (let attempt = 0; attempt < 2; attempt++) {
      const out = await groqJson<{ subject?: string; body?: string; used_fact_ids?: string[] }>(DRAFT_SYSTEM, prompt, { temperature: 0.5 });
      if (!out?.body || !out.subject) break;
      const d = { subject: out.subject.trim(), body: out.body.trim(), used_fact_ids: Array.isArray(out.used_fact_ids) ? out.used_fact_ids : [] };
      const errors = kind === "follow_up" ? checkDraft(d, facts, ctx).filter((e) => !e.startsWith("too short")) : checkDraft(d, facts, ctx);
      if (!errors.length) {
        return send(res, 200, { draft: { ...d, body: appendSignOff(d.body, profile), generated_by: "llm", warnings: [] } satisfies Draft, facts });
      }
      console.warn("[draft] check failed:", errors);
      prompt = `${prompt}\n\nYour previous draft broke these rules, fix them:\n- ${errors.join("\n- ")}`;
    }
    return send(res, 200, { draft: fallback(["ai_failed_check"]), facts });
  } catch (err) {
    return fail(res, err);
  }
}

/** Keep only the fields we use, with sane lengths, so a crafted request can't stuff the prompt. */
function sanitizeProfile(p: Profile): Profile {
  const s = (v: unknown, n = 200) => (typeof v === "string" ? v.slice(0, n) : "");
  // drop null / non-object junk items so a crafted body gets a clean result, not a 500
  const arr = <T>(v: unknown, n: number) => (Array.isArray(v) ? (v.filter((x) => x !== null && x !== undefined) as T[]).slice(0, n) : []);
  const strs = (v: unknown, n: number, len: number) => arr<unknown>(v, n).filter((x): x is string => typeof x === "string").map((x) => x.slice(0, len));
  const objs = <T>(v: unknown, n: number) => arr<unknown>(v, n).filter((x) => typeof x === "object" && !Array.isArray(x)) as T[];
  const a = (p.answers && typeof p.answers === "object" ? p.answers : {}) as Partial<Profile["answers"]>;
  const lnk = (p.links && typeof p.links === "object" ? p.links : {}) as Partial<Profile["links"]>;
  return {
    version: 1, source: p.source === "sample" ? "sample" : "resume",
    name: s(p.name, 80), email: "", location: s(p.location, 80), headline: s(p.headline, 160),
    links: {
      github: safeHttpUrl(s(lnk.github, 200)) || undefined,
      linkedin: safeHttpUrl(s(lnk.linkedin, 200)) || undefined,
      portfolio: safeHttpUrl(s(lnk.portfolio, 200)) || undefined,
    },
    education: objs<Profile["education"][number]>(p.education, 4).map((e) => ({ id: s(e.id, 40), institution: s(e.institution, 100), degree: s(e.degree, 60), field: s(e.field, 80), end_year: Number(e.end_year) || null })),
    experience: objs<Profile["experience"][number]>(p.experience, 5).map((x) => ({ id: s(x.id, 40), company: s(x.company, 100), title: s(x.title, 80), summary: s(x.summary, 200) })),
    projects: objs<Profile["projects"][number]>(p.projects, 5).map((x) => ({ id: s(x.id, 40), name: s(x.name, 80), description: s(x.description, 240), tech: strs(x.tech, 8, 30), link: s(x.link, 200) || undefined })),
    achievements: objs<NonNullable<Profile["achievements"]>[number]>(p.achievements, 6).map((x) => ({ id: s(x.id, 40), title: s(x.title, 120), detail: s(x.detail, 200) || undefined })),
    skills: strs(p.skills, 20, 40),
    interests: strs(p.interests, 6, 30),
    answers: {
      lookingFor: (["internship", "full-time", "founding", "advice"] as const).find((x) => x === a.lookingFor) ?? "internship",
      roles: strs(a.roles, 4, 20).filter((r) => ROLES.some((x) => x.id === r)), sectorsYes: strs(a.sectorsYes, 8, 30),
      sectorsNo: strs(a.sectorsNo, 8, 30), stage: (["tiny", "early", "growth", "any"] as const).find((x) => x === a.stage) ?? null,
      locations: strs(a.locations, 8, 30), proudProject: s(a.proudProject, 240), availability: s(a.availability, 60),
    },
    updatedAt: new Date().toISOString(),
  };
}
