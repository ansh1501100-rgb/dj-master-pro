"""Unified CLI implementing all 18 DJ MASTER PRO commands."""

from __future__ import annotations

import argparse
import json
from typing import Any

from .advanced_audio import plan_mashup
from .analyzer import analyze_track
from .database import DJDatabase
from .instructor import evaluate_practice_mix, get_lessons, get_practice_exercise
from .library import find_genre_bridge_tracks, scan_music_folder
from .music_theory import compatible_camelot_codes, to_camelot
from .recommender import recommend_next_tracks
from .rekordbox import RekordboxXMLAdapter
from .set_creator import analyse_set, create_dj_set
from .transitions import plan_transition


def _print_json(data: Any) -> None:
    print(json.dumps(data, indent=2, default=str))


def _resolve_track(db: DJDatabase, ref: str):
    t = db.find_track(ref)
    if t is not None:
        return t
    # Try analysing if it's a real file path
    from pathlib import Path

    p = Path(ref)
    if p.exists() and p.is_file():
        return analyze_track(p, db=db)
    raise SystemExit(f"Track '{ref}' not found in library and is not an existing audio file.")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="dj-master-pro", description="DJ MASTER PRO CLI")
    sub = parser.add_subparsers(dest="command", required=True)

    p_an = sub.add_parser("analyse-song")
    p_an.add_argument("audio_path")
    p_an.add_argument("--full", action="store_true", help="Analyse full track instead of 180s RAM-safe excerpt")

    p_next = sub.add_parser("find-next-song")
    p_next.add_argument("track")
    p_next.add_argument("--top", type=int, default=5)

    p_set = sub.add_parser("create-dj-set")
    p_set.add_argument("--event", default="Club Party")
    p_set.add_argument("--duration", type=float, default=45.0)
    p_set.add_argument("--genre", action="append", default=[])
    p_set.add_argument("--language", action="append", default=[])
    p_set.add_argument("--mood", default="Energetic")
    p_set.add_argument("--energy", type=float, default=7.5)
    p_set.add_argument("--audience", default="Mixed Dancefloor")
    p_set.add_argument("--bpm-min", type=float, default=85.0)
    p_set.add_argument("--bpm-max", type=float, default=145.0)

    p_mix = sub.add_parser("mix-plan")
    p_mix.add_argument("outgoing")
    p_mix.add_argument("incoming")
    p_mix.add_argument("--style", default="auto")

    p_harm = sub.add_parser("harmonic-mix")
    p_harm.add_argument("key_or_track")

    p_find = sub.add_parser("find-songs")
    p_find.add_argument("--bpm-min", type=float)
    p_find.add_argument("--bpm-max", type=float)
    p_find.add_argument("--key")
    p_find.add_argument("--genre")
    p_find.add_argument("--mood")
    p_find.add_argument("--language")

    p_mash = sub.add_parser("create-mashup")
    p_mash.add_argument("track_a")
    p_mash.add_argument("track_b")

    p_learn = sub.add_parser("learn-dj")
    p_learn.add_argument("--level", default="beginner")

    p_prac = sub.add_parser("dj-practice")
    p_prac.add_argument("--level", default="beginner")
    p_prac.add_argument("--topic", default="")

    p_eval = sub.add_parser("evaluate-mix")
    p_eval.add_argument("recording_path")

    p_org = sub.add_parser("organise-library")
    p_org.add_argument("folder_path")
    p_org.add_argument("--limit", type=int, default=50)

    p_rb_in = sub.add_parser("rekordbox-import")
    p_rb_in.add_argument("xml_path")
    p_rb_in.add_argument("--analyse-missing", action="store_true")

    p_rb_out = sub.add_parser("rekordbox-export")
    p_rb_out.add_argument("playlist_name")
    p_rb_out.add_argument("--out", required=True)
    p_rb_out.add_argument("--approve", action="store_true")

    p_cues = sub.add_parser("suggest-cues")
    p_cues.add_argument("track")

    p_gb = sub.add_parser("genre-blend")
    p_gb.add_argument("from_genre")
    p_gb.add_argument("to_genre")

    p_ev = sub.add_parser("event-dj")
    p_ev.add_argument("--event", default="House Party")
    p_ev.add_argument("--duration", type=float, default=60.0)

    p_aset = sub.add_parser("analyse-set")
    p_aset.add_argument("playlist_name")

    p_disc = sub.add_parser("music-discovery")
    p_disc.add_argument("--query", required=True)
    p_disc.add_argument("--limit", type=int, default=5)

    args = parser.parse_args(argv)
    db = DJDatabase()

    if args.command == "analyse-song":
        res = analyze_track(args.audio_path, db=db, max_duration_sec=None if args.full else 180.0)
        _print_json(res.model_dump())
    elif args.command == "find-next-song":
        cur = _resolve_track(db, args.track)
        recs = recommend_next_tracks(cur, db.list_tracks(), weights=db.get_weights(), top_k=args.top)
        _print_json([r.model_dump() for r in recs])
    elif args.command == "create-dj-set":
        plan = create_dj_set(
            db.list_tracks(),
            event_type=args.event,
            target_duration_min=args.duration,
            genres=args.genre,
            languages=args.language,
            mood=args.mood,
            energy_target=args.energy,
            audience=args.audience,
            bpm_range=(args.bpm_min, args.bpm_max),
        )
        _print_json(plan.model_dump())
    elif args.command == "mix-plan":
        out_t = _resolve_track(db, args.outgoing)
        in_t = _resolve_track(db, args.incoming)
        _print_json(plan_transition(out_t, in_t, style=args.style).model_dump())
    elif args.command == "harmonic-mix":
        code = to_camelot(args.key_or_track)
        if code == "Unknown":
            trk = _resolve_track(db, args.key_or_track)
            code = trk.camelot_key
        compat = compatible_camelot_codes(code)
        flat = [c for grp in compat.values() for c in grp]
        matches = [t.model_dump(include={"track_id", "title", "artist", "bpm", "camelot_key"}) for t in db.list_tracks() if t.camelot_key in flat]
        _print_json({"camelot": code, "compatible_keys": compat, "library_matches": matches})
    elif args.command == "find-songs":
        tracks = db.list_tracks(
            bpm_min=args.bpm_min,
            bpm_max=args.bpm_max,
            camelot_key=to_camelot(args.key) if args.key else None,
            genre=args.genre,
            mood=args.mood,
            language=args.language,
        )
        _print_json([t.model_dump(include={"track_id", "title", "artist", "bpm", "camelot_key", "genre", "energy_level"}) for t in tracks])
    elif args.command == "create-mashup":
        ta = _resolve_track(db, args.track_a)
        tb = _resolve_track(db, args.track_b)
        _print_json(plan_mashup(ta, tb))
    elif args.command == "learn-dj":
        _print_json(get_lessons(args.level))
    elif args.command == "dj-practice":
        _print_json(get_practice_exercise(args.level, args.topic))
    elif args.command == "evaluate-mix":
        _print_json(evaluate_practice_mix(args.recording_path, db=db).model_dump())
    elif args.command == "organise-library":
        _print_json(scan_music_folder(args.folder_path, db, max_files=args.limit))
    elif args.command == "rekordbox-import":
        adapter = RekordboxXMLAdapter()
        _print_json(adapter.import_library(args.xml_path, db, analyse_missing=args.analyse_missing).model_dump())
    elif args.command == "rekordbox-export":
        tids = db.get_playlist(args.playlist_name)
        tracks = [t for tid in tids if (t := db.get_track(tid)) is not None]
        adapter = RekordboxXMLAdapter()
        _print_json(adapter.export_playlist(args.playlist_name, tracks, args.out, approve=args.approve))
    elif args.command == "suggest-cues":
        trk = _resolve_track(db, args.track)
        _print_json({"track": trk.title, "viral_hook_sec": trk.viral_hook_sec, "cues": [c.model_dump() for c in trk.mixing_cues], "sections": [s.model_dump() for s in trk.sections]})
    elif args.command == "genre-blend":
        bridges = find_genre_bridge_tracks(db.list_tracks(), args.from_genre, args.to_genre)
        _print_json({"from": args.from_genre, "to": args.to_genre, "strategy": "Use HPF sweep or 1/2-beat Echo-Out across bridge tracks", "bridge_tracks": [b.title for b in bridges]})
    elif args.command == "event-dj":
        plan = create_dj_set(db.list_tracks(), event_type=args.event, target_duration_min=args.duration)
        _print_json(plan.model_dump())
    elif args.command == "analyse-set":
        tids = db.get_playlist(args.playlist_name)
        tracks = [t for tid in tids if (t := db.get_track(tid)) is not None]
        _print_json(analyse_set(tracks))
    elif args.command == "music-discovery":
        import urllib.parse, urllib.request
        url = f"https://itunes.apple.com/search?term={urllib.parse.quote(args.query)}&media=music&limit={args.limit}"
        data = json.loads(urllib.request.urlopen(url, timeout=10).read().decode())
        results = [{"title": r.get("trackName"), "artist": r.get("artistName"), "genre": r.get("primaryGenreName"), "preview_url": r.get("previewUrl")} for r in data.get("results", [])]
        _print_json(results)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
