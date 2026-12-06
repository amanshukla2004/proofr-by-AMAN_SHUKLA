import { useMemo } from "react";
import { rank } from "../../shared/rank";
import type { Company, Founder, Match } from "../../shared/types";
import { COMPANIES } from "./data";
import { useStore } from "./store";

/** The ranked list for the current profile. Pure and fast (~15ms for the whole database). */
export function useMatches(): Match[] {
  const profile = useStore((s) => s.profile);
  return useMemo(() => rank(profile, COMPANIES), [profile]);
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** Where test emails go: the Gmail address in settings, else the profile email (never the sample's fake one). */
export function useTestAddress(): string {
  const account = useStore((s) => s.settings.gmailAccount);
  const profile = useStore((s) => s.profile);
  if (account && EMAIL.test(account) && !isFounderAddress(account)) return account;
  if (profile && profile.source !== "sample" && EMAIL.test(profile.email) && !isFounderAddress(profile.email)) return profile.email;
  return "";
}

// every startup domain and founder address in the database: none of them may ever be the "test" recipient
const FOUNDER_DOMAINS = new Set(COMPANIES.map((c) => c.domain.toLowerCase()));
const FOUNDER_EMAILS = new Set(COMPANIES.flatMap((c) => c.founders.map((f) => f.email?.address.toLowerCase())).filter(Boolean));
export function isFounderAddress(addr: string): boolean {
  const a = addr.trim().toLowerCase();
  if (!a.includes("@")) return false;
  const d = a.split("@")[1];
  return FOUNDER_EMAILS.has(a) || [...FOUNDER_DOMAINS].some((x) => d === x || d.endsWith("." + x));
}

export const linkedinFor = (x: Founder | Company) =>
  x.linkedin_url ? { href: x.linkedin_url, exact: true } : x.linkedin_search_url ? { href: x.linkedin_search_url, exact: false } : null;

export const host = (url: string | null | undefined) => {
  if (!url) return "";
  try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return url; }
};

export const pad = (n: number, w = 3) => String(n).padStart(w, "0");
