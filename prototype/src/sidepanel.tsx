import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { Excalidraw, convertToExcalidrawElements, CaptureUpdateAction } from "@excalidraw/excalidraw";
import "@excalidraw/excalidraw/index.css";
(window as any).EXCALIDRAW_ASSET_PATH = "/";

const chromeApi: any = (globalThis as any).chrome;
const SELF = chromeApi?.runtime?.getURL ? chromeApi.runtime.getURL("") : "chrome-extension://";
type Intent = "note" | "sticky" | "heading" | "quote";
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
function useHoldToTalk(onText: (t: string) => void) {
  const [status, setStatus] = useState("Mic not tested yet");
  const rec = useRef<any>(null);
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
      onText(text.trim());
    };
    r.onerror = (ev: any) => { log("speech error:", ev.error, ev.message || ""); setStatus(`Speech error: ${ev.error}${ev.message ? " (" + ev.message + ")" : ""}`); };
    r.onend = () => { log("speech: ended"); setStatus((s) => (s.startsWith("Speech error") ? s : "Mic works. Check the text, then click Add.")); };
    rec.current = r;
    try { r.start(); } catch (e: any) { log("speech start threw:", e.message); setStatus("Speech start failed: " + e.message); }
  };
  const stop = () => { try { rec.current?.stop(); } catch {} };
  return { status, start, stop };
}

function App() {
  const api = useRef<any>(null);
  const page = useActivePage();
  const [intent, setIntent] = useState<Intent>("note");
  const [text, setText] = useState("");
  const cursor = useRef({ x: 40, y: 40, colX: 40 });
  const talk = useHoldToTalk((t) => setText(t));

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
  (window as any).__notes = { addNote, api: () => api.current, page: () => page, speech: "webkitSpeechRecognition" in window || "SpeechRecognition" in window };

  const openPermission = () => chromeApi?.tabs?.create({ url: chromeApi.runtime.getURL("permission.html") });

  return (<div style={{ height: "100%", display: "flex", flexDirection: "column", font: "13px system-ui, sans-serif" }}>
    <div data-testid="page" title={page?.url} style={{ padding: "6px 8px", background: "#f1f3f5", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
      Notes for: <b data-testid="page-title">{page ? page.title : "open a web page"}</b>
    </div>
    <div style={{ display: "flex", gap: 6, padding: 6 }}>
      <select data-testid="intent" value={intent} onChange={(e) => setIntent(e.target.value as Intent)}>
        <option value="note">Note</option><option value="sticky">Sticky</option><option value="heading">Heading</option><option value="quote">Quote</option></select>
      <input data-testid="text" style={{ flex: 1 }} value={text} onChange={(e) => setText(e.target.value)} placeholder="Say or type a note" />
      <button data-testid="add" onClick={() => { addNote(text, intent); setText(""); }}>Add</button>
    </div>
    <div style={{ display: "flex", gap: 6, padding: "0 6px 6px", alignItems: "center" }}>
      <button data-testid="talk" style={{ padding: "4px 10px" }}
        onPointerDown={(e) => { e.preventDefault(); talk.start(); }} onPointerUp={talk.stop} onPointerLeave={talk.stop}>🎤 Hold to talk</button>
      <span data-testid="mic-status" style={{ flex: 1, color: "#555" }}>{talk.status}</span>
      <button onClick={openPermission} title="Grant microphone access once">Mic permission</button>
    </div>
    <div style={{ flex: 1 }}><Excalidraw excalidrawAPI={(a) => (api.current = a)} /></div>
  </div>);
}
createRoot(document.getElementById("root")!).render(<App />);
