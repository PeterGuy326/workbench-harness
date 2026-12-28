# 贡献一个可复现的案例

优先从可以独立验证的场景开始。一次交接、一次退回、一次回执核对都可以成为完整案例。

1. 用 `uv run wh init your-case` 创建模板，或从画布下载 JSON。使用原创的虚构数据，去掉私人稿件、账号、内部链接和运行记录。
2. 用 `uv run wh validate your-case.json` 检查定义。分别用 `uv run wh --cases your-case.json tui` 和 `uv run wh --cases your-case.json web` 跑一次。
3. 在 `src/workbench_harness/cases` 里添加 JSON，按现有文件顺序编号。把每条分支加入 `tests/test_cases.py` 的路径测试，并更新案例表与数量。
4. 如果修改了案例模型，使用 `uv run wh schema` 重新生成 `docs/case.schema.json`，再跑以下检查。

```sh
uv run ruff format --check .
uv run ruff check .
uv run pytest
uv run python scripts/check_a2ui.py --fetch
```

修改画布或草稿逻辑后，另用 Node.js 22.14+ 执行 `node --test tests/studio.test.mjs`。

协议校验需要下载固定版本的协议文件，也可以用 `--dir` 指向已有文件。提交说明中请写明使用场景、如何复现、成功结果，以及异常时如何继续。新增的网络访问、凭据需求或外部写入请单独说明。

公开站使用同一组组件和案例。修改后请按[站点说明](site/README.md)构建并操作相关案例。新增组件也要补充预览、参数说明、键盘操作以及浅色和深色状态。
