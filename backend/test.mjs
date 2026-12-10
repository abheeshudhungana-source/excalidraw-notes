// Tests the backend against a fake Adobe (sign-in + Firefly), so no real credentials or credits are used.
//   node test.mjs
import http from "node:http";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import assert from "node:assert/strict";

const here = dirname(fileURLToPath(import.meta.url));
const MOCK_PORT = 18901;
const APP_PORT = 18902;
const MOCK = `http://127.0.0.1:${MOCK_PORT}`;
const APP = `http://127.0.0.1:${APP_PORT}`;
const ORIGIN = "chrome-extension://abcdefghijklmnop";
const PNG = Buffer.from("89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8ffff3f0005fe02fea7d6a4c70000000049454e44ae426082", "hex");

// ---- fake Adobe ----
const calls = { token: 0, generate: 0, status: 0, cancel: 0 };
let polls = {};
let tokenValid = "tok-1";
const mock = http.createServer(async (req, res) => {
  let body = ""; for await (const c of req) body += c;
  const json = (s, b) => { res.writeHead(s, { "Content-Type": "application/json" }); res.end(JSON.stringify(b)); };
  const authed = req.headers.authorization === `Bearer ${tokenValid}` && req.headers["x-api-key"] === "test-id";
  if (req.url === "/ims") {
    calls.token++;
    const p = new URLSearchParams(body);
    if (p.get("client_secret") !== "test-secret") return json(400, { error: "invalid_client" });
    return json(200, { access_token: tokenValid, expires_in: 86399 });
  }
  if (!authed) return json(401, { message: "unauthorized" });
  if (req.url === "/v3/images/generate-async") {
    calls.generate++;
    const { prompt } = JSON.parse(body);
    if (prompt.includes("BLOCKED")) return json(400, { message: "Prompt violates guidelines" });
    if (prompt.includes("BUSY")) { res.writeHead(429, { "Retry-After": "7" }); return res.end("{}"); }
    const job = prompt.includes("FAIL") ? "fail" : prompt.includes("EMPTY") ? "empty" : "ok";
    polls[job] = 0;
    return json(202, { jobId: `urn:ff:jobs:${job}`, statusUrl: `${MOCK}/v3/status/${job}`, cancelUrl: `${MOCK}/v3/cancel/${job}` });
  }
  if (req.url.startsWith("/v3/status/")) {
    calls.status++;
    const job = req.url.split("/").pop();
    if (++polls[job] < 2) return json(200, { status: "running", jobId: job });
    if (job === "fail") return json(200, { status: "failed", message: "model error" });
    if (job === "empty") return json(200, { status: "succeeded", result: { outputs: [] } });
    return json(200, { status: "succeeded", result: { outputs: [0, 1].map((i) => ({ seed: i, image: { url: `${MOCK}/img/${i}.png` } })) } });
  }
  if (req.url.startsWith("/v3/cancel/")) { calls.cancel++; return json(200, {}); }
  res.writeHead(404); res.end();
});
// Images live on "storage", which needs no auth.
const realHandler = mock.listeners("request")[0];
mock.removeAllListeners("request");
mock.on("request", (req, res) => {
  if (req.url.startsWith("/img/")) { res.writeHead(200, { "Content-Type": "image/png" }); return res.end(PNG); }
  return realHandler(req, res);
});
await new Promise((r) => mock.listen(MOCK_PORT, "127.0.0.1", r));

// ---- start the real backend pointed at the fake Adobe ----
function startApp(env) {
  const child = spawn(process.execPath, [join(here, "server.mjs")], {
    env: { ...process.env, PORT: String(APP_PORT), IMS_URL: `${MOCK}/ims`, FIREFLY_BASE: MOCK, ...env },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let out = ""; child.stdout.on("data", (d) => (out += d)); child.stderr.on("data", (d) => (out += d));
  return new Promise((resolve) => {
    const check = setInterval(() => { if (out.includes("backend on")) { clearInterval(check); resolve({ child, out: () => out }); } }, 50);
  });
}
const req = (path, init = {}) => fetch(APP + path, { ...init, headers: { Origin: ORIGIN, "Content-Type": "application/json", ...(init.headers || {}) } });
const post = (path, body) => req(path, { method: "POST", body: JSON.stringify(body) });
async function waitDone(id) {
  for (let i = 0; i < 10; i++) {
    const s = await (await req(`/illustrate/${id}`)).json();
    if (s.status !== "running") return s;
  }
  throw new Error("job never finished");
}

let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log("  ok -", name); };

let app = await startApp({ FIREFLY_SERVICES_CLIENT_ID: "test-id", FIREFLY_SERVICES_CLIENT_SECRET: "test-secret", DAILY_LIMIT: "3" });
try {
  await test("health reports configured and the cap", async () => {
    const h = await (await req("/health")).json();
    assert.deepEqual(h, { ok: true, configured: true, usedToday: 0, dailyLimit: 3 });
  });

  await test("CORS allows chrome-extension origins only", async () => {
    const ok = await fetch(APP + "/health", { headers: { Origin: ORIGIN } });
    assert.equal(ok.headers.get("access-control-allow-origin"), ORIGIN);
    const bad = await fetch(APP + "/health", { headers: { Origin: "https://evil.example" } });
    assert.equal(bad.headers.get("access-control-allow-origin"), null);
    const pre = await fetch(APP + "/illustrate", { method: "OPTIONS", headers: { Origin: "https://evil.example" } });
    assert.equal(pre.status, 403);
  });

  await test("empty and oversized prompts are rejected without calling Firefly", async () => {
    const before = calls.generate;
    assert.equal((await post("/illustrate", { prompt: "  " })).status, 400);
    assert.equal((await post("/illustrate", { prompt: "x".repeat(1025) })).status, 400);
    assert.equal(calls.generate, before);
  });

  let okId;
  await test("happy path: start, poll until done, list 2 images", async () => {
    const r = await post("/illustrate", { prompt: "a simple water filter diagram", numVariations: 2 });
    assert.equal(r.status, 202);
    const { id, status } = await r.json();
    assert.equal(status, "running");
    const done = await waitDone(id);
    assert.equal(done.status, "succeeded");
    assert.equal(done.images.length, 2);
    assert.equal(done.images[1].url, `/illustrate/${id}/image/1`);
    assert.equal(calls.token, 1, "token fetched once");
    okId = id;
  });

  await test("image proxy returns the bytes with the right type", async () => {
    const r = await req(`/illustrate/${okId}/image/0`);
    assert.equal(r.status, 200);
    assert.equal(r.headers.get("content-type"), "image/png");
    assert.deepEqual(Buffer.from(await r.arrayBuffer()), PNG);
    assert.equal((await req(`/illustrate/${okId}/image/5`)).status, 404);
  });

  await test("Firefly job failure is reported, never faked", async () => {
    const { id } = await (await post("/illustrate", { prompt: "FAIL please" })).json();
    const done = await waitDone(id);
    assert.equal(done.status, "failed");
    assert.match(done.error, /couldn't make this image/);
    assert.equal(done.images.length, 0);
  });

  await test("daily cap stops the 4th generation", async () => {
    assert.equal((await post("/illustrate", { prompt: "third one" })).status, 202);
    const r = await post("/illustrate", { prompt: "one more" });
    assert.equal(r.status, 429);
    assert.match((await r.json()).error, /Daily limit reached/);
  });
} finally { app.child.kill(); }

// Fresh backend for the error cases, so the cap above doesn't get in the way.
app = await startApp({ FIREFLY_SERVICES_CLIENT_ID: "test-id", FIREFLY_SERVICES_CLIENT_SECRET: "test-secret" });
try {
  await test("blocked prompt comes back as a clear 400", async () => {
    const r = await post("/illustrate", { prompt: "BLOCKED thing" });
    assert.equal(r.status, 400);
    assert.match((await r.json()).error, /Firefly refused this request/);
  });

  await test("Firefly rate limit becomes 503 with Retry-After", async () => {
    const r = await post("/illustrate", { prompt: "BUSY now" });
    assert.equal(r.status, 503);
    assert.equal(r.headers.get("retry-after"), "7");
  });

  await test("finished with no images counts as failed", async () => {
    const { id } = await (await post("/illustrate", { prompt: "EMPTY result" })).json();
    const done = await waitDone(id);
    assert.equal(done.status, "failed");
  });

  await test("expired token is refreshed once and the call retried", async () => {
    const tokensBefore = calls.token;
    tokenValid = "tok-2"; // Adobe now rejects the cached token
    const r = await post("/illustrate", { prompt: "after rotation" });
    assert.equal(r.status, 202);
    assert.equal(calls.token, tokensBefore + 1);
  });

  await test("cancel marks a running job cancelled", async () => {
    const { id } = await (await post("/illustrate", { prompt: "cancel me" })).json();
    const r = await (await post(`/illustrate/${id}/cancel`, {})).json();
    assert.equal(r.status, "cancelled");
  });

  await test("unknown job id is a 404", async () => {
    assert.equal((await req("/illustrate/00000000-0000-0000-0000-000000000000")).status, 404);
  });
} finally { app.child.kill(); }

app = await startApp({ FIREFLY_SERVICES_CLIENT_ID: "test-id", FIREFLY_SERVICES_CLIENT_SECRET: "wrong" });
try {
  await test("wrong secret gives a plain credentials error, secret not echoed", async () => {
    const r = await post("/illustrate", { prompt: "anything" });
    assert.equal(r.status, 502);
    const text = await r.text();
    assert.match(text, /rejected the Firefly credentials/);
    assert.ok(!text.includes("wrong"));
  });
} finally { app.child.kill(); }

app = await startApp({ FIREFLY_SERVICES_CLIENT_ID: "", FIREFLY_SERVICES_CLIENT_SECRET: "" });
try {
  await test("missing credentials are reported, not crashed on", async () => {
    assert.equal((await (await req("/health")).json()).configured, false);
    const r = await post("/illustrate", { prompt: "anything" });
    assert.equal(r.status, 500);
    assert.match((await r.json()).error, /credentials are missing/);
  });
} finally { app.child.kill(); }

mock.close();
console.log(`\n${passed} tests passed`);
