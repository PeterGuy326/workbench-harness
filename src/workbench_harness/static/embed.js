/** Standalone in-chat custom element. Only dispatches events to the embedding host. */
import { card } from "./surface.js";

const CATALOG = "https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json";
const TYPES = new Set([
  "Card",
  "Column",
  "Row",
  "Button",
  "Text",
  "Divider",
  "TextField",
  "ChoicePicker",
  "Slider",
  "CheckBox",
]);
const safeKey = /^[a-z][a-z0-9_]{0,47}$/;
const reserved = new Set(["__proto__", "constructor", "prototype"]);

function check(messages) {
  const fail = () => {
    throw new TypeError("Expected a Workbench Studio Harness A2UI 1.0 card");
  };
  if (
    !Array.isArray(messages) ||
    messages.length < 2 ||
    messages.length > 3 ||
    messages.some((m) => m?.version !== "1.0")
  )
    fail();
  const meta = messages[0].createSurface;
  const update = messages[1].updateComponents;
  const data = messages[2]?.updateDataModel;
  if (!meta?.surfaceId || meta.catalogId !== CATALOG || update?.surfaceId !== meta.surfaceId) fail();
  if (messages.length === 3 && (data?.surfaceId !== meta.surfaceId || data.path !== "/form")) fail();
  const nodes = update.components;
  if (!Array.isArray(nodes) || nodes.length > 100) fail();
  const byId = new Map(nodes.map((n) => [n.id, n]));
  if (byId.size !== nodes.length || byId.get("root")?.component !== "Card") fail();
  const seen = new Set();
  function visit(key, depth) {
    if (depth > 15 || seen.has(key) || !byId.has(key) || !safeKey.test(key) || reserved.has(key)) fail();
    seen.add(key);
    const n = byId.get(key);
    if (!TYPES.has(n.component)) fail();
    if (n.component === "Column" || n.component === "Row") {
      if (!Array.isArray(n.children)) fail();
      for (const child of n.children) visit(child, depth + 1);
    }
    if (n.component === "Card" || n.component === "Button") visit(n.child, depth + 1);
    if (n.component === "Button") {
      const event = n.action?.event;
      if (
        typeof event?.name !== "string" ||
        !safeKey.test(event.name) ||
        !Number.isInteger(event.context?.revision)
      )
        fail();
      for (const [k, v] of Object.entries(event.context)) {
        if (
          k !== "revision" &&
          (reserved.has(k) || v?.["@path"] !== "/form/" + k || !Object.hasOwn(data?.value || {}, k))
        )
          fail();
      }
    }
    if (["TextField", "ChoicePicker", "Slider", "CheckBox"].includes(n.component)) {
      const path = n.value?.["@path"];
      if (
        typeof path !== "string" ||
        !path.startsWith("/form/") ||
        !safeKey.test(path.slice(6)) ||
        reserved.has(path.slice(6)) ||
        !Object.hasOwn(data?.value || {}, path.slice(6))
      )
        fail();
    }
  }
  visit("root", 0);
  if (seen.size !== nodes.length) fail();
}

export class WorkbenchCard extends HTMLElement {
  constructor() {
    super();
    const shadow = this.attachShadow({ mode: "open" });
    const style = document.createElement("link");
    style.rel = "stylesheet";
    style.href = new URL("./app.css", import.meta.url).href;
    this.mountPoint = document.createElement("section");
    shadow.append(style, this.mountPoint);
  }
  set messages(value) {
    const messages = structuredClone(value);
    check(messages);
    const surface = card(messages, (detail) =>
      this.dispatchEvent(new CustomEvent("workbench-action", { detail, bubbles: true, composed: true })),
    );
    this.mountPoint.replaceChildren(surface.el);
    this._messages = messages;
  }
  get messages() {
    return structuredClone(this._messages);
  }
}
if (!customElements.get("workbench-card")) customElements.define("workbench-card", WorkbenchCard);
