// Controls produce messages understood by both the site and the standalone web component.
const label = (text, initial) => ["label", text, initial];
const type = (text, ...options) => ["type", text, options];
const layout = (text, ...options) => ["layout", text, options];

export const examples = {
  Button: {
    fields: [
      label("按钮文字", "保存草稿"),
      type("按钮样式", "主要", "次要"),
      layout("事件名称", "save", "confirm", "submit"),
    ],
    hint: "用动词说明点击后的结果。每组操作只突出一个主按钮。",
    keys: "Enter 或空格触发，提交中应由宿主防止重复点击。",
  },
  ChoicePicker: {
    fields: [
      label("字段名称", "选择画幅"),
      type("选项组", "画幅", "优先级", "清晰度"),
      layout("选项个数", "3 项", "2 项"),
    ],
    hint: "适合少量互斥选项。选项名称要能脱离上下文独立理解。",
    keys: "Tab 进入选项组，用方向键切换选项。",
  },
  Slider: {
    fields: [
      label("字段名称", "视频时长（秒）"),
      type("最小值", "0", "10", "15"),
      layout("最大值", "60", "90", "120"),
    ],
    hint: "适合有上下限的整数。把单位写进字段名，同时显示当前值。",
    keys: "方向键微调，Home 和 End 跳到两个端点。",
  },
  TextField: {
    fields: [
      label("字段名称", "文章标题"),
      type("输入类型", "单行", "多行"),
      layout("初始内容", "示例文本", "留空"),
    ],
    hint: "标题用单行输入，修改意见用多行输入。字段名要明确说明需要填写什么。",
    keys: "Tab 移动焦点，多行输入中 Enter 换行。",
  },
  CheckBox: {
    fields: [
      label("确认事项", "已核对图片来源"),
      type("初始状态", "已勾选", "未勾选"),
      layout("场景", "单项", "清单"),
    ],
    hint: "每一项只确认一件事。涉及授权时应让用户主动勾选，并在服务端核验。",
    keys: "Tab 定位后按空格切换，值为 true 或 false。",
  },
  Card: {
    fields: [
      label("卡片标题", "发布前检查"),
      type("卡片内容", "确认项", "操作组", "输入框"),
      layout("辅助说明", "隐藏", "显示"),
    ],
    hint: "把同一步骤的内容、输入和操作收在一张卡片里，标题直接描述任务。",
    keys: "卡片容器本身不获取焦点。用 Tab 依次访问内部控件。",
  },
  Row: {
    fields: [
      label("主要操作", "提交审核"),
      type("子项数量", "2 项", "3 项"),
      layout("主要操作位置", "末尾", "开头"),
    ],
    hint: "适合并列操作。窄屏会自动换行，请把关联最强的操作放在一起。",
    keys: "Tab 顺序与 children 中的组件顺序一致。",
  },
  Column: {
    fields: [
      label("标题", "新建任务"),
      type("子项数量", "3 项", "2 项"),
      layout("排列顺序", "输入在前", "核对在前"),
    ],
    hint: "按阅读顺序排列内容。先说明任务，再让用户输入或确认。",
    keys: "从上到下排列。Tab 自动跳过静态标题。",
  },
  Divider: {
    fields: [
      label("上方文本", "稿件信息"),
      type("下方内容", "说明", "确认项", "操作组"),
      layout("分隔线", "显示", "隐藏"),
    ],
    hint: "用分隔线区分内容与操作。语义相近的字段之间通常只需留白。",
    keys: "水平分隔线不进入键盘焦点顺序。",
  },
  Text: {
    fields: [
      label("文本内容", "方案已就绪"),
      type("文本样式", "标题", "正文", "辅助"),
      layout("辅助示例", "显示", "隐藏"),
    ],
    hint: "用标题说明当前步骤，辅助文字补充必要条件。内容按纯文本呈现。",
    keys: "静态文本不接收焦点。不要用它替代操作按钮。",
  },
};

export function defaults(name) {
  return Object.fromEntries(
    examples[name].fields.map(([key, , options]) => [
      key,
      Array.isArray(options) ? options[0] : options,
    ]),
  );
}

export function example(base, name, settings, previous = {}) {
  const config = defaults(name);
  const { type, layout } = settings;
  const label = settings.label.trim() || config.label;
  const nodes = [],
    children = [],
    values = {};
  const refs = { revision: 1 };
  function add(id, component, props) {
    nodes.push({ id, component, ...props });
    return id;
  }
  const text = (id, str, props) => add(id, "Text", { text: str, ...props });
  function field(key, component, label, value, props) {
    values[key] = previous[key] ?? value;
    refs[key] = { "@path": "/form/" + key };
    return add("field_" + key, component, { label, value: refs[key], ...props });
  }
  const check = (str = "已核对图片来源", initial = false) =>
    field("checked", "CheckBox", str, initial);
  const input = (label = "任务名称", value = "整理用户反馈", variant = "shortText") =>
    field("headline", "TextField", label, variant === "shortText" ? value.slice(0, 240) : value, {
      variant,
    });
  function button(event, content, primary = false) {
    const child = text("label_" + event, content);
    return add(event, "Button", {
      variant: primary ? "primary" : "default",
      child,
      action: { event: { name: event, context: { ...refs } } },
    });
  }
  function row(content = "提交审核", amount = 2, first = false) {
    const main = button("submit", content, true);
    const options = [button("cancel", "取消")];
    if (amount === 3) options.push(button("save", "暂存"));
    return add("buttons", "Row", {
      children: first ? [main, ...options] : [...options, main],
      align: "center",
    });
  }
  const caption = (str) => text("hint", str, { variant: "caption" });
  add("root", "Card", { child: "stack" });
  add("stack", "Column", { children, align: "stretch" });
  switch (name) {
    case "Button":
      children.push(button(layout, label, type === "主要"));
      break;
    case "Slider": {
      const min = Number(type),
        max = Number(layout);
      children.push(field("seconds", "Slider", label, 45, { min, max, steps: max - min }));
      values.seconds = Math.min(max, Math.max(min, values.seconds));
      break;
    }
    case "CheckBox":
      children.push(check(label, type === "已勾选"));
      if (layout === "清单") children.push(field("proof", "CheckBox", "已校对文章内容", false));
      break;
    case "ChoicePicker": {
      const list = {
        画幅: ["竖屏", "横屏", "方形"],
        优先级: ["普通", "紧急", "加急"],
        清晰度: ["标清", "高清", "超清"],
      }[type].slice(0, parseInt(layout));
      children.push(
        field("mode", "ChoicePicker", label, [list[0]], {
          variant: "mutuallyExclusive",
          displayStyle: "chips",
          options: list.map((value) => ({ label: value, value })),
        }),
      );
      if (!list.includes(values.mode[0])) values.mode = [list[0]];
      break;
    }
    case "TextField":
      children.push(
        input(
          label,
          layout === "留空" ? "" : "我的第一篇开发手记",
          type === "多行" ? "longText" : "shortText",
        ),
      );
      if (type === "单行") values.headline = values.headline.replace(/[\r\n]+/g, " ").slice(0, 240);
      break;
    case "Card":
      children.push(text("title", "# " + label));
      if (layout === "显示") children.push(caption("核对文章标题和图片来源后再提交。"));
      children.push(
        type === "确认项"
          ? check()
          : type === "操作组"
            ? row()
            : input("文章标题", "我的第一篇开发手记"),
      );
      break;
    case "Row":
      children.push(row(label, parseInt(type), layout === "开头"));
      break;
    case "Column": {
      children.push(text("title", "# " + label));
      const controls = layout === "输入在前" ? [input()] : [check()];
      if (type === "3 项") controls.push(layout === "输入在前" ? check() : input());
      children.push(...controls);
      break;
    }
    case "Divider":
      children.push(text("heading", label));
      if (layout === "显示") children.push(add("divider", "Divider", { axis: "horizontal" }));
      children.push(
        type === "说明" ? caption("上次修改由编辑保存。") : type === "确认项" ? check() : row(),
      );
      break;
    case "Text":
      children.push(
        type === "标题"
          ? text("title", "# " + label)
          : type === "正文"
            ? text("body", label)
            : text("helper", label, { variant: "caption" }),
      );
      if (layout === "显示") children.push(caption("可在工作台中查看详情。"));
      break;
    default:
      throw Error("未知组件");
  }
  const surfaceId = "run_demo_" + name.toLowerCase() + "_v1";
  const result = [
    { version: "1.0", createSurface: { surfaceId, catalogId: base[0].createSurface.catalogId } },
    { version: "1.0", updateComponents: { surfaceId, components: nodes } },
  ];
  if (Object.keys(values).length)
    result.push({ version: "1.0", updateDataModel: { surfaceId, path: "/form", value: values } });
  return result;
}

// Keep editable data outside executable JS, including literal closing tags in user text.
export function offlineHtml(bundle, messages) {
  const data = JSON.stringify(messages, null, 2).replaceAll("<", "\\u003c");
  return (
    '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>无极积木 · 组件示例</title><style>' +
    bundle.css +
    '</style><main></main><script id="messages" type="application/json">' +
    data +
    "</script><script>" +
    bundle.js +
    "</script><!--\n" +
    bundle.notice.replaceAll("--", "- -") +
    "\n--></html>"
  );
}
