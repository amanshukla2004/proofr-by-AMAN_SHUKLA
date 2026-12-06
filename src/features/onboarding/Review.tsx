import { useEffect, useMemo, useRef, useState } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowUpRight, RefreshCw } from "lucide-react";
import { Button } from "../../components/ui/Button";
import { Label } from "../../components/ui/bits";
import { emptyProfile, useStore } from "../../lib/store";
import { ApiError, extract } from "../../lib/api";
import { ProfileEditor } from "../profile/ProfileEditor";
import type { Profile } from "../../../shared/types";

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function ranges(text: string, quotes: string[]) {
  const out: { start: number; end: number; quote: string }[] = [];
  for (const q of quotes) {
    const words = q.trim().split(/\s+/).filter(Boolean);
    if (!words.length) continue;
    const m = new RegExp(words.map(esc).join("\\s+"), "i").exec(text);
    if (m) out.push({ start: m.index, end: m.index + m[0].length, quote: q });
  }
  out.sort((a, b) => a.start - b.start);
  return out.filter((r, i) => i === 0 || r.start >= out[i - 1].end);
}

/** The CV as a sheet of paper, with every extracted item's source line marked. */
export function Paper({ profile, active }: { profile: Profile; active: string | null }) {
  const text = profile.resumeText ?? "";
  const quotes = [...profile.education, ...profile.experience, ...profile.projects, ...(profile.achievements ?? [])].map((x) => x.evidence).filter((x): x is string => !!x);
  const rs = useMemo(() => ranges(text, quotes), [text, quotes.join("|")]); // eslint-disable-line react-hooks/exhaustive-deps
  const activeRef = useRef<HTMLElement>(null);
  useEffect(() => { activeRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }, [active]);

  const parts: React.ReactNode[] = [];
  let at = 0;
  rs.forEach((r, i) => {
    if (r.start > at) parts.push(text.slice(at, r.start));
    const on = active === r.quote;
    parts.push(
      <mark key={i} ref={on ? activeRef : undefined} className={`evidence transition-[outline-color] duration-300 ${on ? "outline outline-1 outline-offset-2 outline-accent" : "outline-transparent"}`}
        style={{ animationDelay: `${0.4 + i * 0.18}s` }}>{text.slice(r.start, r.end)}</mark>,
    );
    at = r.end;
  });
  parts.push(text.slice(at));

  return (
    <div className="border border-line bg-white/70">
      <div className="flex items-center justify-between border-b border-line px-5 py-3">
        <Label className="text-ink">Your CV</Label>
        <span className="num text-[10px] text-accent">{rs.length} lines quoted</span>
      </div>
      <pre className="max-h-[70vh] overflow-y-auto overflow-x-hidden whitespace-pre-wrap break-words px-6 py-6 font-mono text-[11.5px] leading-[1.8] text-graphite">{parts}</pre>
    </div>
  );
}

export default function Review() {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const manual = params.get("manual") === "1";
  const profile = useStore((s) => s.profile);
  const setProfile = useStore((s) => s.setProfile);
  const [active, setActive] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const [aiMsg, setAiMsg] = useState<string | null>(null);
  if (!profile) return <Navigate to="/start" replace />;

  const found = profile.education.length + profile.experience.length + profile.projects.length + (profile.achievements ?? []).length + profile.skills.length;
  const hasText = !!profile.resumeText;

  async function rereadWithAi() {
    if (!profile?.resumeText || reading) return;
    setReading(true);
    setAiMsg(null);
    try {
      const r = await extract(profile.resumeText);
      const base = emptyProfile("resume");
      setProfile({
        ...base,
        ...r.profile,
        links: { ...profile.links, ...r.profile.links },
        resumeText: profile.resumeText,
        answers: {
          ...profile.answers,
          roles: profile.answers.roles.length ? profile.answers.roles : (r.suggestions.roles ?? []),
          proudProject: profile.answers.proudProject || (r.suggestions.proudProject ?? ""),
        },
      });
      setAiMsg("AI extracted your CV details below.");
      if (manual) nav("/start/review", { replace: true });
    } catch (e) {
      const err = e as ApiError;
      setAiMsg(err.message || "AI couldn't read this CV right now.");
    } finally {
      setReading(false);
    }
  }

  return (
    <div className="mx-auto max-w-7xl px-6 md:px-10">
      <div className="flex items-center justify-between rule-b pb-4">
        <Label className="text-ink">Step 02 of 03 · Check what we found</Label>
        <Label>Next: six questions</Label>
      </div>

      <div className="mt-12 max-w-3xl">
        <h1 className="serif text-5xl leading-[1] md:text-6xl">
          {manual ? <>Tell us about <span className="italic text-accent">you.</span></> : <>Here's what we <span className="italic text-accent">read.</span></>}
        </h1>
        <p className="mt-6 text-lg leading-relaxed text-graphite">
          {manual
            ? hasText
              ? "The AI isn't available right now, so fill this in by hand. Your CV is alongside to copy from."
              : "Fill in what you'd like founders to know. Your college and past companies matter most: they're how we find people you share something with."
            : `We found ${found} things, and every one is marked on your CV. Fix anything that's wrong; hover an item to see where it came from.`}
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border border-line-strong bg-sheet px-5 py-4">
          <p className="text-sm text-ink">
            <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-accent">How to use this page:</span>{" "}
            Type or edit inside any bordered box below, use <strong>+ Add</strong> to add entries, then click <strong>Looks right, continue</strong> at the bottom.
          </p>
          {hasText && (
            <Button variant="ghost" onClick={rereadWithAi} disabled={reading} className="shrink-0 !px-4 !py-2.5">
              <RefreshCw size={12} className={reading ? "animate-spin" : ""} /> {reading ? "Reading CV…" : "Re-read CV with AI"}
            </Button>
          )}
        </div>
        {aiMsg && <p className="mt-3 border-l-2 border-accent pl-3 text-sm text-ink">{aiMsg}</p>}
      </div>

      <div className={`mt-12 grid gap-12 ${hasText ? "lg:grid-cols-12" : ""}`}>
        {hasText && (
          <div className="lg:col-span-5">
            <div className="lg:sticky lg:top-28"><Paper profile={profile} active={active} /></div>
          </div>
        )}
        <div className={hasText ? "lg:col-span-7" : "max-w-3xl"}>
          <ProfileEditor onEvidence={setActive} />
          <div className="mt-12 flex flex-wrap items-center justify-between gap-4 border-t border-ink pt-6">
            <span className="label-tight text-graphite">Everything here stays in this browser.</span>
            <Button onClick={() => nav("/start/questions")}>Looks right, continue <ArrowUpRight size={14} /></Button>
          </div>
        </div>
      </div>
    </div>
  );
}
