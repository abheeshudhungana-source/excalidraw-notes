// Chart notes: turn a pasted table into a bar, line or scatter (x-y) chart drawn with plain Excalidraw shapes.
// Pure functions only (no Excalidraw import), so they can be tested on their own.
// The idea of keeping a chart's data so it can be edited and redrawn comes from
// Ishmam Haque's "Editable charts" work on Excalidraw (issue #12977).

export type ChartKind = "bar" | "line" | "scatter";
// labels are what's written along the x axis; values are the y values.
// For x-y charts with a numeric x column, xs holds the x values (labels are their text).
export type ChartData = {
  title: string; labels: string[]; values: number[];
  kind?: ChartKind; xs?: number[]; xLabel?: string; yLabel?: string;
};
export type ParseResult = { ok: true; data: ChartData } | { ok: false; error: string };

export const MAX_BARS = 24;
export const MAX_POINTS = 200;

// Copying a table from a web page gives tab-separated rows; CSV and semicolons also work.
function splitRow(line: string): string[] {
  if (line.includes("\t")) return line.split("\t");
  if (line.includes(";")) return line.split(";");
  return splitCsv(line);
}

function splitCsv(line: string): string[] {
  const cells: string[] = [];
  let cur = "", quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (quoted && line[i + 1] === '"') { cur += '"'; i++; } else quoted = !quoted;
    } else if (ch === "," && !quoted) { cells.push(cur); cur = ""; }
    else cur += ch;
  }
  cells.push(cur);
  return cells;
}

// Reads "1,234.5", "1.234,5", "1 234", "-12%", "$40", "(30)" as numbers. Returns null if it isn't one.
export function parseNumber(raw: string): number | null {
  let s = raw.trim().replace(/[\s  ]/g, "").replace(/^[$€£¥]|[$€£¥%]$/g, "");
  let negative = false;
  if (/^\(.*\)$/.test(s)) { negative = true; s = s.slice(1, -1); }
  if (s.startsWith("−")) s = "-" + s.slice(1); // Unicode minus
  if (!/^[-+]?[\d.,]+$/.test(s) || !/\d/.test(s)) return null;
  const lastDot = s.lastIndexOf("."), lastComma = s.lastIndexOf(",");
  if (lastDot >= 0 && lastComma >= 0) {
    // Whichever separator comes last is the decimal point.
    s = lastComma > lastDot ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  } else if (lastComma >= 0) {
    const parts = s.split(",");
    // "1,234" or "1,234,567" are thousands; "1,5" or "12,25" are decimals.
    const thousands = parts.length > 2 || (parts[1].length === 3 && parts[0].replace(/^[-+]/, "").length <= 3);
    s = thousands ? parts.join("") : parts.join(".");
  } else if (lastDot >= 0 && s.split(".").length > 2) {
    s = s.replace(/\./g, ""); // "1.234.567"
  }
  const n = Number(s);
  if (!Number.isFinite(n)) return null;
  return negative ? -n : n;
}

// Uses the first column as labels and the first column holding numbers as values.
export function parseTable(text: string, title = "", kind: ChartKind = "bar"): ParseResult {
  const rows = text.split(/\r?\n/).map((l) => l.trimEnd()).filter((l) => l.trim()).map((l) => splitRow(l).map((c) => c.trim()));
  if (!rows.length) return { ok: false, error: "Paste a table: one row per line, label then number." };

  if (kind !== "bar") return parseXY(rows, title, kind);
  const cols = numericCols(rows); // allows one header row
  if (!cols.length) return { ok: false, error: "Couldn't find a column of numbers. Use: label, number on each line." };
  // "2020  10": when the first column is numbers too (years, IDs), it's the labels, not the values.
  const labelCol = cols[0] === 0 ? (cols.length >= 2 ? 0 : -1) : 0;
  const valueCol = cols[0] === 0 && cols.length >= 2 ? cols[1] : cols[0];

  let body = rows;
  let header: string[] | null = null;
  if (parseNumber(rows[0][valueCol] ?? "") === null) { header = rows[0]; body = rows.slice(1); }

  const labels: string[] = [], values: number[] = [];
  for (const r of body) {
    const v = parseNumber(r[valueCol] ?? "");
    if (v === null) continue; // skip notes or blank rows inside the table
    labels.push(labelCol >= 0 ? (r[labelCol] || `Row ${labels.length + 1}`) : `${labels.length + 1}`);
    values.push(v);
  }
  if (!values.length) return { ok: false, error: "The table has no numbers to chart." };
  if (values.length > MAX_BARS) return { ok: false, error: `Charts are limited to ${MAX_BARS} bars. Paste fewer rows.` };

  const autoTitle = header ? header[valueCol] || "" : "";
  return { ok: true, data: { title: title.trim() || autoTitle, labels, values } };
}

// x-y charts: x is the first column of numbers, y the next one. If only one column has numbers,
// the first column is used as category labels along the x axis (for example months).
function numericCols(rows: string[][]): number[] {
  const width = Math.max(...rows.map((r) => r.length));
  const cols: number[] = [];
  for (let c = 0; c < width; c++) {
    const nums = rows.filter((r) => r[c] !== undefined && parseNumber(r[c]) !== null).length;
    if (nums >= Math.max(1, rows.length - 1)) cols.push(c);
  }
  return cols;
}

function parseXY(rows: string[][], title: string, kind: ChartKind): ParseResult {
  const cols = numericCols(rows);
  if (!cols.length) return { ok: false, error: "Couldn't find a column of numbers. Use: x, y on each line." };
  const numericX = cols.length >= 2;
  const xCol = numericX ? cols[0] : (cols[0] === 0 ? -1 : 0);
  const yCol = numericX ? cols[1] : cols[0];

  let body = rows;
  let header: string[] | null = null;
  if (parseNumber(rows[0][yCol] ?? "") === null) { header = rows[0]; body = rows.slice(1); }

  const labels: string[] = [], values: number[] = [], xs: number[] = [];
  for (const r of body) {
    const y = parseNumber(r[yCol] ?? "");
    if (y === null) continue;
    if (numericX) {
      const x = parseNumber(r[xCol] ?? "");
      if (x === null) continue;
      xs.push(x); labels.push(fmt(x));
    } else {
      labels.push(xCol >= 0 ? (r[xCol] || `${labels.length + 1}`) : `${labels.length + 1}`);
    }
    values.push(y);
  }
  if (values.length < 2) return { ok: false, error: "An x-y chart needs at least 2 rows of numbers." };
  if (values.length > MAX_POINTS) return { ok: false, error: `Charts are limited to ${MAX_POINTS} points. Paste fewer rows.` };

  const data: ChartData = { title: title.trim(), labels, values, kind };
  if (numericX) data.xs = xs;
  if (header) {
    if (xCol >= 0 && header[xCol]) data.xLabel = header[xCol];
    if (header[yCol]) data.yLabel = header[yCol];
  }
  return { ok: true, data };
}

// Turns chart data back into editable text, for the Edit chart box.
export function toTableText(d: ChartData): string {
  const kind = d.kind || "bar";
  const lines = d.labels.map((l, i) => `${kind !== "bar" && d.xs ? d.xs[i] : l}\t${d.values[i]}`);
  if (kind !== "bar" && (d.xLabel || d.yLabel)) lines.unshift(`${d.xLabel || "x"}\t${d.yLabel || "y"}`);
  return lines.join("\n");
}

function fmt(n: number): string {
  const abs = Math.abs(n);
  if (abs >= 1e9) return (n / 1e9).toFixed(1).replace(/\.0$/, "") + "B";
  if (abs >= 1e6) return (n / 1e6).toFixed(1).replace(/\.0$/, "") + "M";
  if (abs >= 1e4) return (n / 1e3).toFixed(1).replace(/\.0$/, "") + "k";
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100);
}

export const CHART = { width: 320, plotHeight: 160, barGap: 8, colors: ["#4dabf7", "#ff8787"] };

// Excalidraw element skeletons for a chart with its top-left corner at (x, y).
export function chartSkeletons(d: ChartData, x: number, y: number): any[] {
  return (d.kind || "bar") === "bar" ? barSkeletons(d, x, y) : xySkeletons(d, x, y);
}

// Bar chart. Negative values are drawn below a zero line instead of being clamped to zero.
function barSkeletons(d: ChartData, x: number, y: number): any[] {
  const out: any[] = [];
  let top = y;
  if (d.title) { out.push({ type: "text", x, y: top, text: d.title, fontSize: 18 }); top += 30; }

  const max = Math.max(0, ...d.values), min = Math.min(0, ...d.values);
  const span = max - min || 1;
  const zeroY = top + (max / span) * CHART.plotHeight;
  const n = d.values.length;
  const barW = Math.max(6, (CHART.width - CHART.barGap * (n + 1)) / n);

  d.values.forEach((v, i) => {
    const h = Math.max(1, (Math.abs(v) / span) * CHART.plotHeight);
    const bx = x + CHART.barGap + i * (barW + CHART.barGap);
    const by = v >= 0 ? zeroY - h : zeroY;
    out.push({ type: "rectangle", x: bx, y: by, width: barW, height: h, backgroundColor: CHART.colors[v < 0 ? 1 : 0], fillStyle: "solid", strokeColor: "#1e1e1e" });
    const vy = v >= 0 ? by - 16 : by + h + 2;
    out.push({ type: "text", x: bx, y: vy, text: fmt(v), fontSize: 11 });
  });

  // Zero line
  out.push({ type: "line", x, y: zeroY, points: [[0, 0], [CHART.width, 0]], strokeColor: "#868e96" });

  // Labels under the plot, shortened so they don't collide
  const labelY = top + CHART.plotHeight + (min < 0 ? 20 : 6); // leave room for values under negative bars
  const maxChars = Math.max(3, Math.floor((barW + CHART.barGap) / 7));
  d.labels.forEach((l, i) => {
    const bx = x + CHART.barGap + i * (barW + CHART.barGap);
    const text = l.length > maxChars ? l.slice(0, maxChars - 1) + "…" : l;
    out.push({ type: "text", x: bx, y: labelY, text, fontSize: 11 });
  });
  return out;
}

// Line or scatter chart with axes, a few tick values and optional axis names.
function xySkeletons(d: ChartData, x: number, y: number): any[] {
  const out: any[] = [];
  let top = y;
  if (d.title) { out.push({ type: "text", x, y: top, text: d.title, fontSize: 18 }); top += 30; }
  if (d.yLabel) { out.push({ type: "text", x, y: top, text: d.yLabel, fontSize: 11 }); top += 18; }

  const left = x + 44; // room for y tick values
  const w = CHART.width - 44, h = CHART.plotHeight;
  const xsRaw = d.xs ?? d.values.map((_, i) => i);
  const pad = (lo: number, hi: number) => (hi === lo ? [lo - 1, hi + 1] : [lo - (hi - lo) * 0.05, hi + (hi - lo) * 0.05]);
  const [y0, y1] = pad(Math.min(...d.values), Math.max(...d.values));
  const [x0, x1] = d.xs ? pad(Math.min(...xsRaw), Math.max(...xsRaw)) : [-0.5, xsRaw.length - 0.5];
  const px = (v: number) => left + ((v - x0) / (x1 - x0)) * w;
  const py = (v: number) => top + h - ((v - y0) / (y1 - y0)) * h;

  // Axes
  out.push({ type: "line", x: left, y: top, points: [[0, 0], [0, h], [w, h]], strokeColor: "#868e96" });
  // Y ticks: bottom, middle, top
  for (const v of [y0, (y0 + y1) / 2, y1]) out.push({ type: "text", x, y: py(v) - 7, text: fmt(Math.round(v * 100) / 100), fontSize: 10 });
  // X ticks: first, middle, last point
  const n = d.values.length;
  const tickIdx = Array.from(new Set([0, Math.floor((n - 1) / 2), n - 1]));
  for (const i of tickIdx) out.push({ type: "text", x: px(xsRaw[i]) - 10, y: top + h + 4, text: d.labels[i].slice(0, 10), fontSize: 10 });
  if (d.xLabel) out.push({ type: "text", x: left + w / 2 - 20, y: top + h + 20, text: d.xLabel, fontSize: 11 });

  // Points, sorted by x so a line doesn't zig-zag back and forth
  const pts = xsRaw.map((xv, i) => [px(xv), py(d.values[i])]).sort((a, b) => a[0] - b[0]);
  if (d.kind === "line") {
    const [sx, sy] = pts[0];
    out.push({ type: "line", x: sx, y: sy, points: pts.map(([a, b]) => [a - sx, b - sy]), strokeColor: CHART.colors[0], strokeWidth: 2 });
  }
  if (d.kind === "scatter" || pts.length <= 30) {
    const r = d.kind === "scatter" ? 4 : 3;
    for (const [a, b] of pts) out.push({ type: "ellipse", x: a - r, y: b - r, width: r * 2, height: r * 2, backgroundColor: CHART.colors[0], fillStyle: "solid", strokeColor: CHART.colors[0] });
  }
  return out;
}
