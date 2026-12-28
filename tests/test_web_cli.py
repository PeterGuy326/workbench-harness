import io
import json
import sys

import pytest
from fastapi.testclient import TestClient

from workbench_harness.cli import main, template
from workbench_harness.recipe import Problem
from workbench_harness.surface import make_action
from workbench_harness.web import build_app


@pytest.fixture
def client(store):
    with TestClient(build_app(store), base_url="http://127.0.0.1:18028") as c:
        yield c


def test_end_to_end_api(client, store):
    assert client.get("/api/health").json()["creatorUrl"] is None
    for url in [
        "/",
        "/assets/app.js",
        "/assets/mark.svg",
        "/assets/flux.png",
        "/assets/studio.js",
        "/assets/studio.css",
        "/assets/graph.js",
        "/assets/inspector.js",
        "/assets/drafts.js",
        "/assets/workbenches.js",
        "/assets/minis.png",
        "/embed",
        "/assets/embed.js",
        "/api/schema",
        "/api/starter",
    ]:
        res = client.get(url)
        assert res.status_code == 200
        assert res.headers["X-Content-Type-Options"] == "nosniff"
        assert "frame-ancestors 'none'" in res.headers["Content-Security-Policy"]
    assert len(client.get("/api/cases").json()) == 8
    assert len(client.get("/api/catalog").json()["components"]) == 10
    res = client.post("/api/runs", json={"caseId": "creator"})
    assert res.status_code == 201
    state = res.json()
    base = "/api/runs/" + state["id"]
    assert client.get(base).json() == state
    doc = client.get(base + "/case").json()
    assert doc == client.get("/api/cases/creator").json()
    assert client.post("/api/preview", json=doc).status_code == 200
    assert len(store.list()) == 1
    lines = client.get(base + "/surface")
    assert "application/jsonl" in lines.headers["content-type"]
    wire = [json.loads(s) for s in lines.text.splitlines()]
    assert wire == state["surface"]
    body = make_action(wire, "prepare", {"title": "<script>示例</script>"}).model_dump(
        mode="json", exclude_none=True
    )
    request = {"json": body, "headers": {"Idempotency-Key": "abc"}}
    assert client.post(base + "/action", **request).json()["step"] == "review"
    assert client.post(base + "/action", **request).json()["replayed"]
    assert client.post(base + "/action", json=body).status_code == 409
    assert (
        client.post(base + "/notes", json={"text": "保留证据"}).json()["events"][-1]["label"]
        == "保留证据"
    )
    f = client.get(base + "/files/2/wechat.md")
    assert f.text.startswith("# <script>示例</script>")
    assert f.headers["content-type"].startswith("text/plain")
    assert "attachment" in f.headers["content-disposition"]
    assert client.get(base + "/files/2/secret.env").status_code == 404
    assert client.get("/api/runs/fake").status_code == 404
    assert client.get("/api/cases/absent").status_code == 404


def test_preview_any_step_is_read_only(client):
    doc = client.get("/api/cases/creator").json()
    for name, stage in doc["steps"].items():
        res = client.post("/api/preview", params={"step": name}, json=doc)
        assert res.status_code == 200
        nodes = res.json()["surface"][1]["updateComponents"]["components"]
        assert next(n for n in nodes if n["id"] == "title")["text"] == "# " + stage["title"]
        assert [n["action"]["event"]["name"] for n in nodes if n["component"] == "Button"] == [
            a["event"] for a in stage.get("actions", [])
        ]
    assert client.post("/api/preview?step=unknown", json=doc).status_code == 404
    assert client.post("/api/preview?step=review", json=doc | {"start": "bad"}).status_code == 422
    assert client.get("/api/runs").json() == []


def test_new_case(client):
    new = template("hand-off").model_dump(exclude_defaults=True)
    assert client.post("/api/preview", json=new).json()["case"]["id"] == "hand-off"
    assert client.get("/api/runs").json() == []
    assert client.post("/api/custom", json=new).json()["step"] == "draft"
    assert client.post("/api/custom", json=new | {"id": "creator"}).status_code == 422
    changed = new | {"start": "missing"}
    assert client.post("/api/preview", json=changed).status_code == 422
    assert len(client.get("/api/runs").json()) == 1


def test_local_mode(client, store):
    body = {"caseId": "creator"}
    assert (
        client.post("/api/runs", json=body, headers={"Origin": "https://example.org"}).status_code
        == 403
    )
    assert client.post("/api/runs", json=body, headers={"Host": "example.org"}).status_code == 403
    assert (
        client.post("/api/runs", json=body, headers={"Sec-Fetch-Site": "same-site"}).status_code
        == 403
    )
    assert client.post("/api/runs", data=body).status_code == 415
    assert client.post("/api/runs", json={"caseId": "x" * 300000}).status_code == 413
    assert client.post("/api/runs", json=body | {"wrong": 1}).status_code == 422
    assert client.get("/api/runs").json() == []
    for url in ["https://example.org", "http://localhost.example.org/", "javascript:alert(1)"]:
        with pytest.raises(Problem):
            build_app(store, url)
    local = "http://localhost:4567/#demo"
    with TestClient(build_app(store, local), base_url="http://localhost") as another:
        assert another.get("/api/health").json()["creatorUrl"] == local


def test_cli_roundtrip(tmp_path, capsys, monkeypatch):
    args = ["--db", str(tmp_path / "work.db")]

    def run(*argv, expected=0):
        assert main([*args, *argv]) == expected
        return capsys.readouterr().out

    run("init", "hello", "--dir", str(tmp_path))
    run("init", "hello", "--dir", str(tmp_path), expected=2)
    filename = str(tmp_path / "hello.json")
    assert "OK hello" in run("validate", filename)
    args.extend(["--cases", filename])
    assert len(json.loads(run("cases"))) == 9
    current = json.loads(run("start", "hello"))
    rid = current["id"]
    args = args[:2]
    assert len(json.loads(run("runs"))) == 1
    run("act", rid, "next", "--revision", "2", expected=2)
    run("act", rid, "next", "--revision", "1", "--values", '{"task":"交给设计师"}')
    wire = [json.loads(s) for s in run("surface", rid).splitlines()]
    event = make_action(wire, "save", {"checked": True}).model_dump_json(exclude_none=True)
    monkeypatch.setattr(sys, "stdin", io.TextIOWrapper(io.BytesIO(event.encode())))
    assert json.loads(run("dispatch", rid, "--key", "unique"))["done"]
    assert json.loads(run("show", rid))["revision"] == 3
    outdir = tmp_path / "output"
    run("export", rid, str(outdir))
    assert "交给设计师" in (outdir / "v3/handoff.md").read_text("utf-8")
    assert (outdir / "case.json").exists() and (outdir / "run.json").exists()
    run("export", rid, str(outdir), expected=2)
