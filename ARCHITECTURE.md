# Architecture Overview

## Python Backend (`dj_master_pro/`)
- `models.py`: Typed Pydantic schemas (`TrackAnalysis`, `ScoringWeights`, `TrackRecommendation`, `TransitionPlan`, `DJSetPlan`, `MixEvaluationReport`).
- `database.py`: SQLite WAL persistence (`data/dj_master_pro.db`) caching file hashes, track analysis, playlists, academy progress, practice logs, and weights.
- `music_theory.py`: Camelot Wheel mapping (`1A–12B`), harmonic compatibility scoring, and half/double-time BPM math.
- `analyzer.py`: Single-track float32 mono `22050 Hz` Librosa/NumPy/Mutagen/FFmpeg analyzer with explicit confidence metrics.
- `recommender.py`: 7-factor weighted scoring model.
- `transitions.py`: 15-style DJ transition blueprint planner anchored to measured cues.
- `rekordbox.py`: `DJSoftwareAdapter` + `RekordboxXMLAdapter` enforcing read-only safety, cue preservation, backups, and validation.
- `set_creator.py`: 7-stage continuous set planner and set auditor.
- `library.py`: Folder scanner, SHA-256 duplicate detector, missing file checker, genre bridge finder.
- `instructor.py`: 4-level curriculum, practice exercises, and spectral/tempo practice evaluator.
- `advanced_audio.py`: Optional CPU-friendly waveforms, mashup planner, and optional Demucs invocation.
- `server.py`: Local FastAPI server + embedded dark 10-tab dashboard.

## Cloud Web Application (`web/`)
- **Next.js App Router** (`src/app/page.tsx`) with 10 interactive studio tabs.
- **Open Music Aggregator API** (`src/app/api/music/discover`, `src/app/api/music/search`, `src/app/api/audio`): Integrates JioSaavn (DES-ECB decrypted streams for Indian & English catalogs), Deezer, iTunes Search, and Audius, served via a range-capable CORS audio proxy.
- **Web Audio API Dual-Deck DSP (`src/lib/djAudioEngine.ts`)**: Dual decks with 3-band EQ, resonant HPF/LPF sweep filter, 1/2-beat echo delay, hall reverb convolver, equal-power crossfader, and automated smooth DJ transitions.
- **Client-Side Audio Intelligence (`src/lib/clientAudioAnalysis.ts`)**: Browser-based onset BPM, Goertzel chromagram key/Camelot detection, waveform peak extraction, and mix evaluation.


## DJ NYK Research & Hybrid Intelligence Engine (`nyk_intelligence.py`)
- **Verified Research Catalog**: Stores 13 documented DJ NYK projects/discography works in SQLite (`nyk_research_works`) with verified/inferred statuses and source URLs (never fabricating BPMs or keys on unmeasured external records).
- **Updating & Training the Model**:
  - Submit listening feedback via `POST /api/intelligence/feedback` (or 👍/👎 in the **AUXFLOW** player) to adapt the 7-factor song selection weights (`bpm`, `harmonic`, `phrase`, `energy`, `genre`, `vocal`, `mood`) stored in `model_versions`.
  - Analyse reference DJ mix recordings via `POST /api/intelligence/analyze-set-audio` to grow `transition_dataset` and evaluate mix quality out of 100.
  - Render real loudness-normalized Bass-Swap WAV transitions via `dj_master_pro.nyk_intelligence.render_dj_transition_wav`.
