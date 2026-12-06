import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import { ArrowUpRight, Check, Copy, Download, Inbox, Trash } from "lucide-react";
import { ButtonLink, Button } from "../../components/ui/Button";
import { Chip, EASE, Empty, Label } from "../../components/ui/bits";
import { gmailReplySearchUrl } from "../../lib/gmail";
import { FOLLOW_UP_DAYS, isFollowUpDue, STATUS_LABEL, useStore, type OutreachEntry, type Status } from "../../lib/store";

const SEGMENTS: { label: string; of: Status[]; cls: string }[] = [
  { label: "Drafting", of: ["saved", "drafted", "opened"], cls: "bg-line-strong" },
  { label: "Sent", of: ["sent"], cls: "bg-ink" },
  { label: "Replied", of: ["replied", "meeting"], cls: "bg-accent" },
  { label: "Closed", of: ["not_interested", "bounced"], cls: "bg-amber" },
];
const ALL: Status[] = ["saved", "drafted", "opened", "sent", "replied", "meeting", "not_interested", "bounced"];
const DOT: Partial<Record<Status, string>> = { sent: "bg-ink", replied: "bg-accent", meeting: "bg-accent", not_interested: "bg-muted", bounced: "bg-amber", opened: "border border-ink", drafted: "border border-line-strong", saved: "border border-line-strong" };

const fmt = (iso?: string) => (iso ? new Date(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "short" }) : "—");
const daysSince = (iso?: string) => (iso ? Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000) : null);

function toCsv(rows: OutreachEntry[]) {
  const q = (s: unknown) => `"${String(s ?? "").replace(/"/g, '""')}"`;
  const head = ["founder", "company", "email", "status", "sent_at", "follow_ups", "subject", "notes"];
  return [head.join(","), ...rows.map((r) => [r.founderName, r.companyName, r.email, r.status, r.sentAt, r.followUps, r.draft?.subject, r.notes].map(q).join(","))].join("\n");
}

function EntryRow({ e }: { e: OutreachEntry }) {
  const [panel, setPanel] = useState<"closed" | "notes" | "email">("closed");
  const [noteDraft, setNoteDraft] = useState(e.notes);
  const [noteSaved, setNoteSaved] = useState(false);
  const [copied, setCopied] = useState(false);
  const setStatus = useStore((s) => s.setStatus);
  const setNotes = useStore((s) => s.setNotes);
  const remove = useStore((s) => s.remove);
  const account = useStore((s) => s.settings.gmailAccount);
  const due = isFollowUpDue(e);
  const d = daysSince(e.sentAt);
  const isSent = !!e.sentAt || ["sent", "replied", "meeting", "not_interested", "bounced"].includes(e.status);
  const dirtyNote = noteDraft !== e.notes;

  useEffect(() => { setNoteDraft(e.notes); }, [e.notes]);

  const saveNote = () => {
    setNotes(e.founderId, noteDraft);
    setNoteSaved(true);
    setTimeout(() => setNoteSaved(false), 1600);
  };

  const copySent = async () => {
    if (!e.draft) return;
    await navigator.clipboard.writeText(`Subject: ${e.draft.subject}\n\n${e.draft.body}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <li className="border-b border-line">
      <div className="grid grid-cols-[1fr_auto] items-center gap-4 py-5 md:grid-cols-[minmax(0,2fr)_170px_110px_minmax(0,1.6fr)]">
        <button className="min-w-0 text-left" onClick={() => setPanel(panel === "closed" ? (isSent ? "email" : "notes") : "closed")}>
          <span className="serif block truncate text-2xl">{e.founderName}</span>
          <span className="block truncate text-[13px] text-graphite">{e.companyName} · <span className="font-mono text-[11px]">{e.email ?? "no email"}</span></span>
        </button>
        <label className="flex items-center gap-2.5">
          <span className={`h-2 w-2 shrink-0 rounded-full ${DOT[e.status] ?? ""}`} />
          <select value={e.status} onChange={(x) => setStatus(e.founderId, x.target.value as Status)}
            className="w-full cursor-pointer border-0 bg-transparent font-mono text-[11px] uppercase tracking-[0.12em] outline-none">
            {ALL.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
          </select>
        </label>
        <span className="hidden md:block">
          <span className="num block text-[12px]">{fmt(e.sentAt)}</span>
          {d !== null && <span className={`label-tight ${due ? "text-amber" : "text-graphite"}`}>{due ? "Follow up" : `${d}d ago`}</span>}
        </span>
        <span className="col-span-2 flex flex-wrap items-center gap-x-4 gap-y-2 md:col-span-1 md:justify-end">
          {due && <Link to={`/compose/${e.founderId}?kind=follow_up`} className="label-tight bg-amber px-2 py-1 text-white">Write follow-up</Link>}
          {e.email && ["sent", "opened"].includes(e.status) && (
            <a href={gmailReplySearchUrl(e.email, account || undefined)} target="_blank" rel="noreferrer" className="label-tight inline-flex items-center gap-1 text-graphite hover:text-ink" title="Search your Gmail for a reply from this founder">
              <Inbox size={11} /> Check reply
            </a>
          )}
          {isSent ? (
            <button type="button" onClick={() => setPanel(panel === "email" ? "closed" : "email")} className={`label-tight rounded-[2px] border px-2.5 py-1 transition-colors ${panel === "email" ? "border-accent bg-accent text-white" : "border-line-strong bg-white text-ink hover:border-ink"}`}>
              {panel === "email" ? "Hide email" : "View sent"}
            </button>
          ) : (
            <Link to={`/compose/${e.founderId}`} className="label-tight rounded-[2px] border border-line-strong bg-white px-2.5 py-1 text-ink hover:border-ink">
              Finish draft
            </Link>
          )}
          <button type="button" onClick={() => setPanel(panel === "notes" ? "closed" : "notes")} className={`label-tight rounded-[2px] border px-2.5 py-1 transition-colors ${panel === "notes" ? "border-ink bg-ink text-paper" : "border-line bg-sheet text-graphite hover:border-ink hover:text-ink"}`}>
            {panel === "notes" ? "Close notes" : e.notes ? "Notes ·" : "Notes"}
          </button>
        </span>
      </div>
      <AnimatePresence initial={false}>
        {panel === "email" && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.4, ease: EASE }} className="overflow-hidden">
            <div className="mb-6 rounded-[2px] border border-line-strong bg-white/90 p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
                <div>
                  <Label className="text-accent">Sent email · read-only</Label>
                  <p className="mt-1 font-mono text-[11px] text-graphite">
                    To {e.founderName} ({e.email ?? "no email"}) · Sent {fmt(e.sentAt)}
                  </p>
                </div>
                {e.draft && (
                  <Button type="button" variant="quiet" onClick={copySent} className="!px-3 !py-1.5">
                    {copied ? <Check size={12} /> : <Copy size={12} />} {copied ? "Copied" : "Copy"}
                  </Button>
                )}
              </div>
              {e.draft ? (
                <div className="mt-4 space-y-3">
                  <p className="text-[15px] font-medium text-ink">Subject: {e.draft.subject}</p>
                  <p className="whitespace-pre-wrap text-[15px] leading-relaxed text-graphite">{e.draft.body}</p>
                </div>
              ) : (
                <p className="mt-4 text-sm text-graphite">No draft text was saved for this outreach.</p>
              )}
              {e.followUpDraft && (
                <div className="mt-6 border-t border-dashed border-line-strong pt-4">
                  <Label className="text-ink">Follow-up</Label>
                  <p className="mt-2 text-[14px] font-medium text-ink">Subject: {e.followUpDraft.subject}</p>
                  <p className="mt-2 whitespace-pre-wrap text-[14px] leading-relaxed text-graphite">{e.followUpDraft.body}</p>
                </div>
              )}
            </div>
          </motion.div>
        )}
        {panel === "notes" && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.4, ease: EASE }} className="overflow-hidden">
            <div className="grid gap-8 pb-6 md:grid-cols-2">
              <div>
                <Label>Notes</Label>
                <textarea className="field mt-2 min-h-24" value={noteDraft} placeholder="Anything to remember: what they said, when to try again…" onChange={(x) => { setNoteDraft(x.target.value); setNoteSaved(false); }} />
                <div className="mt-3 flex items-center gap-3">
                  <Button type="button" variant={dirtyNote ? "primary" : "quiet"} disabled={!dirtyNote} onClick={saveNote} className="!px-4 !py-2">
                    {noteSaved ? <><Check size={12} /> Saved</> : "Save note"}
                  </Button>
                  {noteSaved && !dirtyNote && <span className="label-tight text-accent">Saved to this browser</span>}
                </div>
              </div>
              <div>
                <Label>History</Label>
                <ol className="mt-3 space-y-1.5">
                  {e.history.map((h, i) => (
                    <li key={i} className="flex gap-4 font-mono text-[11px]"><span className="w-14 text-graphite">{fmt(h.at)}</span><span>{STATUS_LABEL[h.status]}</span></li>
                  ))}
                </ol>
                {e.draft && <p className="mt-4 truncate text-[13px] text-graphite">Subject: <span className="text-ink">{e.draft.subject}</span></p>}
                <button type="button" onClick={() => { if (confirm(`Stop tracking ${e.founderName}?`)) remove(e.founderId); }} className="label-tight mt-4 inline-flex items-center gap-1 rounded-[2px] border border-line bg-white px-2.5 py-1 text-graphite hover:border-ink hover:text-ink">
                  <Trash size={11} /> Remove
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </li>
  );
}

export default function Outreach() {
  const outreach = useStore((s) => s.outreach);
  const [filter, setFilter] = useState<"all" | "due" | Status>("all");
  const rows = useMemo(() => Object.values(outreach).sort((a, b) =>
    Number(isFollowUpDue(b)) - Number(isFollowUpDue(a)) || (b.history.at(-1)?.at ?? "").localeCompare(a.history.at(-1)?.at ?? "")), [outreach]);

  const sent = rows.filter((r) => r.sentAt || ["sent", "replied", "meeting", "not_interested", "bounced"].includes(r.status)).length;
  const replied = rows.filter((r) => ["replied", "meeting"].includes(r.status)).length;
  const due = rows.filter((r) => isFollowUpDue(r)).length;
  const shown = rows.filter((r) => filter === "all" || (filter === "due" ? isFollowUpDue(r) : r.status === filter));

  const download = () => {
    const url = URL.createObjectURL(new Blob([toCsv(rows)], { type: "text/csv" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: "outreach.csv" });
    a.click(); URL.revokeObjectURL(url);
  };

  return (
    <div className="mx-auto max-w-7xl px-6 md:px-10">
      <div className="flex items-center justify-between rule-b pb-4">
        <Label className="text-ink">Outreach</Label>
        <Label>Follow-ups come due after {FOLLOW_UP_DAYS} days</Label>
      </div>
      <h1 className="serif mt-10 text-6xl leading-none md:text-8xl">The <span className="italic text-accent">ledger.</span></h1>

      {rows.length === 0 ? (
        <div className="mt-12">
          <Empty title="Nothing sent yet.">
            <p>Write your first email from Discover. Everything you draft and send shows up here, so you know who to follow up with.</p>
            <div className="mt-6"><ButtonLink to="/discover">Find your people <ArrowUpRight size={13} /></ButtonLink></div>
          </Empty>
        </div>
      ) : (
        <>
          <div className="mt-12 grid grid-cols-2 border-l border-t border-line md:grid-cols-5">
            {[
              { k: "Tracked", n: rows.length },
              { k: "Sent", n: sent },
              { k: "Replied", n: replied },
              { k: "Reply rate", n: sent ? `${Math.round((replied / sent) * 100)}%` : "—" },
              { k: "Follow-ups due", n: due, warn: due > 0 },
            ].map((s) => (
              <div key={s.k} className="border-b border-r border-line p-5">
                <p className={`num text-4xl ${s.warn ? "text-amber" : ""}`}>{s.n}</p>
                <p className="label mt-3 text-graphite">{s.k}</p>
              </div>
            ))}
          </div>

          {/* pipeline bar: one segment per current status */}
          <div className="mt-8 flex h-[3px] w-full gap-px bg-line">
            {SEGMENTS.map((g) => {
              const n = rows.filter((r) => g.of.includes(r.status)).length;
              return n ? <motion.span key={g.label} title={`${g.label}: ${n}`} className={g.cls}
                initial={{ width: 0 }} animate={{ width: `${(n / rows.length) * 100}%` }} transition={{ duration: 1, ease: EASE }} /> : null;
            })}
          </div>
          <div className="mt-3 flex flex-wrap gap-5">
            {SEGMENTS.map((g) => <span key={g.label} className="label-tight inline-flex items-center gap-2 text-graphite"><span className={`h-1.5 w-3 ${g.cls}`} />{g.label}</span>)}
          </div>

          <div className="mt-10 flex flex-wrap items-center gap-2 border-b border-ink pb-4">
            <Chip tone="ink" on={filter === "all"} onClick={() => setFilter("all")}>All · {rows.length}</Chip>
            {due > 0 && <Chip tone="ink" on={filter === "due"} onClick={() => setFilter("due")}>Follow up · {due}</Chip>}
            {(["drafted", "sent", "replied"] as Status[]).map((s) => <Chip key={s} tone="ink" on={filter === s} onClick={() => setFilter(s)}>{STATUS_LABEL[s]}</Chip>)}
            <span className="flex-1" />
            <Button variant="quiet" onClick={download}><Download size={12} /> Export CSV</Button>
          </div>
          <ul>{shown.map((e) => <EntryRow key={e.founderId} e={e} />)}</ul>
          <p className="mt-6 max-w-2xl text-[13px] text-graphite">
            We never read your inbox. “Check reply” opens a Gmail search for messages from that founder; if they answered, set the status to Replied.
          </p>
        </>
      )}
    </div>
  );
}
