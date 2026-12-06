import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import { ArrowUpRight, Search } from "lucide-react";
import { ButtonLink, Button } from "../../components/ui/Button";
import { Chip, EASE, Empty, Label } from "../../components/ui/bits";
import { Stamp, stampKind } from "../../components/ui/Stamp";
import { pad, useMatches } from "../../lib/hooks";
import { STATUS_LABEL, useStore } from "../../lib/store";
import { personalisation, stageLabel } from "../../../shared/rank";
import { SECTORS, sectorLabel } from "../../../shared/sectors";
import type { Match } from "../../../shared/types";
import { EmailLine, Links, Meta, Overlaps, ScoreBreakdown } from "./parts";

const PAGE = 40;

function Banner() {
  const profile = useStore((s) => s.profile);
  const level = personalisation(profile);
  const msg = {
    none: { t: "Sorted by our research only.", b: "Add your background to rank founders by what you actually share with them.", cta: true },
    preferences: { t: "Ranked by your answers.", b: "Add your CV to find founders from your college or old employers.", cta: true },
    resume: { t: "Ranked by your CV.", b: "Answer six quick questions to sharpen the order.", cta: true },
    full: { t: "Ranked by your CV and your answers.", b: "Change either any time from “You”.", cta: false },
  }[level];
  return (
    <div className={`mt-8 flex flex-wrap items-center justify-between gap-4 border-l-2 py-1 pl-4 ${level === "full" ? "border-accent" : "border-amber"}`}>
      <p className="text-[15px]"><span className="text-ink">{msg.t}</span> <span className="text-graphite">{msg.b}</span></p>
      {msg.cta && <Link to={level === "resume" ? "/start/questions" : "/start"} className="label-tight text-ink underline underline-offset-4">Improve my matches</Link>}
    </div>
  );
}

function Row({ m, i, on, onSelect }: { m: Match; i: number; on: boolean; onSelect: () => void }) {
  const tracked = useStore((s) => s.outreach[m.founder.id]);
  const connection = m.overlaps.some((o) => o.kind === "college" || o.kind === "company");
  return (
    <li>
      <button type="button" onClick={onSelect} data-row={i} aria-current={on ? "true" : undefined}
        className={`group grid w-full grid-cols-[44px_1fr_auto] gap-x-4 border-b border-line py-5 pr-4 text-left transition-colors duration-300 ${
          on ? "border-l-4 border-l-accent bg-white ring-1 ring-inset ring-line-strong" : "border-l-4 border-l-transparent hover:bg-sheet"
        }`}>
        <span className={`num pl-3 pt-1.5 text-[11px] transition-colors ${on ? "font-bold text-accent" : "text-muted"}`}>{pad(i + 1)}</span>
        <span className="min-w-0">
          <span className="flex flex-wrap items-baseline gap-x-3">
            <span className={`serif text-[26px] leading-tight transition-transform duration-500 ease-[var(--ease-editorial)] ${on ? "translate-x-1 text-ink" : "group-hover:translate-x-1"}`}>{m.company.name}</span>
            <span className="label-tight text-graphite">{sectorLabel(m.company.sectors[0] ?? "other")} · {m.company.hq_city ?? "India"}</span>
            {on && <span className="rounded-[2px] bg-accent px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.18em] text-white">Selected</span>}
          </span>
          <span className="mt-1 block truncate text-[14px] text-graphite">{m.founder.name}{m.founder.title ? `, ${m.founder.title}` : ""} — {m.company.one_liner}</span>
          <span className="mt-3 flex flex-wrap gap-2">
            {m.reasons.slice(0, 3).map((r, k) => (
              <span key={k} className={`rounded-[2px] px-2 py-1 font-mono text-[10px] tracking-[0.04em] ${k === 0 && connection ? "bg-accent text-white" : "border border-line text-graphite"}`}>{r}</span>
            ))}
            {tracked && <span className="rounded-[2px] border border-ink px-2 py-1 font-mono text-[10px] uppercase tracking-[0.15em]">{STATUS_LABEL[tracked.status]}</span>}
          </span>
        </span>
        <span className="flex flex-col items-end justify-between gap-3">
          <span className="num text-lg">{m.score}</span>
          <Stamp kind={stampKind(m.founder.email)} size="sm" />
        </span>
      </button>
    </li>
  );
}

function Dossier({ m, n, onSkip, skipped }: { m: Match; n: number; onSkip: () => void; skipped: boolean }) {
  const others = m.company.founders.filter((f) => f.id !== m.founder.id);
  return (
    <motion.article key={m.founder.id} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: EASE }}
      className="border border-line-strong bg-white/90">
      <header className="flex items-center justify-between border-b border-line-strong bg-sheet px-6 py-3">
        <Label className="text-ink">Selected · No. {pad(n)}</Label>
        <Label>{stageLabel(m.company)}{m.company.is_hiring ? " · Hiring" : ""}</Label>
      </header>
      <div className="max-h-[calc(100vh-15rem)] space-y-7 overflow-y-auto px-6 py-6">
        <div>
          <h2 className="serif text-4xl leading-none">{m.company.name}</h2>
          <p className="mt-3 text-[15px] leading-relaxed text-graphite">{m.company.one_liner}</p>
        </div>
        <div className="border-t border-line pt-5">
          <Label>Founder</Label>
          <p className="serif mt-2 text-2xl">{m.founder.name}</p>
          <p className="text-[13px] text-graphite">{m.founder.title ?? "Founder"}{others.length ? ` · with ${others.map((o) => o.name.split(" ")[0]).join(", ")}` : ""}</p>
          <div className="mt-3"><Links x={m.founder} website={m.company.website} /></div>
          <div className="mt-5"><EmailLine f={m.founder} /></div>
        </div>
        <div className="border-t border-line pt-5">
          <Label className="text-ink">What you share</Label>
          <div className="mt-4"><Overlaps m={m} /></div>
        </div>
        <div className="border-t border-line pt-5">
          <Label className="text-ink">Why No. {pad(n)}</Label>
          <div className="mt-4"><ScoreBreakdown m={m} /></div>
        </div>
        <Meta c={m.company} />
      </div>
      <footer className="flex flex-wrap items-center gap-3 border-t border-line-strong bg-sheet px-6 py-4">
        <ButtonLink to={`/compose/${m.founder.id}`}>Write the email <ArrowUpRight size={13} /></ButtonLink>
        <ButtonLink to={`/founder/${m.founder.id}`} variant="quiet">View profile</ButtonLink>
        <span className="flex-1" />
        <button type="button" onClick={onSkip} className="label-tight rounded-[2px] border border-line bg-white px-3 py-1.5 text-graphite hover:border-ink hover:text-ink" title={skipped ? "Show this company in your list again" : "Hide this company from your list"}>{skipped ? "Unskip" : "Skip"}</button>
      </footer>
    </motion.article>
  );
}

export default function Discover() {
  const nav = useNavigate();
  const all = useMatches();
  const profile = useStore((s) => s.profile);
  const skipped = useStore((s) => s.skipped);
  const toggleSkip = useStore((s) => s.toggleSkip);
  const [q, setQ] = useState("");
  const [sector, setSector] = useState("");
  const [only, setOnly] = useState({ shared: false, hiring: false, verified: false });
  const [showSkipped, setShowSkipped] = useState(false);
  const [limit, setLimit] = useState(PAGE);
  const [sel, setSel] = useState(0);

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return all.filter((m) => {
      if (!showSkipped && skipped.includes(m.company.id)) return false;
      if (sector && !m.company.sectors.includes(sector)) return false;
      if (only.hiring && !m.company.is_hiring) return false;
      if (only.verified && !(m.founder.email && (m.founder.email.status === "valid" || m.founder.email.method === "published"))) return false;
      if (only.shared && !m.overlaps.some((o) => o.kind === "college" || o.kind === "company")) return false;
      if (needle) {
        const hay = `${m.company.name} ${m.company.one_liner ?? ""} ${m.company.founders.map((f) => f.name).join(" ")} ${m.company.hq_city ?? ""}`.toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });
  }, [all, q, sector, only, skipped, showSkipped]);

  useEffect(() => { setSel(0); setLimit(PAGE); }, [q, sector, only, showSkipped]);
  const shown = list.slice(0, limit);
  const current = list[sel];
  const rankOf = (m: Match) => all.indexOf(m) + 1;
  const connections = all.filter((m) => m.overlaps.some((o) => o.kind === "college" || o.kind === "company")).length;

  // J / K to move, Enter to write, O to open the dossier
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest("input, textarea, select, [contenteditable]") || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "j" || e.key === "k") {
        e.preventDefault();
        setSel((s) => {
          const n = Math.max(0, Math.min(list.length - 1, s + (e.key === "j" ? 1 : -1)));
          if (n >= limit) setLimit((l) => l + PAGE);
          requestAnimationFrame(() => document.querySelector(`[data-row="${n}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" }));
          return n;
        });
      }
      // Enter/O on a focused button or link must do what that control says, not jump to the selected founder
      if (t.closest("button, a")) return;
      if (e.key === "Enter" && current) nav(`/compose/${current.founder.id}`);
      if (e.key === "o" && current) nav(`/founder/${current.founder.id}`);
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [list.length, limit, current, nav]);

  const select = (i: number) => {
    setSel(i);
    if (window.matchMedia("(max-width: 1023px)").matches) nav(`/founder/${list[i].founder.id}`);
  };

  return (
    <div className="mx-auto max-w-7xl px-6 md:px-10">
      <div className="flex flex-wrap items-center justify-between gap-2 rule-b pb-4">
        <Label className="text-ink">Discover{profile?.name ? ` · ranked for ${profile.name.split(" ")[0]}` : ""}</Label>
        <Label><span className="num">{list.length}</span> founders{connections ? <> · <span className="num text-accent">{connections}</span> with shared background</> : null}</Label>
      </div>

      <h1 className="serif mt-10 text-6xl leading-none md:text-8xl">Your <span className="italic text-accent">people.</span></h1>
      <Banner />

      {/* filters */}
      <div className="mt-10 flex flex-col gap-4 border-y border-line py-4 lg:flex-row lg:items-center">
        <label className="flex flex-1 items-center gap-3">
          <Search size={14} className="text-graphite" />
          <input className="field border-0 py-1" placeholder="Search company, founder, city" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <Chip on={only.shared} onClick={() => setOnly({ ...only, shared: !only.shared })}>Shared background</Chip>
          <Chip on={only.verified} onClick={() => setOnly({ ...only, verified: !only.verified })}>Verified email</Chip>
          <Chip on={only.hiring} onClick={() => setOnly({ ...only, hiring: !only.hiring })}>Hiring</Chip>
          <select value={sector} onChange={(e) => setSector(e.target.value)}
            className="rounded-[2px] border border-line bg-transparent px-3 py-2 font-mono text-[11px] outline-none hover:border-ink">
            <option value="">All sectors</option>
            {SECTORS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
        </div>
      </div>

      <div className="mt-2 grid gap-10 lg:grid-cols-12">
        <div className="lg:col-span-7">
          {shown.length === 0 ? (
            <div className="mt-8"><Empty title="Nobody matches those filters.">Try clearing a filter or the search.</Empty></div>
          ) : (
            <ol>
              {shown.map((m, i) => <Row key={m.founder.id} m={m} i={i} on={i === sel} onSelect={() => select(i)} />)}
            </ol>
          )}
          <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
            {limit < list.length ? <Button variant="ghost" onClick={() => setLimit(limit + PAGE)}>Show {Math.min(PAGE, list.length - limit)} more</Button> : <span />}
            <span className="hidden label-tight text-graphite lg:inline">
              <kbd className="border border-line px-1">J</kbd> <kbd className="border border-line px-1">K</kbd> move · <kbd className="border border-line px-1">Enter</kbd> write · <kbd className="border border-line px-1">O</kbd> open
            </span>
            {skipped.length > 0 && (
              <button className="label-tight text-graphite underline underline-offset-4" onClick={() => setShowSkipped(!showSkipped)}>
                {showSkipped ? "Hide" : "Show"} {skipped.length} skipped
              </button>
            )}
          </div>
        </div>
        <aside className="hidden lg:col-span-5 lg:block">
          <div className="sticky top-24 pt-4">
            <AnimatePresence mode="wait">
              {current && <Dossier key={current.founder.id} m={current} n={rankOf(current)} onSkip={() => toggleSkip(current.company.id)} skipped={skipped.includes(current.company.id)} />}
            </AnimatePresence>
          </div>
        </aside>
      </div>
    </div>
  );
}
