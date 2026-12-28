import { h, link, button, icon, api, toast, pretty, codeblock, popup, download } from "./ui.js";
import { draft } from "./drafts.js";
import { choiceList, draftTitle } from "./workbenches.js";
import { card } from "./surface.js";

const head = (title, sub, tools) =>
  h("div", "page-head", h("div", "", h("h1", "", title), h("p", "sub", sub)), tools);

export async function library({ content, active }) {
  const data = await api("/catalog");
  if (!active()) return;
  const nav = h("div", "catalog-nav");
  const docs = h("div", "catalog-docs");
  const live = h("div", "catalog-live");
  const result = h("div", "event-view");
  let mode = "node",
    choice = data.components[5],
    surface;
  const response = () => {
    result.replaceChildren(codeblock(pretty(surface.actions[0].event()), "ACTION"));
  };
  const pick = (item) => {
    choice = item;
    for (const el of nav.querySelectorAll("button"))
      el.setAttribute("aria-pressed", String(el.dataset.name === item.name));
    for (const el of live.querySelectorAll("[data-component]"))
      el.classList.toggle("spot", el.dataset.component === item.name);
    const tabs = h("div", "tabs");
    for (const [slug, name] of [
      ["node", "组件"],
      ["action", "回传"],
      ["full", "整张卡片"],
    ]) {
      const tab = button(
        name,
        () => {
          mode = slug;
          pick(choice);
        },
        "tab",
      );
      tab.setAttribute("aria-pressed", String(mode === slug));
      tabs.append(tab);
    }
    response();
    docs.replaceChildren(
      h("span", "overline", "A2UI 1.0  /  BASIC"),
      h("h2", "", item.name),
      h("p", "", item.description),
      tabs,
      mode === "action" ? result : codeblock(pretty(mode === "node" ? item.node : data.surface)),
    );
  };
  surface = card(
    data.surface,
    () => {
      mode = "action";
      pick(data.components.at(-1));
      docs.scrollIntoView({ block: "nearest" });
    },
    response,
  );
  live.append(
    h("div", "demo-heading", h("b", "", "交互预览"), h("small", "sub", "不写入记录")),
    surface.el,
  );
  let last;
  for (const component of data.components) {
    if (last !== component.category) nav.append(h("h4", "", component.category));
    last = component.category;
    const tab = button(
      component.title,
      () => {
        mode = "node";
        pick(component);
      },
      "component-link",
    );
    tab.dataset.name = component.name;
    tab.append(h("small", "", component.name));
    nav.append(tab);
  }
  pick(choice);
  content.replaceChildren(
    h(
      "div",
      "page",
      head(
        "组件库",
        "选择组件，在示例卡片中试填，查看渲染定义与按钮事件。",
        h(
          "div",
          "buttons",
          link("/embed", "btn", "嵌入示例", icon("jump", 16)),
          link("#build", "btn", icon("code", 16), "试写案例"),
        ),
      ),
      h("div", "catalog", nav, live, docs),
    ),
  );
}

export async function builder({ content, active, cases, identify, switchTo, openRun }, id) {
  const key = id || "-",
    buffer = await draft(cases, key);
  if (!active()) return;
  let last = 0;
  const editor = h("textarea", {
    "aria-label": "流程 JSON",
    class: "json-editor",
    spellcheck: "false",
    wrap: "off",
    autocomplete: "off",
  });
  editor.value = buffer.value;
  const preview = h("div", "build-preview");
  const status = h("div", { role: "status", class: "validate" });
  const run = button("试运行", launch, "btn primary", "play");
  const visual = button("打开画布", () => switchTo("studio", key), "btn", "canvas");
  const templates = h(
    "select",
    {
      "aria-label": "选择模板",
      onchange: (e) => switchTo("build", e.target.value),
    },
    choiceList(cases).map((c) =>
      h(
        "option",
        { value: c.id, selected: c.id === key },
        c.title + (c.draft ? " · 未保存" : c.savedVersion ? " · 本机" : ""),
      ),
    ),
  );
  const report = (msg, error = false) => {
    status.classList.toggle("invalid", error);
    status.replaceChildren(icon(error ? "close" : "ok", 16), msg);
  };
  const current = () => JSON.parse(editor.value);
  const option = templates.selectedOptions[0];
  let title = draftTitle(buffer.value, JSON.parse(buffer.initial).title);
  function describe(info) {
    title = info.title;
    option.textContent =
      title + (editor.value !== buffer.initial ? " · 未保存" : buffer.version ? " · 本机" : "");
    identify(info);
  }
  async function validate() {
    const ticket = ++last;
    visual.disabled = run.disabled = true;
    try {
      const input = current();
      if (buffer.conflicts(input?.id)) throw new Error("请修改 id，避免与现有案例重名");
      const result = await api("/preview", input);
      if (ticket !== last || !active()) return;
      describe({
        title: result.case.title,
        glyph: result.case.icon,
        status: "编辑 JSON",
        step: result.case.steps.length + " 个节点",
      });
      const demo = card(result.surface, (event) =>
        popup("事件预览", "预览不推进流程。试运行会生成一条本地记录。", codeblock(pretty(event))),
      );
      preview.replaceChildren(
        h("h3", "", result.case.title),
        h("p", "sub", result.case.summary),
        demo.el,
        h("h4", "", "流程节点"),
        h(
          "ol",
          "flow",
          result.case.steps.map((s) => h("li", "", s.title)),
        ),
      );
      report("已通过校验 · " + result.case.steps.length + " 个节点");
      visual.disabled = run.disabled = false;
    } catch (e) {
      if (ticket === last && active()) {
        describe({ title: draftTitle(editor.value, title), glyph: "code", status: "检查 JSON 定义" });
        report(e.message, true);
        preview.replaceChildren(h("p", "sub", "修正左侧定义后，预览会自动更新。"));
      }
    }
  }
  async function launch() {
    if (run.disabled) return;
    visual.disabled = run.disabled = true;
    try {
      const result = await api("/custom", current());
      if (active()) openRun(result.id);
    } catch (e) {
      report(e.message, true);
    } finally {
      visual.disabled = run.disabled = false;
    }
  }
  let timer;
  editor.oninput = () => {
    buffer.update(editor.value);
    last++;
    visual.disabled = run.disabled = true;
    clearTimeout(timer);
    timer = setTimeout(validate, 320);
  };
  const save = button(
    "下载 JSON",
    () => {
      if (run.disabled) {
        toast("先修正流程定义再下载", true);
        return;
      }
      const value = current();
      download(value.id + ".json", pretty(value) + "\n");
    },
    "btn",
    "save",
  );
  const file = h("input", { type: "file", accept: ".json,application/json", hidden: true });
  file.onchange = async () => {
    const selected = file.files[0];
    if (!selected) return;
    if (selected.size > 131072) {
      toast("请选择 128 KiB 以内的 JSON 文件", true);
      return;
    }
    editor.value = await selected.text();
    file.value = "";
    editor.oninput();
  };
  const controls = h(
    "div",
    "editor-tools",
    templates,
    file,
    button("导入", () => file.click(), "bare", "file"),
    button(
      "格式化",
      () => {
        try {
          editor.value = pretty(current());
          editor.oninput();
        } catch {
          toast("请先修正 JSON 语法", true);
        }
      },
      "bare",
      "code",
    ),
  );
  content.replaceChildren(
    h(
      "div",
      "page",
      head(
        "JSON 编辑器",
        "改动会同步到画布。可以在画布保存案例，或下载 JSON。",
        h("div", "buttons", visual, save, run),
      ),
      h(
        "div",
        "build-grid",
        h("div", "editor", controls, editor, status),
        h(
          "div",
          "build-right",
          h(
            "div",
            "demo-heading",
            h("b", "", "首步预览"),
            link("#guide", "inline-link", "编写说明", icon("jump", 14)),
          ),
          preview,
        ),
      ),
    ),
  );
  await validate();
}

export function guide({ content }) {
  const section = (number, name, ...children) =>
    h("section", "guide-block", h("h2", "", h("span", "", number), name), children);
  content.replaceChildren(
    h(
      "div",
      "page guide",
      head("快速上手", "从第一个可运行的场景，到两个界面共用的工作台。"),
      section(
        "01",
        "选一条路径",
        h(
          "p",
          "",
          "打开案例库，点「打开画布」编辑流程。选择节点调整标题、说明、字段和动作，在右侧预览卡片。点「保存」放入本机案例库。点「试运行」才会创建运行记录。",
        ),
        h(
          "div",
          "buttons",
          link("#cases", "btn primary", "进入案例库", icon("right", 16)),
          link("#studio/-", "btn", "新建案例"),
        ),
      ),
      section(
        "02",
        "在本机启动",
        h("p", "", "在仓库目录运行。首次同步需要可用的 Python 依赖源，后续运行不依赖模型服务。"),
        codeblock("uv sync --locked\nuv run wh web\n# 在另一个终端打开\nuv run wh tui", "TERMINAL"),
        h(
          "p",
          "",
          "终端里按 F2 选择案例，F3 查看记录，F4 打开产物，F5 刷新，F6 检查 A2UI。用 Tab 移动焦点、空格勾选、Ctrl+S 执行主操作。",
        ),
      ),
      section(
        "03",
        "创建一个新流程",
        codeblock(
          "uv run wh init my-first\nuv run wh validate my-first.json\nuv run wh --cases my-first.json web --port 18029",
          "TERMINAL",
        ),
        h(
          "p",
          "",
          "fields 定义输入。steps 中的 edit 开放编辑，show 展示已保存的值。actions 里的 event 是事件名，to 是下一步，require 指定这一步必须补全的字段。没有按钮的步骤表示结束。",
        ),
        h(
          "p",
          "",
          "files 可以按 {字段名} 插入文字，例如把审核意见写入 review.md。案例文件不会执行自定义脚本。",
        ),
        link("#catalog", "inline-link", "查看组件定义", icon("right", 15)),
      ),
      section(
        "04",
        "跨界面接力",
        h(
          "p",
          "",
          "在「自媒体创作工作台」生成草稿，确认模拟提交后，打开右侧「流程」复制命令。用同一个本机数据库在终端中查询回执，再回到网页刷新。",
        ),
        h(
          "p",
          "",
          "卡片版本过期时先刷新再确认。模拟回执和所有文件都只保存在本机，不代表任何外部平台已收到内容。",
        ),
      ),
    ),
  );
}
