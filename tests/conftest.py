import pytest

from workbench_harness.store import Store


@pytest.fixture
def store(tmp_path):
    return Store(tmp_path / "state.db")
