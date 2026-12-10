// Chart notes: turn a pasted table into a bar chart drawn with plain Excalidraw shapes.
// Pure functions only (no Excalidraw import), so they can be tested on their own.
// The idea of keeping a chart's data so it can be edited and redrawn comes from
// Ishmam Haque's "Editable charts" work on Excalidraw (issue #12977).

export type ChartData = { title: string; labels: string[]; values: number[] };
export type ParseResult = { ok: true; data: ChartData } | { ok: false; error: string };

export const MAX_BARS = 24;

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
export function parseTable(text: string, title = ""): ParseResult {
  const rows = text.split(/\r?\n/).map((l) => l.trimEnd()).filter((l) => l.trim()).map((l) => splitRow(l).map((c) => c.trim()));
  if (!rows.length) return { ok: false, error: "Paste a table: one row per line, label then number." };

  const width = Math.max(...rows.map((r) => r.length));
  let valueCol = -1;
  for (let c = 0; c < width && valueCol < 0; c++) {
    const nums = rows.filter((r) => r[c] !== undefined && parseNumber(r[c]) !== null).length;
    if (nums >= Math.max(1, rows.length - 1)) valueCol = c; // allow one header row
  }
  if (valueCol < 0) return { ok: false, error: "Couldn't find a column of numbers. Use: label, number on each line." };
  const labelCol = valueCol === 0 ? -1 : 0;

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

// Turns chart data back into editable text, for the Edit chart box.
export function toTableText(d: ChartData): string {
  return d.labels.map((l, i) => `${l}\t${d.values[i]}`).join("\n");
}

function fmt(n: number): string {
  const abs = Math.abs(n);
  if (abs >= 1e9) return (n / 1e9).toFixed(1).replace(/\.0$/, "") + "B";
  if (abs >= 1e6) return (n / 1e6).toFixed(1).replace(/\.0$/, "") + "M";
  if (abs >= 1e4) return (n / 1e3).toFixed(1).replace(/\.0$/, "") + "k";
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100);
}

export const CHART = { width: 320, plotHeight: 160, barGap: 8, colors: ["#4dabf7", "#ff8787"] };

// Excalidraw element skeletons for a bar chart with its top-left corner at (x, y).
// Negative values are drawn below a zero line instead of being clamped to zero.
export function chartSkeletons(d: ChartData, x: number, y: number): any[] {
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
