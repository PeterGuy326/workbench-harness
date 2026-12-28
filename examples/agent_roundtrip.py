"""Local agent integration. The host processes only actions offered by the current card."""

from pathlib import Path
from tempfile import TemporaryDirectory

from workbench_harness.store import Store
from workbench_harness.surface import make_action


def main():
    with TemporaryDirectory() as directory:
        path = Path(directory) / "example.db"
        host = Store(path)
        state = host.create("review")
        run_id = state["id"]
        # A reviewer presses the button named 'back' on the card.
        note = make_action(state["surface"], "request_caption", {"note": "请注明横轴单位。"})
        print(note.model_dump_json(exclude_none=True, indent=2))
        state = host.apply(run_id, note, token="review-1")

        # A second client can reconnect with only the local database and run ID.
        client = Store(path)
        state = client.get(run_id)
        caption = make_action(state["surface"], "supply", {"caption": "横轴为小时，数据仅作演示。"})
        state = client.apply(run_id, caption)
        assert state["step"] == "check"

        # Test fixture for an explicit human confirmation.
        decision = make_action(state["surface"], "accept", {"verified": True})
        state = host.apply(run_id, decision)
        assert state["done"]
        print(host.artifact(run_id, state["revision"], "caption.md"))


if __name__ == "__main__":
    main()
