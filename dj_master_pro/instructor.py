"""Professional DJ Instructor: 4-level curriculum, exercises, quizzes, and practice mix evaluator."""

from __future__ import annotations

from pathlib import Path
from typing import Any

import librosa
import numpy as np

from .database import DJDatabase
from .models import MixEvaluationReport

CURRICULUM: dict[str, list[dict[str, Any]]] = {
    "beginner": [
        {
            "module_id": "B1",
            "title": "DJ Equipment, Signal Flow & Gain Staging",
            "objectives": [
                "Understand decks (CDJs/controllers/turntables), mixer channels, trim/gain, faders, crossfader, and master out.",
                "Set channel trim so peaks hit 0 dB (amber) without clipping into red.",
            ],
            "steps": [
                "1. Connect headphones to Cue/Phones out and verify Cue/Master blend knob is centered or set to Cue.",
                "2. Load a track on Deck A, jump to the loudest drop/chorus, and adjust Trim/Gain until meters peak around 0 dB.",
                "3. Repeat on Deck B so both tracks share equal perceived loudness before touching the crossfader.",
            ],
            "exercise": "Level-match 3 songs of different genres using only Trim while keeping EQ knobs at 12 o'clock.",
            "quiz": [
                {
                    "q": "Which control sets the initial input volume before channel faders and EQ?",
                    "options": ["Crossfader", "Trim / Gain knob", "Master Volume", "HPF Filter"],
                    "answer_index": 1,
                    "explanation": "Trim/Gain sets pre-fader input level so meters stay out of red clipping.",
                },
                {
                    "q": "What happens if your master meter stays solid red?",
                    "options": ["Better bass", "Digital clipping and distortion", "Faster BPM sync", "Cleaner vocals"],
                    "answer_index": 1,
                    "explanation": "Driving meters into red causes harsh clipping and speaker damage.",
                },
            ],
        },
        {
            "module_id": "B2",
            "title": "BPM, Beats, Bars, Phrases & Song Anatomy",
            "objectives": [
                "Count 4/4 beats (1-2-3-4), bars (4 beats), and phrases (8/16/32 bars).",
                "Identify Intro, Verse, Build-up, Drop/Chorus, Breakdown, and Outro.",
            ],
            "steps": [
                "1. Count '1-2-3-4, 2-2-3-4, 3-2-3-4, 4-2-3-4' along to a 120–128 BPM house or Bollywood dance track.",
                "2. Notice that every 8 or 16 bars, a major element enters or drops out — that is Beat 1 of a new phrase.",
                "3. Place Hot Cue A on Phrase 1 (Intro) and Hot Cue B on the Main Drop/Hook.",
            ],
            "exercise": "Tap along to 2 songs and mark Beat 1 of each 16-bar phrase.",
            "quiz": [
                {
                    "q": "How many beats are in an 8-bar 4/4 phrase?",
                    "options": ["8 beats", "16 beats", "32 beats", "64 beats"],
                    "answer_index": 2,
                    "explanation": "8 bars × 4 beats/bar = 32 beats.",
                }
            ],
        },
        {
            "module_id": "B3",
            "title": "Headphone Cueing, Basic EQ & Intro-to-Outro Mixing",
            "objectives": [
                "Preview incoming tracks in headphones while the crowd hears Deck A.",
                "Execute a clean 16-bar intro-to-outro mix without overlapping two basslines.",
            ],
            "steps": [
                "1. Cue Deck B in headphones, turn Deck B LOW EQ down to 9 o'clock.",
                "2. Press Play on Deck B exactly on Beat 1 of Deck A's Outro phrase.",
                "3. Raise Deck B fader to 75%, trade LOWs cleanly at bar 9, then slowly lower Deck A fader.",
            ],
            "exercise": "Record a 3-track intro-to-outro sequence with zero bass clashes.",
            "quiz": [
                {
                    "q": "Why should you cut the incoming track's LOW EQ before raising its fader?",
                    "options": [
                        "To make vocals louder",
                        "To prevent two sub-bass lines from clashing and muddying the mix",
                        "To slow down the BPM",
                        "To save headphones battery",
                    ],
                    "answer_index": 1,
                    "explanation": "Two competing kick/sub-bass frequencies cause phase cancellation and mud.",
                }
            ],
        },
    ],
    "intermediate": [
        {
            "module_id": "I1",
            "title": "Manual Beatmatching & Pitch Riding",
            "objectives": [
                "Match tempos by ear using the tempo/pitch fader and jog wheel.",
                "Recognize whether Deck B is running faster or slower than Deck A.",
            ],
            "steps": [
                "1. Disable Sync and cover BPM readouts if practicing pure ear training.",
                "2. Drop Deck B on Beat 1 and listen for kick drum drift ('galloping' or 'flamming').",
                "3. Nudge the jog wheel forward: if beats align, Deck B was too slow -> push pitch fader slightly faster; if it gets worse, pull pitch slightly slower.",
            ],
            "exercise": "Beatmatch two tracks within +/-4 BPM manually in under 30 seconds.",
            "quiz": [
                {
                    "q": "If nudging the jog wheel forward makes the double-kick disappear, what should you do to the pitch fader?",
                    "options": ["Move it slower", "Move it slightly faster", "Reset EQ", "Engage Echo"],
                    "answer_index": 1,
                    "explanation": "Deck B was lagging behind, so its permanent tempo needs to be increased.",
                }
            ],
        },
        {
            "module_id": "I2",
            "title": "EQ Blending, Bass Swaps, Loops & Core FX",
            "objectives": [
                "Use 4/8-bar loops to extend short intros/outros.",
                "Perform surgical Bass Swaps, HPF sweeps, and 1/2-beat Echo exits.",
            ],
            "steps": [
                "1. Set a 4-bar loop on Deck B's clean drum intro if the vocals enter too early.",
                "2. Bring Deck B in with LOW at 7 o'clock, HIGH at 11 o'clock.",
                "3. On phrase boundary Beat 1, simultaneously turn Deck B LOW to 12 o'clock and Deck A LOW to 7 o'clock while exiting Deck B's loop.",
            ],
            "exercise": "Practice 5 consecutive transitions alternating between Bass Swap, HPF Filter Sweep, and 1/2-Beat Echo-Out.",
            "quiz": [
                {
                    "q": "When is the cleanest moment to perform a Bass Swap?",
                    "options": ["Mid-bar beat 3", "Beat 1 of a new phrase", "Randomly during vocals", "After cutting the fader"],
                    "answer_index": 1,
                    "explanation": "Swapping low end on Beat 1 of a phrase feels natural and rhythmic.",
                }
            ],
        },
    ],
    "advanced": [
        {
            "module_id": "A1",
            "title": "Harmonic Mixing (Camelot Wheel) & Energy Boosts",
            "objectives": [
                "Use same-key, +/-1, relative major/minor, and +2/+7 Camelot boosts intentionally.",
                "Avoid harmonic clashes when blending melodic hooks and Punjabi/Bollywood melodies.",
            ],
            "steps": [
                "1. Group crates by BPM band and Camelot key.",
                "2. Use +/-1 steps (e.g., 8A -> 9A) for smooth 16–32 bar blends.",
                "3. Use +2 (8A -> 10A) or +7 (8A -> 3A) steps right before a peak-time drop for an audible energy lift.",
            ],
            "exercise": "Build a 5-track harmonic ladder advancing +1 Camelot step per mix.",
            "quiz": [
                {
                    "q": "Which Camelot keys are directly compatible with 8A (A minor)?",
                    "options": ["7A, 9A, 8B", "2A, 4B, 6A", "12B, 3B, 5A", "1A, 6B, 11A"],
                    "answer_index": 0,
                    "explanation": "Adjacent steps (7A, 9A) and relative major (8B) share notes cleanly.",
                }
            ],
        },
        {
            "module_id": "A2",
            "title": "Vocal Mixing, Acapella Layering & Mashups",
            "objectives": [
                "Prevent vocal collisions using MID carving and instrumental loops.",
                "Layer an acapella/vocal hook over an instrumental groove cleanly.",
            ],
            "steps": [
                "1. Identify an 8-bar instrumental groove on Deck A.",
                "2. Beatmatch and harmonically match Deck B's vocal/acapella (same or +/-1 Camelot).",
                "3. Carve 1–2.5 kHz MID on Deck A by -3 dB while Deck B vocal sits on top.",
            ],
            "exercise": "Create a 16-bar live mashup pairing a Punjabi/Hindi vocal hook over a 124 BPM house groove.",
            "quiz": [
                {
                    "q": "Which EQ band primarily controls vocal presence and clarity?",
                    "options": ["LOW (20-250 Hz)", "MID (250 Hz-4 kHz)", "Sub-harmonic", "Master Pan"],
                    "answer_index": 1,
                    "explanation": "Human vocals sit predominantly in the MID frequency range.",
                }
            ],
        },
        {
            "module_id": "A3",
            "title": "Genre Blending & Tempo Transitions (Half/Double-Time)",
            "objectives": [
                "Bridge 70/140 BPM or 95 BPM Hip-Hop into 124 BPM House.",
                "Use Echo-Out, Breakdown cuts, and Tempo-Ramp loops cleanly.",
            ],
            "steps": [
                "1. For big BPM jumps (>8%), loop a vocal word or snare on Deck A, sweep HPF + 1/2-beat Echo.",
                "2. Cut Deck A on Beat 1 as Deck B launches at its natural BPM.",
                "3. Or use half-time/double-time pairs (e.g., 70 BPM trap into 140 BPM dubstep/garage).",
            ],
            "exercise": "Transition cleanly from a 96 BPM Desi Hip-Hop track into a 124 BPM Bollywood House remix.",
            "quiz": [
                {
                    "q": "Which BPM pairs lock cleanly in half-time/double-time without pitch stretching?",
                    "options": ["90 and 120", "70 and 140", "100 and 130", "110 and 150"],
                    "answer_index": 1,
                    "explanation": "140 BPM is exact 2x of 70 BPM, keeping downbeats and subdivisions aligned.",
                }
            ],
        },
    ],
    "professional": [
        {
            "module_id": "P1",
            "title": "7-Stage Set Architecture & Crowd Reading",
            "objectives": [
                "Pace a multi-hour set through Opening -> Warm-up -> Groove -> Build -> Peak -> Recovery -> Closing.",
                "Read floor energy and recover quickly if a track clears the floor.",
            ],
            "steps": [
                "1. Never burn peak-time bangers during Opening/Warm-up.",
                "2. Watch feet, shoulders, and phone-recording cues to gauge energy.",
                "3. Keep 3 'emergency floor-savers' tagged in Rekordbox Hot Banks per genre.",
            ],
            "exercise": "Plan a 60-minute event set with explicit energy curve targets and 2 backup recovery tracks.",
            "quiz": [
                {
                    "q": "If a crowd stops dancing after an aggressive peak-time switch, what is the smartest next move?",
                    "options": [
                        "Max out the master volume",
                        "Drop into a recognizable groove/hook with a clean breakdown transition",
                        "Play an even faster obscure track",
                        "Stop the music completely",
                    ],
                    "answer_index": 1,
                    "explanation": "Resetting groove and familiarity restores floor confidence smoothly.",
                }
            ],
        },
        {
            "module_id": "P2",
            "title": "Pro Audio Engineering, Gig Prep & Troubleshooting",
            "objectives": [
                "Verify USB exports (FAT32/exFAT backups), cable redundancy, and booth acoustics.",
                "Troubleshoot dead channels, ground-loop hum, and latency mid-set.",
            ],
            "steps": [
                "1. Always carry 2 tested Rekordbox USB sticks + local XML backup.",
                "2. Soundcheck sub/mid/high balance at room volume before doors open.",
                "3. Keep a short 3.5mm/RCA emergency backup track ready on phone/tablet.",
            ],
            "exercise": "Run a full pre-gig checklist and export a verified Rekordbox backup playlist.",
            "quiz": [
                {
                    "q": "Why should professional DJs carry at least two Rekordbox USB drives?",
                    "options": [
                        "Doubles the BPM",
                        "Redundancy in case one USB corrupts or CDJ Link fails",
                        "Required for stereo audio",
                        "Unlocks extra EQ bands",
                    ],
                    "answer_index": 1,
                    "explanation": "Hardware/USB redundancy prevents silent dead air during live gigs.",
                }
            ],
        },
    ],
}


def get_lessons(level: str | None = None) -> dict[str, list[dict[str, Any]]]:
    """Return lessons for a specific level or all 4 levels."""
    if level:
        lvl = level.strip().lower()
        if lvl == "pro":
            lvl = "professional"
        if lvl not in CURRICULUM:
            raise ValueError(f"Unknown level '{level}'. Choose from: {list(CURRICULUM.keys())}")
        return {lvl: CURRICULUM[lvl]}
    return CURRICULUM


def get_practice_exercise(level: str = "beginner", topic: str = "") -> dict[str, Any]:
    """Return a guided practice exercise tailored to level and optional topic."""
    lvl = level.strip().lower()
    if lvl == "pro":
        lvl = "professional"
    modules = CURRICULUM.get(lvl, CURRICULUM["beginner"])
    chosen = modules[0]
    if topic:
        for m in modules:
            if topic.lower() in m["title"].lower() or topic.lower() in m["exercise"].lower():
                chosen = m
                break
    return {
        "level": lvl,
        "module_id": chosen["module_id"],
        "title": chosen["title"],
        "steps": chosen["steps"],
        "exercise": chosen["exercise"],
        "checklist": [
            "Gain-staged tracks cleanly (no red clipping)",
            "Beatmatched / tempo-aligned before opening channel",
            "Phrase-aligned on Beat 1 of an 8/16-bar boundary",
            "Managed LOW EQ (no overlapping basslines)",
            "Recorded audio for post-practice evaluation",
        ],
    }


def evaluate_practice_mix(
    recording_path: str | Path,
    *,
    db: DJDatabase | None = None,
    max_duration_sec: float = 300.0,
) -> MixEvaluationReport:
    """Analyse a recorded DJ practice mix for tempo stability, phrasing, EQ balance, and flow."""
    path = Path(recording_path).resolve()
    if not path.exists():
        raise FileNotFoundError(f"Practice recording not found: {path}")

    y, sr = librosa.load(str(path), sr=22050, mono=True, dtype=np.float32, duration=max_duration_sec)
    dur = round(float(len(y) / sr), 2)
    if dur < 10.0:
        raise ValueError("Practice recording too short (<10s) for meaningful evaluation.")

    hop = 512
    onset_env = librosa.onset.onset_strength(y=y, sr=sr, hop_length=hop)
    tempo_raw, beat_frames = librosa.beat.beat_track(onset_envelope=onset_env, sr=sr, hop_length=hop)
    global_bpm = round(float(np.atleast_1d(tempo_raw)[0]), 2)
    beat_times = librosa.frames_to_time(beat_frames, sr=sr, hop_length=hop)

    # Beat alignment & tempo stability across 20s windows
    win_len = int(20 * sr)
    window_bpms: list[float] = []
    for start in range(0, len(y) - sr * 10, win_len):
        seg = y[start : start + win_len]
        t_seg, _ = librosa.beat.beat_track(y=seg, sr=sr, hop_length=hop)
        b = float(np.atleast_1d(t_seg)[0])
        if b > 30:
            window_bpms.append(b)

    bpm_std = float(np.std(window_bpms)) if len(window_bpms) >= 2 else 2.0
    bpm_stability = round(max(25.0, min(98.0, 100.0 - bpm_std * 4.5)), 1)

    if len(beat_times) >= 8:
        ibis = np.diff(beat_times)
        cv = float(np.std(ibis) / (np.median(ibis) + 1e-9))
        beat_alignment = round(max(30.0, min(98.0, 100.0 - cv * 140.0)), 1)
    else:
        beat_alignment = 50.0

    # Spectral EQ balance (Low 20-250 Hz, Mid 250-4000 Hz, High 4000-10000 Hz)
    stft = np.abs(librosa.stft(y, n_fft=2048, hop_length=1024))
    freqs = librosa.fft_frequencies(sr=sr, n_fft=2048)
    low_e = float(np.mean(stft[(freqs >= 20) & (freqs < 250), :]))
    mid_e = float(np.mean(stft[(freqs >= 250) & (freqs < 4000), :]))
    high_e = float(np.mean(stft[(freqs >= 4000) & (freqs <= 10500), :]))
    total_e = low_e + mid_e + high_e + 1e-9
    low_share = low_e / total_e
    mid_share = mid_e / total_e

    # Balanced club spectrum typically has moderate low share (0.35-0.60) without extreme bass buildup (>0.72)
    eq_balance = 88.0
    if low_share > 0.70:
        eq_balance -= (low_share - 0.70) * 160.0
    elif low_share < 0.25:
        eq_balance -= (0.25 - low_share) * 140.0
    if mid_share < 0.15:
        eq_balance -= 15.0
    eq_balance = round(max(30.0, min(97.0, eq_balance)), 1)

    # Detect transition moments via RMS + spectral centroid flux in 5s bins
    rms = librosa.feature.rms(y=y, hop_length=1024)[0]
    rms_smooth = np.convolve(rms, np.ones(16) / 16.0, mode="same")
    low_rms_bins = np.where(rms_smooth < np.mean(rms_smooth) * 0.15)[0]
    silence_ratio = len(low_rms_bins) / max(1, len(rms_smooth))

    # Novelty peaks for transition estimation
    mfcc = librosa.feature.mfcc(y=y, sr=sr, n_mfcc=13, hop_length=1024)
    mfcc_diff = np.linalg.norm(np.diff(mfcc, axis=1), axis=0)
    mfcc_times = librosa.frames_to_time(np.arange(len(mfcc_diff)), sr=sr, hop_length=1024)
    threshold = float(np.mean(mfcc_diff) + 1.8 * np.std(mfcc_diff))
    transition_events: list[dict[str, Any]] = []
    last_t = -25.0
    for idx, val in enumerate(mfcc_diff):
        t_sec = float(mfcc_times[idx])
        if val > threshold and (t_sec - last_t) > 25.0 and 10.0 < t_sec < dur - 5.0:
            transition_events.append(
                {
                    "time_sec": round(t_sec, 1),
                    "intensity": round(float(val / (threshold + 1e-9)), 2),
                    "note": "Measured spectral/timbre shift (likely track transition or drop)",
                }
            )
            last_t = t_sec

    phrasing_score = round(max(45.0, min(95.0, 75.0 + min(20.0, len(transition_events) * 6.0))), 1)
    transition_smoothness = round(max(35.0, min(96.0, 92.0 - silence_ratio * 180.0)), 1)
    musical_flow = round((bpm_stability * 0.3 + phrasing_score * 0.35 + transition_smoothness * 0.35), 1)
    overall = round(
        (beat_alignment * 0.2 + bpm_stability * 0.2 + phrasing_score * 0.2 + eq_balance * 0.2 + transition_smoothness * 0.2),
        1,
    )

    strengths: list[str] = []
    improvements: list[str] = []
    if beat_alignment >= 78:
        strengths.append(f"Solid beat grid stability ({beat_alignment}/100 around {global_bpm} BPM).")
    else:
        improvements.append("Tighten beat alignment: practice manual jog-wheel nudging before opening channel faders.")
    if eq_balance >= 78:
        strengths.append("Well-balanced frequency distribution across lows, mids, and highs.")
    else:
        improvements.append(
            f"EQ balance scored {eq_balance}/100 (low-end share {low_share*100:.0f}%): execute sharper Bass Swaps so kicks don't double."
        )
    if transition_smoothness >= 80:
        strengths.append("Smooth continuous energy with no dead-air dropouts.")
    else:
        improvements.append("Detected dead-air or volume dips; overlap outgoing outro and incoming intro by at least 8 bars.")
    if not strengths:
        strengths.append("Completed full recorded practice run — keep tracking weekly progress.")
    if not improvements:
        improvements.append("Experiment with harmonic +2 energy boosts and 1/2-beat echo transitions.")

    next_drill = "Intermediate Module I2: 5 consecutive Bass Swap + HPF Filter transitions" if overall < 80 else "Advanced Module A1: 5-track Camelot +1 harmonic ladder"

    report = MixEvaluationReport(
        recording_path=str(path),
        duration_sec=dur,
        detected_bpm=global_bpm,
        bpm_stability_score=bpm_stability,
        beat_alignment_score=beat_alignment,
        phrasing_score=phrasing_score,
        eq_balance_score=eq_balance,
        transition_smoothness_score=transition_smoothness,
        musical_flow_score=musical_flow,
        overall_score=overall,
        detected_transitions=transition_events,
        strengths=strengths,
        improvements=improvements,
        next_drill=next_drill,
    )
    if db is not None:
        db.save_practice_log(str(path), overall, report.model_dump_json())
    return report
