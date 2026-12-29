# 无极积木 · 工作台搭建

[打开组件与案例站](https://peterguy326.github.io/workbench-studio-harness/)

Wuji Blocks 是品牌，工作台搭建是其中一条业务线。此仓库承载 Workbench Studio Harness、配套组件与案例。标志和设计变量见 [设计与主题](https://peterguy326.github.io/workbench-studio-harness/#theme)。站点和可下载的聊天卡片复用 theme.css。

## 本地预览

在仓库根目录用 Node.js 22.14+、Python 3.11+ 和 uv 执行以下命令。

```sh
npm --prefix site ci
uv run --locked python scripts/build_site.py
node --test tests/preview.test.mjs
python -m http.server 8080 --bind 127.0.0.1 --directory dist
```

访问 http://127.0.0.1:8080/workbench-studio-harness/ 。构建会替换 dist/workbench-studio-harness 目录。只将这个目录的内容部署到 gh-pages 分支根目录。相对路径和哈希导航允许从仓库子目录、独立服务器或解压后的 index.html 打开。运行下载包内的 Web Component 需要静态服务。

## 数据边界

构建只读取内置案例、组件清单和显式列出的资源。前端复用 surface.js，下载包使用原有 embed.js 和同一套样式。页面不请求后台或第三方资源。搜索与操作记录在内存中，浏览器只保存深浅模式偏好。公开站仅用浏览器内模板模拟流程，措辞和分镜选句可能与 Python 版本不同。没有账号、服务端校验、持久历史或真实提交。需要画布、TUI 和版本管理时，请启动本机工作台。

## 发布前检查

- 打开所有组件详情，核对高亮、参数、表单和事件，测试按钮的空值、纯空格、有效意见和提交中四种状态。
- 逐个走通案例，至少测试一次退回、再次生成、模拟回执和产物下载。
- 在手机和桌面宽度下检查导航与布局，使用键盘搜索、切换明暗和主题，解压 wuji-card.zip 后测试事件。
- 只发布构建产物，核对分支和公开地址，避免带入个人文稿、凭据和运行记录。

## 开发文档

[快速上手](https://peterguy326.github.io/workbench-studio-harness/#start) 和案例页共用 `flow.js` 的本地预览。章节列表在 `guide.js` 的 `guidePages` 中，章节地址为 `#start/<page>/<section>`。更新标题时请保留已有的英文路径，站内搜索直接读取章节列表。

发布前在快速上手中修改意见，切到 A2UI 消息核对字段，退回补图注后查看事件版本。再试一次退回、复审、下载和重置。确认「复制 Markdown」只包含公开文档。将下载的 my-review.json 放在仓库根目录，运行 `uv run wh validate my-review.json` 验证案例。
