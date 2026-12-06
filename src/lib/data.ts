import raw from "../data/startups.json";
import type { Company, Database, Founder } from "../../shared/types";

export const DB = raw as unknown as Database;
export const COMPANIES: Company[] = DB.companies;
export const STATS = DB.stats;

const byFounder = new Map<string, { company: Company; founder: Founder }>();
const byCompany = new Map<string, Company>();
for (const c of COMPANIES) {
  byCompany.set(c.id, c);
  for (const f of c.founders) byFounder.set(f.id, { company: c, founder: f });
}
export const findFounder = (id: string) => byFounder.get(id) ?? null;
export const findCompany = (id: string) => byCompany.get(id) ?? null;

export const sourcedOn = new Date(DB.generated).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
