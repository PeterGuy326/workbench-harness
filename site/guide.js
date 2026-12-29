import { h, icon, link as a, button as btn, download } from "../src/workbench_harness/static/ui.js";
import { flow } from "./flow.js";

export const guidePages = [
  ["intro", "快速上手", "play", "开始使用", "在线体验 安装 审稿"],
  ["install", "安装与运行", "save", "开始使用", "环境 Python uv 本机 Web"],
  ["create", "创建工作台", "canvas", "工作台开发", "自定义 画布 JSON Schema"],
  ["embed", "嵌入网页", "code", "工作台开发", "Web Component A2UI 聊天卡片"],
  ["terminal", "终端接力", "terminal", "工作台开发", "TUI 快捷键 CLI 恢复运行"],
  ["cli", "命令行参考", "file", "参考与社区", "wh 命令 导出"],
  ["faq", "常见问题", "chat", "参考与社区", "排错 反馈 贡献"],
];
const box = (cls, ...content) => h("div", cls, ...content);
const p = (...content) => h("p", "doc-text", ...content);
const mono = (text) => h("code", "inline-code", text);
const json = (x) => JSON.stringify(x, null, 2);
const path = (id, anchor) => "#start/" + id + (anchor ? "/" + anchor : "");
const link = (href, label) =>
  a(href, "doc-link", label, icon(href.startsWith("#") ? "right" : "jump", 14));
const save = (file, label) =>
  h("a", { href: "./" + file, class: "doc-action", download: file }, icon("save", 16), label);

function playground({ data, code, tool, copy }) {
  const spec = data.cases.review;
  const canvas = box("try-canvas"),
    inspect = box("try-inspect");
  let demo, view, last;
  const tabs = ["交互预览", "A2UI 消息", "事件"].map((label, i) =>
    btn(label, () => select(i), "try-tab", ["play", "code", "history"][i]),
  );
  function select(index) {
    tabs.forEach((tab, i) => tab.setAttribute("aria-pressed", String(i === index)));
    canvas.hidden = index !== 0;
    inspect.hidden = index === 0;
    if (index)
      inspect.replaceChildren(
        index === 2 && !last
          ? box("try-empty", icon("history", 24), "在交互预览里提交一次，事件就会出现在这里。")
          : code(
              json(index === 1 ? view.messages : last),
              index === 1 ? "当前卡片 · A2UI 1.0" : "最近一次操作 · " + last.action.name,
            ).el,
      );
  }
  function show(results = {}) {
    view = demo.render();
    const { el, key, step } = view;
    const stages = Object.keys(spec.recipe.steps);
    const now = stages.indexOf(key);
    const progress = h(
      "ol",
      { "aria-label": "审稿进度", class: "try-progress" },
      stages.map((k, i) =>
        h(
          "li",
          { "aria-current": i === now ? "step" : null, class: i < now ? "past" : "" },
          h("b", "", i < now ? icon("ok", 14) : i + 1),
          spec.recipe.steps[k].title,
        ),
      ),
    );
    const file = results["caption.md"];
    if (file) {
      canvas.replaceChildren(
        progress,
        box(
          "try-file",
          box(
            "between",
            h("strong", "", icon("review"), "caption.md"),
            tool("复制图注", "copy", () => copy(file)),
          ),
          h("pre", "", file),
          btn("下载 caption.md", () => download("caption.md", file), "doc-action", "save"),
        ),
      );
      return;
    }
    el.setAttribute("role", "group");
    el.setAttribute("aria-label", step.title + "。" + step.prompt);
    const input = el.querySelector('[name="caption"]');
    if (input) {
      input.placeholder = "说明横轴的单位和数据来源";
      input.closest("label").after(
        btn(
          "填入示例",
          () => {
            input.value = "横轴为实验时长（小时），图中数据仅作示例。";
            input.dispatchEvent(new Event("input", { bubbles: true }));
            input.focus();
          },
          "try-example",
          "pen",
        ),
      );
    }
    const note = el.querySelector("textarea");
    if (note) note.rows = 2;
    const first = el.querySelector(".a-Button");
    if (!first.classList.contains("primary")) {
      first.classList.add("primary");
      first.append(icon("right", 16));
    }
    const fact = el.querySelector(".fact");
    fact.prepend(icon(key === "review" ? "file" : "chat", 18));
    const hint = { review: "审稿人", author: "作者", check: "审稿人" };
    el.querySelector(".a-Row").prepend(
      h("span", "try-role", icon("review", 15), hint[key] + " · " + step.title),
    );
    canvas.replaceChildren(progress, el);
  }
  function reset() {
    last = null;
    demo = flow(spec, ({ results, envelope }) => {
      last = envelope;
      tabs[2].classList.add("has-event");
      show(results);
      canvas.querySelector("input, .try-file button, .a-Button")?.focus({ preventScroll: true });
      canvas.scrollIntoView({ block: "nearest" });
    });
    tabs[2].classList.remove("has-event");
    show();
    select(0);
  }
  reset();
  const recipe = { ...spec.recipe, id: "my-review", title: "我的图注审稿卡" };
  return box(
    "try",
    box(
      "try-tools",
      tabs,
      box(
        "try-more",
        tool("重置预览", "refresh", reset),
        tool("下载案例 my-review.json", "save", () => download("my-review.json", json(recipe))),
      ),
    ),
    canvas,
    inspect,
  );
}

let mounted;
export function navigateGuide(id = "intro", anchor) {
  if (!mounted || id !== mounted.id) return false;
  mounted.go(anchor);
  return true;
}

export function guide(opts) {
  const { repo, copy, data, code } = opts;
  const page = guidePages.find((item) => item[0] === opts.id) || guidePages[0];
  const [id, name, , group] = page;
  const article = box("doc-body");
  const sections = new Map();
  const direct = (key, label, cls = "") => {
    const href = path(id, key);
    return h(
      "a",
      {
        href,
        class: cls,
        onclick: (e) => {
          if (location.hash === href && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
            e.preventDefault();
            go(key);
          }
        },
      },
      label,
    );
  };
  function section(key, title, ...content) {
    const el = h(
      "section",
      { class: "doc-section", tabindex: -1 },
      h("h2", "", direct(key, title, "doc-anchor")),
      content,
    );
    sections.set(key, { el, title });
    article.append(el);
  }
  const shell = (text, label = "Terminal") => {
    const lines = text.split("\n");
    return box(
      "doc-command",
      box(
        "between",
        box("cmd-label", icon("terminal", 16), label),
        btn("复制", () => copy(text), "quiet", "copy"),
      ),
      h(
        "pre",
        { tabindex: 0 },
        lines.map((s, i) => [
          h("span", "cmd-bin", s.split(" ")[0]),
          s.slice(s.split(" ")[0].length),
          i < lines.length - 1 ? "\n" : "",
        ]),
      ),
    );
  };
  const screen = (image, alt) =>
    a(
      "./" + image,
      "doc-screen",
      h("img", {
        src: "./" + image,
        loading: "lazy",
        alt,
        width: image === "studio.png" ? 1440 : 1360,
        height: image === "studio.png" ? 1040 : 978,
      }),
    );
  const steps = (items) =>
    h(
      "dl",
      "doc-defs",
      items.map(([k, v]) => [h("dt", "", k), h("dd", "", v)]),
    );
  const jump = (keys) =>
    box(
      "doc-paths",
      keys.map((key) => {
        const [, label, glyph] = guidePages.find((d) => d[0] === key);
        return a(path(key), "doc-path", icon(glyph), label, icon("right", 16));
      }),
    );
  const install = "git clone " + repo + ".git\ncd workbench-studio-harness\nuv sync --locked";
  const web = "uv run wh web";
  const run = p(
    "保持终端打开，访问 ",
    link("http://127.0.0.1:18028/#cases", "本机案例库"),
    "。按 Ctrl + C 停止服务。",
  );
  const sources = repo + "/blob/main/";
  const headline = (desc) => article.append(h("h1", "doc-head", name), p(desc));
  const prereq = () =>
    p(
      "先安装 Git、Python 3.11 或更高版本和 ",
      link("https://docs.astral.sh/uv/getting-started/installation/", "uv"),
      "。在终端依次运行以下命令。",
    );
  const firstRun = () =>
    p("下列命令在仓库根目录执行。还没下载源码？", link(path("install"), "安装与运行"));

  if (id === "intro") {
    article.append(
      box(
        "doc-hero",
        box(
          "doc-summary",
          h("h1", "doc-head", name),
          p("用一张审稿卡，跑通你的第一个工作台。"),
          box(
            "doc-buttons",
            direct("play", [icon("play", 16), "在线体验"], "doc-action"),
            direct("local", [icon("terminal", 16), "本地运行"], "doc-action subtle"),
          ),
        ),
        h("img", { src: "./guide.svg", alt: "", width: 360, height: 197 }),
      ),
    );
    section(
      "play",
      "体验审稿流程",
      p("从「退回补图注」开始，补写图注并复审通过，即可下载 ", mono("caption.md"), "。"),
      playground(opts),
      box(
        "doc-tip",
        icon("local", 16),
        "预览只在当前页面运行。切换到「A2UI 消息」查看表单值，切换到「事件」查看提交内容。",
      ),
    );
    section(
      "local",
      "本地运行",
      prereq(),
      shell(install + "\n" + web),
      run,
      link(path("install", "import"), "加载预览中下载的案例"),
    );
    section("next", "下一步", jump(["create", "embed", "terminal"]));
  }
  if (id === "install") {
    headline("在本机启动完整工作台。网页和终端可以读写同一份运行记录。");
    section(
      "setup",
      "准备开发环境",
      prereq(),
      shell(install),
      p("安装成功后，在仓库目录执行 ", mono("uv run wh validate"), " 校验内置案例。"),
    );
    section(
      "web",
      "打开工作台",
      shell(web),
      run,
      p("在案例库选择「图注审稿卡」。打开编辑器可以查看每一步用到的字段和按钮。"),
      screen("studio.png", "工作台编辑器中的案例画布与卡片预览"),
    );
    section(
      "import",
      "加载下载的案例",
      p(
        "点击",
        link(path("intro", "play"), "在线预览"),
        "右上角的下载图标，把 ",
        mono("my-review.json"),
        " 放进仓库根目录。文件中保存流程定义，不包含预览时输入的内容。",
      ),
      shell("uv run wh validate my-review.json\nuv run wh --cases my-review.json web --port 18029"),
      p(
        "打开 ",
        link("http://127.0.0.1:18029/#cases", "18029 端口的案例库"),
        "。找到「我的图注审稿卡」。副本的 ID 是 ",
        mono("my-review"),
        "，可以和内置案例一起使用。",
      ),
    );
  }
  if (id === "create") {
    headline("从一张交接卡开始。填写交接事项，确认内容，最后生成一份文档。");
    section(
      "init",
      "生成案例",
      firstRun(),
      shell("uv run wh init my-first\nuv run wh validate my-first.json"),
      p(
        "打开生成的 ",
        mono("my-first.json"),
        "。把 title 改成「每周反馈交接」，再修改 fields.task.default 中的交接事项。",
      ),
    );
    section(
      "fields",
      "理解案例结构",
      steps([
        ["id", "工作台的唯一标识，用来区分案例。复制已有案例时先改这里。"],
        ["fields", "定义字段的名称、类型和初始值。多行文本用 paragraph，确认项用 check。"],
        ["start", "初始步骤的键，必须能在 steps 中找到。"],
        ["steps", "每一步用 show 展示内容，edit 指定输入项，actions 定义操作和去向。"],
        [
          "actions",
          "event 是事件名，to 指向下一步，require 列出必须完成的字段，files 定义输出文件。",
        ],
      ]),
      box(
        "doc-buttons",
        save("first-workbench.json", "完整案例"),
        save("case.schema.json", "JSON Schema"),
      ),
    );
    section(
      "test",
      "试跑与交付",
      shell("uv run wh validate my-first.json\nuv run wh --cases my-first.json tui"),
      p(
        "按 F2 打开列表，找到你命名的案例。填写事项，按 Ctrl + S 推进，勾选核对项后再次提交。按 F4 查看产物。",
      ),
      link(sources + "docs/authoring.md", "案例编写指南"),
    );
  }
  if (id === "embed") {
    headline("把一张可编辑的 A2UI 卡片放进自己的网页，由宿主页面接收按钮事件。");
    section(
      "download",
      "启动独立示例",
      p(
        "下载并解压示例，在包含 index.html 的目录运行下面任意一条命令。示例内含样式、卡片数据和 Web Component。",
      ),
      save("wuji-card.zip", "下载 wuji-card.zip"),
      shell("py -m http.server 8080 --bind 127.0.0.1", "Windows"),
      shell("python3 -m http.server 8080 --bind 127.0.0.1", "macOS / Linux"),
      p(
        "打开 ",
        link("http://127.0.0.1:8080/", "本机示例"),
        "。编辑卡片后点击「预览事件」，下方应出现包含 action 的 JSON。",
      ),
    );
    section(
      "html",
      "接入页面",
      p("把解压后的文件放在同一目录，在 HTML 中声明卡片，用模块脚本加载消息。"),
      code(
        '<workbench-card></workbench-card>\n<script type="module">\n  import "./embed.js";\n  const card = document.querySelector("workbench-card");\n  card.addEventListener("workbench-action", ({ detail }) => {\n    const { name, context } = detail.action;\n    console.log(name, context.revision, context);\n  });\n  card.messages = await (await fetch("./card.json")).json();\n</script>',
        "HTML",
      ).el,
    );
    section(
      "event",
      "处理事件",
      p(
        "要换成自己的卡片，在",
        link("#components", "组件库"),
        "中打开一个组件，复制「完整消息」替换示例中的 card.json，再刷新页面。",
      ),
      p(
        "点击按钮会触发 ",
        mono("workbench-action"),
        "。这个示例只展示事件。接入服务时，先在服务端验证用户权限、步骤、版本和字段，再将返回的整组新消息赋给 ",
        mono("card.messages"),
        "。",
      ),
      link(sources + "docs/integration.md", "消息格式与集成约定"),
    );
  }
  if (id === "terminal") {
    headline("用键盘处理卡片，在网页、命令行和 TUI 之间继续同一次审稿。");
    section(
      "open",
      "打开终端工作台",
      firstRun(),
      shell("uv run wh tui"),
      screen("terminal.png", "终端工作台的卡片、历史和操作面板"),
    );
    section(
      "keys",
      "快捷键",
      steps([
        ["F2 / F3", "选择案例 / 恢复历史记录"],
        ["Ctrl + S", "执行卡片主操作"],
        ["F4", "查看生成的文件"],
        ["F5 / F6", "刷新当前状态 / 查看 A2UI 消息"],
        ["Ctrl + Q", "退出终端工作台"],
      ]),
    );
    section(
      "resume",
      "继续同一次运行",
      p("退出 TUI 后，在仓库目录执行以下命令。复制返回的运行 ID，在后续命令中替换 RUN。"),
      shell("uv run wh start review"),
      shell("uv run wh act RUN request_caption --revision 1\nuv run wh tui --resume RUN"),
      p("终端应从「补图注」开始。若其他窗口已推进这次审稿，按 F5 读取最新状态。"),
    );
  }
  if (id === "cli") {
    headline("wh 命令可以启动界面，也可以单独执行案例的某一步。");
    section(
      "cases",
      "案例与校验",
      firstRun(),
      steps([
        ["cases", "列出可用的案例"],
        ["catalog", "输出组件目录与示例卡片"],
        ["init NAME", "生成 NAME.json"],
        ["validate FILE", "检查案例结构与步骤引用"],
        ["schema", "输出案例的 JSON Schema"],
      ]),
      shell("uv run wh catalog\nuv run wh validate examples/first-workbench.json"),
    );
    section(
      "runs",
      "运行与导出",
      p("先执行第一条命令，再用返回的运行 ID 替换 RUN。"),
      shell("uv run wh start review"),
      shell(
        "uv run wh show RUN\nuv run wh surface RUN\nuv run wh act RUN request_caption --revision 1\nuv run wh runs",
      ),
      p(
        "用 show 查看状态，surface 输出当前卡片消息，act 提交操作。完成审稿后，可把产物导出到新目录。",
      ),
      shell("uv run wh export RUN ./exported"),
    );
    section(
      "flags",
      "指定案例与数据库",
      p(
        "全局参数 ",
        mono("--cases"),
        " 和 ",
        mono("--db"),
        " 放在子命令前。要在多个界面间共享状态，请指定同一数据库。",
      ),
      shell("uv run wh --db demo.db --cases examples/first-workbench.json web --port 18029"),
    );
  }
  if (id === "faq") {
    headline("从预览、安装到多人接力，按遇到的问题定位。");
    section(
      "preview",
      "刷新后找不到记录？",
      p(
        "公开站的预览只在当前页面内运行。切换文档或刷新前，请先下载需要的文件。要保存每一步并在终端继续，请",
        link(path("install"), "在本机运行"),
        "。",
      ),
    );
    section(
      "address",
      "端口已被占用？",
      p("换一个空闲端口启动，然后在浏览器访问相同的端口。"),
      shell("uv run wh web --port 18029"),
    );
    section(
      "revision",
      "提示版本冲突？",
      p(
        "同一张卡片可能已经在另一端提交。在 TUI 按 F5，或在命令行运行 ",
        mono("uv run wh show RUN"),
        " 查看最新步骤。核对字段后再决定是否提交。",
      ),
    );
    section(
      "help",
      "反馈与贡献",
      p(
        "欢迎提交工作台案例、组件改进和文档修正。反馈问题时请附上版本、运行环境、复现步骤和预期结果，并移除私密内容。",
      ),
      box(
        "doc-buttons",
        link(repo + "/issues/new", "提交问题"),
        link(sources + "CONTRIBUTING.md", "贡献指南"),
      ),
    );
  }

  const index = guidePages.indexOf(page);
  const turn = (item, next) => {
    if (!item) return box("");
    const [key, label] = item;
    return a(
      path(key),
      "doc-turn",
      !next && icon("left", 17),
      box("", h("small", "", next ? "下一篇" : "上一篇"), h("strong", "", label)),
      next && icon("right", 17),
    );
  };
  const source = a(repo + "/edit/main/site/guide.js", "doc-meta", icon("pen", 15), "编辑此页");
  const feedback = a(repo + "/issues/new", "doc-meta", icon("chat", 15), "问题反馈");
  const menu = h(
    "div",
    { class: "doc-menu", "aria-label": "文档章节", role: "navigation" },
    box("doc-brand", icon("blocks", 19), "工作台搭建", h("span", "", "v" + data.version)),
    guidePages.map(([key, label, glyph, category], i) => [
      category !== guidePages[i - 1]?.[3] && h("strong", "", category),
      h(
        "a",
        { href: path(key), "aria-current": key === id ? "page" : null },
        icon(glyph, 17),
        label,
      ),
    ]),
    a(sources + "CONTRIBUTING.md", "", icon("branch", 17), "参与贡献", icon("jump", 14)),
  );
  const mobile = h(
    "select",
    {
      "aria-label": "切换文档",
      onchange: (e) => {
        location.hash = e.target.value;
      },
    },
    guidePages.map(([key, label]) =>
      h("option", { value: path(key), selected: key === id }, label),
    ),
  );
  const rail = h(
    "div",
    { class: "doc-rail", role: "navigation", "aria-label": "本页目录" },
    h("strong", "", "本页目录"),
    box(
      "doc-toc",
      [...sections].map(([key, item]) => (item.link = direct(key, item.title))),
    ),
    source,
    feedback,
  );
  article.prepend(
    box(
      "doc-crumb",
      icon("book", 16),
      a("#start", "", "开发文档"),
      icon("next", 13),
      h("span", "", group),
      box("doc-switch", icon("menu", 16), mobile),
      box(
        "doc-copy",
        btn("复制 Markdown", () => copy(markdown(article)), "doc-meta", "file"),
        btn("复制链接", () => copy(location.href), "doc-meta", "copy"),
      ),
    ),
  );
  article.append(box("doc-pager", turn(guidePages[index - 1]), turn(guidePages[index + 1], true)));
  const el = box("manual", box("doc-side", menu), article, rail);
  let anchorAtBottom;
  function track() {
    const top = document.querySelector("header").getBoundingClientRect().bottom + 52;
    let active = sections.values().next().value;
    const atBottom =
      window.scrollY > 0 &&
      window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
    if (!atBottom) anchorAtBottom = undefined;
    for (const item of sections.values())
      if (item.el.getBoundingClientRect().top <= top || atBottom) active = item;
    if (atBottom && anchorAtBottom) active = anchorAtBottom;
    for (const item of sections.values()) {
      if (item === active) item.link.setAttribute("aria-current", "location");
      else item.link.removeAttribute("aria-current");
    }
  }
  function go(anchor) {
    const item = sections.get(anchor);
    anchorAtBottom = item;
    if (item) {
      item.el.focus({ preventScroll: true });
      item.el.scrollIntoView();
    } else window.scrollTo(0, 0);
    track();
  }
  mounted = { id, go };
  window.addEventListener("scroll", track, { passive: true });
  window.addEventListener("resize", track);
  const frame = requestAnimationFrame(() => go(opts.anchor));
  return {
    name,
    el,
    dispose() {
      mounted = null;
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", track);
      window.removeEventListener("resize", track);
    },
  };
}

// Serialize the public documentation only. Never copy a reader's live form or event data.
function markdown(article) {
  const tick = String.fromCharCode(96);
  const fence = tick.repeat(3);
  function render(el) {
    if (el.nodeType === Node.TEXT_NODE) return el.textContent;
    if (el.matches(".doc-crumb, .doc-pager, button, svg, img")) return "";
    if (el.matches(".try")) return "";
    if (el.matches(".doc-command, .code")) {
      const lang = el.matches(".code") ? "html" : "sh";
      return fence + lang + "\n" + el.querySelector("pre").textContent + "\n" + fence;
    }
    const children = Array.from(el.childNodes, render).filter(Boolean);
    const inline = children.join("");
    switch (el.tagName) {
      case "H1":
        return "# " + inline;
      case "H2":
        return "## " + el.textContent;
      case "A":
        return el.matches(".doc-screen")
          ? "![" + el.firstChild.alt + "](" + el.href + ")"
          : "[" + inline + "](" + el.href + ")";
      case "CODE":
        return tick + inline + tick;
      case "P":
        return inline;
      case "DT":
        return "- **" + inline + "** ";
      case "DD":
        return inline + "\n";
      case "DL":
        return inline.trim();
      default:
        return children.join("\n\n");
    }
  }
  return render(article) + "\n\n" + location.href;
}
