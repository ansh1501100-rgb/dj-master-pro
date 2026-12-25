"""Transition Planning Engine: 15 professional DJ transition styles anchored to measured cues."""

from __future__ import annotations

from .models import TrackAnalysis, TransitionPlan
from .music_theory import camelot_compatibility, effective_bpm_ratio

TRANSITION_STYLES = [
    "intro-to-outro",
    "long-blend",
    "short-blend",
    "eq-transition",
    "bass-swap",
    "filter-transition",
    "echo-transition",
    "reverb-transition",
    "loop-transition",
    "drop-transition",
    "breakdown-transition",
    "vocal-transition",
    "acapella-mixing",
    "genre-transition",
    "tempo-transition",
]


def _pick_cue_time(track: TrackAnalysis, preferred_types: list[str], fallback: float) -> tuple[float, str]:
    for ctype in preferred_types:
        for cue in track.mixing_cues:
            if cue.cue_type == ctype:
                return cue.time_sec, f"{cue.name} (measured bar {cue.bar_index})"
    for sec in track.sections:
        if sec.label in preferred_types:
            return sec.start_sec, f"Measured {sec.label} start"
    return round(fallback, 2), "Estimated phrase boundary"


def _bars_to_seconds(bpm: float, bars: int) -> float:
    safe_bpm = bpm if bpm > 20 else 120.0
    return round((60.0 / safe_bpm) * 4.0 * bars, 2)


def plan_transition(
    outgoing: TrackAnalysis,
    incoming: TrackAnalysis,
    style: str = "auto",
) -> TransitionPlan:
    """Generate a 12-point professional DJ transition blueprint using measured track structures."""
    eff_bpm, pct_diff, bpm_rel = effective_bpm_ratio(outgoing.bpm, incoming.bpm)
    harm_score, harm_note = camelot_compatibility(outgoing.camelot_key, incoming.camelot_key)

    chosen = style.lower().strip()
    if chosen == "auto" or chosen not in TRANSITION_STYLES:
        if pct_diff > 7.5:
            chosen = "tempo-transition"
        elif outgoing.genre.lower() != incoming.genre.lower() and outgoing.genre != "Unknown" and incoming.genre != "Unknown":
            chosen = "genre-transition" if pct_diff > 4.0 else "filter-transition"
        elif harm_score >= 90 and pct_diff <= 3.5:
            chosen = "long-blend"
        elif outgoing.vocal_presence > 0.6 and incoming.vocal_presence > 0.6:
            chosen = "loop-transition"
        else:
            chosen = "bass-swap"

    # Measured entry & exit cues
    out_fallback = (
        outgoing.phrase_boundaries_sec[-2]
        if len(outgoing.phrase_boundaries_sec) >= 2
        else max(0.0, outgoing.duration_sec - _bars_to_seconds(outgoing.bpm, 16))
    )
    in_fallback = incoming.downbeats_sec[0] if incoming.downbeats_sec else 0.0

    if chosen in {"drop-transition"}:
        exit_sec, exit_lbl = _pick_cue_time(outgoing, ["breakdown", "drop", "exit"], out_fallback)
        entry_sec, entry_lbl = _pick_cue_time(incoming, ["drop", "entry"], in_fallback)
        bars = 4
        difficulty = "Advanced"
        eq = "Pre-cut incoming LOW completely; open HIGH/MID at 80% before Beat 1 drop slam."
        bass = "Instant crossfader/channel swap + full LOW restore on Beat 1 of incoming drop."
        fx = ["1/4 Beat Tension Build or HPF Sweep into Beat 1", "Optional Reverb tail on outgoing snare"]
        result = "Explosive high-impact energy switch preserving crowd momentum."
    elif chosen in {"echo-transition", "tempo-transition"}:
        exit_sec, exit_lbl = _pick_cue_time(outgoing, ["exit", "breakdown"], out_fallback)
        entry_sec, entry_lbl = _pick_cue_time(incoming, ["entry", "drop"], in_fallback)
        bars = 4
        difficulty = "Intermediate"
        eq = "Keep outgoing MID/HIGH neutral until final beat, then cut fader into delay tail."
        bass = "Trim outgoing LOW -6 dB two bars early; launch incoming at full bass after echo wash."
        fx = ["1/2-beat or 3/4-beat Echo (Feedback 55%, Wet 60% on last vocal/snare)", "Subtle HPF sweep during echo decay"]
        result = "Clean tempo/key reset without clashing rhythms or discordant pitch shifting."
    elif chosen in {"reverb-transition", "breakdown-transition"}:
        exit_sec, exit_lbl = _pick_cue_time(outgoing, ["breakdown", "exit"], out_fallback)
        entry_sec, entry_lbl = _pick_cue_time(incoming, ["breakdown", "entry"], in_fallback)
        bars = 8
        difficulty = "Intermediate"
        eq = "Blend atmospheric mids smoothly (-3 dB scoop on outgoing 1 kHz to make room)."
        bass = "Both basslines stay reduced/out during breakdown; restore incoming LOW on first kick."
        fx = ["Hall Reverb (Decay 2.5s, Wet 35%->70% over last 4 bars)"]
        result = "Lush, cinematic ambient bridge ideal for melodic, Sufi, or emotional sets."
    elif chosen in {"filter-transition", "genre-transition"}:
        exit_sec, exit_lbl = _pick_cue_time(outgoing, ["exit", "breakdown"], out_fallback)
        entry_sec, entry_lbl = _pick_cue_time(incoming, ["entry", "drop"], in_fallback)
        bars = 8
        difficulty = "Intermediate"
        eq = "HPF sweep outgoing from 20 Hz -> 1.8 kHz over 8 bars while opening incoming channel."
        bass = "Filter naturally removes outgoing sub-bass, letting incoming LOW anchor Beat 1 cleanly."
        fx = ["Resonant High-Pass Filter (Resonance 25%)", "Optional 1/2-beat Echo tail at peak sweep"]
        result = "Smooth genre/groove handoff with zero muddiness in the sub frequencies."
    elif chosen in {"loop-transition", "vocal-transition", "acapella-mixing"}:
        exit_sec, exit_lbl = _pick_cue_time(outgoing, ["exit", "breakdown"], out_fallback)
        entry_sec, entry_lbl = _pick_cue_time(incoming, ["entry", "vocal_in"], in_fallback)
        bars = 8
        difficulty = "Advanced"
        eq = "Engage 4-bar or 8-bar beat loop on incoming intro; carve outgoing MID -4 dB as vocal enters."
        bass = "Keep incoming LOW at 9 o'clock during loop; release loop + swap LOW on phrase boundary."
        fx = ["4/8-bar Auto-Loop", "Gentle Delay on acapella phrase endings"]
        result = "Controlled vocal-safe blend with extended runway and zero lyric overlap."
    elif chosen in {"long-blend", "intro-to-outro", "eq-transition"}:
        exit_sec, exit_lbl = _pick_cue_time(outgoing, ["exit"], out_fallback)
        entry_sec, entry_lbl = _pick_cue_time(incoming, ["entry"], in_fallback)
        bars = 16 if chosen != "long-blend" else 32
        difficulty = "Beginner" if chosen == "intro-to-outro" else "Intermediate"
        eq = "Bring incoming HIGH at 10 o'clock and MID at 9 o'clock; gradually trade positions over 8-16 bars."
        bass = "Cut incoming LOW to 7 o'clock until phrase midpoint, then execute clean Bass Swap on Bar 9."
        fx = ["No heavy FX needed; optional light HPF tap (-10%) on outgoing fade"]
        result = "Seamless, unnoticeable club blend where two tracks breathe as one."
    elif chosen == "short-blend":
        exit_sec, exit_lbl = _pick_cue_time(outgoing, ["exit", "drop"], out_fallback)
        entry_sec, entry_lbl = _pick_cue_time(incoming, ["entry", "drop"], in_fallback)
        bars = 4
        difficulty = "Beginner"
        eq = "Quick 4-bar fader crossfade with -3 dB MID trim on outgoing."
        bass = "Quick bass swap on Bar 3 Beat 1."
        fx = ["Light Echo tail optional on Bar 4"]
        result = "Tight, energetic commercial/Punjabi/hip-hop transition keeping pace fast."
    else:  # bass-swap
        exit_sec, exit_lbl = _pick_cue_time(outgoing, ["exit"], out_fallback)
        entry_sec, entry_lbl = _pick_cue_time(incoming, ["entry"], in_fallback)
        bars = 8
        difficulty = "Intermediate"
        eq = "Align HIGHs smoothly over bars 1-4; keep MIDs balanced; swap LOWs cleanly at bar 5."
        bass = "Surgical Bass Swap on Bar 5 Beat 1: incoming LOW 7->12 o'clock, outgoing LOW 12->7 o'clock."
        fx = ["Optional 1/4-beat subtle filter lift on outgoing final 2 bars"]
        result = "Punchy, clean club transition with rock-solid low-end integrity."

    mix_dur = _bars_to_seconds(outgoing.bpm, bars)
    if outgoing.bpm > 0 and incoming.bpm > 0:
        if pct_diff <= 6.0:
            bpm_adj = f"Adjust incoming pitch {outgoing.bpm - eff_bpm:+.2f} BPM ({pct_diff:.1f}% {bpm_rel}) to match {outgoing.bpm:.1f} BPM."
        else:
            bpm_adj = f"Tempo gap {pct_diff:.1f}% ({outgoing.bpm:.1f} -> {incoming.bpm:.1f} BPM, {bpm_rel}): avoid >6% pitch stretch; use echo/filter reset."
    else:
        bpm_adj = "BPM missing on one track; beatmatch manually by ear or verify analysis."

    warnings: list[str] = []
    if harm_score < 55:
        warnings.append(f"Harmonic tension ({outgoing.camelot_key} -> {incoming.camelot_key}): shorten melodic overlap.")
    if outgoing.bpm_confidence < 0.45 or incoming.bpm_confidence < 0.45:
        warnings.append("Low BPM confidence on at least one track — verify beat grid before locking sync.")

    return TransitionPlan(
        transition_style=chosen,
        outgoing_song=f"{outgoing.artist} - {outgoing.title} ({outgoing.bpm:.1f} BPM, {outgoing.camelot_key})",
        incoming_song=f"{incoming.artist} - {incoming.title} ({incoming.bpm:.1f} BPM, {incoming.camelot_key})",
        suggested_entry_point_sec=entry_sec,
        suggested_entry_label=entry_lbl,
        suggested_exit_point_sec=exit_sec,
        suggested_exit_label=exit_lbl,
        bpm_adjustment=bpm_adj,
        phrase_alignment=f"Lock Incoming Beat 1 ({entry_sec}s) to Outgoing Phrase Exit ({exit_sec}s) for a {bars}-bar phrase.",
        eq_strategy=eq,
        bass_management=bass,
        effect_suggestions=fx,
        estimated_mixing_duration_sec=mix_dur,
        difficulty_rating=difficulty,
        expected_result=result,
        confidence=round(min(outgoing.bpm_confidence or 0.6, incoming.bpm_confidence or 0.6, 0.92), 2),
        warnings=warnings,
    )
