// Excalidraw Notes backend: the Claude voice agent (/agent).
// Holds the Anthropic API key so it never ships inside the extension.
// No dependencies: needs Node 18 or newer (built-in fetch).
//
//   ANTHROPIC_API_KEY=... node server.mjs
//
// or put that line in backend/.env (git-ignored) and run `node server.mjs`.

import http from "node:http";
import { readFileSync, existsSync } from "node:fs";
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

// ---------- daily cap ----------
let agentUsage = { day: today(), count: 0 };
function today() { return new Date().toISOString().slice(0, 10); }
function resetIfNewDay() { if (agentUsage.day !== today()) agentUsage = { day: today(), count: 0 }; }
function checkAgentCap() {
  resetIfNewDay();
  if (agentUsage.count >= AGENT_DAILY_LIMIT) {
    throw new ApiError(429, `Daily agent limit reached (${AGENT_DAILY_LIMIT} commands). Raise AGENT_DAILY_LIMIT if you need more.`);
  }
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
      resetIfNewDay();
      return send(res, 200, {
        ok: true, agentConfigured: Boolean(ANTHROPIC_API_KEY), agentModel: AGENT_MODEL,
        agentUsedToday: agentUsage.count, agentDailyLimit: AGENT_DAILY_LIMIT,
      }, headers);
    }
    if (req.method === "POST" && pathname === "/agent") {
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
  log(ANTHROPIC_API_KEY ? `Agent: Claude (${AGENT_MODEL}), ${AGENT_DAILY_LIMIT} commands a day` : "WARNING: ANTHROPIC_API_KEY is not set; /agent will return an error.");
});
