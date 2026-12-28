# 从一张交接卡开始

先想好操作者看到什么、能改什么、点击按钮后要留下什么。以一条交接记录为例，撰写人填事项，复核人可以退回或确认，确认才生成文件。

```sh
uv run wh init handoff
uv run wh validate handoff.json
uv run wh --cases handoff.json web --port 18029
```

打开 [案例库](http://localhost:18029/#cases)，搜索「第一张交接卡」。也可以进入 [编辑器](http://localhost:18029/#build)，导入定义。编辑器要求新建的案例使用与当前已加载案例不同的 ID。

想先看实际卡片，可以打开[交接流程画布](http://localhost:18029/#studio/handoff)，选择「确认事项」，边修改边对照预览。保存时更改 ID 就能在本机另存一份。详见[画布指南](studio.md)。

## 读懂一份定义

[完整交接模板](../examples/first-workbench.json) 用下面的步骤控制确认。`edit` 是这张卡片唯一能更新的字段，`show` 只用于展示。

```json
{
  "title": "确认事项",
  "prompt": "核对内容或返回修改。",
  "show": ["task"],
  "edit": ["checked"],
  "actions": [
    {
      "event": "save",
      "label": "保存",
      "to": "done",
      "require": ["checked"],
      "files": {"handoff.md": "# 交接事项\n\n{task}"}
    },
    {"event": "revise", "label": "修改", "to": "draft"}
  ]
}
```

把 `task` 换成设备名称、课程安排或工单描述，就能复用同一段复核逻辑。要添加负责人，可以在 `fields` 中加一项 `"owner": {"label": "接手人"}`，在 `draft.edit` 和 `draft.actions[0].require` 里加入 `owner`，再把 `{owner}` 写进文件模板。

| 位置 | 作用 |
| --- | --- |
| `id` | 案例唯一标识，小写英文字母开头，允许数字和短横线 |
| `title`、`category`、`summary` | 案例库中的标题、分类和搜索说明 |
| `start` | 第一个可操作步骤的键 |
| `fields` | 名称、控件类型、默认值及约束 |
| `steps` | 以步骤 ID 为键的对象，顺序决定流程面板的显示顺序 |
| `actions` | 操作列表。第一个是主操作。空列表表示流程结束 |
| `event`、`button`、`to` | 事件名、可选的来源按钮 ID 和目标步骤 |
| `require` | 本操作所要求的本步输入。非空文本必须包含有效字符，核对框必须为真 |
| `files` | 文件名和文本模板。`{字段名}` 只替换一次，不执行表达式 |

字段、事件、按钮和步骤 ID 使用小写蛇形命名。新步骤里的核对框会重新置为未选，以便每次审批都由操作者确认。文本中的换行在 JSON 字符串中写为 `\n`。

## 字段到组件

| kind | A2UI | 默认值示例 |
| --- | --- | --- |
| `text` | TextField / shortText | `"标题"`，单行，最长 240 字符 |
| `paragraph` | TextField / longText | `"两段原稿"`，最长 8000 字符 |
| `check` | CheckBox | `false` |
| `choice` | ChoicePicker | `["竖屏"]`，同时指定 `"options": ["竖屏", "横屏"]` |
| `slider` | Slider | `30`，可以设置 `minimum`、`maximum`，终端直接输入整数 |

其余组件为 Card、Column、Row、Divider、Text 和 Button。打开 [组件库](http://localhost:18028/#catalog) 试填，切到「回传」页签查看表单值。

## 产物与工具

`files` 适合交接单、笔记、检查单等文本。文件名只允许小写字母、数字、下划线和短横线，扩展名为 `.md`、`.txt`、`.json` 或 `.srt`。JSON 文件的最终内容必须可解析。对需要精确计算或生成多份文件的案例，可以选择内置 `tool`。

| 工具 | 所需字段 | 结果 |
| --- | --- | --- |
| `media` | `title`、`body`、`format` | 四种排版模板、30 秒分镜、字幕 |
| `storyboard` | `title`、`body`、`seconds` | 按阅读长度分配字幕时段，长文会节选 |
| `budget` | `unit_cost`、`limit`、`quantity` | 以十进制计算总价和差额 |
| `submit` | 无 | 在本地收件箱登记一次 |
| `verify` | 无 | 读取并确认该次登记，保存 `receipt.json` |

自定义逻辑需要在 [tools.py](../src/workbench_harness/tools.py) 编写 Python，并在 [recipe.py](../src/workbench_harness/recipe.py) 声明类型、字段和约束。案例 JSON 本身不允许执行 shell、脚本或任意网络请求。需要接外部服务时，请让受信的宿主单独处理授权、幂等、结果回查和人工复核。

## 调试

- `uv run wh validate handoff.json` 会检查未知字段、重复操作、无法到达或无法结束的步骤，以及模拟回执的先后顺序。
- [JSON Schema](case.schema.json) 适合编辑器补全。最终请以运行时校验为准，动态路径和跨字段约束需要实际验证。
- `uv run wh --cases handoff.json tui` 从文件加载模板。修改磁盘上的定义后，重启相应进程并新建一次运行。历史记录会继续使用原定义。
- `uv run wh export RUN ./saved-run` 将每个版本的文件和运行记录写进一个新目录。分享模板只需复制 `case.json`，并先检查默认值里是否有私人信息。
