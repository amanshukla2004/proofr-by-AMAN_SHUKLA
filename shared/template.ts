// The no-AI email. Built from the same facts, so it's always true. Used when Groq is off, rate-limited,
// or when the AI draft fails the checker.
import type { Company, Draft, DraftFact, Founder, Profile } from "./types.js";
import { firstName, hasUserFacts } from "./facts.js";
import { roleLabel } from "./sectors.js";

// lower-case the first letter, except acronyms ("AI / ML", "UPI")
const lc = (s: string) => (/^[A-Z]{2}/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
// a one-liner fit to quote: no emoji, no stray spaces, and not one the source cut off mid-sentence
const cleanLine = (s: string) => {
  const t = s.replace(/[\p{Extended_Pictographic}\uFE0F]/gu, "").replace(/\(\s+/g, "(").replace(/\s+\)/g, ")").replace(/\s+/g, " ").trim().replace(/[.!]+$/, "");
  return /(\.\.\.|…)$/.test(t) || t.length < 8 ? "" : lc(t);
};
export const USER_GAP = "[Add one line about yourself: what you've built or studied]";

export function templateDraft(p: Profile, c: Company, f: Founder, facts: DraftFact[], kind: "first" | "follow_up" = "first"): Draft {
  const first = firstName(f);
  const used: string[] = [];
  const get = (id: string) => { const x = facts.find((y) => y.id === id); if (x) used.push(id); return x; };
  const me = p.name ? p.name.split(" ")[0] : "";
  const role = p.answers.roles[0] ? roleLabel(p.answers.roles[0]) : "";

  if (kind === "follow_up") {
    get("ask");
    return {
      subject: `Re: ${c.name}`,
      body: `Hi ${first},\n\nJust floating this back up in case it got buried. I'd still love to hear your thoughts, even a one-line reply would mean a lot.\n\nThanks,\n${p.name || "[Your name]"}`,
      used_fact_ids: used, generated_by: "template",
    };
  }

  const college = facts.find((x) => x.id === "shared.edu.0");
  const company = facts.find((x) => x.id === "shared.co.0");
  const coName = company?.text.match(/worked at (.+?)\.$|came from (.+?), where/)?.slice(1).find(Boolean) ?? "";
  const lines: string[] = [];

  // opener: the strongest true overlap
  let sharedInst = "";
  if (college) {
    used.push(college.id);
    const inst = college.text.match(/at (.+?)\.$|includes (.+?) alumni/);
    sharedInst = inst?.[1] || inst?.[2] || "";
    lines.push(college.text.startsWith("You and")
      ? `We're both from ${sharedInst}, so I hope you don't mind a note from a fellow alum.`
      : `I noticed ${c.name}'s founding team has ${sharedInst} roots, and I studied there too.`);
  } else if (company) {
    used.push(company.id);
    lines.push(company.text.startsWith("You and")
      ? `We both spent time at ${coName}, which is partly why ${c.name} caught my eye.`
      : `${c.name}'s founding team came from ${coName}, where I've worked too, which is partly why it caught my eye.`);
  }
  const oneFact = facts.find((x) => x.id === "c.oneliner");
  const oneText = oneFact ? cleanLine(oneFact.text.replace(`${c.name}: `, "")) : "";
  if (oneText) { get("c.oneliner"); lines.push(`I've been following what you're building at ${c.name} (${oneText}).`); }

  // about me (skip the college if the opener already said it)
  const edu = facts.find((x) => x.id === "u.edu.0" && !(sharedInst && x.text.includes(sharedInst)));
  const exp = facts.find((x) => x.id === "u.exp.0");
  const proj = facts.find((x) => x.id === "u.project");
  const bits: string[] = [];
  if (edu) { used.push(edu.id); bits.push(edu.text.replace(/^You (study|studied) /, (_m, v) => (v === "study" ? "I'm studying " : "I studied ")).replace(/\.$/, "")); }
  if (exp) { used.push(exp.id); bits.push(exp.text.replace(/^You worked/, "I worked").replace(/^I worked as (?!(?:a|an|the) )(\w)/i, (_m, ch: string) => `I worked as ${/[aeiou]/i.test(ch) ? "an" : "a"} ${ch}`).replace(/:.*$/, "").replace(/\.$/, "")); }
  if (proj) { used.push(proj.id); bits.push(`recently I ${proj.text.replace(/^You built /, "built ").replace(/\.$/, "")}`); }
  if (bits.length) {
    const said = bits.length > 1 ? `${bits.slice(0, -1).join(", ")}, and ${bits.at(-1)}` : bits[0];
    // "I'm Asha. I studied X, I worked as Y, and recently I built Z." (one "and", never two)
    lines.push(me ? `I'm ${me}. ${cap(said)}.` : `${cap(said)}.`);
  } else {
    const sk = facts.find((x) => x.id === "u.skills");
    if (sk) { used.push(sk.id); lines.push(`${me ? `I'm ${me}, and I` : "I"} work mostly with ${sk.text.replace(/^Your skills include /, "").replace(/\.$/, "")}.`); }
  }
  if (!hasUserFacts(facts)) lines.push(USER_GAP);

  const sec = get("c.sector");
  if (sec) lines.push(`I want to work on ${lc(sec.text.match(/works in (.+?),/)?.[1] ?? "this")} problems, and ${c.name} is building exactly that.`);

  // the ask
  get("ask");
  const ask = (() => {
    switch (p.answers.lookingFor) {
      case "full-time": return `Would you be open to a short chat about ${role ? `${lc(role)} ` : ""}roles at ${c.name}?`;
      case "founding": return `Would you be open to a short chat about joining ${c.name}'s early team?`;
      case "advice": return `Would you be open to a 15-minute call? I'd value your advice on breaking into this space.`;
      default: return `Would you be open to a 15-minute chat about ${role ? `${lc(role)} ` : ""}internships at ${c.name}?`;
    }
  })();
  lines.push(ask);

  const what = p.answers.lookingFor === "advice" ? "a quick question" : p.answers.lookingFor === "full-time" ? `${role ? `${lc(role)} ` : ""}roles`
    : p.answers.lookingFor === "founding" ? "joining the early team" : `${role ? `${lc(role)} ` : ""}internship`;
  const plain = p.answers.lookingFor === "founding" ? `Joining the early team at ${c.name}?`
    : p.answers.lookingFor === "advice" ? `A quick question about ${c.name}`
    : cap(`${role ? `${role} ` : ""}${p.answers.lookingFor === "full-time" ? "role" : "internship"} at ${c.name}?`);
  const subject = college?.text.startsWith("You and") && sharedInst
    ? `Fellow ${sharedInst} alum: ${what} at ${c.name}?`
    : company?.text.startsWith("You and") && coName ? `Ex-${coName} → ${c.name}`
    : plain;

  return {
    subject: subject.replace(/\s+/g, " ").trim(),
    body: `Hi ${first},\n\n${lines.join("\n\n")}\n\nThanks,\n${p.name || "[Your name]"}`,
    used_fact_ids: [...new Set(used)],
    generated_by: "template",
    warnings: hasUserFacts(facts) ? [] : ["no_user_facts"],
  };
}
