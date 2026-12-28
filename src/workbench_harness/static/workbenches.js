import { badge, button, h, icon, popup } from "./ui.js";
import { edits } from "./drafts.js";

// Routes use the original template key, even after a draft gets a new ID or title.
export function editorPath(mode, key, step) {
  if (mode === "build") return key === "-" ? "#build" : "#build/" + key;
  return "#studio/" + key + (step ? "/" + step : "");
}

export function draftTitle(value, fallback) {
  try {
    const title = JSON.parse(value)?.title;
    if (typeof title === "string" && title.trim() && title.length <= 80) return title.trim();
  } catch {
    // A partial JSON edit can still be reopened and repaired.
  }
  return fallback;
}

export function choiceList(cases, drafts = edits) {
  const starter = { id: "-", title: "第一张交接卡", category: "最小模板", icon: "custom" };
  return [...cases, starter].map((item) => {
    const current = drafts.get(item.id);
    if (!current) return item;
    return { ...item, title: draftTitle(current.value, item.title), draft: true };
  });
}

export function workbenchPicker({ cases, mode, key, switchTo }) {
  const target = mode === "build" ? "build" : "studio";
  const name = h("strong", "bench-name");
  const detail = h("span", "bench-detail");
  const label = h("span", "bench-label");
  const el = button([label, name, detail], open, "bench-switch");
  el.setAttribute("aria-haspopup", "dialog");
  function show({ title, glyph, status, step } = {}) {
    const caption = title ? "当前工作台" : cases.length + " 个案例";
    const value = title || "选择工作台";
    const description = [status, step].filter(Boolean).join(" · ");
    el.dataset.icon = glyph || "custom";
    el.title = [value, description, "切换工作台"].filter(Boolean).join(" · ");
    el.setAttribute("aria-label", [caption, value, description, "切换工作台"].filter(Boolean).join("，"));
    label.replaceChildren(icon(glyph || "blocks", 15), caption, icon("down", 16));
    name.textContent = value;
    detail.textContent = description;
    detail.hidden = !description;
  }

  function open() {
    const rows = choiceList(cases).map((item) => {
      const selected = item.id === key && (mode === "studio" || mode === "build");
      const source = item.draft ? "未保存" : item.savedVersion ? "本机保存" : "";
      const description = [item.category, source].filter(Boolean).join(" · ");
      const row = button(
        [
          badge(item.icon, 18),
          h("span", "", h("b", "", item.title), h("small", "", description)),
          icon(selected ? "ok" : "next", 17),
        ],
        () => {
          dialog.close();
          if (!selected) switchTo(target, item.id);
        },
        "bench-option",
      );
      if (selected) row.setAttribute("aria-current", "true");
      row.dataset.key = item.id;
      return row;
    });
    const dialog = popup(
      "切换工作台",
      target === "build" ? "在 JSON 编辑器中打开所选工作台。" : "在画布中打开所选工作台，现有运行进度不变。",
      h("div", "bench-options", rows),
    );
  }
  show();
  return { el, show, open };
}
