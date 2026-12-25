"""Local Music Library Manager: folder scanning, duplicate/missing checks, and multi-filter queries."""

from __future__ import annotations

from pathlib import Path
from typing import Any

from .analyzer import SUPPORTED_EXTENSIONS, analyze_track
from .database import DJDatabase
from .models import TrackAnalysis


def scan_music_folder(
    folder_path: str | Path,
    db: DJDatabase,
    *,
    max_files: int = 50,
    max_duration_sec: float | None = 120.0,
) -> dict[str, Any]:
    """Scan a folder one track at a time (4 GB RAM safe), detecting duplicates without moving/deleting files."""
    folder = Path(folder_path).resolve()
    if not folder.exists() or not folder.is_dir():
        raise FileNotFoundError(f"Music folder not found: {folder}")

    audio_files = sorted(
        [p for p in folder.rglob("*") if p.is_file() and p.suffix.lower() in SUPPORTED_EXTENSIONS]
    )

    analysed: list[str] = []
    skipped_cached: list[str] = []
    duplicates: list[dict[str, str]] = []
    errors: list[dict[str, str]] = []
    seen_hashes: dict[str, str] = {}

    for p in audio_files[:max_files]:
        try:
            existing = db.get_track_by_path(str(p))
            if existing is not None:
                skipped_cached.append(str(p))
                if existing.file_hash in seen_hashes:
                    duplicates.append({"file": str(p), "duplicate_of": seen_hashes[existing.file_hash]})
                elif existing.file_hash:
                    seen_hashes[existing.file_hash] = str(p)
                continue

            result = analyze_track(p, db=db, max_duration_sec=max_duration_sec)
            if result.file_hash in seen_hashes:
                duplicates.append({"file": str(p), "duplicate_of": seen_hashes[result.file_hash]})
            elif result.file_hash:
                seen_hashes[result.file_hash] = str(p)
            analysed.append(f"{result.artist} - {result.title} ({result.bpm:.1f} BPM, {result.camelot_key})")
        except Exception as exc:
            errors.append({"file": str(p), "error": str(exc)})

    return {
        "folder": str(folder),
        "total_audio_files_found": len(audio_files),
        "processed_limit": max_files,
        "newly_analysed": len(analysed),
        "cached_skipped": len(skipped_cached),
        "duplicates_detected": duplicates,
        "errors": errors,
        "tracks_added": analysed,
    }


def detect_missing_files(db: DJDatabase) -> list[dict[str, str]]:
    """Report library entries whose local audio files no longer exist on disk (never deletes automatically)."""
    missing: list[dict[str, str]] = []
    for t in db.list_tracks(limit=5000):
        if t.file_path and not Path(t.file_path).exists():
            missing.append({"track_id": t.track_id, "title": t.title, "file_path": t.file_path})
    return missing


def find_genre_bridge_tracks(
    pool: list[TrackAnalysis], from_genre: str, to_genre: str
) -> list[TrackAnalysis]:
    """Find tracks whose BPM/energy/genre sit comfortably between two target genres."""
    g1 = [t for t in pool if from_genre.lower() in t.genre.lower()]
    g2 = [t for t in pool if to_genre.lower() in t.genre.lower()]
    if not g1 or not g2:
        return pool[:5]
    avg_bpm_1 = sum(t.bpm for t in g1 if t.bpm > 0) / max(1, len([t for t in g1 if t.bpm > 0]))
    avg_bpm_2 = sum(t.bpm for t in g2 if t.bpm > 0) / max(1, len([t for t in g2 if t.bpm > 0]))
    mid_bpm = (avg_bpm_1 + avg_bpm_2) / 2.0
    ranked = sorted(pool, key=lambda t: abs((t.bpm or mid_bpm) - mid_bpm))
    return ranked[:5]
