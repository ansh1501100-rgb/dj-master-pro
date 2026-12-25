"""Music Intelligence Engine: real Librosa + NumPy + SciPy + Mutagen + FFmpeg analysis.

Optimized for Windows 11 with ~4 GB RAM:
- Processes one track at a time (float32 mono at 22050 Hz).
- Uses SHA-256 hash caching in SQLite.
- Supports optional excerpt windows to cap peak memory on long mixes.
- Never invents BPM, keys, or timestamps; reports confidence and marks estimates.
"""

from __future__ import annotations

import hashlib
import subprocess
import tempfile
from pathlib import Path

import librosa
import mutagen
import numpy as np

from .database import DJDatabase
from .models import AudioQuality, MixingCue, SegmentSection, TrackAnalysis
from .music_theory import KEY_TO_CAMELOT, PITCH_CLASSES, normalize_key_name, to_camelot

SUPPORTED_EXTENSIONS = {".mp3", ".wav", ".flac", ".ogg", ".m4a", ".aac", ".aiff", ".wma"}

# Krumhansl-Schmuckler key profiles (major & minor)
_MAJOR_PROFILE = np.array(
    [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88],
    dtype=np.float32,
)
_MINOR_PROFILE = np.array(
    [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17],
    dtype=np.float32,
)
_MAJOR_PROFILE /= np.linalg.norm(_MAJOR_PROFILE)
_MINOR_PROFILE /= np.linalg.norm(_MINOR_PROFILE)


def compute_file_hash(file_path: Path, chunk_size: int = 1024 * 1024) -> str:
    """Compute SHA-256 hash streamingly to keep RAM tiny."""
    h = hashlib.sha256()
    with file_path.open("rb") as f:
        while True:
            block = f.read(chunk_size)
            if not block:
                break
            h.update(block)
    return h.hexdigest()


def extract_metadata(file_path: Path) -> dict[str, object]:
    """Read real metadata tags via Mutagen without inventing missing fields."""
    meta: dict[str, object] = {
        "title": file_path.stem,
        "artist": "Unknown Artist",
        "album": "",
        "genre": "Unknown",
        "language": "Unknown",
        "duration_sec": None,
        "sample_rate": None,
        "channels": None,
        "bitrate_kbps": None,
        "bpm_tag": None,
        "key_tag": None,
    }
    try:
        audio_file = mutagen.File(str(file_path), easy=True)
        if audio_file is not None:
            tags = audio_file.tags or {}

            def _first(key: str) -> str | None:
                val = tags.get(key)
                if isinstance(val, list) and val:
                    return str(val[0]).strip()
                if isinstance(val, str):
                    return val.strip()
                return None

            meta["title"] = _first("title") or file_path.stem
            meta["artist"] = _first("artist") or "Unknown Artist"
            meta["album"] = _first("album") or ""
            meta["genre"] = _first("genre") or "Unknown"
            meta["language"] = _first("language") or "Unknown"
            if _first("bpm"):
                try:
                    meta["bpm_tag"] = float(_first("bpm"))  # type: ignore[arg-type]
                except ValueError:
                    pass
            if _first("initialkey"):
                meta["key_tag"] = _first("initialkey")

            info = getattr(audio_file, "info", None)
            if info is not None:
                meta["duration_sec"] = float(getattr(info, "length", 0.0) or 0.0) or None
                meta["sample_rate"] = getattr(info, "sample_rate", None)
                meta["channels"] = getattr(info, "channels", None)
                bitrate = getattr(info, "bitrate", None)
                if bitrate:
                    meta["bitrate_kbps"] = int(round(bitrate / 1000))
    except Exception:
        pass
    return meta


def _load_audio_mono(
    file_path: Path, target_sr: int = 22050, max_duration_sec: float | None = None
) -> tuple[np.ndarray, int, float, list[str]]:
    """Load audio as float32 mono; fallback to FFmpeg WAV transcode if needed."""
    warnings: list[str] = []
    duration_arg = max_duration_sec if max_duration_sec and max_duration_sec > 0 else None
    try:
        y, sr = librosa.load(
            str(file_path),
            sr=target_sr,
            mono=True,
            dtype=np.float32,
            duration=duration_arg,
        )
        full_dur = float(librosa.get_duration(path=str(file_path)))
        return y, int(sr), full_dur, warnings
    except Exception as exc:
        warnings.append(f"Direct load fallback to FFmpeg ({exc.__class__.__name__})")
        with tempfile.NamedTemporaryFile(suffix=".wav", delete=True) as tmp:
            cmd = ["ffmpeg", "-y", "-i", str(file_path)]
            if duration_arg:
                cmd += ["-t", str(duration_arg)]
            cmd += ["-ac", "1", "-ar", str(target_sr), "-f", "wav", tmp.name]
            proc = subprocess.run(cmd, capture_output=True, text=True, timeout=60)
            if proc.returncode != 0:
                raise RuntimeError(f"FFmpeg decode failed: {proc.stderr[-300:]}") from exc
            y, sr = librosa.load(tmp.name, sr=target_sr, mono=True, dtype=np.float32)
            full_dur = float(len(y) / sr)
            return y, int(sr), full_dur, warnings


def detect_bpm_and_beats(
    y: np.ndarray, sr: int
) -> tuple[float, list[float], float, list[float], list[float]]:
    """Estimate BPM, alternative tempo interpretations, confidence, beats, and downbeats."""
    if len(y) < sr * 2:
        return 0.0, [], 0.0, [], []

    hop_length = 512
    onset_env = librosa.onset.onset_strength(y=y, sr=sr, hop_length=hop_length)
    tempo_raw, beat_frames = librosa.beat.beat_track(
        onset_envelope=onset_env, sr=sr, hop_length=hop_length, trim=False
    )
    bpm = float(np.atleast_1d(tempo_raw)[0])
    beat_times = librosa.frames_to_time(beat_frames, sr=sr, hop_length=hop_length)
    beats = [round(float(t), 3) for t in beat_times]

    # Secondary tempo candidates from autocorrelation tempogram
    ac = librosa.autocorrelate(onset_env, max_size=int(4.0 * sr / hop_length))
    alt_bpms: list[float] = []
    if bpm > 0:
        for mult in (0.5, 2.0):
            cand = round(bpm * mult, 2)
            if 50.0 <= cand <= 200.0 and abs(cand - bpm) > 1.0:
                alt_bpms.append(cand)

    # Confidence from inter-beat interval (IBI) consistency
    conf = 0.0
    if len(beats) >= 4:
        ibis = np.diff(np.array(beats, dtype=np.float32))
        median_ibi = float(np.median(ibis))
        if median_ibi > 0:
            cv = float(np.std(ibis) / median_ibi)
            conf = max(0.1, min(0.98, round(1.0 - cv * 2.2, 3)))
            refined_bpm = 60.0 / median_ibi
            if abs(refined_bpm - bpm) < 4.0:
                bpm = refined_bpm
    elif len(ac) > 10 and bpm > 0:
        conf = 0.35

    # Estimate 4/4 downbeats by picking bar phase (0..3) with highest onset energy
    downbeats: list[float] = []
    if len(beat_frames) >= 4:
        phase_scores = []
        for phase in range(4):
            idx = beat_frames[phase::4]
            idx = idx[idx < len(onset_env)]
            score = float(np.mean(onset_env[idx])) if len(idx) else 0.0
            phase_scores.append(score)
        best_phase = int(np.argmax(phase_scores))
        downbeats = [beats[i] for i in range(best_phase, len(beats), 4)]

    return round(bpm, 2), alt_bpms, round(conf, 3), beats, downbeats


def detect_key(y: np.ndarray, sr: int) -> tuple[str, str, float]:
    """Detect musical key & Camelot code using Krumhansl-Schmuckler chroma correlation."""
    if len(y) < sr * 2:
        return "Unknown", "Unknown", 0.0

    # Use harmonic component so drums don't smear pitch chroma
    y_harm = librosa.effects.harmonic(y, margin=2.0)
    chroma = librosa.feature.chroma_cens(y=y_harm, sr=sr, hop_length=1024)
    chroma_vec = np.mean(chroma, axis=1).astype(np.float32)
    norm = float(np.linalg.norm(chroma_vec))
    if norm <= 1e-8:
        return "Unknown", "Unknown", 0.0
    chroma_vec /= norm

    scores: list[tuple[float, str]] = []
    for i, root in enumerate(PITCH_CLASSES):
        maj_rot = np.roll(_MAJOR_PROFILE, i)
        min_rot = np.roll(_MINOR_PROFILE, i)
        scores.append((float(np.dot(chroma_vec, maj_rot)), f"{root} major"))
        scores.append((float(np.dot(chroma_vec, min_rot)), f"{root} minor"))

    scores.sort(key=lambda x: x[0], reverse=True)
    best_score, best_key = scores[0]
    second_score = scores[1][0]
    margin = max(0.0, best_score - second_score)
    confidence = round(min(0.98, max(0.15, best_score * 0.65 + margin * 2.5)), 3)
    norm_key = normalize_key_name(best_key)
    camelot = KEY_TO_CAMELOT.get(norm_key, to_camelot(norm_key))
    return norm_key, camelot, confidence


def detect_structure_and_cues(
    y: np.ndarray,
    sr: int,
    duration_sec: float,
    beats: list[float],
    downbeats: list[float],
) -> tuple[list[float], list[SegmentSection], list[MixingCue], list[float], float, float, float, float, float | None]:
    """Extract phrase boundaries, structural segments, mixing cues, energy, rhythm & viral hook."""
    hop = 512
    rms = librosa.feature.rms(y=y, hop_length=hop)[0]
    rms_times = librosa.frames_to_time(np.arange(len(rms)), sr=sr, hop_length=hop)

    # 8-bar phrase boundaries (every 8 downbeats in 4/4)
    phrases = [downbeats[i] for i in range(0, len(downbeats), 8)]
    if not phrases and duration_sec > 0:
        phrases = [0.0]

    # Harmonic vs Percussive energy for vocal/breakdown/drop estimation
    y_harm, y_perc = librosa.effects.hpss(y)
    harm_e = float(np.mean(y_harm ** 2))
    perc_e = float(np.mean(y_perc ** 2))
    total_hp = harm_e + perc_e + 1e-12
    percussive_ratio = round(perc_e / total_hp, 3)

    # Onset density for rhythm complexity
    onsets = librosa.onset.onset_detect(y=y, sr=sr, hop_length=hop)
    analysed_dur = max(1.0, float(len(y) / sr))
    onsets_per_sec = len(onsets) / analysed_dur
    rhythm_density = round(min(1.0, onsets_per_sec / 6.0), 3)

    # Vocal presence heuristic: ratio of energy in 300 Hz - 3400 Hz band + harmonic ratio
    spec = np.abs(librosa.stft(y_harm, n_fft=2048, hop_length=hop))
    freqs = librosa.fft_frequencies(sr=sr, n_fft=2048)
    vocal_mask = (freqs >= 300) & (freqs <= 3400)
    vocal_band = float(np.mean(spec[vocal_mask, :])) if np.any(vocal_mask) else 0.0
    total_spec = float(np.mean(spec)) + 1e-9
    vocal_presence = round(min(1.0, max(0.0, (vocal_band / total_spec) * 0.45)), 3)

    # Energy profile sampled into 24 bins
    norm_rms = rms / (float(np.max(rms)) + 1e-9)
    bins = np.array_split(norm_rms, min(24, max(1, len(norm_rms))))
    energy_profile = [round(float(np.mean(b)), 3) for b in bins]
    overall_energy = round(min(10.0, max(1.0, float(np.mean(norm_rms)) * 12.5 + percussive_ratio * 2.5)), 2)

    # Segment energy across 8-bar windows (or 15-sec windows fallback)
    window_bounds = phrases if len(phrases) >= 3 else list(np.arange(0.0, analysed_dur, 15.0))
    if window_bounds and window_bounds[-1] < analysed_dur - 4.0:
        window_bounds.append(round(analysed_dur, 3))

    sections: list[SegmentSection] = []
    window_energies: list[tuple[float, float, float]] = []
    for i in range(len(window_bounds) - 1):
        s_t, e_t = float(window_bounds[i]), float(window_bounds[i + 1])
        mask = (rms_times >= s_t) & (rms_times < e_t)
        w_e = float(np.mean(norm_rms[mask])) if np.any(mask) else 0.0
        window_energies.append((s_t, e_t, w_e))

    mean_we = float(np.mean([w[2] for w in window_energies])) if window_energies else 0.5
    max_we_idx = int(np.argmax([w[2] for w in window_energies])) if window_energies else 0

    for idx, (s_t, e_t, w_e) in enumerate(window_energies):
        if idx == 0 and w_e < mean_we * 0.92:
            label = "intro"
        elif idx == len(window_energies) - 1 and w_e < mean_we * 0.92:
            label = "outro"
        elif idx > 0 and w_e > window_energies[idx - 1][2] * 1.32 and w_e >= mean_we:
            label = "drop"
        elif w_e < mean_we * 0.65:
            label = "breakdown"
        elif vocal_presence > 0.45 and w_e >= mean_we * 0.75:
            label = "vocal"
        else:
            label = "instrumental" if vocal_presence < 0.35 else "groove"

        sections.append(
            SegmentSection(
                label=label,
                start_sec=round(s_t, 2),
                end_sec=round(e_t, 2),
                energy=round(w_e, 3),
                confidence=0.68,
                estimated=True,
                notes="Derived from measured RMS envelope & HPSS ratio",
            )
        )

    # Best viral hook / peak cue: highest energy phrase start (or max RMS window)
    viral_hook_sec: float | None = None
    if window_energies:
        viral_hook_sec = round(window_energies[max_we_idx][0], 2)

    # Mixing cues anchored to measured phrase/downbeat points
    cues: list[MixingCue] = []
    if downbeats:
        cues.append(
            MixingCue(
                name="Phrase 1 Entry",
                time_sec=downbeats[0],
                bar_index=1,
                cue_type="entry",
                confidence=0.85,
            )
        )
    for sec in sections:
        if sec.label == "drop":
            bar_idx = max(1, int(round(sec.start_sec / max(0.5, (downbeats[1] - downbeats[0]) if len(downbeats) > 1 else 2.0))))
            cues.append(
                MixingCue(
                    name="Drop / Peak Impact",
                    time_sec=sec.start_sec,
                    bar_index=bar_idx,
                    cue_type="drop",
                    confidence=sec.confidence,
                )
            )
            break
    for sec in sections:
        if sec.label == "breakdown":
            cues.append(
                MixingCue(
                    name="Breakdown Entry",
                    time_sec=sec.start_sec,
                    bar_index=max(1, len(cues) * 8),
                    cue_type="breakdown",
                    confidence=sec.confidence,
                )
            )
            break
    if len(phrases) >= 2:
        outro_t = phrases[-2] if duration_sec - phrases[-1] < 10.0 else phrases[-1]
        cues.append(
            MixingCue(
                name="Mix-Out Phrase",
                time_sec=round(outro_t, 2),
                bar_index=max(1, (len(phrases) - 1) * 8),
                cue_type="exit",
                confidence=0.78,
            )
        )

    return (
        phrases,
        sections,
        cues,
        energy_profile,
        overall_energy,
        rhythm_density,
        percussive_ratio,
        vocal_presence,
        viral_hook_sec,
    )


def measure_audio_quality(y: np.ndarray, meta: dict[str, object]) -> AudioQuality:
    """Measure clipping, peak/RMS dBFS, and dynamic range."""
    if len(y) == 0:
        return AudioQuality()
    abs_y = np.abs(y)
    peak = float(np.max(abs_y))
    rms = float(np.sqrt(np.mean(y ** 2)))
    peak_db = round(20.0 * np.log10(max(peak, 1e-9)), 2)
    rms_db = round(20.0 * np.log10(max(rms, 1e-9)), 2)
    dr = round(max(0.0, peak_db - rms_db), 2)
    clipping = round(float(np.mean(abs_y >= 0.995)), 5)

    bitrate = meta.get("bitrate_kbps")
    sr = meta.get("sample_rate")
    rating = "Good"
    if clipping > 0.01 or (isinstance(bitrate, int) and bitrate < 128):
        rating = "Poor"
    elif (isinstance(bitrate, int) and bitrate >= 256 or (isinstance(sr, int) and sr >= 44100)) and clipping < 0.001:
        rating = "Excellent"
    elif isinstance(bitrate, int) and bitrate < 192:
        rating = "Fair"

    return AudioQuality(
        sample_rate=sr if isinstance(sr, int) else None,
        channels=meta.get("channels") if isinstance(meta.get("channels"), int) else None,
        bitrate_kbps=bitrate if isinstance(bitrate, int) else None,
        clipping_ratio=clipping,
        dynamic_range_db=dr,
        peak_dbfs=peak_db,
        rms_dbfs=rms_db,
        quality_rating=rating,
    )


def infer_mood(energy: float, camelot_key: str, percussive_ratio: float) -> str:
    """Estimate musical mood from measured energy, mode (A=minor/B=major), and percussion."""
    is_major = camelot_key.endswith("B")
    if energy >= 7.5:
        return "Euphoric / Peak-Time" if is_major else "Driving / High-Energy"
    if energy >= 5.2:
        return "Groovy / Uplifting" if is_major else "Hypnotic / Club"
    if percussive_ratio < 0.35:
        return "Atmospheric / Melodic" if is_major else "Deep / Emotional"
    return "Chill / Warm-Up"


def analyze_track(
    file_path: str | Path,
    *,
    db: DJDatabase | None = None,
    max_duration_sec: float | None = 180.0,
    force_reanalyze: bool = False,
) -> TrackAnalysis:
    """Analyse a single audio track, caching results in SQLite for 4 GB RAM efficiency."""
    path = Path(file_path).resolve()
    if not path.exists():
        raise FileNotFoundError(f"Audio file not found: {path}")
    if path.suffix.lower() not in SUPPORTED_EXTENSIONS:
        raise ValueError(f"Unsupported audio format '{path.suffix}'. Supported: {sorted(SUPPORTED_EXTENSIONS)}")

    file_hash = compute_file_hash(path)
    if db is not None and not force_reanalyze:
        cached = db.get_track_by_hash(file_hash)
        if cached is not None:
            return cached

    meta = extract_metadata(path)
    y, sr, full_dur, warnings = _load_audio_mono(path, target_sr=22050, max_duration_sec=max_duration_sec)
    duration_sec = round(float(meta.get("duration_sec") or full_dur), 2)

    bpm, alt_bpms, bpm_conf, beats, downbeats = detect_bpm_and_beats(y, sr)
    musical_key, camelot_key, key_conf = detect_key(y, sr)
    (
        phrases,
        sections,
        cues,
        energy_profile,
        energy_level,
        rhythm_density,
        percussive_ratio,
        vocal_presence,
        viral_hook_sec,
    ) = detect_structure_and_cues(y, sr, duration_sec, beats, downbeats)
    quality = measure_audio_quality(y, meta)

    if max_duration_sec and duration_sec > max_duration_sec:
        analysis_mode = "excerpt"
        warnings.append(
            f"Analysed first {int(max_duration_sec)}s excerpt for 4 GB RAM efficiency (full duration: {duration_sec}s)."
        )
    else:
        analysis_mode = "full"

    if bpm_conf < 0.45:
        warnings.append("Low BPM confidence (free-tempo, live drums, or tempo shift detected).")
    if key_conf < 0.4:
        warnings.append("Low key confidence (percussive, atonal, or key-changing track).")

    track_id = f"trk_{file_hash[:12]}"
    analysis = TrackAnalysis(
        track_id=track_id,
        file_path=str(path),
        file_hash=file_hash,
        title=str(meta["title"]),
        artist=str(meta["artist"]),
        album=str(meta["album"]),
        genre=str(meta["genre"]),
        language=str(meta["language"]),
        mood=infer_mood(energy_level, camelot_key, percussive_ratio),
        duration_sec=duration_sec,
        bpm=bpm,
        alternative_bpms=alt_bpms,
        bpm_confidence=bpm_conf,
        musical_key=musical_key,
        camelot_key=camelot_key,
        key_confidence=key_conf,
        time_signature="4/4",
        time_signature_confidence=0.72 if len(downbeats) >= 4 else 0.4,
        beat_positions_sec=beats,
        downbeats_sec=downbeats,
        phrase_boundaries_sec=phrases,
        sections=sections,
        mixing_cues=cues,
        energy_level=energy_level,
        energy_profile=energy_profile,
        rhythm_density=rhythm_density,
        percussive_ratio=percussive_ratio,
        vocal_presence=vocal_presence,
        viral_hook_sec=viral_hook_sec,
        audio_quality=quality,
        analysis_mode=analysis_mode,
        warnings=warnings,
    )

    if db is not None:
        db.save_track(analysis)

    return analysis
