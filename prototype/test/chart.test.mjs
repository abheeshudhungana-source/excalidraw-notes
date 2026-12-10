// Tests for chart notes. Runs on Node 22.18+ (built-in TypeScript type stripping):
//   node test/chart.test.mjs
import assert from "node:assert/strict";
import { parseNumber, parseTable, toTableText, chartSkeletons, CHART, MAX_BARS } from "../src/chart.ts";

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("  ok -", name); };

test("numbers in common formats", () => {
  const cases = { "12": 12, "-3.5": -3.5, "1,234": 1234, "1,234,567": 1234567, "1.234.567": 1234567, "1,5": 1.5,
    "12,25": 12.25, "1.234,5": 1234.5, "1,234.5": 1234.5, "$40": 40, "45%": 45, "(30)": -30, "−7": -7, "1 234": 1234 };
  for (const [raw, want] of Object.entries(cases)) assert.equal(parseNumber(raw), want, raw);
  for (const raw of ["", "abc", "N/A", "-", "1e999", "12abc"]) assert.equal(parseNumber(raw), null, raw);
});

test("tab-separated table copied from a web page, with a header row", () => {
  const r = parseTable("Country\tPopulation (M)\nNepal\t30.9\nIndia\t1,428.6\nBhutan\t0.78");
  assert.equal(r.ok, true);
  assert.deepEqual(r.data, { title: "Population (M)", labels: ["Nepal", "India", "Bhutan"], values: [30.9, 1428.6, 0.78] });
});

test("CSV with quoted cells and a typed title wins over the header", () => {
  const r = parseTable('Item,Cost\n"Rent, monthly",1200\nFood,350', "My budget");
  assert.deepEqual(r.data, { title: "My budget", labels: ["Rent, monthly", "Food"], values: [1200, 350] });
});

test("semicolons and decimal commas (European format)", () => {
  const r = parseTable("Jan;0,6\nFeb;1,25\nMar;-0,4");
  assert.deepEqual(r.data.values, [0.6, 1.25, -0.4]);
  assert.equal(r.data.title, "");
});

test("a column of numbers alone gets numbered labels", () => {
  const r = parseTable("5\n8\n2");
  assert.deepEqual(r.data, { title: "", labels: ["1", "2", "3"], values: [5, 8, 2] });
});

test("value column is found even when it isn't the second", () => {
  const r = parseTable("Team\tLead\tScore\nA\tAmy\t10\nB\tBen\t14");
  assert.deepEqual(r.data, { title: "Score", labels: ["A", "B"], values: [10, 14] });
});

test("rows without a number are skipped, not charted as zero", () => {
  const r = parseTable("Q1\t10\nnote: Q2 missing\nQ3\t12");
  assert.deepEqual(r.data.labels, ["Q1", "Q3"]);
});

test("helpful errors", () => {
  assert.match(parseTable("   ").error, /Paste a table/);
  assert.match(parseTable("apples\nbananas").error, /column of numbers/);
  const tooMany = Array.from({ length: MAX_BARS + 1 }, (_, i) => `r${i}\t${i}`).join("\n");
  assert.match(parseTable(tooMany).error, /limited to 24 bars/);
});

test("edit text round-trips", () => {
  const d = { title: "T", labels: ["a", "b"], values: [1, -2.5] };
  assert.deepEqual(parseTable(toTableText(d), "T").data, d);
});

test("chart layout: bars, values, zero line, labels and title", () => {
  const d = { title: "Sales", labels: ["Jan", "Feb", "Mar"], values: [10, 20, 5] };
  const els = chartSkeletons(d, 100, 50);
  const rects = els.filter((e) => e.type === "rectangle");
  assert.equal(rects.length, 3);
  assert.equal(els.filter((e) => e.type === "line").length, 1);
  assert.equal(els.filter((e) => e.type === "text").length, 1 + 3 + 3); // title + values + labels
  // Tallest bar fills the plot; the others scale with their value
  assert.equal(Math.round(rects[1].height), CHART.plotHeight);
  assert.equal(Math.round(rects[0].height), CHART.plotHeight / 2);
  // Bars sit on the zero line and stay inside the chart width
  const zero = els.find((e) => e.type === "line").y;
  for (const r of rects) { assert.equal(Math.round(r.y + r.height), Math.round(zero)); assert.ok(r.x + r.width <= 100 + CHART.width + 0.01); }
});

test("negative values go below the zero line in another color", () => {
  const els = chartSkeletons({ title: "", labels: ["up", "down"], values: [30, -10] }, 0, 0);
  const [up, down] = els.filter((e) => e.type === "rectangle");
  const zero = els.find((e) => e.type === "line").y;
  assert.ok(up.y + up.height <= zero + 0.01);
  assert.ok(down.y >= zero - 0.01);
  assert.notEqual(up.backgroundColor, down.backgroundColor);
  assert.ok(down.height > 1, "negative bar is not drawn as zero");
});

test("all-zero data still draws without dividing by zero", () => {
  const els = chartSkeletons({ title: "", labels: ["a", "b"], values: [0, 0] }, 0, 0);
  for (const e of els) for (const k of ["x", "y", "width", "height"]) if (k in e) assert.ok(Number.isFinite(e[k]), k);
});

test("long labels are shortened", () => {
  const els = chartSkeletons({ title: "", labels: Array(12).fill("A very long category name"), values: Array(12).fill(1) }, 0, 0);
  const labels = els.filter((e) => e.type === "text" && e.text.includes("…"));
  assert.equal(labels.length, 12);
});

test("x-y: two numeric columns with a header become x and y with axis names", () => {
  const r = parseTable("Year\tPrice\n2020\t10\n2021\t12.5\n2023\t9", "Prices", "line");
  assert.deepEqual(r.data, { title: "Prices", labels: ["2020", "2021", "2023"], values: [10, 12.5, 9], kind: "line", xs: [2020, 2021, 2023], xLabel: "Year", yLabel: "Price" });
});

test("x-y: one numeric column uses the first column as categories", () => {
  const r = parseTable("Jan\t3\nFeb\t5\nMar\t4", "", "line");
  assert.deepEqual(r.data, { title: "", labels: ["Jan", "Feb", "Mar"], values: [3, 5, 4], kind: "line" });
});

test("x-y: needs 2 points and caps at the limit", () => {
  assert.match(parseTable("1\t2", "", "scatter").error, /at least 2/);
  const big = Array.from({ length: 201 }, (_, i) => `${i}\t${i * 2}`).join("\n");
  assert.match(parseTable(big, "", "scatter").error, /200 points/);
});

test("x-y: edit text round-trips, including axis names", () => {
  const d = parseTable("Year\tPrice\n2020\t10\n2021\t12.5", "P", "scatter").data;
  assert.deepEqual(parseTable(toTableText(d), "P", "scatter").data, d);
});

test("line chart layout: axes, one line through the points, dots, ticks", () => {
  const d = { title: "T", labels: ["1", "2", "3"], values: [1, 3, 2], kind: "line", xs: [1, 2, 3], xLabel: "x", yLabel: "y" };
  const els = chartSkeletons(d, 0, 0);
  const lines = els.filter((e) => e.type === "line");
  assert.equal(lines.length, 2); // axes + data line
  const data = lines[1];
  assert.equal(data.points.length, 3);
  assert.equal(els.filter((e) => e.type === "ellipse").length, 3);
  // Higher y value is drawn higher up (smaller canvas y)
  const ys = data.points.map(([, py]) => data.y + py);
  assert.ok(ys[1] < ys[0] && ys[1] < ys[2]);
  for (const e of els) for (const k of ["x", "y", "width", "height"]) if (k in e) assert.ok(Number.isFinite(e[k]), k);
});

test("scatter chart: dots only, sorted by x, all inside the plot", () => {
  const d = { title: "", labels: ["5", "1", "3"], values: [10, 20, 15], kind: "scatter", xs: [5, 1, 3] };
  const els = chartSkeletons(d, 100, 100);
  assert.equal(els.filter((e) => e.type === "line").length, 1); // axes only
  const dots = els.filter((e) => e.type === "ellipse");
  assert.equal(dots.length, 3);
  for (const dot of dots) { assert.ok(dot.x >= 100 && dot.x <= 100 + CHART.width); assert.ok(dot.y >= 100 && dot.y <= 100 + CHART.plotHeight + 40); }
});

test("old bar charts without a kind still draw as bars", () => {
  const els = chartSkeletons({ title: "", labels: ["a"], values: [1] }, 0, 0);
  assert.equal(els.filter((e) => e.type === "rectangle").length, 1);
});

test("bar: a numeric first column (years) is used as labels, not values", () => {
  const r = parseTable("2020\t10\n2021\t12\n2022\t9");
  assert.deepEqual(r.data, { title: "", labels: ["2020", "2021", "2022"], values: [10, 12, 9] });
});

console.log(`\n${passed} tests passed`);
