import asyncio

import pytest
from fastapi.testclient import TestClient
from textual.widgets import Checkbox, Input, Select, TextArea

from workbench_harness.surface import make_action
from workbench_harness.tui import Detail, Workbench
from workbench_harness.web import build_app


@pytest.mark.parametrize("size", [(70, 24), (125, 44)])
def test_keyboard_workflow(store, size):
    async def run():
        app = Workbench(store)
        async with app.run_test(size=size) as pilot:
            assert app.focused.id == "new_creator"
            assert not app.query("#bench")
            await pilot.press("enter")
            assert app.current["step"] == "write"
            assert str(app.query_one("#bench .bench-name").content) == app.current["title"]
            assert "准备原稿" in str(app.query_one("#bench .bench-detail").content)
            app.query_one("#field_title", Input).value = "试着交接"
            app.query_one("#field_body", TextArea).text = "给本地读者的两句话。第二句。"
            app.query_one("#field_format", Select).value = "横屏 16:9"
            await pilot.press("ctrl+s")
            rid = app.current["id"]
            assert app.current["step"] == "review"
            assert "人工审稿" in str(app.query_one("#bench .bench-detail").content)
            assert "试着交接" in store.artifact(rid, 2, "wechat.md")
            assert "横屏" in store.artifact(rid, 2, "storyboard.md")
            await pilot.press("ctrl+s")
            assert app.current["step"] == "review"
            assert isinstance(app.focused, Checkbox)
            await pilot.press("space", "ctrl+s")
            assert app.current["step"] == "pending"
            await pilot.press("f6")
            assert isinstance(app.screen, Detail)
            assert "reconcile" in app.screen.body
            await pilot.press("escape", "ctrl+s")
            assert app.current["done"]
            assert str(app.query_one("#bench .bench-detail").content) == "已完成"
            await pilot.press("f4", "enter")
            assert isinstance(app.screen, Detail)
            assert "local-simulation" in app.screen.body
            await pilot.press("escape", "f3", "enter")
            assert app.current["id"] == rid
            await pilot.press("f2")
            assert app.focused.id == "new_creator"

    asyncio.run(run())


def test_handoff_and_stale_card(store):
    async def run():
        with TestClient(build_app(store), base_url="http://localhost") as c:
            state = c.post("/api/runs", json={"caseId": "creator"}).json()
            base = "/api/runs/" + state["id"]

            def advance(state, event, values=None):
                doc = make_action(state["surface"], event, values)
                return c.post(
                    base + "/action", json=doc.model_dump(mode="json", exclude_none=True)
                ).json()

            state = advance(state, "prepare")
            app = Workbench(store, state["id"])
            async with app.run_test(size=(100, 40)) as pilot:
                assert app.current["step"] == "review"
                state = advance(state, "approve", {"approved": True})
                await pilot.press("space", "ctrl+s")
                assert app.current["step"] == "review"
                assert "F5" in str(app.query_one("#status").content)
                await pilot.press("f5")
                assert app.current["step"] == "pending"
                await pilot.press("ctrl+s")
                result = c.get(base).json()
                assert result["done"]
                assert result["receipt"]["receipt"] == state["receipt"]["receipt"]

    asyncio.run(run())
