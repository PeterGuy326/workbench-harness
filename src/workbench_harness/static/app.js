import { $, h, link, button, tool, icon, api, toast, badge, popup, date, codeblock } from "./ui.js";
import { studio } from "./studio.js";
import { chat } from "./chat.js";
import { library, builder, guide } from "./learn.js";
import { editorPath, workbenchPicker } from "./workbenches.js";

const themeKey = "workbench.theme";
try {
  if (localStorage.getItem(themeKey) === "light") document.documentElement.dataset.theme = "light";
} catch {
  /* Private windows may block storage. */
}
function themeButton() {
  const day = document.documentElement.dataset.theme === "light";
  const el = tool("切换到" + (day ? "深色" : "浅色") + "模式", day ? "moon" : "sun", () => {
    const next = day ? "dark" : "light";
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem(themeKey, next);
    } catch {
      /* Keep the theme for this tab. */
    }
    const replacement = themeButton();
    el.replaceWith(replacement);
    replacement.focus({ preventScroll: true });
  });
  el.classList.add("theme-button");
  return el;
}
const content = $("#content");
const side = $("#side");
const titles = {
  cases: "案例库",
  studio: "搭建画布",
  run: "交互工作台",
  catalog: "组件库",
  history: "运行记录",
  build: "JSON 编辑器",
  guide: "快速上手",
};
const menus = {
  cases: "grid",
  studio: "canvas",
  run: "chat",
  catalog: "blocks",
  build: "code",
  history: "history",
};
let cases = [],
  runs = [],
  config = {},
  routeNumber = 0;
let filter = "全部",
  query = "";
const recentRun = () => (runs.length ? "#run/" + runs[0].id : "#run");
const lastSteps = new Map();
const runEditors = new Map();
const navigate = (path) => {
  if (location.hash === path) route();
  else location.hash = path;
};
const fail = (e) => toast(e.message || "暂时无法连接本机服务", true);
function drawer(open) {
  const wasOpen = document.body.classList.contains("open");
  document.body.classList.toggle("open", open);
  $("#veil").hidden = !open;
  $("#work").inert = open;
  $(".menu-btn")?.setAttribute("aria-expanded", String(open));
  if (open) $(".bench-switch", side)?.focus({ preventScroll: true });
  else if (wasOpen) $(".menu-btn")?.focus({ preventScroll: true });
}
matchMedia("(max-width: 960px)").addEventListener("change", () => drawer(false));
$("#veil").onclick = () => drawer(false);
side.addEventListener("click", (e) => {
  if (e.target.closest("a")) drawer(false);
});
function nav(mode, id, key, picker) {
  function path(name) {
    if (name === mode) return location.hash || "#cases";
    if (name === "run") return recentRun();
    if (key && (name === "studio" || name === "build")) return editorPath(name, key, lastSteps.get(key));
    return "#" + name;
  }
  const row = (name, glyph) => {
    const anchor = link(
      path(name),
      "nav-row" + (mode === name ? " selected" : ""),
      icon(glyph, 19),
      titles[name],
    );
    if (mode === name) anchor.setAttribute("aria-current", "page");
    return anchor;
  };
  const recent = runs
    .slice(0, 5)
    .map((r) =>
      link(
        "#run/" + r.id,
        "recent" + (mode === "run" && r.id === id ? " selected" : ""),
        h("span", "dot" + (r.done ? " done" : "")),
        h("span", "", r.title, h("small", "", r.stepTitle + " · v" + r.revision)),
      ),
    );
  side.replaceChildren(
    h(
      "div",
      "side-heading",
      link(
        "#cases",
        "brand",
        h("img", { src: "/assets/mark.svg", width: 36, height: 36, alt: "" }),
        h("span", "", "Workbench", h("small", "", "STUDIO")),
      ),
      tool("关闭导航", "close", () => drawer(false)),
      picker.el,
    ),
    h(
      "nav",
      { "aria-label": "工作区" },
      Object.entries(menus).map(([name, glyph]) => row(name, glyph)),
    ),
    h(
      "section",
      "recents",
      h("div", "minihead", "最近运行", runs.length > 0 && link("#history", "", icon("next", 15))),
      recent.length ? recent : h("p", "side-empty", "运行案例后，可以在这里继续上次的步骤。"),
    ),
    h(
      "div",
      "side-foot",
      row("guide", "book"),
      h("div", "version", icon("local", 16), "本机运行", h("span", "", "v" + config.version)),
    ),
  );
}
function header(mode, title) {
  $("#top").replaceChildren(
    h(
      "div",
      "crumb",
      h(
        "button",
        {
          type: "button",
          class: "tool menu-btn",
          "aria-label": "展开导航",
          "aria-expanded": "false",
          "aria-controls": "side",
          onclick: () => drawer(true),
        },
        icon("menu", 20),
      ),
      link("#cases", "home-label", "Workbench Studio"),
      icon("next", 14),
      h("span", "page-crumb", h("small", "bench-crumb"), title || titles[mode]),
    ),
    h(
      "div",
      "top-actions",
      h("span", "online", h("i", ""), "本地模式"),
      themeButton(),
      mode === "studio"
        ? link("#guide", "btn guide-link", icon("book", 16), "快速上手")
        : mode === "build"
          ? link("#guide", "btn", "快速上手")
          : link("#studio/-", "btn primary", icon("plus", 16), "新建案例"),
    ),
  );
  document.title = (title || titles[mode]) + " · Workbench Studio Harness";
}
async function start(id) {
  if (document.body.hasAttribute("data-starting")) return;
  document.body.setAttribute("data-starting", "");
  try {
    const state = await api("/runs", { caseId: id });
    $("#modal").close();
    navigate("#run/" + state.id);
  } catch (e) {
    fail(e);
  } finally {
    delete document.body.dataset.starting;
  }
}
function flow(item) {
  const steps = h(
    "ol",
    "flow",
    item.steps.map((s) => h("li", "", s.title)),
  );
  popup(
    item.title,
    item.summary,
    h("h4", "", "流程节点"),
    steps,
    h("p", "sub", "所有操作保存在本机。可以随时离开，再从终端或聊天继续。"),
    codeblock("wh start " + item.id, "CLI"),
    h(
      "div",
      "buttons end",
      link("#build/" + item.id, "btn", icon("code", 17), "编辑 JSON"),
      link("#studio/" + item.id, "btn", icon("canvas", 17), "打开画布"),
      button("开始运行", () => start(item.id), "btn primary", null, "right"),
    ),
  );
}
function showCases() {
  const featured = cases[0];
  const tabs = h("div", { class: "tabs categories", "aria-label": "分类" });
  const search = h("input", {
    type: "search",
    id: "search",
    placeholder: "搜索案例",
    "aria-label": "搜索案例",
    value: query,
  });
  const cards = h("div", "case-grid");
  const hero = h(
    "section",
    "hero",
    h(
      "div",
      "hero-copy",
      h("div", "feature-label", h("i", ""), "精选案例", h("span", "", "/"), "01"),
      h("h2", "", featured.title),
      h("p", "", featured.summary),
      h(
        "div",
        "buttons",
        button("打开画布", () => navigate("#studio/" + featured.id), "btn hero-edit", "canvas"),
        button("开始运行", () => start(featured.id), "btn cream", "play"),
        config.creatorUrl &&
          h(
            "a",
            {
              href: config.creatorUrl,
              class: "bare light",
              target: "_blank",
              rel: "noopener noreferrer",
            },
            "本机实例",
            icon("jump", 15),
          ),
      ),
    ),
    h("div", "hero-orbits", h("i", ""), h("i", "")),
    h("img", { src: "/assets/flux.png", alt: "", width: 960, height: 740, fetchpriority: "high" }),
    h(
      "div",
      { class: "hero-map", "aria-label": "从流程节点进入画布" },
      featured.steps
        .slice(0, 3)
        .map(({ title, id }, i) =>
          h(
            "button",
            {
              type: "button",
              class: "mini-node",
              title: "在画布中打开「" + title + "」",
              onclick: () => navigate("#studio/" + featured.id + "/" + id),
            },
            h("i", "", icon([featured.icon, "review", "pen"][i], 16)),
            title,
            h("span", "port"),
          ),
        ),
    ),
    button("查看流程", () => flow(featured), "hero-more", "branch", "next"),
  );
  const update = () => {
    const main = filter === "全部" && !query.trim();
    hero.hidden = !main;
    const items = [...cases]
      .sort((a, b) => Number(!!b.savedVersion) - Number(!!a.savedVersion))
      .filter(
        (c) =>
          (!main || c.id !== featured.id) &&
          (filter === "全部" || c.category === filter) &&
          [c.title, c.summary, c.id, c.category].some((text) =>
            text.toLowerCase().includes(query.trim().toLowerCase()),
          ),
      );
    for (const tab of tabs.children)
      tab.setAttribute("aria-pressed", String(tab.dataset.value === filter));
    cards.replaceChildren(
      ...items.map((c) => {
        const open = h(
          "button",
          { type: "button", class: "card-link", onclick: () => flow(c) },
          c.title,
        );
        return h(
          "article",
          { class: "case", "data-case": c.id, "data-icon": c.icon },
          h(
            "div",
            "case-head",
            badge(c.icon, 21),
            c.savedVersion && h("small", "local-badge", "本机 · v" + c.savedVersion),
            h("span", { "aria-hidden": "true", class: "case-art" }),
          ),
          h("h3", "", open),
          h("p", "", c.summary),
          h(
            "footer",
            "",
            h("span", { title: c.category }, c.category),
            h("span", "", icon("branch", 14), c.steps.length + " 个节点"),
            link("#studio/" + c.id, "edit-case", icon("canvas", 15), "画布"),
            button("运行", () => start(c.id), "quick-run", "play"),
          ),
        );
      }),
    );
    if (!items.length)
      cards.append(
        h(
          "div",
          "empty",
          icon("search", 30),
          h("h3", "", "没找到相关案例"),
          button("重置筛选", () => {
            filter = "全部";
            search.value = query = "";
            update();
          }),
        ),
      );
    if (main)
      cards.append(
        link(
          "#studio/-",
          "case add-card",
          badge("custom", 22),
          h("h3", "", "构建你的工作台"),
          h("p", "", "复制一个案例，换成自己的字段和步骤，在这里直接试跑。"),
          h("span", "inline-link", "打开画布", icon("right", 16)),
        ),
      );
  };
  for (const label of ["全部", ...new Set(cases.map((c) => c.category))]) {
    const tab = button(
      label,
      () => {
        filter = label;
        update();
      },
      "tab",
    );
    tab.dataset.value = label;
    tabs.append(tab);
  }
  search.oninput = () => {
    query = search.value;
    update();
  };
  const heading = h(
    "div",
    "page-head",
    h(
      "div",
      "",
      h("h1", "", "案例库", h("sup", "", String(cases.length))),
      h("p", "sub", "组合流程节点，在 A2UI 聊天卡片和终端中运行。"),
    ),
    h("label", "search", icon("search"), search, h("kbd", "", "/")),
  );
  content.replaceChildren(h("div", "page", heading, hero, tabs, cards));
  update();
}
function history() {
  const list = h("div", "runs");
  const tabs = h("div", "tabs categories");
  for (const status of ["全部", "进行中", "已完成"]) {
    const btn = button(
      status,
      () => {
        for (const el of tabs.children) el.setAttribute("aria-pressed", String(el === btn));
        const filtered = runs.filter((r) => status === "全部" || r.done === (status === "已完成"));
        list.replaceChildren(
          ...filtered.map((r) =>
            link(
              "#run/" + r.id,
              "run-row",
              badge(cases.find((c) => c.id === r.caseId)?.icon || "custom", 19),
              h(
                "span",
                "run-name",
                h("b", "", r.title),
                h("small", "", r.id.slice(0, 8) + " · v" + r.revision),
              ),
              h("span", "run-step", r.stepTitle),
              h("span", "state" + (r.done ? " done" : ""), r.done ? "已完成" : "进行中"),
              h("time", "", date(r.updated)),
              icon("next", 16),
            ),
          ),
        );
        if (!filtered.length)
          list.append(
            h(
              "div",
              "empty",
              icon("history", 32),
              h("p", "", "这里还没有记录。"),
              link("#cases", "btn", "前往案例库"),
            ),
          );
      },
      "tab",
    );
    tabs.append(btn);
  }
  tabs.firstChild.click();
  content.replaceChildren(
    h(
      "div",
      "page",
      h(
        "div",
        "page-head",
        h(
          "div",
          "",
          h("h1", "", "运行记录"),
          h("p", "sub", "打开任意一次运行，查看当时的卡片、操作和产物。"),
        ),
        tool("重新加载", "refresh", route),
      ),
      tabs,
      list,
    ),
  );
}
let teardown;
async function route() {
  teardown?.();
  teardown = undefined;
  const n = ++routeNumber;
  $("#modal").close();
  drawer(false);
  const [path, id, step] = (location.hash.slice(1) || "cases").split("/");
  const mode = Object.hasOwn(titles, path) ? path : "cases";
  const active = () => routeNumber === n;
  content.className = "mode-" + mode;
  try {
    const result = await Promise.all([api("/cases"), api("/runs"), api("/health")]);
    if (!active()) return;
    [cases, runs, config] = result;
    let key;
    if (mode === "studio") key = id || cases[0].id;
    if (mode === "build") key = id || "-";
    if (mode === "run") {
      const run = runs.find((r) => r.id === id);
      key = runEditors.get(id) ?? run?.caseId;
    }
    if (key !== "-" && !cases.some((c) => c.id === key)) key = undefined;
    const switchTo = (target, key) => navigate(editorPath(target, key, lastSteps.get(key)));
    const picker = workbenchPicker({ cases, mode, key, switchTo });
    nav(mode, id, key, picker);
    header(mode);
    const ctx = {
      content,
      cases,
      active,
      dispose(fn) {
        teardown = fn;
      },
      header,
      switchTo,
      switchWorkbench: picker.open,
      openRun(runId) {
        runEditors.set(runId, key);
        navigate("#run/" + runId);
      },
      identify(info) {
        if (!active()) return;
        picker.show(info);
        if (mode === "run") return;
        if (mode === "studio" && info.stepId) {
          lastSteps.set(key, info.stepId);
          $("nav .selected", side).href = editorPath(mode, key, info.stepId);
        }
        $(".bench-crumb").textContent = info.title;
        document.title = info.title + " · " + titles[mode] + " · Workbench Studio Harness";
      },
      navigate,
      fail,
      start,
      refresh: async () => {
        const fresh = await api("/runs");
        if (active()) {
          runs = fresh;
          nav(mode, id, key, picker);
        }
      },
    };
    content.replaceChildren();
    content.scrollTop = 0;
    window.scrollTo(0, 0);
    switch (mode) {
      case "cases":
        showCases();
        break;
      case "studio":
        await studio(ctx, id || cases[0].id, step);
        break;
      case "run":
        await chat(ctx, id);
        break;
      case "catalog":
        await library(ctx);
        break;
      case "history":
        history();
        break;
      case "build":
        await builder(ctx, id);
        break;
      case "guide":
        guide(ctx);
        break;
    }
  } catch (e) {
    if (active())
      content.replaceChildren(
        h(
          "div",
          "empty",
          h("h3", "", "暂时无法打开"),
          h("p", "", e.message),
          button("重新加载", route),
          link("#cases", "bare", "回到案例库"),
        ),
      );
  }
}
window.addEventListener("hashchange", route);
window.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !$("#modal").open) drawer(false);
  if (e.key === "/" && !e.target.matches("textarea,input,select") && !$("#modal").open && $("#search")) {
    e.preventDefault();
    $("#search").focus();
  }
});
route();
