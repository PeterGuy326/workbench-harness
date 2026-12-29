import { h, icon, link as a, button as btn, download } from "../src/workbench_harness/static/ui.js";
import { card } from "../src/workbench_harness/static/surface.js";
import { defaults, example, examples, offlineHtml } from "./examples.js";

const box = (cls, ...items) => h("div", cls, ...items);
const json = (obj) => JSON.stringify(obj, null, 2);
const url = (name) => "#components" + (name ? "/" + name : "");
const categories = ["动作", "输入", "布局", "内容"];
const glyphs = {
  Button: "M4 15H3V5H21V15H18M10 10L19 15L15 16L13 21Z",
  ChoicePicker: "M10 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0M6 12h.01M14 12h8",
  Slider: "M3 12H11M17 12H21M17 12A3 3 0 1 1 11 12A3 3 0 1 1 17 12",
  TextField: "M8 6H3V18H8M16 18H21V6H16M10 3H14M12 3V21M10 21H14",
  CheckBox: "M4 4H20V20H4ZM8 12L11 15L17 9",
  Card: "M3 4H21V20H3ZM3 9H21",
  Column: "M4 4H20V10H4ZM4 14H20V20H4Z",
  Row: "M4 4H10V20H4ZM14 4H20V20H14Z",
  Divider: "M2 12H22M10 5L12 7 14 5M10 19L12 17 14 19",
  Text: "M4 8V4H20V8M12 4V20M8 20H16",
};
function symbol(name) {
  const el = icon("grid", 17);
  if (name) el.firstChild.setAttribute("d", glyphs[name]);
  return el;
}
function navigation({ components, data }, current) {
  const nav = h(
    "div",
    { class: "doc-menu kit-menu", role: "navigation", "aria-label": "组件目录" },
    box("doc-brand", icon("blocks", 19), "工作台搭建", h("span", "", "v" + data.version)),
  );
  const select = h("select", {
    "aria-label": "切换组件",
    onchange: (e) => (location.hash = e.target.value),
  });
  function item(c) {
    const href = url(c?.name),
      title = c?.title || "组件总览";
    nav.append(
      h(
        "a",
        { href, "aria-current": current === c ? "page" : null },
        symbol(c?.name),
        title,
        h("span", "", c?.name || components.length),
      ),
    );
    select.append(
      h("option", { value: href, selected: current === c }, title + (c ? " " + c.name : "")),
    );
  }
  item();
  for (const group of categories) {
    nav.append(h("strong", "", group));
    components.filter((c) => c.category === group).forEach(item);
  }
  nav.append(
    h("strong", "", "资源"),
    a("#theme", "", icon("tune", 17), "设计与主题"),
    a("#start/embed", "", icon("code", 17), "嵌入网页"),
  );
  return [box("doc-side", nav), box("doc-switch", icon("menu", 16), select)];
}
function tile(opts, x) {
  const messages = example(opts.data.surface, x.name, defaults(x.name));
  const view = card(messages, (e) => opts.toast("已触发 " + e.action.name + " · 仅本页预览"));
  const sample = box("kit-sample", view.el);
  return h(
    "article",
    { class: "kit-tile", "data-kind": x.name },
    sample,
    a(
      url(x.name),
      "tile-link",
      symbol(x.name),
      h("b", "", x.title),
      h("span", "", x.name),
      h("small", "", x.description),
      icon("jump", 16),
    ),
  );
}

function overview(opts) {
  const { components, data, tabs, tool } = opts;
  const grid = box("kit-grid");
  let category = "全部";
  const search = h("input", {
    type: "search",
    placeholder: "搜索组件…",
    "aria-label": "搜索组件",
    oninput: filter,
  });
  const cards = components.map((x) => [x, tile(opts, x)]);
  const count = h("span", { "aria-live": "polite", class: "kit-count" });
  const choices = tabs(
    Object.fromEntries(["全部", ...categories].map((x) => [x, x])),
    "全部",
    (key) => {
      category = key;
      filter();
    },
  );
  function filter() {
    const q = search.value.trim().toLowerCase();
    const matches = cards.filter(
      ([x]) =>
        (category === "全部" || category === x.category) &&
        [x.name, x.title, x.description, x.category].join(" ").toLowerCase().includes(q),
    );
    count.textContent = matches.length + " 个组件";
    grid.replaceChildren(...matches.map(([, el]) => el));
    if (!matches.length)
      grid.append(
        box(
          "kit-empty",
          icon("search", 24),
          "没有匹配的组件",
          btn(
            "清除筛选",
            () => {
              search.value = "";
              choices.firstChild.click();
              search.focus();
            },
            "doc-link",
          ),
        ),
      );
  }
  filter();
  const modes = ["网格视图", "列表视图"].map((title, i) =>
    tool(title, i ? "menu" : "grid", () => {
      grid.classList.toggle("kit-list", !!i);
      modes.forEach((m, j) => m.setAttribute("aria-pressed", String(i === j)));
    }),
  );
  modes[0].setAttribute("aria-pressed", "true");
  modes[1].setAttribute("aria-pressed", "false");
  return [
    box(
      "kit-hero",
      h("h1", "doc-head", "组件库"),
      h("p", "doc-text", components.length + " 个 A2UI 基础组件，组合成可交互的工作台卡片。"),
      box(
        "doc-buttons",
        a("#start/embed", "doc-action", icon("code", 16), "接入指南"),
        h(
          "a",
          { class: "doc-action subtle", href: "./wuji-card.zip", download: true },
          icon("save", 16),
          "下载示例",
        ),
      ),
      h("img", { src: "components.svg", alt: "", width: 500, height: 210 }),
    ),
    box("kit-bar", choices, box("kit-search", icon("search", 16), search), box("kit-modes", modes)),
    count,
    grid,
    box(
      "between sub",
      h("h2", "", "组合案例"),
      a("#cases", "quiet", "查看全部案例", icon("right", 15)),
    ),
    opts.caseGrid(opts.cases.slice(0, 3)),
  ];
}

function saveHtml(bundle, messages, name) {
  const blob = new Blob([offlineHtml(bundle, messages)], { type: "text/html;charset=utf-8" });
  const href = URL.createObjectURL(blob);
  h("a", { href, download: "wuji-" + name + ".html" }).click();
  setTimeout(() => URL.revokeObjectURL(href), 5000);
}
function playground(opts, x) {
  const { data, code, copy, tool, toast } = opts;
  const fields = examples[x.name].fields;
  const canvas = box("kit-canvas");
  const controls = box("kit-fields");
  const status = h("div", { class: "kit-result", role: "status" });
  const panel = code("", "card.json");
  const source = box("kit-source", panel.el);
  const workspace = box("kit-workspace", canvas, controls);
  const state = defaults(x.name);
  let messages,
    values = {},
    action,
    inspect;
  const buttons = ["交互预览", "完整消息", "操作事件"].map((name, i) =>
    btn(name, () => switchView(i), "try-tab", ["play", "code", "history"][i]),
  );
  const statusText = () => {
    if (action) return ["事件", action.action.name, icon("ok", 15)];
    const entries = Object.entries(values);
    if (entries.length) {
      return ["绑定值", entries.map(([k, v]) => k + " = " + JSON.stringify(v)).join(" · ")];
    }
    return [
      "节点",
      messages[1].updateComponents.components.find((n) => n.component === x.name)?.id || "已隐藏",
    ];
  };
  function report() {
    const [key, val, ok] = statusText();
    status.replaceChildren(h("span", "", key), h("code", { title: val }, val), ...(ok ? [ok] : []));
    buttons[2].classList.toggle("has-event", !!action);
  }
  function switchView(i) {
    buttons.forEach((b, j) => b.setAttribute("aria-pressed", String(i === j)));
    source.hidden = !i;
    workspace.hidden = !!i;
    if (i === 1) {
      panel.update(json(messages));
      source.replaceChildren(panel.el);
    } else if (i === 2) {
      if (action) source.replaceChildren(code(json(action), "workbench-action").el);
      else if (inspect === "event")
        source.replaceChildren(
          box("try-empty", icon("history", 24), "点击预览中的按钮后，这里会显示最近一次操作。"),
        );
      else if (inspect === "data")
        source.replaceChildren(code(json(messages[2].updateDataModel), "updateDataModel").el);
      else
        source.replaceChildren(
          code(json(messages[1].updateComponents.components), "updateComponents · components").el,
        );
    }
  }
  function render() {
    messages = example(data.surface, x.name, state, values);
    values = messages[2]?.updateDataModel.value || {};
    action = null;
    inspect = messages[1].updateComponents.components.some((n) => n.component === "Button")
      ? "event"
      : messages[2]
        ? "data"
        : "nodes";
    const [glyph, label] = {
      event: ["history", "操作事件"],
      data: ["branch", "数据绑定"],
      nodes: ["blocks", "组件节点"],
    }[inspect];
    buttons[2].replaceChildren(icon(glyph, 17), label);
    const view = card(
      messages,
      (e) => {
        action = e;
        report();
        toast("已记录 " + e.action.name + " 事件");
      },
      (edited) => {
        values = messages[2].updateDataModel.value = edited;
        action = null;
        report();
      },
    );
    canvas.replaceChildren(view.el);
    report();
  }
  function configure() {
    controls.replaceChildren(
      box(
        "between",
        h("strong", "", icon("tune", 16), "属性配置"),
        btn("重置", reset, "quiet", "refresh"),
      ),
    );
    for (const [key, title, options] of fields) {
      if (typeof options === "string") {
        const input = h("input", {
          type: "text",
          value: state[key],
          placeholder: options,
          maxlength: 72,
          oninput: () => {
            state[key] = input.value;
            render();
          },
        });
        controls.append(h("label", "kit-field", title, input));
      } else {
        const group = h("fieldset", "kit-field", h("legend", "", title));
        const selectors = options.map((v) =>
          btn(
            v,
            () => {
              state[key] = v;
              if (x.name === "CheckBox" && key === "type") delete values.checked;
              if (x.name === "TextField" && key === "layout") delete values.headline;
              for (const b of group.querySelectorAll("button"))
                b.setAttribute("aria-pressed", String(b.textContent === v));
              render();
            },
            "",
          ),
        );
        selectors.forEach((b) =>
          b.setAttribute("aria-pressed", String(b.textContent === state[key])),
        );
        group.append(box("kit-options", selectors));
        controls.append(group);
      }
    }
  }
  function reset() {
    Object.assign(state, defaults(x.name));
    values = {};
    configure();
    render();
    switchView(0);
  }
  reset();
  return box(
    "kit-play",
    box(
      "try-tools",
      buttons,
      box(
        "try-more",
        tool("复制完整消息", "copy", () => copy(json(messages))),
        tool("下载 card.json", "save", () => download("card.json", json(messages))),
      ),
    ),
    workspace,
    source,
    box(
      "kit-bottom",
      status,
      btn("下载离线 HTML", () => saveHtml(data.offline, messages, x.name), "quiet", "save"),
    ),
  );
}

export function library(opts, x) {
  const [side, switcher] = navigation(opts, x);
  if (!x) return box("manual kit", side, box("kit-body", switcher, overview(opts)));
  const { components, copy, data, cases } = opts;
  const idx = components.indexOf(x);
  const next = components[(idx + 1) % components.length];
  const info = examples[x.name];
  const used = cases.filter((r) =>
    Object.values(data.cases[r.id].steps).some((msg) =>
      msg[1].updateComponents.components.some((n) => n.component === x.name),
    ),
  );
  const crumb = box(
    "doc-crumb",
    symbol(),
    a("#components", "", "组件总览"),
    icon("next", 13),
    h("span", "", x.category),
    switcher,
    box(
      "doc-copy",
      btn("复制链接", () => copy(location.href), "doc-meta", "copy"),
    ),
  );
  return box(
    "manual kit",
    side,
    box(
      "kit-body",
      crumb,
      h("h1", "kit-name", x.title, h("span", "", x.name)),
      h("p", "doc-text", x.description),
      playground(opts, x),
      box(
        "kit-advice",
        box("", h("b", "", icon("book", 16), "使用建议"), h("p", "", info.hint)),
        box("", h("b", "", icon("terminal", 16), "键盘操作"), h("p", "", info.keys)),
      ),
      box(
        "between sub",
        h("h2", "", "组件参数 ", h("span", "kit-api", "API")),
        a("#start/embed", "quiet", "嵌入网页", icon("right", 15)),
      ),
      opts.matrix(x),
      x.name === "Button" && opts.rejection(),
      opts.composition(x),
      box(
        "between sub",
        h("h2", "", "使用此组件的案例"),
        a("#cases", "quiet", "全部案例", icon("right", 15)),
      ),
      box(
        "kit-usage",
        used.map((r) => a("#cases/" + r.id, "", icon(r.icon, 16), r.title, icon("jump", 13))),
      ),
      box(
        "kit-tail",
        a("#components", "quiet", icon("grid", 16), "组件总览"),
        a(url(next.name), "doc-action subtle", "下一个 · " + next.title, icon("right", 16)),
      ),
    ),
  );
}
