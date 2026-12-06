import { motion, useInView } from "motion/react";
import { useRef, type ReactNode } from "react";

export const EASE = [0.16, 1, 0.3, 1] as const;

/** Mono metadata label. */
export function Label({ children, className = "", as: As = "span" }: { children: ReactNode; className?: string; as?: "span" | "p" | "div" | "h2" | "h3" }) {
  return <As className={`label text-graphite ${className}`}>{children}</As>;
}

/** Section header: number + mono title + a rule. */
export function SectionHead({ n, title, right }: { n?: string; title: string; right?: ReactNode }) {
  return (
    <div className="flex items-center gap-4 py-4 rule-b">
      {n && <span className="label text-accent">{n}</span>}
      <span className="label text-ink">{title}</span>
      <span className="h-px flex-1" />
      {right}
    </div>
  );
}

export function PulseDot({ color = "bg-accent" }: { color?: string }) {
  return (
    <span className="relative inline-flex h-2 w-2">
      <span className={`absolute inset-0 rounded-full ${color}`} style={{ animation: "ring 2s var(--ease-editorial) infinite" }} />
      <span className={`relative h-2 w-2 rounded-full ${color}`} style={{ animation: "pulse-dot 2s ease-in-out infinite" }} />
    </span>
  );
}

/** Spec: scan-line progress bar, used only while the AI is working. */
export function ScanLine({ className = "" }: { className?: string }) {
  return (
    <div className={`relative h-[2px] w-full overflow-hidden bg-line ${className}`} role="progressbar" aria-label="Working">
      <div className="absolute inset-y-0 left-0 w-2/5 bg-scan" style={{ animation: "slide 2s cubic-bezier(0.8,0,0.2,1) infinite" }} />
    </div>
  );
}

/** Fade + rise into view (700–1000ms, editorial curve). */
export function Reveal({ children, delay = 0, className = "", y = 24 }: { children: ReactNode; delay?: number; className?: string; y?: number }) {
  return (
    <motion.div className={className} initial={{ opacity: 0, y }} whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-10% 0px" }} transition={{ duration: 0.9, delay, ease: EASE }}>
      {children}
    </motion.div>
  );
}

/** Brand mark: serif name between two bars (24px / 32px). */
export function Brand({ small = false }: { small?: boolean }) {
  return (
    <span className="inline-flex items-center gap-3 text-ink">
      <span className="h-px w-6 bg-ink" />
      <span className={`serif uppercase tracking-[0.08em] ${small ? "text-base" : "text-[20px]"}`}>Common&nbsp;Ground</span>
      <span className="h-px w-8 bg-ink" />
    </span>
  );
}

/** A square toggle chip (radius ≤ 2px). */
export function Chip({ on, onClick, children, tone = "accent", className = "", disabled }: { on?: boolean; onClick?: () => void; children: ReactNode; tone?: "accent" | "ink" | "strike"; className?: string; disabled?: boolean }) {
  const onCls = tone === "strike" ? "border-ink bg-ink text-paper line-through decoration-paper/60" : tone === "ink" ? "border-ink bg-ink text-paper" : "border-accent bg-accent text-white";
  return (
    <button type="button" onClick={onClick} aria-pressed={on} disabled={disabled}
      className={`rounded-[2px] border px-3 py-2 font-mono text-[11px] tracking-[0.08em] transition-colors duration-300 ease-[var(--ease-editorial)] ${on ? onCls : "border-line bg-transparent text-ink hover:border-ink"} disabled:cursor-not-allowed disabled:opacity-40 ${className}`}>
      {children}
    </button>
  );
}

/** Spec: editorial word reveal, each word goes from 0.15 to 1 opacity as you scroll through it. */
export function WordReveal({ text, className = "" }: { text: string; className?: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const words = text.split(" ");
  return (
    <p ref={ref} className={className}>
      {words.map((w, i) => <Word key={i} i={i} n={words.length} parent={ref}>{w} </Word>)}
    </p>
  );
}
function Word({ children, i, n, parent }: { children: ReactNode; i: number; n: number; parent: React.RefObject<HTMLParagraphElement | null> }) {
  // each word activates once the paragraph has scrolled far enough for its index
  type Margin = NonNullable<NonNullable<Parameters<typeof useInView>[1]>["margin"]>;
  const inView = useInView(parent, { margin: `0px 0px -${Math.round(15 + (i / n) * 45)}% 0px` as Margin });
  return (
    <span className="transition-opacity duration-700 ease-[var(--ease-editorial)]" style={{ opacity: inView ? 1 : 0.15 }}>
      {children}
    </span>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="border border-line bg-sheet/60 px-8 py-16 text-center">
      <p className="serif text-3xl">{title}</p>
      {children && <div className="mx-auto mt-4 max-w-md text-graphite">{children}</div>}
    </div>
  );
}

/** Footnote marker [n] linking to the source list. */
export function Fn({ n }: { n: number }) {
  return <a href={`#fn-${n}`} className="ml-0.5 align-super font-mono text-[9px] text-accent no-underline hover:underline">[{n}]</a>;
}
