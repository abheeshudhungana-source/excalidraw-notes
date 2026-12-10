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

console.log(`\n${passed} tests passed`);
