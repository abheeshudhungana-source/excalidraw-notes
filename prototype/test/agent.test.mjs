// Tests that the agent's chart plans turn into the right charts.
//   node test/agent.test.mjs
import assert from "node:assert/strict";
import { toTableTextFromPoints } from "../src/agent.ts";
import { parseTable } from "../src/chart.ts";

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("  ok -", name); };
const chartFrom = (a) => parseTable(toTableTextFromPoints(a), a.title, a.kind);

test("agent line chart: numeric x and y with axis names", () => {
  const r = chartFrom({ type: "chart", kind: "line", title: "Price", xLabel: "Year", yLabel: "Price ($)", points: [{ x: 2020, y: 10 }, { x: 2021, y: 12.5 }, { x: 2022, y: 9 }] });
  assert.deepEqual(r.data, { title: "Price", labels: ["2020", "2021", "2022"], values: [10, 12.5, 9], kind: "line", xs: [2020, 2021, 2022], xLabel: "Year", yLabel: "Price ($)" });
});

test("agent scatter with no axis names", () => {
  const r = chartFrom({ type: "chart", kind: "scatter", title: "", xLabel: "", yLabel: "", points: [{ x: 1.5, y: 3 }, { x: 2, y: 4.25 }] });
  assert.deepEqual(r.data.xs, [1.5, 2]);
  assert.deepEqual(r.data.values, [3, 4.25]);
});

test("agent line chart over categories (months)", () => {
  const r = chartFrom({ type: "chart", kind: "line", title: "Visits", xLabel: "Month", yLabel: "Visits", points: [{ x: "Jan", y: 3 }, { x: "Feb", y: 5 }] });
  assert.deepEqual(r.data.labels, ["Jan", "Feb"]);
  assert.equal(r.data.xs, undefined);
});

test("agent bar chart without a value name keeps the given title", () => {
  const r = chartFrom({ type: "chart", kind: "bar", title: "Fruit", xLabel: "", yLabel: "", points: [{ x: "Apples", y: 3 }, { x: "Pears, ripe", y: 5 }] });
  assert.deepEqual(r.data, { title: "Fruit", labels: ["Apples", "Pears  ripe"], values: [3, 5] });
});

test("agent bar chart with a value name and numeric categories (years)", () => {
  const r = chartFrom({ type: "chart", kind: "bar", title: "", xLabel: "Year", yLabel: "Sales", points: [{ x: 2023, y: 7 }, { x: 2024, y: 9 }] });
  assert.deepEqual(r.data, { title: "Sales", labels: ["2023", "2024"], values: [7, 9] });
});

console.log(`\n${passed} tests passed`);
