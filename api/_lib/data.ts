// The startup database, read once per server instance. The server always looks founders up here itself,
// so facts used in emails can't be tampered with from the browser.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Company, Database, Founder } from "../../shared/types.js";

let db: Database | null = null;

export function database(): Database {
  if (!db) db = JSON.parse(readFileSync(join(process.cwd(), "src", "data", "startups.json"), "utf8")) as Database;
  return db;
}

export function findFounder(id: string): { company: Company; founder: Founder } | null {
  for (const company of database().companies) {
    const founder = company.founders.find((f) => f.id === id);
    if (founder) return { company, founder };
  }
  return null;
}
