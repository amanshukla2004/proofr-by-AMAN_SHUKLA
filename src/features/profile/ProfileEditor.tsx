import { useState, type ReactNode } from "react";
import { Plus, Trash, X } from "lucide-react";
import { Chip, Label } from "../../components/ui/bits";
import { useStore } from "../../lib/store";
import { SECTORS } from "../../../shared/sectors";
import type { Achievement, Education, Experience, Profile, Project } from "../../../shared/types";

const uid = () => Math.random().toString(36).slice(2, 9);

function Field({ label, value, onChange, placeholder, className = "", type = "text", multiline = false }: {
  label: string; value: string | number | undefined | null; onChange: (v: string) => void; placeholder?: string; className?: string; type?: string; multiline?: boolean;
}) {
  return (
    <label className={`block ${className}`}>
      <span className="label text-graphite">{label}</span>
      {multiline ? (
        <textarea className="field min-h-[68px] leading-relaxed" rows={2} value={value ?? ""} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <input className="field" type={type} value={value ?? ""} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
      )}
    </label>
  );
}

function Block({ n, title, children, onAdd, addLabel }: { n: string; title: string; children: ReactNode; onAdd?: () => void; addLabel?: string }) {
  return (
    <section className="rounded-[2px] border border-line-strong bg-sheet p-6">
      <div className="mb-5 flex items-center gap-4 border-b border-line pb-3">
        <span className="label text-accent">{n}</span>
        <span className="label text-ink">{title}</span>
        <span className="flex-1" />
        {onAdd && (
          <button type="button" onClick={onAdd} className="label-tight inline-flex items-center gap-1.5 rounded-[2px] border border-line-strong bg-white px-3 py-1.5 text-ink transition-colors hover:border-accent hover:text-accent">
            <Plus size={12} /> {addLabel ?? "Add"}
          </button>
        )}
      </div>
      {children}
    </section>
  );
}

function Item({ children, evidence, onRemove, onHover }: { children: ReactNode; evidence?: string; onRemove: () => void; onHover?: (e: string | null) => void }) {
  return (
    <div className="group relative border-l-2 border-line-strong bg-paper/50 py-3 pl-4 pr-3 transition-colors duration-300 hover:border-accent"
      onMouseEnter={() => evidence && onHover?.(evidence)} onMouseLeave={() => onHover?.(null)}>
      {children}
      <div className="mt-3 flex items-center gap-4">
        {evidence ? <span className="label-tight text-accent">✓ Found on your CV</span> : <span className="label-tight text-graphite">Added by you</span>}
        <span className="flex-1" />
        <button type="button" onClick={onRemove} className="label-tight inline-flex items-center gap-1 rounded-[2px] border border-line bg-white px-2.5 py-1 text-graphite transition-colors hover:border-ink hover:text-ink">
          <Trash size={11} /> Remove
        </button>
      </div>
    </div>
  );
}

function TagInput({ values, onChange, placeholder }: { values: string[]; onChange: (v: string[]) => void; placeholder: string }) {
  const [draft, setDraft] = useState("");
  const add = () => {
    const parts = draft.split(",").map((s) => s.trim()).filter(Boolean);
    if (parts.length) onChange([...new Set([...values, ...parts])]);
    setDraft("");
  };
  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {values.map((v) => (
          <span key={v} className="inline-flex items-center gap-1.5 rounded-[2px] border border-line bg-sheet px-2.5 py-1.5 font-mono text-[11px]">
            {v}
            <button type="button" aria-label={`Remove ${v}`} onClick={() => onChange(values.filter((x) => x !== v))} className="text-muted hover:text-ink"><X size={11} /></button>
          </span>
        ))}
      </div>
      <input className="field mt-2" value={draft} placeholder={placeholder}
        onChange={(e) => setDraft(e.target.value)} onBlur={add}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); add(); } }} />
    </div>
  );
}

/** Edits the stored profile in place. Every change is saved to this browser immediately. */
export function ProfileEditor({ onEvidence }: { onEvidence?: (e: string | null) => void }) {
  const profile = useStore((s) => s.profile)!;
  const patch = useStore((s) => s.patchProfile);
  const p = profile;

  const upd = <K extends "education" | "experience" | "projects" | "achievements">(key: K, id: string, x: Partial<NonNullable<Profile[K]>[number]>) =>
    patch({ [key]: ((p[key] ?? []) as { id: string }[]).map((it) => (it.id === id ? { ...it, ...x } : it)) } as Partial<Profile>);
  const del = (key: "education" | "experience" | "projects" | "achievements", id: string) =>
    patch({ [key]: ((p[key] ?? []) as { id: string }[]).filter((it) => it.id !== id) } as Partial<Profile>);

  return (
    <div className="space-y-10">
      <Block n="A" title="Basics">
        <div className="grid gap-x-6 gap-y-5 sm:grid-cols-2">
          <Field label="Name" value={p.name} onChange={(v) => patch({ name: v })} placeholder="Your full name" />
          <Field label="Email" type="email" value={p.email} onChange={(v) => patch({ email: v })} placeholder="you@gmail.com" />
          <Field label="City" value={p.location} onChange={(v) => patch({ location: v })} placeholder="Bengaluru" />
          <Field className="sm:col-span-2" multiline label="One line about you" value={p.headline} onChange={(v) => patch({ headline: v })} placeholder="CS student who builds…" />
          <Field className="sm:col-span-2" label="GitHub" value={p.links.github} onChange={(v) => patch({ links: { ...p.links, github: v } })} placeholder="github.com/you" />
          <Field className="sm:col-span-2" label="LinkedIn" value={p.links.linkedin} onChange={(v) => patch({ links: { ...p.links, linkedin: v } })} placeholder="linkedin.com/in/you" />
          <Field className="sm:col-span-2" label="Portfolio / Website" value={p.links.portfolio} onChange={(v) => patch({ links: { ...p.links, portfolio: v } })} placeholder="your-site.com" />
        </div>
      </Block>

      <Block n="B" title="Education" onAdd={() => patch({ education: [...p.education, { id: uid(), institution: "" } as Education] })}>
        {p.education.length === 0 && <p className="text-sm text-muted">No education yet. Your college is the strongest connection we can find.</p>}
        <div className="space-y-4">
          {p.education.map((e) => (
            <Item key={e.id} evidence={e.evidence} onHover={onEvidence} onRemove={() => del("education", e.id)}>
              <div className="grid gap-x-6 gap-y-3 sm:grid-cols-[1fr_1fr_90px]">
                <Field className="sm:col-span-3" label="Institution" value={e.institution} onChange={(v) => upd("education", e.id, { institution: v })} placeholder="IIT Bombay" />
                <Field label="Degree" value={e.degree} onChange={(v) => upd("education", e.id, { degree: v })} placeholder="B.Tech" />
                <Field label="Field" value={e.field} onChange={(v) => upd("education", e.id, { field: v })} placeholder="CS" />
                <Field label="Ends" value={e.end_year} onChange={(v) => upd("education", e.id, { end_year: v ? Number(v.replace(/\D/g, "").slice(0, 4)) || null : null })} placeholder="2026" />
              </div>
            </Item>
          ))}
        </div>
      </Block>

      <Block n="C" title="Experience" onAdd={() => patch({ experience: [...p.experience, { id: uid(), company: "" } as Experience] })}>
        {p.experience.length === 0 && <p className="text-sm text-muted">Internships and jobs. A shared old employer is a strong opener.</p>}
        <div className="space-y-4">
          {p.experience.map((x) => (
            <Item key={x.id} evidence={x.evidence} onHover={onEvidence} onRemove={() => del("experience", x.id)}>
              <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
                <Field label="Company" value={x.company} onChange={(v) => upd("experience", x.id, { company: v })} placeholder="Razorpay" />
                <Field label="Title" value={x.title} onChange={(v) => upd("experience", x.id, { title: v })} placeholder="SDE Intern" />
                <Field className="sm:col-span-2" multiline label="What you did, in a line" value={x.summary} onChange={(v) => upd("experience", x.id, { summary: v })} placeholder="built the payouts dashboard" />
              </div>
            </Item>
          ))}
        </div>
      </Block>

      <Block n="D" title="Projects" onAdd={() => patch({ projects: [...p.projects, { id: uid(), name: "" } as Project] })}>
        {p.projects.length === 0 && <p className="text-sm text-muted">One good project gives the email something concrete to say about you.</p>}
        <div className="space-y-4">
          {p.projects.map((x) => (
            <Item key={x.id} evidence={x.evidence} onHover={onEvidence} onRemove={() => del("projects", x.id)}>
              <div className="grid gap-x-6 gap-y-3">
                <Field label="Name" value={x.name} onChange={(v) => upd("projects", x.id, { name: v })} placeholder="Ledgerly" />
                <Field multiline label="What it does" value={x.description} onChange={(v) => upd("projects", x.id, { description: v })} placeholder="reconciles UPI payments for clubs" />
                <Field label="Project link (optional)" value={x.link} onChange={(v) => upd("projects", x.id, { link: v })} placeholder="github.com/you/project" />
              </div>
            </Item>
          ))}
        </div>
      </Block>

      <Block n="E" title="Achievements" onAdd={() => patch({ achievements: [...(p.achievements ?? []), { id: uid(), title: "" } as Achievement] })}>
        {(p.achievements ?? []).length === 0 && <p className="text-sm text-muted">Hackathon wins, medals, contest ranks, or awards.</p>}
        <div className="space-y-4">
          {(p.achievements ?? []).map((a) => (
            <Item key={a.id} evidence={a.evidence} onHover={onEvidence} onRemove={() => del("achievements", a.id)}>
              <div className="grid gap-x-6 gap-y-3">
                <Field label="Title" value={a.title} onChange={(v) => upd("achievements", a.id, { title: v })} placeholder="Smart India Hackathon Winner" />
                <Field multiline label="Details (optional)" value={a.detail} onChange={(v) => upd("achievements", a.id, { detail: v })} placeholder="1st out of 500 teams for building…" />
              </div>
            </Item>
          ))}
        </div>
      </Block>

      <Block n="F" title="Skills">
        <TagInput values={p.skills} onChange={(v) => patch({ skills: v })} placeholder="Type a skill, press Enter" />
      </Block>

      <Block n="G" title="Interests">
        <div className="flex flex-wrap gap-2">
          {SECTORS.filter((s) => s.id !== "other").map((s) => (
            <Chip key={s.id} on={p.interests.includes(s.id)}
              onClick={() => patch({ interests: p.interests.includes(s.id) ? p.interests.filter((x) => x !== s.id) : [...p.interests, s.id] })}>
              {s.label}
            </Chip>
          ))}
        </div>
      </Block>
      <Label className="block text-muted">Saved automatically, in this browser only.</Label>
    </div>
  );
}
