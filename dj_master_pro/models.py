"""Typed domain models for DJ MASTER PRO."""

from __future__ import annotations

from typing import Any
from pydantic import BaseModel, Field


class SegmentSection(BaseModel):
    """Detected structural section of a track with measured timestamps."""

    label: str  # intro, verse, breakdown, drop, vocal, instrumental, outro
    start_sec: float
    end_sec: float
    energy: float  # 0.0 - 1.0
    confidence: float  # 0.0 - 1.0
    estimated: bool = True
    notes: str = ""


class MixingCue(BaseModel):
    """Actionable mixing cue point derived from measured beats and phrases."""

    name: str
    time_sec: float
    bar_index: int
    cue_type: str  # entry, exit, drop, breakdown, loop, vocal_in, vocal_out
    confidence: float


class AudioQuality(BaseModel):
    """Measured technical audio quality indicators."""

    sample_rate: int | None = None
    channels: int | None = None
    bitrate_kbps: int | None = None
    clipping_ratio: float = 0.0
    dynamic_range_db: float = 0.0
    peak_dbfs: float = 0.0
    rms_dbfs: float = -20.0
    quality_rating: str = "Unknown"  # Excellent, Good, Fair, Poor


class TrackAnalysis(BaseModel):
    """Complete measured and estimated intelligence for an audio track."""

    track_id: str
    file_path: str = ""
    file_hash: str = ""
    title: str
    artist: str = "Unknown Artist"
    album: str = ""
    genre: str = "Unknown"
    language: str = "Unknown"
    mood: str = "Neutral"
    duration_sec: float
    bpm: float
    alternative_bpms: list[float] = Field(default_factory=list)
    bpm_confidence: float = 0.0
    musical_key: str = "Unknown"
    camelot_key: str = "Unknown"
    key_confidence: float = 0.0
    time_signature: str = "4/4"
    time_signature_confidence: float = 0.5
    beat_positions_sec: list[float] = Field(default_factory=list)
    downbeats_sec: list[float] = Field(default_factory=list)
    phrase_boundaries_sec: list[float] = Field(default_factory=list)
    sections: list[SegmentSection] = Field(default_factory=list)
    mixing_cues: list[MixingCue] = Field(default_factory=list)
    energy_level: float = 5.0  # 1.0 - 10.0
    energy_profile: list[float] = Field(default_factory=list)
    rhythm_density: float = 0.5  # 0.0 - 1.0
    percussive_ratio: float = 0.5  # 0.0 - 1.0
    vocal_presence: float = 0.5  # 0.0 - 1.0
    viral_hook_sec: float | None = None
    audio_quality: AudioQuality = Field(default_factory=AudioQuality)
    analysis_mode: str = "full"  # full | excerpt | metadata_only
    warnings: list[str] = Field(default_factory=list)


class ScoringWeights(BaseModel):
    """Configurable 7-factor song recommendation weights (sum normalized to 1.0)."""

    bpm: float = 0.20
    harmonic: float = 0.20
    genre: float = 0.15
    energy: float = 0.15
    phrase: float = 0.15
    rhythm: float = 0.10
    vocal: float = 0.05

    def normalized(self) -> "ScoringWeights":
        total = (
            self.bpm
            + self.harmonic
            + self.genre
            + self.energy
            + self.phrase
            + self.rhythm
            + self.vocal
        )
        if total <= 0:
            return ScoringWeights()
        return ScoringWeights(
            bpm=self.bpm / total,
            harmonic=self.harmonic / total,
            genre=self.genre / total,
            energy=self.energy / total,
            phrase=self.phrase / total,
            rhythm=self.rhythm / total,
            vocal=self.vocal / total,
        )


class FactorBreakdown(BaseModel):
    """Per-factor compatibility scores (0.0 - 100.0)."""

    bpm_score: float
    harmonic_score: float
    genre_score: float
    energy_score: float
    phrase_score: float
    rhythm_score: float
    vocal_score: float


class TrackRecommendation(BaseModel):
    """Recommended next track with rationale and transition guidance."""

    track_id: str
    title: str
    artist: str
    bpm: float
    musical_key: str
    camelot_key: str
    genre: str
    energy_level: float
    compatibility_score: float
    breakdown: FactorBreakdown
    why_it_works: list[str]
    suggested_transition: str
    possible_problems: list[str]


class TransitionPlan(BaseModel):
    """12-point professional DJ transition blueprint."""

    transition_style: str
    outgoing_song: str
    incoming_song: str
    suggested_entry_point_sec: float
    suggested_entry_label: str
    suggested_exit_point_sec: float
    suggested_exit_label: str
    bpm_adjustment: str
    phrase_alignment: str
    eq_strategy: str
    bass_management: str
    effect_suggestions: list[str]
    estimated_mixing_duration_sec: float
    difficulty_rating: str  # Beginner | Intermediate | Advanced | Pro
    expected_result: str
    confidence: float = 0.8
    warnings: list[str] = Field(default_factory=list)


class SetTrackItem(BaseModel):
    """Single track slot in a generated DJ set."""

    track_number: int
    stage: str
    track_id: str
    title: str
    artist: str
    bpm: float
    camelot_key: str
    genre: str
    energy_level: float
    estimated_play_duration_sec: float
    transition_technique: str
    next_track: str | None = None
    mixing_notes: str


class DJSetPlan(BaseModel):
    """Complete multi-stage DJ set plan."""

    event_type: str
    target_duration_min: float
    actual_duration_min: float
    genres: list[str]
    languages: list[str]
    mood: str
    bpm_range: tuple[float, float]
    tracks: list[SetTrackItem]
    energy_arc: list[float]
    notes: list[str] = Field(default_factory=list)


class MixEvaluationReport(BaseModel):
    """Evaluation feedback for a user's practice mix recording."""

    recording_path: str
    duration_sec: float
    detected_bpm: float
    bpm_stability_score: float
    beat_alignment_score: float
    phrasing_score: float
    eq_balance_score: float
    transition_smoothness_score: float
    musical_flow_score: float
    overall_score: float
    detected_transitions: list[dict[str, Any]] = Field(default_factory=list)
    strengths: list[str]
    improvements: list[str]
    next_drill: str
