// Groq client: OpenAI-compatible chat completions over plain fetch. Returns null on any failure,
// so every caller has a fallback path (template, manual form). The key never leaves the server.

const URL = "https://api.groq.com/openai/v1/chat/completions";
const MODELS_URL = "https://api.groq.com/openai/v1/models";
const PREFERRED_MODELS = [
  "openai/gpt-oss-120b",
  "qwen/qwen3.8-27b",
  "llama-3.3-70b-versatile",
  "openai/gpt-oss-20b",
];

let cachedFallbackModel: string | null = null;

export const aiEnabled = () => !!process.env.GROQ_API_KEY;
export const model = () => process.env.GROQ_MODEL || cachedFallbackModel || "openai/gpt-oss-120b";

async function resolveFallbackModel(key: string): Promise<string | null> {
  if (cachedFallbackModel) return cachedFallbackModel;
  try {
    const r = await fetch(MODELS_URL, { headers: { authorization: `Bearer ${key}` } });
    if (!r.ok) return null;
    const data = (await r.json()) as { data?: { id?: string }[] };
    const ids = (data.data ?? []).map((m) => m.id).filter((id): id is string => !!id);
    const chatIds = ids.filter((id) => !/whisper|guard|orpheus|safeguard/i.test(id));
    const pick = PREFERRED_MODELS.find((m) => chatIds.includes(m)) ?? chatIds[0] ?? null;
    if (pick) cachedFallbackModel = pick;
    return pick;
  } catch {
    return null;
  }
}

async function callGroq(
  key: string,
  mdl: string,
  system: string,
  user: string,
  temperature: number,
  signal: AbortSignal,
  jsonMode = true,
) {
  return fetch(URL, {
    method: "POST",
    signal,
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({
      model: mdl,
      temperature,
      ...(jsonMode ? { response_format: { type: "json_object" } } : {}),
      messages: [{ role: "system", content: system }, { role: "user", content: user }],
    }),
  });
}

function parseJsonObject<T>(content: string | undefined): T | null {
  if (!content) return null;
  try {
    return JSON.parse(content) as T;
  } catch {
    const m = content.match(/\{[\s\S]*\}/);
    if (!m) return null;
    try { return JSON.parse(m[0]) as T; } catch { return null; }
  }
}

export async function groqJson<T>(system: string, user: string, opts: { temperature?: number; timeoutMs?: number } = {}): Promise<T | null> {
  const key = process.env.GROQ_API_KEY;
  if (!key) return null;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), opts.timeoutMs ?? 20_000);
  const temp = opts.temperature ?? 0;
  let activeModel = model();
  try {
    let r = await callGroq(key, activeModel, system, user, temp, ctrl.signal, true);
    if (r.status === 404) {
      const errText = await r.text();
      console.warn(`[groq] ${r.status} ${errText.slice(0, 200)}`);
      const alt = await resolveFallbackModel(key);
      if (alt && alt !== activeModel) {
        activeModel = alt;
        r = await callGroq(key, activeModel, system, user, temp, ctrl.signal, true);
      } else {
        return null;
      }
    }
    if (r.status === 400) {
      const errText = await r.text();
      if (errText.includes("json_validate_failed")) {
        r = await callGroq(key, activeModel, system, user, temp, ctrl.signal, false);
      } else {
        console.warn(`[groq] 400 ${errText.slice(0, 200)}`);
        return null;
      }
    }
    if (!r.ok) {
      console.warn(`[groq] ${r.status} ${(await r.text()).slice(0, 200)}`);
      return null;
    }
    const data = (await r.json()) as { choices?: { message?: { content?: string } }[] };
    return parseJsonObject<T>(data.choices?.[0]?.message?.content);
  } catch (err) {
    console.warn("[groq] request failed:", (err as Error).message);
    return null;
  } finally {
    clearTimeout(timer);
  }
}
