import { Component, useEffect, useState, type ReactNode } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import { Mail, Settings as Cog } from "lucide-react";

const LinkedInIcon = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z" />
    <rect width="4" height="12" x="2" y="9" />
    <circle cx="4" cy="4" r="2" />
  </svg>
);

const GitHubIcon = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.403 5.403 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4" />
    <path d="M9 18c-4.51 2-5-2-7-2" />
  </svg>
);
import { Brand, EASE } from "../components/ui/bits";
import { Button } from "../components/ui/Button";
import { isFollowUpDue, useStore } from "../lib/store";
import { TEST_MODE } from "../lib/gmail";

function useScrolled(px = 24) {
  const [s, set] = useState(false);
  useEffect(() => {
    const on = () => set(window.scrollY > px);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, [px]);
  return s;
}

function Nav() {
  const scrolled = useScrolled();
  const outreach = useStore((s) => s.outreach);
  const due = Object.values(outreach).filter((e) => isFollowUpDue(e)).length;
  const active = Object.keys(outreach).length;
  const link = ({ isActive }: { isActive: boolean }) =>
    `label-tight relative py-1 transition-colors duration-300 ${isActive ? "text-ink after:absolute after:-bottom-1 after:left-0 after:h-px after:w-full after:bg-ink" : "text-graphite hover:text-ink"}`;

  return (
    <header className="fixed inset-x-0 top-0 z-40">
      <div
        className={`mx-auto flex items-center justify-between transition-all duration-700 ease-[var(--ease-editorial)] ${
          scrolled
            ? "max-w-none border-b border-line bg-paper/80 px-6 py-3 backdrop-blur-md md:px-10"
            : "mt-5 max-w-7xl border border-transparent px-6 py-4 md:px-10"
        }`}
      >
        <Link to="/" aria-label="Common Ground, home"><Brand small={scrolled} /></Link>
        <nav className="hidden items-center gap-8 md:flex">
          <NavLink to="/discover" className={link}>Discover</NavLink>
          <NavLink to="/outreach" className={link}>
            Outreach
            {active > 0 && <span className="ml-2 num text-[10px] text-graphite">{active}</span>}
            {due > 0 && <span className="ml-1.5 rounded-[2px] bg-amber px-1 py-px num text-[9px] text-white" title="Follow-ups due">{due}</span>}
          </NavLink>
          <NavLink to="/startups" className={link}>Startups</NavLink>
          <NavLink to="/profile" className={link}>You</NavLink>
        </nav>
        <div className="flex items-center gap-4">
          {TEST_MODE && (
            <span className="inline-flex items-center gap-2 border border-amber/50 px-2 py-1 font-mono text-[9px] uppercase tracking-[0.25em] text-amber" title="Every email goes to your own inbox, never to a founder.">
              <span className="h-1.5 w-1.5 rounded-full bg-amber" /> Test mode
            </span>
          )}
          <NavLink to="/settings" aria-label="Settings" className="text-graphite hover:text-ink"><Cog size={15} strokeWidth={1.5} /></NavLink>
        </div>
      </div>
      {/* small screens: a second row of links */}
      <nav className={`flex justify-around border-b border-line bg-paper/90 py-2 backdrop-blur md:hidden ${scrolled ? "" : "mt-1"}`}>
        <NavLink to="/discover" className={link}>Discover</NavLink>
        <NavLink to="/outreach" className={link}>Outreach</NavLink>
        <NavLink to="/startups" className={link}>Startups</NavLink>
        <NavLink to="/profile" className={link}>You</NavLink>
      </nav>
    </header>
  );
}

/** When the user returns from Gmail, ask whether they actually pressed send. */
function DidYouSend() {
  const pending = useStore((s) => s.pendingSend);
  const outreach = useStore((s) => s.outreach);
  const markSent = useStore((s) => s.markSent);
  const setPending = useStore((s) => s.setPendingSend);
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (!pending) { setShow(false); return; }
    const onFocus = () => { if (Date.now() - new Date(pending.at).getTime() > 1500) setShow(true); };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    return () => { window.removeEventListener("focus", onFocus); document.removeEventListener("visibilitychange", onFocus); };
  }, [pending]);

  const e = pending ? outreach[pending.founderId] : null;
  const close = () => { setShow(false); setPending(null); };

  return (
    <AnimatePresence>
      {show && e && (
        <motion.div className="fixed inset-x-0 bottom-0 z-50 flex justify-center p-4 md:p-8"
          initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }} transition={{ duration: 0.6, ease: EASE }}>
          <div className="w-full max-w-xl border border-ink bg-sheet p-6">
            <p className="label text-graphite">Welcome back</p>
            <p className="serif mt-2 text-2xl">Did you send the {pending?.kind === "follow_up" ? "follow-up" : "email"} to {e.founderName.split(" ")[0]}?</p>
            <p className="mt-2 text-sm text-graphite">We can't see your Gmail, so tell us and we'll track it and remind you to follow up in five days.</p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Button onClick={() => { markSent(e.founderId, pending?.kind ?? "first"); close(); }}>Yes, I sent it</Button>
              <Button variant="ghost" onClick={close}>Not yet</Button>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** If any screen crashes, show a way out instead of a blank page. */
class Boundary extends Component<{ children: ReactNode; resetKey: string }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidUpdate(prev: { resetKey: string }) { if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null }); }
  render() {
    if (!this.state.error) return this.props.children;
    const backup = () => {
      const raw = localStorage.getItem("common-ground.v1") ?? "{}";
      const url = URL.createObjectURL(new Blob([raw], { type: "application/json" }));
      Object.assign(document.createElement("a"), { href: url, download: "common-ground-raw-backup.json" }).click();
    };
    return (
      <div className="mx-auto max-w-2xl px-6 py-24">
        <p className="label text-amber">Something broke on this page</p>
        <h1 className="serif mt-4 text-5xl">Sorry, that shouldn't happen.</h1>
        <p className="mt-6 text-graphite">Your saved data may be in a shape this version can't read. You can download it first, then reset and start again.</p>
        <p className="mt-3 font-mono text-[11px] text-graphite">{this.state.error.message}</p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Button onClick={() => { window.location.href = "/"; }}>Go to the start</Button>
          <Button variant="ghost" onClick={backup}>Download my data</Button>
          <Button variant="ghost" onClick={() => { if (confirm("Delete everything saved in this browser and start again?")) { localStorage.removeItem("common-ground.v1"); window.location.href = "/"; } }}>Reset and start again</Button>
        </div>
      </div>
    );
  }
}

export function Layout() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo({ top: 0 }); }, [pathname]);

  return (
    <div className="relative min-h-screen">
      <div className="bg-grid" aria-hidden>
        <div className="guides"><i style={{ left: "25%" }} /><i style={{ left: "50%" }} /><i style={{ left: "75%" }} /></div>
      </div>
      <Nav />
      <main className="relative z-10 pt-40 md:pt-32">
        <Boundary resetKey={pathname}><Outlet /></Boundary>
      </main>
      <footer className="relative z-10 mt-32 border-t border-line">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-6 py-8 md:flex-row md:items-center md:justify-between md:px-10">
          <Brand small />
          <p className="label-tight text-graphite">Built by Aman Shukla for Proofr · Your data stays in this browser</p>
          <div className="flex flex-wrap items-center gap-4">
            <a href="https://www.linkedin.com/in/amanshukla-dev/" target="_blank" rel="noreferrer" aria-label="Aman Shukla on LinkedIn"
              className="label-tight inline-flex items-center gap-1.5 text-graphite transition-colors hover:text-ink">
              <LinkedInIcon /> LinkedIn
            </a>
            <a href="https://github.com/amanshukla2004" target="_blank" rel="noreferrer" aria-label="Aman Shukla on GitHub"
              className="label-tight inline-flex items-center gap-1.5 text-graphite transition-colors hover:text-ink">
              <GitHubIcon /> GitHub
            </a>
            <a href="mailto:work.amanshukla2004@gmail.com" aria-label="Email Aman Shukla"
              className="label-tight inline-flex items-center gap-1.5 text-graphite transition-colors hover:text-ink">
              <Mail size={13} strokeWidth={1.6} /> work.amanshukla2004@gmail.com
            </a>
            <Link to="/startups#about" className="label-tight text-graphite hover:text-ink">How the data was made →</Link>
          </div>
        </div>
      </footer>
      <DidYouSend />
    </div>
  );
}
