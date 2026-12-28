"""A saved template is shared by web, CLI and TUI. Running snapshots stay immutable."""

import asyncio
import json
from concurrent.futures import ThreadPoolExecutor

import pytest
from fastapi.testclient import TestClient

from workbench_harness.cli import main, template
from workbench_harness.recipe import Problem
from workbench_harness.store import Store
from workbench_harness.tui import Workbench
from workbench_harness.web import build_app


def test_save_and_update_across_clients(store, capsys):
    with TestClient(build_app(store), base_url="http://localhost") as web:
        recipe = web.get("/api/starter").json() | {"id": "mine"}
        saved = web.post("/api/library", json={"recipe": recipe})
        assert saved.status_code == 200
        assert saved.json()["savedVersion"] == 1
        assert web.get("/api/runs").json() == []
        assert web.get("/api/cases").json()[-1] == saved.json()
        assert web.get("/api/cases/mine").json() == recipe
        args = ["--db", str(store.path)]
        assert main([*args, "cases"]) == 0
        assert json.loads(capsys.readouterr().out)[-1]["savedVersion"] == 1
        assert main([*args, "start", "mine"]) == 0
        run = json.loads(capsys.readouterr().out)
        new = {"recipe": recipe | {"title": "第二版"}, "previous": 1}
        assert web.post("/api/library", json=new).json()["savedVersion"] == 2
        assert web.post("/api/library", json=new).status_code == 409
        assert web.get("/api/runs/" + run["id"] + "/case").json() == recipe
        assert Store(store.path).create("mine")["title"] == "第二版"


def test_protected_and_invalid_cases(store):
    with TestClient(build_app(store), base_url="http://localhost") as web:
        original = web.get("/api/cases/creator").json()
        assert web.post("/api/library", json={"recipe": original}).status_code == 409
        bad = original | {"id": "bad", "start": "missing"}
        assert web.post("/api/library", json={"recipe": bad}).status_code == 422
        assert (
            web.post("/api/library", json={"recipe": original, "previous": -1}).status_code == 422
        )
        assert web.get("/api/cases/creator").json() == original
    local = template("abc")
    store.save_case(local)
    other = Store(store.path, {"abc": local.model_copy(update={"title": "File"})})
    assert other.case("abc").title == "File"
    assert len(other.cases) == 1
    with pytest.raises(Problem):
        other.save_case(local, 1)
    assert store.case("abc").title == local.title


def test_parallel_edits(store):
    draft = template("two-tabs")
    store.save_case(draft)

    def submit(title):
        try:
            return store.save_case(draft.model_copy(update={"title": title}), 1)["title"]
        except Problem as exc:
            assert exc.status == 409
            return None

    with ThreadPoolExecutor(2) as pool:
        replies = list(pool.map(submit, ["First", "Second"]))
    assert replies.count(None) == 1
    assert store.case("two-tabs").title in replies
    assert store.case_summaries()[-1]["savedVersion"] == 2


def test_saved_case_appears_in_live_tui(store):
    async def visit():
        app = Workbench(store)
        async with app.run_test(size=(105, 38)) as pilot:
            Store(store.path).save_case(template("desk"))
            await pilot.press("f2")
            app.query_one("#new_desk").focus()
            await pilot.press("enter")
            assert app.current["caseId"] == "desk"
            await pilot.press("ctrl+s")
            assert app.current["step"] == "review"

    asyncio.run(visit())
