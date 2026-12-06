import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowUpRight, Download, Trash, Upload } from "lucide-react";
import { Button, ButtonLink } from "../../components/ui/Button";
import { Empty, Label } from "../../components/ui/bits";
import { useStore } from "../../lib/store";
import { ProfileEditor } from "./ProfileEditor";
import { QuestionsForm } from "../onboarding/Questions";
import { Paper } from "../onboarding/Review";

export default function MyProfile() {
  const nav = useNavigate();
  const profile = useStore((s) => s.profile);
  const state = useStore();
  const file = useRef<HTMLInputElement>(null);
  const [tab, setTab] = useState<"about" | "wants" | "cv">("about");
  const [msg, setMsg] = useState("");

  const exportAll = () => {
    const data = { app: "common-ground", exportedAt: new Date().toISOString(), profile: state.profile, outreach: state.outreach, skipped: state.skipped, settings: state.settings };
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
    Object.assign(document.createElement("a"), { href: url, download: "common-ground-backup.json" }).click();
    URL.revokeObjectURL(url);
  };
  const importAll = async (f?: File) => {
    if (!f) return;
    try {
      const d = JSON.parse(await f.text());
      if (d.app !== "common-ground") throw new Error();
      state.importAll(d);
      setMsg("Imported.");
    } catch { setMsg("That file isn't a Common Ground backup."); }
  };

  return (
    <div className="mx-auto max-w-7xl px-6 md:px-10">
      <div className="flex items-center justify-between rule-b pb-4">
        <Label className="text-ink">You</Label>
        <Label>Stored only in this browser</Label>
      </div>
      <h1 className="serif mt-10 text-6xl leading-none md:text-8xl">{profile?.name ? <>{profile.name.split(" ")[0]}<span className="italic text-accent">.</span></> : <>About <span className="italic text-accent">you.</span></>}</h1>
      {profile?.source === "sample" && (
        <p className="mt-6 border-l-2 border-amber pl-4 text-graphite">You're using the sample profile (a made-up student). <button className="text-ink underline underline-offset-4" onClick={() => nav("/start")}>Add your own CV</button> to see your real matches.</p>
      )}

      <input ref={file} type="file" accept="application/json,.json" className="hidden" onChange={(e) => { importAll(e.target.files?.[0]); e.target.value = ""; }} />
      {!profile ? (
        <div className="mt-12"><Empty title="No profile yet."><div className="mt-6 flex flex-wrap items-center gap-4"><ButtonLink to="/start">Add your background <ArrowUpRight size={13} /></ButtonLink><Button variant="quiet" onClick={() => file.current?.click()}><Upload size={12} /> Import a backup</Button>{msg && <span className="label-tight text-accent">{msg}</span>}</div></Empty></div>
      ) : (
        <div className="mt-12 grid gap-14 lg:grid-cols-12">
          <div className="lg:col-span-8">
            <div className="flex border border-line" role="tablist">
              {([["about", "Background"], ["wants", "What you want"], ["cv", "Your CV"]] as const).map(([k, l]) => (
                <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} disabled={k === "cv" && !profile.resumeText}
                  className={`label flex-1 py-3 transition-colors duration-300 disabled:text-muted ${tab === k ? "bg-ink text-paper" : "text-graphite hover:text-ink"}`}>{l}</button>
              ))}
            </div>
            <div className="mt-10">
              {tab === "about" && <ProfileEditor />}
              {tab === "wants" && <QuestionsForm />}
              {tab === "cv" && profile.resumeText && <Paper profile={profile} active={null} />}
            </div>
          </div>
          <aside className="lg:col-span-4">
            <div className="space-y-8 lg:sticky lg:top-28">
              <div className="border border-line p-6">
                <Label className="text-ink">Your data</Label>
                <p className="mt-3 text-[14px] leading-relaxed text-graphite">Your profile, drafts and outreach live in this browser's storage. Nothing is kept on a server. Back it up to move it to another browser.</p>
                <div className="mt-5 flex flex-col items-start gap-3">
                  <Button variant="quiet" onClick={exportAll}><Download size={12} /> Export everything</Button>
                  <Button variant="quiet" onClick={() => file.current?.click()}><Upload size={12} /> Import a backup</Button>
                  {msg && <span className="label-tight text-accent">{msg}</span>}
                </div>
              </div>
              <div className="border border-line p-6">
                <Label className="text-ink">Start again</Label>
                <div className="mt-4 flex flex-col items-start gap-3">
                  <Button variant="quiet" onClick={() => nav("/start")}><Upload size={12} /> Upload a new CV</Button>
                  <Button variant="quiet" className="!text-amber" onClick={() => { if (confirm("Delete your profile, drafts and outreach from this browser? This can't be undone.")) { state.clearAll(); nav("/"); } }}>
                    <Trash size={12} /> Delete all my data
                  </Button>
                </div>
              </div>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
