import assert from "node:assert/strict";
import test from "node:test";
import { defaults, example, examples, offlineHtml } from "../site/examples.js";

const base = [{ createSurface: { catalogId: "test" } }];

test("every preset produces a connected card with resolvable bindings and button labels", () => {
  for (const [name, spec] of Object.entries(examples)) {
    const [, types, layouts] = spec.fields;
    for (const type of types[2])
      for (const layout of layouts[2]) {
        const messages = example(base, name, { ...defaults(name), type, layout });
        const { surfaceId, catalogId } = messages[0].createSurface;
        const update = messages[1].updateComponents;
        const data = messages[2]?.updateDataModel;
        assert.equal(catalogId, "test");
        assert.equal(update.surfaceId, surfaceId);
        if (data) assert.equal(data.surfaceId, surfaceId);
        const byId = new Map(update.components.map((n) => [n.id, n]));
        assert.equal(byId.size, update.components.length);
        assert.equal(byId.get("root").component, "Card");
        const used = new Set();
        function visit(id) {
          const node = byId.get(id);
          assert.ok(node && !used.has(id), name + " / " + id);
          used.add(id);
          if (node.child) visit(node.child);
          for (const child of node.children ?? []) visit(child);
          if (node.value) {
            const key = node.value["@path"].slice("/form/".length);
            assert.ok(Object.hasOwn(data.value, key));
          }
          if (node.component === "Button") {
            assert.equal(byId.get(node.child).component, "Text");
            assert.equal(node.action.event.context.revision, 1);
          }
        }
        visit("root");
        assert.equal(used.size, byId.size);
      }
  }
});
test("configuration edits keep compatible user values and repair invalid selections", () => {
  const build = (name, state, previous) =>
    example(base, name, { ...defaults(name), ...state }, previous)[2].updateDataModel.value;
  assert.equal(build("Slider", { layout: "60" }, { seconds: 89 }).seconds, 60);
  assert.deepEqual(build("ChoicePicker", { layout: "2 项" }, { mode: ["方形"] }).mode, ["竖屏"]);
  assert.equal(
    build("TextField", { label: "新名称" }, { headline: "自己的标题" }).headline,
    "自己的标题",
  );
  assert.equal(build("CheckBox", {}, { checked: false }).checked, false);
});
test("offline HTML keeps edited text in a JSON block and preserves literal tags", () => {
  const label = "</script><b>原样保留 & 中文</b>";
  const messages = example(base, "Button", { ...defaults("Button"), label });
  const html = offlineHtml({ css: "", js: "", notice: "" }, messages);
  assert.ok(!html.includes(label));
  const data = html.match(/type="application\/json">([^<]*)<\/script>/)[1];
  assert.equal(
    JSON.parse(data)[1].updateComponents.components.find((n) => n.id === "label_save").text,
    label,
  );
});
