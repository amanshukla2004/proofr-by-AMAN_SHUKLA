import { motion } from "motion/react";
import type { FounderEmail } from "../../../shared/types";

export type StampKind = "verified" | "published" | "likely" | "none";

export function stampKind(e: FounderEmail | null | undefined): StampKind {
  if (!e) return "none";
  if (e.method === "published") return "published";
  if (e.status === "valid") return "verified";
  return "likely";
}

const STYLE: Record<StampKind, { text: string; cls: string }> = {
  verified: { text: "Verified", cls: "border-accent text-accent" },
  published: { text: "Published", cls: "border-accent text-accent" },
  likely: { text: "Likely", cls: "border-amber text-amber border-dashed" },
  none: { text: "No email", cls: "border-muted text-muted" },
};

export const STAMP_HELP: Record<StampKind, string> = {
  verified: "The company's mail server confirmed this mailbox exists (checked without sending anything).",
  published: "The company publishes this address on its own website.",
  likely: "Unconfirmed guess. This company's server accepts every address, so we couldn't check it. We used first@company, the pattern about 91% of the startups we could check use. It may bounce.",
  none: "We couldn't find or confirm an address for this founder.",
};

/** A rubber stamp. `press` plays the stamp-down animation once. */
export function Stamp({ kind, press = false, size = "md" }: { kind: StampKind; press?: boolean; size?: "sm" | "md" }) {
  const s = STYLE[kind];
  return (
    <motion.span
      title={STAMP_HELP[kind]}
      initial={press ? { scale: 1.8, opacity: 0, rotate: -12 } : false}
      animate={{ scale: 1, opacity: 1, rotate: -4 }}
      transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
      className={`inline-block select-none rounded-[2px] border-[1.5px] font-mono font-bold uppercase ${s.cls} ${size === "sm" ? "px-1.5 py-0.5 text-[8px] tracking-[0.2em]" : "px-2.5 py-1 text-[10px] tracking-[0.28em]"}`}
    >
      {s.text}
    </motion.span>
  );
}
