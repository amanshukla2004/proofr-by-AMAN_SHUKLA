import type { ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
import { Button } from "../../components/ui/Button";
import { Chip, Label, Reveal } from "../../components/ui/bits";
import { emptyProfile, useStore } from "../../lib/store";
import { CITIES, LOOKING_FOR, ROLES, SECTORS, STAGES } from "../../../shared/sectors";
import type { Answers } from "../../../shared/types";

function Q({ n, title, hint, children }: { n: string; title: string; hint?: string; children: ReactNode }) {
  return (
    <Reveal className="grid gap-6 border-t border-line py-10 md:grid-cols-12">
      <div className="md:col-span-4">
        <span className="num text-sm text-accent">{n}</span>
        <h2 className="serif mt-3 text-3xl leading-tight">{title}</h2>
        {hint && <p className="mt-3 text-sm text-graphite">{hint}</p>}
      </div>
      <div className="md:col-span-8 md:pt-8">{children}</div>
    </Reveal>
  );
}

const toggle = (xs: string[], x: string) => (xs.includes(x) ? xs.filter((y) => y !== x) : [...xs, x]);

export function QuestionsForm() {
  const profile = useStore((s) => s.profile) ?? emptyProfile();
  const patch = useStore((s) => s.patchAnswers);
  const a = profile.answers;
  const set = (x: Partial<Answers>) => patch(x);

  const cycleSector = (id: string) => {
    if (a.sectorsYes.includes(id)) set({ sectorsYes: a.sectorsYes.filter((x) => x !== id), sectorsNo: [...a.sectorsNo, id] });
    else if (a.sectorsNo.includes(id)) set({ sectorsNo: a.sectorsNo.filter((x) => x !== id) });
    else set({ sectorsYes: [...a.sectorsYes, id] });
  };

  return (
    <div>
      <Q n="01" title="What are you looking for?">
        <div className="flex flex-wrap gap-2">
          {LOOKING_FOR.map((x) => <Chip key={x.id} on={a.lookingFor === x.id} onClick={() => set({ lookingFor: a.lookingFor === x.id ? null : x.id })}>{x.label}</Chip>)}
        </div>
      </Q>
      <Q n="02" title="Which roles?" hint="Pick up to three. We used your CV to suggest some.">
        <div className="flex flex-wrap gap-2">
          {ROLES.map((r) => (
            <Chip key={r.id} on={a.roles.includes(r.id)}
              onClick={() => { if (a.roles.includes(r.id) || a.roles.length < 3) set({ roles: toggle(a.roles, r.id) }); }}>{r.label}</Chip>
          ))}
        </div>
      </Q>
      <Q n="03" title="Which kinds of company?" hint="Click once for yes, twice to skip that sector entirely, three times to clear.">
        <div className="flex flex-wrap gap-2">
          {SECTORS.filter((s) => s.id !== "other").map((s) => (
            <Chip key={s.id} on={a.sectorsYes.includes(s.id) || a.sectorsNo.includes(s.id)} tone={a.sectorsNo.includes(s.id) ? "strike" : "accent"} onClick={() => cycleSector(s.id)}>
              {a.sectorsYes.includes(s.id) ? "+ " : a.sectorsNo.includes(s.id) ? "− " : ""}{s.label}
            </Chip>
          ))}
        </div>
        <div className="mt-4 flex gap-6 label-tight text-graphite">
          <span><span className="text-accent">+</span> want · {a.sectorsYes.length}</span>
          <span>− skip · {a.sectorsNo.length}</span>
        </div>
      </Q>
      <Q n="04" title="How big a team?">
        <div className="flex flex-wrap gap-2">
          {STAGES.map((s) => <Chip key={s.id} on={a.stage === s.id} onClick={() => set({ stage: a.stage === s.id ? null : s.id })}>{s.label}</Chip>)}
        </div>
      </Q>
      <Q n="05" title="Where?" hint="Cities you'd work in. Pick as many as you like, or Any.">
        <div className="flex flex-wrap gap-2">
          {CITIES.map((c) => (
            <Chip
              key={c}
              on={a.locations.includes(c)}
              onClick={() => {
                if (c === "Any") set({ locations: a.locations.includes("Any") ? [] : ["Any"] });
                else set({ locations: toggle(a.locations.filter((x) => x !== "Any"), c) });
              }}
            >
              {c}
            </Chip>
          ))}
        </div>
      </Q>
      <Q n="06" title="The thing you're proudest of building." hint="One line. It becomes the sentence about you in every email, so make it concrete.">
        <textarea className="field min-h-20 text-lg" value={a.proudProject} maxLength={240} placeholder="e.g. an app that reconciles UPI payments for 40 student clubs"
          onChange={(e) => set({ proudProject: e.target.value })} />
        <label className="mt-6 block">
          <span className="label text-graphite">When can you start? (optional)</span>
          <input className="field" value={a.availability} placeholder="From January 2027, 6 months" onChange={(e) => set({ availability: e.target.value })} />
        </label>
      </Q>
    </div>
  );
}

export default function Questions() {
  const nav = useNavigate();
  // no profile yet is fine: patchAnswers creates one on the first answer
  const profile = useStore((s) => s.profile);
  const a = profile?.answers;
  const answered = a ? [a.lookingFor, a.roles.length, a.sectorsYes.length + a.sectorsNo.length, a.stage, a.locations.length, a.proudProject.trim()].filter(Boolean).length : 0;

  return (
    <div className="mx-auto max-w-7xl px-6 md:px-10">
      <div className="flex items-center justify-between rule-b pb-4">
        <Label className="text-ink">Step 03 of 03 · Six questions</Label>
        <Label><span className="num">{answered}</span> / 6 answered</Label>
      </div>
      <h1 className="serif mt-12 max-w-3xl text-5xl leading-[1] md:text-6xl">What do you <span className="italic text-accent">want</span> next?</h1>
      <p className="mt-6 max-w-2xl text-lg leading-relaxed text-graphite">Your CV says where you've been. These answers say where you want to go, and they decide who comes first. All optional, all editable later.</p>
      <div className="mt-12"><QuestionsForm /></div>
      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-ink pt-6">
        <span className="label-tight text-graphite">You can change these any time from "You".</span>
        <Button onClick={() => nav("/discover")}>Show me my people <ArrowUpRight size={14} /></Button>
      </div>
    </div>
  );
}
