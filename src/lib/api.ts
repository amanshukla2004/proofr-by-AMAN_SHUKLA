import type { Draft, DraftFact, Profile } from "../../shared/types";

export class ApiError extends Error {
  constructor(public code: string, message: string, public fallback?: string) { super(message); }
}

async function call<T>(path: string, body?: unknown): Promise<T> {
  let r: Response;
  try {
    r = await fetch(`/api/${path}`, body === undefined ? undefined : {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
    });
  } catch {
    throw new ApiError("offline", "Couldn't reach the server.", "form");
  }
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new ApiError(data?.error?.code ?? "error", data?.error?.message ?? "Something went wrong.", data?.fallback);
  return data as T;
}

export const health = () => call<{ ok: boolean; ai: boolean; model: string | null }>("health");

export interface ExtractResult {
  profile: Pick<Profile, "name" | "email" | "location" | "headline" | "links" | "education" | "experience" | "projects" | "skills" | "interests">;
  suggestions: { roles: string[]; proudProject: string };
  checked: { dropped: number };
}
export const extract = (text: string) => call<ExtractResult>("extract", { text });

export const draft = (input: { founder_id: string; profile: Profile; tone?: string; style?: string; instruction?: string; kind?: "first" | "follow_up"; previous?: { subject?: string } }) =>
  call<{ draft: Draft; facts: DraftFact[] }>("draft", { ...input, // the CV text and private email never leave the browser for a draft
  profile: { ...input.profile, resumeText: undefined, email: "" } });
