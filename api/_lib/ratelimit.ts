// Best-effort in-memory rate limit per IP. Serverless instances are short-lived, so this only stops
// bursts; it protects the free Groq quota from a single noisy client.
import { HttpError } from "./http.js";

const hits = new Map<string, number[]>();

export function limit(key: string, max: number, windowMs: number) {
  const now = Date.now();
  if (hits.size > 1000) {
    for (const [k, times] of hits) {
      const fresh = times.filter((t) => now - t < windowMs);
      if (fresh.length) hits.set(k, fresh);
      else hits.delete(k);
    }
  }
  const list = (hits.get(key) || []).filter((t) => now - t < windowMs);
  if (list.length >= max) {
    throw new HttpError(429, "rate_limited", "Too many requests. Wait a minute and try again.");
  }
  list.push(now);
  hits.set(key, list);
}
