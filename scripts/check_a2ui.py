"""Validate both wire directions and each rendered node against pinned upstream JSON Schemas."""

import argparse
import hashlib
import json
from pathlib import Path
from urllib.request import Request, urlopen

import regex
from jsonschema import Draft202012Validator, FormatChecker, ValidationError, validators
from referencing import Registry, Resource

from workbench_harness.recipe import load_cases
from workbench_harness.surface import compile_surface, gallery, make_action

REF = "a5f9fbad4a6e1d96b323c11e38ab05cb97a8e37f"
BASE = f"https://raw.githubusercontent.com/a2ui-project/a2ui/{REF}/"
FILES = {
    "specification/v1_0/json/common_types.json": "a0b7eba6314bc286b7e97164a7c024a81c79f351abb56937074fb65bad515754",
    "specification/v1_0/json/agent_to_renderer.json": "d15e9233bffd8a73f7e5b043a2b095eb5418d5779364b45db30a2f9ce70c3b61",
    "specification/v1_0/json/renderer_to_agent.json": "37943270bac2435bf3c571ce88bf22d0905c0e3fd4a4bea7e5a1387759828931",
    "catalogs/basic/v1/catalog.json": "4d625000da803693b778473ccb72c85d5f975a84cab2c175b6117e8d27c123db",
}


def download(remote: str) -> bytes:
    raw = Request(BASE + remote)
    api = Request(
        f"https://api.github.com/repos/a2ui-project/a2ui/contents/{remote}?ref={REF}",
        headers={"Accept": "application/vnd.github.raw+json"},
    )
    for request in (raw, api, raw):
        try:
            with urlopen(request, timeout=20) as response:
                return response.read(256 * 1024)
        except OSError as error:
            reason = str(error)
    raise SystemExit(f"Could not download {remote} ({reason}). Use --dir to validate offline.")


def schemas(directory: Path, fetch: bool) -> dict:
    results = {}
    for remote, digest in FILES.items():
        path = directory / Path(remote).name
        if not path.is_file() and fetch:
            directory.mkdir(parents=True, exist_ok=True)
            data = download(remote)
            if hashlib.sha256(data).hexdigest() != digest:
                raise SystemExit("unexpected upstream file " + remote)
            path.write_bytes(data)
        if not path.is_file():
            raise SystemExit("missing schema " + path.name + ", run with --fetch or provide --dir")
        data = path.read_bytes()
        if hashlib.sha256(data).hexdigest() != digest:
            raise SystemExit("unexpected schema " + path.name)
        results[path.stem] = json.loads(data)
    return results


def pattern(validator, expression, instance, schema):
    # ComponentId uses Unicode property escapes, unsupported by stdlib re.
    if isinstance(instance, str) and not regex.search(expression, instance):
        yield ValidationError(f"{instance!r} does not match {expression!r}")


def validate(spec: dict):
    validator = validators.extend(Draft202012Validator, {"pattern": pattern})
    registry = Registry().with_resources(
        (s["$id"], Resource.from_contents(s)) for s in spec.values()
    )
    cat = spec["catalog"]["$id"]
    registry = registry.with_resource(
        cat.replace("catalog.json", "common_types.json"),
        Resource.from_contents(spec["common_types"]),
    )

    def check(schema, item):
        validator(schema, registry=registry, format_checker=FormatChecker()).validate(item)

    counts = {"surfaces": 0, "components": 0, "actions": 0}

    def check_surface(surface):
        counts["surfaces"] += 1
        for msg in surface:
            check(spec["agent_to_renderer"], msg)
        for node in surface[1]["updateComponents"]["components"]:
            rule = {
                "allOf": [
                    {"$ref": spec["common_types"]["$id"] + "#/$defs/ComponentCommon"},
                    {"$ref": cat + "#/components/" + node["component"]},
                ],
                "unevaluatedProperties": False,
            }
            check(rule, node)
            counts["components"] += 1
            if node["component"] == "Button":
                doc = make_action(surface, node["action"]["event"]["name"])
                check(spec["renderer_to_agent"], doc.model_dump(mode="json", exclude_none=True))
                counts["actions"] += 1

    for recipe in load_cases().values():
        for key in recipe.steps:
            check_surface(compile_surface(recipe, key, recipe.initial(), "example", 3))
    check_surface(gallery()["surface"])
    print("A2UI 1.0", counts)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--fetch", action="store_true", help="Download missing schemas and verify SHA-256"
    )
    parser.add_argument("--dir", type=Path, default=Path(".cache/a2ui"))
    args = parser.parse_args()
    validate(schemas(args.dir, args.fetch))
