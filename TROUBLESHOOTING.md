# Troubleshooting (Windows 11 / 4 GB RAM)

## 1. Slow or Out-of-Memory Audio Analysis
- Keep default excerpt mode enabled (`max_duration_sec=180.0` in Python, `90s` in browser analyzer).
- Close heavy browser tabs before running full-length WAV/FLAC batch scans.
- Scan folders in batches (`--limit 25`) — cached tracks are skipped automatically via SHA-256 hash.

## 2. MP3 / M4A Fails to Load in Python
- Verify `ffmpeg -version` works in PowerShell. `analyzer.py` automatically falls back to FFmpeg WAV decoding if `audioread`/`soundfile` cannot open a codec.

## 3. Global `pip` Broken on Windows Python 3.11
- Always use the project virtual environment Python:
  `.\.venv\Scripts\python.exe -m pip ...`

## 4. Browser Auto-DJ Playback Does Not Start Immediately
- Modern browsers block Web Audio API `AudioContext` until a user gesture (click/tap). Click **Start Party Mix** or **Play** once to unlock audio.

## 5. Rekordbox XML Export Rejected
- Ensure `--approve` is passed on CLI (or the approval checkbox is checked in the UI). DJ MASTER PRO refuses to export without explicit confirmation and creates a `.bak.<timestamp>.xml` backup if the target file exists.
