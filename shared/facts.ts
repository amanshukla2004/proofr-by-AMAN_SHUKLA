// The only facts an email may use. Built from the database + the user's confirmed profile.
// On the server, /api/draft rebuilds these itself and never trusts facts sent by the browser.
import type { Company, DraftFact, Founder, Profile } from "./types.js";
import { overlapsFor } from "./rank.js";
import { roleLabel, sectorLabel } from "./sectors.js";

export const firstName = (f: Founder) => f.first_name || f.name.split(" ")[0];

export function askText(p: Profile, c: Company): string {
  // "full-stack or ML / AI": lower-case words, keep acronyms
  const roles = p.answers.roles.map(roleLabel).slice(0, 2).map((r) => (/^[A-Z]{2}/.test(r) ? r : r.toLowerCase())).join(" or ");
  const avail = p.answers.availability ? ` (available ${p.answers.availability})` : "";
  switch (p.answers.lookingFor) {
    case "full-time": return `You'd like a full-time ${roles || ""} role at ${c.name}${avail}.`.replace("  ", " ");
    case "founding": return `You'd like to join ${c.name}'s early team${roles ? ` in ${roles}` : ""}${avail}.`;
    case "advice": return `You'd like a short conversation with the founder for advice.`;
    default: return `You'd like a ${roles ? `${roles} ` : ""}internship at ${c.name}${avail}.`;
  }
}

export function buildFacts(p: Profile, c: Company, f: Founder): DraftFact[] {
  const facts: DraftFact[] = [];
  const first = firstName(f);
  const ov = overlapsFor(p, c, f);

  ov.filter((o) => o.kind === "college").forEach((o, i) => facts.push({
    id: `shared.edu.${i}`, kind: "shared", evidence: o.evidence, source_url: o.source_url,
    text: o.scope === "self" ? `You and ${first} both studied at ${o.label}.` : `${c.name}'s founding team includes ${o.label} alumni, and you studied there too.`,
  }));
  ov.filter((o) => o.kind === "company").forEach((o, i) => facts.push({
    id: `shared.co.${i}`, kind: "shared", evidence: o.evidence, source_url: o.source_url,
    text: o.scope === "self" ? `You and ${first} both worked at ${o.label}.` : `${c.name}'s founding team came from ${o.label}, where you also worked.`,
  }));
  const sec = ov.find((o) => o.kind === "sector");
  if (sec) facts.push({ id: "c.sector", kind: "company", text: `${c.name} works in ${sec.label}, a space you want to work in.` });
  const sk = ov.find((o) => o.kind === "skill");
  if (sk) facts.push({ id: "c.skills", kind: "company", text: `${c.name}'s work involves ${sk.label}, which you know.` });

  if (c.one_liner) facts.push({ id: "c.oneliner", kind: "company", text: `${c.name}: ${c.one_liner.replace(/\.$/, "")}.`, source_url: c.source_urls[0] });
  if (c.is_hiring) facts.push({ id: "c.hiring", kind: "company", text: `${c.name} is hiring.`, source_url: c.careers_url ?? c.source_urls[0] });
  if (c.accelerator) facts.push({ id: "c.accelerator", kind: "company", text: `${c.name} is a ${c.accelerator} company.` });
  if (c.founded_year) facts.push({ id: "c.founded", kind: "company", text: `${c.name} was founded in ${c.founded_year}.` });
  facts.push({ id: "f.role", kind: "company", text: `${f.name} is ${f.title || "a founder"} at ${c.name}.`, source_url: f.source_url });

  if (p.name) facts.push({ id: "u.name", kind: "user", text: `Your name is ${p.name}.` });
  p.education.slice(0, 2).forEach((e, i) => facts.push({ id: `u.edu.${i}`, kind: "user",
    text: `You ${e.end_year && e.end_year >= new Date().getFullYear() ? "study" : "studied"} ${[e.degree, e.field].filter(Boolean).join(" in ") || ""} at ${e.institution}${e.end_year ? ` (class of ${e.end_year})` : ""}.`.replace("  ", " ") }));
  p.experience.slice(0, 2).forEach((x, i) => facts.push({ id: `u.exp.${i}`, kind: "user",
    text: `You worked${x.title ? ` as ${x.title}` : ""} at ${x.company}${x.summary ? `: ${x.summary.replace(/\.$/, "")}` : ""}.` }));
  const proud = p.answers.proudProject?.trim() || (p.projects[0] ? `${p.projects[0].name}${p.projects[0].description ? ` (${p.projects[0].description})` : ""}` : "");
  if (proud) {
    const clean = proud.replace(/\.$/, "");
    const startsWithVerb = /^(built|created|developed|designed|engineered|launched|led|shipped)\b/i.test(clean);
    facts.push({ id: "u.project", kind: "user", text: startsWithVerb ? `You ${clean[0].toLowerCase()}${clean.slice(1)}.` : `You built ${clean}.` });
  }
  p.projects.slice(0, 3).forEach((pr, i) => {
    if (i === 0 && !p.answers.proudProject?.trim()) return; // already covered by u.project
    const desc = pr.description ? `: ${pr.description.replace(/\.$/, "")}` : "";
    const lnk = pr.link ? ` (${pr.link})` : "";
    facts.push({ id: `u.project.${i}`, kind: "user", text: `Project ${pr.name}${desc}${lnk}.` });
  });
  (p.achievements ?? []).slice(0, 4).forEach((a, i) => {
    const det = a.detail ? ` — ${a.detail.replace(/\.$/, "")}` : "";
    facts.push({ id: `u.achievement.${i}`, kind: "user", text: `Achievement: ${a.title.replace(/\.$/, "")}${det}.` });
  });
  const pubLinks = [
    p.links.github ? `GitHub: ${p.links.github}` : "",
    p.links.linkedin ? `LinkedIn: ${p.links.linkedin}` : "",
    p.links.portfolio ? `Portfolio: ${p.links.portfolio}` : "",
  ].filter(Boolean);
  if (pubLinks.length) facts.push({ id: "u.links", kind: "user", text: `Your public links: ${pubLinks.join(" | ")}.` });
  if (p.skills.length) facts.push({ id: "u.skills", kind: "user", text: `Your skills include ${p.skills.slice(0, 8).join(", ")}.` });
  facts.push({ id: "ask", kind: "ask", text: askText(p, c) });
  return facts;
}

export const hasUserFacts = (facts: DraftFact[]) => facts.some((f) => f.kind === "user" && f.id !== "u.name");

export { sectorLabel };
