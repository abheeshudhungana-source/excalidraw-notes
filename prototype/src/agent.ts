// Helpers for the voice agent: reading the current page and turning the agent's plan into board items.

export type AgentAction =
  | { type: "note"; intent: "note" | "sticky" | "heading" | "quote"; text: string }
  | { type: "chart"; kind: "bar" | "line" | "scatter"; title: string; xLabel: string; yLabel: string; points: { x: number | string; y: number }[] }
  | { type: "illustrate"; prompt: string };

export type PageSnapshot = {
  page: { url: string; title: string; text: string; tables: { caption: string; rows: string[][] }[] };
  screenshot?: string;
  note?: string; // something the user should know, e.g. the screenshot wasn't allowed
};

// Runs inside the web page (injected by chrome.scripting). Must not use anything from outside this function.
export function extractPageContent() {
  const clean = (s: string) => s.replace(/\s+/g, " ").trim();
  const tables = Array.from(document.querySelectorAll("table")).slice(0, 10).map((t) => ({
    caption: clean((t as HTMLTableElement).caption?.innerText || t.getAttribute("aria-label") || ""),
    rows: Array.from((t as HTMLTableElement).rows).slice(0, 200).map((r) => Array.from(r.cells).slice(0, 20).map((c) => clean((c as HTMLElement).innerText || ""))),
  })).filter((t) => t.rows.length);
  // ARIA grids (some spreadsheet-style web apps) when there are no real tables
  if (!tables.length) {
    for (const g of Array.from(document.querySelectorAll('[role="grid"], [role="table"]')).slice(0, 5)) {
      const rows = Array.from(g.querySelectorAll('[role="row"]')).slice(0, 200).map((r) =>
        Array.from(r.querySelectorAll('[role="gridcell"], [role="cell"], [role="columnheader"], [role="rowheader"]')).slice(0, 20).map((c) => clean((c as HTMLElement).innerText || "")));
      if (rows.length) tables.push({ caption: clean(g.getAttribute("aria-label") || ""), rows });
    }
  }
  return {
    title: document.title,
    url: location.href,
    text: (document.body?.innerText || "").slice(0, 30000),
    tables,
  };
}

// Reads the page in the given tab, plus a screenshot of the visible part if asked.
export async function readPage(chrome: any, tabId: number, url: string, withScreenshot: boolean): Promise<PageSnapshot> {
  let content: any;
  try {
    const [res] = await chrome.scripting.executeScript({ target: { tabId }, func: extractPageContent });
    content = res?.result;
  } catch (e: any) {
    throw new Error(/cannot access|cannot be scripted|chrome:\/\/|webstore/i.test(String(e?.message))
      ? "Chrome doesn't let extensions read this page (browser pages and the Web Store are off-limits)."
      : "Couldn't read this page. Make sure you allowed Excalidraw Notes to read this site, then try again.");
  }
  if (!content) throw new Error("Couldn't read this page.");
  const snap: PageSnapshot = { page: { url: content.url || url, title: content.title || "", text: content.text || "", tables: content.tables || [] } };

  if (withScreenshot) {
    try {
      const tab = await chrome.tabs.get(tabId);
      snap.screenshot = await chrome.tabs.captureVisibleTab(tab.windowId, { format: "jpeg", quality: 70 });
    } catch (e: any) {
      snap.note = "(No screenshot: Chrome didn't allow one for this page, so the agent used the page's text and tables.)";
    }
  }
  return snap;
}

// The agent sends chart data as points; the chart code reads tab-separated text, so it gets the same checks as pasted tables.
export function toTableTextFromPoints(a: Extract<AgentAction, { type: "chart" }>): string {
  const rows = a.points.map((p) => `${String(p.x).replace(/[\t\n;,]/g, " ")}\t${p.y}`);
  // A header row carries the axis names. Bar charts only get one when there's a value name,
  // because the chart would otherwise use a made-up header as its title.
  if (a.kind === "bar" && !a.yLabel) return rows.join("\n");
  return [`${a.xLabel || (a.kind === "bar" ? "Label" : "x")}\t${a.yLabel || "y"}`, ...rows].join("\n");
}
