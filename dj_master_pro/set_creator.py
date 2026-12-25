"""DJ Set Creator: builds 7-stage continuous musical journeys with realistic timing."""

from __future__ import annotations

from typing import Any

from .models import DJSetPlan, SetTrackItem, TrackAnalysis
from .music_theory import camelot_compatibility, effective_bpm_ratio
from .recommender import score_pair

SET_STAGES = [
    ("Opening", 0.10, 4.2),
    ("Warm-up", 0.15, 5.4),
    ("Groove", 0.20, 6.8),
    ("Energy build-up", 0.20, 7.8),
    ("Peak-time section", 0.20, 9.0),
    ("Recovery", 0.08, 6.2),
    ("Closing", 0.07, 5.0),
]


def _estimate_play_seconds(track: TrackAnalysis) -> float:
    """Estimate realistic DJ play length (usually 55%-80% of track length, capped cleanly)."""
    dur = track.duration_sec if track.duration_sec > 30 else 180.0
    return round(min(max(dur * 0.68, 90.0), max(dur - 20.0, 90.0)), 1)


def create_dj_set(
    pool: list[TrackAnalysis],
    *,
    event_type: str = "Club Party",
    target_duration_min: float = 45.0,
    genres: list[str] | None = None,
    languages: list[str] | None = None,
    mood: str = "Energetic",
    energy_target: float = 7.5,
    audience: str = "Mixed Dancefloor",
    bpm_range: tuple[float, float] = (85.0, 145.0),
) -> DJSetPlan:
    """Build a continuous 7-stage DJ set ordered by harmonic, BPM, and energy flow."""
    genres_list = [g.strip() for g in (genres or []) if g.strip()]
    langs_list = [l.strip() for l in (languages or []) if l.strip()]
    bpm_lo, bpm_hi = bpm_range

    # Filter pool gracefully while keeping fallback if strict filters yield too few tracks
    filtered = [
        t
        for t in pool
        if (t.bpm <= 0 or bpm_lo <= t.bpm <= bpm_hi)
        and (not genres_list or any(g.lower() in t.genre.lower() for g in genres_list))
        and (not langs_list or any(l.lower() in t.language.lower() for l in langs_list))
    ]
    if len(filtered) < 4:
        filtered = [t for t in pool if t.bpm <= 0 or bpm_lo <= t.bpm <= bpm_hi] or list(pool)

    if not filtered:
        return DJSetPlan(
            event_type=event_type,
            target_duration_min=target_duration_min,
            actual_duration_min=0.0,
            genres=genres_list,
            languages=langs_list,
            mood=mood,
            bpm_range=bpm_range,
            tracks=[],
            energy_arc=[],
            notes=["No tracks available in library. Import a music folder or Rekordbox XML first."],
        )

    target_sec = max(5.0, target_duration_min) * 60.0
    used_ids: set[str] = set()
    chosen: list[tuple[str, TrackAnalysis, float]] = []
    elapsed_sec = 0.0

    # Stage target energies scaled softly toward user's energy_target
    energy_scale = energy_target / 7.5
    stage_idx = 0
    current_track: TrackAnalysis | None = None

    while elapsed_sec < target_sec * 0.96 and len(used_ids) < len(filtered):
        progress = min(0.99, elapsed_sec / target_sec)
        cum = 0.0
        for idx, (s_name, frac, base_e) in enumerate(SET_STAGES):
            cum += frac
            if progress <= cum:
                stage_idx = idx
                break
        stage_name, _, stage_base_e = SET_STAGES[stage_idx]
        desired_e = min(10.0, max(1.0, stage_base_e * energy_scale))

        candidates = [t for t in filtered if t.track_id not in used_ids]
        if not candidates:
            break

        if current_track is None:
            # Opening track: closest to stage energy without starting too fast
            pick = min(candidates, key=lambda c: abs(c.energy_level - desired_e) + (c.bpm * 0.01))
            transition_tech = "Clean Cold Open / 4-Bar Intro"
            notes = f"Opening track for {event_type} ({audience})."
        else:
            def _rank(cand: TrackAnalysis) -> float:
                rec = score_pair(current_track, cand)
                e_penalty = abs(cand.energy_level - desired_e) * 4.5
                return rec.compatibility_score - e_penalty

            pick = max(candidates, key=_rank)
            rec_best = score_pair(current_track, pick)
            transition_tech = rec_best.suggested_transition
            notes = "; ".join(rec_best.why_it_works[:2])

        play_sec = _estimate_play_seconds(pick)
        if elapsed_sec + play_sec > target_sec * 1.15 and len(chosen) >= 2:
            play_sec = max(60.0, target_sec - elapsed_sec)

        chosen.append((stage_name, pick, round(play_sec, 1)))
        used_ids.add(pick.track_id)
        elapsed_sec += play_sec
        current_track = pick

    items: list[SetTrackItem] = []
    for i, (stage_name, trk, play_sec) in enumerate(chosen):
        next_trk = chosen[i + 1][1] if i + 1 < len(chosen) else None
        if i == 0:
            tech = "Set Opener (Intro Fade / Beat 1 Launch)"
            mix_note = f"Establish {mood} vibe for {audience}."
        else:
            prev_trk = chosen[i - 1][1]
            rec_prev = score_pair(prev_trk, trk)
            tech = rec_prev.suggested_transition
            mix_note = f"From '{prev_trk.title}': {rec_prev.why_it_works[0]} | {rec_prev.why_it_works[1]}"

        items.append(
            SetTrackItem(
                track_number=i + 1,
                stage=stage_name,
                track_id=trk.track_id,
                title=trk.title,
                artist=trk.artist,
                bpm=trk.bpm,
                camelot_key=trk.camelot_key,
                genre=trk.genre,
                energy_level=trk.energy_level,
                estimated_play_duration_sec=play_sec,
                transition_technique=tech,
                next_track=f"{next_trk.artist} - {next_trk.title}" if next_trk else None,
                mixing_notes=mix_note,
            )
        )

    notes_out = [
        f"Organised across 7 stages for {event_type} ({audience}).",
        f"Total planned duration: {round(elapsed_sec / 60.0, 1)} min across {len(items)} tracks.",
    ]
    if elapsed_sec < target_sec * 0.85:
        notes_out.append(
            "Library pool smaller than requested duration; add more tracks to reach the full target length."
        )

    return DJSetPlan(
        event_type=event_type,
        target_duration_min=target_duration_min,
        actual_duration_min=round(elapsed_sec / 60.0, 2),
        genres=genres_list or ["Mixed"],
        languages=langs_list or ["Mixed"],
        mood=mood,
        bpm_range=bpm_range,
        tracks=items,
        energy_arc=[t.energy_level for t in items],
        notes=notes_out,
    )


def analyse_set(tracks: list[TrackAnalysis]) -> dict[str, Any]:
    """Audit an existing playlist/set for BPM jumps, harmonic clashes, and energy curve."""
    if len(tracks) < 2:
        return {"track_count": len(tracks), "score": 0.0, "warnings": ["Need at least 2 tracks to analyse a set."]}

    pair_scores: list[float] = []
    warnings: list[str] = []
    for i in range(len(tracks) - 1):
        a, b = tracks[i], tracks[i + 1]
        rec = score_pair(a, b)
        pair_scores.append(rec.compatibility_score)
        _, pct, _ = effective_bpm_ratio(a.bpm, b.bpm)
        h_score, _ = camelot_compatibility(a.camelot_key, b.camelot_key)
        if pct > 8.0:
            warnings.append(f"#{i+1}->#{i+2}: Large BPM jump ({a.bpm:.1f} -> {b.bpm:.1f})")
        if h_score < 55.0:
            warnings.append(f"#{i+1}->#{i+2}: Key tension ({a.camelot_key} -> {b.camelot_key})")

    return {
        "track_count": len(tracks),
        "total_duration_min": round(sum(t.duration_sec for t in tracks) / 60.0, 2),
        "average_transition_compatibility": round(sum(pair_scores) / len(pair_scores), 2),
        "bpm_range": [min(t.bpm for t in tracks), max(t.bpm for t in tracks)],
        "energy_arc": [t.energy_level for t in tracks],
        "warnings": warnings,
    }
