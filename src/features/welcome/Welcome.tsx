import { useEffect, useRef, useState } from "react";
import { animate, motion, useInView } from "motion/react";
import { ArrowUpRight } from "lucide-react";
import { ButtonLink } from "../../components/ui/Button";
import { EASE, Label, Reveal, ScanLine, WordReveal } from "../../components/ui/bits";
import { Stamp } from "../../components/ui/Stamp";
import { COMPANIES, STATS, sourcedOn } from "../../lib/data";
import { useStore } from "../../lib/store";
import { personalisation, rank } from "../../../shared/rank";
import { SAMPLE_PROFILE } from "../../data/sample-profile";

// Used only for the ranked list preview in Step 02.
const SAMPLE_MATCHES = rank(SAMPLE_PROFILE, COMPANIES);

function CountUp({ to, className = "" }: { to: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true });
  useEffect(() => {
    if (!inView || !ref.current) return;
    const c = animate(0, to, { duration: 1.6, ease: EASE, onUpdate: (v) => { if (ref.current) ref.current.textContent = Math.round(v).toLocaleString("en-IN"); } });
    return () => c.stop();
  }, [inView, to]);
  return <span ref={ref} className={className}>0</span>;
}

const heroLine = (text: string, i: number, cls = "") => (
  <span className="block overflow-hidden">
    <motion.span className={`block ${cls}`} initial={{ y: "105%" }} animate={{ y: 0 }} transition={{ duration: 1, delay: 0.15 + i * 0.12, ease: EASE }}>
      {text}
    </motion.span>
  </span>
);

const CARDS = [
  {
    tag: "Specimen · Card 01",
    to: "Soham Khare · Proofr",
    email: "soham@proofr.in",
    altEmail: "contactsohamkhare@gmail.com" as string | null,
    greeting: "Hi Soham,",
    lead: "I'm reaching out from ",
    highlight: "JSS Academy of Technical Education",
    pitch: "I'm Aman Shukla, a fresher building with Java, Spring Boot, SQL, React, and AI/RAG. I love working alongside high-energy builders and would be excited to contribute to what you're shipping at Proofr.",
    footnote: "Sample outreach card · verified & sourced common ground",
    flipLabel: "Flip to Laksheya",
  },
  {
    tag: "Specimen · Card 02",
    to: "Laksheya Khanna",
    email: "laksheyarajkhanna23@gmail.com",
    altEmail: null as string | null,
    greeting: "Hi Laksheya,",
    lead: "I work across ",
    highlight: "Java Spring Boot, React, SQL, and RAG",
    pitch: "I'm Aman Shukla, a fresher from JSS Academy of Technical Education. I bring high energy to fast-moving teams and would love to share what I've shipped and learn where I can contribute.",
    footnote: "Built from Aman Shukla's CV · JSS Academy of Technical Education · Fresher",
    flipLabel: "Flip to Soham",
  },
];

function SpecimenFace({ card }: { card: (typeof CARDS)[number] }) {
  return (
    <div className="border border-line-strong bg-sheet">
      <div className="flex items-center justify-between border-b border-line px-5 py-3">
        <Label>{card.tag}</Label>
      </div>
      <div className="space-y-1 border-b border-line px-5 py-3 font-mono text-[11px] text-graphite">
        <p>To&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;{card.to}</p>
        <p className="flex flex-wrap items-center gap-2">
          Email&nbsp;&nbsp;<span className="text-ink">{card.email}</span>
          {card.altEmail && <span className="text-graphite">· {card.altEmail}</span>}
          <Stamp kind="verified" size="sm" press />
        </p>
      </div>
      <div className="px-5 py-6 text-[15px] leading-relaxed">
        <p>{card.greeting}</p>
        <p className="mt-3">
          {card.lead}
          <mark className="evidence" style={{ animationDelay: "0.8s" }}>{card.highlight}</mark>
          <sup className="ml-0.5 font-mono text-[9px] text-accent">[1]</sup>
          {" — "}
          {card.pitch}
        </p>
      </div>
      <figcaption className="border-t border-dashed border-line-strong px-5 py-4 text-[12px] leading-snug text-graphite">
        <span className="mr-2 font-mono text-[9px] text-accent">[1]</span>
        {card.footnote}
      </figcaption>
    </div>
  );
}

function Specimen() {
  const [flipped, setFlipped] = useState(false);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    const id = setInterval(() => setFlipped((v) => !v), 2000);
    return () => clearInterval(id);
  }, [paused]);

  return (
    <motion.figure
      initial={{ opacity: 0, y: 30 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 1, delay: 0.7, ease: EASE }}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      style={{ perspective: 1200 }}
      className="relative"
    >
      <motion.div
        animate={{ rotateY: flipped ? 180 : 0 }}
        transition={{ duration: 0.85, ease: EASE }}
        style={{ transformStyle: "preserve-3d" }}
        className="relative grid"
      >
        <div style={{ backfaceVisibility: "hidden" }} className="col-start-1 row-start-1">
          <SpecimenFace card={CARDS[0]} />
        </div>
        <div style={{ backfaceVisibility: "hidden", transform: "rotateY(180deg)" }} className="col-start-1 row-start-1">
          <SpecimenFace card={CARDS[1]} />
        </div>
      </motion.div>
    </motion.figure>
  );
}

const STEPS = [
  { n: "01", title: "Add your background", body: "Drop in your CV. An AI reads it and pulls out your college, companies, projects and skills, and has to quote the line it found each one on, so it can't invent anything. Then six short questions about what you want." },
  { n: "02", title: "Find your people", body: "Every founder in the database is scored against you in milliseconds: sector, stage, city, skills, and above all real overlaps, like the same college or the same old employer. Each score shows its working." },
  { n: "03", title: "Write from common ground", body: "The email is built only from facts both sides can check. A second pass verifies every college, company and number against its source. If the AI fails the check, a plain template steps in." },
  { n: "04", title: "Send it yourself, then track it", body: "Nothing is sent for you. Gmail opens with the email filled in, and you press send. Back here, you mark it sent, check for replies, and get a nudge to follow up after five days." },
];

function StepVisual({ i }: { i: number }) {
  const top = SAMPLE_MATCHES.slice(0, 4);
  if (i === 0) return (
    <div className="space-y-4">
      <ScanLine />
      <div className="space-y-2 font-mono text-[11px] leading-relaxed text-graphite">
        <p className="text-ink">AMAN SHUKLA</p>
        <p><mark className="evidence">JSS Academy of Technical Education</mark> · Fresher</p>
        <p>Tech stack: <mark className="evidence" style={{ animationDelay: ".3s" }}>Java · Spring Boot · SQL · React · AI · RAG</mark></p>
        <p><mark className="evidence" style={{ animationDelay: ".6s" }}>Highly energetic builder</mark> who thrives alongside energetic teams</p>
      </div>
    </div>
  );
  if (i === 1) return (
    <ol className="divide-y divide-line">
      {top.map((m, k) => (
        <li key={m.founder.id} className="flex items-center gap-4 py-3">
          <span className="num text-[11px] text-graphite">{String(k + 1).padStart(3, "0")}</span>
          <span className="min-w-0 flex-1">
            <span className="serif block truncate text-lg">{m.company.name}</span>
            <span className="label-tight block truncate text-accent">{m.reasons[0]}</span>
          </span>
          <span className="num text-sm">{m.score}</span>
        </li>
      ))}
    </ol>
  );
  if (i === 2) return (
    <div className="grid grid-cols-[1fr_120px] gap-4 text-[13px] leading-relaxed">
      <div className="space-y-2">
        <p>Hi Soham,</p>
        <p>I'm Aman from <span className="border-b border-accent">JSS Academy of Technical Education</span>…</p>
        <p className="text-graphite">I build with <span className="border-b border-accent">Java, Spring Boot, React &amp; RAG</span>…</p>
      </div>
      <div className="space-y-2 border-l border-line pl-3 font-mono text-[9px] uppercase leading-snug tracking-[0.12em] text-graphite">
        <p><span className="text-accent">✓</span> u.edu</p>
        <p><span className="text-accent">✓</span> u.skills</p>
        <p><span className="text-accent">✓</span> c.sector</p>
        <p className="text-muted">— 0 unsupported claims</p>
      </div>
    </div>
  );
  return (
    <div className="space-y-5">
      {["Drafted", "Opened in Gmail", "Sent", "Follow-up due · day 5", "Replied"].map((s, k) => (
        <div key={s} className="flex items-center gap-4">
          <span className={`h-2 w-2 rounded-full ${k < 3 ? "bg-accent" : k === 3 ? "bg-amber" : "border border-line-strong"}`} />
          <span className="label-tight text-ink">{s}</span>
          <span className="h-px flex-1 bg-line" />
        </div>
      ))}
    </div>
  );
}

function Workflow() {
  const [active, setActive] = useState(0);
  return (
    <section className="mx-auto mt-40 max-w-7xl px-6 md:px-10">
      <div className="flex items-end justify-between rule-b pb-4">
        <Label className="text-ink">How it works</Label>
        <Label>Four steps · about three minutes</Label>
      </div>
      <div className="grid gap-12 pt-4 md:grid-cols-2 md:gap-20">
        <ol>
          {STEPS.map((s, i) => (
            <StepRow key={s.n} s={s} active={active === i} onActive={() => setActive(i)} />
          ))}
        </ol>
        <div className="hidden md:block">
          <div className="sticky top-32 border border-line bg-sheet">
            <div className="flex items-center justify-between border-b border-line px-5 py-3">
              <Label>{STEPS[active].n} / 04</Label>
              <Label className="text-ink">{STEPS[active].title}</Label>
            </div>
            <motion.div key={active} className="p-6" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, ease: EASE }}>
              <StepVisual i={active} />
            </motion.div>
          </div>
        </div>
      </div>
    </section>
  );
}

function StepRow({ s, active, onActive }: { s: (typeof STEPS)[number]; active: boolean; onActive: () => void }) {
  const ref = useRef<HTMLLIElement>(null);
  const inView = useInView(ref, { margin: "-45% 0px -45% 0px" });
  useEffect(() => { if (inView) onActive(); }, [inView]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <li ref={ref} onMouseEnter={onActive} className="group cursor-default border-b border-line py-10 md:py-14">
      <div className="flex gap-6">
        <span className={`num text-sm transition-colors duration-500 ${active ? "text-accent" : "text-muted"}`}>{s.n}</span>
        <div>
          <h3 className={`serif text-3xl transition-colors duration-500 md:text-4xl ${active ? "text-ink" : "text-muted"}`}>{s.title}</h3>
          <p className={`mt-4 max-w-md leading-relaxed transition-colors duration-500 ${active ? "text-graphite" : "text-muted"}`}>{s.body}</p>
        </div>
      </div>
    </li>
  );
}

export default function Welcome() {
  const profile = useStore((s) => s.profile);
  const hasMatches = personalisation(profile) !== "none";

  const stats = [
    { n: STATS.companies, label: "Indian startups", note: "YC-backed and Elevation Capital portfolio, based in India" },
    { n: STATS.founders, label: "Founders", note: `${STATS.linkedin} with a LinkedIn profile` },
    { n: STATS.confirmed, label: "Verified emails", note: `+${STATS.likely} likely: unconfirmed best guesses, labelled as such` },
    { n: 100, label: "% facts sourced", note: "Every claim links to where we read it", suffix: true },
  ];

  return (
    <div>
      {/* hero */}
      <section className="mx-auto max-w-7xl px-6 md:px-10">
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 1 }} className="flex flex-wrap items-center justify-between gap-2 rule-b pb-4">
          <Label className="text-ink">No. 01 · Cold email, without the cold</Label>
          <Label>Index updated {sourcedOn}</Label>
        </motion.div>
        <h1 className="serif mt-10 text-[13vw] uppercase leading-[0.86] tracking-[-0.04em] md:text-[9vw]">
          {heroLine("Start with", 0)}
          {heroLine("something", 1)}
          {heroLine("true.", 2, "italic normal-case text-accent")}
        </h1>
        <div className="mt-14 grid gap-12 md:grid-cols-12">
          <motion.div className="md:col-span-6" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 1, delay: 0.55, ease: EASE }}>
            <p className="max-w-md text-lg leading-relaxed text-graphite">
              Common Ground finds the Indian founders you have a real connection with, like the same college, the same old employer or the
              same problem, and helps you write them a short email that opens with it. <span className="text-ink">Every fact comes with its source.</span>
            </p>
            <div className="mt-10 flex flex-wrap gap-4">
              {hasMatches ? (
                <ButtonLink to="/discover">Continue to your matches <ArrowUpRight size={14} /></ButtonLink>
              ) : (
                <ButtonLink to="/start">Add your background <ArrowUpRight size={14} /></ButtonLink>
              )}
            </div>
            <p className="mt-6 label-tight text-graphite">No sign-up. Nothing leaves your browser except the text you choose to send to the AI.</p>
          </motion.div>
          <div className="md:col-span-6 md:col-start-7"><Specimen /></div>
        </div>
      </section>

      {/* stats */}
      <section className="mx-auto mt-32 max-w-7xl px-6 md:px-10">
        <div className="grid grid-cols-2 border-l border-t border-line md:grid-cols-4">
          {stats.map((s, i) => (
            <Reveal key={s.label} delay={i * 0.08} className="border-b border-r border-line p-6 md:p-8">
              <p className="num text-4xl md:text-5xl"><CountUp to={s.n} />{s.suffix ? <span className="text-muted">%</span> : null}</p>
              <p className="label mt-4 text-ink">{s.suffix ? "Facts sourced" : s.label}</p>
              <p className="mt-2 text-sm text-graphite">{s.note}</p>
            </Reveal>
          ))}
        </div>
      </section>

      {/* manifesto */}
      <section className="mx-auto mt-40 max-w-5xl px-6 md:px-10">
        <Label className="text-accent">The idea</Label>
        <WordReveal className="serif mt-8 text-3xl leading-[1.25] md:text-5xl"
          text="Most cold emails die in the first line. They flatter, they guess, and they could have been sent to anyone. A founder replies to the one that could only have come from you: the same hostel, the same first job, the problem you've already built for. So we only write what we can prove." />
      </section>

      <Workflow />

      {/* the rules */}
      <section className="mx-auto mt-40 max-w-7xl px-6 md:px-10">
        <div className="rule-b pb-4"><Label className="text-ink">Three rules the tool keeps</Label></div>
        <div className="grid md:grid-cols-3">
          {[
            ["Only true things", "The AI writes from a list of facts and nothing else. A checker rejects any college, company or number that isn't in that list."],
            ["A source for every claim", "Each fact about a founder carries the sentence it came from and a link to the page. You can check anything before you send it."],
            ["Nothing sends without you", "No inbox access, no auto-send. Gmail opens with your email ready. In this demo, every email goes to you, not the founder."],
          ].map(([t, b], i) => (
            <Reveal key={t} delay={i * 0.1} className={`py-10 md:px-8 ${i ? "border-t border-line md:border-l md:border-t-0" : "md:pl-0"}`}>
              <span className="num text-sm text-accent">0{i + 1}</span>
              <h3 className="serif mt-4 text-3xl">{t}</h3>
              <p className="mt-4 leading-relaxed text-graphite">{b}</p>
            </Reveal>
          ))}
        </div>
      </section>

      {/* the data */}
      <section className="mx-auto mt-40 max-w-7xl px-6 md:px-10">
        <div className="grid gap-12 border-t border-ink pt-10 md:grid-cols-12">
          <div className="md:col-span-5">
            <Label className="text-accent">The database</Label>
            <h2 className="serif mt-6 text-4xl leading-tight md:text-5xl">Built from public pages, checked by the mail server itself.</h2>
            <p className="mt-6 leading-relaxed text-graphite">
              Companies come from open YC data and Elevation Capital's portfolio; founders' backgrounds from their own company pages and Wikipedia.
              Emails are found from published addresses and common patterns, then checked with the company's mail server without sending anything.
            </p>
            <ButtonLink to="/startups#about" variant="quiet" className="mt-8">Read the method <ArrowUpRight size={12} /></ButtonLink>
          </div>
          <div className="md:col-span-6 md:col-start-7">
            {[
              { k: "verified" as const, n: STATS.verified, t: "The mail server confirmed the mailbox exists." },
              { k: "published" as const, n: STATS.published, t: "Printed on the company's own website." },
              { k: "likely" as const, n: STATS.likely, t: "The server accepts every address, so we use the company's most common pattern." },
            ].map((r, i) => (
              <Reveal key={r.k} delay={i * 0.1} className="flex items-center gap-6 border-b border-line py-6">
                <span className="w-28 shrink-0"><Stamp kind={r.k} /></span>
                <span className="num w-14 shrink-0 text-2xl">{r.n}</span>
                <span className="text-graphite">{r.t}</span>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* closing CTA */}
      <section className="mx-auto mt-48 max-w-7xl px-6 text-center md:px-10">
        <Reveal>
          <h2 className="serif text-5xl leading-[0.95] md:text-8xl">Your first email<br /><span className="italic text-accent">is three minutes away.</span></h2>
          <div className="mt-12 flex flex-wrap justify-center gap-4">
            {hasMatches ? (
              <ButtonLink to="/discover">Continue to your matches <ArrowUpRight size={14} /></ButtonLink>
            ) : (
              <ButtonLink to="/start">Add your background <ArrowUpRight size={14} /></ButtonLink>
            )}
          </div>
        </Reveal>
      </section>
    </div>
  );
}
