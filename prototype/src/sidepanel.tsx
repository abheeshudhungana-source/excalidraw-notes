import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { Excalidraw, convertToExcalidrawElements, CaptureUpdateAction, getCommonBounds } from "@excalidraw/excalidraw";
import { WatermarkLedToggle, BoardWatermark, WATERMARK_INTENSITY, EXCALIDRAW_STYLE, type BoardView, type WatermarkStyle } from "./watermark";
import "@excalidraw/excalidraw/index.css";
import { parseTable, chartSkeletons, toTableText, type ChartData, type ChartKind } from "./chart";
import { readPage, toTableTextFromPoints, type AgentAction, type PageSnapshot } from "./agent";
(window as any).EXCALIDRAW_ASSET_PATH = "/";

const chromeApi: any = (globalThis as any).chrome;
const SELF = chromeApi?.runtime?.getURL ? chromeApi.runtime.getURL("") : "chrome-extension://";
type Intent = "note" | "sticky" | "heading" | "quote" | "chart" | "agent";
// Local backend (backend/server.mjs) that runs the Claude agent. It holds the API key; the extension never sees it.
const BACKEND = "http://127.0.0.1:8787";
type Page = { url: string; title: string; tabId?: number };
const GAP = 24;
const log = (...a: any[]) => console.log("[xnotes]", ...a);

// ---- Active tab tracking (needs the "tabs" permission for url/title on every tab) ----
function useActivePage(): Page | null {
  const [page, setPage] = useState<Page | null>(null);
  useEffect(() => {
    if (!chromeApi?.tabs) return;
    const accept = (t: any) => {
      if (!t || !t.url || t.url.startsWith(SELF)) return; // ignore our own extension pages
      setPage({ url: t.url, title: t.title || t.url, tabId: t.id });
    };
    const refresh = async () => {
      // The side panel's "current window" is the browser window it is attached to.
      const [t] = await chromeApi.tabs.query({ active: true, currentWindow: true });
      if (t && !t.url?.startsWith(SELF)) return accept(t);
      const [t2] = await chromeApi.tabs.query({ active: true, lastFocusedWindow: true });
      accept(t2);
    };
    const onActivated = async ({ tabId }: any) => accept(await chromeApi.tabs.get(tabId));
    const onUpdated = (_tabId: number, info: any, tab: any) => {
      if (!tab.active) return;
      if (info.url || info.title || info.status === "complete") accept(tab);
    };
    refresh();
    chromeApi.tabs.onActivated.addListener(onActivated);
    chromeApi.tabs.onUpdated.addListener(onUpdated);
    return () => {
      chromeApi.tabs.onActivated.removeListener(onActivated);
      chromeApi.tabs.onUpdated.removeListener(onUpdated);
    };
  }, []);
  return page;
}

// ---- Hold-to-talk: checks the mic first, then runs speech recognition, reporting every error ----
function useHoldToTalk(onText: (t: string) => void, onDone?: (finalText: string) => void) {
  const [status, setStatus] = useState("Mic not tested yet");
  const rec = useRef<any>(null);
  const latest = useRef("");
  const start = async () => {
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: true });
      s.getTracks().forEach((t) => t.stop());
      log("getUserMedia: granted");
    } catch (e: any) {
      log("getUserMedia error:", e.name, e.message);
      setStatus(`Mic error: ${e.name}. Click "Mic permission", allow it, then try again.`);
      return;
    }
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) { setStatus("Mic works, but this browser has no SpeechRecognition API."); return; }
    const r = new SR();
    r.lang = navigator.language || "en-US";
    r.interimResults = true;
    r.continuous = true;
    r.onstart = () => { log("speech: started"); setStatus("Listening… release to stop"); };
    r.onresult = (ev: any) => {
      let text = "";
      for (let i = 0; i < ev.results.length; i++) text += ev.results[i][0].transcript;
      latest.current = text.trim();
      onText(text.trim());
    };
    r.onerror = (ev: any) => { log("speech error:", ev.error, ev.message || ""); setStatus(`Speech error: ${ev.error}${ev.message ? " (" + ev.message + ")" : ""}`); };
    r.onend = () => {
      log("speech: ended");
      setStatus((s) => (s.startsWith("Speech error") ? s : "Mic works. Check the text, then click Add."));
      if (latest.current && onDone) onDone(latest.current);
    };
    rec.current = r;
    latest.current = "";
    try { r.start(); } catch (e: any) { log("speech start threw:", e.message); setStatus("Speech start failed: " + e.message); }
  };
  const stop = () => { try { rec.current?.stop(); } catch {} };
  return { status, start, stop };
}


// ---- Talking to the local backend ----
async function backendJson(path: string, init?: RequestInit) {
  let r: Response;
  try {
    r = await fetch(BACKEND + path, { ...init, headers: { "Content-Type": "application/json" } });
  } catch {
    throw new Error("Can't reach the Excalidraw Notes backend, which runs the Claude agent. Start it with: cd backend && node server.mjs");
  }
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || `Backend error ${r.status}`);
  return data;
}
function App() {
  const api = useRef<any>(null);
  const page = useActivePage();
  const [intent, setIntent] = useState<Intent>("note");
  const [text, setText] = useState("");
  const cursor = useRef({ x: 40, y: 40, colX: 40 });
  const intentRef = useRef<Intent>("note");
  intentRef.current = intent;
  // In agent mode, letting go of the talk button sends the command straight to the agent.
  const askAgentRef = useRef<(cmd: string) => void>(() => {});
  const talk = useHoldToTalk((t) => setText(t), (t) => { if (intentRef.current === "agent") askAgentRef.current(t); });
  const [table, setTable] = useState("");
  const [chartMsg, setChartMsg] = useState("");
  const [chartKind, setChartKind] = useState<ChartKind>("bar");
  // Agent state: what it's doing, and the plan waiting for approval
  const [agentStatus, setAgentStatus] = useState("");
  const [agentBusy, setAgentBusy] = useState(false);
  const [plan, setPlan] = useState<{ summary: string; actions: AgentAction[]; command: string } | null>(null);
  const [withShot, setWithShot] = useState(true);
  // What the backend says about the agent's brain, checked whenever agent mode is opened.
  const [brain, setBrain] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => {
    if (intent !== "agent") return;
    let live = true;
    backendJson("/health")
      .then((h: any) => live && setBrain(h.agentConfigured
        ? { ok: true, text: `Brain: Claude (${h.agentModel}) · ${h.agentUsedToday}/${h.agentDailyLimit} commands today` }
        : { ok: false, text: "Claude isn't set up: add ANTHROPIC_API_KEY to backend/.env, then restart the backend." }))
      .catch((e: any) => live && setBrain({ ok: false, text: e.message }));
    return () => { live = false; };
  }, [intent]);
  // The chart the user has selected on the board, if any, and its edit box.
  const [selChart, setSelChart] = useState<{ id: string; data: ChartData } | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editTable, setEditTable] = useState("");
  const [editMsg, setEditMsg] = useState("");
  const lastSel = useRef<string | null>(null);

  // Excalidraw watermark (retro LED switch): on by default, remembered between sessions.
  // It drives the export credit setting too, so exported and copied images carry the same
  // Center "Excalidraw" watermark the board shows.
  const [apiReady, setApiReady] = useState(false);
  const [wmOn, setWmOn] = useState(() => localStorage.getItem("xnotes-watermark") !== "off");
  const wmOnRef = useRef(wmOn);
  wmOnRef.current = wmOn;
  const wmPushed = useRef(false);
  const wmLastSeen = useRef<boolean | undefined>(undefined);
  const [wmView, setWmView] = useState<BoardView | null>(null);
  const [linkOn, setLinkOn] = useState(() => localStorage.getItem("xnotes-watermark-link") !== "off");
  const linkOnRef = useRef(linkOn);
  linkOnRef.current = linkOn;
  const linkLastSeen = useRef<boolean | undefined>(undefined);
  const styleRepushed = useRef(false);
  const [wmStyle, setWmStyle] = useState<WatermarkStyle>(() => (localStorage.getItem("xnotes-watermark-style") === "board" ? "board" : "single"));
  const wmStyleRef = useRef(wmStyle);
  wmStyleRef.current = wmStyle;
  // Sends the switches' settings to the board (export credit, per-shape style, link).
  const pushWatermark = () => {
    const a = api.current; if (!a) return;
    a.updateScene({ appState: { exportWithAttribution: wmOnRef.current, exportWatermarkStyle: EXCALIDRAW_STYLE[wmStyleRef.current], exportWatermarkIntensity: WATERMARK_INTENSITY, exportAttributionLink: linkOnRef.current } });
    wmPushed.current = true;
  };
  useEffect(() => {
    localStorage.setItem("xnotes-watermark", wmOn ? "on" : "off");
    localStorage.setItem("xnotes-watermark-link", linkOn ? "on" : "off");
    localStorage.setItem("xnotes-watermark-style", wmStyle);
    if (!api.current || !apiReady) return;
    pushWatermark();
  }, [wmOn, linkOn, wmStyle, apiReady]);
  const updateWatermarkView = (elements: readonly any[], appState: any) => {
    // Follow the export dialog's credit switch: only a real change of the board's setting
    // (not an older value reported while ours is being applied) moves the LED.
    const seen = appState?.exportWithAttribution;
    let repush = false;
    if (typeof seen === "boolean") {
      if (wmPushed.current && wmLastSeen.current === undefined && seen !== wmOnRef.current) {
        // The board finished loading after our first push and reset the setting:
        // send ours again instead of following it.
        repush = true;
      } else if (wmPushed.current && wmLastSeen.current !== undefined && seen !== wmLastSeen.current && seen !== wmOnRef.current) {
        setWmOn(seen);
      }
      wmLastSeen.current = seen;
    }
    // Same for the link: follow the export dialog's LINK switch (remembered across visits), but
    // re-send ours if the board reset it while loading.
    const seenLink = appState?.exportAttributionLink;
    if (typeof seenLink === "boolean") {
      if (wmPushed.current && linkLastSeen.current === undefined && seenLink !== linkOnRef.current) {
        repush = true;
      } else if (wmPushed.current && linkLastSeen.current !== undefined && seenLink !== linkLastSeen.current && seenLink !== linkOnRef.current) {
        setLinkOn(seenLink);
      }
      linkLastSeen.current = seenLink;
    }
    // The board keeps the style from its last visit; make sure it is the per-shape style.
    if (wmPushed.current && wmLastSeen.current !== undefined && appState?.exportWatermarkStyle !== EXCALIDRAW_STYLE[wmStyleRef.current] && wmOnRef.current && !styleRepushed.current) {
      styleRepushed.current = true;
      repush = true;
    }
    if (repush) setTimeout(pushWatermark, 0);
    const live = elements.filter((e: any) => !e.isDeleted);
    const bounds = live.length ? (getCommonBounds(live) as [number, number, number, number]) : null;
    const obstacles = live.map((e: any) => getCommonBounds([e]) as [number, number, number, number]);
    const next: BoardView = { scrollX: appState.scrollX, scrollY: appState.scrollY, zoom: appState.zoom?.value ?? 1, theme: appState.theme, bounds, obstacles };
    setWmView((prev) => prev && prev.scrollX === next.scrollX && prev.scrollY === next.scrollY && prev.zoom === next.zoom && prev.theme === next.theme
      && (prev.bounds?.join() ?? "") === (next.bounds?.join() ?? "")
      && (prev.obstacles?.join("|") ?? "") === (next.obstacles?.join("|") ?? "") ? prev : next);
  };

  const addNote = (t: string, it: Intent) => {
    const a = api.current; if (!a || !t.trim()) return;
    const source = page ?? { url: "", title: "(unknown page)" };
    const c = cursor.current;
    if (it === "heading" && a.getSceneElements().length) { c.colX += 360; c.x = c.colX; c.y = 40; }
    const base = {
      x: c.x, y: c.y,
      link: source.url || null,
      customData: { intent: it, source: { url: source.url, title: source.title }, createdAt: Date.now() },
    } as any;
    const skel: any[] = it === "sticky"
      ? [{ type: "rectangle", ...base, width: 300, height: 90, backgroundColor: "#ffec99", fillStyle: "solid", label: { text: t } }]
      : it === "heading" ? [{ type: "text", ...base, text: t, fontSize: 32 }]
      : it === "quote" ? [{ type: "text", ...base, text: "“" + t + "”", fontSize: 16, strokeColor: "#1971c2" }]
      : [{ type: "text", ...base, text: t, fontSize: 20 }];
    // Sticky labels are separate text elements: give them the same link and metadata.
    const els = convertToExcalidrawElements(skel).map((e: any) => (e.link ? e : { ...e, link: base.link, customData: base.customData }));
    const bottom = Math.max(...els.map((e: any) => e.y + e.height));
    c.y = bottom + GAP;
    a.updateScene({ elements: [...a.getSceneElements(), ...els], captureUpdate: CaptureUpdateAction.IMMEDIATELY });
    log("note added", it, "→", source.url);
    return els.map((e: any) => e.id);
  };


  // A chart note is a group of plain shapes (bars, values, labels) that remembers its data,
  // so it can be edited and redrawn in place. Idea credit: Ishmam Haque's editable charts.
  const chartElements = (data: ChartData, x: number, y: number, id: string, source: { url: string; title: string }, createdAt: number) =>
    convertToExcalidrawElements(chartSkeletons(data, x, y)).map((e: any) => ({
      ...e, groupIds: [id], link: source.url || null,
      customData: { intent: "chart", chartId: id, chart: data, source, createdAt },
    })) as any[];

  const addChart = (title: string, tableText: string, kind: ChartKind = "bar"): string | null => {
    const a = api.current; if (!a) return "The board isn't ready yet.";
    const parsed = parseTable(tableText, title, kind);
    if (!parsed.ok) { setChartMsg(parsed.error); return parsed.error; }
    const source = page ? { url: page.url, title: page.title } : { url: "", title: "(unknown page)" };
    const c = cursor.current;
    const els = chartElements(parsed.data, c.x, c.y, "chart-" + crypto.randomUUID(), source, Date.now());
    c.y = Math.max(...els.map((e: any) => e.y + e.height)) + GAP;
    a.updateScene({ elements: [...a.getSceneElements(), ...els], captureUpdate: CaptureUpdateAction.IMMEDIATELY });
    setChartMsg(`Chart added with ${parsed.data.values.length} ${kind === "bar" ? "bars" : "points"}. Select it on the board to edit its data.`);
    setTable("");
    log("chart added", kind, parsed.data.values.length, "→", source.url);
    return null;
  };

  // Excalidraw calls this on every change, so only react when the selected chart changes.
  const onBoardChange = (elements: readonly any[], appState: any) => {
    updateWatermarkView(elements, appState);
    const ids = Object.keys(appState?.selectedElementIds || {});
    const hit = ids.length ? elements.find((e: any) => ids.includes(e.id) && !e.isDeleted && e.customData?.intent === "chart") : null;
    const id: string | null = hit ? hit.customData.chartId : null;
    if (id === lastSel.current) return;
    lastSel.current = id;
    if (!hit) { setSelChart(null); setEditMsg(""); return; }
    const data: ChartData = hit.customData.chart;
    setSelChart({ id: id!, data });
    setEditTitle(data.title); setEditTable(toTableText(data)); setEditMsg("");
  };

  // Replaces the chart's shapes with new ones at the same spot: one undo step.
  const redrawChart = () => {
    const a = api.current; if (!a || !selChart) return;
    const parsed = parseTable(editTable, editTitle, selChart.data.kind || "bar");
    if (!parsed.ok) { setEditMsg(parsed.error); return; }
    const all = a.getSceneElements();
    const old = all.filter((e: any) => e.customData?.chartId === selChart.id);
    if (!old.length) { setEditMsg("That chart is no longer on the board."); return; }
    const x = Math.min(...old.map((e: any) => e.x)), y = Math.min(...old.map((e: any) => e.y));
    const { source, createdAt } = old[0].customData;
    const fresh = chartElements(parsed.data, x, y, selChart.id, source, createdAt);
    a.updateScene({
      elements: [...all.filter((e: any) => e.customData?.chartId !== selChart.id), ...fresh],
      appState: { selectedElementIds: Object.fromEntries(fresh.map((e: any) => [e.id, true])) },
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });
    setSelChart({ id: selChart.id, data: parsed.data });
    setEditMsg("Chart redrawn. Undo (Cmd+Z) brings the old one back.");
    log("chart redrawn", selChart.id);
  };

  // ---- Voice agent (Claude, through the local backend) ----
  // Reads the current page only when you give a command, asks Claude for a plan, and shows it for approval.
  const askAgent = async (command: string) => {
    const cmd = command.trim();
    if (!cmd || agentBusy) return;
    if (!page?.tabId) { setAgentStatus("Open a web page first."); return; }
    setAgentBusy(true); setPlan(null);
    try {
      setAgentStatus("Reading this page…");
      const snap: PageSnapshot = await readPage(chromeApi, page.tabId, page.url, withShot);
      setAgentStatus(snap.screenshot ? "Thinking (with a screenshot)…" : "Thinking…");
      const out = await backendJson("/agent", { method: "POST", body: JSON.stringify({ command: cmd, page: snap.page, screenshot: snap.screenshot }) });
      const note = snap.note ? ` ${snap.note}` : "";
      if (!out.actions?.length) { setAgentStatus(out.summary + note); return; }
      setPlan({ summary: out.summary, actions: out.actions, command: cmd });
      setAgentStatus("Check the plan, then click Add to board." + note);
    } catch (e: any) {
      log("agent error:", e.message);
      setAgentStatus(e.message);
    } finally {
      setAgentBusy(false);
    }
  };
  askAgentRef.current = askAgent;

  // Runs an approved plan: notes and charts are added straight away.
  const runPlan = () => {
    if (!plan) return;
    const problems: string[] = [];
    for (const a of plan.actions) {
      if (a.type === "note") addNote(a.text, a.intent);
      else if (a.type === "chart") {
        const err = addChart(a.title, toTableTextFromPoints(a), a.kind);
        if (err) problems.push(`Chart "${a.title || a.kind}": ${err}`);
      }
    }
    setPlan(null);
    setAgentStatus(problems.length ? problems.join(" ") : "Added to the board. Cmd+Z undoes each item.");
  };

  // Asks Chrome, once per site, to let the extension read the current page. Must run from a click.
  const allowThisSite = async (): Promise<boolean> => {
    if (!page?.url || !/^https?:/.test(page.url)) return false;
    const origins = [new URL(page.url).origin + "/*"];
    try {
      if (await chromeApi.permissions.contains({ origins })) return true;
      return await chromeApi.permissions.request({ origins });
    } catch { return false; }
  };
  const describe = (a: AgentAction) =>
    a.type === "note" ? `${a.intent[0].toUpperCase() + a.intent.slice(1)}: ${a.text}`
    : `${a.kind === "bar" ? "Bar" : a.kind === "line" ? "Line" : "Scatter"} chart${a.title ? ` "${a.title}"` : ""}: ${a.points.length} ${a.kind === "bar" ? "bars" : "points"}${a.xLabel || a.yLabel ? ` (${a.xLabel || "x"} vs ${a.yLabel || "y"})` : ""}`;
  (window as any).__notes = { addNote, api: () => api.current, page: () => page, speech: "webkitSpeechRecognition" in window || "SpeechRecognition" in window };

  const openPermission = () => chromeApi?.tabs?.create({ url: chromeApi.runtime.getURL("permission.html") });

  return (<div style={{ height: "100%", display: "flex", flexDirection: "column", font: "13px system-ui, sans-serif" }}>
    <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "4px 8px", background: "#f1f3f5" }}>
      <div data-testid="page" title={page?.url} style={{ flex: 1, minWidth: 0, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
        Notes for: <b data-testid="page-title">{page ? page.title : "open a web page"}</b>
      </div>
      <WatermarkLedToggle isOn={wmOn} onToggle={() => setWmOn((v) => !v)} style={wmStyle} onStyleChange={setWmStyle} />
    </div>
    <div style={{ display: "flex", gap: 6, padding: 6 }}>
      <select data-testid="intent" value={intent} onChange={(e) => setIntent(e.target.value as Intent)}>
        <option value="note">Note</option><option value="sticky">Sticky</option><option value="heading">Heading</option><option value="quote">Quote</option><option value="agent">🤖 Agent (voice commands)</option><option value="chart">Chart (from a table)</option></select>
      <input data-testid="text" style={{ flex: 1 }} value={text} onChange={(e) => setText(e.target.value)} placeholder={intent === "agent" ? "e.g. graph the table as price vs year" : intent === "chart" ? "Chart title (optional)" : "Say or type a note"} />
      {intent === "agent"
        ? <button data-testid="ask" disabled={agentBusy} onClick={async () => { if (await allowThisSite()) askAgent(text); else setAgentStatus("Allow Excalidraw Notes to read this site (Chrome asks once per site), then try again."); }}>Ask</button>
        : intent === "chart"
        ? <button data-testid="add-chart" onClick={() => { addChart(text, table, chartKind); setText(""); }}>Add chart</button>
        : <button data-testid="add" onClick={() => { addNote(text, intent as Exclude<Intent, "chart" | "agent">); setText(""); }}>Add</button>}
    </div>
    <div style={{ display: "flex", gap: 6, padding: "0 6px 6px", alignItems: "center" }}>
      <button data-testid="talk" style={{ padding: "4px 10px" }}
        onPointerDown={async (e) => {
          e.preventDefault();
          if (intent === "agent" && !(await allowThisSite())) { setAgentStatus("Allow Excalidraw Notes to read this site (Chrome asks once per site), then hold to talk again."); return; }
          talk.start();
        }} onPointerUp={talk.stop} onPointerLeave={talk.stop}>🎤 Hold to talk</button>
      <span data-testid="mic-status" style={{ flex: 1, color: "#555" }}>{talk.status}</span>
      <button onClick={openPermission} title="Grant microphone access once">Mic permission</button>
    </div>
    {intent === "agent" && (<div data-testid="agent" style={{ padding: "0 6px 6px" }}>
      {brain && <div data-testid="agent-brain" style={{ color: brain.ok ? "#2b8a3e" : "#c92a2a", marginBottom: 4 }}>{brain.text}</div>}
      <label style={{ color: "#555" }}><input type="checkbox" checked={withShot} onChange={(e) => setWithShot(e.target.checked)} /> Include a screenshot of the visible page</label>
      <div data-testid="agent-status" style={{ color: "#555", marginTop: 4 }}>{agentStatus || "Hold to talk and say a command, or type one and click Ask. The agent reads this page only when you ask, and shows its plan before adding anything."}</div>
      {plan && (<div data-testid="agent-plan" style={{ marginTop: 6, padding: 6, border: "1px solid #b2f2bb", background: "#ebfbee" }}>
        <div style={{ marginBottom: 4 }}>{plan.summary}</div>
        <ul style={{ margin: "0 0 6px 18px", padding: 0 }}>{plan.actions.map((a, i) => <li key={i}>{describe(a)}</li>)}</ul>
        <div style={{ display: "flex", gap: 6 }}>
          <button data-testid="agent-approve" onClick={runPlan}>Add to board</button>
          <button onClick={() => { setPlan(null); setAgentStatus("Cancelled. Nothing was added."); }}>Cancel</button>
        </div>
      </div>)}
    </div>)}
    {intent === "chart" && (<div data-testid="chart" style={{ padding: "0 6px 6px" }}>
      <select data-testid="chart-kind" value={chartKind} onChange={(e) => setChartKind(e.target.value as ChartKind)} style={{ marginBottom: 4 }}>
        <option value="bar">Bar chart</option><option value="line">Line chart (x-y)</option><option value="scatter">Scatter plot (x-y)</option></select>
      <textarea data-testid="chart-table" value={table} onChange={(e) => setTable(e.target.value)} rows={5} style={{ width: "100%", boxSizing: "border-box", font: "12px ui-monospace, monospace" }}
        placeholder={"Paste a table copied from the page, or type one:\nJan\t120\nFeb\t95\nMar\t140"} />
      <div data-testid="chart-status" style={{ color: "#555" }}>{chartMsg || "One row per line: label, then a number. Tabs, commas or semicolons work."}</div>
    </div>)}
    {selChart && (<div data-testid="chart-edit" style={{ padding: 6, margin: "0 6px 6px", border: "1px solid #a5d8ff", background: "#e7f5ff" }}>
      <b>Edit chart data</b>
      <input data-testid="chart-edit-title" value={editTitle} onChange={(e) => setEditTitle(e.target.value)} placeholder="Title" style={{ width: "100%", boxSizing: "border-box", margin: "4px 0" }} />
      <textarea data-testid="chart-edit-table" value={editTable} onChange={(e) => setEditTable(e.target.value)} rows={5} style={{ width: "100%", boxSizing: "border-box", font: "12px ui-monospace, monospace" }} />
      <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
        <button data-testid="chart-redraw" onClick={redrawChart}>Redraw chart</button>
        <span style={{ flex: 1, color: "#555" }}>{editMsg}</span>
      </div>
    </div>)}
    <div style={{ flex: 1, position: "relative", overflow: "hidden" }}><Excalidraw
      // Excalidraw 0.18 (npm) passes the board's API to excalidrawAPI; newer Excalidraw (the team build,
      // from upstream master) renamed it onExcalidrawAPI. Passing both works with either version.
      excalidrawAPI={(a: any) => { api.current = a; if (a) setApiReady(true); }}
      {...({ onExcalidrawAPI: (a: any) => { if (a) { api.current = a; setApiReady(true); } } } as any)}
      onChange={onBoardChange} />
      {wmOn && <BoardWatermark view={wmView} />}</div>
  </div>);
}
createRoot(document.getElementById("root")!).render(<App />);
