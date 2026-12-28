"""Loopback-only chat and a small JSON adapter for non-browser clients."""

import re
from pathlib import Path

from fastapi import FastAPI, Header, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse, PlainTextResponse
from fastapi.staticfiles import StaticFiles
from pydantic import Field

from . import __version__
from .recipe import Problem, Recipe, Slug, Strict
from .store import Store, encode
from .surface import Envelope, gallery

STATIC = Path(__file__).with_name("static")


class Start(Strict):
    caseId: Slug


class SaveCase(Strict):
    recipe: Recipe
    previous: int = Field(default=0, ge=0)


class Note(Strict):
    text: str = Field(min_length=1, max_length=2000)


def build_app(store: Store, creator_url: str | None = None) -> FastAPI:
    if creator_url and not re.fullmatch(
        r"http://(?:localhost|127\.0\.0\.1)(?::[0-9]{1,5})?/[A-Za-z0-9/#_=?.&%-]*", creator_url
    ):
        raise Problem("案例链接必须是本机 HTTP 地址")
    app = FastAPI(
        title="Workbench Studio Harness", version=__version__, docs_url=None, redoc_url=None
    )

    @app.middleware("http")
    async def local(request: Request, call_next):
        host = request.headers.get("host", "").lower()
        if not re.fullmatch(r"(localhost|127\.0\.0\.1|\[::1\])(:[0-9]{1,5})?", host):
            return JSONResponse({"detail": "只允许本机访问"}, status_code=403)
        origin = request.headers.get("origin")
        if origin and origin != f"{request.url.scheme}://{host}":
            return JSONResponse({"detail": "禁止跨站访问"}, status_code=403)
        if request.method not in ("GET", "HEAD"):
            if request.headers.get("sec-fetch-site", "same-origin") not in ("same-origin", "none"):
                return JSONResponse({"detail": "禁止跨站操作"}, status_code=403)
            if request.headers.get("content-type", "").split(";")[0].strip() != "application/json":
                return JSONResponse({"detail": "请求需要 application/json"}, status_code=415)
            size = request.headers.get("content-length", "")
            if not re.fullmatch(r"[0-9]{1,8}", size) or int(size) > 262144:
                return JSONResponse({"detail": "JSON 需有长度且不能超过 256 KiB"}, status_code=413)
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["Content-Security-Policy"] = (
            "default-src 'self'; connect-src 'self'; img-src 'self' data:; frame-ancestors 'none'; "
            "object-src 'none'; base-uri 'none'; form-action 'none'; script-src 'self'; style-src 'self'"
        )
        response.headers["Referrer-Policy"] = "no-referrer"
        response.headers["Cache-Control"] = "no-store"
        response.headers["Cross-Origin-Resource-Policy"] = "same-origin"
        return response

    @app.exception_handler(Problem)
    async def problem_handler(request, exc):
        return JSONResponse({"detail": str(exc)}, status_code=exc.status)

    @app.exception_handler(RequestValidationError)
    async def invalid(request, exc):
        item = exc.errors()[0]
        loc = ".".join(str(part) for part in item["loc"][1:])
        return JSONResponse({"detail": f"请检查 {loc or 'JSON'} · {item['msg']}"}, status_code=422)

    @app.get("/")
    def index():
        return FileResponse(STATIC / "index.html")

    @app.get("/embed")
    def embed():
        return FileResponse(STATIC / "embed.html")

    @app.get("/api/health")
    def info():
        return {"app": "workbench-harness", "version": __version__, "creatorUrl": creator_url}

    @app.get("/api/cases")
    def cases():
        return store.case_summaries()

    @app.post("/api/library")
    def save_case(data: SaveCase):
        return store.save_case(data.recipe, data.previous)

    @app.get("/api/cases/{slug}")
    def case(slug: str):
        return store.case(slug).model_dump(exclude_defaults=True)

    @app.get("/api/catalog")
    def catalog():
        return gallery()

    @app.get("/api/starter")
    def starter():
        from .cli import template

        return template("my-first").model_dump(exclude_defaults=True)

    @app.get("/api/schema")
    def schema():
        return Recipe.model_json_schema()

    @app.get("/api/runs")
    def history():
        return store.list()

    @app.post("/api/runs", status_code=201)
    def start(data: Start):
        return store.create(data.caseId)

    @app.post("/api/preview")
    def preview(data: Recipe, step: str | None = None):
        from .surface import compile_surface

        target = data.start if step is None else step
        if target not in data.steps:
            raise Problem("没有这个步骤", 404)
        return {
            "case": data.summary_data(),
            "surface": compile_surface(data, target, data.initial(), "preview", 1),
        }

    @app.post("/api/custom", status_code=201)
    def custom(data: Recipe):
        if data.id in store.templates:
            raise Problem("请使用与内置案例不同的 id")
        return store.start(data)

    @app.get("/api/runs/{rid}")
    def get(rid: str):
        return store.get(rid)

    @app.get("/api/runs/{rid}/case")
    def definition(rid: str):
        return store.definition(rid).model_dump(exclude_defaults=True)

    @app.get("/api/runs/{rid}/surface")
    def surface(rid: str):
        lines = [encode(m) for m in store.get(rid)["surface"]]
        return PlainTextResponse("\n".join(lines) + "\n", media_type="application/jsonl")

    @app.post("/api/runs/{rid}/action")
    def action(rid: str, body: Envelope, idempotency_key: str | None = Header(default=None)):
        return store.apply(rid, body, idempotency_key)

    @app.post("/api/runs/{rid}/notes")
    def note(rid: str, body: Note):
        return store.note(rid, body.text)

    @app.get("/api/runs/{rid}/files/{rev}/{name}")
    def artifact(rid: str, rev: int, name: str):
        text = store.artifact(rid, rev, name)
        return PlainTextResponse(
            text, headers={"Content-Disposition": f'attachment; filename="{name}"'}
        )

    app.mount("/assets", StaticFiles(directory=STATIC), name="assets")
    return app
