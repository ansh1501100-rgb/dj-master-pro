# User Guide

## 1. Using the CLI & Antigravity Commands (PowerShell)

```powershell
$py = "C:\Users\Ansh Verma\.gemini\antigravity\scratch\dj-master-pro\.venv\Scripts\python.exe"

# Analyse a single audio file (cached in SQLite)
& $py -m dj_master_pro.cli analyse-song "C:\Music\song.mp3"

# Scan a music folder safely (one file at a time)
& $py -m dj_master_pro.cli organise-library "C:\Music\Party" --limit 30

# Find >=3 compatible next songs
& $py -m dj_master_pro.cli find-next-song "song_title"

# Plan one of 15 transitions
& $py -m dj_master_pro.cli mix-plan "Track A" "Track B" --style bass-swap

# Build a 7-stage DJ set
& $py -m dj_master_pro.cli create-dj-set --event "House Party" --duration 45 --language Punjabi --language Hindi

# Import Rekordbox XML safely
& $py -m dj_master_pro.cli rekordbox-import "C:\Exports\rekordbox.xml"

# Export Rekordbox XML (requires explicit --approve)
& $py -m dj_master_pro.cli rekordbox-export "Party Warmup" --out "C:\Exports\dj_master_export.xml" --approve

# Learn DJing & evaluate practice recordings
& $py -m dj_master_pro.cli learn-dj --level beginner
& $py -m dj_master_pro.cli dj-practice --level intermediate --topic "Bass"
& $py -m dj_master_pro.cli evaluate-mix "C:\Recordings\my_practice_mix.mp3"
```

## 2. Connecting Your Rekordbox Library Safely
1. In **Rekordbox**, choose **File → Export Collection in xml format** and save `rekordbox.xml`.
2. Import that XML into DJ MASTER PRO (`/rekordbox-import` or the **Rekordbox XML** dashboard tab).
3. Review BPM/key issues and preview any optimized playlist order.
4. Export a **new** XML file (explicit approval required; existing files are backed up automatically).
5. In Rekordbox: **Preferences → Advanced → Database → rekordbox xml**, point to the exported XML, and import the playlist from the sidebar.

## 3. Using the Web App (Auto-DJ Party & Dual-Deck Studio)
1. Open the hosted Vercel URL or `http://localhost:3000`.
2. Choose **Language** (`Hindi`, `Punjabi`, `Haryanvi`, `English`, etc.) and **Genre/Vibe**.
3. Keep **Viral Hook Mode: ON** to jump straight into the chorus/drop, and click **Start Party Mix**.
4. The Web Audio API Dual-Deck engine automatically crossfades, swaps basslines, and sweeps filters at every song transition.
