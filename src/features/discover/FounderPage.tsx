import { Link, Navigate, useParams } from "react-router-dom";
import { motion } from "motion/react";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import { ButtonLink } from "../../components/ui/Button";
import { EASE, Label, Reveal } from "../../components/ui/bits";
import { Stamp, stampKind } from "../../components/ui/Stamp";
import { findFounder } from "../../lib/data";
import { host, pad, useMatches } from "../../lib/hooks";
import { STATUS_LABEL, useStore } from "../../lib/store";
import { overlapsFor, stageLabel } from "../../../shared/rank";
import { sectorLabel } from "../../../shared/sectors";
import type { Match, SourcedFact } from "../../../shared/types";
import { EmailLine, Links, Meta, Overlaps, ScoreBreakdown } from "./parts";

function FactList({ title, facts, sources }: { title: string; facts: SourcedFact[]; sources: string[] }) {
  if (!facts.length) return null;
  return (
    <div>
      <Label className="text-ink">{title}</Label>
      <ul className="mt-3 space-y-3">
        {facts.map((f) => {
          const n = f.source_url ? sources.indexOf(f.source_url) + 1 : 0;
          return (
            <li key={f.id} className="grid grid-cols-[minmax(120px,180px)_1fr] gap-4 border-b border-line pb-3">
              <span className="serif text-xl">{f.name}{f.scope === "team" && <span className="label-tight ml-2 align-middle text-graphite">team</span>}</span>
              <span className="text-[13px] leading-relaxed text-graphite">
                “{f.evidence.length > 200 ? f.evidence.slice(0, 200) + "…" : f.evidence}”
                {n > 0 && <a href={`#src-${n}`} className="ml-1 align-super font-mono text-[9px] text-accent">[{n}]</a>}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export default function FounderPage() {
  const { id = "" } = useParams();
  const hit = findFounder(id);
  const all = useMatches();
  const profile = useStore((s) => s.profile);
  const tracked = useStore((s) => s.outreach[id]);
  const skipped = useStore((s) => s.skipped);
  const toggleSkip = useStore((s) => s.toggleSkip);
  if (!hit) return <Navigate to="/discover" replace />;
  const { company: c, founder: f } = hit;

  const base = all.find((m) => m.company.id === c.id);
  const m: Match = base
    ? { ...base, founder: f, overlaps: base.founder.id === f.id ? base.overlaps : profile ? overlapsFor(profile, c, f) : [] }
    : { company: c, founder: f, score: 0, parts: [], reasons: [], overlaps: profile ? overlapsFor(profile, c, f) : [], personalised: "none" };
  const n = base ? all.indexOf(base) + 1 : 0;

  // numbered sources: everything we read about this founder and company
  const sources = [...new Set([
    ...m.overlaps.map((o) => o.source_url),
    ...f.education.map((x) => x.source_url), ...f.past_companies.map((x) => x.source_url),
    f.source_url, f.email?.source_url, ...c.source_urls,
  ].filter((x): x is string => !!x))];

  return (
    <div className="mx-auto max-w-7xl px-6 md:px-10">
      <div className="flex items-center justify-between rule-b pb-4">
        <Link to="/discover" className="label inline-flex items-center gap-2 text-ink hover:text-accent"><ArrowLeft size={12} /> Discover</Link>
        <Label>{n ? <>Profile No. {pad(n)} of {all.length}</> : "Founder Profile"}</Label>
      </div>

      <header className="mt-12 grid gap-8 md:grid-cols-12">
        <div className="md:col-span-8">
          <motion.p className="label text-accent" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            {sectorLabel(c.sectors[0] ?? "other")} · {stageLabel(c)} · {c.hq_city ?? "India"}{c.is_hiring ? " · Hiring" : ""}
          </motion.p>
          <h1 className="serif mt-4 overflow-hidden text-6xl leading-[0.95] md:text-8xl">
            <motion.span className="block" initial={{ y: "100%" }} animate={{ y: 0 }} transition={{ duration: 1, ease: EASE }}>{f.name}</motion.span>
          </h1>
          <p className="mt-5 text-xl text-graphite">{f.title ?? "Founder"}, <span className="text-ink">{c.name}</span> — {c.one_liner}</p>
          <div className="mt-6"><Links x={f} /></div>
        </div>
        <div className="flex items-end md:col-span-4 md:justify-end">
          {tracked && <span className="border border-ink px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.2em]">{STATUS_LABEL[tracked.status]}</span>}
        </div>
      </header>

      <div className="mt-16 grid gap-16 lg:grid-cols-12">
        <div className="space-y-14 lg:col-span-7">
          <Reveal>
            <Label className="text-ink">Email</Label>
            <div className="mt-4 border-t border-line pt-4"><EmailLine f={f} press /></div>
          </Reveal>

          <Reveal>
            <Label className="text-ink">What you share</Label>
            <div className="mt-4 border-t border-line pt-5">
              {profile ? <Overlaps m={m} /> : <p className="text-graphite"><Link className="underline underline-offset-4" to="/start">Add your background</Link> to see what you have in common.</p>}
            </div>
          </Reveal>

          {(f.bio || f.education.length > 0 || f.past_companies.length > 0) && (
            <Reveal className="space-y-8">
              {f.bio && (
                <div>
                  <Label className="text-ink">In their words</Label>
                  <p className="serif mt-4 border-t border-line pt-4 text-2xl leading-snug">“{f.bio.length > 420 ? f.bio.slice(0, 420) + "…" : f.bio}”</p>
                </div>
              )}
              <FactList title="Education" facts={f.education} sources={sources} />
              <FactList title="Worked at" facts={f.past_companies} sources={sources} />
            </Reveal>
          )}

          <Reveal>
            <Label className="text-ink">The company</Label>
            <div className="mt-4 border-t border-line pt-4">
              {c.description && <p className="text-[15px] leading-relaxed text-graphite">{c.description.length > 600 ? c.description.slice(0, 600) + "…" : c.description}</p>}
              <div className="mt-6"><Meta c={c} /></div>
              <div className="mt-5 flex flex-wrap gap-6">
                <Links x={c} website={c.website} />
                {c.careers_url && <a href={c.careers_url} target="_blank" rel="noreferrer" className="font-mono text-[10px] uppercase tracking-[0.2em] text-accent hover:underline">Careers page ↗</a>}
              </div>
            </div>
          </Reveal>

          {c.founders.length > 1 && (
            <Reveal>
              <Label className="text-ink">Also founded {c.name}</Label>
              <ul className="mt-4 border-t border-line">
                {c.founders.filter((x) => x.id !== f.id).map((x) => (
                  <li key={x.id}>
                    <Link to={`/founder/${x.id}`} className="group flex items-center gap-4 border-b border-line py-4">
                      <span className="serif text-xl transition-transform duration-500 group-hover:translate-x-1">{x.name}</span>
                      <span className="text-sm text-graphite">{x.title}</span>
                      <span className="flex-1" />
                      <Stamp kind={stampKind(x.email)} size="sm" />
                      <ArrowUpRight size={13} className="text-graphite" />
                    </Link>
                  </li>
                ))}
              </ul>
            </Reveal>
          )}

          <Reveal>
            <Label className="text-ink">Sources</Label>
            <ol className="mt-4 space-y-2 border-t border-line pt-4">
              {sources.map((s, i) => (
                <li key={s} id={`src-${i + 1}`} className="flex gap-3 font-mono text-[11px]">
                  <span className="text-accent">[{i + 1}]</span>
                  <a href={s} target="_blank" rel="noreferrer" className="truncate text-graphite hover:text-ink hover:underline">{s.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}</a>
                </li>
              ))}
            </ol>
            <p className="mt-3 text-xs text-muted">Read from public pages; we never fetched LinkedIn.</p>
          </Reveal>
        </div>

        <aside className="lg:col-span-5">
          <div className="space-y-6 lg:sticky lg:top-28">
            <div className="border border-ink bg-sheet p-6">
              <p className="serif text-3xl leading-tight">Write to {f.first_name ?? f.name.split(" ")[0]}</p>
              <p className="mt-3 text-sm text-graphite">
                {m.overlaps.some((o) => o.kind === "college" || o.kind === "company")
                  ? `The email will open with ${m.overlaps.find((o) => o.kind === "college" || o.kind === "company")!.label}, and cite nothing that isn't on this page.`
                  : "The email will lead with their work and what you've built, and cite nothing that isn't on this page."}
              </p>
              <div className="mt-6 flex flex-wrap items-center gap-4">
                <ButtonLink to={`/compose/${f.id}`}>{tracked?.draft ? "Open your draft" : "Write the email"} <ArrowUpRight size={13} /></ButtonLink>
                <button onClick={() => toggleSkip(c.id)} className="label-tight text-graphite hover:text-ink">{skipped.includes(c.id) ? "Unskip" : "Skip company"}</button>
              </div>
            </div>
            {m.parts.length > 0 && (
              <div className="border border-line p-6">
                <Label className="text-ink">{n ? `Why No. ${pad(n)}` : "Score"}</Label>
                <div className="mt-4"><ScoreBreakdown m={m} /></div>
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
