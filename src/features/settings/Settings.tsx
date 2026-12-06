import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowUpRight, Trash2 } from "lucide-react";
import { Button, ButtonLink } from "../../components/ui/Button";
import { Chip, Label, PulseDot } from "../../components/ui/bits";
import { useStore } from "../../lib/store";
import { health } from "../../lib/api";
import { TEST_MODE } from "../../lib/gmail";
import { isFounderAddress } from "../../lib/hooks";

function Row({ title, hint, children }: { title: string; hint: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-6 border-t border-line py-10 md:grid-cols-12">
      <div className="md:col-span-4">
        <h2 className="serif text-3xl">{title}</h2>
        <p className="mt-3 text-[14px] leading-relaxed text-graphite">{hint}</p>
      </div>
      <div className="md:col-span-7 md:col-start-6 md:pt-2">{children}</div>
    </section>
  );
}

export default function Settings() {
  const nav = useNavigate();
  const settings = useStore((s) => s.settings);
  const clearAll = useStore((s) => s.clearAll);
  const a = settings.gmailAccount;
  const addrIssue = !a ? "" : !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(a) ? "That doesn't look like an email address yet. Test emails won't use it until it does."
    : isFounderAddress(a) ? "That address belongs to a startup in the database. Test emails only ever go to you, so it will be ignored." : "";
  const setSettings = useStore((s) => s.setSettings);
  const [ai, setAi] = useState<{ state: "checking" | "on" | "off" | "down"; model?: string | null }>({ state: "checking" });

  useEffect(() => {
    health().then((h) => setAi({ state: h.ai ? "on" : "off", model: h.model })).catch(() => setAi({ state: "down" }));
  }, []);

  return (
    <div className="mx-auto max-w-7xl px-6 md:px-10">
      <div className="flex items-center justify-between rule-b pb-4">
        <Label className="text-ink">Settings</Label>
        <Label>Saved automatically</Label>
      </div>
      <h1 className="serif mt-10 text-6xl leading-none md:text-8xl">Settings<span className="italic text-accent">.</span></h1>

      <div className="mt-12">
        <Row title="Your Gmail" hint="Gmail opens in this account, and in test mode every email is addressed here.">
          <label className="block max-w-md">
            <span className="label text-graphite">Gmail address</span>
            <input className="field" type="email" value={settings.gmailAccount} placeholder="you@gmail.com" onChange={(e) => setSettings({ gmailAccount: e.target.value.trim() })} aria-invalid={!!addrIssue} />
          </label>
          {addrIssue && <p role="alert" className="mt-3 max-w-md text-[13px] leading-relaxed text-amber">{addrIssue}</p>}
        </Row>

        <Row title="Default tone" hint="How new drafts sound. You can change it per email too.">
          <div className="flex gap-2">
            {(["warm", "formal", "brief"] as const).map((t) => <Chip key={t} on={settings.tone === t} onClick={() => setSettings({ tone: t })}>{t[0].toUpperCase() + t.slice(1)}</Chip>)}
          </div>
        </Row>

        <Row title="Test mode" hint="Locked on for this demo, so nobody real is ever emailed.">
          <div className="flex items-start gap-4 border-l-2 border-amber pl-4">
            <span className="label text-amber">{TEST_MODE ? "On · locked" : "Off"}</span>
            <p className="text-[14px] leading-relaxed text-graphite">Every email opens in Gmail addressed to you, with the founder's name and address in the subject line. To email founders for real, the code has one switch, and you'd still press send yourself.</p>
          </div>
        </Row>

        <Row title="The AI" hint="Groq reads your CV and drafts emails. Without it, everything still works: you fill in your profile by hand, and emails come from a template built on the same facts.">
          <div className="flex items-center gap-4">
            {ai.state === "checking" ? <PulseDot color="bg-scan" /> : <span className={`h-2 w-2 rounded-full ${ai.state === "on" ? "bg-accent" : "bg-amber"}`} />}
            <span className="font-mono text-[12px]">
              {ai.state === "checking" && "Checking…"}
              {ai.state === "on" && <>Connected · {ai.model}</>}
              {ai.state === "off" && "Not configured, using the template"}
              {ai.state === "down" && "Server unreachable, using the template"}
            </span>
          </div>
        </Row>

        <Row title="Shortcuts" hint="On the Discover page.">
          <dl className="grid max-w-sm grid-cols-[80px_1fr] gap-y-2 font-mono text-[12px]">
            <dt>J / K</dt><dd className="text-graphite">next / previous founder</dd>
            <dt>Enter</dt><dd className="text-graphite">write the email</dd>
            <dt>O</dt><dd className="text-graphite">open the founder profile</dd>
          </dl>
        </Row>

        <Row title="Profile & CV" hint="Update your details, edit your answers, or upload a new resume to re-parse.">
          <div className="flex flex-wrap items-center gap-3">
            <ButtonLink to="/profile" variant="ghost">Update profile or upload new CV <ArrowUpRight size={13} /></ButtonLink>
          </div>
        </Row>

        <Row title="Your data" hint="Everything is stored only in this browser. You can wipe your profile, drafts, outreach history, and settings at any time.">
          <Button
            type="button"
            variant="quiet"
            className="!border-amber/60 !text-amber hover:!bg-amber-wash/50"
            onClick={() => {
              if (!confirm("Delete your profile, drafts, outreach history, and settings from this browser?")) return;
              clearAll();
              nav("/");
            }}
          >
            <Trash2 size={13} /> Clear all my data
          </Button>
        </Row>
      </div>
    </div>
  );
}
