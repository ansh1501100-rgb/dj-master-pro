---
name: dj-master-pro
description: >-
  Complete AI DJ Assistant and Professional DJ Instructor for Rekordbox and live
  mixing. Analyses audio files (BPM, key, Camelot, beats, phrases, sections,
  energy), recommends compatible next tracks using a 7-factor model, plans
  15 professional DJ transitions, safely parses/generates Rekordbox XML, builds
  7-stage DJ sets, manages music libraries, teaches a 4-level DJ curriculum,
  and evaluates practice mixes. Use when running any DJ command (/analyse-song,
  /find-next-song, /create-dj-set, /mix-plan, /harmonic-mix, /find-songs,
  /create-mashup, /learn-dj, /dj-practice, /evaluate-mix, /organise-library,
  /rekordbox-import, /rekordbox-export, /suggest-cues, /genre-blend, /event-dj,
  /analyse-set, /music-discovery) or when asked to analyse tracks, mix music,
  prepare Rekordbox playlists, or learn DJing.
---

# DJ MASTER PRO — AI DJ Assistant & Professional Instructor

**DJ MASTER PRO** is a dual-system AI DJ intelligence platform built for **Windows 11 (~4 GB RAM optimized)** and **Rekordbox** workflows, paired with a live **Next.js / Web Audio API DJ Party & Studio Web App**.

---

## System Architecture: Two Integrated AI Systems

### A. Professional DJ Assistant
- **Music Intelligence Engine** (`dj_master_pro.analyzer`): Real signal-processing analysis via Librosa, NumPy, SciPy, Mutagen, and FFmpeg. Extracts BPM (+ half/double-time interpretations), musical key & Camelot code, beat grid, downbeats, 8/16/32-bar phrase boundaries, structural segments (intro, outro, vocal, instrumental, breakdown, drop), energy profile, rhythm characteristics, and audio quality indicators with explicit confidence scores.
- **Intelligent Song Recommendation Engine** (`dj_master_pro.recommender`): 7-factor weighted compatibility model (BPM 20%, Harmonic 20%, Genre 15%, Energy 15%, Phrase 15%, Rhythm 10%, Vocal 5%; user-configurable). Explains *why* tracks work together, suggests transitions, and warns of clashes.
- **Transition Planning Engine** (`dj_master_pro.transitions`): Plans 15 transition styles (intro-to-outro, long blend, short blend, EQ, bass swap, filter, echo, reverb, loop, drop, breakdown, vocal, acapella, genre, tempo) anchored strictly to measured cue timestamps.
- **Rekordbox XML Integration** (`dj_master_pro.rekordbox`): Safe read-only parsing of exported Rekordbox XML, track/playlist matching, playlist optimization, XML export with automatic timestamped backups, schema validation, unsupported-field reporting, and explicit user confirmation gates.
- **DJ Set Creator & Library Manager** (`dj_master_pro.set_creator`, `dj_master_pro.library`): Generates 7-stage continuous musical journeys (Opening → Warm-up → Groove → Energy Build-up → Peak-time → Recovery → Closing) with realistic durations, duplicate/missing-file checks, and multi-criteria filtering.

### B. Professional DJ Instructor
- **4-Tier Progressive Curriculum** (`dj_master_pro.instructor`):
  1. **Beginner**: Equipment & signal flow, beat/bar/phrase anatomy, BPM, headphone cueing, basic 3-band EQ, intro-to-outro mixing.
  2. **Intermediate**: Manual beatmatching, phrase matching, tempo nudging & pitch riding, EQ blending, bass swaps, loops, FX (filter/echo/reverb), transition planning.
  3. **Advanced**: Camelot harmonic mixing & energy boosts, vocal/acapella mixing, live mashups, genre & tempo blending (half-time, echo-out, loop-roll), creative FX chains.
  4. **Professional**: 7-stage set architecture, crowd reading & recovery, crate curation, technical troubleshooting, gig prep, artistic identity.
- **Interactive Lessons, Quizzes, Drills & Practice Mix Evaluator**: Evaluates recorded practice mixes for beat stability, phrase alignment, spectral/EQ balance, transition smoothness, and energy flow.

---

## Core Operational & Safety Rules

1. **Zero Hallucination**: Never invent BPMs, musical keys, timestamps, cue points, metadata, or file paths. Report measured values with confidence scores (`0.0–1.0`) and mark estimated/heuristic results clearly.
2. **Rekordbox Safety**:
   - **NEVER** modify Rekordbox's internal SQLite/master database.
   - **NEVER** overwrite an existing XML file without creating a timestamped backup first.
   - **NEVER** modify, move, or delete original audio files.
   - Always present a preview diff and require explicit user approval before exporting Rekordbox XML.
3. **4 GB RAM Efficiency**:
   - Process **one track at a time**; cache results in SQLite (`dj_master_pro.db`).
   - Use short-excerpt mode (default 90s peak/core window for heavy spectral features when enabled) and single-pass float32 mono downsampling at 22050 Hz.
   - Keep neural stem separation (`demucs`) strictly **optional** and never mandatory.

---

## Domain Knowledge Index

Read these references on demand for deep domain procedures:
- [Camelot Wheel, Music Theory & Harmonic Mixing](./references/camelot_and_harmony.md)
- [15 DJ Transitions, EQ, Bass Swap & FX Playbook](./references/transitions_playbook.md)
- [4-Level DJ Curriculum & Practice Drills](./references/curriculum.md)
- [Rekordbox XML Format & Safety Rules](./references/rekordbox_xml_guide.md)

---

## Executable CLI & Slash Commands

Run any command using the project venv Python (`<project>/.venv/Scripts/python.exe -m dj_master_pro.cli ...`) or wrapper [`scripts/run_dj.ps1`](./scripts/run_dj.ps1):

| Command | CLI Subcommand | Purpose |
| :--- | :--- | :--- |
| `/analyse-song` | `analyse-song <audio_path>` | Full audio intelligence extraction + SQLite cache |
| `/find-next-song` | `find-next-song <track_or_path>` | Top >=3 compatible next tracks with 7-factor breakdown |
| `/create-dj-set` | `create-dj-set --event ... --duration ...` | Build 7-stage continuous set with realistic durations |
| `/mix-plan` | `mix-plan <outgoing> <incoming> [--style ...]` | Detailed 12-point transition blueprint |
| `/harmonic-mix` | `harmonic-mix <key_or_track>` | Camelot compatibility map & library matches |
| `/find-songs` | `find-songs [--bpm-min ...] [--key ...] [--genre ...]` | Filter library by BPM, key, genre, mood, language |
| `/create-mashup` | `create-mashup <track_a> <track_b>` | Key/BPM/vocal compatibility & mashup cue blueprint |
| `/learn-dj` | `learn-dj [--level beginner\|intermediate\|advanced\|pro]` | Interactive lesson, examples, and quiz |
| `/dj-practice` | `dj-practice [--level ...] [--topic ...]` | Guided practical exercise & checklist |
| `/evaluate-mix` | `evaluate-mix <recording_path>` | Analyse practice mix audio & give constructive feedback |
| `/organise-library` | `organise-library <folder_path>` | Scan folder, detect duplicates/missing files, update DB |
| `/rekordbox-import` | `rekordbox-import <rekordbox.xml>` | Safely parse Rekordbox XML tracks & playlists |
| `/rekordbox-export` | `rekordbox-export <playlist> --out <file.xml> --approve` | Validate, backup, and export Rekordbox XML |
| `/suggest-cues` | `suggest-cues <audio_path>` | Measured intro, drop, breakdown, vocal & outro cues |
| `/genre-blend` | `genre-blend <from_genre> <to_genre>` | Cross-genre bridge strategy + library bridge tracks |
| `/event-dj` | `event-dj --event wedding\|club\|party\|lounge` | Event-specific crowd, energy & playlist blueprint |
| `/analyse-set` | `analyse-set <playlist_or_xml>` | Audit BPM jumps, key clashes & energy curve of a set |
| `/music-discovery` | `music-discovery --genre ... --language ...` | Discover matching tracks across open music APIs |

---

## Local Dashboard & Web App

- **Local 4 GB RAM Studio**: `python -m dj_master_pro.server` (FastAPI + dark DJ UI at `http://127.0.0.1:8765`).
- **Cloud Web App (Vercel)**: Next.js App Router + Web Audio API Dual-Deck Auto-DJ Party Mixer (`web/`), featuring Hindi, Punjabi, Haryanvi, English & global open-API music discovery, Viral Hook jump mode, and real-time beat/EQ/filter/echo DJ transitions.
