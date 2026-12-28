"""A small, closed JSON language. Case files are data, never Python or shell."""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Annotated, Literal, Self

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator

Key = Annotated[str, StringConstraints(pattern=r"^[a-z][a-z0-9_]{0,39}$")]
Slug = Annotated[str, StringConstraints(pattern=r"^[a-z][a-z0-9-]{0,47}$")]
Short = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]
Filename = Annotated[
    str, StringConstraints(pattern=r"^[a-z0-9][a-z0-9_-]{0,60}\.(md|txt|json|srt)$")
]
Value = bool | int | str | list[str]
TOKEN = re.compile(r"\{([a-z][a-z0-9_]*)\}")
RESERVED = {"constructor", "prototype", "revision", "surface", "form"}
MAX_TEXT = 8000
TOOLS = {
    "media": {"title": "text", "body": "paragraph", "format": "choice"},
    "storyboard": {"title": "text", "body": "paragraph", "seconds": "slider"},
    "budget": {"unit_cost": "text", "quantity": "slider", "limit": "text"},
    "submit": {},
    "verify": {},
}


class Problem(ValueError):
    """An expected, user-facing problem."""

    def __init__(self, message: str, status: int = 422):
        super().__init__(message)
        self.status = status


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)


def distinct(values: list[str]) -> bool:
    return len(values) == len(set(values))


def display(value: Value) -> str:
    if isinstance(value, bool):
        return "是" if value else "否"
    return "、".join(value) if isinstance(value, list) else str(value)


def interpolate(text: str, values: dict[str, Value]) -> str:
    # No attribute access, evaluation, or second pass over user input.
    return TOKEN.sub(lambda m: display(values[m[1]]), text)


class Input(Strict):
    label: Short
    kind: Literal["text", "paragraph", "check", "choice", "slider"] = "text"
    default: Value = ""
    options: list[Short] = Field(default_factory=list, max_length=8)
    minimum: int = Field(default=1, ge=0, le=9999)
    maximum: int = Field(default=100, ge=1, le=10000)

    @model_validator(mode="after")
    def valid(self) -> Self:
        if self.kind == "choice":
            if len(self.options) < 2 or not distinct(self.options):
                raise ValueError("单选需要至少两个不重复的选项")
        elif self.options:
            raise ValueError("只有单选可以设置 options")
        if self.minimum >= self.maximum:
            raise ValueError("minimum 必须小于 maximum")
        self.check(self.default)
        return self

    def check(self, value: Value) -> None:
        match self.kind:
            case "choice":
                ok = isinstance(value, list) and len(value) == 1 and value[0] in self.options
            case "check":
                ok = type(value) is bool
            case "slider":
                ok = type(value) is int and self.minimum <= value <= self.maximum
            case _:
                ok = isinstance(value, str) and len(value) <= (
                    MAX_TEXT if self.kind == "paragraph" else 240
                )
                if ok:
                    ok = all(c.isprintable() or c in "\t\n\r\u3000\xa0" for c in value)
                    if self.kind == "text" and ("\n" in value or "\r" in value):
                        ok = False
        if not ok:
            raise Problem(f"请检查「{self.label}」的类型、长度和可选范围")


class Transition(Strict):
    event: Key
    label: Short
    to: Key
    button: Key | None = None
    require: list[Key] = Field(default_factory=list, max_length=20)
    files: dict[Filename, Annotated[str, StringConstraints(min_length=1, max_length=3000)]] = Field(
        default_factory=dict, max_length=8
    )
    tool: Literal["media", "storyboard", "budget", "submit", "verify"] | None = None

    @property
    def source(self) -> str:
        return self.button or self.event


class Step(Strict):
    title: Short
    prompt: str = Field(min_length=1, max_length=500)
    edit: list[Key] = Field(default_factory=list, max_length=10)
    show: list[Key] = Field(default_factory=list, max_length=12)
    actions: list[Transition] = Field(default_factory=list, max_length=4)

    @property
    def done(self) -> bool:
        return not self.actions


class Recipe(Strict):
    schema_version: Literal[1] = 1
    id: Slug
    title: Short
    summary: str = Field(min_length=1, max_length=200)
    category: Short
    icon: Literal[
        "pen", "review", "video", "support", "research", "release", "budget", "report", "custom"
    ] = "custom"
    start: Key
    fields: dict[Key, Input] = Field(default_factory=dict, max_length=20)
    steps: dict[Key, Step] = Field(min_length=2, max_length=24)

    @model_validator(mode="after")
    def validate_graph(self) -> Self:
        if self.start not in self.steps or self.steps[self.start].done:
            raise ValueError("start 必须指向一个可以操作的步骤")
        if RESERVED.intersection({*self.fields, *self.steps}):
            raise ValueError("字段或步骤使用了保留名称")
        paths: dict[str, set[str]] = {}
        for name, s in self.steps.items():
            if not distinct(s.edit + s.show) or not set(s.edit + s.show) <= self.fields.keys():
                raise ValueError(f"{name} 的字段重复或不存在")
            if s.done and s.edit:
                raise ValueError("结束步骤不能包含未保存的输入")
            if not distinct([a.event for a in s.actions]) or not distinct(
                [a.source for a in s.actions]
            ):
                raise ValueError(f"{name} 的事件或按钮重复")
            paths[name] = set()
            for a in s.actions:
                if a.to not in self.steps:
                    raise ValueError(f"{name} 指向未定义的步骤 {a.to}")
                if a.source in RESERVED | {
                    "root",
                    "stack",
                    "title",
                    "divider",
                    "buttons",
                    "hint",
                } or a.source.startswith(("field_", "label_", "fact_")):
                    raise ValueError(f"按钮 ID {a.source} 与组件冲突")
                if not set(a.require) <= set(s.edit):
                    raise ValueError(f"{a.event} 只能要求本步可编辑的字段")
                if any(
                    not set(TOKEN.findall(body)) <= self.fields.keys() or body.count("{") > 20
                    for body in a.files.values()
                ):
                    raise ValueError(f"{a.event} 使用了未知字段或过多的模板变量")
                if a.tool:
                    for key, kind in TOOLS[a.tool].items():
                        if key not in self.fields or self.fields[key].kind != kind:
                            raise ValueError(f"{a.tool} 需要 {key} ({kind})")
                paths[name].add(a.to)
        reachable = {self.start}
        finish = {k for k, v in paths.items() if not v}
        for _ in self.steps:
            reachable |= {n for k in reachable for n in paths[k]}
            finish |= {k for k, v in paths.items() if v & finish}
        if missing := paths.keys() - reachable:
            raise ValueError(f"不可达步骤 {sorted(missing)}")
        if stuck := paths.keys() - finish:
            raise ValueError(f"无法结束的步骤 {sorted(stuck)}")
        self.validate_inbox()
        return self

    def validate_inbox(self) -> None:
        """Check every reachable (step, local receipt state) pair, including branches."""
        queue = [(self.start, "empty")]
        visited = set()
        while queue:
            name, receipt = queue.pop()
            if (name, receipt) in visited:
                continue
            visited.add((name, receipt))
            step = self.steps[name]
            if step.done and receipt == "pending":
                raise ValueError(f"{name} 结束前必须核对提交回执")
            for action in step.actions:
                next_receipt = receipt
                if action.tool == "submit":
                    if receipt != "empty":
                        raise ValueError(f"{name} 可能重复提交")
                    next_receipt = "pending"
                elif action.tool == "verify":
                    if receipt != "pending":
                        raise ValueError(f"{name} 没有待核对的提交")
                    if "receipt.json" in action.files:
                        raise ValueError("回执文件不可重复定义")
                    next_receipt = "confirmed"
                queue.append((action.to, next_receipt))

    def initial(self) -> dict[str, Value]:
        return {k: v.default for k, v in self.fields.items()}

    def summary_data(self):
        return {
            **self.model_dump(include={"id", "title", "summary", "category", "icon", "start"}),
            "steps": [{"id": k, "title": s.title, "done": s.done} for k, s in self.steps.items()],
        }


BUILTINS = Path(__file__).with_name("cases")


def unique(items):
    data = {}
    for name, val in items:
        if name in data:
            raise Problem(f"JSON 键重复 {name}")
        data[name] = val
    return data


def read_case(path: Path) -> Recipe:
    if path.stat().st_size > 128 * 1024:
        raise Problem(f"案例文件过大 {path.name}")
    try:
        return Recipe.model_validate(json.loads(path.read_text("utf-8"), object_pairs_hook=unique))
    except (ValueError, RecursionError) as err:
        raise Problem(f"{path.name} · {err}") from err


def load_cases(extra: Path | None = None) -> dict[str, Recipe]:
    result = {}
    files = sorted(BUILTINS.glob("*.json"))
    if extra:
        if not extra.exists():
            raise Problem("找不到案例文件或目录")
        files.extend(sorted(extra.glob("*.json")) if extra.is_dir() else [extra])
    for file in files:
        item = read_case(file)
        if item.id in result:
            raise Problem(f"案例 ID 重复 {item.id}")
        result[item.id] = item
    return result
