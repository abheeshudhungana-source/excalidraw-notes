import React, { useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { Excalidraw, convertToExcalidrawElements, CaptureUpdateAction } from "@excalidraw/excalidraw";
import "@excalidraw/excalidraw/index.css";
(window as any).EXCALIDRAW_ASSET_PATH = "/";
type Intent = "note" | "sticky" | "heading" | "quote";
const GAP = 24;
function App() {
  const api = useRef<any>(null);
  const [intent, setIntent] = useState<Intent>("note");
  const [text, setText] = useState("");
  const cursor = useRef({ x: 40, y: 40, colX: 40 });
  const addNote = (t: string, it: Intent, source = { url: location.href, title: document.title }) => {
    const a = api.current; if (!a || !t.trim()) return;
    const c = cursor.current;
    if (it === "heading" && a.getSceneElements().length) { c.colX += 360; c.x = c.colX; c.y = 40; }
    const base = { x: c.x, y: c.y, link: source.url, customData: { intent: it, source, createdAt: Date.now() } } as any;
    const skel: any[] = it === "sticky"
      ? [{ type: "rectangle", ...base, width: 300, height: 90, backgroundColor: "#ffec99", fillStyle: "solid", label: { text: t } }]
      : it === "heading" ? [{ type: "text", ...base, text: t, fontSize: 32 }]
      : it === "quote" ? [{ type: "text", ...base, text: "“" + t + "”", fontSize: 16, strokeColor: "#1971c2" }]
      : [{ type: "text", ...base, text: t, fontSize: 20 }];
    const els = convertToExcalidrawElements(skel);
    const bottom = Math.max(...els.map((e: any) => e.y + e.height));
    c.y = bottom + GAP;
    a.updateScene({ elements: [...a.getSceneElements(), ...els], captureUpdate: CaptureUpdateAction.IMMEDIATELY });
    return els.map((e: any) => e.id);
  };
  (window as any).__notes = { addNote, api: () => api.current, speech: "webkitSpeechRecognition" in window || "SpeechRecognition" in window };
  return (<div style={{ height: "100%", display: "flex", flexDirection: "column" }}>
    <div style={{ display: "flex", gap: 6, padding: 6 }}>
      <select data-testid="intent" value={intent} onChange={e => setIntent(e.target.value as Intent)}>
        <option value="note">Note</option><option value="sticky">Sticky</option><option value="heading">Heading</option><option value="quote">Quote</option></select>
      <input data-testid="text" style={{ flex: 1 }} value={text} onChange={e => setText(e.target.value)} placeholder="Say or type a note" />
      <button data-testid="add" onClick={() => { addNote(text, intent); setText(""); }}>Add</button>
    </div>
    <div style={{ flex: 1 }}><Excalidraw excalidrawAPI={(a) => (api.current = a)} /></div>
  </div>);
}
createRoot(document.getElementById("root")!).render(<App />);
