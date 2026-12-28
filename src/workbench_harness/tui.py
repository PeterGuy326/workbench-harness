"""A native Textual renderer for the same A2UI messages used by the chat."""

import json

from textual.app import App, ComposeResult
from textual.binding import Binding
from textual.containers import Horizontal, HorizontalGroup, VerticalGroup, VerticalScroll
from textual.content import Content
from textual.screen import ModalScreen
from textual.widgets import Button, Checkbox, Footer, Input, Rule, Select, Static, TextArea

from .recipe import Problem
from .store import Store
from .surface import form_data, make_action


def text(value, classes=""):
    return Static(value, markup=False, classes=classes)


class Detail(ModalScreen):
    """Read-only inspector. The editor behind it stays mounted, including unsent input."""

    BINDINGS = [("escape", "dismiss", "返回")]

    def __init__(self, title, body):
        super().__init__()
        self.heading = title
        self.body = body

    def compose(self):
        with VerticalGroup(id="dialog"):
            yield text(self.heading, "section")
            yield TextArea(self.body, read_only=True, show_cursor=False, id="detail")
            yield Button("返回  Esc", id="close", compact=True)

    def on_button_pressed(self):
        self.dismiss()


class Renderer:
    def __init__(self, surface, narrow):
        self.nodes = {n["id"]: n for n in surface[1]["updateComponents"]["components"]}
        self.values = form_data(surface)
        self.narrow = narrow

    def draw(self, node_id="root"):
        node = self.nodes[node_id]
        kind = node["component"]
        if kind == "Card":
            return VerticalGroup(self.draw(node["child"]), classes="card")
        if kind in ("Column", "Row"):
            container = HorizontalGroup if kind == "Row" and not self.narrow else VerticalGroup
            return container(*(self.draw(k) for k in node["children"]), classes=kind.lower())
        if kind == "Text":
            value = node["text"]
            style = {"title": "title", "hint": "hint"}.get(node_id, "fact")
            return text(value.removeprefix("# ") if node_id == "title" else value, style)
        if kind == "Divider":
            return Rule()
        if kind == "Button":
            primary = node.get("variant") == "primary"
            return Button(
                Content(self.nodes[node["child"]]["text"]),
                id="act_" + node_id,
                name=node["action"]["event"]["name"],
                classes="submit" if primary else "secondary",
            )
        key = node["value"]["@path"].removeprefix("/form/")
        value = self.values[key]
        label = node["label"]
        if kind == "CheckBox":
            return Checkbox(Content(label), value, id=node_id)
        if kind == "TextField":
            widget = (
                TextArea(value, id=node_id, tab_behavior="focus")
                if node["variant"] == "longText"
                else Input(value, id=node_id, max_length=240)
            )
        elif kind == "Slider":
            label += f"   {node['min']}–{node['max']}"
            widget = Input(str(value), type="integer", max_length=5, id=node_id)
        elif kind == "ChoicePicker":
            widget = Select(
                [(Content(o["label"]), o["value"]) for o in node["options"]],
                value=value[0],
                allow_blank=False,
                id=node_id,
            )
        else:
            raise Problem(f"未知组件 {kind}")
        return VerticalGroup(text(label, "field-label"), widget)

    def read(self, app):
        values = {}
        for key in self.values:
            widget = app.query_one("#field_" + key)
            if isinstance(widget, TextArea):
                values[key] = widget.text
            elif isinstance(widget, Select):
                values[key] = [widget.value]
            elif isinstance(widget, Checkbox):
                values[key] = widget.value
            elif widget.type == "integer":
                try:
                    values[key] = int(widget.value)
                except ValueError as exc:
                    raise Problem("请输入整数") from exc
            else:
                values[key] = widget.value
        return values


class Workbench(App):
    TITLE = "Workbench Studio Harness"
    CSS_PATH = "tui.tcss"
    BINDINGS = [
        Binding("f2", "cases", "案例"),
        Binding("f3", "runs", "记录"),
        Binding("f4", "files", "产物"),
        Binding("f5", "reload", "刷新"),
        Binding("f6", "wire", "A2UI"),
        Binding("ctrl+s", "primary", "主操作", priority=True),
        Binding("ctrl+q", "quit", "退出", priority=True),
    ]

    def __init__(self, store: Store, resume: str | None = None):
        super().__init__()
        self.store = store
        self.current = store.get(resume) if resume else None
        self.renderer = None
        self.menu = "runs" if self.current else "cases"
        self.busy = False

    def compose(self) -> ComposeResult:
        yield Static("  ◈   WORKBENCH  /  STUDIO      本机工作台", id="brand")
        with Horizontal(id="body"):
            yield VerticalScroll(id="nav", can_focus=False)
            yield VerticalScroll(id="main", can_focus=False)
        yield Static("  Tab 切换字段    Enter 选定    Ctrl+S 执行主操作", id="status", markup=False)
        yield Footer()

    async def on_mount(self):
        await self.sidebar()
        await self.page()
        if not self.current:
            self.move_to_menu()

    def move_to_menu(self):
        nav = self.query_one("#nav")
        nav.display = True
        if self.size.width < 78:
            self.query_one("#main").display = False
        first = nav.query(Button).first() if nav.query(Button) else None
        if first:
            first.focus()

    async def sidebar(self):
        nav = self.query_one("#nav")
        await nav.remove_children()
        children = []
        if self.menu == "cases":
            children = [text("新建运行  /  F2", "section")]
            for i, case in enumerate(self.store.cases.values(), 1):
                children.append(
                    Button(
                        Content(f"{i:02}   {case.title}"),
                        name=case.id,
                        id="new_" + case.id,
                        classes="entry new",
                        compact=True,
                    )
                )
            children.append(Button("查看历史记录  →", id="history", classes="entry", compact=True))
        elif self.menu == "runs":
            children = [text("继续运行  /  F3", "section")]
            for run in self.store.list():
                flag = "✓" if run["done"] else "●"
                label = f"{flag}  {run['title']}\n    {run['stepTitle']} · {run['id'][:6]}"
                children.append(
                    Button(
                        Content(label),
                        name=run["id"],
                        id="run_" + run["id"],
                        classes="entry recent",
                        compact=True,
                    )
                )
            if len(children) == 1:
                children.append(text("还没有运行记录", "hint"))
            children.append(Button("＋  新建运行", id="cases", classes="entry", compact=True))
        else:
            children = [text("查看产物  /  F4", "section")]
            for i, f in enumerate(self.current["artifacts"] if self.current else []):
                children.append(
                    Button(
                        Content(f"v{f['revision']}  {f['name']}"),
                        name=str(i),
                        id=f"file_{i}",
                        classes="entry file",
                        compact=True,
                    )
                )
            if len(children) == 1:
                children.append(text("当前还没有产物", "hint"))
            children.append(Button("返回卡片", id="return", classes="entry", compact=True))
        if self.current:
            status = "已完成" if self.current["done"] else "运行中 · " + self.current["stepTitle"]
            children.insert(
                0,
                VerticalGroup(
                    text("当前工作台", "bench-label"),
                    text(self.current["title"], "bench-name"),
                    text(status, "bench-detail"),
                    id="bench",
                ),
            )
        await nav.mount(*children)
        nav.scroll_home(animate=False)

    def focus_card(self):
        main = self.query_one("#main")
        main.display = True
        if self.size.width < 78:
            self.query_one("#nav").display = False
        for widget in main.query("TextArea, Input, Select, Checkbox, Button"):
            if widget.id:
                widget.focus(scroll_visible=False)
                break
        main.scroll_home(animate=False)

    async def page(self):
        main = self.query_one("#main")
        await main.remove_children()
        self.status_line("Tab 切换字段    Enter 选定    Ctrl+S 执行主操作")
        if not self.current:
            await main.mount(
                text("Workbench Studio", "hero"),
                text("选择内置或已保存的案例，按 Enter 开始。", "lead"),
                text("01   在终端填写表单，或从聊天继续处理。", "fact"),
                text("02   用 F4 查看按版本保存的本地产物。", "fact"),
                text("03   按 F6 检查驱动当前卡片的 A2UI 消息。", "fact"),
                text("所有案例在本机运行，不会发布或发送消息。", "hint"),
            )
            return
        item = self.current
        self.renderer = Renderer(item["surface"], self.size.width < 90)
        children = [
            text(f"{item['title']}   /   v{item['revision']}    ·    {item['id'][:8]}", "section"),
        ]
        if item["events"][-1].get("summary") and len(item["events"]) > 1:
            children.append(text(item["events"][-1]["summary"], "notice"))
        children.append(self.renderer.draw())
        children.append(
            Button(f"查看产物  {len(item['artifacts'])}   /   F4", id="view-files", compact=True)
        )
        children.append(text("操作记录", "section"))
        for ev in reversed(item["events"]):
            prefix = "备注" if ev["kind"] == "note" else f"v{ev['revision']}"
            children.append(text(f"{prefix}  ·  {ev['label']}", "fact"))
        await main.mount(*children)
        self.focus_card()

    def status_line(self, message, error=False):
        status = self.query_one("#status", Static)
        status.update("  " + message)
        status.set_class(error, "error")

    async def show_menu(self, mode):
        self.menu = mode
        await self.sidebar()
        self.move_to_menu()

    async def action_cases(self):
        await self.show_menu("cases")

    async def action_runs(self):
        await self.show_menu("runs")

    async def action_files(self):
        await self.show_menu("files")

    def action_wire(self):
        if self.current:
            self.push_screen(
                Detail(
                    "A2UI  1.0   /   当前卡片",
                    json.dumps(self.current["surface"], indent=2, ensure_ascii=False),
                )
            )

    async def action_reload(self):
        if self.current:
            self.current = self.store.get(self.current["id"])
            await self.page()
            await self.sidebar()
        else:
            await self.action_runs()

    async def action_primary(self):
        if self.current and self.query_one("#main").display and self.screen is self.screen_stack[0]:
            buttons = self.query("#main .submit")
            if buttons:
                await self.submit(buttons.first().name)

    async def submit(self, event):
        if self.busy or not self.current:
            return
        self.busy = True
        try:
            values = self.renderer.read(self)
            msg = make_action(self.current["surface"], event, values)
            self.current = self.store.apply(self.current["id"], msg)
            await self.page()
            await self.sidebar()
        except Problem as error:
            self.status_line(str(error) + ("   /   F5 刷新" if error.status == 409 else ""), True)
        finally:
            self.busy = False

    async def on_button_pressed(self, event: Button.Pressed):
        b = event.button
        if b.has_class("new") or b.has_class("recent"):
            self.current = (
                self.store.create(b.name) if b.has_class("new") else self.store.get(b.name)
            )
            await self.page()
            await self.sidebar()
        elif b.has_class("submit") or b.has_class("secondary"):
            await self.submit(b.name)
        elif b.has_class("file"):
            f = self.current["artifacts"][int(b.name)]
            body = self.store.artifact(self.current["id"], f["revision"], f["name"])
            self.push_screen(Detail(f"v{f['revision']}   /   {f['name']}", body))
        elif b.id == "view-files":
            await self.action_files()
        elif b.id == "cases":
            await self.action_cases()
        elif b.id == "history":
            await self.action_runs()
        elif b.id == "return":
            if self.current:
                self.focus_card()
            else:
                await self.action_cases()
