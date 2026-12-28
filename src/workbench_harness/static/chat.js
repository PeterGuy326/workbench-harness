import {
  $,
  h,
  link,
  button,
  tool,
  api,
  icon,
  toast,
  copy,
  pretty,
  codeblock,
  badge,
  date,
  popup,
  download,
} from "./ui.js";
import { card } from "./surface.js";

const drafts = new Map();
const FILES = {
  "wechat.md": "公众号",
  "zhihu.md": "知乎",
  "toutiao.md": "今日头条",
  "juejin.md": "掘金",
  "storyboard.md": "视频分镜",
  "captions.srt": "字幕",
  "receipt.json": "模拟回执",
};
const tabs = { info: "流程", files: "产物", wire: "协议" };
const avatar = () => h("img", { width: 28, height: 28, src: "/assets/mark.svg", alt: "Harness" });

export async function chat(ctx, id) {
  const { content, active, header, cases, start, refresh, fail } = ctx;
  if (!id) {
    content.replaceChildren(
      h(
        "div",
        "empty intro",
        badge("chat", 28),
        h("h2", "", "从一张任务卡开始"),
        h("p", "sub", "选一个案例，填写卡片，点击按钮或输入 / 命令。进度会保存在这台电脑上。"),
        h(
          "div",
          "buttons",
          button("试试自媒体创作", () => start(cases[0].id), "btn primary"),
          link("#cases", "btn", "查看案例库"),
        ),
      ),
    );
    return;
  }
  if (!/^[a-f0-9]{32}$/.test(id)) throw new Error("运行编号无效");
  let state = await api("/runs/" + id);
  if (!active()) return;
  const base = "/runs/" + id;
  let selected = "info",
    busy = false,
    current,
    failed,
    formsKey;
  const feed = h("div", "feed");
  const rail = h("aside", "rail");
  const wrap = h("div", "chat-wrap");
  const message = h("div", { class: "alert", role: "alert", hidden: true });
  const commands = h("div", "commands");
  const input = h("textarea", {
    rows: 1,
    maxlength: 2000,
    placeholder: "写一条备注，或输入 / 选择操作…",
    "aria-label": "输入备注或操作",
  });

  const setBusy = (val) => {
    busy = val;
    for (const btn of wrap.querySelectorAll(".a-Button,.send,.commands button")) btn.disabled = val;
    if (current) for (const el of current.el.querySelectorAll("input,textarea")) el.disabled = val;
    input.disabled = val;
  };
  const alert = (error) => {
    message.hidden = false;
    message.replaceChildren(
      h("span", "", error.message || "提交失败，请检查本机服务"),
      error.status === 409
        ? button("刷新卡片", reload, "bare", "refresh")
        : failed
          ? button("原样重试", () => act(failed.doc, failed.key), "bare", "refresh")
          : null,
      tool("关闭", "close", () => {
        message.hidden = true;
      }),
    );
  };
  async function reload() {
    if (busy) return;
    try {
      const next = await api(base);
      if (!active()) return;
      if (drafts.has(formsKey) && next.revision !== state.revision) {
        const pending = drafts.get(formsKey);
        popup(
          "卡片已更新",
          "旧版的未提交输入保留在下方，刷新后请在新卡片中重新核对。",
          codeblock(pretty(pending), "未提交的内容"),
          button(
            "使用新卡片",
            () => {
              $("#modal").close();
              draw(next);
            },
            "btn primary",
          ),
        );
      } else {
        draw(next);
        toast("已读取最新进度");
      }
      await refresh();
    } catch (e) {
      alert(e);
    }
  }
  async function act(doc, key = crypto.randomUUID()) {
    if (busy) return;
    failed = null;
    message.hidden = true;
    setBusy(true);
    try {
      const result = await api(base + "/action", doc, key);
      drafts.delete(formsKey);
      if (!active()) return;
      if (result.events.at(-1).files?.length) selected = "files";
      else selected = "info";
      draw(result);
      if (result.replayed) toast("这次操作已处理，已读取当前进度");
      refresh().catch(fail);
    } catch (e) {
      if (!e.status || e.status >= 500) failed = { doc, key };
      if (active()) alert(e);
    } finally {
      setBusy(false);
    }
  }
  async function send() {
    const text = input.value.trim();
    if (busy || !text) return;
    if (text.startsWith("/")) {
      if (text === "/") {
        input.focus();
        suggest();
        return;
      }
      const match = current.actions.find((a) => text === "/" + a.name || text === "/" + a.label);
      if (!match) {
        alert(new Error("当前步骤没有此命令，输入 / 查看可用操作"));
        return;
      }
      input.value = "";
      suggest();
      await match.run();
      return;
    }
    setBusy(true);
    try {
      const next = await api(base + "/notes", { text });
      input.value = "";
      if (!active()) return;
      if (next.revision !== state.revision && drafts.has(formsKey)) {
        alert(Object.assign(new Error("备注已保存，当前卡片已在其他界面更新"), { status: 409 }));
      } else draw(next);
      refresh().catch(fail);
    } catch (e) {
      alert(e);
    } finally {
      setBusy(false);
    }
  }
  function suggest() {
    commands.replaceChildren();
    if (input.value.startsWith("/")) {
      for (const action of current.actions) {
        commands.append(
          button(
            action.label + "  /" + action.name,
            () => {
              input.value = "/" + action.name;
              input.focus();
            },
            "command",
          ),
        );
      }
      if (!current.actions.length) commands.append("本次运行已完成，可继续添加备注。");
    }
  }
  function mobile(tab) {
    selected = tab;
    drawPanel();
    wrap.classList.add("show-panel");
  }
  input.oninput = suggest;
  input.onkeydown = (e) => {
    if (!e.isComposing && e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  };
  const sendButton = tool("发送", "send", send);
  sendButton.classList.add("send");
  const composer = h(
    "div",
    "composer",
    message,
    commands,
    h("div", "input-box", input, sendButton),
    h("small", "", "普通消息保存为本地备注。输入 / 使用卡片操作，Shift + Enter 换行。"),
  );
  const bar = h("div", "chat-head");
  wrap.append(h("section", "conversation", bar, feed, composer), rail);
  content.replaceChildren(wrap);

  async function preview(file) {
    try {
      const url = "/api" + base + "/files/" + file.revision + "/" + file.name;
      const res = await fetch(url);
      if (!res.ok) throw new Error("未能读取文件");
      const text = await res.text();
      if (!active()) return;
      popup(
        FILES[file.name] || file.name,
        "v" + file.revision + " · " + file.name,
        h("pre", "preview", text),
        h(
          "div",
          "buttons end",
          button("复制正文", () => copy(text), "btn", "copy"),
          h("a", { href: url, download: file.name, class: "btn primary" }, icon("save", 16), "下载"),
        ),
      );
    } catch (e) {
      fail(e);
    }
  }
  function fileLink(file) {
    return h(
      "button",
      { type: "button", class: "file-link", onclick: () => preview(file) },
      icon("file", 17),
      h(
        "span",
        "",
        FILES[file.name] || file.name,
        h("small", "", file.name + " · " + file.size + " 字符"),
      ),
      icon("next", 14),
    );
  }
  function drawPanel() {
    const body = h("div", "panel-body");
    const tabsEl = h(
      "div",
      "tabs",
      Object.entries(tabs).map(([name, label]) => {
        const tab = button(
          label + (name === "files" ? " " + state.artifacts.length : ""),
          () => {
            selected = name;
            drawPanel();
          },
          "tab",
        );
        tab.setAttribute("aria-pressed", String(name === selected));
        tab.dataset.tab = name;
        return tab;
      }),
    );
    const close = tool("收起详情", "close", () => wrap.classList.remove("show-panel"));
    close.classList.add("mobile");
    rail.replaceChildren(h("div", "panel-tabs", tabsEl, close), body);
    if (selected === "files") {
      if (!state.artifacts.length)
        body.append(h("p", "sub", "执行卡片操作后，生成的文件会按版本保存在这里。"));
      let last = 0;
      for (const f of state.artifacts) {
        if (last !== f.revision) {
          last = f.revision;
          const label = state.events.find((e) => e.revision === last)?.label || "";
          body.append(h("h4", "panel-title", "v" + last + " · " + label));
        }
        body.append(fileLink(f));
      }
      if (state.artifacts.length)
        body.append(
          h("p", "sub export", "在终端导出全部版本"),
          codeblock("wh export " + id + " ./result-" + id.slice(0, 6), "CLI"),
        );
    } else if (selected === "wire") {
      const event = state.events.findLast((e) => e.kind === "action");
      body.append(
        h("h4", "panel-title", "A2UI 1.0 · 当前卡片"),
        codeblock(state.surface.map((m) => JSON.stringify(m)).join("\n"), "JSONL"),
        button(
          "打开完整卡片",
          () => popup("当前卡片", "A2UI 1.0 · v" + state.revision, codeblock(pretty(state.surface))),
          "btn",
          "code",
        ),
      );
      if (event)
        body.append(h("h4", "panel-title", "最近一次回传"), codeblock(pretty(event.request), "ACTION"));
      body.append(
        h("h4", "panel-title", "导出本次案例"),
        button(
          "下载流程 JSON",
          async () => {
            try {
              download(state.caseId + ".json", pretty(await api(base + "/case")));
            } catch (e) {
              fail(e);
            }
          },
          "btn",
          "save",
        ),
      );
    } else {
      const visited = new Set(state.events.map((e) => e.to));
      body.append(
        h("h4", "panel-title", "流程节点"),
        h(
          "ol",
          "timeline",
          state.case.steps.map((s) => {
            const current = s.id === state.step;
            const past = visited.has(s.id) && (!current || state.done);
            return h(
              "li",
              current ? "current" : past ? "past" : "",
              h("i", "", past && icon("ok", 12)),
              s.title,
              current && h("small", "", state.done ? "完成" : "当前"),
            );
          }),
        ),
      );
      if (state.receipt)
        body.append(
          h(
            "div",
            "receipt",
            h("b", "", state.receipt.confirmed ? "模拟回执已核对" : "模拟提交待核对"),
            h("code", "", state.receipt.receipt),
          ),
        );
      body.append(
        h("h4", "panel-title", "在终端继续"),
        codeblock("wh tui --resume " + id, "CLI"),
        h("h4", "panel-title", "运行编号"),
        h(
          "div",
          "run-id",
          h("code", "", id),
          tool("复制编号", "copy", () => copy(id)),
        ),
        h("small", "sub", "开始于 " + date(state.created)),
      );
    }
  }
  function draw(next) {
    state = next;
    failed = null;
    message.hidden = true;
    header("run", state.title);
    ctx.identify({
      title: state.title,
      glyph: state.case.icon,
      status: state.done ? "已完成" : "运行中",
      step: state.done ? null : state.stepTitle,
    });
    formsKey = id + ":" + state.revision;
    current = card(
      state.surface,
      (doc) => act(doc),
      (data) => {
        drafts.set(formsKey, data);
        failed = null;
        message.hidden = true;
      },
    );
    if (drafts.has(formsKey)) current.restore(drafts.get(formsKey));
    const mobilePanel = tool("打开运行详情", "panel", () => mobile("info"));
    mobilePanel.classList.add("mobile");
    bar.replaceChildren(
      badge(state.case.icon, 20),
      h(
        "div",
        "",
        h("h2", "", state.title),
        h("small", "", state.stepTitle + "  ·  v" + state.revision + "  ·  " + id.slice(0, 8)),
      ),
      h("div", "push"),
      button("产物 " + state.artifacts.length, () => mobile("files"), "btn slim", "file"),
      tool("刷新运行", "refresh", reload),
      mobilePanel,
    );
    const thread = h("div", "thread");
    const say = (text) => h("div", "agent-line", avatar(), h("p", "", text));
    for (const e of state.events) {
      if (e.kind !== "start") thread.append(h("div", "human", h("p", "", e.label)));
      if (e.summary) thread.append(say(e.summary));
      if (e.files?.length) {
        const files = state.artifacts.filter((x) => x.revision === e.revision);
        thread.append(
          h(
            "div",
            "inline-files",
            files.map((f) => button(FILES[f.name] || f.name, () => preview(f), "chip", "file")),
          ),
        );
      }
    }
    thread.append(current.el);
    if (state.done)
      thread.append(
        h(
          "div",
          "buttons",
          link("#cases", "btn", "返回案例库"),
          cases.some((c) => c.id === state.caseId) &&
            button("重新运行", () => start(state.caseId), "btn primary", "refresh"),
        ),
      );
    feed.replaceChildren(thread);
    suggest();
    drawPanel();
    requestAnimationFrame(() => {
      if (active()) {
        const anchor = current.el.previousElementSibling?.classList.contains("inline-files")
          ? current.el.previousElementSibling.previousElementSibling
          : current.el.previousElementSibling;
        const offset =
          (anchor || current.el).getBoundingClientRect().top - feed.getBoundingClientRect().top;
        feed.scrollTop = Math.min(feed.scrollHeight - feed.clientHeight, Math.max(0, offset - 16));
      }
    });
  }
  draw(state);
}
