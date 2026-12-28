"""Map a versioned workflow snapshot to the A2UI 1.0 basic catalog subset."""

from datetime import UTC, datetime
from typing import Any, Literal

from pydantic import AwareDatetime, Field, field_validator

from .recipe import Input, Key, Problem, Recipe, Strict, Value, display

CATALOG = "https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json"
VERSION = "1.0"
COMPONENTS = {
    "Card": ("卡片", "布局", "一张卡对应一个可操作的步骤，根节点为 root。"),
    "Column": ("纵向容器", "布局", "按顺序放置标题、表单、说明与操作。"),
    "Row": ("横向容器", "布局", "将同一步骤的多个操作放在一行，窄屏自动换行。"),
    "Divider": ("分隔线", "布局", "将输入与确认操作分开。"),
    "Text": ("文本", "内容", "用正文和小字展示状态、只读数据与提示。"),
    "TextField": ("文本输入", "输入", "短文本、长段落共用一个绑定值。"),
    "ChoicePicker": ("单项选择", "输入", "从给定选项中选择一个值，绑定到单元素数组。"),
    "Slider": ("数值滑杆", "输入", "整数区间内取值，在终端可直接键入。"),
    "CheckBox": ("核对框", "输入", "确认动作可要求明确勾选，服务端再次校验。"),
    "Button": ("操作按钮", "动作", "绑定允许的事件、来源组件和当前修订号。"),
}
FIELD_COMPONENT = {
    "text": "TextField",
    "paragraph": "TextField",
    "choice": "ChoicePicker",
    "check": "CheckBox",
    "slider": "Slider",
}


def now() -> str:
    return datetime.now(UTC).isoformat(timespec="milliseconds").replace("+00:00", "Z")


class Action(Strict):
    surfaceId: str = Field(max_length=100)
    sourceComponentId: Key
    name: Key
    timestamp: AwareDatetime
    context: dict[Key, Value] = Field(max_length=12)
    catalogId: Literal["https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json"] | None = (
        None
    )
    userMessage: str | None = Field(default=None, max_length=500)

    @field_validator("timestamp", mode="before")
    @classmethod
    def iso_time(cls, v):
        if isinstance(v, str):
            try:
                return datetime.fromisoformat(v)
            except ValueError as e:
                raise ValueError("timestamp 必须是带时区的 ISO 时间") from e
        return v


class Envelope(Strict):
    version: Literal["1.0"]
    action: Action


def surface_id(run_id: str, rev: int) -> str:
    return f"run_{run_id}_v{rev}"


def form_node(key: str, item: Input) -> dict[str, Any]:
    node = {
        "id": "field_" + key,
        "component": FIELD_COMPONENT[item.kind],
        "label": item.label,
        "value": {"@path": "/form/" + key},
    }
    match item.kind:
        case "text" | "paragraph":
            node["variant"] = "longText" if item.kind == "paragraph" else "shortText"
        case "choice":
            node.update(
                variant="mutuallyExclusive",
                displayStyle="chips",
                options=[{"label": v, "value": v} for v in item.options],
            )
        case "slider":
            node.update(min=item.minimum, max=item.maximum, steps=item.maximum - item.minimum)
    return node


def compile_surface(
    recipe: Recipe, step: str, values: dict, run_id: str, revision: int
) -> list[dict]:
    stage = recipe.steps[step]
    sid = surface_id(run_id, revision)
    children = ["title", "hint"]
    nodes = [
        {"id": "root", "component": "Card", "child": "stack"},
        {"id": "stack", "component": "Column", "children": children, "align": "stretch"},
        {"id": "title", "component": "Text", "text": "# " + stage.title},
        {"id": "hint", "component": "Text", "text": stage.prompt, "variant": "caption"},
    ]
    for key in stage.show:
        label = recipe.fields[key].label
        value = display(values[key]) or "未填写"
        nodes.append({"id": "fact_" + key, "component": "Text", "text": f"{label}　{value}"})
        children.append("fact_" + key)
    for key in stage.edit:
        nodes.append(form_node(key, recipe.fields[key]))
        children.append("field_" + key)
    if stage.actions:
        children.extend(["divider", "buttons"])
        nodes.extend(
            [
                {"id": "divider", "component": "Divider", "axis": "horizontal"},
                {
                    "id": "buttons",
                    "component": "Row",
                    "children": [a.source for a in stage.actions],
                    "align": "center",
                },
            ]
        )
    for i, a in enumerate(stage.actions):
        context = {"revision": revision, **{k: {"@path": "/form/" + k} for k in stage.edit}}
        label = "label_" + a.source
        nodes.extend(
            [
                {"id": label, "component": "Text", "text": a.label},
                {
                    "id": a.source,
                    "component": "Button",
                    "variant": "default" if i else "primary",
                    "child": label,
                    "action": {"event": {"name": a.event, "context": context}},
                },
            ]
        )
    result = [
        {"version": VERSION, "createSurface": {"surfaceId": sid, "catalogId": CATALOG}},
        {"version": VERSION, "updateComponents": {"surfaceId": sid, "components": nodes}},
    ]
    if stage.edit:
        result.append(
            {
                "version": VERSION,
                "updateDataModel": {
                    "surfaceId": sid,
                    "path": "/form",
                    "value": {k: values[k] for k in stage.edit},
                },
            }
        )
    return result


def form_data(surface: list[dict]) -> dict:
    return next(
        (m["updateDataModel"]["value"].copy() for m in surface if "updateDataModel" in m), {}
    )


def make_action(surface: list[dict], event: str, changes: dict | None = None) -> Envelope:
    """Resolve exactly the context offered by a button. Used by CLI and TUI."""
    fields = form_data(surface)
    changes = changes or {}
    if not changes.keys() <= fields.keys():
        raise Problem("只能更新当前卡片上可编辑的字段")
    fields.update(changes)
    for button in surface[1]["updateComponents"]["components"]:
        if button["component"] != "Button":
            continue
        act = button["action"]["event"]
        if act["name"] != event:
            continue
        context = {
            name: fields[v["@path"].removeprefix("/form/")] if isinstance(v, dict) else v
            for name, v in act["context"].items()
        }
        return Envelope.model_validate(
            {
                "version": VERSION,
                "action": {
                    "timestamp": now(),
                    "name": event,
                    "sourceComponentId": button["id"],
                    "surfaceId": surface[0]["createSurface"]["surfaceId"],
                    "context": context,
                },
            }
        )
    raise Problem("当前卡片没有这个操作")


def gallery() -> dict:
    sample = Recipe.model_validate(
        {
            "id": "sample",
            "title": "组件库",
            "category": "示范",
            "summary": "在卡片中组合组件",
            "start": "edit",
            "fields": {
                "headline": {"label": "标题", "default": "给下一次试验留一份记录"},
                "mode": {
                    "label": "画幅",
                    "kind": "choice",
                    "options": ["竖屏", "横屏"],
                    "default": ["竖屏"],
                },
                "seconds": {
                    "label": "时长（秒）",
                    "kind": "slider",
                    "minimum": 15,
                    "maximum": 90,
                    "default": 30,
                },
                "checked": {"label": "已核对标题与时长", "kind": "check", "default": False},
            },
            "steps": {
                "edit": {
                    "title": "核对视频方案",
                    "prompt": "修改任意字段，观察回传的上下文。",
                    "edit": ["headline", "mode", "seconds", "checked"],
                    "actions": [{"event": "confirm", "label": "预览事件", "to": "done"}],
                },
                "done": {"title": "已检查", "prompt": "完成"},
            },
        }
    )
    surface = compile_surface(sample, sample.start, sample.initial(), "gallery", 1)
    nodes = surface[1]["updateComponents"]["components"]
    return {
        "catalogId": CATALOG,
        "surface": surface,
        "components": [
            {
                "name": name,
                "title": title,
                "category": category,
                "description": desc,
                "node": next(node for node in nodes if node["component"] == name),
            }
            for name, (title, category, desc) in COMPONENTS.items()
        ],
    }
