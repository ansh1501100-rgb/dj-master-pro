"""Intelligent 7-Factor Song Recommendation Engine for DJ MASTER PRO."""

from __future__ import annotations

from .models import (
    FactorBreakdown,
    ScoringWeights,
    TrackAnalysis,
    TrackRecommendation,
)
from .music_theory import camelot_compatibility, effective_bpm_ratio

# Broad genre affinity clusters for natural transitions
GENRE_CLUSTERS: dict[str, set[str]] = {
    "electronic_4x4": {"house", "tech house", "deep house", "progressive house", "techno", "edm", "dance", "electro", "trance"},
    "indian_party": {"bollywood", "hindi", "punjabi", "bhangra", "haryanvi", "desi", "indian pop", "filmi", "bhojpuri"},
    "urban_bass": {"hip hop", "hip-hop", "rap", "trap", "desi hip hop", "r&b", "rnb", "afrobeats", "moombahton", "reggaeton"},
    "broken_bass": {"dubstep", "drum and bass", "dnb", "uk garage", "garage", "breakbeat", "bass"},
    "chill_organic": {"lofi", "lo-fi", "chill", "ambient", "indie", "acoustic", "sufi", "soul", "jazz"},
    "pop_commercial": {"pop", "synthpop", "disco", "funk", "nu-disco", "commercial"},
}


def _genre_compatibility(g1: str, g2: str) -> tuple[float, str]:
    a = (g1 or "unknown").strip().lower()
    b = (g2 or "unknown").strip().lower()
    if a == "unknown" or b == "unknown":
        return 65.0, "Genre metadata incomplete (matched on rhythm & energy)"
    if a == b or a in b or b in a:
        return 100.0, f"Direct genre match ({g2})"

    clusters_a = [k for k, vals in GENRE_CLUSTERS.items() if any(v in a for v in vals)]
    clusters_b = [k for k, vals in GENRE_CLUSTERS.items() if any(v in b for v in vals)]
    if set(clusters_a) & set(clusters_b):
        return 84.0, f"Compatible genre family ({g1} -> {g2})"
    if ({"indian_party", "urban_bass"} <= set(clusters_a + clusters_b)) or (
        {"electronic_4x4", "pop_commercial"} <= set(clusters_a + clusters_b)
    ):
        return 70.0, f"Cross-genre bridgeable ({g1} -> {g2})"
    return 42.0, f"Genre jump ({g1} -> {g2}); plan an echo-out or breakdown bridge"


def _bpm_compatibility(bpm_out: float, bpm_in: float) -> tuple[float, str]:
    eff, pct, rel = effective_bpm_ratio(bpm_out, bpm_in)
    if bpm_out <= 0 or bpm_in <= 0:
        return 50.0, "Missing BPM measurement"
    if pct <= 1.5:
        return 100.0, f"Tight BPM lock ({bpm_in:.1f} vs {bpm_out:.1f}, {rel})"
    if pct <= 4.0:
        return 90.0, f"Smooth pitch-ride range ({pct:.1f}% delta, {rel})"
    if pct <= 7.0:
        return 74.0, f"Noticeable tempo shift ({pct:.1f}% delta, gradual pitch ramp or loop needed)"
    if pct <= 12.0:
        return 50.0, f"Large tempo gap ({pct:.1f}% delta; use breakdown or echo-out)"
    return 22.0, f"Extreme BPM mismatch ({bpm_out:.1f} -> {bpm_in:.1f}); requires tempo-reset transition"


def _energy_compatibility(e_out: float, e_in: float) -> tuple[float, str]:
    diff = e_in - e_out
    abs_d = abs(diff)
    if abs_d <= 0.8:
        return 96.0, "Consistent energy continuity"
    if 0.8 < diff <= 1.8:
        return 92.0, f"Natural energy lift (+{diff:.1f})"
    if -1.8 <= diff < -0.8:
        return 82.0, f"Controlled cool-down ({diff:.1f})"
    if abs_d <= 3.0:
        return 64.0, f"Moderate energy swing ({diff:+.1f})"
    return 35.0, f"Sharp energy shock ({e_out:.1f} -> {e_in:.1f})"


def _phrase_compatibility(out_t: TrackAnalysis, in_t: TrackAnalysis) -> tuple[float, str]:
    out_phrases = len(out_t.phrase_boundaries_sec)
    in_phrases = len(in_t.phrase_boundaries_sec)
    has_out_exit = any(c.cue_type == "exit" for c in out_t.mixing_cues) or out_phrases >= 2
    has_in_entry = any(c.cue_type == "entry" for c in in_t.mixing_cues) or in_phrases >= 2
    if has_out_exit and has_in_entry and out_t.time_signature == in_t.time_signature:
        return 95.0, "Aligned 4/4 phrase boundaries for clean 8/16-bar lock"
    if out_t.time_signature == in_t.time_signature:
        return 75.0, "Matching meter; use 4-bar or 8-bar loop if intro/outro is short"
    return 45.0, "Irregular phrasing/meter; cue on drop or echo-out"


def _rhythm_compatibility(out_t: TrackAnalysis, in_t: TrackAnalysis) -> tuple[float, str]:
    perc_diff = abs(out_t.percussive_ratio - in_t.percussive_ratio)
    dens_diff = abs(out_t.rhythm_density - in_t.rhythm_density)
    score = max(15.0, 100.0 - (perc_diff * 90.0 + dens_diff * 55.0))
    note = "Matching groove & drum density" if score >= 75 else "Contrasting rhythmic texture (carve lows cleanly)"
    return round(score, 1), note


def _vocal_compatibility(out_t: TrackAnalysis, in_t: TrackAnalysis) -> tuple[float, str]:
    out_has_outro = any(s.label in {"outro", "instrumental", "breakdown"} for s in out_t.sections[-2:])
    in_has_intro = any(s.label in {"intro", "instrumental", "breakdown"} for s in in_t.sections[:2])
    if out_has_outro and in_has_intro:
        return 96.0, "Clean instrumental outro/intro runway (no vocal clash)"
    if out_t.vocal_presence > 0.58 and in_t.vocal_presence > 0.58:
        return 42.0, "Vocal-heavy pair: loop instrumental intro or delay-cut outgoing vocal"
    return 78.0, "Manageable vocal spacing with MID EQ carving"


def _pick_suggested_transition(
    out_t: TrackAnalysis,
    in_t: TrackAnalysis,
    bpm_score: float,
    harm_score: float,
    vocal_score: float,
) -> str:
    if bpm_score < 50:
        return "Echo-Out Tempo Reset (or Breakdown Cut)"
    if vocal_score < 55:
        return "Loop Transition (4/8-bar clean beat) + MID Carve"
    if harm_score >= 90 and bpm_score >= 85:
        return "Long Harmonic Blend + Bass Swap"
    if in_t.energy_level - out_t.energy_level >= 1.5:
        return "Filter Sweep + Drop Swap on Phrase 1"
    if bpm_score >= 75:
        return "Intro-to-Outro EQ Blend with Bass Swap"
    return "Short 8-Bar Blend + High-Pass Filter Exit"


def score_pair(
    outgoing: TrackAnalysis,
    candidate: TrackAnalysis,
    weights: ScoringWeights | None = None,
) -> TrackRecommendation:
    """Evaluate compatibility between outgoing track and candidate incoming track."""
    w = (weights or ScoringWeights()).normalized()

    bpm_s, bpm_why = _bpm_compatibility(outgoing.bpm, candidate.bpm)
    harm_s, harm_why = camelot_compatibility(outgoing.camelot_key, candidate.camelot_key)
    genre_s, genre_why = _genre_compatibility(outgoing.genre, candidate.genre)
    energy_s, energy_why = _energy_compatibility(outgoing.energy_level, candidate.energy_level)
    phrase_s, phrase_why = _phrase_compatibility(outgoing, candidate)
    rhythm_s, rhythm_why = _rhythm_compatibility(outgoing, candidate)
    vocal_s, vocal_why = _vocal_compatibility(outgoing, candidate)

    total = round(
        bpm_s * w.bpm
        + harm_s * w.harmonic
        + genre_s * w.genre
        + energy_s * w.energy
        + phrase_s * w.phrase
        + rhythm_s * w.rhythm
        + vocal_s * w.vocal,
        2,
    )

    why = [
        f"BPM ({bpm_s:.0f}/100): {bpm_why}",
        f"Harmonic ({harm_s:.0f}/100): {harm_why}",
        f"Energy ({energy_s:.0f}/100): {energy_why}",
        f"Genre ({genre_s:.0f}/100): {genre_why}",
    ]

    problems: list[str] = []
    if bpm_s < 65:
        problems.append(bpm_why)
    if harm_s < 55:
        problems.append(harm_why)
    if vocal_s < 55:
        problems.append(vocal_why)
    if energy_s < 55:
        problems.append(energy_why)
    if not problems:
        problems.append("Low risk — maintain standard Bass Swap and -2 dB trim on incoming highs.")

    return TrackRecommendation(
        track_id=candidate.track_id,
        title=candidate.title,
        artist=candidate.artist,
        bpm=candidate.bpm,
        musical_key=candidate.musical_key,
        camelot_key=candidate.camelot_key,
        genre=candidate.genre,
        energy_level=candidate.energy_level,
        compatibility_score=total,
        breakdown=FactorBreakdown(
            bpm_score=round(bpm_s, 1),
            harmonic_score=round(harm_s, 1),
            genre_score=round(genre_s, 1),
            energy_score=round(energy_s, 1),
            phrase_score=round(phrase_s, 1),
            rhythm_score=round(rhythm_s, 1),
            vocal_score=round(vocal_s, 1),
        ),
        why_it_works=why,
        suggested_transition=_pick_suggested_transition(outgoing, candidate, bpm_s, harm_s, vocal_s),
        possible_problems=problems,
    )


def recommend_next_tracks(
    current: TrackAnalysis,
    pool: list[TrackAnalysis],
    *,
    weights: ScoringWeights | None = None,
    top_k: int = 5,
    exclude_ids: set[str] | None = None,
) -> list[TrackRecommendation]:
    """Recommend top compatible next songs from the library pool (at least 3 when available)."""
    excluded = set(exclude_ids or set())
    excluded.add(current.track_id)
    candidates = [t for t in pool if t.track_id not in excluded]
    scored = [score_pair(current, cand, weights=weights) for cand in candidates]
    scored.sort(key=lambda r: r.compatibility_score, reverse=True)
    return scored[: max(top_k, 3)] if len(scored) >= 3 else scored
