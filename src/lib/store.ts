// Everything the user owns lives in this browser (localStorage), never on our server.
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { Answers, Draft, Profile } from "../../shared/types";

export type Status = "saved" | "drafted" | "opened" | "sent" | "replied" | "meeting" | "not_interested" | "bounced";

export const STATUS_LABEL: Record<Status, string> = {
  saved: "Saved", drafted: "Drafted", opened: "Opened in Gmail", sent: "Sent", replied: "Replied",
  meeting: "Meeting", not_interested: "Not interested", bounced: "Bounced",
};

export interface OutreachEntry {
  founderId: string;
  companyId: string;
  founderName: string;
  companyName: string;
  email: string | null;
  status: Status;
  history: { status: Status; at: string; note?: string }[];
  notes: string;
  draft?: Draft & { editedAt?: string };
  followUpDraft?: Draft & { editedAt?: string };
  sentAt?: string;
  followUps: number;
}

export const FOLLOW_UP_DAYS = 5;

export function isFollowUpDue(e: OutreachEntry, now = Date.now()) {
  return e.status === "sent" && !!e.sentAt && now - new Date(e.sentAt).getTime() > FOLLOW_UP_DAYS * 86_400_000;
}

export const emptyAnswers = (): Answers => ({
  lookingFor: null, roles: [], sectorsYes: [], sectorsNo: [], stage: null, locations: [], proudProject: "", availability: "",
});

export const emptyProfile = (source: Profile["source"] = "manual"): Profile => ({
  version: 1, source, name: "", email: "", location: "", headline: "", links: {},
  education: [], experience: [], projects: [], achievements: [], skills: [], interests: [], answers: emptyAnswers(), updatedAt: new Date().toISOString(),
});

// ---------------------------------------------------------------- repairing stored data
// Saved data can be old, hand-edited, half-written or a bad backup file. Everything read from storage or
// imported goes through these, so a broken value becomes an empty one instead of crashing the app.
const str = (v: unknown, n = 2000) => (typeof v === "string" ? v.slice(0, n) : "");
const strs = (v: unknown, n = 50) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, n) : []);
const objs = (v: unknown, n = 30) => (Array.isArray(v) ? v.filter((x): x is Record<string, unknown> => !!x && typeof x === "object").slice(0, n) : []);
const STATUSES: Status[] = ["saved", "drafted", "opened", "sent", "replied", "meeting", "not_interested", "bounced"];
const iso = (v: unknown) => (typeof v === "string" && !Number.isNaN(Date.parse(v)) ? v : undefined);

export function repairProfile(v: unknown): Profile | null {
  if (!v || typeof v !== "object") return null;
  const p = v as Record<string, unknown>;
  const a = (p.answers && typeof p.answers === "object" ? p.answers : {}) as Record<string, unknown>;
  const links = (p.links && typeof p.links === "object" ? p.links : {}) as Record<string, unknown>;
  const id = (x: Record<string, unknown>) => str(x.id, 40) || Math.random().toString(36).slice(2, 9);
  const base = emptyProfile();
  return {
    ...base,
    source: p.source === "sample" || p.source === "resume" ? p.source : "manual",
    name: str(p.name, 120), email: str(p.email, 200), location: str(p.location, 120), headline: str(p.headline, 300),
    links: { github: str(links.github, 300) || undefined, linkedin: str(links.linkedin, 300) || undefined, portfolio: str(links.portfolio, 300) || undefined },
    education: objs(p.education).map((x) => ({ id: id(x), institution: str(x.institution, 200), degree: str(x.degree, 100) || undefined, field: str(x.field, 100) || undefined, end_year: Number(x.end_year) || null, evidence: str(x.evidence, 500) || undefined })),
    experience: objs(p.experience).map((x) => ({ id: id(x), company: str(x.company, 200), title: str(x.title, 120) || undefined, start: str(x.start, 20) || undefined, end: str(x.end, 20) || undefined, summary: str(x.summary, 400) || undefined, evidence: str(x.evidence, 500) || undefined })),
    projects: objs(p.projects).map((x) => ({ id: id(x), name: str(x.name, 120), description: str(x.description, 400) || undefined, tech: strs(x.tech, 12), link: str(x.link, 300) || undefined, evidence: str(x.evidence, 500) || undefined })),
    achievements: objs(p.achievements).map((x) => ({ id: id(x), title: str(x.title, 160), detail: str(x.detail, 300) || undefined, evidence: str(x.evidence, 500) || undefined })),
    skills: strs(p.skills, 40), interests: strs(p.interests, 16),
    answers: {
      lookingFor: (["internship", "full-time", "founding", "advice"] as const).find((x) => x === a.lookingFor) ?? null,
      roles: strs(a.roles, 3), sectorsYes: strs(a.sectorsYes, 16), sectorsNo: strs(a.sectorsNo, 16),
      stage: (["tiny", "early", "growth", "any"] as const).find((x) => x === a.stage) ?? null,
      locations: strs(a.locations, 10), proudProject: str(a.proudProject, 240), availability: str(a.availability, 80),
    },
    resumeText: str(p.resumeText, 60_000) || undefined,
    updatedAt: iso(p.updatedAt) ?? new Date().toISOString(),
  };
}

function repairDraft(v: unknown): OutreachEntry["draft"] {
  if (!v || typeof v !== "object") return undefined;
  const d = v as Record<string, unknown>;
  if (!str(d.body)) return undefined;
  return { subject: str(d.subject, 300), body: str(d.body, 8000), used_fact_ids: strs(d.used_fact_ids), generated_by: d.generated_by === "llm" ? "llm" : "template", editedAt: iso(d.editedAt) };
}

export function repairOutreach(v: unknown): Record<string, OutreachEntry> {
  const out: Record<string, OutreachEntry> = {};
  if (!v || typeof v !== "object") return out;
  for (const [k, raw] of Object.entries(v as Record<string, unknown>)) {
    if (!raw || typeof raw !== "object") continue;
    const e = raw as Record<string, unknown>;
    const founderId = str(e.founderId, 40) || k;
    if (!founderId) continue;
    const status = STATUSES.find((x) => x === e.status) ?? "saved";
    out[founderId] = {
      founderId, companyId: str(e.companyId, 40), founderName: str(e.founderName, 120) || "Unknown founder",
      companyName: str(e.companyName, 120), email: str(e.email, 200) || null, status,
      history: objs(e.history, 100).map((h) => ({ status: STATUSES.find((x) => x === h.status) ?? status, at: iso(h.at) ?? new Date().toISOString(), note: str(h.note, 200) || undefined })),
      notes: str(e.notes, 5000), draft: repairDraft(e.draft), followUpDraft: repairDraft(e.followUpDraft),
      sentAt: iso(e.sentAt), followUps: Math.max(0, Math.min(10, Number(e.followUps) || 0)),
    };
  }
  return out;
}

function repairSettings(v: unknown): State["settings"] {
  const s = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const acct = str(s.gmailAccount, 200).trim();
  return { gmailAccount: /^\S+@\S+\.\S+$/.test(acct) ? acct : "", tone: s.tone === "formal" || s.tone === "brief" ? s.tone : "warm" };
}

export function repairState(v: unknown): Pick<State, "profile" | "outreach" | "skipped" | "settings"> {
  const s = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  return { profile: repairProfile(s.profile), outreach: repairOutreach(s.outreach), skipped: strs(s.skipped, 500), settings: repairSettings(s.settings) };
}

interface State {
  profile: Profile | null;
  outreach: Record<string, OutreachEntry>;
  skipped: string[];
  settings: { gmailAccount: string; tone: "warm" | "formal" | "brief" };
  pendingSend: { founderId: string; at: string; kind?: "first" | "follow_up" } | null;

  setProfile: (p: Profile | null) => void;
  patchProfile: (p: Partial<Profile>) => void;
  patchAnswers: (a: Partial<Answers>) => void;
  track: (e: Omit<OutreachEntry, "status" | "history" | "notes" | "followUps">, status: Status, extra?: Partial<OutreachEntry>) => void;
  setStatus: (founderId: string, status: Status, note?: string) => void;
  setNotes: (founderId: string, notes: string) => void;
  remove: (founderId: string) => void;
  toggleSkip: (companyId: string) => void;
  setSettings: (s: Partial<State["settings"]>) => void;
  setPendingSend: (p: State["pendingSend"]) => void;
  markSent: (founderId: string, kind: "first" | "follow_up") => void;
  importAll: (data: unknown) => void;
  clearAll: () => void;
}

const now = () => new Date().toISOString();

export const useStore = create<State>()(
  persist(
    (set) => ({
      profile: null,
      outreach: {},
      skipped: [],
      settings: { gmailAccount: "", tone: "warm" },
      pendingSend: null,

      setProfile: (profile) => set({ profile: profile ? { ...profile, updatedAt: now() } : null }),
      patchProfile: (p) => set((s) => ({ profile: { ...(s.profile ?? emptyProfile()), ...p, updatedAt: now() } })),
      patchAnswers: (a) => set((s) => {
        const base = s.profile ?? emptyProfile();
        return { profile: { ...base, answers: { ...base.answers, ...a }, updatedAt: now() } };
      }),
      track: (e, status, extra = {}) => set((s) => {
        const prev = s.outreach[e.founderId];
        const entry: OutreachEntry = {
          ...prev, ...e, ...extra, notes: extra.notes ?? prev?.notes ?? "", followUps: extra.followUps ?? prev?.followUps ?? 0,
          email: e.email, status,
          history: [...(prev?.history ?? []), ...(prev?.status === status ? [] : [{ status, at: now() }])],
        };
        if (status === "sent" && !entry.sentAt) entry.sentAt = now();
        return { outreach: { ...s.outreach, [e.founderId]: entry } };
      }),
      setStatus: (id, status, note) => set((s) => {
        const prev = s.outreach[id];
        if (!prev) return s;
        return { outreach: { ...s.outreach, [id]: {
          ...prev, status, sentAt: status === "sent" ? (prev.sentAt ?? now()) : prev.sentAt,
          history: [...prev.history, { status, at: now(), note }],
        } } };
      }),
      setNotes: (id, notes) => set((s) => (s.outreach[id] ? { outreach: { ...s.outreach, [id]: { ...s.outreach[id], notes } } } : s)),
      remove: (id) => set((s) => { const o = { ...s.outreach }; delete o[id]; return { outreach: o }; }),
      toggleSkip: (cid) => set((s) => ({ skipped: s.skipped.includes(cid) ? s.skipped.filter((x) => x !== cid) : [...s.skipped, cid] })),
      setSettings: (x) => set((s) => ({ settings: { ...s.settings, ...x } })),
      setPendingSend: (pendingSend) => set({ pendingSend }),
      // a first email keeps its first send date; a follow-up restarts the follow-up clock and counts itself
      markSent: (id, kind) => set((s) => {
        const prev = s.outreach[id];
        if (!prev) return s;
        const followUp = kind === "follow_up";
        return { outreach: { ...s.outreach, [id]: {
          ...prev, status: "sent", sentAt: followUp ? now() : (prev.sentAt ?? now()),
          followUps: followUp ? prev.followUps + 1 : prev.followUps,
          history: [...prev.history, { status: "sent", at: now(), note: followUp ? `follow-up ${prev.followUps + 1}` : undefined }],
        } } };
      }),
      importAll: (d) => set(() => ({ ...repairState(d), pendingSend: null })),
      clearAll: () => set({ profile: null, outreach: {}, skipped: [], pendingSend: null, settings: { gmailAccount: "", tone: "warm" } }),
    }),
    {
      name: "common-ground.v1", version: 1,
      partialize: (s) => ({ profile: s.profile, outreach: s.outreach, skipped: s.skipped, settings: s.settings, pendingSend: s.pendingSend }),
      // whatever is in storage (old, hand-edited, corrupted) is repaired before the app sees it
      migrate: (persisted) => persisted as State,
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Record<string, unknown>;
        const pending = p.pendingSend as State["pendingSend"];
        return { ...current, ...repairState(p), pendingSend: pending && typeof pending.founderId === "string" && iso(pending.at) ? pending : null };
      },
      // unreadable JSON in storage: start clean instead of a blank page
      storage: createJSONStorage(() => ({
        getItem: (k) => { const v = localStorage.getItem(k); try { if (v) JSON.parse(v); return v; } catch { return null; } },
        setItem: (k, v) => { try { localStorage.setItem(k, v); } catch { /* storage full or blocked: keep working in memory */ } },
        removeItem: (k) => localStorage.removeItem(k),
      })),
    },
  ),
);

// Two tabs open: when another tab saves, reload our copy so this tab's next save doesn't overwrite it.
if (typeof window !== "undefined") {
  window.addEventListener("storage", (e) => { if (e.key === "common-ground.v1") useStore.persist.rehydrate(); });
}
