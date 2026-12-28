# Workbench Studio Harness

Design a workflow on a visual canvas or edit its JSON directly. Start a run in chat, inspect its files in a terminal and resume from the same revision. The user interface and examples are in Simplified Chinese. Python 3.11+ is required.

[中文说明](../README.md) · [Apache-2.0](../LICENSE)

![Workbench Studio Harness example gallery](images/cases.png)

## Run locally

```sh
git clone https://github.com/PeterGuy326/workbench-studio-harness.git
cd workbench-studio-harness
uv sync --locked
uv run wh web
```

Visit [the gallery](http://localhost:18028/#cases). Run `uv run wh tui` in a second terminal. Alternatively, install the project in a virtual environment with `python -m pip install .` and call `wh` directly.

Try the featured creator workflow. Edit a sample article, generate four Markdown layouts plus a shot list and subtitles, then review the files. The submit action simulates a missing acknowledgement. In the TUI, press F3 to find the run and Ctrl+S to reconcile the local receipt. Refresh the browser to see the completed revision.

| Command | Purpose |
| --- | --- |
| `uv run wh init handoff` | Scaffold a runnable JSON workflow |
| `uv run wh validate handoff.json` | Check field contracts, reachability and terminal paths |
| `uv run wh --cases handoff.json tui` | Load a case alongside the eight bundled examples |
| `uv run wh start review` | Create a run and print its ID and card |
| `uv run wh surface RUN` | Print A2UI JSONL for a run |
| `uv run wh export RUN ./my-output` | Save versioned artifacts, case definition and run log |
| `uv run python examples/agent_roundtrip.py` | Run an isolated example using the Python API |

## Build a workbench

The sidebar shows the current workbench and step. Select its name to switch cases. Switching between the canvas and JSON editor in one tab keeps your draft and returns to the selected node if it still exists. Chat and terminal runs keep the name captured when the run started.

![A workflow graph and the editable review card](images/studio.png)

Open the [creator canvas](http://localhost:18028/#studio/creator/review). Select any node to edit its title, prompt, input fields, required values and outgoing actions. Click the plus on an edge to insert a confirmation. Check the A2UI card, terminal layout or message tree in the inspector. Preview actions only navigate the graph.

Choose **保存** to save a reusable case. Built-in and file templates are read-only, so the editor assigns a fresh ID for the copy. Cases saved in the same SQLite database are available in the gallery, in `wh cases` and under F2 in the terminal. Saving a newer revision leaves existing runs intact. Unsaved edits last until the page reloads. Use the download button to share a workflow definition. Review its defaults before sharing.

Choose **试运行** to create an actual local run starting at the first node. Compact screens default to the searchable gallery and a step list with an optional canvas view.

## Design

The compiler emits a subset of the A2UI 1.0 basic catalog. A Textual app and a browser renderer consume the same component tree. The [Web Component](../src/workbench_harness/static/embed.js) accepts a complete message array and emits a `workbench-action` event. A [live example](http://localhost:18028/embed) previews an action without saving a run.

The engine pins each run to a snapshot of its recipe. It validates the originating button, action name, revision, allowed fields and values. SQLite commits the new state, artifacts and event together. Duplicate deliveries return the current state. A stale action receives HTTP 409.

This is a single-user local application. Files and run history are plaintext. Keep credentials and private work out of shared exports. The bundled tools use templates and a local inbox. They do not require external model access, publish to platforms or initiate payments. Production integrations need their own authorization and reconciliation mechanisms.

[Recipe example](../examples/first-workbench.json) · [Case schema](case.schema.json) · [HTTP and embedding guide in Chinese](integration.md)
