// Name normalisation shared by the app and the API.
// "IITB", "IIT-B" and "Indian Institute of Technology Bombay" all become "IIT Bombay".
import { ALIASES } from "./aliases.js";

type Kind = "institution" | "company";

const squash = (s: string) =>
  s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

const INDEX: Record<Kind, Map<string, string>> = { institution: new Map(), company: new Map() };
for (const kind of ["institution", "company"] as Kind[]) {
  for (const [canon, alts] of Object.entries(ALIASES[kind])) {
    for (const v of [canon, ...alts]) INDEX[kind].set(squash(v), canon);
  }
}

/** Canonical name if we know it, otherwise the cleaned input. */
export function canon(name: string, kind: Kind): string {
  const key = squash(name);
  if (!key) return name.trim();
  const hit = INDEX[kind].get(key);
  if (hit) return hit;
  // "B.Tech, IIT Delhi" / "Indian Institute of Technology Delhi, New Delhi": try known names inside the text
  let best: string | null = null;
  let bestLen = 0;
  for (const [variant, c] of INDEX[kind]) {
    if (variant.length > bestLen && variant.length >= 4 && (` ${key} `).includes(` ${variant} `)) {
      best = c;
      bestLen = variant.length;
    }
  }
  return best ?? name.trim();
}

export const sameName = (a: string, b: string, kind: Kind) => squash(canon(a, kind)) === squash(canon(b, kind));

/** Every known spelling, for scanning free text (used by the draft checker). */
export function allVariants(kind: Kind): { variant: string; canon: string }[] {
  const out: { variant: string; canon: string }[] = [];
  for (const [canonName, alts] of Object.entries(ALIASES[kind])) {
    for (const v of [canonName, ...alts]) out.push({ variant: v, canon: canonName });
  }
  return out.sort((a, b) => b.variant.length - a.variant.length);
}

export { squash };

// Cities: the database mixes "Bengaluru", "Bangalore", "Gurugram", "MH"...
const CITY: Record<string, string> = {
  bengaluru: "Bengaluru", bangalore: "Bengaluru", "bangalore urban": "Bengaluru",
  gurugram: "Delhi NCR", gurgaon: "Delhi NCR", "new delhi": "Delhi NCR", delhi: "Delhi NCR", noida: "Delhi NCR",
  mumbai: "Mumbai", bombay: "Mumbai", mh: "Mumbai", pune: "Pune", hyderabad: "Hyderabad", chennai: "Chennai",
  kolkata: "Kolkata", ahmedabad: "Ahmedabad", jaipur: "Jaipur",
};
export function city(raw: string | null | undefined): string | null {
  if (!raw) return null;
  // "Bangalore, Karnataka" / "New Delhi, India": try the whole string, then the part before the first comma
  return CITY[squash(raw)] ?? CITY[squash(raw.split(",")[0])] ?? raw.split(",")[0].trim();
}
