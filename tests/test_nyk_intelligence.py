"""Automated tests for DJ NYK Research DB, Set Timeline Analyzer, WAV Renderer, QC, and Feedback ML."""

from __future__ import annotations

from pathlib import Path

from dj_master_pro.database import DJDatabase
from dj_master_pro.models import TrackAnalysis
from dj_master_pro.nyk_intelligence import (
    PERFORMANCE_MODES,
    STYLE_PROFILES,
    analyze_dj_set_recording,
    evaluate_mix_quality_100,
    get_nyk_research,
    record_feedback_and_learn,
    render_dj_transition_wav,
    score_candidate_intelligent,
)
from tests.test_dj_master_pro import _make_synthetic_track


def test_nyk_research_catalog_and_profiles(tmp_path: Path) -> None:
    db = DJDatabase(tmp_path / "nyk.db")
    works = get_nyk_research(db)
    assert len(works) >= 12
    names = {w["name"] for w in works}
    assert "Electronyk Podcast" in names
    assert "Bollywood Sunset Mix" in names
    assert "Adhunyk Lab" in names
    # Never fabricate BPMs on unanalysed external records
    assert all(w["bpm"] is None for w in works)
    assert len(STYLE_PROFILES) == 6
    assert len(PERFORMANCE_MODES) == 10


def test_phase5_selector_and_feedback_learning(tmp_path: Path) -> None:
    db = DJDatabase(tmp_path / "ml.db")
    t1 = TrackAnalysis(
        track_id="a1", title="Bollywood Sunset Vocal", artist="Artist A",
        genre="Bollywood EDM", duration_sec=200, bpm=124.0, camelot_key="8A",
        energy_level=7.0, mood="Melodic", phrase_boundaries_sec=[0.0, 15.5, 31.0],
    )
    t2 = TrackAnalysis(
        track_id="b2", title="Afro Sunset Groove", artist="Artist B",
        genre="Afro House", duration_sec=210, bpm=124.0, camelot_key="9A",
        energy_level=7.8, mood="Melodic", phrase_boundaries_sec=[0.0, 15.5, 31.0],
    )
    scored = score_candidate_intelligent(t1, t2)
    assert scored["score"] >= 85.0
    assert len(scored["reasons"]) >= 3

    fb = record_feedback_and_learn(
        db, from_track_id="a1", to_track_id="b2", transition_style="long-blend", rating=1
    )
    assert fb["feedback_count"] == 1
    assert abs(sum(fb["weights"].values()) - 1.0) < 0.01


def test_set_timeline_and_real_wav_render_qc(tmp_path: Path) -> None:
    db = DJDatabase(tmp_path / "render.db")
    w1 = _make_synthetic_track(tmp_path / "track1.wav", bpm=124.0, root_hz=220.0, duration_sec=10.0)
    w2 = _make_synthetic_track(tmp_path / "track2.wav", bpm=124.0, root_hz=246.94, duration_sec=10.0)
    out_wav = tmp_path / "rendered_mix.wav"

    res = render_dj_transition_wav(w1, w2, out_wav, crossfade_sec=3.0)
    assert out_wav.exists()
    assert res["duration_sec"] > 12.0
    assert res["quality_control"]["overall_score"] >= 70.0

    timeline = analyze_dj_set_recording(out_wav, db=db)
    assert timeline["timeline"][0]["event"] == "Intro"
    qc = evaluate_mix_quality_100(out_wav)
    assert "deductions" in qc
