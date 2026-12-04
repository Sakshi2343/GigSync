import os
import sys
from pathlib import Path

import pytest

# Must be set before the app (and its settings) are imported.
os.environ["AI_SERVICE_KEY"] = "test-internal-key"

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "scripts"))


@pytest.fixture(scope="session")
def sample_pdf(tmp_path_factory) -> bytes:
    from make_sample_resume import build

    path = tmp_path_factory.mktemp("pdf") / "resume.pdf"
    build(str(path))
    return path.read_bytes()


@pytest.fixture(scope="session")
def client():
    from fastapi.testclient import TestClient

    from main import app

    return TestClient(app, headers={"X-Internal-Key": "test-internal-key"})
