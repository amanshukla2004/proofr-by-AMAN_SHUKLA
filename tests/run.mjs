// Test suite: `npm test`.
// Loads the TypeScript modules through Vite (same resolution as the app and the API), then runs node:test.
// The AI paths are tested with a stubbed Groq (no key or network needed).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer } from "vite";

const vite = await createServer({ server: { middlewareMode: true }, appType: "custom", logLevel: "error" });
const load = (p) => vite.ssrLoadModule(p);
const { rank, overlapsFor, personalisation } = await load("/shared/rank.ts");
const { buildFacts } = await load("/shared/facts.ts");
const { templateDraft, USER_GAP } = await load("/shared/template.ts");
const { checkDraft } = await load("/shared/check.ts");
const { canon, city } = await load("/shared/normalize.ts");
const { SAMPLE_PROFILE } = await load("/src/data/sample-profile.ts");
const gmail = await load("/src/lib/gmail.ts");
const { quoteInText } = await load("/api/extract.ts");
const db = JSON.parse(readFileSync("src/data/startups.json", "utf8"));
const C = db.companies;

const empty = () => ({
  version: 1, source: "manual", name: "", email: "", location: "", headline: "", links: {}, education: [], experience: [], projects: [],
  skills: [], interests: [], answers: { lookingFor: null, roles: [], sectorsYes: [], sectorsNo: [], stage: null, locations: [], proudProject: "", availability: "" },
  updatedAt: "",
});

// ---------------------------------------------------------------- the database
test("database: counts match the stats block", () => {
  const founders = C.flatMap((c) => c.founders);
  assert.equal(C.length, db.stats.companies);
  assert.equal(founders.length, db.stats.founders);
  assert.equal(founders.filter((f) => f.email).length, db.stats.emails);
  assert.equal(founders.filter((f) => f.email?.status === "valid").length, db.stats.verified);
});

test("database: ids are unique and every company has a founder", () => {
  const ids = new Set();
  for (const c of C) {
    assert.ok(c.founders.length > 0, c.name);
    for (const x of [c, ...c.founders]) { assert.ok(!ids.has(x.id), `duplicate ${x.id}`); ids.add(x.id); }
  }
});

test("database: every email is on the company's own domain, never a platform", () => {
  const platforms = /(^|\.)(youtube|google|apple|linkedin|facebook|instagram|twitter|medium|github)\.com$/;
  for (const c of C) {
    assert.ok(!platforms.test(c.domain) || c.founders.every((f) => !f.email), `${c.name} has emails on ${c.domain}`);
    for (const f of c.founders) {
      if (!f.email) continue;
      const host = f.email.address.split("@")[1];
      assert.ok(host === c.domain || host.endsWith("." + c.domain) || f.email.method === "published", `${f.email.address} vs ${c.domain}`);
      assert.match(f.email.address, /^[^\s@]+@[^\s@]+\.[^\s@]+$/);
    }
  }
});

test("database: every founder fact has an evidence sentence that names it", () => {
  for (const f of C.flatMap((c) => c.founders)) {
    for (const x of [...f.education, ...f.past_companies]) {
      assert.ok(x.evidence && x.evidence.length > 10, `${f.name}: ${x.name} has no evidence`);
      assert.ok(["self", "team"].includes(x.scope));
    }
  }
});

test("database: LinkedIn links are profile or search links on linkedin.com only", () => {
  for (const x of [...C, ...C.flatMap((c) => c.founders)]) {
    for (const u of [x.linkedin_url, x.linkedin_search_url].filter(Boolean)) assert.match(u, /^https:\/\/www\.linkedin\.com\/(in|pub|company|school|search)\//);
    assert.ok(x.linkedin_url || x.linkedin_search_url || !("first_name" in x), `${x.name} has no LinkedIn link at all`);
  }
});

test("database: careers links are on the company's site or a job board", () => {
  for (const c of C) if (c.careers_url) assert.ok(!/play\.google|youtube\.com|\/blog/.test(c.careers_url), `${c.name}: ${c.careers_url}`);
});

// ---------------------------------------------------------------- names and matching
test("normalize: aliases resolve to one canonical name", () => {
  assert.equal(canon("Indian Institute of Technology Delhi", "institution"), "IIT Delhi");
  assert.equal(canon("IIT-Delhi", "institution"), canon("IIT Delhi", "institution"));
  assert.equal(city("Bangalore, Karnataka"), "Bengaluru");
  assert.equal(city("Gurgaon"), "Delhi NCR");
});

test("rank: sample profile puts real shared-background founders first", () => {
  const ms = rank(SAMPLE_PROFILE, C);
  assert.equal(ms.length, C.length);
  assert.ok(ms[0].overlaps.some((o) => o.kind === "college" || o.kind === "company"), "top match has a connection");
  for (let i = 1; i < ms.length; i++) assert.ok(ms[i - 1].score >= ms[i].score, "sorted by score");
  for (const m of ms.slice(0, 20)) assert.equal(m.parts.reduce((s, p) => s + p.points, 0), m.score, "score = sum of its shown parts");
});

test("rank: overlaps cite the founder's own sourced sentence", () => {
  const m = rank(SAMPLE_PROFILE, C).find((x) => x.overlaps.some((o) => o.kind === "college"));
  const o = m.overlaps.find((x) => x.kind === "college");
  assert.ok(o.evidence.includes("IIT") || o.evidence.includes("Indian Institute"), o.evidence);
  assert.ok(o.source_url?.startsWith("http"));
});

test("rank: skipped sectors are filtered out completely", () => {
  const p = { ...SAMPLE_PROFILE, answers: { ...SAMPLE_PROFILE.answers, sectorsNo: ["fintech"] } };
  assert.ok(rank(p, C).every((m) => m.company.sectors[0] !== "fintech"));
});

test("rank: blank profile = cold start, mixed sectors, never two of the same sector three times in a row", () => {
  assert.equal(personalisation(empty()), "none");
  const ms = rank(empty(), C);
  assert.equal(ms.length, C.filter((c) => c.founders.length).length);
  for (let i = 2; i < 30; i++) {
    const s = ms.slice(i - 2, i + 1).map((m) => m.company.sectors[0]);
    assert.ok(!(s[0] === s[1] && s[1] === s[2]), `3 in a row at ${i}: ${s}`);
  }
});

test("rank: deterministic and fast", () => {
  const t = performance.now();
  const a = rank(SAMPLE_PROFILE, C).map((m) => m.founder.id).join();
  const b = rank(SAMPLE_PROFILE, C).map((m) => m.founder.id).join();
  assert.equal(a, b);
  assert.ok(performance.now() - t < 500, "two full rankings under 500ms");
});

test("rank: a college the founder doesn't share gives no overlap", () => {
  const p = { ...empty(), education: [{ id: "e", institution: "Some Unknown College" }] };
  const m = C.find((c) => c.founders.some((f) => f.education.length));
  const f = m.founders.find((x) => x.education.length);
  assert.equal(overlapsFor(p, m, f).filter((o) => o.kind === "college").length, 0);
});

// ---------------------------------------------------------------- template + checker
test("template: passes the checker for the top 40 matches", () => {
  for (const m of rank(SAMPLE_PROFILE, C).slice(0, 40)) {
    const facts = buildFacts(SAMPLE_PROFILE, m.company, m.founder);
    const d = templateDraft(SAMPLE_PROFILE, m.company, m.founder, facts);
    const errs = checkDraft(d, facts, { founderFirst: m.founder.first_name || m.founder.name.split(" ")[0], companyName: m.company.name, userName: SAMPLE_PROFILE.name });
    assert.deepEqual(errs, [], `${m.company.name}: ${errs.join("; ")}\n${d.body}`);
    assert.ok(d.used_fact_ids.every((id) => facts.some((f) => f.id === id)));
  }
});

test("template: an empty profile leaves a visible gap instead of inventing", () => {
  const c = C[0], f = c.founders[0];
  const d = templateDraft(empty(), c, f, buildFacts(empty(), c, f));
  assert.ok(d.body.includes(USER_GAP));
});

test("checker: catches an invented college, an invented number, a missing greeting and placeholders", () => {
  const m = rank(SAMPLE_PROFILE, C)[0];
  const facts = buildFacts(SAMPLE_PROFILE, m.company, m.founder);
  const ctx = { founderFirst: m.founder.first_name, companyName: m.company.name, userName: SAMPLE_PROFILE.name };
  const good = templateDraft(SAMPLE_PROFILE, m.company, m.founder, facts);
  const bad = (body) => checkDraft({ ...good, body }, facts, ctx);
  assert.ok(bad(good.body.replace("IIT Delhi", "IIT Bombay")).some((e) => e.includes("IIT Bombay")));
  assert.ok(bad(good.body + "\nYou've raised $40 million and have 500 customers.").some((e) => e.includes("number")));
  assert.ok(bad(good.body.replace(`Hi ${m.founder.first_name}`, "Hi there")).some((e) => e.includes("greet")));
  assert.ok(bad(good.body + " [Company name]").some((e) => e.includes("placeholder")));
  assert.ok(checkDraft({ ...good, used_fact_ids: ["made.up"] }, facts, ctx).some((e) => e.includes("unknown fact")));
});

// ---------------------------------------------------------------- sending (test mode)
test("gmail: test mode always addresses the user, and names the founder in the subject", () => {
  assert.equal(gmail.TEST_MODE, true);
  const o = gmail.prepare("Ankit Khandelwal", "ankit@gromo.in", "me@gmail.com", "Hello", "Body");
  assert.equal(o.to, "me@gmail.com");
  assert.ok(o.subject.startsWith("[TEST → Ankit Khandelwal <ankit@gromo.in>]"));
  const url = new URL(gmail.gmailComposeUrl(o, "me@gmail.com"));
  assert.equal(url.searchParams.get("to"), "me@gmail.com");
  assert.equal(url.searchParams.get("view"), "cm");
  assert.ok(!gmail.gmailComposeUrl(o).includes("ankit%40gromo.in&"), "founder address is never the recipient");
});

// ---------------------------------------------------------------- the API
function call(path, { method = "POST", body, ip = String(Math.random()) } = {}) {
  return load(path).then(({ default: handler }) => new Promise((resolve) => {
    let status = 200;
    const res = { setHeader() {}, status(c) { status = c; return res; }, json(d) { resolve({ status, data: d }); return res; } };
    handler({ method, body, headers: { "x-forwarded-for": ip } }, res);
  }));
}
const founderId = rank(SAMPLE_PROFILE, C)[0].founder.id;

test("api/health reports AI off without a key", async () => {
  delete process.env.GROQ_API_KEY;
  const r = await call("/api/health.ts", { method: "GET" });
  assert.equal(r.status, 200);
  assert.equal(r.data.ai, false);
});

test("api/draft: validation errors", async () => {
  assert.equal((await call("/api/draft.ts", { method: "GET" })).status, 405);
  assert.equal((await call("/api/draft.ts", { body: { founder_id: "nope", profile: SAMPLE_PROFILE } })).status, 404);
  assert.equal((await call("/api/draft.ts", { body: { founder_id: founderId } })).status, 400);
  assert.equal((await call("/api/draft.ts", { body: "{not json" })).status, 400);
});

test("api/draft: no key → template, facts rebuilt on the server", async () => {
  delete process.env.GROQ_API_KEY;
  const r = await call("/api/draft.ts", { body: { founder_id: founderId, profile: SAMPLE_PROFILE } });
  assert.equal(r.status, 200);
  assert.equal(r.data.draft.generated_by, "template");
  assert.deepEqual(r.data.draft.warnings, ["ai_unavailable"]);
  assert.ok(r.data.facts.some((f) => f.id === "shared.edu.0"));
});

test("api/draft: rate limit (20 a minute per IP)", async () => {
  delete process.env.GROQ_API_KEY;
  const codes = [];
  for (let i = 0; i < 22; i++) codes.push((await call("/api/draft.ts", { ip: "9.9.9.9", body: { founder_id: founderId, profile: SAMPLE_PROFILE } })).status);
  assert.equal(codes.filter((c) => c === 429).length, 2);
});

// a fake Groq: returns the queued JSON answers in order
function fakeGroq(answers) {
  const real = globalThis.fetch;
  let n = 0;
  process.env.GROQ_API_KEY = "test-key";
  globalThis.fetch = async (url, init) => {
    assert.ok(String(url).includes("api.groq.com"));
    assert.ok(init.headers.authorization === "Bearer test-key");
    const a = answers[Math.min(n++, answers.length - 1)];
    return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(a) } }] }), { status: 200 });
  };
  return { calls: () => n, restore() { globalThis.fetch = real; delete process.env.GROQ_API_KEY; } };
}

test("api/draft (AI): a draft that passes the checker is used", async () => {
  const m = rank(SAMPLE_PROFILE, C)[0];
  const facts = buildFacts(SAMPLE_PROFILE, m.company, m.founder);
  const good = templateDraft(SAMPLE_PROFILE, m.company, m.founder, facts);
  const g = fakeGroq([{ subject: good.subject, body: good.body, used_fact_ids: good.used_fact_ids }]);
  try {
    const r = await call("/api/draft.ts", { body: { founder_id: m.founder.id, profile: SAMPLE_PROFILE } });
    assert.equal(r.data.draft.generated_by, "llm");
    assert.equal(g.calls(), 1);
  } finally { g.restore(); }
});

test("api/draft (AI): a hallucinated draft is retried once, then replaced by the template", async () => {
  const m = rank(SAMPLE_PROFILE, C)[0];
  const lie = { subject: "Hi", body: `Hi ${m.founder.first_name}, congrats on raising $50 million! As a fellow IIT Bombay grad and ex-Google engineer I'd love to join. ${"word ".repeat(40)}`, used_fact_ids: ["shared.edu.0"] };
  const g = fakeGroq([lie, lie]);
  try {
    const r = await call("/api/draft.ts", { body: { founder_id: m.founder.id, profile: SAMPLE_PROFILE } });
    assert.equal(g.calls(), 2, "one retry");
    assert.equal(r.data.draft.generated_by, "template");
    assert.deepEqual(r.data.draft.warnings, ["ai_failed_check"]);
    assert.ok(!r.data.draft.body.includes("IIT Bombay"));
  } finally { g.restore(); }
});

test("api/draft (AI): Groq down → template", async () => {
  process.env.GROQ_API_KEY = "test-key";
  const real = globalThis.fetch;
  globalThis.fetch = async () => new Response("rate limited", { status: 429 });
  try {
    const r = await call("/api/draft.ts", { body: { founder_id: founderId, profile: SAMPLE_PROFILE } });
    assert.equal(r.status, 200);
    assert.equal(r.data.draft.generated_by, "template");
  } finally { globalThis.fetch = real; delete process.env.GROQ_API_KEY; }
});

test("api/extract: too little text → 422 with the manual-form fallback", async () => {
  const r = await call("/api/extract.ts", { body: { text: "too short" } });
  assert.equal(r.status, 422);
  assert.equal(r.data.fallback, "form");
});

test("api/extract: no key → 503 with the manual-form fallback", async () => {
  delete process.env.GROQ_API_KEY;
  const r = await call("/api/extract.ts", { body: { text: SAMPLE_PROFILE.resumeText } });
  assert.equal(r.status, 503);
  assert.equal(r.data.fallback, "form");
});

test("api/extract (AI): items without a real quote from the CV are dropped", async () => {
  const g = fakeGroq([{
    name: "Aarav Mehta", email: "aarav.mehta@example.com",
    education: [
      { institution: "IIT Delhi", degree: "B.Tech", field: "Computer Science", end_year: 2026, evidence: "Indian Institute of Technology Delhi, B.Tech in Computer Science and Engineering, 2022 – 2026" },
      { institution: "Stanford University", degree: "MS", evidence: "Stanford University, MS in AI" },
    ],
    experience: [
      { company: "Microsoft", title: "Software Engineering Intern", evidence: "Microsoft, Software Engineering Intern, May 2025 – July 2025" },
      { company: "Google", title: "SWE", evidence: "Google, Software Engineer, 2024" },
    ],
    projects: [{ name: "Ledgerly", description: "reconciles UPI payments", evidence: "Ledgerly: an open-source app that reconciles UPI payments for student clubs" }],
    skills: ["TypeScript", "React", "Kubernetes"],
    interests: [{ sector: "fintech" }, { sector: "not-a-sector" }],
    roles: ["fullstack", "astronaut"], best_project: "Ledgerly",
  }]);
  try {
    const r = await call("/api/extract.ts", { body: { text: SAMPLE_PROFILE.resumeText } });
    assert.equal(r.status, 200);
    const p = r.data.profile;
    assert.deepEqual(p.education.map((e) => e.institution), ["IIT Delhi"]);
    assert.deepEqual(p.experience.map((e) => e.company), ["Microsoft"]);
    assert.deepEqual(p.projects.map((e) => e.name), ["Ledgerly"]);
    assert.ok(!p.skills.includes("Kubernetes"), "skill not on the CV is dropped");
    assert.deepEqual(p.interests, ["fintech"]);
    assert.deepEqual(r.data.suggestions.roles, ["fullstack"]);
    assert.equal(r.data.checked.dropped, 2);
  } finally { g.restore(); }
});

test("extract: quote matching tolerates PDF spacing but not invented text", () => {
  const text = "Indian Institute of Technology Delhi,\nB.Tech   in Computer Science";
  assert.ok(quoteInText("Indian Institute of Technology Delhi, B.Tech in Computer Science", text));
  assert.ok(!quoteInText("Stanford University, MS in Artificial Intelligence and Robotics", text));
});

// ---------------------------------------------------------------- audit regressions (2026-12-06)
test("store: repairState survives junk, nulls, wrong types and bad dates", async () => {
  const { repairState } = await load("/src/lib/store.ts");
  for (const junk of [null, 42, "x", [], { profile: null, outreach: null, skipped: null, settings: null }]) {
    const r = repairState(junk);
    assert.ok(Array.isArray(r.skipped) && typeof r.outreach === "object" && typeof r.settings === "object");
  }
  const r = repairState({
    profile: { name: 7, education: [null, { institution: "IIT" }], skills: [null, "Go", 3], answers: { lookingFor: "hack", roles: "x" } },
    outreach: { a: { founderId: "a", status: "bogus", sentAt: "not a date", history: null }, b: null },
    skipped: ["c1", 5, null],
    settings: { tone: "evil", gmailAccount: 9 },
  });
  assert.equal(r.profile.name, "");
  assert.deepEqual(r.profile.skills, ["Go"]);
  assert.equal(r.profile.education.length, 1);
  assert.ok(Array.isArray(r.profile.answers.roles));
  assert.notEqual(r.outreach.a?.status, "bogus");
  assert.ok(!r.outreach.a?.sentAt || !Number.isNaN(Date.parse(r.outreach.a.sentAt)));
  assert.deepEqual(r.skipped, ["c1"]);
  assert.notEqual(r.settings.tone, "evil");
});

test("data: no startup uses a webmail domain (the founder-address guard would block normal Gmail)", () => {
  assert.deepEqual(C.filter((c) => /^(gmail|googlemail|outlook|hotmail|yahoo|proton|icloud)\./.test(c.domain)).map((c) => c.domain), []);
});

test("data: one mailbox belongs to one founder, and no platform domains", () => {
  const seen = new Map();
  for (const c of C) for (const f of c.founders) if (f.email) {
    const a = f.email.address.toLowerCase();
    assert.ok(!seen.has(a), `${a} is on ${seen.get(a)} and ${f.name}`);
    seen.set(a, f.name);
  }
  assert.ok(!C.some((c) => /(^|\.)(youtube\.com|youtu\.be|play\.google\.com|github\.io|medium\.com)$/.test(c.domain)));
});

test("data: a Wikipedia fact names the founder or the company", () => {
  for (const c of C) for (const f of c.founders) for (const x of f.facts ?? []) {
    const url = x.source_url ?? "";
    if (!/wikipedia\.org\/wiki\//.test(url)) continue;
    const t = decodeURIComponent(url.split("/wiki/")[1]).toLowerCase().replace(/_/g, " ");
    const tokens = f.name.toLowerCase().split(/\s+/).filter((w) => w.length >= 3);
    assert.ok(tokens.some((w) => t.includes(w)) || t.includes(c.name.toLowerCase()), `${f.name}: ${url}`);
  }
});

test("api/draft: junk inside the profile is a clean 200, never a 500", async () => {
  delete process.env.GROQ_API_KEY;
  const profile = { ...SAMPLE_PROFILE, education: [null, 5], experience: null, skills: [null, 1, "React"], answers: { roles: [null, "hacker"], stage: "moon" } };
  const r = await call("/api/draft.ts", { body: { founder_id: founderId, profile, tone: "__proto__" } });
  assert.equal(r.status, 200);
  assert.equal(r.data.draft.generated_by, "template");
  assert.equal((await call("/api/draft.ts", { body: { founder_id: ["x"], profile: SAMPLE_PROFILE } })).status, 400);
  assert.equal((await call("/api/draft.ts", { body: [] })).status, 400);
});

test("api: a body getter that throws (Vercel, malformed JSON) is a 400", async () => {
  const { default: handler } = await load("/api/draft.ts");
  const r = await new Promise((resolve) => {
    let status = 200;
    const res = { setHeader() {}, status(c) { status = c; return res; }, json(d) { resolve({ status, data: d }); return res; } };
    const req = { method: "POST", headers: { "x-forwarded-for": String(Math.random()) } };
    Object.defineProperty(req, "body", { get() { throw new SyntaxError("Unexpected token"); } });
    handler(req, res);
  });
  assert.equal(r.status, 400);
});

test("template: subjects fit the ask, and there's never a double 'and'", () => {
  const m = rank(SAMPLE_PROFILE, C)[0];
  const facts = buildFacts(SAMPLE_PROFILE, m.company, m.founder);
  const withAsk = (lookingFor) => ({ ...SAMPLE_PROFILE, answers: { ...SAMPLE_PROFILE.answers, lookingFor } });
  for (const k of ["internship", "full-time", "founding", "advice"]) {
    const d = templateDraft(withAsk(k), m.company, m.founder, facts);
    assert.match(d.subject, /^[A-Z]/, d.subject);
    const intro = d.body.split("\n\n").find((l) => l.startsWith("I'm ")) ?? "";
    assert.ok((intro.match(/\band\b/g) ?? []).length <= 1, intro);
  }
  assert.match(templateDraft(withAsk("founding"), m.company, m.founder, facts).subject, /early team/i);
  const blank = templateDraft(empty(), m.company, m.founder, buildFacts(empty(), m.company, m.founder));
  assert.match(blank.subject, /^[A-Z]/);
  assert.match(blank.body, /\[Your name\]$/);
});

test("template: a cut-off or emoji one-liner is not quoted", () => {
  const m = rank(SAMPLE_PROFILE, C)[0];
  for (const one_liner of ["We build the future of…", "🚀 rockets for everyone 🚀"]) {
    const c = { ...m.company, one_liner };
    const d = templateDraft(SAMPLE_PROFILE, c, m.founder, buildFacts(SAMPLE_PROFILE, c, m.founder));
    assert.ok(!d.body.includes("…") && !/\p{Extended_Pictographic}/u.test(d.body), d.body);
  }
});

test("security: safeHttpUrl allows http(s) and rejects javascript:/data: schemes", async () => {
  const { safeHttpUrl } = await vite.ssrLoadModule("/shared/normalize.ts");
  assert.equal(safeHttpUrl("https://github.com/amanshukla2004"), "https://github.com/amanshukla2004");
  assert.equal(safeHttpUrl("github.com/amanshukla2004"), "https://github.com/amanshukla2004");
  assert.equal(safeHttpUrl("javascript:alert(1)"), null);
  assert.equal(safeHttpUrl("data:text/html,<script>alert(1)</script>"), null);
  assert.equal(safeHttpUrl("vbscript:msgbox(1)"), null);
});

test("security: clientIp prefers trusted proxy headers over x-forwarded-for", async () => {
  const { clientIp } = await vite.ssrLoadModule("/api/_lib/http.ts");
  assert.equal(clientIp({ headers: { "x-real-ip": "203.0.113.5", "x-forwarded-for": "1.2.3.4" } }), "203.0.113.5");
  assert.equal(clientIp({ headers: { "x-vercel-forwarded-for": "203.0.113.6", "x-forwarded-for": "1.2.3.4" } }), "203.0.113.6");
  assert.equal(clientIp({ headers: { "x-forwarded-for": "198.51.100.1, 10.0.0.1" } }), "198.51.100.1");
  assert.equal(clientIp({ headers: {} }), "local");
});

test.after(() => vite.close());
