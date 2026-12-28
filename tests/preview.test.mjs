import assert from "node:assert/strict";
import test from "node:test";
import { produce } from "../site/preview.js";
const article = {
  title: "一次试验",
  body: "我先记下步骤。然后把结果留下。",
  format: ["竖屏 9:16"],
};
test("creator drafts and timed captions stay inside the page", () => {
  const files = produce({ tool: "media" }, article);
  assert.equal(Object.keys(files).length, 6);
  for (const platform of ["wechat", "zhihu", "toutiao", "juejin"])
    assert.match(files[platform + ".md"], /一次试验/);
  assert.match(files["captions.srt"], /00:00:00,000 -->/);
  assert.match(files["captions.srt"], /--> 00:00:30,000/);
});
test("long unpunctuated input produces bounded subtitles", () => {
  const files = produce(
    { tool: "storyboard" },
    { ...article, seconds: 15, body: "甲".repeat(6000) },
  );
  assert.equal(files["captions.srt"].split("-->").length, 6);
  assert.match(files["captions.srt"], /00:00:15,000/);
  assert.throws(() => produce({ tool: "storyboard" }, { ...article, seconds: 15, body: "   " }));
});
test("budget uses cents and rejects invalid money", () => {
  const v = { unit_cost: "0.10", quantity: 3, limit: "0.29" };
  assert.match(produce({ tool: "budget" }, v)["budget.md"], /超出0.01/);
  for (const bad of ["0", "-1", "0.001", "1.2e2"])
    assert.throws(() => produce({ tool: "budget" }, { ...v, unit_cost: bad }));
});
test("substitution is single-pass and keeps literal input", () => {
  assert.deepEqual(
    produce(
      { files: { "a.md": "{title} {checked} {format}" } },
      { ...article, title: "{body}", checked: false },
    ),
    { "a.md": "{body} 否 竖屏 9:16" },
  );
});
