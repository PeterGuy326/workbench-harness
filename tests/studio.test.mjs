import assert from "node:assert/strict";
import { test } from "node:test";
import { readdirSync, readFileSync } from "node:fs";
import { arrange, pathsFor, outgoing } from "../src/workbench_harness/static/graph.js";
import { draft, edits } from "../src/workbench_harness/static/drafts.js";

const directory = new URL("../src/workbench_harness/cases/", import.meta.url);
const definitions = readdirSync(directory)
  .filter((name) => name.endsWith(".json"))
  .map((name) => JSON.parse(readFileSync(new URL(name, directory), "utf8")));
const edgesFor = (recipe) =>
  Object.entries(recipe.steps).flatMap(([from, step]) => outgoing(step).map(({ to }) => ({ from, to })));

test("built-in paths and labels have independent, finite locations", () => {
  for (const recipe of definitions) {
    const points = arrange(recipe);
    assert.equal(points.size, Object.keys(recipe.steps).length, recipe.id);
    assert.equal(points.keys().next().value, recipe.start);
    assert.equal(new Set([...points.values()].map((p) => p.x + " " + p.y)).size, points.size);
    const edges = edgesFor(recipe),
      paths = pathsFor(points, edges);
    assert.equal(paths.length, edges.length);
    for (const [idx, point] of paths.entries()) {
      assert.doesNotMatch(point.path, /undefined|NaN|Infinity/);
      for (const other of paths.slice(idx + 1)) {
        assert.ok(Math.abs(point.x - other.x) >= 125 || Math.abs(point.y - other.y) >= 26, recipe.id);
      }
    }
  }
});

test("parallel actions, retries and repositioned nodes", () => {
  const points = new Map([
    ["a", { x: 105, y: 20 }],
    ["b", { x: 105, y: 180 }],
  ]);
  const edges = [
    { from: "a", to: "b" },
    { from: "a", to: "b" },
    { from: "b", to: "a" },
    { from: "b", to: "b" },
  ];
  const before = pathsFor(points, edges);
  assert.equal(new Set(before.map((p) => p.path)).size, edges.length);
  assert.equal(new Set(before.map((p) => p.x + " " + p.y)).size, edges.length);
  points.set("a", { x: -90, y: 160 });
  const after = pathsFor(points, edges);
  assert.notEqual(before[0].path, after[0].path);
  assert.equal(before[3].path, after[3].path);
});

test("a temporarily disconnected step can still be selected for repair", () => {
  const map = arrange({
    start: "start",
    steps: { start: { actions: [{ to: "end" }] }, end: {}, other: { actions: [{ to: "other" }] } },
  });
  assert.deepEqual([...map.keys()], ["start", "end", "other"]);
  assert.notDeepEqual(map.get("start"), map.get("other"));
});

test("editing a built-in template never chooses an occupied ID", async (t) => {
  const cases = [{ id: "creator" }, { id: "my-creator", savedVersion: 1 }];
  const builtIn = definitions.find((item) => item.id === "creator");
  t.mock.method(globalThis, "fetch", async () => Response.json(builtIn));
  const state = await draft(cases, "creator");
  assert.equal(JSON.parse(state.value).id, "my-creator-1");
  assert.equal(state.conflicts("creator"), true);
  assert.equal(state.conflicts("my-creator"), true);
  assert.equal(state.conflicts("my-creator-1"), false);
  assert.equal(builtIn.id, "creator");
});

test("switching editors retains the draft's base revision for conflict checks", async (t) => {
  let current = { id: "saved", title: "Initial" };
  t.mock.method(globalThis, "fetch", async () => Response.json(current));
  t.after(() => edits.clear());
  const state = await draft([{ ...current, savedVersion: 1 }], "saved");
  state.update('{"id":"saved","title":"Mine"}');
  current = { ...current, title: "Updated elsewhere" };
  const next = await draft([{ ...current, savedVersion: 2 }], "saved");
  assert.equal(next.version, 1);
  assert.equal(next.conflicts("saved"), false);
  assert.equal(JSON.parse(next.value).title, "Mine");
  next.update(next.initial);
  assert.equal(edits.has("saved"), false);
});
