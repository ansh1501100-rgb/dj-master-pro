"""Optional Advanced Audio Features (CPU-friendly defaults, optional Demucs stems)."""

from __future__ import annotations

import shutil
import subprocess
from pathlib import Path
from typing import Any

import librosa
import numpy as np

from .models import TrackAnalysis
from .music_theory import camelot_compatibility, effective_bpm_ratio

OPTIONAL_DEMUCS_PYTHON = Path(
    r"C:\Users\Ansh Verma\.gemini\antigravity\scratch\.venv-motion\Scripts\python.exe"
)


def check_advanced_capabilities() -> dict[str, Any]:
    """Report availability of optional heavy audio tools without requiring a GPU."""
    has_ffmpeg = shutil.which("ffmpeg") is not None
    has_demucs = OPTIONAL_DEMUCS_PYTHON.exists()
    return {
        "ffmpeg": has_ffmpeg,
        "demucs_optional_env": has_demucs,
        "gpu_required": False,
        "note": "Basic waveform, acapella likelihood, mashup planning, and quality analysis run on CPU in <4 GB RAM.",
    }


def generate_waveform_peaks(file_path: str | Path, num_bars: int = 120) -> list[float]:
    """Generate compact normalized waveform amplitude peaks for UI rendering."""
    y, _ = librosa.load(str(file_path), sr=11025, mono=True, dtype=np.float32, duration=180.0)
    if len(y) == 0:
        return [0.0] * num_bars
    chunks = np.array_split(np.abs(y), num_bars)
    peaks = [float(np.max(c)) if len(c) else 0.0 for c in chunks]
    max_p = max(peaks) or 1.0
    return [round(p / max_p, 3) for p in peaks]


def separate_stems_optional(
    file_path: str | Path, output_dir: str | Path
) -> dict[str, Any]:
    """Run optional two-stem vocal/instrumental separation via Demucs if installed."""
    src = Path(file_path).resolve()
    out = Path(output_dir).resolve()
    out.mkdir(parents=True, exist_ok=True)
    if not OPTIONAL_DEMUCS_PYTHON.exists():
        return {
            "completed": False,
            "reason": "Optional Demucs environment not detected; core DJ features work without stem separation.",
        }
    cmd = [
        str(OPTIONAL_DEMUCS_PYTHON),
        "-m",
        "demucs",
        "--two-stems=vocals",
        "-o",
        str(out),
        str(src),
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True, timeout=600)
    return {
        "completed": proc.returncode == 0,
        "output_dir": str(out),
        "stderr_tail": proc.stderr[-400:] if proc.returncode != 0 else "",
    }


def plan_mashup(track_a: TrackAnalysis, track_b: TrackAnalysis) -> dict[str, Any]:
    """Assess mashup feasibility (vocal track over instrumental bed) & generate cue instructions."""
    eff_bpm, pct_diff, rel = effective_bpm_ratio(track_a.bpm, track_b.bpm)
    harm_score, harm_note = camelot_compatibility(track_a.camelot_key, track_b.camelot_key)

    # Decide which track provides vocals vs beat
    if track_a.vocal_presence >= track_b.vocal_presence:
        vocal_t, beat_t = track_a, track_b
    else:
        vocal_t, beat_t = track_b, track_a

    feasible = pct_diff <= 6.5 and harm_score >= 70.0
    return {
        "feasible": feasible,
        "vocal_deck": f"{vocal_t.artist} - {vocal_t.title} (vocal presence {vocal_t.vocal_presence:.2f})",
        "instrumental_deck": f"{beat_t.artist} - {beat_t.title} (percussive ratio {beat_t.percussive_ratio:.2f})",
        "bpm_alignment": f"{pct_diff:.1f}% difference ({rel}; target {beat_t.bpm:.1f} BPM)",
        "harmonic_compatibility": f"{harm_score:.0f}/100 ({harm_note})",
        "eq_blueprint": [
            f"Cut LOW EQ on '{vocal_t.title}' to 7 o'clock (-inf) or apply HPF at 220 Hz.",
            f"Carve MID EQ (-3 dB around 1.2 kHz) on '{beat_t.title}' so vocals stay crystal clear.",
            "Optionally isolate vocal stem with Demucs (--two-stems=vocals) for cleaner acapella drop.",
        ],
    }
