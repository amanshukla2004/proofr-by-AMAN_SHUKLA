// GET /api/health: lets the UI say "AI on" or "using templates" instead of failing.
import { aiEnabled, model } from "./_lib/groq.js";
import { send, type Req, type Res } from "./_lib/http.js";

export default function handler(_req: Req, res: Res) {
  return send(res, 200, { ok: true, ai: aiEnabled(), model: aiEnabled() ? model() : null });
}
