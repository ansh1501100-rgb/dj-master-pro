"""Lightweight SQLite persistence layer for DJ MASTER PRO (4 GB RAM friendly)."""

from __future__ import annotations

import json
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Iterator

from .models import ScoringWeights, TrackAnalysis

DEFAULT_DB_PATH = Path(__file__).resolve().parent.parent / "data" / "dj_master_pro.db"


class DJDatabase:
    """Thread-safe SQLite store for track analysis cache, library, playlists, and academy progress."""

    def __init__(self, db_path: Path | str | None = None) -> None:
        self.db_path = Path(db_path) if db_path else DEFAULT_DB_PATH
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._init_schema()

    @contextmanager
    def _connect(self) -> Iterator[sqlite3.Connection]:
        conn = sqlite3.connect(str(self.db_path), timeout=15.0)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA journal_mode=WAL;")
        conn.execute("PRAGMA synchronous=NORMAL;")
        try:
            yield conn
            conn.commit()
        finally:
            conn.close()

    def _init_schema(self) -> None:
        with self._connect() as conn:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS tracks (
                    track_id TEXT PRIMARY KEY,
                    file_path TEXT,
                    file_hash TEXT,
                    title TEXT NOT NULL,
                    artist TEXT NOT NULL,
                    genre TEXT,
                    language TEXT,
                    mood TEXT,
                    duration_sec REAL,
                    bpm REAL,
                    musical_key TEXT,
                    camelot_key TEXT,
                    energy_level REAL,
                    analysis_json TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );
                CREATE INDEX IF NOT EXISTS idx_tracks_bpm ON tracks(bpm);
                CREATE INDEX IF NOT EXISTS idx_tracks_camelot ON tracks(camelot_key);
                CREATE INDEX IF NOT EXISTS idx_tracks_genre ON tracks(genre);
                CREATE INDEX IF NOT EXISTS idx_tracks_hash ON tracks(file_hash);

                CREATE TABLE IF NOT EXISTS playlists (
                    playlist_name TEXT PRIMARY KEY,
                    source TEXT DEFAULT 'local',
                    metadata_json TEXT,
                    updated_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS playlist_items (
                    playlist_name TEXT NOT NULL,
                    position INTEGER NOT NULL,
                    track_id TEXT NOT NULL,
                    PRIMARY KEY (playlist_name, position),
                    FOREIGN KEY (playlist_name) REFERENCES playlists(playlist_name) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS academy_progress (
                    module_id TEXT PRIMARY KEY,
                    level TEXT NOT NULL,
                    completed INTEGER DEFAULT 0,
                    quiz_score REAL DEFAULT 0.0,
                    updated_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS practice_logs (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    recording_path TEXT NOT NULL,
                    overall_score REAL NOT NULL,
                    report_json TEXT NOT NULL,
                    created_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS settings (
                    key TEXT PRIMARY KEY,
                    value_json TEXT NOT NULL
                );
                """
            )

    @staticmethod
    def _now() -> str:
        return datetime.now(timezone.utc).isoformat()

    def save_track(self, analysis: TrackAnalysis) -> None:
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO tracks (
                    track_id, file_path, file_hash, title, artist, genre, language,
                    mood, duration_sec, bpm, musical_key, camelot_key, energy_level,
                    analysis_json, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(track_id) DO UPDATE SET
                    file_path=excluded.file_path,
                    file_hash=excluded.file_hash,
                    title=excluded.title,
                    artist=excluded.artist,
                    genre=excluded.genre,
                    language=excluded.language,
                    mood=excluded.mood,
                    duration_sec=excluded.duration_sec,
                    bpm=excluded.bpm,
                    musical_key=excluded.musical_key,
                    camelot_key=excluded.camelot_key,
                    energy_level=excluded.energy_level,
                    analysis_json=excluded.analysis_json,
                    updated_at=excluded.updated_at
                """,
                (
                    analysis.track_id,
                    analysis.file_path,
                    analysis.file_hash,
                    analysis.title,
                    analysis.artist,
                    analysis.genre,
                    analysis.language,
                    analysis.mood,
                    analysis.duration_sec,
                    analysis.bpm,
                    analysis.musical_key,
                    analysis.camelot_key,
                    analysis.energy_level,
                    analysis.model_dump_json(),
                    self._now(),
                ),
            )

    def get_track(self, track_id: str) -> TrackAnalysis | None:
        with self._connect() as conn:
            row = conn.execute(
                "SELECT analysis_json FROM tracks WHERE track_id = ?", (track_id,)
            ).fetchone()
            if not row:
                return None
            return TrackAnalysis.model_validate_json(row["analysis_json"])

    def get_track_by_hash(self, file_hash: str) -> TrackAnalysis | None:
        if not file_hash:
            return None
        with self._connect() as conn:
            row = conn.execute(
                "SELECT analysis_json FROM tracks WHERE file_hash = ? LIMIT 1", (file_hash,)
            ).fetchone()
            if not row:
                return None
            return TrackAnalysis.model_validate_json(row["analysis_json"])

    def get_track_by_path(self, file_path: str) -> TrackAnalysis | None:
        with self._connect() as conn:
            row = conn.execute(
                "SELECT analysis_json FROM tracks WHERE file_path = ? LIMIT 1", (file_path,)
            ).fetchone()
            if not row:
                return None
            return TrackAnalysis.model_validate_json(row["analysis_json"])

    def find_track(self, identifier: str) -> TrackAnalysis | None:
        """Find by track_id, exact file_path, or case-insensitive title substring."""
        by_id = self.get_track(identifier)
        if by_id:
            return by_id
        by_path = self.get_track_by_path(identifier)
        if by_path:
            return by_path
        with self._connect() as conn:
            row = conn.execute(
                "SELECT analysis_json FROM tracks WHERE LOWER(title) LIKE LOWER(?) LIMIT 1",
                (f"%{identifier}%",),
            ).fetchone()
            if row:
                return TrackAnalysis.model_validate_json(row["analysis_json"])
        return None

    def list_tracks(
        self,
        *,
        bpm_min: float | None = None,
        bpm_max: float | None = None,
        camelot_key: str | None = None,
        genre: str | None = None,
        mood: str | None = None,
        language: str | None = None,
        limit: int = 500,
    ) -> list[TrackAnalysis]:
        clauses = ["1=1"]
        params: list[object] = []
        if bpm_min is not None:
            clauses.append("bpm >= ?")
            params.append(bpm_min)
        if bpm_max is not None:
            clauses.append("bpm <= ?")
            params.append(bpm_max)
        if camelot_key:
            clauses.append("UPPER(camelot_key) = UPPER(?)")
            params.append(camelot_key)
        if genre:
            clauses.append("LOWER(genre) LIKE LOWER(?)")
            params.append(f"%{genre}%")
        if mood:
            clauses.append("LOWER(mood) LIKE LOWER(?)")
            params.append(f"%{mood}%")
        if language:
            clauses.append("LOWER(language) LIKE LOWER(?)")
            params.append(f"%{language}%")

        sql = f"SELECT analysis_json FROM tracks WHERE {' AND '.join(clauses)} ORDER BY title ASC LIMIT ?"
        params.append(limit)
        with self._connect() as conn:
            rows = conn.execute(sql, params).fetchall()
            return [TrackAnalysis.model_validate_json(r["analysis_json"]) for r in rows]

    def save_playlist(self, name: str, track_ids: list[str], source: str = "local") -> None:
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO playlists (playlist_name, source, metadata_json, updated_at)
                VALUES (?, ?, ?, ?)
                ON CONFLICT(playlist_name) DO UPDATE SET
                    source=excluded.source,
                    updated_at=excluded.updated_at
                """,
                (name, source, "{}", self._now()),
            )
            conn.execute("DELETE FROM playlist_items WHERE playlist_name = ?", (name,))
            for idx, tid in enumerate(track_ids):
                conn.execute(
                    "INSERT INTO playlist_items (playlist_name, position, track_id) VALUES (?, ?, ?)",
                    (name, idx, tid),
                )

    def get_playlist(self, name: str) -> list[str]:
        with self._connect() as conn:
            rows = conn.execute(
                "SELECT track_id FROM playlist_items WHERE playlist_name = ? ORDER BY position ASC",
                (name,),
            ).fetchall()
            return [r["track_id"] for r in rows]

    def list_playlists(self) -> list[dict[str, object]]:
        with self._connect() as conn:
            rows = conn.execute(
                """
                SELECT p.playlist_name, p.source, p.updated_at, COUNT(i.track_id) AS track_count
                FROM playlists p
                LEFT JOIN playlist_items i ON p.playlist_name = i.playlist_name
                GROUP BY p.playlist_name
                ORDER BY p.playlist_name ASC
                """
            ).fetchall()
            return [dict(r) for r in rows]

    def save_weights(self, weights: ScoringWeights) -> None:
        with self._connect() as conn:
            conn.execute(
                "INSERT INTO settings (key, value_json) VALUES ('scoring_weights', ?) "
                "ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json",
                (weights.model_dump_json(),),
            )

    def get_weights(self) -> ScoringWeights:
        with self._connect() as conn:
            row = conn.execute(
                "SELECT value_json FROM settings WHERE key = 'scoring_weights'"
            ).fetchone()
            if not row:
                return ScoringWeights()
            return ScoringWeights.model_validate_json(row["value_json"])

    def record_lesson_progress(self, module_id: str, level: str, completed: bool, quiz_score: float) -> None:
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO academy_progress (module_id, level, completed, quiz_score, updated_at)
                VALUES (?, ?, ?, ?, ?)
                ON CONFLICT(module_id) DO UPDATE SET
                    completed=MAX(academy_progress.completed, excluded.completed),
                    quiz_score=MAX(academy_progress.quiz_score, excluded.quiz_score),
                    updated_at=excluded.updated_at
                """,
                (module_id, level, 1 if completed else 0, quiz_score, self._now()),
            )

    def get_academy_progress(self) -> list[dict[str, object]]:
        with self._connect() as conn:
            rows = conn.execute(
                "SELECT module_id, level, completed, quiz_score, updated_at FROM academy_progress ORDER BY level, module_id"
            ).fetchall()
            return [dict(r) for r in rows]

    def save_practice_log(self, recording_path: str, overall_score: float, report_json: str) -> None:
        with self._connect() as conn:
            conn.execute(
                "INSERT INTO practice_logs (recording_path, overall_score, report_json, created_at) VALUES (?, ?, ?, ?)",
                (recording_path, overall_score, report_json, self._now()),
            )

    def get_practice_logs(self, limit: int = 20) -> list[dict[str, object]]:
        with self._connect() as conn:
            rows = conn.execute(
                "SELECT id, recording_path, overall_score, report_json, created_at FROM practice_logs ORDER BY id DESC LIMIT ?",
                (limit,),
            ).fetchall()
            out = []
            for r in rows:
                d = dict(r)
                d["report"] = json.loads(d.pop("report_json"))
                out.append(d)
            return out
