import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, Navigate, useParams, useSearchParams } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, Check, Copy, Mail, RefreshCw, Send } from "lucide-react";
import { Button, ButtonA } from "../../components/ui/Button";
import { Chip, EASE, Label, PulseDot, ScanLine } from "../../components/ui/bits";
import { Stamp, stampKind } from "../../components/ui/Stamp";
import { findFounder } from "../../lib/data";
import { host, isFounderAddress, useTestAddress } from "../../lib/hooks";
import { emptyProfile, STATUS_LABEL, useStore, type OutreachEntry } from "../../lib/store";
import { draft as apiDraft, health } from "../../lib/api";
import { gmailComposeUrl, mailtoUrl, prepare, TEST_MODE, tooLongForLink } from "../../lib/gmail";
import { buildFacts, firstName } from "../../../shared/facts";
import { templateDraft } from "../../../shared/template";
import type { DraftFact } from "../../../shared/types";

type Tone = "warm" | "formal" | "brief";
type Style = "project_first" | "observation_led" | "short_direct" | "founder_story" | "mini_proposal";
const STYLES: { id: Style; label: string }[] = [
  { id: "project_first", label: "Project first" },
  { id: "observation_led", label: "Observation" },
  { id: "short_direct", label: "Short & direct" },
  { id: "founder_story", label: "Founder story" },
  { id: "mini_proposal", label: "Mini proposal" },
];
type Origin = { by: "llm" | "template"; warnings: string[] };

const ORIGIN_TEXT = (o: Origin, nFacts: number) => {
  if (o.by === "llm") return `Written by AI · checked against ${nFacts} facts`;
  if (o.warnings.includes("ai_failed_check")) return "Template · the AI draft failed the fact check";
  if (o.warnings.includes("ai_unavailable")) return "Template · AI not configured";
  if (o.warnings.includes("offline")) return "Template · server unreachable";
  return "Template";
};

const KIND_TITLE: Record<DraftFact["kind"], string> = { shared: "What you share", company: "About them", user: "About you", ask: "The ask" };

export default function Compose() {
  const { id = "" } = useParams();
  const [params] = useSearchParams();
  const kind: "first" | "follow_up" = params.get("kind") === "follow_up" ? "follow_up" : "first";
  const hit = findFounder(id);
  const profile = useStore((s) => s.profile);
  const entry = useStore((s) => s.outreach[id]) as OutreachEntry | undefined;
  const tone = useStore((s) => s.settings.tone);
  const account = useStore((s) => s.settings.gmailAccount);
  const setSettings = useStore((s) => s.setSettings);
  const track = useStore((s) => s.track);
  const markSent = useStore((s) => s.markSent);
  const setPending = useStore((s) => s.setPendingSend);
  const testTo = useTestAddress();

  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [used, setUsed] = useState<string[]>([]);
  const [facts, setFacts] = useState<DraftFact[]>([]);
  const [origin, setOrigin] = useState<Origin>({ by: "template", warnings: [] });
  const [loading, setLoading] = useState(false);
  const [aiOn, setAiOn] = useState<boolean | null>(null);
  const [style, setStyle] = useState<Style>("project_first");
  const [instruction, setInstruction] = useState("");
  const [copied, setCopied] = useState(false);
  const [addr, setAddr] = useState("");
  const [editAddr, setEditAddr] = useState(false);
  const [nudge, setNudge] = useState(false);
  const addrInput = useRef<HTMLInputElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const started = useRef("");
  const dirty = useRef(false);          // the user has edited since the last generated draft
  const request = useRef(0);            // only the latest generate() may write its result
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef({ subject: "", body: "", used: [] as string[], by: "template" as "llm" | "template" });
  latest.current = { subject, body, used, by: origin.by };

  const p = profile ?? emptyProfile();
  const c = hit?.company, f = hit?.founder;

  useEffect(() => { health().then((h) => setAiOn(h.ai)).catch(() => setAiOn(false)); }, []);

  // Save the draft. Reads the *current* stored status, so a delayed save can never undo "Opened" or "Sent".
  // A follow-up is stored separately and never replaces the first email's draft.
  const save = useCallback((d: { subject: string; body: string; used_fact_ids: string[]; generated_by: "llm" | "template" }) => {
    if (!c || !f || !d.body) return;
    const now = useStore.getState().outreach[f.id];
    const status = now && !["saved", "drafted"].includes(now.status) ? now.status : "drafted";
    const draft = { ...d, editedAt: new Date().toISOString() };
    track({ founderId: f.id, companyId: c.id, founderName: f.name, companyName: c.name, email: f.email?.address ?? null },
      status, kind === "follow_up" ? { followUpDraft: draft } : { draft });
  }, [c, f, kind, track]);

  const flush = useCallback(() => {
    if (!timer.current) return;
    clearTimeout(timer.current); timer.current = null;
    const l = latest.current;
    save({ subject: l.subject, body: l.body, used_fact_ids: l.used, generated_by: l.by });
  }, [save]);

  const generate = useCallback(async (opts: { tone?: Tone; style?: Style; instruction?: string } = {}) => {
    if (!c || !f) return;
    if (dirty.current && !confirm("Replace your edits with a new draft?")) return;
    if (opts.tone) setSettings({ tone: opts.tone });
    if (opts.style) setStyle(opts.style);
    const my = ++request.current;
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    setLoading(true);
    let d, fx: DraftFact[], o: Origin;
    try {
      const prev = useStore.getState().outreach[f.id]?.draft?.subject;
      const r = await apiDraft({ founder_id: f.id, profile: p, tone: opts.tone ?? tone, style: opts.style ?? style, instruction: opts.instruction || undefined, kind,
        previous: kind === "follow_up" ? { subject: prev } : undefined });
      d = r.draft; fx = r.facts; o = { by: r.draft.generated_by, warnings: r.draft.warnings ?? [] };
    } catch {
      // server unreachable: the same template, built in the browser from the same facts
      fx = buildFacts(p, c, f); d = templateDraft(p, c, f, fx, kind); o = { by: "template", warnings: ["offline"] };
    }
    if (my !== request.current) return; // a newer request started; drop this one
    setFacts(fx); setSubject(d.subject); setBody(d.body); setUsed(d.used_fact_ids); setOrigin(o);
    dirty.current = false;
    save(d);
    setLoading(false);
  }, [c, f, p, tone, style, kind, save, setSettings]);

  // load or generate when founder or kind changes
  useEffect(() => {
    if (!c || !f) return;
    const key = `${f.id}:${kind}`;
    if (started.current === key) return;
    started.current = key;
    dirty.current = false;
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    const saved = kind === "first" ? entry?.draft : entry?.followUpDraft;
    if (saved) {
      setSubject(saved.subject); setBody(saved.body); setUsed(saved.used_fact_ids);
      setOrigin({ by: saved.generated_by, warnings: saved.warnings ?? [] });
      setFacts(buildFacts(p, c, f));
    } else generate();
  }, [c, f, kind]); // eslint-disable-line react-hooks/exhaustive-deps

  // autosave edits (and save immediately when leaving the page or the tab)
  useEffect(() => {
    if (!started.current || loading || !body || !dirty.current) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => { timer.current = null; save({ subject, body, used_fact_ids: used, generated_by: origin.by }); }, 500);
  }, [subject, body]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    window.addEventListener("pagehide", flush);
    return () => { window.removeEventListener("pagehide", flush); flush(); };
  }, [flush]);

  const edit = (fn: () => void) => { dirty.current = true; fn(); };

  const fit = (el: HTMLTextAreaElement | null) => { if (el) { el.style.height = "auto"; el.style.height = `${el.scrollHeight + 2}px`; } };
  useLayoutEffect(() => fit(area.current), [body, loading]);

  if (!hit || !c || !f) return <Navigate to="/discover" replace />;

  const words = body.trim() ? body.trim().split(/\s+/).length : 0;
  const placeholder = /\[[^\]]{3,}\]/.test(body);
  const out = prepare(f.name, f.email?.address ?? null, testTo, subject, body);
  const longLink = tooLongForLink(out);
  const founderAddr = isFounderAddress(testTo);
  const canSend = !!testTo && !founderAddr && !!body.trim() && !!subject.trim() && !placeholder && !loading;
  // why sending is blocked, in plain words (shown under the buttons)
  const blocker = loading ? "Wait for the draft to finish."
    : !testTo ? "Add your Gmail address above first. In test mode the email goes to you."
    : founderAddr ? "That address belongs to a startup in our database. Test emails must go to your own inbox."
    : placeholder ? "Replace the text in [brackets] with something true about you first."
    : !subject.trim() || !body.trim() ? "The email needs a subject and a body." : "";
  const validAddr = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(addr.trim()) && !isFounderAddress(addr.trim());
  const addrProblem = addr.trim() && isFounderAddress(addr.trim()) ? "That's a startup's address. Use your own." : "";
  const saveAddr = () => { if (validAddr) { setSettings({ gmailAccount: addr.trim() }); setEditAddr(false); } };
  const blocked = (e: React.MouseEvent) => {
    e.preventDefault();
    setNudge(true); setTimeout(() => setNudge(false), 900);
    if (!testTo) addrInput.current?.focus();
  };
  const grouped = (["shared", "company", "user", "ask"] as const).map((k) => ({ k, items: facts.filter((x) => x.kind === k && x.id !== "u.name") })).filter((g) => g.items.length);

  const opened = () => {
    flush();
    const now = useStore.getState().outreach[f.id];
    // a first email moves to "Opened in Gmail" (never backwards from Sent); a follow-up leaves the record alone
    if (kind === "first" && (!now || ["saved", "drafted", "opened"].includes(now.status))) {
      track({ founderId: f.id, companyId: c.id, founderName: f.name, companyName: c.name, email: f.email?.address ?? null }, "opened");
    }
    setPending({ founderId: f.id, at: new Date().toISOString(), kind });
  };
  const copy = async () => {
    await navigator.clipboard.writeText(`To: ${out.to}\nSubject: ${out.subject}\n\n${out.body}`);
    setCopied(true); setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="mx-auto max-w-7xl px-6 md:px-10">
      <div className="flex items-center justify-between rule-b pb-4">
        <Link to={`/founder/${f.id}`} className="label inline-flex items-center gap-2 text-ink hover:text-accent"><ArrowLeft size={12} /> {f.name}</Link>
        <Label>{kind === "follow_up" ? "Follow-up" : "First email"}{entry ? ` · ${STATUS_LABEL[entry.status]}` : ""}</Label>
      </div>

      <h1 className="serif mt-10 text-5xl leading-none md:text-7xl">
        {kind === "follow_up" ? "A gentle nudge to " : "A letter to "}<span className="italic text-accent">{firstName(f)}.</span>
      </h1>
      {!profile && (
        <p className="mt-6 border-l-2 border-amber pl-4 text-graphite">
          You haven't added your background, so the email can't say anything about you. <Link to="/start" className="text-ink underline underline-offset-4">Add it</Link> or fill in the brackets yourself.
        </p>
      )}

      <div className="mt-12 grid gap-10 lg:grid-cols-12">
        {/* the letter */}
        <div className="lg:col-span-8">
          <div className="relative border border-line-strong bg-white/90">
            <div className="flex items-center justify-between border-b border-line-strong bg-sheet px-6 py-3">
              <span className="flex items-center gap-3">
                {loading ? <PulseDot color="bg-scan" /> : <span className={`h-2 w-2 rounded-full ${origin.by === "llm" ? "bg-accent" : "bg-amber"}`} />}
                <Label className="text-ink">{loading ? "Writing from the facts…" : ORIGIN_TEXT(origin, facts.length)}</Label>
              </span>
              <span className={`num text-[11px] ${words > 150 ? "text-amber" : "text-graphite"}`}>{words} words</span>
            </div>
            {loading && <ScanLine />}

            <div className="space-y-1 border-b border-line px-6 py-4 font-mono text-[12px]">
              <p className="flex gap-4"><span className="w-16 shrink-0 text-graphite">To</span>
                {TEST_MODE
                  ? <span>{testTo || <span className="text-amber">your address, below</span>} <span className="text-graphite">(test)</span> <span className="ml-2 text-muted line-through">{f.email?.address ?? "no founder email"}</span></span>
                  : <span>{f.email?.address}</span>}
              </p>
              <label className="flex items-baseline gap-4"><span className="w-16 shrink-0 text-graphite">Subject</span>
                <input value={subject} onChange={(e) => edit(() => setSubject(e.target.value))} disabled={loading} placeholder="Click to edit subject…"
                  className="w-full rounded-[2px] border border-line bg-paper/40 px-3 py-1.5 font-sans text-[15px] outline-none transition-colors focus:border-accent focus:bg-white" />
              </label>
            </div>

            <AnimatePresence mode="wait">
              {loading && !body ? (
                <motion.div key="ghost" className="space-y-3 px-6 py-8" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                  {[90, 100, 96, 70, 0, 100, 84, 40].map((w, i) => <div key={i} className="h-3 bg-line/70" style={{ width: `${w}%`, opacity: w ? 1 : 0 }} />)}
                </motion.div>
              ) : (
                <motion.div key="body" initial={{ opacity: 0 }} animate={{ opacity: loading ? 0.35 : 1 }} transition={{ duration: 0.5 }}>
                  <textarea ref={(el) => { area.current = el; fit(el); }} value={body} onChange={(e) => edit(() => setBody(e.target.value))} disabled={loading} spellCheck placeholder="Write or edit your email here…"
                    className="block w-full resize-none border-0 bg-transparent px-6 py-7 text-[16px] leading-[1.8] outline-none focus:bg-white/60" />
                </motion.div>
              )}
            </AnimatePresence>

            {placeholder && !loading && (
              <p className="border-t border-dashed border-amber/60 bg-amber-wash/50 px-6 py-3 text-[13px] text-amber">
                Replace the text in [brackets] with something true about you before sending.
              </p>
            )}
          </div>

          {/* rewrite */}
          <div className="mt-6 space-y-4 border border-line-strong bg-sheet p-5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="label-tight mr-1 text-graphite">Style</span>
              {STYLES.map((s) => (
                <Chip key={s.id} on={style === s.id} disabled={loading || aiOn === false} onClick={() => generate({ style: s.id })}>{s.label}</Chip>
              ))}
            </div>
            <div className="flex flex-col gap-4 border-t border-line pt-4 md:flex-row md:items-center">
              <div className="flex flex-wrap items-center gap-2">
                <span className="label-tight mr-1 text-graphite">Tone</span>
                {(["warm", "formal", "brief"] as Tone[]).map((t) => (
                  <Chip key={t} on={tone === t} disabled={loading || aiOn === false} onClick={() => generate({ tone: t })}>{t[0].toUpperCase() + t.slice(1)}</Chip>
                ))}
                <Button variant="quiet" type="button" disabled={loading || aiOn === false} onClick={() => generate({ tone, style })} className="!px-3 !py-2">
                  <RefreshCw size={12} className={loading ? "animate-spin" : ""} /> Regenerate
                </Button>
              </div>
              <form className="flex flex-1 items-center gap-3" onSubmit={(e) => { e.preventDefault(); generate({ instruction }); }}>
                <input className="field py-2" maxLength={200} value={instruction} disabled={aiOn === false} onChange={(e) => setInstruction(e.target.value)} placeholder="Ask for a change: shorter, mention my project…" />
                <Button variant="ghost" type="submit" disabled={loading || aiOn === false || !instruction.trim()} className="shrink-0 !px-4 !py-3"><RefreshCw size={12} className={loading ? "animate-spin" : ""} /> Rewrite</Button>
              </form>
            </div>
          </div>

          {aiOn === false && (
            <p className="mt-3 text-[13px] text-graphite">Tone and rewrite need the AI, which isn't set up here. Edit the text directly: it saves as you type.</p>
          )}

          {/* send */}
          <div className="mt-8">
            <Label className="text-ink">Send</Label>
            {TEST_MODE && (
              <p className="mt-3 max-w-2xl text-[14px] leading-relaxed text-graphite">
                <span className="text-amber">Test mode.</span> Gmail opens addressed to <span className="text-ink">you</span>, with the founder's name and email in the subject, so you can see exactly what they'd receive. Nothing ever goes to a real founder.
              </p>
            )}
            {!testTo || editAddr ? (
              <form className="mt-5 flex max-w-xl items-end gap-3" onSubmit={(e) => { e.preventDefault(); saveAddr(); }}>
                <label className="flex-1">
                  <span className="label text-graphite">Your Gmail address (test emails go here)</span>
                  {addrProblem && <span className="mt-1 block text-[12px] text-amber">{addrProblem}</span>}
                  <input ref={addrInput} className={`field ${nudge && !testTo ? "!border-amber" : ""}`} type="email" value={addr} autoFocus={editAddr}
                    onChange={(e) => setAddr(e.target.value)} placeholder="you@gmail.com" />
                </label>
                <Button type="submit" variant={validAddr ? "primary" : "ghost"} disabled={!validAddr} className="!px-4 !py-3">Save</Button>
              </form>
            ) : (
              <p className="mt-5 font-mono text-[12px] text-graphite">
                Test emails go to <span className="text-ink">{testTo}</span>
                <button type="button" className="label-tight ml-3 text-graphite underline underline-offset-4 hover:text-ink" onClick={() => { setAddr(testTo); setEditAddr(true); }}>Change</button>
              </p>
            )}
            <div className="mt-6 flex flex-wrap items-center gap-3">
              {longLink ? (
                <Button onClick={copy} disabled={!canSend}>{copied ? <Check size={13} /> : <Copy size={13} />} Copy, then paste in Gmail</Button>
              ) : (
                <ButtonA href={canSend ? gmailComposeUrl(out, account || undefined) : undefined} target="_blank" rel="noreferrer" onClick={(e) => { if (!canSend) blocked(e); else opened(); }}
                  className={canSend ? "" : "cursor-not-allowed opacity-40"}>
                  <Send size={13} /> Open in Gmail
                </ButtonA>
              )}
              <ButtonA variant="ghost" href={canSend ? mailtoUrl(out) : undefined} onClick={(e) => { if (!canSend) blocked(e); else opened(); }}
                className={`!px-4 ${canSend ? "" : "cursor-not-allowed opacity-40"}`}><Mail size={13} /> Mail app</ButtonA>
              {!longLink && <Button variant="ghost" className="!px-4" onClick={copy} disabled={!body}>{copied ? <Check size={13} /> : <Copy size={13} />} {copied ? "Copied" : "Copy"}</Button>}
              {entry && entry.status !== "sent" && entry.status !== "replied" && (
                <button className="label-tight ml-2 text-graphite underline underline-offset-4 hover:text-ink" onClick={() => { flush(); markSent(f.id, kind); }}>I sent it another way</button>
              )}
            </div>
            {blocker && <p className={`mt-3 text-sm transition-colors duration-300 ${nudge ? "text-ink" : "text-amber"}`}>{blocker}</p>}
            {longLink && <p className="mt-3 text-sm text-graphite">This email is too long for a Gmail link, so copy it instead.</p>}
          </div>
        </div>

        {/* margin notes: the facts */}
        <aside className="lg:col-span-4">
          <div className="lg:sticky lg:top-28">
            <div className="flex items-center justify-between border-b border-ink pb-3">
              <Label className="text-ink">The facts it may use</Label>
              <span className="num text-[11px] text-accent">{used.length} used</span>
            </div>
            <p className="mt-3 text-[13px] leading-relaxed text-graphite">The email can only say what's below. A checker rejects any college, company or number that isn't here.</p>
            <div className="mt-6 space-y-7">
              {grouped.map((g) => (
                <div key={g.k}>
                  <Label>{KIND_TITLE[g.k]}</Label>
                  <ul className="mt-3 space-y-3">
                    {g.items.map((x, i) => {
                      const on = used.includes(x.id);
                      return (
                        <motion.li key={x.id} initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.5, delay: i * 0.04, ease: EASE }}
                          className={`border-l-2 pl-3 text-[13px] leading-snug ${on ? "border-accent text-ink" : "border-line text-graphite"}`}>
                          {on && <span className="mr-1 text-accent">✓</span>}{x.text}
                          {x.source_url && <a href={x.source_url} target="_blank" rel="noreferrer" className="ml-1 font-mono text-[9px] text-accent hover:underline">{host(x.source_url)}</a>}
                        </motion.li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
            <div className="mt-8 border-t border-line pt-5">
              <Label>Founder email</Label>
              <div className="mt-2 flex items-center gap-3">
                <span className="font-mono text-[12px]">{f.email?.address ?? "—"}</span>
                <Stamp kind={stampKind(f.email)} size="sm" />
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
