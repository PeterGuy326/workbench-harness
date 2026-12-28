"""CLI entry point. Machine commands write only data to stdout."""

import argparse
import json
import sys
from pathlib import Path

from pydantic import ValidationError

from . import __version__
from .recipe import Problem, Recipe, load_cases, read_case, unique
from .store import Store, encode
from .surface import Envelope, gallery, make_action


def output(obj):
    print(json.dumps(obj, ensure_ascii=False, indent=2, allow_nan=False))


def template(name: str) -> Recipe:
    return Recipe.model_validate(
        {
            "schema_version": 1,
            "id": name,
            "title": "第一张交接卡",
            "category": "我的案例",
            "summary": "写一句交接说明，确认后生成文档。",
            "start": "draft",
            "fields": {
                "task": {
                    "label": "交接事项",
                    "kind": "paragraph",
                    "default": "周五前复查用户反馈。",
                },
                "checked": {"label": "已核对内容", "kind": "check", "default": False},
            },
            "steps": {
                "draft": {
                    "title": "准备交接",
                    "prompt": "写下下一位同事需要知道的事。",
                    "edit": ["task"],
                    "actions": [
                        {"event": "next", "label": "继续", "to": "review", "require": ["task"]}
                    ],
                },
                "review": {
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
                            "files": {"handoff.md": "# 交接事项\n\n{task}"},
                        },
                        {"event": "revise", "label": "修改", "to": "draft"},
                    ],
                },
                "done": {"title": "已完成", "prompt": "交接文档已在本地保存。", "show": ["task"]},
            },
        }
    )


def parser() -> argparse.ArgumentParser:
    root = argparse.ArgumentParser(
        prog="wh", description="Workbench Harness · 用一份流程驱动终端和聊天卡片"
    )
    root.add_argument("--version", action="version", version=__version__)
    root.add_argument("--db", type=Path, help="指定本地 SQLite 文件")
    root.add_argument("--cases", type=Path, help="附加一个 JSON 文件或案例目录")
    cmds = root.add_subparsers(dest="command")

    def add(name, help_text):
        return cmds.add_parser(name, help=help_text, description=help_text)

    def run(name, description):
        cmd = add(name, description)
        cmd.add_argument("run_id", metavar="RUN")
        return cmd

    web = add("web", "启动本机聊天与案例库")
    web.add_argument("--port", type=int, default=18028)
    web.add_argument("--creator-url", help="自媒体案例的可选本机工作台链接，仅用于跳转")
    tui = add("tui", "打开交互式终端")
    tui.add_argument("--resume", metavar="RUN")
    add("cases", "列出案例")
    add("catalog", "输出组件目录与示例卡片")
    add("schema", "输出案例的 JSON Schema")
    init = add("init", "创建可直接运行的案例 JSON")
    init.add_argument("name")
    init.add_argument("--dir", type=Path, default=Path("."))
    add("validate", "验证一个案例或全部内置案例").add_argument("file", type=Path, nargs="?")
    add("runs", "列出运行记录")
    add("start", "开始一次运行").add_argument("case", metavar="CASE")
    run("show", "读取完整状态")
    run("surface", "输出当前 A2UI 卡片的 JSONL")
    act = run("act", "从当前版本的卡片触发事件")
    act.add_argument("event")
    act.add_argument("--revision", required=True, type=int)
    act.add_argument("--values", default="{}", help="仅需传入变更字段的 JSON 对象")
    dispatch = run("dispatch", "从标准输入读取一条 A2UI action")
    dispatch.add_argument("--key", help="可选的幂等键")
    run("note", "保存备注").add_argument("text")
    export = run("export", "按版本导出到新目录，不会覆盖已有文件")
    export.add_argument("directory", type=Path)
    return root


def execute(args):
    cmd = args.command or "tui"
    if cmd == "schema":
        return output(Recipe.model_json_schema())
    if cmd == "catalog":
        return output(gallery())
    if cmd == "init":
        recipe = template(args.name)
        args.dir.mkdir(parents=True, exist_ok=True)
        path = args.dir / (recipe.id + ".json")
        with path.open("x", encoding="utf-8") as file:
            file.write(recipe.model_dump_json(indent=2, exclude_defaults=True) + "\n")
        print(f"已生成 {path}")
        return
    if cmd == "validate" and args.file:
        print("OK", read_case(args.file).id)
        return
    cases = load_cases(args.cases)
    if cmd == "cases":
        return output([case.summary_data() for case in cases.values()])
    if cmd == "validate":
        for slug in cases:
            print("OK", slug)
        return
    store = Store(args.db, cases)
    rid = getattr(args, "run_id", "")
    if cmd == "web":
        import uvicorn

        from .web import build_app

        if not 1 <= args.port <= 65535:
            raise Problem("端口号应在 1 到 65535 之间")
        uvicorn.run(
            build_app(store, args.creator_url),
            host="127.0.0.1",
            port=args.port,
            proxy_headers=False,
            access_log=False,
        )
    elif cmd == "tui":
        from .tui import Workbench

        resume = getattr(args, "resume", None)
        if resume:
            store.get(resume)
        Workbench(store, resume).run()
    elif cmd == "runs":
        output(store.list())
    elif cmd == "start":
        output(store.create(args.case))
    elif cmd == "show":
        output(store.get(rid))
    elif cmd == "surface":
        for line in store.get(rid)["surface"]:
            print(encode(line))
    elif cmd == "act":
        values = json.loads(args.values, object_pairs_hook=unique)
        if not isinstance(values, dict):
            raise Problem("--values 需要 JSON 对象")
        state = store.get(rid)
        if state["revision"] != args.revision:
            raise Problem("卡片版本过期，请先执行 wh show")
        msg = make_action(state["surface"], args.event, values)
        output(store.apply(rid, msg))
    elif cmd == "dispatch":
        msg = Envelope.model_validate(
            json.loads(sys.stdin.buffer.read(262145), object_pairs_hook=unique)
        )
        output(store.apply(rid, msg, args.key))
    elif cmd == "note":
        output(store.note(rid, args.text))
    elif cmd == "export":
        state = store.get(rid)
        target = args.directory
        target.mkdir(mode=0o700, parents=True, exist_ok=False)
        for f in state["artifacts"]:
            version = target / f"v{f['revision']}"
            version.mkdir(exist_ok=True)
            data = store.artifact(rid, f["revision"], f["name"])
            with (version / f["name"]).open("x", encoding="utf-8") as file:
                file.write(data)
        with (target / "run.json").open("x", encoding="utf-8") as file:
            file.write(json.dumps(state, ensure_ascii=False, indent=2) + "\n")
        with (target / "case.json").open("x", encoding="utf-8") as file:
            file.write(
                store.definition(rid).model_dump_json(indent=2, exclude_defaults=True) + "\n"
            )
        print(f"已导出 {len(state['artifacts'])} 份产物、运行记录和案例定义到 {target}")


def main(argv=None):
    try:
        execute(parser().parse_args(argv))
    except (Problem, ValidationError, OSError, ValueError) as err:
        print(f"wh · {err}", file=sys.stderr)
        return 2
    return 0
