"""Automated test suite for DJ MASTER PRO covering synthetic audio, scoring, transitions, sets, and Rekordbox XML."""

from __future__ import annotations

import xml.etree.ElementTree as ET
from pathlib import Path

import numpy as np
import pytest
import soundfile as sf

from dj_master_pro.analyzer import analyze_track
from dj_master_pro.database import DJDatabase
from dj_master_pro.instructor import evaluate_practice_mix, get_lessons
from dj_master_pro.models import ScoringWeights, TrackAnalysis
from dj_master_pro.music_theory import camelot_compatibility, to_camelot
from dj_master_pro.recommender import recommend_next_tracks
from dj_master_pro.rekordbox import RekordboxXMLAdapter, validate_rekordbox_xml
from dj_master_pro.set_creator import create_dj_set
from dj_master_pro.transitions import TRANSITION_STYLES, plan_transition


def _make_synthetic_track(
    path: Path,
    *,
    bpm: float = 124.0,
    root_hz: float = 220.0,  # A3 -> A minor triad (A, C, E)
    minor: bool = True,
    duration_sec: float = 24.0,
    sr: int = 22050,
) -> Path:
    """Generate a clean synthetic musical WAV with kick pulses at `bpm` and harmonic triad."""
    t = np.linspace(0, duration_sec, int(sr * duration_sec), endpoint=False, dtype=np.float32)

    # Harmonic pad (minor or major triad)
    third = root_hz * (2 ** (3 / 12)) if minor else root_hz * (2 ** (4 / 12))
    fifth = root_hz * (2 ** (7 / 12))
    harmony = 0.16 * (
        np.sin(2 * np.pi * root_hz * t)
        + 0.75 * np.sin(2 * np.pi * third * t)
        + 0.75 * np.sin(2 * np.pi * fifth * t)
    )

    # Clear kick drum impulse on every beat
    beat_interval = 60.0 / bpm
    kicks = np.zeros_like(t)
    beat_time = 0.0
    while beat_time < duration_sec - 0.2:
        idx = int(beat_time * sr)
        env_len = min(int(0.14 * sr), len(t) - idx)
        if env_len > 10:
            kt = np.linspace(0, 0.14, env_len, dtype=np.float32)
            freq_sweep = 135.0 * np.exp(-kt * 26.0) + 45.0
            kicks[idx : idx + env_len] += 0.65 * np.sin(2 * np.pi * freq_sweep * kt) * np.exp(-kt * 18.0)
        beat_time += beat_interval

    # Gentle intro ramp & outro fade
    env = np.ones_like(t)
    fade_n = int(2.5 * sr)
    env[:fade_n] = np.linspace(0.25, 1.0, fade_n)
    env[-fade_n:] = np.linspace(1.0, 0.25, fade_n)

    audio = np.clip((harmony + kicks) * env, -0.95, 0.95)
    sf.write(str(path), audio, sr)
    return path


def test_audio_analysis_bpm_key_beats_phrases(tmp_path: Path) -> None:
    db = DJDatabase(tmp_path / "test.db")
    wav = _make_synthetic_track(tmp_path / "house_124_am.wav", bpm=124.0, root_hz=220.0, minor=True, duration_sec=28.0)

    res = analyze_track(wav, db=db)
    assert res.duration_sec == pytest.approx(28.0, abs=0.5)
    # Allow 124 BPM or half/double octave detection within tolerance
    bpm_close = min(abs(res.bpm - 124.0), abs(res.bpm * 2 - 124.0), abs(res.bpm / 2 - 124.0))
    assert bpm_close <= 3.0, f"Detected BPM {res.bpm} too far from 124"
    assert res.bpm_confidence > 0.35
    assert res.camelot_key != "Unknown"
    assert res.key_confidence > 0.2
    assert len(res.beat_positions_sec) >= 20
    assert len(res.downbeats_sec) >= 5
    assert len(res.phrase_boundaries_sec) >= 1
    assert len(res.sections) >= 1
    assert res.audio_quality.sample_rate == 22050

    # Verify SQLite hash cache hit
    cached = analyze_track(wav, db=db)
    assert cached.track_id == res.track_id


def test_camelot_and_7_factor_recommendations(tmp_path: Path) -> None:
    assert to_camelot("A minor") == "8A"
    assert to_camelot("C major") == "8B"
    s_adj, _ = camelot_compatibility("8A", "9A")
    assert s_adj >= 90.0

    current = TrackAnalysis(
        track_id="t1", title="Current", artist="A", genre="Punjabi", language="Punjabi",
        duration_sec=180, bpm=100.0, musical_key="A minor", camelot_key="8A", energy_level=7.0,
    )
    pool = [
        TrackAnalysis(
            track_id="t2", title="Perfect Match", artist="B", genre="Punjabi", language="Punjabi",
            duration_sec=190, bpm=101.0, musical_key="E minor", camelot_key="9A", energy_level=7.4,
        ),
        TrackAnalysis(
            track_id="t3", title="Clash Track", artist="C", genre="Dubstep", language="English",
            duration_sec=200, bpm=140.0, musical_key="Eb minor", camelot_key="2A", energy_level=9.8,
        ),
        TrackAnalysis(
            track_id="t4", title="Good Groove", artist="D", genre="Bollywood", language="Hindi",
            duration_sec=185, bpm=98.0, musical_key="C major", camelot_key="8B", energy_level=6.8,
        ),
        TrackAnalysis(
            track_id="t5", title="Steady Follow", artist="E", genre="Punjabi", language="Punjabi",
            duration_sec=175, bpm=102.0, musical_key="D minor", camelot_key="7A", energy_level=7.2,
        ),
    ]
    recs = recommend_next_tracks(current, pool, weights=ScoringWeights())
    assert len(recs) >= 3
    assert recs[0].track_id in {"t2", "t5"}
    assert recs[-1].track_id == "t3"


def test_all_15_transition_plans_and_7_stage_set() -> None:
    t1 = TrackAnalysis(
        track_id="a", title="Track A", artist="DJ 1", genre="House", duration_sec=210,
        bpm=124.0, bpm_confidence=0.9, camelot_key="8A", energy_level=6.0,
        downbeats_sec=[0.0, 1.94, 3.87], phrase_boundaries_sec=[0.0, 15.5, 160.0],
    )
    t2 = TrackAnalysis(
        track_id="b", title="Track B", artist="DJ 2", genre="House", duration_sec=200,
        bpm=125.0, bpm_confidence=0.9, camelot_key="9A", energy_level=7.0,
        downbeats_sec=[0.0, 1.92], phrase_boundaries_sec=[0.0, 15.36],
    )
    for style in TRANSITION_STYLES:
        plan = plan_transition(t1, t2, style=style)
        assert plan.transition_style == style
        assert plan.estimated_mixing_duration_sec > 0

    # Build 7-stage set
    pool = [
        TrackAnalysis(
            track_id=f"s{i}", title=f"Song {i}", artist=f"Artist {i}",
            genre="Bollywood" if i % 2 == 0 else "Punjabi",
            language="Hindi" if i % 2 == 0 else "Punjabi",
            duration_sec=190.0, bpm=100.0 + i * 2.0, camelot_key=f"{(i % 12) + 1}A",
            energy_level=4.0 + (i % 6),
        )
        for i in range(12)
    ]
    dj_set = create_dj_set(pool, event_type="House Party", target_duration_min=20.0)
    assert len(dj_set.tracks) >= 4
    assert dj_set.actual_duration_min > 5.0


def test_rekordbox_xml_roundtrip_safety_and_validation(tmp_path: Path) -> None:
    db = DJDatabase(tmp_path / "rb.db")
    audio_file = _make_synthetic_track(tmp_path / "rb_track.wav", bpm=120.0, duration_sec=12.0)
    uri = "file://localhost/" + audio_file.as_posix().lstrip("/")

    src_xml = tmp_path / "rekordbox_source.xml"
    src_xml.write_text(
        f"""<?xml version="1.0" encoding="UTF-8"?>
<DJ_PLAYLISTS Version="1.0.0">
  <PRODUCT Name="rekordbox" Version="6.8.1" Company="AlphaTheta"/>
  <COLLECTION Entries="1">
    <TRACK TrackID="101" Name="Test Desi Drop" Artist="DJ Test" Genre="Bollywood" TotalTime="12" AverageBpm="120.00" Tonality="8A" CustomUnknownAttr="xyz" Location="{uri}">
      <TEMPO Inizio="0.000" Bpm="120.00" Metro="4/4" Battito="1"/>
      <POSITION_MARK Name="Drop" Type="0" Start="4.000" Num="0"/>
    </TRACK>
  </COLLECTION>
  <PLAYLISTS>
    <NODE Type="0" Name="ROOT" Count="1">
      <NODE Name="Party Warmup" Type="1" KeyType="0" Entries="1">
        <TRACK Key="101"/>
      </NODE>
    </NODE>
  </PLAYLISTS>
</DJ_PLAYLISTS>""",
        encoding="utf-8",
    )

    rb = RekordboxXMLAdapter()
    imp = rb.import_library(src_xml, db, analyse_missing=True)
    assert len(imp.tracks) == 1
    assert "Party Warmup" in imp.playlists
    assert "TRACK@CustomUnknownAttr" in imp.unsupported_fields
    assert imp.tracks[0].file_exists is True

    out_xml = tmp_path / "exported.xml"
    out_xml.write_text("<OLD/>", encoding="utf-8")

    tracks = db.list_tracks()
    # Must require approval first
    unapproved = rb.export_playlist("Party Warmup", tracks, out_xml, approve=False)
    assert unapproved["exported"] is False
    assert unapproved["requires_approval"] is True

    # Approved export creates backup + valid XML
    approved = rb.export_playlist("Party Warmup", tracks, out_xml, approve=True)
    assert approved["exported"] is True
    assert approved["backup_path"] is not None
    assert Path(approved["backup_path"]).exists()
    val = validate_rekordbox_xml(out_xml)
    assert val["valid"] is True
    ET.parse(str(out_xml))


def test_curriculum_and_practice_evaluation(tmp_path: Path) -> None:
    lessons = get_lessons()
    assert set(lessons.keys()) == {"beginner", "intermediate", "advanced", "professional"}

    db = DJDatabase(tmp_path / "eval.db")
    mix_wav = _make_synthetic_track(tmp_path / "practice_mix.wav", bpm=122.0, duration_sec=25.0)
    report = evaluate_practice_mix(mix_wav, db=db)
    assert report.overall_score > 0
    assert len(report.strengths) >= 1
    assert len(db.get_practice_logs()) == 1
