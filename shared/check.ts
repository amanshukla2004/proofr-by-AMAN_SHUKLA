// The draft checker: an AI draft is only shown if it doesn't claim anything outside its facts.
import type { DraftFact } from "./types.js";
import { allVariants, squash } from "./normalize.js";

const VARIANTS = [...allVariants("institution"), ...allVariants("company")];

export interface CheckContext { founderFirst: string; companyName: string; userName?: string }

export function checkDraft(d: { subject: string; body: string; used_fact_ids: string[] }, facts: DraftFact[], ctx: CheckContext): string[] {
  const errors: string[] = [];
  const ids = new Set(facts.map((f) => f.id));
  const factText = ` ${squash(facts.map((f) => f.text).join(" "))} ${squash(ctx.companyName)} ${squash(ctx.userName || "")} `;
  const text = `${d.subject}\n${d.body}`;

  // 1. cited facts must exist
  for (const id of d.used_fact_ids || []) if (!ids.has(id)) errors.push(`cites unknown fact "${id}"`);

  // 2. every college / company named must appear in the facts
  const seen = new Set<string>();
  for (const { variant, canon } of VARIANTS) {
    if (seen.has(canon)) continue;
    const caseSensitive = variant.length <= 5 || canon === variant;
    const re = new RegExp(`(?<![\\w-])${variant.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\w-])`, caseSensitive ? "" : "i");
    if (re.test(text)) {
      seen.add(canon);
      if (!factText.includes(` ${squash(canon)} `) && !factText.includes(` ${squash(variant)} `)) errors.push(`mentions "${variant}", which isn't in the facts`);
    }
  }

  // 3. years and big numbers must come from the facts (small numbers like "15-minute" are fine)
  for (const m of text.matchAll(/\b(19|20)\d{2}\b|\b\d{3,}\b|\b\d+(\.\d+)?\s?(%|x|k|m|cr|crore|lakh|million|billion)\b/gi)) {
    if (!factText.includes(squash(m[0]))) errors.push(`number "${m[0]}" isn't in the facts`);
  }

  // 4. shape
  const words = d.body.trim().split(/\s+/).length;
  if (words < 30) errors.push(`too short (${words} words)`);
  if (words > 170) errors.push(`too long (${words} words)`);
  if (!new RegExp(`\\b${ctx.founderFirst.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(d.body)) errors.push("doesn't greet the founder by name");
  if (/\{[^}]*\}|\[(name|company|insert)[^\]]*\]/i.test(text)) errors.push("contains a placeholder");
  if (!d.subject?.trim()) errors.push("empty subject");
  return errors;
}
