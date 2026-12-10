// Excalidraw Notes backend: the Claude voice agent (/agent) and Firefly images (/illustrate).
// Holds the Anthropic and Firefly credentials so they never ship inside the extension.
// No dependencies: needs Node 18 or newer (built-in fetch).
//
//   FIREFLY_SERVICES_CLIENT_ID=... FIREFLY_SERVICES_CLIENT_SECRET=... node server.mjs
//
// or put those two lines in backend/.env (git-ignored) and run `node server.mjs`.

import http from "node:http";
import { randomUUID } from "node:crypto";
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { buildUserContent, buildRequest, parseReply, AGENT_MODEL_DEFAULT } from "./agent.mjs";

// ---------- config ----------
const here = dirname(fileURLToPath(import.meta.url));
loadDotEnv(join(here, ".env"));

const CLIENT_ID = process.env.FIREFLY_SERVICES_CLIENT_ID || "";
const CLIENT_SECRET = process.env.FIREFLY_SERVICES_CLIENT_SECRET || "";
const PORT = Number(process.env.PORT || 8787);
const HOST = "127.0.0.1"; // local only: nothing outside this computer can call it
const DAILY_LIMIT = Number(process.env.DAILY_LIMIT || 20);
const IMS_URL = process.env.IMS_URL || "https://ims-na1.adobelogin.com/ims/token/v3";
const FIREFLY_BASE = process.env.FIREFLY_BASE || "https://firefly-api.adobe.io";
const SCOPE = "openid,AdobeID,session,additional_info,read_organizations,firefly_api,ff_apis";
const MAX_PROMPT = 1024;
const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY || "";
const ANTHROPIC_BASE = process.env.ANTHROPIC_BASE || "https://api.anthropic.com";
const AGENT_MODEL = process.env.ANTHROPIC_MODEL || AGENT_MODEL_DEFAULT;
const AGENT_DAILY_LIMIT = Number(process.env.AGENT_DAILY_LIMIT || 50);
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const JOB_TTL_MS = 60 * 60 * 1000;

function loadDotEnv(path) {
  if (!existsSync(path)) return;
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!m || line.trim().startsWith("#")) continue;
    const value = m[2].replace(/^["']|["']$/g, "");
    if (!(m[1] in process.env)) process.env[m[1]] = value;
  }
}

// ---------- small helpers ----------
class ApiError extends Error {
  constructor(status, message, extra = {}) { super(message); this.status = status; this.extra = extra; }
}
const log = (...a) => console.log(new Date().toISOString(), ...a);

function send(res, status, body, headers = {}) {
  res.writeHead(status, { "Content-Type": "application/json", ...headers });
  res.end(JSON.stringify(body));
}

async function readJson(req, limit = 16 * 1024) {
  let raw = "";
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > limit) throw new ApiError(413, "Request is too large.");
  }
  if (!raw) return {};
  try { return JSON.parse(raw); } catch { throw new ApiError(400, "Request body must be JSON."); }
}

// Only Chrome extensions may call this server from a browser.
function corsHeaders(req) {
  const origin = req.headers.origin || "";
  const allowed = process.env.ALLOWED_ORIGIN
    ? origin === process.env.ALLOWED_ORIGIN
    : origin.startsWith("chrome-extension://");
  return allowed
    ? { "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type", "Vary": "Origin" }
    : {};
}

// ---------- daily caps ----------
let usage = { day: today(), count: 0 };
let agentUsage = { day: today(), count: 0 };
function today() { return new Date().toISOString().slice(0, 10); }
function checkAgentCap() {
  if (agentUsage.day !== today()) agentUsage = { day: today(), count: 0 };
  if (agentUsage.count >= AGENT_DAILY_LIMIT) {
    throw new ApiError(429, `Daily agent limit reached (${AGENT_DAILY_LIMIT} commands). Raise AGENT_DAILY_LIMIT if you need more.`);
  }
}
function checkCap() {
  if (usage.day !== today()) usage = { day: today(), count: 0 };
  if (usage.count >= DAILY_LIMIT) {
    throw new ApiError(429, `Daily limit reached (${DAILY_LIMIT} generations). Raise DAILY_LIMIT if you need more.`);
  }
}

// ---------- Adobe access token (cached until shortly before it expires) ----------
let token = null; // { value, expiresAt }
async function getToken(force = false) {
  if (!CLIENT_ID || !CLIENT_SECRET) {
    throw new ApiError(500, "Firefly credentials are missing. Set FIREFLY_SERVICES_CLIENT_ID and FIREFLY_SERVICES_CLIENT_SECRET.");
  }
  if (!force && token && Date.now() < token.expiresAt) return token.value;
  const body = new URLSearchParams({
    grant_type: "client_credentials", client_id: CLIENT_ID, client_secret: CLIENT_SECRET, scope: SCOPE,
  });
  let r;
  try {
    r = await fetch(IMS_URL, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body });
  } catch (e) {
    throw new ApiError(502, "Couldn't reach Adobe's sign-in service.", { cause: e.message });
  }
  const data = await r.json().catch(() => ({}));
  if (!r.ok || !data.access_token) {
    log("token error", r.status, data.error || "");
    throw new ApiError(502, "Adobe rejected the Firefly credentials. Check the client ID and secret.", { adobeStatus: r.status });
  }
  const lifetimeMs = (Number(data.expires_in) || 3600) * 1000; // seconds per OAuth2
  token = { value: data.access_token, expiresAt: Date.now() + Math.max(lifetimeMs - 5 * 60 * 1000, 30 * 1000) };
  log("got access token");
  return token.value;
}

// Calls Firefly with auth; on 401, gets a fresh token once and retries.
async function firefly(url, init = {}) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const t = await getToken(attempt > 0);
    let r;
    try {
      r = await fetch(url, {
        ...init,
        headers: { "x-api-key": CLIENT_ID, Authorization: `Bearer ${t}`, "Content-Type": "application/json", ...(init.headers || {}) },
      });
    } catch (e) {
      throw new ApiError(502, "Couldn't reach Firefly.", { cause: e.message });
    }
    if (r.status === 401 && attempt === 0) { token = null; continue; }
    return r;
  }
}

async function fireflyError(r, action) {
  const data = await r.json().catch(() => ({}));
  const detail = String(data.message || data.error_code || data.reason || "").slice(0, 300);
  log(`${action} failed`, r.status, detail);
  if (r.status === 429) {
    return new ApiError(503, "Firefly is busy. Try again in a moment.", { retryAfter: r.headers.get("retry-after") || "5" });
  }
  if (r.status === 400 || r.status === 403 || r.status === 422) {
    return new ApiError(400, "Firefly refused this request." + (detail ? ` (${detail})` : ""), { adobeStatus: r.status });
  }
  return new ApiError(502, `Firefly error while trying to ${action}.`, { adobeStatus: r.status });
}

// ---------- jobs ----------
// id -> { statusUrl, cancelUrl, prompt, createdAt, status, outputs: [url], error }
const jobs = new Map();
function getJob(id) {
  const job = jobs.get(id);
  if (!job) throw new ApiError(404, "No such job (it may have expired).");
  return job;
}
setInterval(() => {
  for (const [id, j] of jobs) if (Date.now() - j.createdAt > JOB_TTL_MS) jobs.delete(id);
}, 10 * 60 * 1000).unref();

async function startJob(body) {
  const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
  if (!prompt) throw new ApiError(400, "Describe what to illustrate.");
  if (prompt.length > MAX_PROMPT) throw new ApiError(400, `Keep the description under ${MAX_PROMPT} characters.`);
  const numVariations = Math.min(Math.max(parseInt(body.numVariations ?? 4, 10) || 4, 1), 4);
  checkCap();

  const r = await firefly(`${FIREFLY_BASE}/v3/images/generate-async`, {
    method: "POST",
    body: JSON.stringify({ prompt, numVariations }),
  });
  if (!r.ok) throw await fireflyError(r, "start the image");
  const data = await r.json().catch(() => ({}));
  if (!data.statusUrl) throw new ApiError(502, "Firefly didn't return a job to follow.");

  usage.count += 1; // counts once Firefly has accepted the job
  const id = randomUUID();
  jobs.set(id, { statusUrl: data.statusUrl, cancelUrl: data.cancelUrl, prompt, createdAt: Date.now(), status: "running", outputs: [] });
  log("job started", id, data.jobId || "");
  return { id, status: "running" };
}

async function jobStatus(id) {
  const job = getJob(id);
  if (job.status === "succeeded" || job.status === "failed" || job.status === "cancelled") return publicJob(id, job);
  const r = await firefly(job.statusUrl, { method: "GET" });
  if (!r.ok) throw await fireflyError(r, "check the image job");
  const data = await r.json().catch(() => ({}));
  if (data.status === "succeeded") {
    const outputs = (data.result?.outputs || []).map((o) => o?.image?.url).filter(Boolean);
    if (!outputs.length) {
      job.status = "failed";
      job.error = "Firefly finished but returned no images.";
    } else {
      job.status = "succeeded";
      job.outputs = outputs;
    }
  } else if (data.status === "failed") {
    job.status = "failed";
    job.error = "Firefly couldn't make this image." + (data.message ? ` (${String(data.message).slice(0, 300)})` : "");
  } else {
    job.status = "running"; // pending / running / waiting
  }
  return publicJob(id, job);
}

function publicJob(id, job) {
  return {
    id,
    status: job.status,
    prompt: job.prompt,
    images: job.outputs.map((_, index) => ({ index, url: `/illustrate/${id}/image/${index}` })),
    ...(job.error ? { error: job.error } : {}),
  };
}

// Proxies one finished image so the extension never needs Adobe's storage URLs or permissions.
async function streamImage(id, index, res, headers) {
  const job = getJob(id);
  const url = job.outputs[index];
  if (job.status !== "succeeded" || !url) throw new ApiError(404, "That image isn't ready.");
  let r;
  try { r = await fetch(url); } catch (e) { throw new ApiError(502, "Couldn't download the image.", { cause: e.message }); }
  if (!r.ok) throw new ApiError(502, "The image link has expired. Generate again.", { status: r.status });
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length > MAX_IMAGE_BYTES) throw new ApiError(502, "The image is too large to place.");
  const type = r.headers.get("content-type") || "image/jpeg";
  res.writeHead(200, { "Content-Type": type, "Content-Length": buf.length, "Cache-Control": "no-store", ...headers });
  res.end(buf);
}

async function cancelJob(id) {
  const job = getJob(id);
  if (job.status === "running" && job.cancelUrl) {
    const r = await firefly(job.cancelUrl, { method: "PUT" }).catch(() => null);
    log("cancel", id, r ? r.status : "failed to reach Firefly");
  }
  if (job.status === "running") job.status = "cancelled";
  return publicJob(id, job);
}


// ---------- Claude agent ----------
async function runAgent(body) {
  if (!ANTHROPIC_API_KEY) throw new ApiError(500, "The agent isn't set up. Add ANTHROPIC_API_KEY to backend/.env and restart the backend.");
  const built = buildUserContent(body);
  if (built.error) throw new ApiError(400, built.error);
  checkAgentCap();
  let r;
  try {
    r = await fetch(`${ANTHROPIC_BASE}/v1/messages`, {
      method: "POST",
      headers: { "x-api-key": ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify(buildRequest(built.content, AGENT_MODEL)),
    });
  } catch (e) {
    throw new ApiError(502, "Couldn't reach Claude.", { cause: e.message });
  }
  agentUsage.count += 1; // the request reached Claude, so it may have been billed
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    const detail = String(data?.error?.message || "").slice(0, 300);
    log("agent failed", r.status, data?.error?.type || "", detail);
    if (r.status === 401 || r.status === 403) throw new ApiError(502, "Anthropic rejected the API key. Check ANTHROPIC_API_KEY.");
    if (r.status === 429 || r.status === 529) throw new ApiError(503, "Claude is busy right now. Try again in a moment.", { retryAfter: r.headers.get("retry-after") || "5" });
    if (r.status === 400 && /credit|billing/i.test(detail)) throw new ApiError(502, "Your Anthropic account is out of credit.");
    throw new ApiError(502, "Claude couldn't handle that request." + (r.status === 400 && detail ? ` (${detail})` : ""));
  }
  const result = parseReply(data);
  log("agent", built.command.slice(0, 80), "->", result.actions.map((a) => a.type).join(",") || "no actions", built.hasScreenshot ? "(with screenshot)" : "");
  return { ...result, usedScreenshot: built.hasScreenshot };
}

// ---------- routes ----------
const server = http.createServer(async (req, res) => {
  const headers = corsHeaders(req);
  if (req.method === "OPTIONS") { res.writeHead(headers["Access-Control-Allow-Origin"] ? 204 : 403, headers); return res.end(); }
  const { pathname } = new URL(req.url, `http://${HOST}`);
  try {
    if (req.method === "GET" && pathname === "/health") {
      if (usage.day !== today()) usage = { day: today(), count: 0 };
      if (agentUsage.day !== today()) agentUsage = { day: today(), count: 0 };
      return send(res, 200, {
        ok: true, configured: Boolean(CLIENT_ID && CLIENT_SECRET), usedToday: usage.count, dailyLimit: DAILY_LIMIT,
        agentConfigured: Boolean(ANTHROPIC_API_KEY), agentModel: AGENT_MODEL, agentUsedToday: agentUsage.count, agentDailyLimit: AGENT_DAILY_LIMIT,
      }, headers);
    }
    if (req.method === "POST" && pathname === "/agent") {
      return send(res, 200, await runAgent(await readJson(req, 8 * 1024 * 1024)), headers);
    }
    if (req.method === "POST" && pathname === "/illustrate") {
      return send(res, 202, await startJob(await readJson(req)), headers);
    }
    let m = pathname.match(/^\/illustrate\/([0-9a-f-]{36})$/);
    if (req.method === "GET" && m) return send(res, 200, await jobStatus(m[1]), headers);
    m = pathname.match(/^\/illustrate\/([0-9a-f-]{36})\/cancel$/);
    if (req.method === "POST" && m) return send(res, 200, await cancelJob(m[1]), headers);
    m = pathname.match(/^\/illustrate\/([0-9a-f-]{36})\/image\/(\d)$/);
    if (req.method === "GET" && m) return await streamImage(m[1], Number(m[2]), res, headers);
    throw new ApiError(404, "Not found.");
  } catch (e) {
    const status = e instanceof ApiError ? e.status : 500;
    if (!(e instanceof ApiError)) log("unexpected error", e);
    const extraHeaders = e.extra?.retryAfter ? { "Retry-After": e.extra.retryAfter } : {};
    send(res, status, { error: e instanceof ApiError ? e.message : "Something went wrong on the backend." }, { ...headers, ...extraHeaders });
  }
});

server.listen(PORT, HOST, () => {
  log(`Excalidraw Notes backend on http://${HOST}:${PORT}`);
  if (!CLIENT_ID || !CLIENT_SECRET) log("WARNING: Firefly credentials are not set; /illustrate will return an error.");
  log(ANTHROPIC_API_KEY ? `Agent: Claude (${AGENT_MODEL}), ${AGENT_DAILY_LIMIT} commands a day` : "WARNING: ANTHROPIC_API_KEY is not set; /agent will return an error.");
  log(`Daily limit: ${DAILY_LIMIT} generations`);
});
