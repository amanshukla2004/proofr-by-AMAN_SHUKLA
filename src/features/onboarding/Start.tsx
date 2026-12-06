import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import { ArrowUpRight, FileText, Upload } from "lucide-react";
import { Button } from "../../components/ui/Button";
import { EASE, Label, ScanLine } from "../../components/ui/bits";
import { emptyProfile, useStore } from "../../lib/store";
import { ApiError, extract } from "../../lib/api";
import type { Profile } from "../../../shared/types";

type Tab = "upload" | "paste";
type Phase = { kind: "idle" } | { kind: "reading"; text: string; name: string } | { kind: "error"; message: string; text?: string };

export default function Start() {
  const nav = useNavigate();
  const existing = useStore((s) => s.profile);
  const setProfile = useStore((s) => s.setProfile);
  const [tab, setTab] = useState<Tab>("upload");
  const [paste, setPaste] = useState("");
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const [drag, setDrag] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const keepAnswers = (p: Profile): Profile =>
    existing && existing.source !== "sample" ? { ...p, answers: { ...existing.answers, ...pickAnswers(p, existing) } } : p;

  async function run(text: string, name: string) {
    text = text.trim();
    if (text.length < 200) {
      setPhase({ kind: "error", message: "There's too little text to read. If your CV is a scanned image, paste the text instead." });
      return;
    }
    setPhase({ kind: "reading", text, name });
    try {
      const r = await extract(text);
      const base = emptyProfile("resume");
      const p: Profile = {
        ...base, ...r.profile, links: { ...r.profile.links }, resumeText: text,
        answers: { ...base.answers, roles: r.suggestions.roles ?? [], proudProject: r.suggestions.proudProject ?? "" },
      };
      setProfile(keepAnswers(p));
      nav("/start/review");
    } catch (e) {
      const err = e as ApiError;
      if (err.fallback === "form") {
        // AI off or failed: keep the CV text so the review page can show it, and let the user fill the form by hand
        // a real profile already exists: keep everything and only attach the new CV text, never wipe it
        setProfile(existing && existing.source !== "sample" ? { ...existing, resumeText: text } : keepAnswers({ ...emptyProfile("resume"), resumeText: text }));
        nav("/start/review?manual=1");
        return;
      }
      setPhase({ kind: "error", message: err.message || "Something went wrong reading your CV.", text });
    }
  }

  async function onFile(f: File | undefined) {
    if (!f) return;
    try {
      let text = "";
      if (f.type === "application/pdf" || f.name.toLowerCase().endsWith(".pdf")) {
        setPhase({ kind: "reading", text: "", name: f.name });
        const { pdfToText } = await import("../../lib/pdf");
        text = await pdfToText(f);
      } else if (f.type.startsWith("text/") || /\.(txt|md)$/i.test(f.name)) {
        text = await f.text();
      } else {
        setPhase({ kind: "error", message: "Please upload a PDF or a .txt file, or paste the text." });
        return;
      }
      await run(text, f.name);
    } catch (err) {
      console.error("[pdf] failed to open PDF:", err);
      setPhase({ kind: "error", message: "We couldn't open that PDF. Try pasting the text instead." });
    }
  }

  const reading = phase.kind === "reading";

  return (
    <div className="mx-auto max-w-7xl px-6 md:px-10">
      <div className="flex items-center justify-between rule-b pb-4">
        <Label className="text-ink">Step 01 of 03 · Your background</Label>
        <Label>Then: check it · six questions</Label>
      </div>

      <div className="mt-12 grid gap-16 md:grid-cols-12">
        <div className="md:col-span-5">
          <h1 className="serif text-6xl leading-[0.95] md:text-7xl">What have you <span className="italic text-accent">done</span> so far?</h1>
          <p className="mt-8 max-w-md text-lg leading-relaxed text-graphite">
            Give us your CV. An AI pulls out your education, work, projects and skills, and it has to quote the exact line it found each one on.
            You'll check everything on the next screen.
          </p>
          <div className="mt-10 space-y-4 border-l border-line pl-5 text-sm text-graphite">
            <p><span className="label-tight text-ink">Private.</span> Your CV is read in your browser. Only its text is sent to the AI, once, and nothing is stored on a server.</p>
            <p><span className="label-tight text-ink">No CV?</span>{" "}
              <button type="button" className="rounded-[2px] border border-line-strong bg-sheet px-2.5 py-1 text-ink transition-colors hover:border-ink" onClick={() => { setProfile(keepAnswers(emptyProfile("manual"))); nav("/start/review?manual=1"); }}>Fill it in by hand</button>
            </p>
          </div>
        </div>

        <div className="md:col-span-6 md:col-start-7">
          <div className="flex border border-line" role="tablist">
            {(["upload", "paste"] as Tab[]).map((t) => (
              <button key={t} role="tab" aria-selected={tab === t} disabled={reading} onClick={() => setTab(t)}
                className={`label flex-1 py-3 transition-colors duration-300 ${tab === t ? "bg-ink text-paper" : "text-graphite hover:text-ink"}`}>
                {t === "upload" ? "Upload a PDF" : "Paste the text"}
              </button>
            ))}
          </div>

          <AnimatePresence mode="wait">
            {reading ? (
              <motion.div key="reading" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="mt-6 border border-line bg-sheet">
                <div className="flex items-center justify-between border-b border-line px-5 py-3">
                  <Label className="text-ink">{phase.text ? "Reading your CV" : "Opening the PDF"}</Label>
                  <span className="truncate font-mono text-[10px] text-graphite">{phase.name}</span>
                </div>
                <ScanLine />
                <div className="relative h-80 overflow-hidden px-6 py-5">
                  <pre className="whitespace-pre-wrap font-mono text-[11px] leading-relaxed text-graphite">{phase.text.slice(0, 1800)}</pre>
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-linear-to-t from-sheet to-transparent" />
                </div>
                <p className="border-t border-line px-5 py-3 label-tight text-graphite">Finding your education, work, projects and skills, and checking each against the text…</p>
              </motion.div>
            ) : tab === "upload" ? (
              <motion.div key="upload" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.35, ease: EASE }}>
                <button type="button" onClick={() => input.current?.click()}
                  onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
                  onDrop={(e) => { e.preventDefault(); setDrag(false); onFile(e.dataTransfer.files[0]); }}
                  className={`group relative mt-6 flex h-80 w-full flex-col items-center justify-center border transition-colors duration-500 ${drag ? "border-accent bg-accent-wash" : "border-line bg-sheet/60 hover:border-ink"}`}>
                  {/* corner registration marks */}
                  {["left-3 top-3 border-l border-t", "right-3 top-3 border-r border-t", "left-3 bottom-3 border-l border-b", "right-3 bottom-3 border-r border-b"].map((c) => (
                    <span key={c} className={`absolute h-4 w-4 border-ink ${c}`} />
                  ))}
                  <Upload size={22} strokeWidth={1.25} className="text-graphite transition-transform duration-700 ease-[var(--ease-editorial)] group-hover:-translate-y-1" />
                  <span className="serif mt-5 text-3xl">Drop your CV here</span>
                  <span className="label mt-3 text-graphite">or click to choose · PDF or TXT</span>
                </button>
                <input ref={input} type="file" accept=".pdf,.txt,.md,application/pdf,text/plain" className="hidden" onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ""; }} />
              </motion.div>
            ) : (
              <motion.div key="paste" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.35, ease: EASE }} className="mt-6">
                <textarea value={paste} onChange={(e) => setPaste(e.target.value)} rows={13}
                  placeholder="Paste the full text of your CV or LinkedIn 'About' and experience here…"
                  className="w-full border border-line bg-sheet/60 p-5 font-mono text-[12px] leading-relaxed outline-none transition-colors focus:border-ink" />
                <div className="mt-4 flex items-center justify-between">
                  <span className="num text-[11px] text-graphite">{paste.trim().length} chars {paste.trim().length < 200 && <span className="text-muted">· 200 minimum</span>}</span>
                  <Button onClick={() => run(paste, "Pasted text")} disabled={paste.trim().length < 200}><FileText size={13} /> Read it</Button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {phase.kind === "error" && (
            <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="mt-6 border-l-2 border-amber bg-amber-wash/60 px-5 py-4">
              <p className="label text-amber">Couldn't read that</p>
              <p className="mt-2 text-sm">{phase.message}</p>
              <div className="mt-3 flex gap-5">
                {phase.text && <button className="label-tight text-ink underline underline-offset-4" onClick={() => run(phase.text!, "Retry")}>Try again</button>}
                <button className="label-tight text-ink underline underline-offset-4" onClick={() => { setProfile(keepAnswers({ ...emptyProfile("manual"), resumeText: phase.text })); nav("/start/review?manual=1"); }}>
                  Fill it in by hand <ArrowUpRight size={10} className="inline" />
                </button>
              </div>
            </motion.div>
          )}
        </div>
      </div>
    </div>
  );
}

// when re-uploading, keep the user's answers but take the AI's suggested roles if they hadn't chosen any
function pickAnswers(p: Profile, old: Profile) {
  return {
    roles: old.answers.roles.length ? old.answers.roles : p.answers.roles,
    proudProject: old.answers.proudProject || p.answers.proudProject,
  };
}
