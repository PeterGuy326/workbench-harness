const paths = {
  disk: "M4 3h12l5 5v13H3V3h1m3 0v7h10V4M7 21v-7h10v7M14 6v1",
  canvas: "M3 4h6v6H3zM15 14h6v6h-6zM9 7h6a3 3 0 0 1 3 3v4M6 10v4a3 3 0 0 0 3 3h6",
  fit: "M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6M8 8h8v8H8z",
  minus: "M5 12h14",
  undo: "M4 10h10a6 6 0 1 1 0 12h-3M4 10l5-5m-5 5 5 5",
  redo: "M20 10H10a6 6 0 1 0 0 12h3m7-12-5-5m5 5-5 5",
  sun: "M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5",
  moon: "M20.8 14.5A9 9 0 0 1 9.5 3.2a9 9 0 1 0 11.3 11.3Z",
  tune: "M3 6h5m4 0h9M3 18h10m4 0h4M8 4h4v4H8zm5 12h4v4h-4zM3 12h18",
  move: "M12 2v20m-4-16 4-4 4 4M8 18l4 4 4-4M2 12h20M6 8l-4 4 4 4M18 8l4 4-4 4",
  layout: "M3 3h7v5H3zM14 3h7v5h-7zM3 16h7v5H3zM14 16h7v5h-7zM6.5 8v8m11-8v8",
  trash: "M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7",

  grid: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  chat: "M20 13a6 6 0 0 1-6 6H9l-5 3v-5a6 6 0 0 1-2-4V9a6 6 0 0 1 6-6h6a6 6 0 0 1 6 6z M7 9h8M7 13h5",
  blocks: "M4 7l8-4 8 4-8 4z M3 12l9 4.5 9-4.5 M3 17l9 4.5 9-4.5",
  history: "M3 11a9 9 0 1 1 1 6M3 5v6h6 M12 7v6l3 2",
  search: "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6",
  close: "M6 6l12 12M18 6 6 18",
  plus: "M5 12h14M12 5v14",
  right: "M4 12h16M14 6l6 6-6 6",
  left: "M20 12H4m6 6-6-6 6-6",
  next: "M9 6l6 6-6 6",
  down: "M6 9l6 6 6-6",
  jump: "M5 19 19 5M6 5h13v13",
  refresh: "M3 10a9 9 0 0 1 17-2M20 3v6h-6M21 14a9 9 0 0 1-17 2M4 21v-6h6",
  book: "M12 6Q7 3 2 5v14q6-2 10 1 4-3 10-1V5q-5-2-10 1zM12 6v14",
  branch: "M4 3h6v6H4zM14 15h6v6h-6zM7 9v9h7M10 6h7v5",
  copy: "M9 9h12v12H9z M5 15H3V3h12v2",
  save: "M12 3v12M7 10l5 5 5-5M4 15v5h16v-5",
  play: "M6 4v16l14-8z",
  ok: "M4 12l5 5L20 6",
  pen: "M13 6H5a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-8M9 12 19 2l3 3-10 10-4 1zM16 5l3 3",
  review: "M13 3H5v18h14V9zM13 3v6h6M8 14l3 3 5-5",
  video: "M3 7h18v13H3zM3 7 2 4l18-3 1 4M9 3 6 7m9-5-3 5m-2 4 5 3-5 3z",
  support: "M3 14v-3a9 9 0 0 1 18 0v5a5 5 0 0 1-5 5h-4 M3 11h4v6H4a1 1 0 0 1-1-1zM21 11h-4v6h4zM10 21h3",
  research: "M10 5H4v15h11v-3 M20 9a5.5 5.5 0 1 1-11 0 5.5 5.5 0 0 1 11 0M18.5 13l4 4",
  release: "M9 3h6v4H9zM9 5H5v16h14V5h-4M8 13l3 3 5-6",
  budget: "M4 7h16v14H4a1 1 0 0 1-1-1V6a2 2 0 0 1 2-2l12-2v5 M21 12h-6a2 2 0 0 0 0 4h6z",
  report: "M4 20V4h16v16zM8 16v-4m4 4V8m4 8v-6",
  custom: "M9 4h6v5h5v6h-5v5H9v-5H4V9h5z",
  code: "M7 7l-5 5 5 5M17 7l5 5-5 5M14 3l-4 18",
  file: "M14 3H5v18h14V8zM14 3v5h5M9 12h6m-6 4h4",
  clock: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l3 2",
  terminal: "M3 4h18v16H3zM7 9l3 3-3 3M13 15h4",
  menu: "M3 6h18M3 12h18M3 18h18",
  send: "M12 20V4m-7 7 7-7 7 7",
  star: "M12 2l3 7 7 .8-5.3 4.8 1.7 7.2-6.4-3.9-6.4 3.9 1.7-7.2L2 9.8 9 9z",
  panel: "M3 4h18v16H3zm11 0v16",
  local: "M3 4h18v13H3zM8 21h8m-4-4v4",
};

export const $ = (selector, root = document) => root.querySelector(selector);
export function h(tag, attrs, ...children) {
  const el = document.createElement(tag);
  if (typeof attrs === "string") el.className = attrs;
  else
    for (const [k, v] of Object.entries(attrs || {})) {
      if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
      else if (v !== undefined && v !== null && v !== false) el.setAttribute(k, v === true ? "" : v);
    }
  for (const part of children.flat(Infinity)) {
    if (part !== null && part !== undefined && part !== false) el.append(part);
  }
  return el;
}
export function icon(key, size = 18) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  const path = document.createElementNS(ns, "path");
  for (const [k, v] of Object.entries({
    viewBox: "0 0 24 24",
    width: size,
    height: size,
    fill: "none",
    stroke: "currentColor",
    "stroke-width": 1.8,
    "stroke-linejoin": "round",
    "stroke-linecap": "round",
    "aria-hidden": "true",
  }))
    svg.setAttribute(k, v);
  path.setAttribute("d", paths[key] || paths.custom);
  svg.append(path);
  return svg;
}
export const link = (url, cls, ...content) => h("a", { href: url, class: cls }, ...content);
export function button(label, fn, cls = "btn", glyph, end) {
  return h(
    "button",
    { type: "button", class: cls, onclick: fn },
    glyph && icon(glyph, 17),
    label,
    end && icon(end, 17),
  );
}
export const tool = (label, glyph, fn) =>
  h(
    "button",
    { type: "button", class: "tool", "aria-label": label, title: label, onclick: fn },
    icon(glyph),
  );
export const pretty = (value) => JSON.stringify(value, null, 2);
export const badge = (key, size = 23) => h("span", "badge " + key, icon(key, size));
export const date = (iso) =>
  new Intl.DateTimeFormat("zh-CN", {
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(iso));
let timer;
export function toast(message, bad = false) {
  clearTimeout(timer);
  const bar = $("#toast");
  bar.replaceChildren(icon(bad ? "close" : "ok", 16), message);
  bar.hidden = false;
  bar.classList.toggle("bad", bad);
  timer = setTimeout(() => {
    bar.hidden = true;
  }, 3700);
}
export async function api(path, data, key) {
  const res = await fetch(
    "/api" + path,
    data === undefined
      ? {}
      : {
          method: "POST",
          headers: { "Content-Type": "application/json", ...(key ? { "Idempotency-Key": key } : {}) },
          body: JSON.stringify(data),
        },
  );
  const json = await res.json();
  if (!res.ok) throw Object.assign(new Error(json.detail || "加载失败"), { status: res.status });
  return json;
}
export function popup(title, detail, ...body) {
  const dialog = $("#modal");
  dialog.setAttribute("aria-label", title);
  dialog.replaceChildren(
    h(
      "header",
      "dialog-head",
      h("div", "", h("h2", "", title), detail && h("p", "sub", detail)),
      tool("关闭", "close", () => dialog.close()),
    ),
    h("div", "dialog-body", body),
  );
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
  dialog.onclick = (e) => {
    if (
      e.target === dialog &&
      (e.clientX < dialog.getBoundingClientRect().left ||
        e.clientX > dialog.getBoundingClientRect().right ||
        e.clientY < dialog.getBoundingClientRect().top ||
        e.clientY > dialog.getBoundingClientRect().bottom)
    )
      dialog.close();
  };
  return dialog;
}
export async function copy(data) {
  try {
    await navigator.clipboard.writeText(data);
    toast("已复制");
  } catch {
    popup("复制内容", "请选择下方文字手动复制。", h("textarea", { readonly: true, rows: 10 }, data));
  }
}
export function codeblock(text, lang = "JSON") {
  return h(
    "div",
    "code",
    h(
      "div",
      "code-head",
      h("span", "", lang),
      button("复制", () => copy(text), "bare", "copy"),
    ),
    h("pre", "", text),
  );
}
export function download(name, body) {
  const url = URL.createObjectURL(new Blob([body], { type: "application/json;charset=utf-8" }));
  h("a", { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
