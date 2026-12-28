"""Versioned, transactional workflow store. A run pins the definition it started with."""

import hashlib
import json
import os
import re
import sqlite3
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path
from uuid import uuid4

from .recipe import Problem, Recipe, load_cases
from .surface import Envelope, compile_surface, now, surface_id
from .tools import produce

SCHEMA = """
CREATE TABLE IF NOT EXISTS runs(
 id TEXT PRIMARY KEY, recipe TEXT NOT NULL, title TEXT NOT NULL, case_id TEXT NOT NULL,
 step TEXT NOT NULL, step_title TEXT NOT NULL, rev INTEGER NOT NULL, done INTEGER NOT NULL,
 inputs TEXT NOT NULL, created TEXT NOT NULL, updated TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS events(
 seq INTEGER PRIMARY KEY, run TEXT NOT NULL REFERENCES runs(id), rev INTEGER NOT NULL,
 kind TEXT NOT NULL, happened TEXT NOT NULL, payload TEXT NOT NULL,
 token TEXT, fingerprint TEXT, UNIQUE(run,token));
CREATE TABLE IF NOT EXISTS files(
 run TEXT NOT NULL REFERENCES runs(id), rev INTEGER NOT NULL, name TEXT NOT NULL, body TEXT NOT NULL,
 PRIMARY KEY(run,rev,name));
CREATE TABLE IF NOT EXISTS inbox(
 run TEXT PRIMARY KEY REFERENCES runs(id), receipt TEXT NOT NULL UNIQUE, submitted TEXT NOT NULL,
 confirmed TEXT);
CREATE INDEX IF NOT EXISTS run_events ON events(run,seq);
"""


def encode(item) -> str:
    return json.dumps(
        item, ensure_ascii=False, separators=(",", ":"), sort_keys=True, allow_nan=False
    )


def default_db() -> Path:
    root = Path(os.environ.get("XDG_DATA_HOME") or Path.home() / ".local" / "share")
    return root / "workbench-harness" / "runs.db"


def summary(row) -> dict:
    return {
        "id": row["id"],
        "caseId": row["case_id"],
        "title": row["title"],
        "step": row["step"],
        "stepTitle": row["step_title"],
        "revision": row["rev"],
        "done": bool(row["done"]),
        "created": row["created"],
        "updated": row["updated"],
    }


class Store:
    def __init__(self, path: Path | None = None, cases: dict[str, Recipe] | None = None):
        self.path = (path or default_db()).expanduser().resolve()
        self.cases = load_cases() if cases is None else cases
        self.path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
        if not self.path.exists():
            self.path.touch(mode=0o600, exist_ok=True)
        with self.db() as con:
            con.executescript(SCHEMA)

    @contextmanager
    def db(self, write=False) -> Iterator[sqlite3.Connection]:
        con = sqlite3.connect(self.path, timeout=12)
        con.row_factory = sqlite3.Row
        try:
            con.execute("PRAGMA foreign_keys=ON")
            con.execute("BEGIN IMMEDIATE" if write else "BEGIN")
            yield con
            con.commit()
        finally:
            con.close()

    @staticmethod
    def _row(con, run_id):
        row = con.execute("SELECT * FROM runs WHERE id=?", (run_id,)).fetchone()
        if not row:
            raise Problem("找不到这次运行", 404)
        return row

    @staticmethod
    def _log(con, rid, rev, kind, ts, payload, token=None, digest=None):
        con.execute(
            "INSERT INTO events(run,rev,kind,happened,payload,token,fingerprint) VALUES (?,?,?,?,?,?,?)",
            (rid, rev, kind, ts, encode(payload), token, digest),
        )

    def list(self) -> list[dict]:
        with self.db() as con:
            return [
                summary(r)
                for r in con.execute("SELECT * FROM runs ORDER BY updated DESC,rowid DESC")
            ]

    def case(self, slug: str) -> Recipe:
        if slug not in self.cases:
            raise Problem("找不到这个案例", 404)
        return self.cases[slug]

    def create(self, slug: str) -> dict:
        return self.start(self.case(slug))

    def start(self, recipe: Recipe) -> dict:
        run_id = uuid4().hex
        created = now()
        step = recipe.steps[recipe.start]
        with self.db(True) as con:
            con.execute(
                "INSERT INTO runs VALUES (?,?,?,?,?,?,?,?,?,?,?)",
                (
                    run_id,
                    recipe.model_dump_json(),
                    recipe.title,
                    recipe.id,
                    recipe.start,
                    step.title,
                    1,
                    0,
                    encode(recipe.initial()),
                    created,
                    created,
                ),
            )
            self._log(
                con,
                run_id,
                1,
                "start",
                created,
                {"label": "开始" + recipe.title, "to": recipe.start, "summary": recipe.summary},
            )
            return self._state(con, run_id)

    def _state(self, con, rid: str) -> dict:
        row = self._row(con, rid)
        spec = Recipe.model_validate_json(row["recipe"])
        step = row["step"]
        events = [
            {
                "revision": ev["rev"],
                "kind": ev["kind"],
                "at": ev["happened"],
                **json.loads(ev["payload"]),
            }
            for ev in con.execute("SELECT * FROM events WHERE run=? ORDER BY seq", (rid,))
        ]
        files = [
            dict(x)
            for x in con.execute(
                "SELECT rev AS revision,name,length(body) AS size FROM files WHERE run=? ORDER BY rev DESC,name",
                (rid,),
            )
        ]
        receipt = con.execute(
            "SELECT receipt,submitted,confirmed FROM inbox WHERE run=?", (rid,)
        ).fetchone()
        return {
            **summary(row),
            "case": spec.summary_data(),
            "events": events,
            "artifacts": files,
            "receipt": dict(receipt) if receipt else None,
            "surface": compile_surface(spec, step, json.loads(row["inputs"]), rid, row["rev"]),
        }

    def get(self, rid: str) -> dict:
        with self.db() as con:
            return self._state(con, rid)

    def definition(self, rid: str) -> Recipe:
        with self.db() as con:
            return Recipe.model_validate_json(self._row(con, rid)["recipe"])

    def artifact(self, rid: str, revision: int, name: str) -> str:
        with self.db() as con:
            row = con.execute(
                "SELECT body FROM files WHERE run=? AND rev=? AND name=?", (rid, revision, name)
            ).fetchone()
            if not row:
                raise Problem("产物不存在", 404)
            return row["body"]

    def note(self, rid: str, text: str) -> dict:
        text = text.strip()
        if (
            not text
            or len(text) > 2000
            or any(not c.isprintable() and c not in "\n\r\t\u3000\xa0" for c in text)
        ):
            raise Problem("备注需要 1 到 2000 个可读字符")
        with self.db(True) as con:
            row = self._row(con, rid)
            ts = now()
            self._log(con, rid, row["rev"], "note", ts, {"label": text})
            con.execute("UPDATE runs SET updated=? WHERE id=?", (ts, rid))
            return self._state(con, rid)

    def apply(self, rid: str, message: Envelope, token: str | None = None) -> dict:
        ev = message.action
        raw = message.model_dump(mode="json", exclude_none=True)
        digest = hashlib.sha256(encode(raw).encode()).hexdigest()
        if token is None:
            token = digest
        if not re.fullmatch(r"[a-zA-Z0-9_.:-]{1,128}", token):
            raise Problem("幂等键格式错误")
        with self.db(True) as con:
            row = self._row(con, rid)
            existing = con.execute(
                "SELECT fingerprint FROM events WHERE run=? AND token=?", (rid, token)
            ).fetchone()
            if existing:
                if existing["fingerprint"] != digest:
                    raise Problem("同一请求标识已用于不同的操作", 409)
                return {**self._state(con, rid), "replayed": True}
            recipe = Recipe.model_validate_json(row["recipe"])
            current = recipe.steps[row["step"]]
            rev = row["rev"]
            ctx = ev.context.copy()
            expected = ctx.pop("revision", None)
            if type(expected) is not int or expected != rev or ev.surfaceId != surface_id(rid, rev):
                raise Problem("该卡片已更新，请刷新后复核新版本", 409)
            action = next(
                (
                    a
                    for a in current.actions
                    if a.event == ev.name and a.source == ev.sourceComponentId
                ),
                None,
            )
            if not action:
                raise Problem("事件名称或来源按钮与当前步骤不匹配")
            if set(current.edit) != ctx.keys():
                raise Problem("只接受当前卡片上完整的输入字段")
            for key, value in ctx.items():
                recipe.fields[key].check(value)
                if key in action.require and (
                    value is False or isinstance(value, str) and not value.strip()
                ):
                    raise Problem(f"请完成「{recipe.fields[key].label}」")
            inputs = json.loads(row["inputs"]) | ctx
            output = produce(action, inputs)
            ts = now()
            # This inbox is a local stand-in. No platform credentials, HTTP calls or retry loop.
            if action.tool == "submit":
                if con.execute("SELECT 1 FROM inbox WHERE run=?", (rid,)).fetchone():
                    raise Problem("已登记过，请核对回执", 409)
                receipt = "local-" + uuid4().hex[:12]
                con.execute("INSERT INTO inbox VALUES(?,?,?,NULL)", (rid, receipt, ts))
                output.summary = f"本地提交 {receipt} 已登记，等待核对。"
            if action.tool == "verify":
                result = con.execute(
                    "SELECT receipt,submitted FROM inbox WHERE run=? AND confirmed IS NULL",
                    (rid,),
                ).fetchone()
                if not result:
                    raise Problem("没有待核对的提交", 409)
                con.execute("UPDATE inbox SET confirmed=? WHERE run=?", (ts, rid))
                output.summary = f"查到原提交 {result['receipt']}，已核对。"
                output.files["receipt.json"] = json.dumps(
                    {"scope": "local-simulation", **dict(result), "confirmed": ts}, indent=2
                )
            rev += 1
            dest = recipe.steps[action.to]
            for key in dest.edit:
                if recipe.fields[key].kind == "check":
                    inputs[key] = False
            con.executemany(
                "INSERT INTO files VALUES (?,?,?,?)",
                [(rid, rev, k, v) for k, v in output.files.items()],
            )
            con.execute(
                "UPDATE runs SET step=?,step_title=?,rev=?,done=?,inputs=?,updated=? WHERE id=?",
                (action.to, dest.title, rev, int(dest.done), encode(inputs), ts, rid),
            )
            self._log(
                con,
                rid,
                rev,
                "action",
                ts,
                {
                    "label": action.label,
                    "event": action.event,
                    "source": action.source,
                    "from": row["step"],
                    "to": action.to,
                    "summary": output.summary,
                    "files": list(output.files),
                    "request": raw,
                },
                token,
                digest,
            )
            return self._state(con, rid)
