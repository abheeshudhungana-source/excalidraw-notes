// Excalidraw Notes backend: the Claude voice agent (/agent).
// Holds the Anthropic API key so it never ships inside the extension.
// No dependencies: needs Node 18 or newer (built-in fetch).
//
//   ANTHROPIC_API_KEY=... node server.mjs
//
// or put that line in backend/.env (git-ignored) and run `node server.mjs`.

import http from "node:http";
import { readFileSync, existsSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { buildUserContent, buildRequest, parseReply, AGENT_MODEL_DEFAULT } from "./agent.mjs";

// ---------- config ----------
const here = dirname(fileURLToPath(import.meta.url));
loadDotEnv(join(here, ".env"));

const PORT = Number(process.env.PORT || 8787);
const HOST = "127.0.0.1"; // local only: nothing outside this computer can call it
const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY || "";
const ANTHROPIC_BASE = process.env.ANTHROPIC_BASE || "https://api.anthropic.com";
const AGENT_MODEL = process.env.ANTHROPIC_MODEL || AGENT_MODEL_DEFAULT;
const AGENT_DAILY_LIMIT = Number(process.env.AGENT_DAILY_LIMIT || 50);
// Your extension's ID (chrome://extensions shows it). When set, only that extension may call the backend.
// When empty, any chrome-extension:// origin is accepted (fine for local development; a warning is printed).
const EXTENSION_ID = (process.env.EXTENSION_ID || "").trim();
const ALLOWED_ORIGIN = EXTENSION_ID ? `chrome-extension://${EXTENSION_ID}` : (process.env.ALLOWED_ORIGIN || "").trim();
const ALLOWED_HOSTS = new Set([`127.0.0.1:${PORT}`, `localhost:${PORT}`]);
const USAGE_FILE = process.env.USAGE_FILE || join(here, "usage.json");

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

// ---------- who may call ----------
// Only your extension may call this server. Checked before any work is done, because CORS headers alone
// only stop a website from reading the reply; they don't stop its request from running (and spending credit).
function originAllowed(origin) {
  if (!origin) return false;
  return ALLOWED_ORIGIN ? origin === ALLOWED_ORIGIN : /^chrome-extension:\/\/[a-z]{1,64}$/.test(origin);
}

// The Host header must name this machine. Blocks DNS rebinding (a site pointing its own domain at 127.0.0.1).
function hostAllowed(host) { return ALLOWED_HOSTS.has(String(host || "").toLowerCase()); }

function corsHeaders(origin) {
  // Echo only an origin that already passed originAllowed, never whatever the request sent.
  return { "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type", "Vary": "Origin" };
}

// ---------- daily cap ----------
// Counted before Claude is called, and saved to disk, so a restart doesn't reset the day's count.
function today() { return new Date().toISOString().slice(0, 10); }
function loadUsage() {
  try {
    const u = JSON.parse(readFileSync(USAGE_FILE, "utf8"));
    if (u && typeof u.day === "string" && Number.isFinite(u.count)) return u;
  } catch {}
  return { day: today(), count: 0 };
}
let agentUsage = loadUsage();
function saveUsage() {
  try { writeFileSync(USAGE_FILE, JSON.stringify(agentUsage)); } catch (e) { log("couldn't save usage:", e.message); }
}
function resetIfNewDay() { if (agentUsage.day !== today()) agentUsage = { day: today(), count: 0 }; }
// Reserves one command from today's allowance before calling Claude.
function takeAgentCommand() {
  resetIfNewDay();
  if (agentUsage.count >= AGENT_DAILY_LIMIT) {
    throw new ApiError(429, `Daily agent limit reached (${AGENT_DAILY_LIMIT} commands). Raise AGENT_DAILY_LIMIT if you need more.`);
  }
  agentUsage.count += 1;
  saveUsage();
}

// ---------- Claude agent ----------
async function runAgent(body) {
  if (!ANTHROPIC_API_KEY) throw new ApiError(500, "The agent isn't set up. Add ANTHROPIC_API_KEY to backend/.env and restart the backend.");
  const built = buildUserContent(body);
  if (built.error) throw new ApiError(400, built.error);
  takeAgentCommand();
  let r;
  try {
    r = await fetch(`${ANTHROPIC_BASE}/v1/messages`, {
      method: "POST",
      headers: { "x-api-key": ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify(buildRequest(built.content, AGENT_MODEL)),
    });
  } catch (e) {
    // Never reached Claude, so nothing was billed: give the command back.
    agentUsage.count = Math.max(0, agentUsage.count - 1); saveUsage();
    throw new ApiError(502, "Couldn't reach Claude.", { cause: e.message });
  }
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
  // 1. Gatekeeping, before any work: right host, right origin.
  if (!hostAllowed(req.headers.host)) return send(res, 403, { error: "Wrong host." });
  const origin = req.headers.origin || "";
  if (!originAllowed(origin)) return send(res, 403, { error: "Only the Excalidraw Notes extension may call this backend." });
  const headers = corsHeaders(origin);
  if (req.method === "OPTIONS") { res.writeHead(204, headers); return res.end(); }

  const { pathname } = new URL(req.url, `http://${HOST}`);
  try {
    if (req.method === "GET" && pathname === "/health") {
      resetIfNewDay();
      return send(res, 200, {
        ok: true, agentConfigured: Boolean(ANTHROPIC_API_KEY), agentModel: AGENT_MODEL,
        agentUsedToday: agentUsage.count, agentDailyLimit: AGENT_DAILY_LIMIT,
      }, headers);
    }
    if (req.method === "POST" && pathname === "/agent") {
      // 2. Only JSON bodies. (A plain HTML form can't send this content type without a CORS preflight.)
      if (!/^application\/json\b/i.test(req.headers["content-type"] || "")) throw new ApiError(415, "Send JSON (Content-Type: application/json).");
      return send(res, 200, await runAgent(await readJson(req, 8 * 1024 * 1024)), headers);
    }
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
  log(ALLOWED_ORIGIN ? `Accepting requests only from ${ALLOWED_ORIGIN}` : "Note: EXTENSION_ID is not set, so any Chrome extension on this computer may call the backend. Set it in .env (chrome://extensions shows the ID).");
  log(ANTHROPIC_API_KEY ? `Agent: Claude (${AGENT_MODEL}), ${AGENT_DAILY_LIMIT} commands a day` : "WARNING: ANTHROPIC_API_KEY is not set; /agent will return an error.");
});
