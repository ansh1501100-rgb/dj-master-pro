# DJ MASTER PRO

**Advanced AI DJ Assistant + Professional DJ Instructor for Antigravity, Rekordbox, and Live Web Mixing**

DJ MASTER PRO combines a lightweight Python music intelligence backend (optimized for Windows 11 with ~4 GB RAM) with a Vercel-ready Next.js Dual-Deck Web Audio API DJ Studio & NAUX-style Auto-DJ Party Mixer.

## Key Capabilities

- **Antigravity Skill (`.agents/skills/dj-master-pro/SKILL.md`)**: 18 executable DJ slash commands, music theory knowledge, and safety rules.
- **Music Intelligence Engine**: Real Librosa + NumPy + SciPy + Mutagen + FFmpeg analysis extracting BPM (+ half/double-time alternatives), musical key & Camelot code, beat grid, downbeats, 8-bar phrase boundaries, sections (intro, breakdown, drop, vocal, instrumental, outro), energy profile, audio quality, and confidence scores.
- **7-Factor Recommendation Engine**: Configurable compatibility scoring (`BPM 20%`, `Harmonic 20%`, `Genre 15%`, `Energy 15%`, `Phrase 15%`, `Rhythm 10%`, `Vocal 5%`).
- **15-Style Transition Planning Engine**: Intro-to-outro, Long/Short blend, EQ, Bass Swap, Filter, Echo, Reverb, Loop, Drop, Breakdown, Vocal, Acapella, Genre, and Tempo transitions with 12-point blueprints.
- **Safe Rekordbox XML Integration**: Read-only XML import, cue/tempo-grid preservation, unsupported-field reporting, automatic timestamped backups, schema validation, and explicit approval gates.
- **4-Level DJ Instructor & Practice Evaluator**: Beginner, Intermediate, Advanced, and Professional curriculum, quizzes, exercises, and spectral/tempo evaluation of practice recordings.
- **7-Stage DJ Set Creator & Library Manager**: Opening → Warm-up → Groove → Build-up → Peak-time → Recovery → Closing.
- **Live Cloud Web App (`web/`)**: Next.js App Router + Web Audio API Dual-Deck Mixer + NAUX-style Viral Hook Auto-DJ across Hindi, Punjabi, Haryanvi, English, Bhojpuri, Tamil, and Sufi music via open public APIs (JioSaavn, Deezer, iTunes, Audius).

## Documentation

- [Installation Guide](./INSTALLATION.md)
- [User Guide](./USER_GUIDE.md)
- [Architecture Overview](./ARCHITECTURE.md)
- [Troubleshooting](./TROUBLESHOOTING.md)
