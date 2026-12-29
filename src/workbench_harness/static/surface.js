/** A2UI basic 1.0 subset emitted by surface.py. No evaluation, HTML or external resources. */
import { h, icon } from "./ui.js";

function updateRange(input) {
  const span = Number(input.max) - Number(input.min);
  const ratio = span > 0 ? (Number(input.value) - Number(input.min)) / span : 0;
  input.style.setProperty("--position", ratio * 100 + "%");
}

export function card(messages, onAction = () => {}, onChange = () => {}) {
  const surface = messages[0].createSurface;
  const components = messages[1].updateComponents.components;
  const byId = new Map(components.map((node) => [node.id, node]));
  const form = structuredClone(messages.find((m) => m.updateDataModel)?.updateDataModel.value || {});
  const read = (value) => (value?.["@path"] ? form[value["@path"].slice(6)] : value);
  const controls = new Map();
  const actions = components.filter((node) => node.component === "Button");
  function eventFor(node) {
    const event = node.action.event;
    const context = Object.fromEntries(Object.entries(event.context).map(([k, v]) => [k, read(v)]));
    return {
      version: "1.0",
      action: {
        name: event.name,
        surfaceId: surface.surfaceId,
        sourceComponentId: node.id,
        timestamp: new Date().toISOString(),
        context,
      },
    };
  }
  function render(id) {
    const n = byId.get(id);
    const cls = "a-" + n.component;
    const key = n.value?.["@path"].slice(6);
    const value = read(n.value);
    const edit = (next) => {
      form[key] = next;
      onChange({ ...form });
    };
    const bind = (el) => {
      controls.set(key, el);
      return el;
    };
    let view;
    switch (n.component) {
      case "Column":
      case "Row":
        view = h("div", cls, n.children.map(render));
        break;
      case "Card":
        view = h("div", cls, render(n.child));
        break;
      case "Text": {
        const str = read(n.text);
        if (id === "title") view = h("h3", cls, str.replace(/^# /, ""));
        else if (id.startsWith("fact_")) {
          const [label, ...parts] = str.split("　");
          view = h("div", cls + " fact", h("b", "", label), h("p", "", parts.join("　")));
        } else view = h("span", cls + " " + (n.variant || "body"), str);
        break;
      }
      case "TextField": {
        const long = n.variant === "longText";
        const input = bind(
          h(long ? "textarea" : "input", {
            rows: long ? 4 : undefined,
            autocomplete: "off",
            maxlength: long ? 8000 : 240,
            name: key,
            oninput: (e) => edit(e.target.value),
          }),
        );
        input.value = value;
        view = h("label", cls, h("span", "", n.label), input);
        break;
      }
      case "ChoicePicker": {
        const group = bind(h("fieldset", cls, h("legend", "", n.label)));
        const name = crypto.randomUUID();
        for (const choice of n.options) {
          const input = h("input", {
            type: "radio",
            name,
            value: choice.value,
            checked: choice.value === value[0],
            onchange: () => edit([choice.value]),
          });
          group.append(h("label", "pill", input, h("span", "", choice.label)));
        }
        view = group;
        break;
      }
      case "CheckBox": {
        const input = bind(
          h("input", {
            type: "checkbox",
            name: key,
            checked: value,
            onchange: (e) => edit(e.target.checked),
          }),
        );
        view = h("label", cls, input, h("span", "", n.label));
        break;
      }
      case "Slider": {
        const count = h("output", "", String(value));
        const input = bind(
          h("input", {
            type: "range",
            min: n.min,
            max: n.max,
            value,
            name: key,
            step: 1,
            oninput: (e) => {
              count.textContent = e.target.value;
              updateRange(e.target);
              edit(Number(e.target.value));
            },
          }),
        );
        updateRange(input);
        view = h("label", cls, h("span", "", n.label, count), input);
        break;
      }
      case "Divider":
        view = h("hr", cls);
        break;
      case "Button":
        view = h(
          "button",
          {
            class: "btn " + cls + (n.variant === "primary" ? " primary" : ""),
            type: "button",
            "data-event": n.action.event.name,
            onclick: () => onAction(eventFor(n)),
          },
          render(n.child),
          n.variant === "primary" && icon("right", 16),
        );
        break;
      default:
        throw new Error("不支持的组件 " + n.component);
    }
    view.dataset.component = n.component;
    view.dataset.node = id;
    return view;
  }
  const el = render("root");
  function restore(snapshot) {
    for (const [key, value] of Object.entries(snapshot)) {
      const input = controls.get(key);
      if (!input) continue;
      if (input.tagName === "FIELDSET") {
        for (const radio of input.querySelectorAll("input")) radio.checked = radio.value === value[0];
      } else if (input.type === "checkbox") input.checked = value;
      else {
        input.value = value;
        if (input.type === "range") {
          input.previousElementSibling.querySelector("output").textContent = value;
          updateRange(input);
        }
      }
      form[key] = value;
    }
  }
  return {
    el,
    form,
    restore,
    actions: actions.map((n) => ({
      name: n.action.event.name,
      label: byId.get(n.child).text,
      run: () => onAction(eventFor(n)),
      event: () => eventFor(n),
    })),
  };
}
