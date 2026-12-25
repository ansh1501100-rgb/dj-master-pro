"""Lightweight Local FastAPI Backend + Dark DJ Dashboard (4 GB RAM Optimized)."""

from __future__ import annotations

import shutil
import tempfile
from pathlib import Path
from typing import Any

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.responses import HTMLResponse
from pydantic import BaseModel

from .advanced_audio import check_advanced_capabilities, generate_waveform_peaks
from .analyzer import analyze_track
from .database import DJDatabase
from .instructor import evaluate_practice_mix, get_lessons, get_practice_exercise
from .library import detect_missing_files, scan_music_folder
from .models import ScoringWeights
from .nyk_intelligence import (
    PERFORMANCE_MODES,
    STYLE_PROFILES,
    analyze_dj_set_recording,
    evaluate_mix_quality_100,
    generate_performance_mode_set,
    get_nyk_research,
    record_feedback_and_learn,
)
from .recommender import recommend_next_tracks
from .rekordbox import RekordboxXMLAdapter
from .set_creator import create_dj_set
from .transitions import TRANSITION_STYLES, plan_transition

app = FastAPI(title="DJ MASTER PRO Local Studio", version="1.0.0")
_db = DJDatabase()
_rb = RekordboxXMLAdapter()


class SetRequest(BaseModel):
    event_type: str = "Club Party"
    target_duration_min: float = 45.0
    genres: list[str] = []
    languages: list[str] = []
    mood: str = "Energetic"
    energy_target: float = 7.5
    audience: str = "Mixed Dancefloor"
    bpm_min: float = 85.0
    bpm_max: float = 145.0


class TransitionRequest(BaseModel):
    outgoing_id: str
    incoming_id: str
    style: str = "auto"


class ScanRequest(BaseModel):
    folder_path: str
    max_files: int = 30


class RekordboxExportRequest(BaseModel):
    playlist_name: str
    output_path: str
    approve: bool = False


class QuizProgressRequest(BaseModel):
    module_id: str
    level: str
    completed: bool = True
    quiz_score: float = 100.0


@app.get("/api/health")
def health() -> dict[str, Any]:
    return {
        "status": "ok",
        "tracks_cached": len(_db.list_tracks(limit=5000)),
        "playlists": len(_db.list_playlists()),
        "capabilities": check_advanced_capabilities(),
    }


@app.get("/api/tracks")
def list_tracks(
    bpm_min: float | None = None,
    bpm_max: float | None = None,
    key: str | None = None,
    genre: str | None = None,
    mood: str | None = None,
    language: str | None = None,
) -> list[dict[str, Any]]:
    tracks = _db.list_tracks(
        bpm_min=bpm_min,
        bpm_max=bpm_max,
        camelot_key=key,
        genre=genre,
        mood=mood,
        language=language,
    )
    return [t.model_dump() for t in tracks]


@app.post("/api/analyze-upload")
async def analyze_upload(file: UploadFile = File(...), excerpt_only: bool = True) -> dict[str, Any]:
    suffix = Path(file.filename or "upload.mp3").suffix or ".mp3"
    with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as tmp:
        shutil.copyfileobj(file.file, tmp)
        tmp_path = Path(tmp.name)
    try:
        analysis = analyze_track(tmp_path, db=_db, max_duration_sec=120.0 if excerpt_only else None)
        peaks = generate_waveform_peaks(tmp_path, num_bars=96)
        payload = analysis.model_dump()
        payload["waveform_peaks"] = peaks
        return payload
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    finally:
        tmp_path.unlink(missing_ok=True)


@app.post("/api/library/scan")
def scan_folder(req: ScanRequest) -> dict[str, Any]:
    try:
        return scan_music_folder(req.folder_path, _db, max_files=req.max_files)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get("/api/library/missing")
def missing_files() -> list[dict[str, str]]:
    return detect_missing_files(_db)


@app.get("/api/recommendations/{track_id}")
def recommendations(track_id: str, top_k: int = 5) -> list[dict[str, Any]]:
    cur = _db.get_track(track_id)
    if cur is None:
        raise HTTPException(status_code=404, detail="Track not found")
    recs = recommend_next_tracks(cur, _db.list_tracks(), weights=_db.get_weights(), top_k=top_k)
    return [r.model_dump() for r in recs]


@app.post("/api/transitions/plan")
def transition_plan(req: TransitionRequest) -> dict[str, Any]:
    out_t = _db.get_track(req.outgoing_id)
    in_t = _db.get_track(req.incoming_id)
    if out_t is None or in_t is None:
        raise HTTPException(status_code=404, detail="Track not found")
    return plan_transition(out_t, in_t, style=req.style).model_dump()


@app.get("/api/transitions/styles")
def transition_styles() -> list[str]:
    return TRANSITION_STYLES


@app.post("/api/sets/create")
def build_set(req: SetRequest) -> dict[str, Any]:
    plan = create_dj_set(
        _db.list_tracks(),
        event_type=req.event_type,
        target_duration_min=req.target_duration_min,
        genres=req.genres,
        languages=req.languages,
        mood=req.mood,
        energy_target=req.energy_target,
        audience=req.audience,
        bpm_range=(req.bpm_min, req.bpm_max),
    )
    return plan.model_dump()


@app.post("/api/rekordbox/import")
async def rekordbox_import(file: UploadFile = File(...)) -> dict[str, Any]:
    with tempfile.NamedTemporaryFile(suffix=".xml", delete=False) as tmp:
        shutil.copyfileobj(file.file, tmp)
        tmp_path = Path(tmp.name)
    try:
        return _rb.import_library(tmp_path, _db).model_dump()
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    finally:
        tmp_path.unlink(missing_ok=True)


@app.post("/api/rekordbox/export")
def rekordbox_export(req: RekordboxExportRequest) -> dict[str, Any]:
    tids = _db.get_playlist(req.playlist_name)
    tracks = [t for tid in tids if (t := _db.get_track(tid)) is not None]
    return _rb.export_playlist(req.playlist_name, tracks, req.output_path, approve=req.approve)


@app.get("/api/academy/lessons")
def academy_lessons(level: str | None = None) -> dict[str, Any]:
    return {"lessons": get_lessons(level), "progress": _db.get_academy_progress()}


@app.get("/api/academy/practice")
def academy_practice(level: str = "beginner", topic: str = "") -> dict[str, Any]:
    return get_practice_exercise(level, topic)


@app.post("/api/academy/progress")
def academy_progress(req: QuizProgressRequest) -> dict[str, str]:
    _db.record_lesson_progress(req.module_id, req.level, req.completed, req.quiz_score)
    return {"status": "saved"}


@app.post("/api/practice/evaluate")
async def practice_evaluate(file: UploadFile = File(...)) -> dict[str, Any]:
    suffix = Path(file.filename or "mix.mp3").suffix or ".mp3"
    with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as tmp:
        shutil.copyfileobj(file.file, tmp)
        tmp_path = Path(tmp.name)
    try:
        return evaluate_practice_mix(tmp_path, db=_db).model_dump()
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    finally:
        tmp_path.unlink(missing_ok=True)


@app.get("/api/settings/weights")
def get_weights() -> dict[str, float]:
    return _db.get_weights().model_dump()


@app.post("/api/settings/weights")
def set_weights(weights: ScoringWeights) -> dict[str, Any]:
    norm = weights.normalized()
    _db.save_weights(norm)
    return norm.model_dump()


@app.get("/api/intelligence/nyk-research")
def nyk_research() -> dict[str, Any]:
    return {
        "works": get_nyk_research(_db),
        "style_profiles": STYLE_PROFILES,
        "performance_modes": PERFORMANCE_MODES,
    }


@app.post("/api/intelligence/performance-set")
def perf_set(mode_name: str = "Bollywood Sunset DJ", duration_min: float = 30.0) -> dict[str, Any]:
    return generate_performance_mode_set(_db, mode_name, duration_min=duration_min)


@app.post("/api/intelligence/feedback")
def intel_feedback(from_track_id: str, to_track_id: str, transition_style: str, rating: int, notes: str = "") -> dict[str, Any]:
    return record_feedback_and_learn(
        _db,
        from_track_id=from_track_id,
        to_track_id=to_track_id,
        transition_style=transition_style,
        rating=rating,
        notes=notes,
    )


@app.post("/api/intelligence/analyze-set-audio")
async def intel_analyze_set_audio(file: UploadFile = File(...)) -> dict[str, Any]:
    suffix = Path(file.filename or "mix.wav").suffix or ".wav"
    with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as tmp:
        shutil.copyfileobj(file.file, tmp)
        tmp_path = Path(tmp.name)
    try:
        timeline = analyze_dj_set_recording(tmp_path, db=_db)
        qc = evaluate_mix_quality_100(tmp_path)
        return {"timeline": timeline, "quality_control": qc}
    finally:
        tmp_path.unlink(missing_ok=True)


LOCAL_DASHBOARD_HTML = """<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>DJ MASTER PRO — Local 4GB RAM Studio</title>
<style>
  :root { --bg:#111317; --panel:#181b21; --border:#272c35; --text:#eef1f6; --muted:#9aa3b2; --accent:#00e5ff; --accent2:#ff5c39; }
  * { box-sizing:border-box; }
  body { margin:0; font-family:Inter,system-ui,sans-serif; background:var(--bg); color:var(--text); display:flex; min-height:100vh; }
  nav { width:230px; background:#0d0f12; border-right:1px solid var(--border); padding:18px 12px; display:flex; flex-direction:column; gap:6px; }
  nav h1 { font-size:15px; letter-spacing:.08em; color:var(--accent); margin:0 8px 14px; }
  nav button { background:transparent; border:0; color:var(--muted); text-align:left; padding:10px 12px; border-radius:8px; cursor:pointer; font-size:13px; }
  nav button.active, nav button:hover { background:var(--panel); color:var(--text); }
  main { flex:1; padding:24px; overflow:auto; }
  .card { background:var(--panel); border:1px solid var(--border); border-radius:12px; padding:18px; margin-bottom:16px; }
  .grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(220px,1fr)); gap:12px; }
  .btn { background:var(--accent); color:#091014; border:0; padding:9px 14px; border-radius:8px; font-weight:600; cursor:pointer; }
  input, select { background:#0f1115; border:1px solid var(--border); color:var(--text); padding:8px 10px; border-radius:8px; }
  pre { background:#0b0d10; padding:12px; border-radius:8px; overflow:auto; font-size:12px; color:#c8d2e0; }
  canvas { width:100%; height:90px; background:#0c0e12; border-radius:8px; }
  .hidden { display:none; }
</style>
</head>
<body>
<nav>
  <h1>DJ MASTER PRO</h1>
  <button class="active" onclick="showTab('home',this)">1. Home</button>
  <button onclick="showTab('library',this)">2. Music Library</button>
  <button onclick="showTab('analyzer',this)">3. Song Analyzer</button>
  <button onclick="showTab('recs',this)">4. Recommendations</button>
  <button onclick="showTab('transitions',this)">5. Transition Planner</button>
  <button onclick="showTab('sets',this)">6. DJ Set Builder</button>
  <button onclick="showTab('rekordbox',this)">7. Rekordbox XML</button>
  <button onclick="showTab('academy',this)">8. DJ Academy</button>
  <button onclick="showTab('evaluator',this)">9. Practice Evaluator</button>
  <button onclick="showTab('settings',this)">10. Settings</button>
</nav>
<main>
  <section id="tab-home" class="tab">
    <div class="card"><h2>Local 4 GB RAM DJ Intelligence Studio</h2><p id="health">Checking system...</p></div>
  </section>
  <section id="tab-library" class="tab hidden">
    <div class="card"><h3>Scan Music Folder</h3><input id="scan-path" placeholder="C:\\Music" style="width:65%" /> <button class="btn" onclick="scanFolder()">Scan</button><pre id="scan-out"></pre></div>
    <div class="card"><h3>Cached Tracks</h3><button class="btn" onclick="loadTracks()">Refresh</button><pre id="tracks-out"></pre></div>
  </section>
  <section id="tab-analyzer" class="tab hidden">
    <div class="card"><h3>Upload Audio (MP3/WAV/FLAC)</h3><input type="file" id="song-file" /> <button class="btn" onclick="uploadSong()">Analyze Track</button><canvas id="wf"></canvas><pre id="song-out"></pre></div>
  </section>
  <section id="tab-recs" class="tab hidden">
    <div class="card"><h3>Recommend Next Tracks</h3><input id="rec-id" placeholder="Track ID" /> <button class="btn" onclick="getRecs()">Find Next</button><pre id="rec-out"></pre></div>
  </section>
  <section id="tab-transitions" class="tab hidden">
    <div class="card"><h3>Transition Planner</h3><input id="t-out" placeholder="Outgoing Track ID" /> <input id="t-in" placeholder="Incoming Track ID" /> <button class="btn" onclick="planTrans()">Plan Mix</button><pre id="t-res"></pre></div>
  </section>
  <section id="tab-sets" class="tab hidden">
    <div class="card"><h3>7-Stage DJ Set Builder</h3><input id="set-event" value="Club Party" /> <input id="set-dur" type="number" value="45" /> <button class="btn" onclick="buildSet()">Generate Set</button><pre id="set-out"></pre></div>
  </section>
  <section id="tab-rekordbox" class="tab hidden">
    <div class="card"><h3>Import Rekordbox XML (Read-Only Safe)</h3><input type="file" id="rb-file" accept=".xml" /> <button class="btn" onclick="importRB()">Import XML</button><pre id="rb-out"></pre></div>
  </section>
  <section id="tab-academy" class="tab hidden">
    <div class="card"><h3>DJ Academy</h3><button class="btn" onclick="loadLessons()">Load Curriculum</button><pre id="acad-out"></pre></div>
  </section>
  <section id="tab-evaluator" class="tab hidden">
    <div class="card"><h3>Practice Mix Evaluator</h3><input type="file" id="mix-file" /> <button class="btn" onclick="evalMix()">Evaluate Recording</button><pre id="eval-out"></pre></div>
  </section>
  <section id="tab-settings" class="tab hidden">
    <div class="card"><h3>7-Factor Compatibility Weights</h3><button class="btn" onclick="loadWeights()">Load Weights</button><pre id="weights-out"></pre></div>
  </section>
</main>
<script>
function showTab(id, btn){
  document.querySelectorAll('.tab').forEach(el=>el.classList.add('hidden'));
  document.getElementById('tab-'+id).classList.remove('hidden');
  document.querySelectorAll('nav button').forEach(b=>b.classList.remove('active'));
  btn.classList.add('active');
}
fetch('/api/health').then(r=>r.json()).then(d=>{document.getElementById('health').textContent = JSON.stringify(d);});
async function loadTracks(){ const r=await fetch('/api/tracks'); document.getElementById('tracks-out').textContent=JSON.stringify(await r.json(),null,2); }
async function scanFolder(){ const r=await fetch('/api/library/scan',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({folder_path:document.getElementById('scan-path').value})}); document.getElementById('scan-out').textContent=JSON.stringify(await r.json(),null,2); }
async function uploadSong(){ const fd=new FormData(); fd.append('file',document.getElementById('song-file').files[0]); const r=await fetch('/api/analyze-upload',{method:'POST',body:fd}); const d=await r.json(); document.getElementById('song-out').textContent=JSON.stringify(d,null,2); const c=document.getElementById('wf'),ctx=c.getContext('2d'); ctx.clearRect(0,0,c.width,c.height); (d.waveform_peaks||[]).forEach((p,i)=>{const h=p*c.height; ctx.fillStyle='#00e5ff'; ctx.fillRect(i*(c.width/96),c.height-h,2,h);}); }
async function getRecs(){ const r=await fetch('/api/recommendations/'+document.getElementById('rec-id').value); document.getElementById('rec-out').textContent=JSON.stringify(await r.json(),null,2); }
async function planTrans(){ const r=await fetch('/api/transitions/plan',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({outgoing_id:document.getElementById('t-out').value,incoming_id:document.getElementById('t-in').value})}); document.getElementById('t-res').textContent=JSON.stringify(await r.json(),null,2); }
async function buildSet(){ const r=await fetch('/api/sets/create',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({event_type:document.getElementById('set-event').value,target_duration_min:+document.getElementById('set-dur').value})}); document.getElementById('set-out').textContent=JSON.stringify(await r.json(),null,2); }
async function importRB(){ const fd=new FormData(); fd.append('file',document.getElementById('rb-file').files[0]); const r=await fetch('/api/rekordbox/import',{method:'POST',body:fd}); document.getElementById('rb-out').textContent=JSON.stringify(await r.json(),null,2); }
async function loadLessons(){ const r=await fetch('/api/academy/lessons'); document.getElementById('acad-out').textContent=JSON.stringify(await r.json(),null,2); }
async function evalMix(){ const fd=new FormData(); fd.append('file',document.getElementById('mix-file').files[0]); const r=await fetch('/api/practice/evaluate',{method:'POST',body:fd}); document.getElementById('eval-out').textContent=JSON.stringify(await r.json(),null,2); }
async function loadWeights(){ const r=await fetch('/api/settings/weights'); document.getElementById('weights-out').textContent=JSON.stringify(await r.json(),null,2); }
</script>
</body>
</html>"""


@app.get("/", response_class=HTMLResponse)
def index() -> str:
    return LOCAL_DASHBOARD_HTML


def main() -> None:
    import uvicorn

    uvicorn.run(app, host="127.0.0.1", port=8765)


if __name__ == "__main__":
    main()
