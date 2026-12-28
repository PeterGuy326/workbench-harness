// Browser-only equivalents for the bundled examples. Never run external tools.
export function display(value) {
  return typeof value === "boolean"
    ? value
      ? "是"
      : "否"
    : Array.isArray(value)
      ? value.join("、")
      : String(value);
}
function story({ body, title, format, seconds = 30 }) {
  const lines = [];
  for (const sentence of body.split(/(?<=[。！？!?；;])|\n+/)) {
    let rest = Array.from(sentence.trim());
    while (rest.length) {
      const last = rest.slice(6, 21).findLastIndex((ch) => "，,、 ".includes(ch));
      const n = rest.length <= 21 ? rest.length : last < 0 ? 20 : last + 7;
      lines.push(rest.splice(0, n).join("").trim());
    }
  }
  if (!lines.length) throw Error("请补齐原稿");
  const count = Math.min(lines.length, Math.floor(seconds / 3));
  const selected = Array.from(
    { length: count },
    (_, i) => lines[Math.round((i * (lines.length - 1)) / Math.max(1, count - 1))],
  );
  const total = selected.reduce((acc, s) => acc + Math.max(5, s.length), 0);
  const stamp = (ms) => new Date(ms).toISOString().slice(11, 23).replace(".", ",");
  const moves = [
    "用实物特写引出问题",
    "切到操作画面，突出当前动作",
    "并排对照前后变化",
    "停在细节上，标出关键位置",
  ];
  const plan = [
    "# " + title,
    format[0] + " · " + seconds + " 秒 · " + count + " 个镜头",
    "字幕节选自原稿，请核对语义和衔接。",
  ];
  const subtitles = [];
  let start = 0,
    weight = 0;
  for (const [i, s] of selected.entries()) {
    weight += Math.max(5, s.length);
    const end = 1000 * (i + 1) + Math.round(((seconds - count) * 1000 * weight) / total);
    const move = i === count - 1 && i > 0 ? "回到开场画面，留足阅读时间" : moves[i % 4];
    plan.push(
      "## " +
        (i + 1) +
        "　" +
        start / 1000 +
        "–" +
        end / 1000 +
        " 秒\n\n" +
        move +
        "\n\n字幕　" +
        s,
    );
    subtitles.push([i + 1, stamp(start) + " --> " + stamp(end), s].join("\n"));
    start = end;
  }
  return { "storyboard.md": plan.join("\n\n"), "captions.srt": subtitles.join("\n\n") + "\n" };
}
function drafts(v) {
  const title = v.title.trim(),
    body = v.body.trim();
  const first = body.split(/(?<=[。！？!?])|\n/)[0].slice(0, 100);
  const sections = body
    .split("\n")
    .map((t) => t.trim())
    .filter(Boolean)
    .map(
      (p, i) =>
        "## " +
        String(i + 1).padStart(2, "0") +
        "　" +
        p.slice(0, 14).replace(/[，。！]+$/, "") +
        "\n\n" +
        p,
    );
  return {
    "wechat.md": "# " + title + "\n\n" + body + "\n\n---\n\n如果你也试过，哪一步最值得保留？",
    "zhihu.md":
      "# 关于「" +
      title.replace(/[？?。]+$/, "") +
      "」，实践中有哪些细节？\n\n先说我观察到的现象。\n\n> " +
      first +
      "\n\n## 具体过程\n\n" +
      body +
      "\n\n## 适用范围\n\n这是一份个人记录，欢迎补充不同条件下的结果。",
    "toutiao.md":
      "# " +
      title +
      "，过程里有哪些发现？\n\n" +
      sections.join("\n\n") +
      "\n\n你通常会怎样处理这个问题？",
    "juejin.md":
      "# 实践笔记 · " +
      title +
      "\n\n## 背景和过程\n\n" +
      body +
      "\n\n## 复现清单\n\n- [ ] 写清前置条件\n- [ ] 记录限制和失败的尝试",
    ...story(v),
  };
}
function budget({ unit_cost, quantity, limit }) {
  const cents = (s) => {
    if (!/^\d{1,8}(\.\d{1,2})?$/.test(s.trim()) || Number(s) <= 0)
      throw Error("单价和上限需为正数，最多 8 位整数、2 位小数");
    return Math.round(Number(s) * 100);
  };
  const sum = cents(unit_cost) * quantity,
    delta = cents(limit) - sum;
  return {
    "budget.md":
      "# 预算测算\n\n合计 " +
      (sum / 100).toFixed(2) +
      " 元，" +
      (delta >= 0 ? "剩余" : "超出") +
      (Math.abs(delta) / 100).toFixed(2) +
      " 元。",
  };
}
export function produce(action, v) {
  const files =
    action.tool === "media"
      ? drafts(v)
      : action.tool === "storyboard"
        ? story(v)
        : action.tool === "budget"
          ? budget(v)
          : {};
  for (const [name, t] of Object.entries(action.files || {}))
    files[name] = t.replace(/\{(\w+)\}/g, (_, key) => display(v[key]));
  return files;
}
