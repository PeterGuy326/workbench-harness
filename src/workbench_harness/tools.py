"""Closed set of deterministic, local artifact builders. No network, shell or model calls."""

import json
import re
from dataclasses import dataclass, field
from decimal import Decimal
from typing import Any

from .recipe import Problem, Transition, interpolate


@dataclass
class Output:
    summary: str = ""
    files: dict[str, str] = field(default_factory=dict)


def cues(text: str, seconds: int) -> list[tuple[int, int, str]]:
    """Select complete, short phrases spread across the input and weight by reading length."""
    lines = []
    for sentence in re.split(r"(?<=[。！？!?；;])|\n+", text):
        while sentence := sentence.strip():
            if len(sentence) <= 21:
                lines.append(sentence)
                break
            stop = max(sentence.rfind(mark, 6, 21) for mark in "，,、 ")
            pos = stop + 1 if stop > 0 else 20
            lines.append(sentence[:pos].strip())
            sentence = sentence[pos:]
    if not lines:
        raise Problem("原稿不能为空")
    count = min(len(lines), max(1, seconds // 3))
    if count < len(lines):
        lines = [lines[round(i * (len(lines) - 1) / max(count - 1, 1))] for i in range(count)]
    weights = [max(5, len(line)) for line in lines]
    length = seconds * 1000
    # Guarantee a one second minimum for even the shortest selected caption.
    remaining = length - 1000 * len(lines)
    times = [
        1000 * i + round(remaining * sum(weights[:i]) / sum(weights)) for i in range(len(lines) + 1)
    ]
    return [(times[i], times[i + 1], line) for i, line in enumerate(lines)]


def stamp(ms: int) -> str:
    minutes, s = divmod(ms, 60000)
    return f"00:{minutes:02}:{s // 1000:02},{s % 1000:03}"


def storyboard(title: str, body: str, fmt: str, seconds: int) -> Output:
    if not 10 <= seconds <= 600:
        raise Problem("分镜时长需在 10 至 600 秒之间")
    shots = cues(body, seconds)
    rows = [
        f"# {title}",
        f"{fmt} · {seconds} 秒 · {len(shots)} 个镜头",
        "字幕为原稿节选。长稿可能跳过段落，请检查衔接、事实和人名。",
        "竖屏给字幕预留下方安全区，横屏将字幕放在主物体下方。",
    ]
    moves = [
        "以原稿或实物特写开场，标题随焦点出现",
        "切入操作过程，标注当前动作",
        "左右对照前后变化，保留原始证据",
        "定格关键细节，用短标线引导视线",
    ]
    subs = []
    for i, (a, b, line) in enumerate(shots, 1):
        motion = (
            "回到开场主体，结论停留到字幕读完"
            if i == len(shots) and i > 1
            else moves[(i - 1) % len(moves)]
        )
        rows.append(f"## {i:02}　{a / 1000:g}–{b / 1000:g} 秒\n\n{motion}\n\n字幕　{line}")
        subs.append(f"{i}\n{stamp(a)} --> {stamp(b)}\n{line}")
    return Output(
        f"已安排 {len(shots)} 个镜头，共 {seconds} 秒。请检查选句衔接。",
        {"storyboard.md": "\n\n".join(rows), "captions.srt": "\n\n".join(subs) + "\n"},
    )


def media(title: str, body: str, fmt: str) -> Output:
    body = body.strip()
    title = title.strip()
    if not title or not body:
        raise Problem("请补齐标题和原稿")
    first = re.split(r"(?<=[。！？!?])|\n", body, maxsplit=1)[0][:100]
    paras = [x.strip() for x in body.splitlines() if x.strip()]
    sections = "\n\n".join(
        f"## {i:02}　{line[:14].rstrip('，。！')}\n\n{line}" for i, line in enumerate(paras, 1)
    )
    question = title.rstrip("？?。")
    drafts = {
        "wechat.md": f"# {title}\n\n{body}\n\n---\n\n如果你也试过，哪一步最值得保留？",
        "zhihu.md": f"# 关于「{question}」，实践中有哪些细节？\n\n先说我观察到的现象。\n\n> {first}\n\n## 具体过程\n\n{body}\n\n## 适用范围\n\n这是一份个人记录，欢迎补充不同条件下的结果。",
        "toutiao.md": f"# {title}，过程里有哪些发现？\n\n{sections}\n\n你通常会怎样处理这个问题？",
        "juejin.md": f"# 实践笔记 · {title}\n\n## 背景和过程\n\n{body}\n\n## 复现清单\n\n- [ ] 写清前置条件\n- [ ] 补齐关键步骤与证据\n- [ ] 记录限制和失败的尝试",
    }
    shots = storyboard(title, body, fmt, 30)
    return Output("已按四种版式生成草稿，另附 30 秒分镜和字幕。", drafts | shots.files)


def cost(values: dict[str, Any]) -> Output:
    def money(key):
        raw = values[key].strip()
        if not re.fullmatch(r"[0-9]{1,8}(?:\.[0-9]{1,2})?", raw) or Decimal(raw) <= 0:
            raise Problem("单价和上限需为正数，最多 8 位整数、2 位小数")
        return Decimal(raw)

    unit = money("unit_cost")
    limit = money("limit")
    n = values["quantity"]
    total = unit * n
    diff = limit - total
    summary = f"合计 {total:.2f} 元，{'剩余' if diff >= 0 else '超出'} {abs(diff):.2f} 元。"
    return Output(
        summary,
        {
            "budget.md": f"# 预算测算\n\n单价 {unit:.2f} 元 × {n} 份\n\n预算 {limit:.2f} 元\n\n{summary}"
        },
    )


def produce(action: Transition, values: dict[str, Any]) -> Output:
    result = Output()
    if action.tool == "storyboard":
        result = storyboard(
            values["title"],
            values["body"],
            values["format"][0] if isinstance(values.get("format"), list) else "默认",
            values["seconds"],
        )
    elif action.tool == "media":
        result = media(values["title"], values["body"], values["format"][0])
    elif action.tool == "budget":
        result = cost(values)
    for name, body in action.files.items():
        item = interpolate(body, values)
        if name.endswith(".json"):
            try:
                json.loads(item)
            except ValueError as exc:
                raise Problem(f"{name} 的内容不符合 JSON 格式") from exc
        if name in result.files:
            raise Problem(f"产物重名 {name}")
        result.files[name] = item
    if not result.summary and result.files:
        result.summary = f"已保存 {len(result.files)} 份产物。"
    return result
