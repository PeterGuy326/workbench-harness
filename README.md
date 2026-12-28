# Workbench Harness · 工作台 Harness

**一份 JSON 定义流程，聊天卡片与终端接力完成。** 从 8 个可运行的案例中选一个，替换字段、操作和产物，就能试跑自己的工作台。

[快速上手](#快速上手) · [写一个案例](docs/authoring.md) · [把卡片嵌进聊天](docs/integration.md) · [English](docs/english.md) · [Apache-2.0](LICENSE)

![工作台案例库，包含自媒体创作、审稿、分镜和协作案例](docs/images/cases.png)

## 快速上手

需要 Python 3.11+ 和 [uv](https://docs.astral.sh/uv/)。首次安装会下载依赖。运行示例无需配置模型、平台密钥或云服务。

```sh
git clone https://github.com/PeterGuy326/workbench-harness.git
cd workbench-harness
uv sync --locked
uv run wh web
```

打开 [本机案例库](http://localhost:18028/#cases)，或在仓库目录的另一个终端运行 `uv run wh tui`。使用 pip 时可在虚拟环境中执行 `python -m pip install .`，随后直接使用 `wh`。

**第一次体验建议用「自媒体创作工作台」。**

1. 在网页改写示例稿，点「生成草稿与分镜」。分别查看公众号、知乎、头条和掘金四份草稿，以及分镜和 SRT 字幕。
2. 试一次「退回修改」，填写意见，重新生成。新旧产物按版本分开保存。
3. 核对后勾选确认，点「通过并模拟提交」。本地收件箱会登记请求，卡片停在「核对回执」。
4. 在终端按 `F3` 打开该记录，按 `Ctrl+S` 查询回执。回到网页点刷新，两个界面都会显示完成。原卡片无法重复执行提交。

![聊天中的审稿卡、文件预览入口和按版本保存的产物](docs/images/chat.png)

> 案例使用本地模板、模拟回执和示例内容。按钮不会发布文章、付款、部署、联系客户或生成虚假互动。文章转分镜产出剪辑方案和字幕，成片需另行制作。

## 五分钟写出自己的案例

在网页点击「新建案例」，可以从现有模板复制、实时预览和下载 JSON。也可以直接从命令行开始。

```sh
uv run wh init my-first
uv run wh validate my-first.json
uv run wh --cases my-first.json tui
```

生成的文件包含三个步骤。先改 `fields.task.label` 和 `steps.review.actions[0].files`，再运行看看。给正在运行的网页加载新文件，可另开一个端口。

```sh
uv run wh --cases my-first.json web --port 18029
```

[最小模板](examples/first-workbench.json) · [案例格式与校验](docs/authoring.md) · [JSON Schema](docs/case.schema.json) · [Python 接入示例](examples/agent_roundtrip.py)

## 八个内置案例

| 案例 | 练习的流程 | 本地产物 |
| --- | --- | --- |
| [自媒体创作工作台](src/workbench_harness/cases/01-creator.json) | 生成、审稿、退回、核对回执 | 四份草稿、分镜、字幕、模拟回执 |
| [图注审稿卡](src/workbench_harness/cases/02-review.json) | 按钮回传、补充说明、复审 | 图注文档 |
| [文章转分镜](src/workbench_harness/cases/03-storyboard.json) | 选择画幅、调节时长、预览节奏 | 分镜、SRT |
| [客服工单分流](src/workbench_harness/cases/04-support.json) | 问题分类、补充上下文、交接 | 交接单 |
| [资料对照笔记](src/workbench_harness/cases/05-research.json) | 对照两个来源、核对统计口径 | 研究笔记 |
| [发布前检查](src/workbench_harness/cases/06-release.json) | 核对清单、暂停整改、重新验证 | 检查单、阻塞记录 |
| [活动预算复核](src/workbench_harness/cases/07-budget.json) | 精确小数、比较上限、调整数量 | 测算表、复核意见 |
| [团队周报](src/workbench_harness/cases/08-weekly.json) | 汇总、预览、确认信息范围 | Markdown 周报 |

## 一套组件，两种交互方式

工作流将当前步骤编译为 [A2UI 1.0](https://github.com/a2ui-project/a2ui/blob/a5f9fbad4a6e1d96b323c11e38ab05cb97a8e37f/specification/v1_0/README.md) 基础目录的 **10 种组件子集**。浏览器与 Textual 终端使用同一份消息。浏览器的组件库可直接操作，支持查看组件、回传事件和整张卡片的 JSON。

| 聊天与组件库 | 终端 TUI |
| --- | --- |
| ![组件库示例](docs/images/catalog.png) | ![终端审稿界面](docs/images/terminal.png) |
| 点击按钮或输入 `/` 查看操作，普通消息作为本地备注 | `F2` 选案例 · `F3` 继续运行 · `F4` 查看产物 · `F5` 刷新 · `F6` 查看协议 |

`Tab` 切换焦点，空格勾选，`Ctrl+S` 执行主操作，`Ctrl+Q` 退出。窄终端下菜单和表单分屏切换。

只想在已有聊天产品里展示按钮和表单？启动服务后打开 [独立嵌入示例](http://localhost:18028/embed)，或阅读 [事件接口与 Web Component](docs/integration.md)。

## 状态、重试与边界

- 开始运行时保存流程快照。每次成功的操作在同一笔 SQLite 事务中写入新版本、事件和产物，备注不改变卡片版本。
- 每个按钮携带来源、事件名和版本。重复请求可以读回当前状态，过期卡片会收到 HTTP 409。模拟收件箱只用于练习，外部系统仍需独立的幂等与对账机制。
- 默认在 `~/.local/share/workbench-harness/runs.db` 保存输入与日志，设置 `XDG_DATA_HOME` 可变更数据根目录。也可以把 `--db PATH` 放在子命令前。多个界面要使用同一个数据库。
- 面向单机个人使用，只监听回环地址。数据库、导出和日志包含明文业务内容，不要填写密钥或直接公开它们。内置聊天通过命令和按钮驱动，没有接入外部大模型。

## 开发与验证

```sh
uv run wh validate
uv run pytest
uv run ruff check .
uv run python examples/agent_roundtrip.py
uv run python scripts/check_a2ui.py --fetch
```

最后一条命令按固定提交下载上游协议文件，校验 SHA-256 后核对消息、组件和事件。已有这些文件时，使用 `--dir PATH` 离线验证。前端静态资源随 Python 包分发，无需 Node 构建。

欢迎贡献小而完整的 [案例](CONTRIBUTING.md)。代码与原创示例采用 [Apache License 2.0](LICENSE)。
