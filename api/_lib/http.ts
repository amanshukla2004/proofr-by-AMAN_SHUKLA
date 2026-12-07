// Minimal request/response helpers that work the same on Vercel and in the Vite dev middleware.

export interface Req { method?: string; body?: unknown; headers: Record<string, string | string[] | undefined> }
export interface Res { status(code: number): Res; json(data: unknown): Res; setHeader(k: string, v: string): void }

export class HttpError extends Error {
  constructor(public status: number, public code: string, message: string, public extra: Record<string, unknown> = {}) {
    super(message);
  }
}

export function send(res: Res, status: number, data: unknown) {
  res.setHeader("cache-control", "no-store");
  return res.status(status).json(data);
}

export function fail(res: Res, err: unknown) {
  if (err instanceof HttpError) {
    return send(res, err.status, { error: { code: err.code, message: err.message }, ...err.extra });
  }
  console.error("[api] unexpected error", err);
  return send(res, 500, { error: { code: "internal", message: "Something went wrong on our side." } });
}

export function requirePost(req: Req) {
  if (req.method !== "POST") throw new HttpError(405, "method_not_allowed", "Use POST.");
}

/** Parsed JSON body, with a size cap (100 KB). */
export function body<T>(req: Req): T {
  // on Vercel, req.body is a getter that throws on malformed JSON: turn that into a 400, not a 500
  let b: unknown;
  try { b = req.body; } catch { throw new HttpError(400, "bad_json", "Body must be JSON."); }
  if (typeof b === "string") {
    if (b.length > 100_000) throw new HttpError(413, "too_large", "Request is too large.");
    try { b = JSON.parse(b); } catch { throw new HttpError(400, "bad_json", "Body must be JSON."); }
  }
  if (!b || typeof b !== "object" || Array.isArray(b)) throw new HttpError(400, "bad_body", "Missing JSON body.");
  if (JSON.stringify(b).length > 100_000) throw new HttpError(413, "too_large", "Request is too large.");
  return b as T;
}

export function clientIp(req: Req): string {
  const real = req.headers["x-real-ip"] ?? req.headers["x-vercel-forwarded-for"];
  if (real) return (Array.isArray(real) ? real[0] : real).split(",")[0].trim();
  const fwd = req.headers["x-forwarded-for"];
  return (Array.isArray(fwd) ? fwd[0] : fwd || "local").split(",")[0].trim();
}
