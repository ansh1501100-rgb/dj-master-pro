# Installation Guide (Windows 11 — 4 GB RAM Optimized)

## 1. Prerequisites
- **Python 3.11+** (`python --version`)
- **FFmpeg** on PATH (`ffmpeg -version`)
- **Node.js 20+** and **npm** (`node --version`, `npm --version`)

## 2. Python Music Intelligence Backend Setup (PowerShell)

```powershell
cd "C:\Users\Ansh Verma\.gemini\antigravity\scratch\dj-master-pro"
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install --upgrade pip
.\.venv\Scripts\python.exe -m pip install --no-cache-dir -r requirements.txt
```

> **4 GB RAM Tip:** Heavy stem separation (`demucs`) is strictly optional and not installed in the main `.venv`. All core BPM, key, beat, phrase, recommendation, Rekordbox XML, and evaluation features run on CPU in lightweight memory.

## 3. Verify Automated Tests

```powershell
.\.venv\Scripts\python.exe -m pytest -v
```

## 4. Run Local FastAPI Studio Dashboard

```powershell
.\.venv\Scripts\python.exe -m dj_master_pro.server
# Open http://127.0.0.1:8765
```

## 5. Run or Deploy the Next.js Web App (`web/`)

```powershell
cd "C:\Users\Ansh Verma\.gemini\antigravity\scratch\dj-master-pro\web"
npm install
npm run build
npm run dev
# Or deploy to Vercel:
npx vercel --prod --yes
```
