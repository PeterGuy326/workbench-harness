import { card } from "../src/workbench_harness/static/surface.js";
import { h } from "../src/workbench_harness/static/ui.js";
const messages = JSON.parse(document.getElementById("messages").textContent);
const log = h("pre", { "aria-live": "polite" });
function show(data) {
  log.textContent = JSON.stringify(data, null, 2);
}
const view = card(messages, show, show);
show(Object.keys(view.form).length ? view.form : messages[1].updateComponents.components);
document
  .querySelector("main")
  .append(h("h1", "", "无极积木 · 组件示例"), view.el, h("h2", "", "当前数据与操作事件"), log);
