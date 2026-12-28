import {
  $,
  api,
  badge,
  button,
  download,
  h,
  icon,
  link,
  popup,
  pretty,
  toast,
  tool,
  codeblock,
} from "./ui.js";
import { card } from "./surface.js";
import { board, outgoing } from "./graph.js";
import { draft, edits } from "./drafts.js";
import { draftTitle, editorPath } from "./workbenches.js";
import { inspector, projectSettings, terminal } from "./inspector.js";

export async function studio(
  { active, cases, content, navigate, dispose, identify, switchWorkbench, openRun },
  id,
  step,
) {
  const blank = id === "-";
  const jsonPath = editorPath("build", id);
  const buffer = await draft(cases, id);
  if (!active()) return;
  let data, diagram;
  try {
    data = JSON.parse(buffer.value);
    if (edits.has(id)) await api("/preview", data);
  } catch (e) {
    if (!active()) return;
    identify({
      title: draftTitle(buffer.value, JSON.parse(buffer.initial).title),
      glyph: "code",
      status: "检查 JSON 定义",
    });
    content.replaceChildren(
      h(
        "div",
        "empty",
        h("h2", "", "请先修正流程定义"),
        h("p", "", e.message),
        link(jsonPath, "btn primary", "回到 JSON 编辑器"),
        button("重置为原模板", () => reset(), "bare", "refresh"),
      ),
    );
    return;
  }
  if (!active()) return;
  data.fields ??= {};
  let selected = step && Object.hasOwn(data.steps, step) ? step : data.start;
  const history = [],
    future = [];
  let lastGroup = null,
    timer,
    ticket = 0,
    currentMode = "chat",
    messages = null,
    launching = false;
  const panel = h("aside", "design-panel");
  const status = h("span", { role: "status", class: "design-state" });
  const projectTitle = h("h1", "");
  const project = button(
    [projectTitle, icon("pen", 16)],
    () => projectSettings(data, buffer.conflicts, (next) => edit(() => Object.assign(data, next))),
    "design-title",
  );
  project.title = "修改案例名称、ID 和简介";
  const templates = button("切换工作台", switchWorkbench, "template-choice", null, "down");
  templates.setAttribute("aria-haspopup", "dialog");
  const undo = tool("撤销", "undo", () => restore(history, future));
  const redo = tool("重做", "redo", () => restore(future, history));
  const source = link(jsonPath, "btn", icon("code", 16), "JSON");
  const save = tool("下载案例 JSON", "save", () => download(data.id + ".json", pretty(data) + "\n"));
  const persist = button(
    "保存",
    () => projectSettings(data, buffer.conflicts, storeCase, true),
    "btn",
    "disk",
  );
  persist.title = "保存到案例库";
  const run = button("试运行", launch, "btn primary", "play");
  diagram = board(id, pick, insert);
  dispose(() => {
    ticket++;
    clearTimeout(timer);
    diagram.dispose();
  });
  const editor = h("div", "design-settings");
  const preview = h("div", "design-preview");
  const tabs = h("div", { class: "tabs design-tabs", "aria-label": "预览类型" });
  for (const [value, title, glyph] of [
    ["chat", "A2UI", "chat"],
    ["term", "终端", "terminal"],
    ["raw", "消息", "code"],
  ]) {
    const tab = button(
      title,
      () => {
        currentMode = value;
        renderPreview();
      },
      "tab",
      glyph,
    );
    tab.dataset.mode = value;
    tabs.append(tab);
  }
  panel.append(
    editor,
    h("div", "preview-head", h("b", "", "实时预览"), tabs),
    preview,
    h("p", "design-note", "预览只切换节点。试运行从首个节点开始。"),
  );
  const tools = h(
    "div",
    "design-tools",
    undo,
    redo,
    tool("重置为原模板", "refresh", reset),
    save,
    source,
    persist,
    run,
  );
  const page = h(
    "div",
    "studio",
    h(
      "div",
      "studio-head",
      h(
        "div",
        "studio-project",
        badge(data.icon || "custom", 20),
        h("div", "", project, h("div", "studio-meta", templates, status)),
      ),
      tools,
    ),
    h("div", "studio-panels", diagram.el, panel),
  );
  content.replaceChildren(page);
  render({ layout: false });
  function reset() {
    const dialog = popup(
      "重置草稿",
      "清除当前模板在这次页面会话中的编辑，已有运行记录不受影响。",
      h(
        "div",
        "buttons end",
        button("取消", () => dialog.close()),
        button(
          "重置",
          () => {
            edits.delete(id);
            diagram?.reset();
            dialog.close();
            navigate("#studio/" + id);
          },
          "btn primary",
        ),
      ),
    );
  }
  function pick(key) {
    if (!Object.hasOwn(data.steps, key)) return;
    selected = key;
    lastGroup = null;
    diagram.select(key, true);
    properties(false);
    syncUrl();
    schedule();
  }
  function syncUrl() {
    window.history.replaceState(null, "", "#studio/" + id + "/" + selected);
  }
  function properties(keep) {
    const expanded = keep && $(".node-extra", editor)?.open;
    editor.replaceChildren(inspector(data, selected, edit, insert, remove, expanded));
    if (!keep) panel.scrollTop = 0;
  }
  function render({ layout = false } = {}) {
    if (!Object.hasOwn(data.steps, selected)) selected = data.start;
    diagram.show(data, selected, layout);
    properties(false);
    syncUrl();
    refresh();
    schedule();
  }
  function snapshot() {
    return { value: pretty(data), selection: selected };
  }
  function restore(from, to) {
    if (!from.length) return;
    to.push(snapshot());
    const old = from.pop();
    data = JSON.parse(old.value);
    selected = old.selection;
    lastGroup = null;
    render({ layout: true });
  }
  function refresh() {
    const value = pretty(data);
    buffer.update(value);
    projectTitle.textContent = data.title;
    undo.disabled = !history.length;
    redo.disabled = !future.length;
  }
  function edit(mutate, { group, render: controls, layout = false, focus = null } = {}) {
    if (!group || lastGroup !== group) {
      history.push(snapshot());
      if (history.length > 50) history.shift();
    }
    future.length = 0;
    lastGroup = group;
    mutate();
    if (focus) {
      selected = focus;
      syncUrl();
    }
    if (layout) diagram.show(data, selected, true);
    else diagram.refresh(data);
    if (controls || focus) properties(!focus);
    refresh();
    schedule(group ? 210 : 0);
  }
  function insert(from, i) {
    if (Object.keys(data.steps).length >= 24) {
      toast("一个案例最多支持 24 个节点", true);
      return;
    }
    const edge = data.steps[from].actions[i],
      target = edge.to;
    let n = 1;
    while (Object.hasOwn(data.steps, "confirm_" + n)) n++;
    const key = "confirm_" + n;
    edit(
      () => {
        data.steps[key] = {
          title: "补充确认",
          prompt: "请确认上一步的内容，再继续。",
          actions: [{ event: "continue_step", label: "确认并继续", to: target }],
        };
        edge.to = key;
      },
      { focus: key, layout: true },
    );
    const title = $('[aria-label="节点标题"]', editor);
    title.focus({ preventScroll: true });
    title.select();
  }
  function remove(key) {
    const target = data.steps[key].actions[0].to;
    edit(
      () => {
        for (const step of Object.values(data.steps))
          for (const edge of outgoing(step)) if (edge.to === key) edge.to = target;
        delete data.steps[key];
      },
      { focus: target, layout: true },
    );
  }
  function report(text, kind) {
    status.dataset.kind = kind;
    status.textContent = text;
    status.toggleAttribute("data-unsaved", edits.has(id));
    persist.disabled = save.disabled = run.disabled = kind !== "valid" || launching;
  }
  function renderPreview() {
    for (const tab of tabs.children)
      tab.setAttribute("aria-pressed", String(tab.dataset.mode === currentMode));
    if (!messages) return;
    let view;
    if (currentMode === "chat") {
      view = card(messages, ({ action }) => {
        if (!messages || !active()) return;
        const edge = outgoing(data.steps[selected]).find((item) => item.event === action.name);
        if (edge) {
          pick(edge.to);
          toast("预览「" + data.steps[edge.to].title + "」 · 未执行操作");
        }
      }).el;
    } else if (currentMode === "term") view = terminal(messages);
    else view = codeblock(pretty(messages), "A2UI 1.0");
    preview.replaceChildren(view);
  }
  function schedule(delay = 0) {
    identify({
      title: data.title,
      glyph: data.icon || "custom",
      status: "搭建中",
      step: data.steps[selected].title || "未命名节点",
      stepId: selected,
    });
    const request = ++ticket;
    messages = null;
    clearTimeout(timer);
    report("校验中", "pending");
    preview.inert = true;
    if (!delay) validate(request);
    else timer = setTimeout(() => validate(request), delay);
  }
  async function validate(request) {
    if (!active() || request !== ticket) return;
    try {
      if (buffer.conflicts(data.id)) throw new Error("请在案例设置中更换 ID，避免与模板重名");
      const result = await api("/preview?step=" + encodeURIComponent(selected), data);
      if (!active() || request !== ticket) return;
      messages = result.surface;
      renderPreview();
      report(
        edits.has(id) ? "草稿未保存" : buffer.version ? "已保存 · v" + buffer.version : "校验通过",
        "valid",
      );
    } catch (e) {
      if (!active() || request !== ticket) return;
      report("需要修正", "invalid");
      preview.replaceChildren(
        h(
          "div",
          "design-error",
          h("b", "", "流程未通过校验"),
          h("p", "", e.message),
          link(jsonPath, "inline-link", "打开 JSON 编辑器", icon("right", 15)),
        ),
      );
    } finally {
      if (active() && request === ticket) preview.inert = false;
    }
  }
  async function storeCase(changes) {
    const recipe = { ...data, ...changes };
    const previous = changes.id === id ? buffer.version : 0;
    const result = await api("/library", { recipe, previous });
    if (!active()) return;
    edits.delete(id);
    diagram.remember(result.id);
    toast("已保存到案例库 · v" + result.savedVersion);
    navigate("#studio/" + result.id + "/" + selected);
  }
  async function launch() {
    if (run.disabled || launching) return;
    launching = true;
    persist.disabled = run.disabled = save.disabled = true;
    try {
      const result = blank || edits.has(id) ? await api("/custom", data) : await api("/runs", { caseId: id });
      if (active()) openRun(result.id);
    } catch (e) {
      if (active()) toast(e.message, true);
    } finally {
      launching = false;
      persist.disabled = run.disabled = save.disabled = status.dataset.kind !== "valid";
    }
  }
}
