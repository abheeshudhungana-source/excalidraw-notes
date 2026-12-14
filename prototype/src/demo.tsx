import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { Excalidraw, convertToExcalidrawElements, CaptureUpdateAction } from "@excalidraw/excalidraw";
import "@excalidraw/excalidraw/index.css";
import "./demo.css";
(window as any).EXCALIDRAW_ASSET_PATH = new URL("./", location.href).href;

type Intent = "note" | "sticky" | "heading" | "quote";
const PAGE = { url: "https://learn.example.org/spaced-repetition", title: "Why spaced repetition beats cramming" };
const STORE = "xnotes:" + PAGE.url;
const SIM = new URLSearchParams(location.search).has("sim");
const SR: any = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
const wrap = (t: string, n: number) => t.split(/\s+/).reduce<string[]>((ls, w) => { const l = ls[ls.length - 1]; if (l !== undefined && (l + " " + w).length <= n) ls[ls.length - 1] = l + " " + w; else ls.push(w); return ls; }, []).join("\n");

function Panel() {
  const api = useRef<any>(null);
  const [intent, setIntent] = useState<Intent>("note");
  const [listening, setListening] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);
  const [quote, setQuote] = useState<string | null>(null);
  const [count, setCount] = useState(0);
  const [draw, setDraw] = useState(false);
  const cursor = useRef(110);
  const rec = useRef<any>(null);
  const notes = useRef<{ intent: Intent; text: string; quote?: string }[]>([]);

  const place = async () => {
    await Promise.all(["17px Excalifont", "28px Excalifont"].map(f => document.fonts.load(f))).catch(() => {});
    const a = api.current; const text = (draft || "").trim(); if (!a || (!text && !quote)) return;
    const it: Intent = quote ? "quote" : intent; const x = 30; let y = cursor.current;
    const meta = { intent: it, source: { ...PAGE, highlighted: quote || undefined }, createdAt: Date.now() };
    const common = { link: PAGE.url, customData: meta } as any; const skel: any[] = [];
    if (it === "heading") { if (notes.current.length) y += 24; skel.push({ type: "text", x, y, text: wrap(text, 24), fontSize: 28, ...common }); }
    else if (it === "sticky") skel.push({ type: "rectangle", x, y, width: 340, height: 30 + 26 * wrap(text, 30).split("\n").length, backgroundColor: "#ffec99", fillStyle: "solid", roundness: { type: 3 }, ...common, label: { text: wrap(text, 30), fontSize: 18 } });
    else if (it === "quote") {
      skel.push({ type: "text", x, y, text: "“" + wrap(quote!, 36) + "”", fontSize: 17, strokeColor: "#1971c2", ...common });
      if (text) skel.push({ type: "text", x: x + 16, y: y + 30 + 22 * wrap(quote!, 36).split("\n").length, text: "→ " + wrap(text, 34), fontSize: 17, ...common });
    } else skel.push({ type: "text", x, y, text: wrap(text, 34), fontSize: 19, ...common });
    const els = convertToExcalidrawElements(skel).map((e: any) => (e.containerId ? { ...e, link: PAGE.url, customData: meta } : e));
    cursor.current = Math.max(...els.map((e: any) => e.y + e.height)) + 24;
    a.updateScene({ elements: [...a.getSceneElements(), ...els], captureUpdate: CaptureUpdateAction.IMMEDIATELY });
    { const st = a.getAppState(); const z = st.zoom.value; const bottom = cursor.current; const visBottom = -st.scrollY + st.height / z - 90;
      if (bottom > visBottom) a.updateScene({ appState: { scrollY: st.scrollY - (bottom - visBottom) }, captureUpdate: CaptureUpdateAction.NEVER }); }
    notes.current.push({ intent: it, text, quote: quote || undefined }); setCount(notes.current.length);
    localStorage.setItem(STORE, JSON.stringify({ elements: a.getSceneElements(), notes: notes.current, cursor: cursor.current }));
    setDraft(null); setQuote(null); if (it === "quote") setIntent("note");
  };
  // hold-to-talk
  const start = () => {
    setListening(true); setDraft("");
    if (SIM || !SR) return; const r = new SR(); r.interimResults = true; r.continuous = true; r.lang = "en-US";
    r.onresult = (e: any) => setDraft(Array.from(e.results).map((x: any) => x[0].transcript).join(" "));
    r.onerror = () => {}; r.start(); rec.current = r;
  };
  const stop = () => { setListening(false); rec.current?.stop(); rec.current = null; };
  useEffect(() => {
    (window as any).__demo = {
      say: async (t: string, ms = 45) => { start(); for (let i = 1; i <= t.length; i++) { setDraft(t.slice(0, i)); await new Promise(r => setTimeout(r, ms)); } stop(); },
      place, setIntent, setQuote, api: () => api.current, notes: () => notes.current,
    };
  });
  useEffect(() => { const onQ = (e: any) => { setQuote(e.detail); setIntent("quote"); setDraft(""); }; window.addEventListener("xnotes-quote", onQ); return () => window.removeEventListener("xnotes-quote", onQ); }, []);
  const exportMd = () => {
    const md = [`# Notes: ${PAGE.title}`, PAGE.url, "", ...notes.current.map(n => n.intent === "heading" ? `\n## ${n.text}` : n.intent === "quote" ? `> ${n.quote}\n${n.text ? "- " + n.text : ""}` : `- ${n.intent === "sticky" ? "**" + n.text + "**" : n.text}`)].join("\n");
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([md], { type: "text/markdown" })); a.download = "notes.md"; a.click();
  };
  const saved = (() => { try { return JSON.parse(localStorage.getItem(STORE) || "null"); } catch { return null; } })();
  if (saved && !notes.current.length && saved.notes) { notes.current = saved.notes; cursor.current = saved.cursor; }
  return (<div className="panel">
    <div className="ph"><b>Excalidraw Notes</b><small>Board for: {PAGE.title}</small></div>
    <div className="ctl">
      <select data-testid="intent" value={quote ? "quote" : intent} onChange={e => setIntent(e.target.value as Intent)}>
        <option value="note">Note</option><option value="sticky">Sticky</option><option value="heading">Heading</option><option value="quote">Quote</option></select>
      <button className={"mic" + (listening ? " on" : "")} data-testid="mic" onMouseDown={start} onMouseUp={stop} onMouseLeave={() => listening && stop()}>{listening ? "Listening… release to stop" : "🎙 Hold to talk"}</button>
    </div>
    {(draft !== null || quote) && !listening ? (<div className="prev" data-testid="preview">
      {quote && <div className="q">“{quote}”</div>}
      <textarea value={draft || ""} placeholder={quote ? "Add a comment (optional)" : "Transcript"} onChange={e => setDraft(e.target.value)} />
      <div className="row"><button onClick={() => { setDraft(null); setQuote(null); }}>Discard</button><button className="go" data-testid="place" onClick={place}>Place on board</button></div>
    </div>) : listening ? (<div className="prev"><textarea readOnly value={draft || ""} placeholder="Listening…" /></div>)
      : <div className="hint">{SR || SIM ? "Hold the button and speak, or highlight text on the page to quote it." : "Speech recognition isn't available in this browser. Type into the preview instead."}</div>}
    <div className={"board" + (draw ? "" : " notools")}><Excalidraw initialData={{ elements: saved?.elements || [], appState: { viewBackgroundColor: "#ffffff" }, scrollToContent: true }} excalidrawAPI={a => (api.current = a)} {...({ onExcalidrawAPI: (a: any) => { if (a) api.current = a; } } as any)} onChange={(els: readonly any[]) => { const n = els.filter(e => !e.isDeleted && e.customData?.intent && !e.containerId && !String(e.text || "").startsWith("\u2192 ")).length; setCount(c => (c === n ? c : n)); }}
      UIOptions={{ canvasActions: { changeViewBackgroundColor: false, loadScene: false, saveToActiveFile: false, toggleTheme: false } }} /></div>
    <div className="foot"><span data-testid="count">{count} note{count === 1 ? "" : "s"} on this page</span><span style={{ display: "flex", gap: 6 }}><button data-testid="undo" onClick={() => { api.current?.history?.undo?.() ?? document.querySelector<HTMLElement>(".excalidraw")?.dispatchEvent(new KeyboardEvent("keydown", { key: "z", code: "KeyZ", metaKey: true, ctrlKey: true, bubbles: true })); }}>Undo</button><button data-testid="draw" onClick={() => setDraw(!draw)}>{draw ? "Hide draw tools" : "\u270F\uFE0F Draw"}</button><button onClick={exportMd}>Export Markdown</button></span></div>
  </div>);
}

function Page() {
  const [chip, setChip] = useState<{ x: number; y: number; text: string } | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const onUp = () => { const s = window.getSelection(); const t = s?.toString().trim(); if (!t || !s || !ref.current) return setChip(null); const r = s.getRangeAt(0).getBoundingClientRect(); const b = ref.current.getBoundingClientRect(); setChip({ x: r.left - b.left + ref.current.scrollLeft, y: r.bottom - b.top + ref.current.scrollTop + 6, text: t }); };
  return (<div className="page" ref={ref} onMouseUp={onUp}>
    {chip && <button className="chip" data-testid="quote-chip" style={{ left: chip.x, top: chip.y }} onMouseDown={e => e.preventDefault()} onClick={() => { window.dispatchEvent(new CustomEvent("xnotes-quote", { detail: chip.text })); setChip(null); window.getSelection()?.removeAllRanges(); }}>Quote on board</button>}
    <article>
      <h1>Why spaced repetition beats cramming</h1><div className="meta">Study skills · 6 min read</div>
      <p>Most students review the night before a test. It feels productive, because the material is fresh and familiar. But familiarity is not the same as memory, and a week later most of it is gone.</p>
      <h2>The forgetting curve</h2>
      <p data-testid="p-curve">Memory fades fastest right after you learn something. Each time you successfully recall it, the fade slows down, so the gap before the next review can grow longer.</p>
      <p>That is the whole idea behind spaced repetition: review just before you would forget, then wait a little longer next time. One day, then three, then a week, then a month.</p>
      <h2>Why recall matters more than rereading</h2>
      <p>Rereading your notes is passive. Trying to answer a question from memory is active, and the effort is what strengthens the memory. Flashcards work because they force recall, not because they are cards.</p>
      <h2>Putting it into practice</h2>
      <p>Pick one subject, write ten questions, and schedule four short reviews over the next two weeks. Track which questions you miss, and give those a shorter gap.</p>
    </article>
  </div>);
}

function App() {
  return (<div className="win">
    <div className="tabs"><div className="dots"><i /><i /><i /></div><div className="tab">{PAGE.title}</div><div className="tab off">New Tab</div></div>
    <div className="bar"><span>← → ↻</span><div className="url">{PAGE.url}</div><div className="ext" title="Excalidraw Notes">EN</div></div>
    <div className="body"><Page /><Panel /></div>
    <div className="cap" id="cap" />
  </div>);
}
createRoot(document.getElementById("root")!).render(<App />);
