"""Build a standalone public gallery from the packaged examples only."""

import json
import os
import shutil
import subprocess
import tempfile
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

from workbench_harness import __version__
from workbench_harness.recipe import load_cases
from workbench_harness.surface import compile_surface, gallery

ROOT = Path(__file__).resolve().parents[1]
SITE = ROOT / "site"
STATIC = ROOT / "src/workbench_harness/static"
DEST = ROOT / "dist/workbench-studio-harness"


def catalog():
    cases = {}
    for key, recipe in load_cases().items():
        values = recipe.initial()
        cases[key] = {
            "recipe": recipe.model_dump(mode="json", exclude_defaults=True),
            "values": values,
            "steps": {step: compile_surface(recipe, step, values, key, 1) for step in recipe.steps},
        }
    return dict(**gallery(), cases=cases, version=__version__)


def build(out):
    data = catalog()
    for file in ("index.html", "stack.svg", "theme.css", "site.css"):
        shutil.copyfile(SITE / file, out / file)
    for file in ("mark.svg", "minis.png"):
        shutil.copyfile(STATIC / file, out / file)
    for file in ("LICENSE", "NOTICE"):
        shutil.copyfile(ROOT / file, out / file)
    (out / ".nojekyll").touch()
    shutil.copytree(SITE / "brand", out / "brand")
    with ZipFile(out / "wuji-brand.zip", "w", ZIP_DEFLATED) as package:
        package.write(out / "mark.svg", "mark.svg")
        for asset in sorted((out / "brand").glob("*.svg")):
            package.write(asset, asset.name)
        for file in ("LICENSE", "NOTICE"):
            package.write(out / file, file)
    entry = "import {init} from './main.js';init(" + json.dumps(data, ensure_ascii=False) + ")"
    binary = SITE / "node_modules/.bin" / ("esbuild.cmd" if os.name == "nt" else "esbuild")
    subprocess.run(
        [
            str(binary),
            "--bundle",
            "--target=es2022",
            "--minify",
            "--charset=utf8",
            "--outfile=" + str(out / "app.js"),
        ],
        input=entry.encode(),
        cwd=SITE,
        check=True,
    )
    with ZipFile(out / "wuji-card.zip", "w", ZIP_DEFLATED) as package:
        for file in ("embed.js", "surface.js", "ui.js"):
            package.write(STATIC / file, file)
        for file in ("LICENSE", "NOTICE"):
            package.write(out / file, file)
        package.write(SITE / "theme.css", "app.css")
        package.write(SITE / "embed.html", "index.html")
        package.writestr("card.json", json.dumps(data["surface"], ensure_ascii=False, indent=2))


if __name__ == "__main__":
    DEST.parent.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=DEST.parent) as stage:
        build(Path(stage))
        if DEST.exists():
            shutil.rmtree(DEST)
        Path(stage).rename(DEST)
    print(DEST)
