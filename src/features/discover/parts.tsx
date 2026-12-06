import { motion } from "motion/react";
import { ArrowUpRight } from "lucide-react";
import { Label, EASE } from "../../components/ui/bits";
import { Stamp, STAMP_HELP, stampKind } from "../../components/ui/Stamp";
import { host, linkedinFor } from "../../lib/hooks";
import { safeHttpUrl } from "../../../shared/normalize";
import type { Company, Founder, Match, Overlap } from "../../../shared/types";

const ext = "inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.2em] text-graphite transition-colors hover:text-accent";

/** LinkedIn / X / website as text labels (no brand logos). */
export function Links({ x, website }: { x: Founder | Company; website?: string | null }) {
  const li = linkedinFor(x);
  const liHref = li ? safeHttpUrl(li.href) : null;
  const twHref = safeHttpUrl(x.twitter_url);
  const webHref = safeHttpUrl(website);
  return (
    <span className="flex flex-wrap gap-x-5 gap-y-2">
      {li && liHref && (
        <a href={liHref} target="_blank" rel="noreferrer" className={ext} title={li.exact ? "LinkedIn profile linked from a public source (their YC page or company site)" : "No profile link found: searches LinkedIn for this name"}>
          {li.exact ? "LinkedIn" : "Find on LinkedIn"} <ArrowUpRight size={10} />
        </a>
      )}
      {twHref && <a href={twHref} target="_blank" rel="noreferrer" className={ext}>X <ArrowUpRight size={10} /></a>}
      {webHref && <a href={webHref} target="_blank" rel="noreferrer" className={ext}>{host(webHref)} <ArrowUpRight size={10} /></a>}
    </span>
  );
}

export function EmailLine({ f, press = false }: { f: Founder; press?: boolean }) {
  const k = stampKind(f.email);
  return (
    <div>
      <div className="flex flex-wrap items-center gap-4">
        <span className={`font-mono text-[13px] ${f.email ? "text-ink" : "text-muted"}`}>{f.email?.address ?? "No email found"}</span>
        <Stamp kind={k} press={press} />
      </div>
      <p className="mt-2 text-[13px] leading-snug text-graphite">
        {STAMP_HELP[k]}
        {f.email && <span className="num ml-1 text-graphite">{" "}· confidence {Math.round(f.email.confidence * 100)}%</span>}
      </p>
    </div>
  );
}

const KIND_LABEL: Record<Overlap["kind"], string> = { college: "Same college", company: "Same employer", sector: "Your sector", skill: "Your stack", city: "Your city", stage: "Your stage" };

/** What the user and founder share, each with its evidence sentence and a numbered source. */
export function Overlaps({ m, start = 1 }: { m: Match; start?: number }) {
  const personal = m.overlaps.filter((o) => o.kind === "college" || o.kind === "company");
  const rest = m.overlaps.filter((o) => o.kind !== "college" && o.kind !== "company");
  if (!m.overlaps.length) {
    return <p className="text-[14px] leading-relaxed text-graphite">No personal overlap found. The email will lead with their work and why it fits what you've built.</p>;
  }
  let n = start - 1;
  return (
    <div className="space-y-5">
      {personal.map((o, i) => {
        if (o.source_url) n++;
        return (
          <motion.div key={i} initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.6, delay: i * 0.08, ease: EASE }}
            className="border-l-2 border-accent pl-4">
            <div className="flex items-baseline gap-3">
              <span className="label-tight text-accent">{KIND_LABEL[o.kind]}</span>
              {o.scope === "team" && <span className="label-tight text-graphite">· founding team</span>}
            </div>
            <p className="serif mt-1 text-2xl">{o.label}</p>
            {o.evidence && (
              <p className="mt-2 text-[13px] leading-relaxed text-graphite">
                “{o.evidence.length > 220 ? o.evidence.slice(0, 220) + "…" : o.evidence}”
                {o.source_url && <a href={o.source_url} target="_blank" rel="noreferrer" className="ml-1 align-super font-mono text-[9px] text-accent hover:underline">[{n}] {host(o.source_url)}</a>}
              </p>
            )}
          </motion.div>
        );
      })}
      {rest.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {rest.map((o, i) => (
            <span key={i} className="rounded-[2px] border border-line px-2.5 py-1.5 font-mono text-[10.5px] text-graphite">
              <span className="text-ink">{KIND_LABEL[o.kind]}:</span> {o.label}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/** The score, shown as its working: one bar per part. */
export function ScoreBreakdown({ m }: { m: Match }) {
  return (
    <div>
      <div className="space-y-2.5">
        {m.parts.map((p, i) => (
          <div key={i} className="grid grid-cols-[1fr_90px_32px] items-center gap-3">
            <span className="truncate text-[13px] text-graphite">{p.label}</span>
            <span className="relative h-[3px] bg-line">
              <motion.span className={`absolute inset-y-0 left-0 ${p.points < 0 ? "bg-amber" : "bg-ink"}`}
                initial={{ width: 0 }} animate={{ width: `${Math.min(100, (Math.abs(p.points) / 30) * 100)}%` }} transition={{ duration: 0.9, delay: 0.1 + i * 0.05, ease: EASE }} />
            </span>
            <span className={`num text-right text-[12px] ${p.points < 0 ? "text-amber" : "text-ink"}`}>{p.points > 0 ? "+" : ""}{p.points}</span>
          </div>
        ))}
      </div>
      <div className="mt-3 flex justify-between border-t border-line pt-3">
        <Label>Score</Label>
        <span className="num text-sm">{m.score}</span>
      </div>
    </div>
  );
}

export function Meta({ c }: { c: Company }) {
  const rows: [string, string | null][] = [
    ["Founded", c.founded_year ? String(c.founded_year) : null],
    ["HQ", c.hq_city],
    ["Team", c.team_size ? `~${c.team_size}` : c.team_size_band],
    ["Backed by", [c.accelerator, ...c.investors].filter(Boolean).slice(0, 3).join(", ") || null],
  ];
  return (
    <dl className="grid grid-cols-2 border-l border-t border-line">
      {rows.map(([k, v]) => (
        <div key={k} className="border-b border-r border-line px-3 py-2.5">
          <dt className="label-tight text-graphite">{k}</dt>
          <dd className="mt-1 truncate text-[13px]" title={v ?? ""}>{v ?? <span className="text-muted">—</span>}</dd>
        </div>
      ))}
    </dl>
  );
}
