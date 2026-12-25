"""Modular DJ Software Integration with Safe Rekordbox XML Support.

Safety rules enforced by design:
- Never opens or modifies Rekordbox's internal database.
- Never overwrites an existing XML file without creating a timestamped backup.
- Never invents missing file paths.
- Preserves existing <TEMPO> (beat grids) and <POSITION_MARK> (cues) nodes.
- Reports unsupported XML attributes/tags transparently.
- Requires explicit approval before writing exported XML.
"""

from __future__ import annotations

import shutil
import xml.etree.ElementTree as ET
from abc import ABC, abstractmethod
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from urllib.parse import quote, unquote, urlparse

from pydantic import BaseModel, Field

from .analyzer import analyze_track
from .database import DJDatabase
from .models import TrackAnalysis
from .music_theory import camelot_compatibility, effective_bpm_ratio, normalize_key_name, to_camelot
from .recommender import score_pair

KNOWN_TRACK_ATTRS = {
    "TrackID",
    "Name",
    "Artist",
    "Composer",
    "Album",
    "Grouping",
    "Genre",
    "Kind",
    "Size",
    "TotalTime",
    "DiscNumber",
    "TrackNumber",
    "Year",
    "AverageBpm",
    "DateAdded",
    "BitRate",
    "SampleRate",
    "Comments",
    "PlayCount",
    "Rating",
    "Location",
    "Remixer",
    "Tonality",
    "Label",
    "Mix",
}


class RekordboxTrackEntry(BaseModel):
    """Parsed Rekordbox XML <TRACK> entry preserving raw cues & tempo grids."""

    track_id: str
    name: str
    artist: str = "Unknown Artist"
    album: str = ""
    genre: str = "Unknown"
    total_time_sec: float = 0.0
    average_bpm: float = 0.0
    tonality: str = "Unknown"
    camelot_key: str = "Unknown"
    location_uri: str = ""
    local_path: str = ""
    file_exists: bool = False
    tempo_nodes: list[dict[str, str]] = Field(default_factory=list)
    position_marks: list[dict[str, str]] = Field(default_factory=list)
    extra_attrs: dict[str, str] = Field(default_factory=dict)


class RekordboxImportSummary(BaseModel):
    """Result of safely importing a Rekordbox XML file."""

    xml_path: str
    product_name: str = ""
    product_version: str = ""
    tracks: list[RekordboxTrackEntry] = Field(default_factory=list)
    playlists: dict[str, list[str]] = Field(default_factory=dict)
    missing_files: list[str] = Field(default_factory=list)
    unsupported_fields: list[str] = Field(default_factory=list)
    matched_to_library: int = 0
    newly_analysed: int = 0


class DJSoftwareAdapter(ABC):
    """Abstract adapter so additional DJ software (Serato, Traktor, VirtualDJ) can be added cleanly."""

    @abstractmethod
    def import_library(self, source_path: Path, db: DJDatabase, analyse_missing: bool = False) -> Any:
        ...

    @abstractmethod
    def export_playlist(
        self,
        playlist_name: str,
        tracks: list[TrackAnalysis],
        output_path: Path,
        *,
        approve: bool = False,
    ) -> dict[str, Any]:
        ...


def uri_to_local_path(location_uri: str) -> str:
    """Convert Rekordbox 'file://localhost/C:/...' URI to a local Windows/POSIX path."""
    if not location_uri:
        return ""
    parsed = urlparse(location_uri)
    if parsed.scheme != "file":
        return ""
    raw_path = unquote(parsed.path)
    # Windows paths in file://localhost/C:/Music/song.mp3 start with '/C:/'
    if len(raw_path) >= 3 and raw_path[0] == "/" and raw_path[2] == ":":
        raw_path = raw_path[1:]
    return raw_path


def local_path_to_uri(local_path: str | Path) -> str:
    """Convert a real local path to Rekordbox 'file://localhost/...' URI without inventing paths."""
    p = Path(local_path)
    posix = p.as_posix()
    if not posix.startswith("/"):
        posix = "/" + posix
    encoded = quote(posix, safe="/:")
    return f"file://localhost{encoded}"


class RekordboxXMLAdapter(DJSoftwareAdapter):
    """Safe read/write adapter for Rekordbox XML exports."""

    def import_library(
        self,
        source_path: Path | str,
        db: DJDatabase,
        analyse_missing: bool = False,
        max_analyze: int = 10,
    ) -> RekordboxImportSummary:
        xml_path = Path(source_path).resolve()
        if not xml_path.exists():
            raise FileNotFoundError(f"Rekordbox XML not found: {xml_path}")

        tree = ET.parse(str(xml_path))
        root = tree.getroot()
        if root.tag != "DJ_PLAYLISTS":
            raise ValueError(f"Invalid Rekordbox XML root tag '{root.tag}'; expected 'DJ_PLAYLISTS'.")

        product = root.find("PRODUCT")
        summary = RekordboxImportSummary(
            xml_path=str(xml_path),
            product_name=product.attrib.get("Name", "") if product is not None else "",
            product_version=product.attrib.get("Version", "") if product is not None else "",
        )

        unsupported: set[str] = set()
        collection = root.find("COLLECTION")
        analysed_count = 0

        if collection is not None:
            for trk_el in collection.findall("TRACK"):
                attrs = dict(trk_el.attrib)
                for k in attrs:
                    if k not in KNOWN_TRACK_ATTRS:
                        unsupported.add(f"TRACK@{k}")

                loc_uri = attrs.get("Location", "")
                local_path = uri_to_local_path(loc_uri)
                exists = bool(local_path and Path(local_path).exists())
                if local_path and not exists:
                    summary.missing_files.append(local_path)

                tempos: list[dict[str, str]] = []
                marks: list[dict[str, str]] = []
                for child in trk_el:
                    if child.tag == "TEMPO":
                        tempos.append(dict(child.attrib))
                    elif child.tag == "POSITION_MARK":
                        marks.append(dict(child.attrib))
                    else:
                        unsupported.add(f"TRACK/{child.tag}")

                raw_key = attrs.get("Tonality", "Unknown")
                camelot = to_camelot(raw_key)
                norm_key = normalize_key_name(raw_key)
                bpm_val = float(attrs.get("AverageBpm", 0.0) or 0.0)
                dur_val = float(attrs.get("TotalTime", 0.0) or 0.0)

                entry = RekordboxTrackEntry(
                    track_id=attrs.get("TrackID", ""),
                    name=attrs.get("Name", "Untitled"),
                    artist=attrs.get("Artist", "Unknown Artist"),
                    album=attrs.get("Album", ""),
                    genre=attrs.get("Genre", "Unknown"),
                    total_time_sec=dur_val,
                    average_bpm=bpm_val,
                    tonality=norm_key if norm_key != "Unknown" else raw_key,
                    camelot_key=camelot,
                    location_uri=loc_uri,
                    local_path=local_path,
                    file_exists=exists,
                    tempo_nodes=tempos,
                    position_marks=marks,
                    extra_attrs={k: v for k, v in attrs.items() if k not in KNOWN_TRACK_ATTRS},
                )
                summary.tracks.append(entry)

                # Match to existing DB or optionally analyse real existing files
                matched = db.get_track_by_path(local_path) if local_path else None
                if matched is not None:
                    summary.matched_to_library += 1
                elif analyse_missing and exists and analysed_count < max_analyze:
                    try:
                        analyze_track(local_path, db=db)
                        analysed_count += 1
                        summary.matched_to_library += 1
                    except Exception:
                        pass
                elif local_path:
                    # Store lightweight metadata-only entry keyed by Rekordbox TrackID without inventing audio features
                    rb_id = f"rb_{entry.track_id}"
                    if db.get_track(rb_id) is None:
                        db.save_track(
                            TrackAnalysis(
                                track_id=rb_id,
                                file_path=local_path,
                                title=entry.name,
                                artist=entry.artist,
                                album=entry.album,
                                genre=entry.genre,
                                duration_sec=dur_val,
                                bpm=bpm_val,
                                bpm_confidence=0.8 if bpm_val > 0 else 0.0,
                                musical_key=entry.tonality,
                                camelot_key=camelot,
                                key_confidence=0.75 if camelot != "Unknown" else 0.0,
                                analysis_mode="metadata_only",
                                warnings=["Imported from Rekordbox XML metadata only (audio waveform not yet analysed)."],
                            )
                        )

        # Parse playlists recursively
        playlists_el = root.find("PLAYLISTS")
        if playlists_el is not None:
            for node in playlists_el.iter("NODE"):
                if node.attrib.get("Type") == "1":
                    pname = node.attrib.get("Name", "Unnamed Playlist")
                    keys = [t.attrib.get("Key", "") for t in node.findall("TRACK") if t.attrib.get("Key")]
                    summary.playlists[pname] = keys
                    db.save_playlist(pname, [f"rb_{k}" for k in keys], source="rekordbox_xml")

        summary.newly_analysed = analysed_count
        summary.unsupported_fields = sorted(unsupported)
        return summary

    def recommend_playlist_improvements(
        self, playlist_tracks: list[TrackAnalysis]
    ) -> dict[str, Any]:
        """Audit playlist order for BPM jumps, harmonic clashes, and suggest improved ordering."""
        if len(playlist_tracks) < 2:
            return {"issues": [], "suggested_order": [t.track_id for t in playlist_tracks], "notes": ["Need >=2 tracks."]}

        issues: list[str] = []
        for i in range(len(playlist_tracks) - 1):
            a, b = playlist_tracks[i], playlist_tracks[i + 1]
            _, pct, _ = effective_bpm_ratio(a.bpm, b.bpm)
            h_score, h_note = camelot_compatibility(a.camelot_key, b.camelot_key)
            if pct > 8.0:
                issues.append(f"Track {i+1}->{i+2} ({a.title} -> {b.title}): large BPM jump ({a.bpm:.1f} -> {b.bpm:.1f}).")
            if h_score < 55.0:
                issues.append(f"Track {i+1}->{i+2} ({a.title} -> {b.title}): {h_note}.")

        # Reorder greedily starting from lowest-energy track for smooth arc
        remaining = list(playlist_tracks)
        remaining.sort(key=lambda t: (t.energy_level, t.bpm))
        ordered = [remaining.pop(0)]
        while remaining:
            cur = ordered[-1]
            best = max(remaining, key=lambda cand: score_pair(cur, cand).compatibility_score)
            ordered.append(best)
            remaining.remove(best)

        return {
            "current_issue_count": len(issues),
            "issues": issues,
            "suggested_order": [t.track_id for t in ordered],
            "suggested_titles": [f"{t.artist} - {t.title} ({t.bpm:.1f} BPM, {t.camelot_key})" for t in ordered],
        }

    def export_playlist(
        self,
        playlist_name: str,
        tracks: list[TrackAnalysis],
        output_path: Path | str,
        *,
        approve: bool = False,
        preserved_entries: dict[str, RekordboxTrackEntry] | None = None,
    ) -> dict[str, Any]:
        """Generate & validate Rekordbox XML with mandatory backup and explicit approval gate."""
        out = Path(output_path).resolve()
        preview = {
            "playlist_name": playlist_name,
            "track_count": len(tracks),
            "output_path": str(out),
            "tracks": [f"{t.artist} - {t.title} ({t.bpm:.1f} BPM, {t.camelot_key})" for t in tracks],
        }
        if not approve:
            return {
                "exported": False,
                "requires_approval": True,
                "message": "Explicit user approval required before exporting Rekordbox XML (pass approve=True / --approve).",
                "preview": preview,
            }

        backup_path: str | None = None
        if out.exists():
            ts = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
            bak = out.with_name(f"{out.stem}.bak.{ts}{out.suffix}")
            shutil.copy2(out, bak)
            backup_path = str(bak)

        root = ET.Element("DJ_PLAYLISTS", {"Version": "1.0.0"})
        ET.SubElement(
            root,
            "PRODUCT",
            {"Name": "rekordbox", "Version": "6.8.0", "Company": "AlphaTheta"},
        )
        collection = ET.SubElement(root, "COLLECTION", {"Entries": str(len(tracks))})

        rb_keys: list[str] = []
        for idx, t in enumerate(tracks, start=1):
            rb_id = t.track_id.replace("rb_", "") if t.track_id.startswith("rb_") else str(idx)
            rb_keys.append(rb_id)
            attrs = {
                "TrackID": rb_id,
                "Name": t.title,
                "Artist": t.artist,
                "Album": t.album,
                "Genre": t.genre,
                "TotalTime": str(int(round(t.duration_sec))),
                "AverageBpm": f"{t.bpm:.2f}",
                "Tonality": t.camelot_key if t.camelot_key != "Unknown" else "",
            }
            if t.file_path:
                attrs["Location"] = local_path_to_uri(t.file_path)

            trk_el = ET.SubElement(collection, "TRACK", attrs)

            # Preserve existing beat grid & cues if provided, else emit measured grid/cues
            prev = (preserved_entries or {}).get(rb_id)
            if prev and prev.tempo_nodes:
                for tempo in prev.tempo_nodes:
                    ET.SubElement(trk_el, "TEMPO", tempo)
            elif t.bpm > 0 and t.downbeats_sec:
                ET.SubElement(
                    trk_el,
                    "TEMPO",
                    {
                        "Inizio": f"{t.downbeats_sec[0]:.3f}",
                        "Bpm": f"{t.bpm:.2f}",
                        "Metro": t.time_signature or "4/4",
                        "Battito": "1",
                    },
                )

            if prev and prev.position_marks:
                for mark in prev.position_marks:
                    ET.SubElement(trk_el, "POSITION_MARK", mark)
            else:
                for c_idx, cue in enumerate(t.mixing_cues[:8]):
                    ET.SubElement(
                        trk_el,
                        "POSITION_MARK",
                        {
                            "Name": cue.name,
                            "Type": "0",
                            "Start": f"{cue.time_sec:.3f}",
                            "Num": str(c_idx),
                        },
                    )

        playlists_el = ET.SubElement(root, "PLAYLISTS")
        root_node = ET.SubElement(playlists_el, "NODE", {"Type": "0", "Name": "ROOT", "Count": "1"})
        pl_node = ET.SubElement(
            root_node,
            "NODE",
            {"Name": playlist_name, "Type": "1", "KeyType": "0", "Entries": str(len(rb_keys))},
        )
        for k in rb_keys:
            ET.SubElement(pl_node, "TRACK", {"Key": k})

        tree = ET.ElementTree(root)
        ET.indent(tree, space="  ")
        out.parent.mkdir(parents=True, exist_ok=True)
        tree.write(str(out), encoding="utf-8", xml_declaration=True)

        validation = validate_rekordbox_xml(out)
        return {
            "exported": validation["valid"],
            "requires_approval": False,
            "output_path": str(out),
            "backup_path": backup_path,
            "validation": validation,
            "import_instructions": (
                "Open Rekordbox -> Preferences -> Advanced -> Database -> rekordbox xml -> "
                f"select '{out}', then import '{playlist_name}' from the rekordbox xml sidebar."
            ),
        }


def validate_rekordbox_xml(xml_path: Path | str) -> dict[str, Any]:
    """Validate structural integrity of an exported Rekordbox XML file."""
    p = Path(xml_path)
    errors: list[str] = []
    if not p.exists():
        return {"valid": False, "errors": [f"File does not exist: {p}"]}
    try:
        tree = ET.parse(str(p))
        root = tree.getroot()
    except ET.ParseError as exc:
        return {"valid": False, "errors": [f"XML parse error: {exc}"]}

    if root.tag != "DJ_PLAYLISTS":
        errors.append(f"Root tag must be DJ_PLAYLISTS, found {root.tag}")
    collection = root.find("COLLECTION")
    if collection is None:
        errors.append("Missing <COLLECTION> element")
        track_ids: set[str] = set()
    else:
        tracks = collection.findall("TRACK")
        track_ids = set()
        for t in tracks:
            tid = t.attrib.get("TrackID")
            if not tid:
                errors.append("TRACK missing TrackID attribute")
            elif tid in track_ids:
                errors.append(f"Duplicate TrackID: {tid}")
            else:
                track_ids.add(tid)

    playlists = root.find("PLAYLISTS")
    if playlists is None:
        errors.append("Missing <PLAYLISTS> element")
    else:
        for node in playlists.iter("NODE"):
            if node.attrib.get("Type") == "1":
                for t_ref in node.findall("TRACK"):
                    k = t_ref.attrib.get("Key", "")
                    if k not in track_ids:
                        errors.append(f"Playlist '{node.attrib.get('Name')}' references missing TrackID '{k}'")

    return {"valid": len(errors) == 0, "errors": errors, "track_count": len(track_ids)}
