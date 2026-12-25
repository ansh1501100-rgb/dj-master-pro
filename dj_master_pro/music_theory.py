"""Music theory, Camelot Wheel, BPM equivalence, and harmonic compatibility utilities."""

from __future__ import annotations

import re

# Pitch classes in semitone order starting at C = 0
PITCH_CLASSES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]

ENHARMONIC_MAP: dict[str, str] = {
    "DB": "C#",
    "EB": "D#",
    "GB": "F#",
    "AB": "G#",
    "BB": "A#",
    "CB": "B",
    "FB": "E",
    "E#": "F",
    "B#": "C",
}

# Standard Key -> Camelot Wheel mapping
KEY_TO_CAMELOT: dict[str, str] = {
    "Ab minor": "1A",
    "G# minor": "1A",
    "B major": "1B",
    "Eb minor": "2A",
    "D# minor": "2A",
    "F# major": "2B",
    "Gb major": "2B",
    "Bb minor": "3A",
    "A# minor": "3A",
    "Db major": "3B",
    "C# major": "3B",
    "F minor": "4A",
    "Ab major": "4B",
    "G# major": "4B",
    "C minor": "5A",
    "Eb major": "5B",
    "D# major": "5B",
    "G minor": "6A",
    "Bb major": "6B",
    "A# major": "6B",
    "D minor": "7A",
    "F major": "7B",
    "A minor": "8A",
    "C major": "8B",
    "E minor": "9A",
    "G major": "9B",
    "B minor": "10A",
    "D major": "10B",
    "F# minor": "11A",
    "Gb minor": "11A",
    "A major": "11B",
    "C# minor": "12A",
    "Db minor": "12A",
    "E major": "12B",
}

CAMELOT_TO_KEY: dict[str, str] = {
    "1A": "G# minor",
    "1B": "B major",
    "2A": "D# minor",
    "2B": "F# major",
    "3A": "A# minor",
    "3B": "C# major",
    "4A": "F minor",
    "4B": "G# major",
    "5A": "C minor",
    "5B": "D# major",
    "6A": "G minor",
    "6B": "A# major",
    "7A": "D minor",
    "7B": "F major",
    "8A": "A minor",
    "8B": "C major",
    "9A": "E minor",
    "9B": "G major",
    "10A": "B minor",
    "10B": "D major",
    "11A": "F# minor",
    "11B": "A major",
    "12A": "C# minor",
    "12B": "E major",
}


def normalize_key_name(raw_key: str) -> str:
    """Normalize key notation like 'Am', 'A min', 'C#m', 'Fmaj', '8A' to standard key name."""
    if not raw_key or raw_key.strip().lower() in {"unknown", "none", ""}:
        return "Unknown"
    s = raw_key.strip()
    if re.fullmatch(r"(1[0-2]|[1-9])[ABab]", s):
        return CAMELOT_TO_KEY.get(s.upper(), "Unknown")

    m = re.match(r"^([A-Ga-g])([#b♯♭]?)\s*(.*)$", s)
    if not m:
        return "Unknown"
    root = m.group(1).upper()
    acc = m.group(2).replace("♯", "#").replace("♭", "b")
    suffix = m.group(3).strip().lower()

    note = f"{root}{acc}"
    if note.upper() in ENHARMONIC_MAP:
        note = ENHARMONIC_MAP[note.upper()]

    is_minor = suffix in {"m", "min", "minor", "-"} or suffix.startswith("min")
    mode = "minor" if is_minor else "major"
    return f"{note} {mode}"


def to_camelot(key_or_camelot: str) -> str:
    """Convert any key string or Camelot string into a Camelot code (e.g., '8A')."""
    if not key_or_camelot:
        return "Unknown"
    s = key_or_camelot.strip()
    if re.fullmatch(r"(1[0-2]|[1-9])[ABab]", s):
        return s.upper()
    norm = normalize_key_name(s)
    return KEY_TO_CAMELOT.get(norm, "Unknown")


def parse_camelot(code: str) -> tuple[int, str] | None:
    """Parse '8A' -> (8, 'A')."""
    c = to_camelot(code)
    m = re.fullmatch(r"(1[0-2]|[1-9])([AB])", c)
    if not m:
        return None
    return int(m.group(1)), m.group(2)


def camelot_compatibility(key_a: str, key_b: str) -> tuple[float, str]:
    """Compute harmonic compatibility score (0-100) and relationship label."""
    pa = parse_camelot(key_a)
    pb = parse_camelot(key_b)
    if pa is None or pb is None:
        return 50.0, "Unknown key (rhythmic/filter mix recommended)"

    num_a, let_a = pa
    num_b, let_b = pb

    diff = (num_b - num_a) % 12
    circ_dist = min(diff, 12 - diff)

    if num_a == num_b and let_a == let_b:
        return 100.0, "Perfect harmonic lock (same key)"
    if num_a == num_b and let_a != let_b:
        return 92.0, "Relative major/minor shift (mood lift/drop)"
    if circ_dist == 1 and let_a == let_b:
        direction = "+1" if diff == 1 else "-1"
        return 94.0, f"Adjacent Camelot step ({direction} fifth, seamless harmonic flow)"
    if diff == 2 and let_a == let_b:
        return 82.0, "Energy boost (+2 Camelot / +2 semitones)"
    if diff == 7 and let_a == let_b:
        return 78.0, "Power energy boost (+7 Camelot / +1 semitone lift)"
    if circ_dist == 1 and let_a != let_b:
        return 72.0, "Diagonal modal switch (works smoothly with low melodic overlap)"
    if circ_dist == 2 and let_a == let_b:
        return 62.0, "2-step downward shift (trim mids during overlap)"
    return 30.0, f"Harmonic clash risk ({to_camelot(key_a)} -> {to_camelot(key_b)}; use drum intro/echo-out)"


def compatible_camelot_codes(code: str) -> dict[str, list[str]]:
    """Return structured compatible Camelot keys for a given key/Camelot code."""
    parsed = parse_camelot(code)
    if parsed is None:
        return {}
    num, let = parsed
    other = "B" if let == "A" else "A"
    prev_n = 12 if num == 1 else num - 1
    next_n = 1 if num == 12 else num + 1
    boost2 = ((num + 1) % 12) + 1
    boost7 = ((num + 6) % 12) + 1
    return {
        "same": [f"{num}{let}"],
        "adjacent": [f"{prev_n}{let}", f"{next_n}{let}"],
        "relative": [f"{num}{other}"],
        "energy_boost": [f"{boost2}{let}", f"{boost7}{let}"],
    }


def effective_bpm_ratio(bpm_out: float, bpm_in: float) -> tuple[float, float, str]:
    """Compare BPMs accounting for half-time and double-time equivalence.

    Returns:
        (effective_incoming_bpm, percent_diff, relation_note)
    """
    if bpm_out <= 0 or bpm_in <= 0:
        return bpm_in, 100.0, "Missing BPM"

    candidates = [
        (bpm_in, "direct"),
        (bpm_in * 2.0, "double-time (2x incoming)"),
        (bpm_in * 0.5, "half-time (0.5x incoming)"),
    ]
    best_eff, best_rel = min(candidates, key=lambda c: abs(c[0] - bpm_out))
    pct = abs(best_eff - bpm_out) / bpm_out * 100.0
    return round(best_eff, 2), round(pct, 2), best_rel
