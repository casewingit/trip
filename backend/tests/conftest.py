"""The lifespan starts the real daily collector; tests deliberately do not enter it."""
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app import db
from app.main import app, clear_response_cache, realtime_cooldown, realtime_limiter


@pytest.fixture
def api(tmp_path, monkeypatch):
    monkeypatch.setattr(db, 'DATA_DIR', tmp_path)
    monkeypatch.setattr(db, 'DB_PATH', tmp_path / 'test.db')
    monkeypatch.delenv('MOFA_API_KEY', raising=False)
    clear_response_cache()
    realtime_limiter.reset()
    realtime_cooldown.reset()
    db.init_db()
    client = TestClient(app)
    yield client
    client.close()
