import json
from concurrent.futures import ThreadPoolExecutor

import pytest

from workbench_harness.cli import template
from workbench_harness.recipe import Problem, load_cases
from workbench_harness.store import Store
from workbench_harness.surface import make_action


def test_snapshot_survives_template_change(tmp_path):
    path = tmp_path / "case.json"
    path.write_text(template("first").model_dump_json(), encoding="utf-8")
    db = tmp_path / "state.db"
    state = Store(db, load_cases(path)).create("first")
    path.unlink()
    store = Store(db)
    assert store.get(state["id"]) == state
    assert store.definition(state["id"]).id == "first"
    state = store.apply(state["id"], make_action(state["surface"], "next", {"task": "{checked}"}))
    store.apply(state["id"], make_action(state["surface"], "save", {"checked": True}))
    # Input containing a placeholder is never interpreted again.
    assert store.artifact(state["id"], 3, "handoff.md").endswith("{checked}")


def test_note_does_not_invalidate_card(store):
    state = store.create("weekly")
    doc = make_action(state["surface"], "preview")
    updated = store.note(state["id"], "先复核材料")
    assert updated["revision"] == state["revision"]
    assert updated["events"][-1]["kind"] == "note"
    assert store.apply(state["id"], doc)["step"] == "review"


def test_race_different_actions_at_one_version(store):
    state = store.create("creator")
    state = store.apply(state["id"], make_action(state["surface"], "prepare"))
    options = [
        make_action(state["surface"], "approve", {"approved": True}),
        make_action(state["surface"], "revise", {"reason": "换一个标题"}),
    ]

    def commit(item):
        try:
            return store.apply(state["id"], item)["step"]
        except Problem as error:
            return error.status

    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(commit, options))
    assert results.count(409) == 1
    latest = store.get(state["id"])
    assert latest["revision"] == 3 and len(latest["events"]) == 3
    assert bool(latest["receipt"]) == ("pending" in results)


def test_lost_response_and_replay(store):
    state = store.create("creator")
    rid = state["id"]
    state = store.apply(rid, make_action(state["surface"], "prepare"))
    doc = make_action(state["surface"], "approve", {"approved": True})
    with ThreadPoolExecutor(max_workers=6) as pool:
        commits = list(pool.map(lambda _: store.apply(rid, doc, "send-1"), range(6)))
    assert sum(bool(x.get("replayed")) for x in commits) == 5
    assert len({x["receipt"]["receipt"] for x in commits}) == 1
    with pytest.raises(Problem) as conflict:
        store.apply(rid, make_action(state["surface"], "revise", {"reason": "late"}), "send-1")
    assert conflict.value.status == 409
    # Re-open the store after the simulated interruption.
    db = Store(store.path)
    current = db.get(rid)
    assert current["step"] == "pending"
    latest = db.apply(rid, make_action(current["surface"], "reconcile"))
    assert latest["done"] and latest["receipt"]["confirmed"]
    assert db.apply(rid, doc, "send-1") == dict(latest, replayed=True)
    with db.db() as con:
        assert con.execute("SELECT COUNT(*) FROM inbox").fetchone()[0] == 1
        assert con.execute("PRAGMA quick_check").fetchone()[0] == "ok"
        assert not con.execute("PRAGMA foreign_key_check").fetchall()


@pytest.mark.parametrize(
    "event,changes",
    [
        ("approve", {}),
        ("approve", {"approved": 1}),
        ("approve", {"approved": "true"}),
        ("approve", {"approved": True, "reason": "a" * 8001}),
        ("revise", {"reason": " \n "}),
    ],
)
def test_guard_errors_do_not_mutate(store, event, changes):
    state = store.create("creator")
    rid = state["id"]
    state = store.apply(rid, make_action(state["surface"], "prepare"))
    with pytest.raises(Problem):
        store.apply(rid, make_action(state["surface"], event, changes))
    assert state == store.get(rid)


@pytest.mark.parametrize("value", ["001.005", "-1", "NaN", "1e2", "0", "999999999", "5,12"])
def test_amount_rejection_rollback(store, value):
    initial = store.create("budget")
    with pytest.raises(Problem):
        store.apply(
            initial["id"], make_action(initial["surface"], "calculate", {"unit_cost": value})
        )
    assert initial == store.get(initial["id"])


def test_reject_forged_or_stale_messages(store):
    state = store.create("release")
    rid = state["id"]
    doc = make_action(state["surface"], "sign", {"tests": True, "rollback": True})
    for field, value in [
        ("sourceComponentId", "hold"),
        ("surfaceId", "wrong"),
        ("name", "different"),
        ("context", dict(doc.action.context, revision=True)),
        ("context", dict(doc.action.context, secret="not editable")),
        ("context", {"revision": 1}),
    ]:
        altered = doc.model_copy(deep=True)
        setattr(altered.action, field, value)
        with pytest.raises(Problem):
            store.apply(rid, altered)
        assert store.get(rid) == state
    assert store.apply(rid, doc)["done"]
    with pytest.raises(Problem) as conflict:
        store.apply(rid, doc, "new-key")
    assert conflict.value.status == 409
    assert json.loads(json.dumps(store.get(rid)))["revision"] == 2
