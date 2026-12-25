"""Integration tests for CLI commands and FastAPI local dashboard endpoints."""

from __future__ import annotations

from pathlib import Path

from fastapi.testclient import TestClient

from dj_master_pro.cli import main as cli_main
from dj_master_pro.server import app
from tests.test_dj_master_pro import _make_synthetic_track


def test_cli_core_commands(tmp_path: Path, monkeypatch) -> None:
    db_file = tmp_path / "cli_test.db"
    monkeypatch.setattr("dj_master_pro.cli.DJDatabase", lambda: __import__("dj_master_pro.database", fromlist=["DJDatabase"]).DJDatabase(db_file))

    t1 = _make_synthetic_track(tmp_path / "track_one.wav", bpm=122.0, duration_sec=14.0)
    t2 = _make_synthetic_track(tmp_path / "track_two.wav", bpm=124.0, duration_sec=14.0)

    assert cli_main(["analyse-song", str(t1)]) == 0
    assert cli_main(["analyse-song", str(t2)]) == 0
    assert cli_main(["find-next-song", str(t1)]) == 0
    assert cli_main(["mix-plan", str(t1), str(t2), "--style", "bass-swap"]) == 0
    assert cli_main(["harmonic-mix", "8A"]) == 0
    assert cli_main(["find-songs", "--bpm-min", "100", "--bpm-max", "140"]) == 0
    assert cli_main(["create-mashup", str(t1), str(t2)]) == 0
    assert cli_main(["learn-dj", "--level", "beginner"]) == 0
    assert cli_main(["dj-practice", "--level", "intermediate"]) == 0
    assert cli_main(["suggest-cues", str(t1)]) == 0
    assert cli_main(["create-dj-set", "--event", "Party", "--duration", "15"]) == 0
    assert cli_main(["event-dj", "--event", "Wedding", "--duration", "15"]) == 0


def test_fastapi_server_endpoints() -> None:
    client = TestClient(app)
    r = client.get("/")
    assert r.status_code == 200
    assert "DJ MASTER PRO" in r.text

    h = client.get("/api/health")
    assert h.status_code == 200
    assert h.json()["status"] == "ok"

    st = client.get("/api/transitions/styles")
    assert st.status_code == 200
    assert len(st.json()) == 15

    ac = client.get("/api/academy/lessons?level=beginner")
    assert ac.status_code == 200
    assert "beginner" in ac.json()["lessons"]
