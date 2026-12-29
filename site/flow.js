// Shared browser simulation for the case gallery and the interactive guide.
import { card } from "../src/workbench_harness/static/surface.js";
import { h } from "../src/workbench_harness/static/ui.js";
import { display, produce } from "./preview.js";

export function flow(spec, onAdvance) {
  const r = spec.recipe;
  let values = structuredClone(spec.values);
  let key = r.start;
  let revision = 1;
  function render() {
    const step = r.steps[key];
    const messages = structuredClone(spec.steps[key]);
    const sid = "run_" + r.id + "_v" + revision;
    for (const m of messages)
      (m.createSurface || m.updateComponents || m.updateDataModel).surfaceId = sid;
    for (const n of messages[1].updateComponents.components) {
      if (n.action) n.action.event.context.revision = revision;
      if (n.id.startsWith("fact_")) {
        const field = n.id.slice(5);
        n.text = r.fields[field].label + "　" + (display(values[field]) || "未填写");
      }
    }
    const alert = h("p", { class: "error", role: "alert" });
    function sync(form) {
      alert.textContent = "";
      if (messages[2]) messages[2].updateDataModel.value = { ...form };
    }
    const view = card(
      messages,
      (envelope) => {
        if (envelope.action.surfaceId !== "run_" + r.id + "_v" + revision) return;
        const action = step.actions.find((a) => a.event === envelope.action.name);
        const next = { ...values, ...view.form };
        const missing = action.require?.find(
          (k) => next[k] === false || String(next[k]).trim() === "",
        );
        if (missing) {
          alert.textContent = "请完成「" + r.fields[missing].label + "」";
          view.el.querySelector('[name="' + missing + '"]')?.focus();
          return;
        }
        let results;
        try {
          results = produce(action, next);
        } catch (e) {
          alert.textContent = e.message;
          return;
        }
        values = next;
        key = action.to;
        const rev = revision++;
        onAdvance({ rev, results, envelope });
      },
      sync,
    );
    view.restore(values);
    sync(view.form);
    view.el.querySelector(".a-Row")?.before(alert);
    return { el: view.el, key, step, messages };
  }
  return { render };
}
