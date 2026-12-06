// Best-effort in-memory rate limit per IP. Serverless instances are short-lived, so this only stops
// bursts; it protects the free Groq quota from a single noisy client.
import { HttpError } from "./http.js";

const hits = new Map<string, number[]>();

export function limit(key: string, max: number, windowMs: number) {
  const now = Date.now();
  const list = (hits.get(key) || []).filter((t) => now - t < windowMs);
  if (list.length >= max) {
    throw new HttpError(429, "rate_limited", "Too many requests. Wait a minute and try again.");
  }
  list.push(now);
  hits.set(key, list);
}
