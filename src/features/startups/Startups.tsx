import { useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import { ArrowUpRight, Search } from "lucide-react";
import { Chip, EASE, Label, Reveal } from "../../components/ui/bits";
import { Stamp, stampKind } from "../../components/ui/Stamp";
import { COMPANIES, STATS, sourcedOn } from "../../lib/data";
import { host } from "../../lib/hooks";
import { stageLabel } from "../../../shared/rank";
import { SECTORS, sectorLabel } from "../../../shared/sectors";
import { city } from "../../../shared/normalize";
import type { Company } from "../../../shared/types";
import { Links } from "../discover/parts";

type Sort = "name" | "founded" | "founders";

function CompanyRow({ c, open, onToggle }: { c: Company; open: boolean; onToggle: () => void }) {
  const best = [...c.founders].sort((a, b) => (b.email?.confidence ?? 0) - (a.email?.confidence ?? 0))[0];
  return (
    <li className="border-b border-line">
      <button onClick={onToggle} className="grid w-full grid-cols-[1fr_auto] items-center gap-4 py-4 text-left md:grid-cols-[minmax(0,2fr)_150px_120px_70px_60px_90px]">
        <span className="min-w-0">
          <span className="serif block truncate text-xl">{c.name}</span>
          <span className="block truncate text-[13px] text-graphite">{c.one_liner}</span>
        </span>
        <span className="hidden label-tight text-graphite md:block">{sectorLabel(c.sectors[0] ?? "other")}</span>
        <span className="hidden text-[13px] text-graphite md:block">{city(c.hq_city) ?? c.hq_city ?? "—"}</span>
        <span className="hidden num text-[12px] md:block">{c.founded_year ?? "—"}</span>
        <span className="hidden num text-[12px] md:block">{c.founders.length}</span>
        <span className="justify-self-end"><Stamp kind={stampKind(best?.email)} size="sm" /></span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.45, ease: EASE }} className="overflow-hidden">
            <div className="grid gap-8 pb-6 md:grid-cols-2">
              <div className="space-y-3">
                <p className="text-[14px] leading-relaxed text-graphite">{(c.description ?? c.one_liner ?? "").slice(0, 380)}</p>
                <p className="label-tight text-graphite">{stageLabel(c)}{c.accelerator ? ` · ${c.accelerator}` : ""}{c.is_hiring ? " · Hiring" : ""}{c.email_pattern ? ` · pattern ${c.email_pattern}@` : ""}</p>
                <Links x={c} website={c.website} />
                <p className="font-mono text-[10px] text-muted">Sources: {c.sources.join(", ")}</p>
              </div>
              <ul className="border-t border-line md:border-t-0">
                {c.founders.map((f) => (
                  <li key={f.id}>
                    <Link to={`/founder/${f.id}`} className="group flex items-center gap-3 border-b border-line py-2.5">
                      <span className="text-[15px] transition-transform duration-500 group-hover:translate-x-1">{f.name}</span>
                      <span className="truncate text-[12px] text-graphite">{f.title}</span>
                      <span className="flex-1" />
                      <span className="hidden font-mono text-[11px] text-graphite sm:inline">{f.email?.address}</span>
                      <Stamp kind={stampKind(f.email)} size="sm" />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </li>
  );
}

function About() {
  const steps = [
    ["Collect", `Companies headquartered in India from the open YC dataset (with each company's public YC page) and Elevation Capital's portfolio. 274 found, 265 after removing duplicates by domain; ${STATS.companies} kept after removing non-profits, companies without named founders and platform-page entries.`],
    ["Enrich", "Each company's own website, read politely (robots.txt respected, slow), for founders, hiring pages and social links. Wikipedia for notable founders' education."],
    ["Extract facts", "Rule-based extraction of colleges and past employers. Every fact keeps the exact sentence it came from and its URL, and whether it's about this founder or the whole team."],
    ["Find emails", "Addresses published on the company's site first, then nine common patterns (first@, first.last@, …), ordered by what the company already uses."],
    ["Check emails", "We ask the company's mail server whether each mailbox exists (an SMTP RCPT check), without ever sending a message. Catch-all servers are detected and marked “likely”."],
  ];
  return (
    <section id="about" className="mt-32 scroll-mt-28">
      <div className="grid gap-12 border-t border-ink pt-10 md:grid-cols-12">
        <div className="md:col-span-4">
          <Label className="text-accent">About the data</Label>
          <h2 className="serif mt-5 text-5xl leading-[1]">How this index was made.</h2>
          <p className="mt-6 leading-relaxed text-graphite">Only public pages, read within their terms. We never scraped LinkedIn, Crunchbase, Tracxn or Wellfound. LinkedIn links come from the companies' own websites, or are a plain LinkedIn search for the name.</p>
          <p className="mt-6 label-tight text-graphite">Last built {sourcedOn}</p>
        </div>
        <ol className="md:col-span-7 md:col-start-6">
          {steps.map(([t, b], i) => (
            <Reveal key={t} delay={i * 0.06} className="grid grid-cols-[48px_1fr] gap-4 border-b border-line py-6">
              <span className="num text-sm text-accent">0{i + 1}</span>
              <div><p className="serif text-2xl">{t}</p><p className="mt-2 text-[14px] leading-relaxed text-graphite">{b}</p></div>
            </Reveal>
          ))}
        </ol>
      </div>

      <div className="mt-20 grid gap-12 md:grid-cols-12">
        <div className="md:col-span-4">
          <Label className="text-ink">Results</Label>
          <p className="mt-3 text-[14px] text-graphite">From the full run, every founder, not a sample.</p>
        </div>
        <div className="grid grid-cols-2 border-l border-t border-line md:col-span-7 md:col-start-6 md:grid-cols-3">
          {[
            [STATS.founders, "founders"], [STATS.emails, `with an email (${Math.round((STATS.emails / STATS.founders) * 100)}%)`], [STATS.verified, "server-verified"],
            [STATS.likely, "likely (catch-all)"], [STATS.linkedin, "with LinkedIn"], [STATS.with_education, "with sourced education"],
          ].map(([n, l]) => (
            <div key={String(l)} className="border-b border-r border-line p-5">
              <p className="num text-3xl">{n}</p>
              <p className="label-tight mt-2 text-graphite">{l}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-20 grid gap-12 md:grid-cols-12">
        <div className="md:col-span-4">
          <Label className="text-ink">Cost per 1,000 founders</Label>
          <p className="mt-3 text-[14px] leading-relaxed text-graphite">Paid verifiers can't see through catch-all servers either (46% of founders here), so at scale the money is best spent on a finder for just those.</p>
        </div>
        <table className="w-full text-left md:col-span-7 md:col-start-6">
          <tbody>
            {[
              ["This pipeline, home connection", "₹0", "about 1.5 h of machine time"],
              ["Same pipeline on a small VPS", "< $1", "port 25 open, reverse DNS set"],
              ["Hybrid (recommended at scale)", "$15–20", "paid finder only for catch-all or missing"],
              ["Fully paid tools", "$35–60", "finder for all, plus a verifier"],
            ].map(([a, b, c], i) => (
              <tr key={a} className={`border-b border-line ${i === 2 ? "bg-accent-wash/50" : ""}`}>
                <td className="py-4 pr-4 text-[15px]">{a}</td>
                <td className="num py-4 pr-4 text-lg">{b}</td>
                <td className="py-4 text-[13px] text-graphite">{c}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export default function Startups() {
  const { hash } = useLocation();
  const [q, setQ] = useState("");
  const [sector, setSector] = useState("");
  const [hiring, setHiring] = useState(false);
  const [sort, setSort] = useState<Sort>("name");
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => { if (hash === "#about") setTimeout(() => document.getElementById("about")?.scrollIntoView({ behavior: "smooth" }), 80); }, [hash]);

  const list = useMemo(() => {
    const n = q.trim().toLowerCase();
    return COMPANIES.filter((c) =>
      (!sector || c.sectors.includes(sector)) && (!hiring || c.is_hiring) &&
      (!n || `${c.name} ${c.one_liner ?? ""} ${c.hq_city ?? ""} ${c.founders.map((f) => f.name).join(" ")} ${host(c.website)}`.toLowerCase().includes(n)),
    ).sort((a, b) => sort === "name" ? a.name.localeCompare(b.name) : sort === "founded" ? (b.founded_year ?? 0) - (a.founded_year ?? 0) : b.founders.length - a.founders.length);
  }, [q, sector, hiring, sort]);

  return (
    <div className="mx-auto max-w-7xl px-6 md:px-10">
      <div className="flex items-center justify-between rule-b pb-4">
        <Label className="text-ink">The index</Label>
        <a href="#about" className="label inline-flex items-center gap-1 text-graphite hover:text-ink">How it was made <ArrowUpRight size={11} /></a>
      </div>
      <h1 className="serif mt-10 text-6xl leading-none md:text-8xl"><span className="num">{STATS.companies}</span> startups, <span className="italic text-accent">{STATS.founders} founders.</span></h1>

      <div className="mt-12 flex flex-col gap-4 border-y border-line py-4 lg:flex-row lg:items-center">
        <label className="flex flex-1 items-center gap-3">
          <Search size={14} className="text-graphite" />
          <input className="field border-0 py-1" placeholder="Search by name, founder, city, domain" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <Chip on={hiring} onClick={() => setHiring(!hiring)}>Hiring</Chip>
          <select value={sector} onChange={(e) => setSector(e.target.value)} className="rounded-[2px] border border-line bg-transparent px-3 py-2 font-mono text-[11px] outline-none hover:border-ink">
            <option value="">All sectors</option>
            {SECTORS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
          <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="rounded-[2px] border border-line bg-transparent px-3 py-2 font-mono text-[11px] outline-none hover:border-ink">
            <option value="name">A → Z</option><option value="founded">Newest</option><option value="founders">Most founders</option>
          </select>
        </div>
      </div>

      <div className="hidden grid-cols-[minmax(0,2fr)_150px_120px_70px_60px_90px] gap-4 border-b border-line py-3 md:grid">
        {["Company", "Sector", "HQ", "Founded", "People", "Best email"].map((h, i) => <span key={h} className={`label-tight text-graphite ${i === 5 ? "justify-self-end" : ""}`}>{h}</span>)}
      </div>
      <ul>{list.map((c) => <CompanyRow key={c.id} c={c} open={open === c.id} onToggle={() => setOpen(open === c.id ? null : c.id)} />)}</ul>
      <p className="mt-4 num text-[11px] text-graphite">{list.length} shown</p>

      <About />
    </div>
  );
}
