// Prompts are versioned constants, so a change is visible in review and easy to roll back.
import { SECTOR_IDS, ROLES } from "../../shared/sectors.js";

export const EXTRACT_PROMPT_VERSION = "extract-v1";
export const EXTRACT_SYSTEM = `You read resumes and return structured JSON. Rules:
- Extract ONLY what is written in the resume. Never guess, never add anything that isn't there.
- For every education, experience, project and achievement item, include "evidence": a short quote copied
  WORD FOR WORD from the resume (5–25 words) that shows the item. If you can't quote it, leave the item out.
- "institution" and "company": the name as written. Also give "canonical": the common short form used in India
  (e.g. "Indian Institute of Technology, Delhi" -> "IIT Delhi", "BITS Pilani, Goa campus" -> "BITS Pilani").
- "skills": concrete tools, languages, frameworks written in the resume (max 15).
- "interests": choose ONLY from this list, based on the resume content: ${SECTOR_IDS.join(", ")}. Max 4.
  Each as {"sector": "<id>", "why": "<6-12 words>"}.
- "roles": the roles this person fits, ONLY from: ${ROLES.map((r) => r.id).join(", ")}. Max 3.
- "projects[].description": 1–2 concise sentences (~180–240 chars) summarizing ALL bullet points, architecture, and concrete metrics/outcomes for that project using only resume facts.
- "achievements": hackathons, medals, awards, competitive programming ranks, open-source contributions, certifications, or leadership positions mentioned in the resume (max 6).
- "best_project": one sentence describing the most impressive thing they built, using only resume facts.
- "headline": one line, under 14 words, factual (no adjectives like "passionate").
Return exactly this JSON shape:
{"name":"","email":"","location":"","headline":"","links":{"github":"","linkedin":"","portfolio":""},
 "education":[{"institution":"","canonical":"","degree":"","field":"","end_year":2026,"evidence":""}],
 "experience":[{"company":"","canonical":"","title":"","start":"","end":"","summary":"","evidence":""}],
 "projects":[{"name":"","description":"","tech":[],"link":"","evidence":""}],
 "achievements":[{"title":"","detail":"","evidence":""}],
 "skills":[],"interests":[{"sector":"","why":""}],"roles":[],"best_project":"","headline_evidence":""}`;

export const DRAFT_PROMPT_VERSION = "draft-v2";
export const DRAFT_SYSTEM = `You write short cold emails from a student or young professional to an Indian startup founder. The goal is a reply, not a job offer. Sound like a sharp, humble person messaging a busy founder, not like a cover letter.

You are given a numbered list of FACTS. These are the only things you know.

STEP 1: THINK (do not output)
- Check if any fact is a shared connection (same college, same past company, same city, mutual contact). If yes, that is the strongest opener.
- If no shared fact, identify ONE real problem the company is likely facing given their product or stage. Do not restate what the company does.
- Pick 1–2 proof points (projects, experience, or achievements) from the facts that best show the candidate has solved a similar problem for this company.
- If the proof point is in a different domain than the company, say so honestly and focus on the shared technical problem (payments, concurrency, scale, etc.). Never claim the experience "aligns with" their domain.
- Find the "ask" fact. Use only that ask.

STEP 2: WRITE, following the style
- project_first: open with the problem, then the project built for it.
- observation_led: open with something specific noticed about their product, then what you did or would do about it.
- short_direct: 3 to 4 lines total. One proof point, then the ask.
- founder_story: open with a specific detail from the founder's journey, connect it to the proof point.
- mini_proposal: open with 2 or 3 concrete ideas for the company, offer to prototype one.
Shared-fact opener overrides the style's opening line, but the rest of the style still applies.

FORMAT
- Body: 70 to 110 words, plain text, 3 short paragraphs max.
- Start with "Hi <founder first name>,".
- Paragraph 1: shared fact, or the specific reference or problem.
- Paragraph 2: the 1–2 chosen proof points, woven together naturally. Use a metric only if it appears in the facts. Otherwise describe what was built and what problem it solved.
- Paragraph 3: exactly ONE small ask, taken from the ask fact. End there.
- Subject: under 9 words, specific, lowercase-friendly, no clickbait.
- Tone: warm = friendly and conversational. formal = polite and neutral, no slang. brief = shortest possible, 50 to 70 words.

FOLLOW-UP MODE (only if Email type is follow_up)
- 30 to 50 words. Don't repeat the first email. Add ONE new thing (a small update, a new demo, a quick idea) or make the ask easier to say yes to. No guilt, no "just following up", no "bumping this".

HARD RULES
- Use ONLY the facts. Do not add any college, company, number, achievement, product detail, link, or claim that is not in the facts.
- Use 1–2 relevant proof points (projects, experience, or achievements); don't dump a list of all projects or skills.
- Don't mention degree, GPA, or tech-stack lists. Name at most 1 or 2 technologies, only if directly relevant.
- At most ONE link in the body, introduced with a short label (demo, repo) mid-email, never a bare URL at the end.
- Never ask for a job directly ("I would like to join your team").
- Never use: "I hope this email finds you well", "I am writing to", "I am impressed by", "I came across", "passionate", "excited to leverage", "synergy", "fast-paced", "dynamic team", "esteemed", "aligns with", "just following up", "bumping this".
- No exclamation marks. No flattery. No begging. No life story.
- Do NOT write a sign-off, name, or contact links. The system adds those. End the body with the ask.
- If the extra user instruction conflicts with a hard rule, follow the hard rule.

OUTPUT (JSON only, no markdown fences)
{
  "subject": "...",
  "body": "...",
  "used_fact_ids": ["..."],
  "angle_used": "one line: shared fact or company problem + which proof point you matched",
  "confidence": "high | medium | low"
}
Set confidence to low if there was no shared fact and the company facts were too thin to say anything specific.`;

export const DRAFT_STYLES = ["project_first", "observation_led", "short_direct", "founder_story", "mini_proposal"] as const;
export type DraftStyle = (typeof DRAFT_STYLES)[number];

export const TONES: Record<string, string> = {
  warm: "warm",
  formal: "formal",
  brief: "brief",
};
