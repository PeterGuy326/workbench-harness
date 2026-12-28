import { button, h, icon, popup, tool } from "./ui.js";
import { outgoing } from "./graph.js";

const types = { text: "短文本", paragraph: "长文本", choice: "单选", check: "勾选", slider: "滑块" };
const label = (text, ...items) => h("label", "design-label", h("span", "", text), items);
const option = (value, text, selected) => h("option", { value, selected }, text);
const input = (name, value, maxlength = 80, rows = 0) => {
  const el = h(rows ? "textarea" : "input", {
    "aria-label": name,
    maxlength,
    rows: rows || undefined,
    autocomplete: "off",
  });
  el.value = value;
  return el;
};
function select(name, rows, value, onchange) {
  const el = h(
    "select",
    { "aria-label": name },
    rows.map(([key, text]) => option(key, text, key === value)),
  );
  el.onchange = () => onchange(el.value);
  return el;
}

function formDialog(title, detail, fields, submit, apply) {
  const error = h("p", { role: "alert", class: "design-error", hidden: true });
  const body = h(
    "form",
    "design-form",
    fields,
    error,
    h(
      "div",
      "buttons end",
      button("取消", () => dialog.close(), "btn"),
      h("button", { type: "submit", class: "btn primary" }, submit),
    ),
  );
  const dialog = popup(title, detail, body);
  body.onsubmit = async (e) => {
    e.preventDefault();
    const submit = body.querySelector('[type="submit"]');
    if (submit.disabled) return;
    submit.disabled = true;
    try {
      await apply();
      if (body.isConnected) dialog.close();
    } catch (err) {
      error.textContent = err.message;
      error.hidden = false;
    } finally {
      submit.disabled = false;
    }
  };
}
export function projectSettings(doc, conflicts, apply, save = false) {
  const title = input("案例名称", doc.title),
    id = input("案例 ID", doc.id, 48),
    summary = input("简介", doc.summary, 200, 3);
  const category = input("分类", doc.category);
  formDialog(
    save ? "保存到案例库" : "案例设置",
    save
      ? "保存到本机，网页和终端都能打开。修改 ID 可另存为新案例。"
      : "修改副本的名称与简介。原模板不受影响。",
    [label("案例名称", title), label("案例 ID", id), label("分类", category), label("简介", summary)],
    save ? "保存案例" : "应用",
    () => {
      const next = {
        title: title.value.trim(),
        id: id.value.trim(),
        category: category.value.trim(),
        summary: summary.value.trim(),
      };
      if (Object.values(next).some((v) => !v)) throw new Error("请填写全部内容");
      if (!/^[a-z][a-z0-9-]{0,47}$/.test(next.id))
        throw new Error("ID 请用小写字母开头，仅保留小写字母、数字和短横线");
      if (conflicts(next.id)) throw new Error("ID 已被已有案例使用，请换一个");
      return apply(next);
    },
  );
}

function fieldDialog(doc, step, edit, key) {
  const field = key && doc.fields[key];
  const name = input("字段名称", field?.label || "");
  const type = h(
    "select",
    { "aria-label": "组件类型", disabled: !!field },
    Object.entries(types).map(([id, text]) => option(id, text, id === (field?.kind || "text"))),
  );
  const choices = input("单选项", field?.options?.join("\n") || "选项一\n选项二", 600, 3);
  const extra = label("每行一个选项，首项为默认值", choices);
  const initial = input("初始文本", typeof field?.default === "string" ? field.default : "", 8000, 3);
  const initialRow = label("初始文本", initial);
  function redraw() {
    extra.hidden = type.value !== "choice";
    initialRow.hidden = !["paragraph", "text"].includes(type.value);
    initial.maxLength = type.value === "text" ? 240 : 8000;
  }
  type.onchange = redraw;
  redraw();
  formDialog(
    field ? "编辑字段" : "添加输入",
    "同一个字段的名称与默认值会在引用它的节点间共享。",
    [label("字段名称", name), label("组件类型", type), extra, initialRow],
    field ? "应用" : "添加",
    () => {
      const kind = type.value,
        value = { ...field, kind, label: name.value.trim() };
      if (!value.label) throw new Error("请填写字段名称");
      if (kind === "choice") {
        value.options = choices.value
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean);
        if (
          value.options.length < 2 ||
          value.options.length > 8 ||
          new Set(value.options).size !== value.options.length ||
          value.options.some((v) => v.length > 80)
        )
          throw new Error("请填写 2 到 8 个不同的选项，每项最多 80 字");
        value.default = [value.options[0]];
      } else if (kind === "slider") value.default = field?.default ?? 50;
      else if (kind === "check") value.default = field?.default ?? false;
      else {
        value.default = initial.value;
        if (kind === "text" && (/[\n\r]/.test(value.default) || value.default.length > 240))
          throw new Error("短文本限 240 字，不能换行");
      }
      edit(
        () => {
          if (!key) {
            let n = 1;
            while (Object.hasOwn(doc.fields, "input_" + n)) n++;
            key = "input_" + n;
            (step.edit ??= []).push(key);
          }
          doc.fields[key] = value;
        },
        { render: true },
      );
    },
  );
}

function fieldRows(doc, step, edit) {
  const rows = h("div", "field-rows");
  const editable = !!outgoing(step).length;
  const add = button("添加输入", () => fieldDialog(doc, step, edit), "bare", "plus");
  add.disabled = Object.keys(doc.fields).length >= 20 || (step.edit?.length || 0) >= 10;
  rows.append(h("div", "design-row-title", h("b", "", "字段"), editable && add));
  for (const [key, field] of Object.entries(doc.fields)) {
    const value = step.edit?.includes(key) ? "edit" : step.show?.includes(key) ? "show" : "";
    const required = outgoing(step).some((a) => a.require?.includes(key));
    const modes = [
      ["", "隐藏"],
      ["show", "只读"],
    ];
    if (editable) modes.push(["edit", "输入"]);
    const mode = select("显示方式 · " + field.label, modes, value, (next) =>
      edit(
        () => {
          for (const attr of ["edit", "show"])
            if (step[attr]) step[attr] = step[attr].filter((k) => k !== key);
          if (next) (step[next] ??= []).push(key);
        },
        { render: true },
      ),
    );
    mode.disabled = required;
    if (required) mode.title = "先在操作中取消必填再更改";
    rows.append(
      h(
        "div",
        "design-row",
        h("span", { title: field.label }, field.label),
        h("small", "", types[field.kind || "text"]),
        mode,
        tool("编辑字段 · " + field.label, "pen", () => fieldDialog(doc, step, edit, key)),
      ),
    );
  }
  if (!Object.keys(doc.fields).length) rows.append(h("p", "sub", "此案例尚无字段"));
  return rows;
}
function actions(doc, key, edit, insert) {
  const step = doc.steps[key],
    items = outgoing(step);
  const list = h("div", "action-rows");
  const add = button(
    "添加分支",
    () =>
      edit(
        () => {
          let i = 1;
          while (items.some((a) => [a.event, a.button].includes("branch_" + i))) i++;
          items.push({ event: "branch_" + i, label: "新分支", to: items[0].to });
        },
        { render: true, layout: true },
      ),
    "bare",
    "plus",
  );
  add.disabled = items.length >= 4;
  list.append(h("div", "design-row-title", h("b", "", "操作与去向"), items.length > 0 && add));
  if (!items.length) list.append(h("p", "sub", "这是结束节点，没有后续操作。"));
  items.forEach((act, i) => {
    const text = input("按钮文字 " + (i + 1), act.label);
    text.oninput = () => edit(() => (act.label = text.value), { group: text });
    const targets = select(
      "下一节点 " + (i + 1),
      Object.entries(doc.steps).map(([k, v]) => [k, v.title]),
      act.to,
      (next) => edit(() => (act.to = next), { layout: true, render: true }),
    );
    const remove = tool("移除分支 " + (i + 1), "trash", () =>
      edit(() => items.splice(i, 1), { layout: true, render: true }),
    );
    const extra = tool("插入节点 " + (i + 1), "plus", () => insert(key, i));
    extra.disabled = Object.keys(doc.steps).length >= 24;
    const holder = h(
      "div",
      "transition",
      h("div", "design-row", text, icon("right", 14), targets, extra, items.length > 1 && remove),
    );
    if (step.edit?.length) {
      holder.append(
        h(
          "div",
          "required",
          h("small", "", "必填"),
          step.edit.map((k) => {
            const box = h("input", { type: "checkbox", checked: act.require?.includes(k) });
            box.onchange = () =>
              edit(
                () => {
                  act.require = box.checked
                    ? [...(act.require || []), k]
                    : (act.require || []).filter((item) => item !== k);
                },
                { render: true },
              );
            return h("label", "", box, doc.fields[k].label);
          }),
        ),
      );
    }
    list.append(holder);
  });
  return list;
}

export function inspector(doc, key, edit, insert, remove, expanded) {
  const step = doc.steps[key];
  const title = input("节点标题", step.title),
    prompt = input("节点说明", step.prompt, 500, 2);
  title.oninput = () => edit(() => (step.title = title.value), { group: title });
  prompt.oninput = () => edit(() => (step.prompt = prompt.value), { group: prompt });
  const more = h(
    "details",
    { class: "node-extra", open: expanded },
    h("summary", "", icon("tune", 15), "字段与操作", icon("down", 14)),
    fieldRows(doc, step, edit),
    actions(doc, key, edit, insert),
  );
  const canRemove = doc.start !== key && outgoing(step).length === 1 && step.actions[0].to !== key;
  const trash = tool("删除节点", "trash", () => {
    const dialog = popup(
      "删除「" + step.title + "」",
      "将前序操作连接到「" + doc.steps[step.actions[0].to].title + "」。可以撤销这次改动。",
      h(
        "div",
        "buttons end",
        button("取消", () => dialog.close()),
        button(
          "删除节点",
          () => {
            dialog.close();
            remove(key);
          },
          "btn primary",
        ),
      ),
    );
  });
  return h(
    "section",
    "design-inspector",
    h(
      "div",
      "design-row-title",
      h("b", "", icon("tune", 16), "节点设置"),
      h("code", "", key),
      canRemove && trash,
    ),
    h("div", "design-controls", label("标题", title), label("说明", prompt), more),
  );
}

// A compact terminal layout, using the same component tree as the Textual client.
export function terminal(messages) {
  const components = messages[1].updateComponents.components;
  const values = messages[2]?.updateDataModel.value || {};
  const names = new Map(components.map((n) => [n.id, n]));
  function render(id) {
    const node = names.get(id);
    switch (node.component) {
      case "Card":
        return h("div", "term-body", render(node.child));
      case "Column":
      case "Row":
        return h("div", "term-" + node.component, node.children.map(render));
      case "Text":
        return h(
          "div",
          "term-text " + (id === "title" || id === "hint" ? id : ""),
          node.text.replace(/^# /, ""),
        );
      case "Button":
        return h("span", "term-btn " + node.variant, names.get(node.child).text);
      case "Divider":
        return h("hr", "");
      default: {
        const value = values[node.value["@path"].slice(6)];
        if (node.component === "CheckBox")
          return h("div", "term-field", (value ? "[x] " : "[ ] ") + node.label);
        return h(
          "div",
          "term-field",
          node.label,
          h("div", "term-value", Array.isArray(value) ? value[0] + " ▾" : String(value)),
        );
      }
    }
  }
  return h(
    "div",
    "terminal",
    h("div", "term-cap", "◈   WORKBENCH  /  STUDIO"),
    render("root"),
    h("div", "term-shortcuts", "F2 案例   F3 记录   ^S 主操作"),
  );
}
