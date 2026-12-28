import {
  h,
  icon,
  $,
  link as a,
  button as btn,
  download,
} from "../src/workbench_harness/static/ui.js";
import { card } from "../src/workbench_harness/static/surface.js";
import { produce, display } from "./preview.js";

const repo = "https://github.com/PeterGuy326/workbench-studio-harness";
const brand = "无极积木",
  en = "Wuji Blocks";
const business = "工作台搭建";
const routes = { components: "组件", cases: "工作台案例", theme: "设计与主题", start: "快速上手" };
const box = (cls, ...items) => h("div", cls, ...items),
  title = (text) => h("h2", "", text),
  note = (...parts) => h("p", "muted", parts);
const json = (x) => JSON.stringify(x, null, 2);
const cta = (url, label, cls = "outline", symbol = "right") =>
  a(url, "cta " + cls, label, icon(symbol, 16));
const tool = (label, key, fn) =>
  h(
    "button",
    { type: "button", class: "tool", title: label, "aria-label": label, onclick: fn },
    icon(key, 19),
  );
const logo = () =>
  a(
    "#components",
    "logo",
    h("img", { src: "mark.svg", width: 39, height: 39, alt: "" }),
    brand,
    h("span", "", en),
  );
let data, components, cases, timer;
const root = document.documentElement;
let dark = false;
try {
  dark = localStorage.getItem("wuji.mode") === "dark";
} catch {}
function toast(text) {
  const el = $("#notice");
  el.textContent = text;
  el.className = "show";
  clearTimeout(timer);
  timer = setTimeout(() => (el.className = ""), 2200);
}
async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    toast("已复制到剪贴板");
  } catch {
    const field = h("textarea", { readonly: true, rows: 6, "aria-label": "待复制内容" }, text);
    modal("请手动复制", field);
    field.select();
  }
}
function modal(label, ...content) {
  const d = h(
    "dialog",
    {
      "aria-label": label,
      onclose: () => d.remove(),
      onclick: (e) => {
        if (e.target === d) d.close();
      },
    },
    box(
      "dialog-body",
      box(
        "between",
        h("strong", "", label),
        tool("关闭", "close", () => d.close()),
      ),
      content,
    ),
  );
  document.body.append(d);
  d.showModal();
  return d;
}
function code(text, label = "JSON") {
  const pre = h("pre", { tabindex: 0 });
  function update(str) {
    text = str;
    const parts = str.split(/("(?:[^"\\]|\\.)*"\s*:?|\b(?:true|false|null|\d+)\b)/g);
    pre.replaceChildren(
      ...parts.map((x, i) =>
        i % 2 ? h("span", x.endsWith(":") ? "key" : x.startsWith('"') ? "str" : "num", x) : x,
      ),
    );
  }
  update(text);
  const el = box(
    "code",
    box(
      "between",
      label,
      btn("复制", () => copy(text), "quiet", "copy"),
    ),
    pre,
  );
  return { el, update };
}
function search() {
  const input = h("input", {
    type: "search",
    placeholder: "搜组件、工作台或使用指南…",
    "aria-label": "搜索",
    autocomplete: "off",
  });
  const results = box("results");
  const dialog = modal("站内搜索", input, results);
  const list = [
    ...components.map((x) => ["components/" + x.name, x.title, x.name, x.description]),
    ...cases.map((x) => ["cases/" + x.id, x.title, x.category, x.summary]),
    ...Object.entries(routes).map(([id, name]) => [id, name, "导航", ""]),
  ];
  function find() {
    const found = list.filter((row) =>
      row.join(" ").toLowerCase().includes(input.value.trim().toLowerCase()),
    );
    results.replaceChildren(
      ...found.map(([key, label, tag]) =>
        h(
          "a",
          { href: "#" + key, onclick: () => dialog.close() },
          icon("jump", 15),
          label,
          h("small", "", tag),
        ),
      ),
    );
    if (!found.length) results.append(note("没有匹配结果，试试「审稿」或 Button。"));
  }
  input.oninput = find;
  find();
  input.focus();
  dialog.onkeydown = (e) => {
    const links = [input, ...results.querySelectorAll("a")];
    const pos = links.indexOf(document.activeElement);
    if (e.key === "Enter" && pos === 0) {
      e.preventDefault();
      links[1]?.click();
    }
    if (["ArrowDown", "ArrowUp"].includes(e.key)) {
      e.preventDefault();
      links[(pos + (e.key === "ArrowDown" ? 1 : -1) + links.length) % links.length].focus();
    }
  };
}
function header(route) {
  const toggle = tool("深浅模式", "moon", () => {
    dark = !dark;
    apply();
    try {
      localStorage.setItem("wuji.mode", root.dataset.mode);
    } catch {}
    if (route === "theme") updateTheme();
  });
  function apply() {
    root.dataset.mode = dark ? "dark" : "light";
    toggle.replaceChildren(icon(dark ? "sun" : "moon", 19));
    toggle.title = dark ? "切换浅色" : "切换深色";
    toggle.setAttribute("aria-label", toggle.title);
  }
  apply();
  const gh = icon("code", 22);
  gh.setAttribute("stroke", "none");
  gh.setAttribute("fill", "currentColor");
  gh.firstChild.setAttribute(
    "d",
    "M12 .8a11.4 11.4 0 0 0-3.6 22.2c.57.1.78-.25.78-.55v-2.18c-3.18.69-3.85-1.34-3.85-1.34-.52-1.32-1.27-1.67-1.27-1.67-1.04-.71.08-.7.08-.7 1.15.08 1.76 1.18 1.76 1.18 1.02 1.75 2.67 1.25 3.32.96.1-.74.4-1.25.73-1.54-2.54-.29-5.21-1.27-5.21-5.64 0-1.25.44-2.27 1.18-3.06-.12-.3-.51-1.46.11-3.02 0 0 .96-.31 3.14 1.17a10.9 10.9 0 0 1 5.72 0c2.18-1.48 3.14-1.17 3.14-1.17.62 1.56.23 2.72.11 3.02.74.79 1.18 1.81 1.18 3.06 0 4.38-2.68 5.34-5.23 5.63.41.36.78 1.06.78 2.14v3.16c0 .3.21.66.79.55A11.4 11.4 0 0 0 12 .8Z",
  );
  $("header").replaceChildren(
    box(
      "wrap top",
      box("identity", logo(), a("#components", "business", business)),
      h(
        "nav",
        { "aria-label": "主导航" },
        Object.entries(routes).map(([key, name]) =>
          h("a", { href: "#" + key, "aria-current": route === key ? "page" : null }, name),
        ),
      ),
      box(
        "tools",
        h(
          "button",
          { class: "search", "aria-label": "搜索", onclick: search },
          icon("search", 16),
          h("span", "", "搜索文档"),
          h("kbd", "", /mac/i.test(navigator.platform) ? "⌘ K" : "Ctrl K"),
        ),
        toggle,
        h("a", { class: "tool", href: repo, title: "GitHub", "aria-label": "GitHub" }, gh),
      ),
    ),
  );
}
function heading(tag, name, desc, ...extras) {
  return box(
    "heading",
    box("", box("eyebrow", tag), h("h1", "", name), note(desc)),
    box("actions", extras),
  );
}
function tabs(options, initial, change) {
  const items = box("tabs");
  for (const [key, label] of Object.entries(options)) {
    const button = btn(
      label,
      () => {
        for (const x of items.children) x.setAttribute("aria-pressed", String(x === button));
        change(key);
      },
      "tab",
    );
    button.setAttribute("aria-pressed", String(key === initial));
    items.append(button);
  }
  return items;
}
function specimen(x) {
  const messages = structuredClone(data.surface);
  const nodes = messages[1].updateComponents.components;
  const by = (id) => nodes.find((n) => n.id === id);
  const form = messages[2].updateDataModel.value;
  form.checked = true;
  form.seconds = 45;
  form.headline = "我的第一篇开发手记";
  by("field_mode").options.push({ label: "方形", value: "方形" });
  by("label_confirm").text = "确认方案";
  const view = card(messages, () => toast("收到 confirm 事件 · 仅本页预览"));
  const node = (id) => $('[data-node="' + id + '"]', view.el);
  const target = node(x.node.id);
  switch (x.name) {
    case "Button":
      return box(
        "actions",
        btn("取消", () => toast("已取消本次预览"), "a-Button"),
        target,
      );
    case "Card":
      node("stack").replaceChildren(node("title"), node("field_checked"));
      break;
    case "Column":
      target.replaceChildren(node("title"), node("hint"));
      break;
    case "Row":
      target.prepend(
        btn(
          "重置",
          () => {
            view.restore({ checked: false });
            toast("已取消勾选");
          },
          "a-Button",
        ),
        node("field_checked"),
      );
      target.lastChild.remove();
      break;
    case "Divider":
      return box("sep", h("span", "", "视频方案"), target, h("small", "", "核对标题与时长"));
    case "Text":
      return box("types", target, node("hint"));
  }
  return target;
}
function home() {
  const grid = box("grid");
  function filter(kind) {
    grid.replaceChildren(
      ...components
        .filter((x) => kind === "全部" || kind === x.category)
        .map((x) =>
          h(
            "article",
            "tile",
            box("sample " + x.name, specimen(x)),
            a(
              "#components/" + x.name,
              "tile-link",
              h("b", "", x.title),
              h("span", "", x.name),
              icon("jump", 16),
            ),
          ),
        ),
    );
  }
  filter("全部");
  return [
    h(
      "section",
      "hero",
      box(
        "wrap hero-inner",
        box(
          "intro",
          box("eyebrow", h("span", "version", "v" + data.version), "Workbench Studio Harness"),
          h("h1", "", business, h("span", "", ".")),
          h(
            "p",
            "",
            "挑组件、连步骤，搭出自己的 AI 工作台。",
            h("br"),
            "从一张审稿卡开始，在网页、聊天和终端里接力。",
          ),
          box(
            "actions",
            cta("#start", "快速上手", "strong"),
            a("#cases/review", "cta outline", icon("play", 15), "试试审稿卡"),
          ),
        ),
        h("img", {
          class: "hero-art",
          src: "stack.svg",
          alt: "以 W 为标志的三层积木，周围悬浮着开关、代码键与滑杆",
          width: 660,
          height: 410,
        }),
      ),
    ),
    box(
      "wrap section",
      box(
        "between section-head",
        h("h2", "", "组件总览", h("sup", "", components.length)),
        tabs(
          Object.fromEntries(["全部", "输入", "动作", "布局", "内容"].map((x) => [x, x])),
          "全部",
          filter,
        ),
      ),
      grid,
      box(
        "between section-head more",
        title("从案例开始"),
        a("#cases", "quiet", "全部案例", icon("right", 16)),
      ),
      caseGrid(cases.slice(0, 3)),
    ),
  ];
}
function caseGrid(rows) {
  const pos = {
    pen: 8,
    review: 0,
    video: 1,
    support: 2,
    research: 3,
    release: 4,
    budget: 5,
    report: 6,
  };
  return box(
    "grid",
    rows.map((r) =>
      a(
        "#cases/" + r.id,
        "tile case",
        box("art", h("div", { style: "--y:" + pos[r.icon] * 12.5 + "%" })),
        box(
          "case-text",
          h("small", "", r.category, " · ", Object.keys(r.steps).length, " 个步骤"),
          h("h3", "", r.title, icon("jump", 16)),
          note(r.summary),
        ),
      ),
    ),
  );
}
function aside(current) {
  const nav = h("aside", "", a("#components", "back", icon("grid", 15), "组件总览"));
  const select = h("select", {
    "aria-label": "切换组件",
    onchange: (e) => (location.hash = "components/" + e.target.value),
  });
  for (const group of ["输入", "动作", "布局", "内容"]) {
    nav.append(h("small", "", group));
    for (const c of components.filter((x) => x.category === group)) {
      nav.append(
        a("#components/" + c.name, c === current ? "active" : "", c.title, h("span", "", c.name)),
      );
      select.append(
        h("option", { value: c.name, selected: c === current }, c.title + " " + c.name),
      );
    }
  }
  return [nav, select];
}
const props = {
  Card: [["child", "ID", "指向唯一的内容容器，通常为 stack。"]],
  Row: [
    ["children", "ID[]", "按顺序排列子节点，宽度不足自动换行。"],
    ["align", "center", "沿交叉轴居中。"],
  ],
  Column: [
    ["children", "ID[]", "从上到下渲染，按数组顺序读取。"],
    ["align", "stretch", "子节点填满可用宽度。"],
  ],
  Divider: [["axis", "horizontal", "分隔字段区和操作区。"]],
  Text: [
    ["text", "string", "纯文本，标题节点自动省略开头的 #。"],
    ["variant", "caption", "可选，使用较小的辅助文字。"],
  ],
  TextField: [
    ["variant", "shortText | longText", "短输入最多 240 个字符，长文本最多 8000 个字符。"],
  ],
  Slider: [
    ["min / max", "integer", "含两个端点的整数区间。"],
    ["steps", "integer", "当前固定为 max − min，每次移动 1。"],
  ],
  ChoicePicker: [
    ["options", "{label,value}[]", "每个选项有显示名和绑定值。"],
    ["variant", "mutuallyExclusive", "单选，结果是含一个值的数组。"],
    ["displayStyle", "chips", "使用标签式选择按钮。"],
  ],
  CheckBox: [],
  Button: [
    ["child", "ID", "按钮内的文本节点。"],
    ["variant", "primary | default", "主操作或次要操作。"],
    ["action.event", "object", "事件名及上下文。宿主负责校验版本和权限。"],
  ],
};
function matrix(x) {
  const rows = [
    ["id", "ID", "卡片内唯一的节点标识。"],
    ["component", x.name, "组件类型。"],
    ...props[x.name],
  ];
  if (x.category === "输入")
    rows.push(
      ["label", "string", "字段的可见名称。"],
      [
        "value",
        "@path",
        "绑定 /form/ 下的字段，类型为 " +
          { TextField: "string", ChoicePicker: "string[]", Slider: "integer", CheckBox: "boolean" }[
            x.name
          ] +
          "。",
      ],
    );
  const row = (tag, cells) =>
    h(
      "tr",
      "",
      cells.map((t) => h(tag, "", t)),
    );
  return box(
    "table",
    h(
      "table",
      "",
      h("thead", "", row("th", ["属性", "类型或取值", "说明"])),
      h(
        "tbody",
        "",
        rows.map((c) => row("td", c)),
      ),
    ),
  );
}
function rejection() {
  const input = h("textarea", {
    "aria-label": "退回意见",
    rows: 2,
    placeholder: "请说明需要修改的地方",
  });
  const status = h("span", { "aria-live": "polite" });
  let pendingTimer;
  const run = btn(
    "退回修改",
    () => {
      if (!input.value.trim() || run.disabled) return;
      set("pending");
      pendingTimer = setTimeout(() => {
        if (input.disabled) {
          set("valid");
          status.textContent = "模拟完成，未发送请求";
        }
      }, 1100);
    },
    "a-Button primary",
  );
  const preset = { empty: "", spaces: "   ", valid: "请补上第二张图的出处。" };
  function set(type) {
    clearTimeout(pendingTimer);
    if (type in preset) input.value = preset[type];
    if (type === "pending" && !input.value.trim()) input.value = preset.valid;
    input.disabled = type === "pending";
    run.disabled = input.disabled || !input.value.trim();
    run.textContent = input.disabled ? "提交中…" : "退回修改";
    status.textContent = input.disabled
      ? "提交中，防止重复操作"
      : !run.disabled
        ? "意见有效，可退回"
        : input.value.length
          ? "只有空格，已禁用"
          : "未填意见，已禁用";
  }
  input.oninput = () => set("edit");
  set("empty");
  return box(
    "panel lab",
    h("h3", "", "试验 · 什么情况下可以退回？"),
    note("切换四种状态，或亲自输入。这里由宿主控制禁用状态，真实提交还要在服务端校验。"),
    box(
      "actions",
      Object.entries({
        empty: "空输入",
        spaces: "三个空格",
        valid: "有效意见",
        pending: "提交中",
      }).map(([k, v]) => btn(v, () => set(k), "chip")),
    ),
    h("label", "a-TextField", h("span", "", "退回意见"), input),
    box("between", status, run),
  );
}
function detail(x) {
  const preview = box("preview");
  const panel = code(json(x.node), "A2UI 1.0");
  const side = box("inspect");
  let messages,
    view,
    action,
    selected = "node";
  function show() {
    const node = messages[1].updateComponents.components.find((n) => n.id === x.node.id);
    const result = {
      node,
      form: view.form,
      action: action || view.actions[0].event(),
      surface: messages,
    };
    panel.update(json(result[selected]));
    $("[data-log]", side).textContent =
      selected === "action"
        ? action
          ? "最近触发的事件"
          : "事件预览 · 点击卡片底部按钮触发"
        : "修改表单，查看绑定值与完整消息。";
  }
  function setup() {
    messages = structuredClone(data.surface);
    action = null;
    view = card(
      messages,
      (e) => {
        action = e;
        selected = "action";
        inspect();
        toast("已记录 confirm 事件");
      },
      (values) => {
        messages[2].updateDataModel.value = values;
        action = null;
        if (selected === "node") {
          selected = "form";
          inspect();
        } else show();
      },
    );
    const el = x.name === "Card" ? view.el : $('[data-node="' + x.node.id + '"]', view.el);
    el.classList.add("highlight");
    preview.replaceChildren(view.el);
    inspect();
  }
  function inspect() {
    side.replaceChildren(
      tabs({ node: "节点", form: "表单", action: "事件", surface: "完整消息" }, selected, (key) => {
        selected = key;
        show();
      }),
      panel.el,
      h("small", { "data-log": "" }),
    );
    show();
  }
  setup();
  const i = components.indexOf(x),
    other = components[(i + 1) % components.length];
  return box(
    "wrap docs",
    aside(x),
    box(
      "doc",
      heading(
        x.category + " / " + x.name,
        x.title,
        x.description,
        btn("复制链接", () => copy(location.href), "quiet", "copy"),
      ),
      x.name === "Button" && rejection(),
      box("between sub", title("交互示例"), btn("重置", setup, "quiet", "refresh")),
      box("split viewer", preview, side),
      box("between sub", title("组件参数"), a("#theme", "quiet", "调整主题", icon("right", 15))),
      matrix(x),
      box(
        "between sub",
        a("#start", "quiet", "嵌入卡片", icon("code")),
        cta("#components/" + other.name, "下一个 · " + other.title),
      ),
    ),
  );
}

function scenario(r) {
  const spec = data.cases[r.id];
  const stage = box("stage"),
    log = box("log"),
    history = box("timeline"),
    files = box("files");
  let state, key, rev, artifacts;
  function reset() {
    state = structuredClone(spec.values);
    key = r.start;
    rev = 1;
    artifacts = [];
    log.replaceChildren(note("操作左侧卡片，查看传给宿主的事件。"));
    history.replaceChildren();
    files.replaceChildren();
    draw();
  }
  function draw() {
    const step = r.steps[key];
    const messages = structuredClone(spec.steps[key]);
    const sid = "run_" + r.id + "_v" + rev;
    for (const m of messages)
      (m.createSurface || m.updateComponents || m.updateDataModel).surfaceId = sid;
    for (const n of messages[1].updateComponents.components) {
      if (n.action) n.action.event.context.revision = rev;
      if (n.id.startsWith("fact_")) {
        const field = n.id.slice(5);
        n.text = r.fields[field].label + "　" + (display(state[field]) || "未填写");
      }
    }
    const alert = h("p", { class: "error", role: "alert" });
    const view = card(
      messages,
      (envelope) => {
        if (envelope.action.surfaceId !== "run_" + r.id + "_v" + rev) return;
        const action = step.actions.find((a) => a.event === envelope.action.name);
        const next = { ...state, ...view.form };
        const missing = action.require?.find(
          (k) => next[k] === false || String(next[k]).trim() === "",
        );
        if (missing) {
          alert.textContent = "请完成「" + r.fields[missing].label + "」";
          $('[name="' + missing + '"]', view.el)?.focus();
          return;
        }
        let results;
        try {
          results = produce(action, next);
        } catch (e) {
          alert.textContent = e.message;
          return;
        }
        if (Object.keys(results).length) {
          artifacts.unshift({ rev, results });
          files.replaceChildren(
            ...artifacts.map(({ rev, results }, i) => {
              const group = h(
                "details",
                { open: i === 0 },
                h(
                  "summary",
                  "",
                  "第 " + rev + " 步生成 · " + Object.keys(results).length + " 份文件",
                ),
              );
              for (const [name, text] of Object.entries(results))
                group.append(
                  box(
                    "between",
                    btn(
                      name,
                      () =>
                        modal(
                          name,
                          code(text, "预览").el,
                          btn("下载", () => download(name, text), "cta strong", "save"),
                        ),
                      "quiet",
                      "file",
                    ),
                    tool("下载 " + name, "save", () => download(name, text)),
                  ),
                );
              return group;
            }),
          );
        }
        state = next;
        key = action.to;
        rev++;
        log.replaceChildren(code(json(envelope), "最近事件").el);
        draw();
        stage.scrollIntoView({ block: "nearest" });
      },
      () => (alert.textContent = ""),
    );
    view.restore(state);
    const row = $(".a-Row", view.el);
    if (row) row.before(alert);
    stage.replaceChildren(view.el);
    history.append(h("span", "", String(rev).padStart(2, "0"), "  ", step.title));
    if (!step.actions?.length)
      stage.append(
        box("actions", btn("再试一次", reset, "cta outline", "refresh"), cta("#cases", "更多案例")),
      );
  }
  reset();
  return box(
    "wrap section",
    a("#cases", "quiet", icon("left", 15), "工作台案例"),
    heading(
      r.category,
      r.title,
      r.summary,
      btn("复制链接", () => copy(location.href), "quiet", "copy"),
      btn("下载案例", () => download(r.id + ".json", json(r)), "quiet", "save"),
    ),
    box(
      "info",
      icon("local", 17),
      "浏览器模拟 · 只在当前页面保留数据。提交与回执均为演示，离开页面会重置。",
    ),
    box(
      "split demo",
      stage,
      box(
        "panel activity",
        box("between", title("操作记录"), btn("重新开始", reset, "quiet", "refresh")),
        history,
        files,
        log,
      ),
    ),
  );
}
const palettes = [
  ["球场橙", "#ff6826", "#ae3909", "#c8410b", "#ffa575", "#ff9157"],
  ["群青蓝", "#547bff", "#204dd3", "#204dd3", "#94b7ff", "#97bcff"],
  ["松石绿", "#00a388", "#006957", "#006957", "#61dfb8", "#67d9b9"],
];
let updateTheme = () => {};
function themes() {
  let choice = 0,
    radius = 10,
    height = 40;
  const host = box(
    "preview theme-preview",
    card(data.surface, () => toast("预览成功，未发送数据")).el,
  );
  const css = code("", "CSS · 复制到 app.css 末尾");
  const sizes = h("output", "");
  const slider = h("input", {
    type: "range",
    min: 0,
    max: 20,
    value: 10,
    oninput: (e) => {
      radius = +e.target.value;
      updateTheme();
    },
  });
  const colors = box(
    "actions",
    palettes.map(([label, color], i) => {
      const b = btn(
        label,
        () => {
          choice = i;
          updateTheme();
        },
        "chip swatch",
      );
      b.prepend(h("i", { style: "background:" + color }));
      return b;
    }),
  );
  updateTheme = () => {
    const [, brand, accent, solid, night, bright] = palettes[choice];
    const vars = {
      "--brand": brand,
      "--accent": dark ? night : accent,
      "--solid": dark ? bright : solid,
      "--height": height + "px",
      "--radius": radius + "px",
      "--gap": height - 24 + "px",
    };
    for (const [k, v] of Object.entries(vars)) host.style.setProperty(k, v);
    host.style.setProperty("--tint", "color-mix(in srgb,var(--brand) 10%,var(--panel))");
    sizes.textContent = radius + " px";
    Array.from(colors.children).forEach((b, i) =>
      b.setAttribute("aria-pressed", String(i === choice)),
    );
    css.update(
      ":root, :host {\n" +
        Object.entries({ ...vars, "--accent": accent, "--solid": solid })
          .map(([k, v]) => "  " + k + ": " + v + ";")
          .join("\n") +
        '\n}\n:root[data-mode="dark"], :host([data-mode="dark"]) {\n  --accent: ' +
        night +
        ";\n  --solid: " +
        bright +
        ";\n}",
    );
  };
  updateTheme();
  const brandColors = [
    ["纸白", "#F7F7F3"],
    ["墨黑", "#14191F"],
    ["球场橙", "#FF6826"],
    ["焦点蓝", "#204DD3"],
  ];
  return box(
    "wrap section",
    heading(
      "Wuji Design",
      "设计与主题",
      "从一枚 W 开始，把篮球的活力和技术手记的留白带进工作台。",
      cta("theme.css", "查看样式", "outline", "code"),
    ),
    box(
      "split studio",
      box(
        "panel settings",
        title("定制卡片"),
        h("strong", "", "强调色"),
        colors,
        h("label", "a-Slider", h("span", "", "圆角", sizes), slider),
        h("strong", "", "控件密度"),
        tabs({ compact: "紧凑", regular: "标准", airy: "宽松" }, "regular", (k) => {
          height = { compact: 36, regular: 40, airy: 48 }[k];
          updateTheme();
        }),
        css.el,
      ),
      host,
    ),
    box(
      "sub",
      title("无极积木 · 品牌规范"),
      note(
        "无极积木是品牌。工作台搭建是第一条业务线，包含组件库、工作台编辑器和案例。Workbench Studio Harness 是这条业务线的开源项目。",
      ),
    ),
    box(
      "signature",
      h("img", { src: "brand/wordmark.svg", alt: "无极积木 Wuji Blocks" }),
      h("img", { src: "brand/inverse.svg", alt: "深色背景组合标志" }),
    ),
    box(
      "colors",
      brandColors.map(([label, c]) =>
        h(
          "button",
          { class: "color", onclick: () => copy(c) },
          h("i", { style: "background:" + c }),
          label,
          h("code", "", c),
        ),
      ),
    ),
    box(
      "grid rules",
      [
        ["01　形状", "两侧立柱和中央折角拼成 W。保留一个笔画宽的留白，缩至 24 px 仍能辨认。"],
        ["02　用色", "纸白铺底，墨黑承载信息。球场橙标记品牌，深橙用于操作，蓝色描出键盘焦点。"],
        [
          "03　字体",
          "界面用系统黑体，标题 32 px，正文 14 px。代码用等宽字。技术封面用粗黑体短标题。",
        ],
        ["04　间距", "以 4 px 为单位。字段间距 16 px，卡片内边距 24 px，操作区允许换行。"],
        ["05　反馈", "交互过渡 160 ms，按下位移 1 px。尊重减少动态效果设置，错误要给出文字原因。"],
        ["06　语气", "按钮写清动作和对象。用「退回补图注」告诉读者下一步发生什么。"],
      ].map(([t, d]) => box("panel", h("strong", "", t), note(d))),
    ),
    box(
      "actions",
      a("wuji-brand.zip", "cta strong", icon("save", 16), "下载品牌标志"),
      cta("mark.svg", "W 标志", "outline", "jump"),
      cta("stack.svg", "品牌插画", "outline", "jump"),
      cta("#start", "使用主题", "outline"),
    ),
  );
}
function start() {
  return box(
    "wrap section guide",
    heading("Get started", "快速上手", "先试一张卡，再把它放进你的网页、聊天窗口或本机工作台。"),
    box(
      "split",
      box(
        "panel",
        title("01　把卡片嵌进网页"),
        note("下载独立示例，解压后在该目录启动静态服务。打开 http://localhost:8080 即可操作。"),
        h(
          "a",
          { class: "cta strong", href: "wuji-card.zip", download: true },
          icon("save", 17),
          "下载卡片示例",
        ),
        code("python -m http.server 8080 --bind 127.0.0.1", "Shell").el,
      ),
      box(
        "panel",
        title("02　监听操作事件"),
        note("用组件详情的「完整消息」替换 card.json。宿主负责权限、版本检查和业务操作。"),
        code(
          '<workbench-card></workbench-card>\n<script type="module">\n  import "./embed.js";\n  const el = document.querySelector("workbench-card");\n  el.messages = await (await fetch("./card.json")).json();\n  el.addEventListener("workbench-action", e => {\n    console.log(e.detail);\n  });\n</script>',
          "HTML",
        ).el,
      ),
    ),
    box(
      "panel",
      title("03　在本机搭建工作台"),
      note(
        "安装 Python 3.11+、Git 和 uv。运行后访问 http://localhost:18028，在画布里编辑流程。另开终端运行 uv run wh tui，接着处理同一份记录。",
      ),
      code(
        "git clone " + repo + ".git\ncd workbench-studio-harness\nuv sync --locked\nuv run wh web",
        "Shell",
      ).el,
    ),
    box(
      "panel",
      title("一起搭下一块积木"),
      note(
        "从真实工作里挑一个反复做的小步骤，写下输入、结果和需要人确认的地方。欢迎带着脱敏案例、组件提案或可复现的问题加入。",
      ),
      box(
        "actions",
        cta(repo + "/blob/main/CONTRIBUTING.md", "贡献指南", "strong", "jump"),
        cta(repo + "/issues/new/choose", "提个想法", "outline", "jump"),
        cta(repo + "/blob/main/docs/authoring.md", "写一个案例", "outline", "jump"),
      ),
    ),
  );
}
function route() {
  const [key, id] = location.hash.slice(1).split("/");
  const main = $("main");
  const section = Object.hasOwn(routes, key) ? key : "components";
  header(section);
  let page,
    name = routes[section];
  if (section === "components") {
    const c = components.find((c) => c.name === id);
    if (c) {
      name = c.title + " " + c.name;
      page = detail(c);
    } else page = home();
  } else if (section === "cases") {
    const r = cases.find((r) => r.id === id);
    if (r) {
      name = r.title;
      page = scenario(r);
    } else
      page = box(
        "wrap section",
        heading(
          "Workbench Studio Harness",
          "工作台案例",
          "选一个场景，改写示例，亲自走一遍。所有操作都留在当前页面。",
          cta(repo + "/blob/main/docs/authoring.md", "贡献案例", "outline", "jump"),
        ),
        caseGrid(cases),
      );
  } else page = section === "theme" ? themes() : start();
  document.title = name + " · " + business + " · " + brand + " " + en;
  main.replaceChildren(...[page].flat());
  main.focus({ preventScroll: true });
  window.scrollTo(0, 0);
}
export function init(input) {
  data = input;
  components = [
    "Button",
    "ChoicePicker",
    "Slider",
    "TextField",
    "CheckBox",
    "Card",
    "Row",
    "Column",
    "Divider",
    "Text",
  ].map((key) => data.components.find((c) => c.name === key));
  cases = Object.values(data.cases).map((x) => x.recipe);
  $("footer").append(
    box(
      "wrap between",
      logo(),
      box(
        "actions",
        a(repo, "quiet", "GitHub", icon("jump", 14)),
        a(repo + "/blob/main/CONTRIBUTING.md", "quiet", "参与贡献"),
        a(repo + "/blob/main/LICENSE", "quiet", "Apache-2.0"),
      ),
    ),
  );
  $(".skip").onclick = (e) => {
    e.preventDefault();
    $("main").focus();
  };
  window.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      if (!$("dialog")) search();
    }
  });
  window.addEventListener("hashchange", route);
  route();
}
