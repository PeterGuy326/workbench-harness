# 把工作台接到聊天或 Agent

## 最短路径

启动 `uv run wh web`，访问 [独立卡片示例](http://localhost:18028/embed)。页面加载审稿卡，点击「退回补图注」可以看到 `request_caption` 事件。示例仅预览，不创建运行记录。

在自己的前端中，将 [embed.js](../src/workbench_harness/static/embed.js)、[surface.js](../src/workbench_harness/static/surface.js)、[ui.js](../src/workbench_harness/static/ui.js) 和 [app.css](../src/workbench_harness/static/app.css) 放进同一目录。Web Component 使用 Shadow DOM，业务动作由宿主接收。下面的代码假设宿主后端在同一源下提供相同的 API，并有一个启动按钮。

```html
<button id="start">开始审稿</button>
<workbench-card id="review"></workbench-card>
<script type="module">
  import "./embed.js";
  const view = document.querySelector("#review");
  const button = document.querySelector("#start");
  let run;
  async function post(path, data) {
    const response = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data)
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.detail);
    return result;
  }
  button.onclick = async () => {
    run = await post("/api/runs", { caseId: "review" });
    view.messages = run.surface;
  };
  view.addEventListener("workbench-action", async ({ detail }) => {
    if (!run) return;
    const current = run.id;
    try {
      const next = await post("/api/runs/" + current + "/action", detail);
      if (current === run.id) {
        run = next;
        view.messages = run.surface;
      }
    } catch (error) {
      // 保留输入，要求用户核对版本后再操作。
      console.error(error.message);
    }
  });
</script>
```

页面加载器只识别框架输出的完整卡片。服务端关闭跨源写入，单独部署的聊天产品应接入自己的后端或同源适配层。示例不包含多用户认证、租户隔离或开放互联网部署设置。

## 从命令行接入

```sh
uv run wh start review
# 将 RUN 替换成上一步输出的 id
uv run wh surface RUN
uv run wh act RUN request_caption --revision 1
uv run wh act RUN supply --revision 2 --values '{"caption":"横轴为小时，数据仅作演示。"}'
uv run wh show RUN
```

最后一步等待人工复审。用 `uv run wh tui --resume RUN` 继续，或在浏览器的运行记录里打开相同的编号。已有完整 A2UI action 可以通过 `uv run wh dispatch RUN --key client-001 < event.json` 发送。Python 调用见 [agent_roundtrip.py](../examples/agent_roundtrip.py)。

## 消息约定

每一版卡片拥有不同的 `surfaceId`。宿主直接用新卡片替换旧卡片。每张卡都是完整快照，顺序为 `createSurface`、`updateComponents` 和可选的 `updateDataModel`。`/form` 只包含当前开放的字段。点击按钮后，客户端解析 `@path` 并发送如下消息。

```json
{
  "version": "1.0",
  "action": {
    "name": "request_caption",
    "sourceComponentId": "back",
    "surfaceId": "run_example_v1",
    "timestamp": "2026-01-01T08:00:00Z",
    "context": {"revision": 1, "note": "请补充横轴单位。"}
  }
}
```

`surfaceId` 必须从实际收到的卡片读取。按钮来源、事件名、版本、可编辑字段集合和类型由服务端重新校验。工作台实现 [A2UI 1.0 基础目录](https://github.com/a2ui-project/a2ui/blob/a5f9fbad4a6e1d96b323c11e38ab05cb97a8e37f/catalogs/basic/v1/catalog.json) 的十种组件。通用远程函数、任意 Markdown 解释和增量树更新不在此子集里。

## 本机 HTTP 接口

| 请求 | 用途 |
| --- | --- |
| `GET /api/cases`、`GET /api/cases/{slug}` | 已加载的案例和完整定义 |
| `GET /api/catalog`、`GET /api/schema` | 组件与案例格式 |
| `POST /api/preview?step=review` | 提交完整案例 JSON，编译指定节点。省略 `step` 时预览起点 |
| `POST /api/library` | 保存或更新本机案例，返回带 `savedVersion` 的摘要 |
| `POST /api/custom` | 提交自定义流程定义，直接创建运行，保留案例库中的原定义 |
| `POST /api/runs` | 请求体 `{"caseId":"review"}` |
| `GET /api/runs`、`GET /api/runs/{id}` | 记录列表和单次状态 |
| `GET /api/runs/{id}/case` | 创建运行时冻结的定义 |
| `GET /api/runs/{id}/surface` | 逐行 JSON 格式的当前卡片 |
| `POST /api/runs/{id}/action` | 提交一条 action，返回下一个完整状态 |
| `POST /api/runs/{id}/notes` | 请求体 `{"text":"留给下一位复核人"}`，不推进流程 |
| `GET /api/runs/{id}/files/{revision}/{name}` | 下载指定版本的产物 |

### 保存与试运行

预览使用字段默认值，不执行操作，不新建记录。指定不存在的节点返回 404。新增案例时，在请求体的 `recipe` 中传入完整定义，将 `previous` 设为 0。更新时给出从 `GET /api/cases` 读到的当前 `savedVersion` 作为 `previous`。若 ID 已由文件占用、ID 与内置案例冲突或版本已变化，服务返回 409。请保留草稿，重新读取定义或另存为新 ID。

保存后用 `POST /api/runs` 指定已保存的案例 ID。已有的运行继续使用启动时的定义。`POST /api/custom` 可以试跑本地案例的未保存改动，不能使用内置或文件案例的 ID。

### 事件重试

请求体使用 `application/json`。同一个操作遇到响应丢失时，重发原消息，保留相同时间戳和可选的 `Idempotency-Key` 请求头。命中已完成的请求时返回当前状态与 `replayed: true`。不同内容复用同一键，或使用已失效的卡片，会收到 409。先读取最新卡片，再由操作者决定下一步。422 表示需修正字段或动作。

事件和产物在同一个 SQLite 写事务中提交。示例 `submit` 和 `verify` 共同操作本地模拟收件箱，展示了回执缺失时如何恢复。真实外部写入不受这笔本地事务保护，请使用目标系统自己的幂等键、结果查询或人工核对机制。
