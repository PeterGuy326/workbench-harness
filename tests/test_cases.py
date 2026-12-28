import json
import re

import pytest
from pydantic import ValidationError

from workbench_harness.cli import template
from workbench_harness.recipe import Problem, Recipe, load_cases, read_case
from workbench_harness.surface import COMPONENTS, compile_surface, form_data, gallery, make_action
from workbench_harness.tools import cues

ROUTES = {
    "creator": [
        ("prepare", {}),
        ("revise", {"reason": "补标题"}),
        ("prepare", {"title": "新版本"}),
        ("approve", {"approved": True}),
        ("reconcile", {}),
    ],
    "review": [
        ("request_caption", {}),
        ("supply", {"caption": "单位为秒"}),
        ("request_caption", {}),
        ("supply", {"caption": "横轴为秒，示例数据"}),
        ("accept", {"verified": True}),
    ],
    "storyboard": [("cut", {}), ("change", {}), ("cut", {"seconds": 44}), ("keep", {"ok": True})],
    "support": [
        ("assign", {}),
        ("back", {}),
        ("ask", {}),
        ("add", {"details": "缺少最后一天"}),
        ("create", {}),
    ],
    "research": [("compare", {}), ("change", {}), ("compare", {}), ("save", {})],
    "release": [
        ("hold", {"blocker": "测试未完成"}),
        ("retry", {}),
        ("sign", {"tests": True, "rollback": True}),
    ],
    "budget": [
        ("calculate", {}),
        ("change", {}),
        ("calculate", {"unit_cost": "0.10", "quantity": 3}),
        ("record", {}),
    ],
    "weekly": [("preview", {}), ("revise", {}), ("preview", {}), ("finish", {"privacy": True})],
}


@pytest.mark.parametrize("slug", ROUTES)
def test_every_transition_and_output(store, slug):
    definition = store.case(slug)
    state = store.create(slug)
    visited = set()
    for rev, (event, changes) in enumerate(ROUTES[slug], 1):
        visited.add((state["step"], event))
        assert state["revision"] == rev
        doc = make_action(state["surface"], event, changes)
        state = store.apply(state["id"], doc)
        assert state["events"][-1]["request"] == doc.model_dump(mode="json", exclude_none=True)
    assert visited == {
        (key, a.event) for key, stage in definition.steps.items() for a in stage.actions
    }
    assert state["done"] and state["artifacts"]
    for f in state["artifacts"]:
        assert store.artifact(state["id"], f["revision"], f["name"]).strip()
    if slug == "creator":
        assert len(state["artifacts"]) == 13
        assert "新版本" in store.artifact(state["id"], 4, "wechat.md")
        assert "新版本" not in store.artifact(state["id"], 2, "wechat.md")
        receipt = json.loads(store.artifact(state["id"], 6, "receipt.json"))
        assert receipt["receipt"] == state["receipt"]["receipt"]
        assert receipt["scope"] == "local-simulation"
    elif slug == "budget":
        assert "222.00 元" in store.artifact(state["id"], 2, "budget.md")
        assert "0.30 元" in store.artifact(state["id"], 4, "budget.md")
    elif slug == "storyboard":
        assert "00:00:44,000" in store.artifact(state["id"], 4, "captions.srt")


def test_catalog_and_bindings():
    rows = load_cases()
    assert set(rows) == set(ROUTES)
    assert {c["name"] for c in gallery()["components"]} == set(COMPONENTS)
    seen = set()
    for recipe in rows.values():
        for key, step in recipe.steps.items():
            wire = compile_surface(recipe, key, recipe.initial(), "demo", 3)
            nodes = wire[1]["updateComponents"]["components"]
            ids = {item["id"] for item in nodes}
            assert len(nodes) == len(ids) and nodes[0]["id"] == "root"
            assert set(form_data(wire)) == set(step.edit)
            for item in nodes:
                seen.add(item["component"])
                if "child" in item:
                    assert item["child"] in ids
                if "children" in item:
                    assert set(item["children"]) <= ids
                assert re.fullmatch("[a-z][a-z0-9_]*", item["id"])
            for action in step.actions:
                msg = make_action(wire, action.event)
                assert msg.action.context == dict(form_data(wire), revision=3)
                assert msg.action.sourceComponentId == action.source
    assert seen == set(COMPONENTS)


@pytest.mark.parametrize(
    "bad",
    [
        lambda r: r.update(start="unknown"),
        lambda r: r["steps"]["draft"]["actions"][0].update(to="missing"),
        lambda r: r["steps"]["draft"]["actions"][0].update(to="draft"),
        lambda r: r["steps"]["draft"].update(edit=["task", "task"]),
        lambda r: r["steps"]["draft"].update(edit=["unset"]),
        lambda r: r["steps"]["review"]["actions"][0].update(button="root"),
        lambda r: r["steps"]["review"]["actions"][0].update(files={"../escape.md": "{task}"}),
        lambda r: r["steps"]["review"]["actions"][0].update(files={"x.txt": "{secret}"}),
        lambda r: r["steps"]["review"]["actions"][0].update(tool="arbitrary"),
        lambda r: r["steps"]["review"]["actions"][0].update(tool="media"),
        lambda r: r["fields"]["task"].update(default=True),
        lambda r: r["fields"].update(constructor={"label": "bad"}),
        lambda r: r["steps"]["review"]["actions"][1].update(event="save"),
        lambda r: r["steps"]["done"].update(edit=["task"]),
        lambda r: r.update(unexpected={"exec": "no"}),
    ],
)
def test_invalid_graph(bad):
    doc = template("quick").model_dump()
    bad(doc)
    with pytest.raises(ValidationError):
        Recipe.model_validate(doc)


def test_duplicate_key(tmp_path):
    p = tmp_path / "dup.json"
    p.write_text('{"id":"a","id":"b"}')
    with pytest.raises(Problem, match="重复"):
        read_case(p)


@pytest.mark.parametrize("duration", [15, 24, 30, 60, 90])
@pytest.mark.parametrize(
    "body",
    [
        "一句话",
        "很长的场景" * 100,
        "A.\nB.\nC.\nD.\nE.\nF.",
        "这是很长的一句。\n第二个镜头？\n最后一行。",
    ],
)
def test_subtitles(body, duration):
    shots = cues(body, duration)
    assert shots[0][0] == 0 and shots[-1][1] == duration * 1000
    end = 0
    for start, finish, text in shots:
        assert start == end and finish - start >= 1000 and 1 <= len(text) <= 21
        assert text in body
        end = finish
