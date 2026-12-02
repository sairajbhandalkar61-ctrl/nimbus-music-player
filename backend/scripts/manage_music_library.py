"""
Admin Music Management & Commercial Licensing Compliance Toolkit for Nimbus Music Player.

Enforces strict rights verification for bundled (`nimbus_builtin`) tracks:
- Blocks any track missing explicit licence fields, verification evidence, or commercial permissions.
- Rejects/quarantines CC BY-NC / NC-SA / NC-ND / unknown licences from entering catalog.json.
- Validates real audio readability, codec health, and >30s duration via `mutagen`.
- Detects duplicate track_ids and duplicate SHA-256 audio hashes.
- Deterministically rebuilds `frontend/public/music/catalog.json` and `frontend/public/music/LICENSES.md`.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import sys
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

import mutagen

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
PUBLIC_MUSIC_DIR = os.path.join(REPO_ROOT, "frontend", "public", "music")
TRACKS_DIR = os.path.join(PUBLIC_MUSIC_DIR, "tracks")
ARTWORK_DIR = os.path.join(PUBLIC_MUSIC_DIR, "artwork")
MANIFEST_PATH = os.path.join(PUBLIC_MUSIC_DIR, "license-manifest.json")
CATALOG_PATH = os.path.join(PUBLIC_MUSIC_DIR, "catalog.json")
LICENSES_MD_PATH = os.path.join(PUBLIC_MUSIC_DIR, "LICENSES.md")

MIN_FULL_DURATION_SEC = 30.0

ALLOWED_GENRES = [
    "Indian",
    "World",
    "Pop",
    "Rock",
    "Hip-Hop",
    "Electronic",
    "Lo-Fi",
    "Chill",
    "Jazz",
    "Classical",
    "Acoustic",
    "Indie",
    "R&B",
    "Ambient",
    "Instrumental",
    "Dance",
    "Alternative",
]

ALLOWED_MOODS = [
    "Happy",
    "Sad",
    "Relaxed",
    "Focus",
    "Energetic",
    "Romantic",
    "Workout",
    "Night Drive",
    "Study",
    "Party",
]

REQUIRED_LICENSE_FIELDS = [
    "track_id",
    "title",
    "artist",
    "original_audio_url",
    "downloaded_filename",
    "copyright_owner",
    "sound_recording_rights",
    "composition_rights",
    "licence_name",
    "licence_url",
    "commercial_use",
    "redistribution_allowed",
    "app_bundling_allowed",
    "offline_allowed",
    "attribution_required",
    "attribution_text",
    "territory_restrictions",
    "verification_status",
    "verification_evidence",
]

_FORBIDDEN_LICENSE_PATTERNS = (
    "noncommercial",
    "non-commercial",
    "by-nc",
    "nc-sa",
    "nc-nd",
    "all rights reserved",
    "unknown",
    "youtube",
    "unverified",
)


def ensure_music_dirs(music_dir: str = PUBLIC_MUSIC_DIR) -> None:
    os.makedirs(os.path.join(music_dir, "tracks"), exist_ok=True)
    os.makedirs(os.path.join(music_dir, "artwork"), exist_ok=True)


def compute_sha256(filepath: str) -> str:
    h = hashlib.sha256()
    with open(filepath, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def inspect_audio_file(filepath: str) -> Dict[str, Any]:
    """Validate audio readability and extract exact duration, bitrate, and format using mutagen."""
    if not os.path.isfile(filepath):
        return {"valid": False, "error": "missing_file", "duration_ms": 0, "size_bytes": 0}
    size_bytes = os.path.getsize(filepath)
    if size_bytes < 4096:
        return {"valid": False, "error": "file_too_small_or_empty", "duration_ms": 0, "size_bytes": size_bytes}

    try:
        audio = mutagen.File(filepath)
    except Exception as exc:
        return {"valid": False, "error": f"mutagen_decode_error: {exc}", "duration_ms": 0, "size_bytes": size_bytes}

    if audio is None or not getattr(audio, "info", None):
        return {"valid": False, "error": "unrecognized_audio_stream", "duration_ms": 0, "size_bytes": size_bytes}

    length_sec = float(getattr(audio.info, "length", 0.0) or 0.0)
    if length_sec <= MIN_FULL_DURATION_SEC:
        return {
            "valid": False,
            "error": f"duration_not_full_length ({length_sec:.1f}s <= {MIN_FULL_DURATION_SEC}s)",
            "duration_ms": int(round(length_sec * 1000)),
            "size_bytes": size_bytes,
        }

    return {
        "valid": True,
        "error": None,
        "duration_ms": int(round(length_sec * 1000)),
        "duration_sec": round(length_sec, 2),
        "bitrate": int(getattr(audio.info, "bitrate", 0) or 0),
        "size_bytes": size_bytes,
        "sha256": compute_sha256(filepath),
    }


def is_licence_commercially_eligible(record: Dict[str, Any]) -> Tuple[bool, List[str]]:
    """
    Strictly evaluate whether a licence manifest record qualifies for commercial bundle distribution.
    Never treats missing/unknown values as permission.
    """
    reasons: List[str] = []

    for field in REQUIRED_LICENSE_FIELDS:
        val = record.get(field)
        if val is None or (isinstance(val, str) and not val.strip()):
            reasons.append(f"missing_required_field:{field}")

    for bool_field in ("commercial_use", "redistribution_allowed", "app_bundling_allowed", "offline_allowed"):
        if record.get(bool_field) is not True:
            reasons.append(f"permission_denied:{bool_field}")

    if record.get("attribution_required") is True and not str(record.get("attribution_text") or "").strip():
        reasons.append("missing_attribution_text")

    lic_blob = " ".join(
        [
            str(record.get("licence_name") or ""),
            str(record.get("licence_url") or ""),
            str(record.get("sound_recording_rights") or ""),
            str(record.get("composition_rights") or ""),
        ]
    ).lower()

    for bad in _FORBIDDEN_LICENSE_PATTERNS:
        if bad in lic_blob:
            reasons.append(f"forbidden_licence_term:{bad}")

    expiry = str(record.get("licence_expiry") or "").strip()
    if expiry and expiry.lower() not in ("none", "perpetual", "null"):
        try:
            exp_dt = datetime.fromisoformat(expiry.replace("Z", "+00:00"))
            if exp_dt.tzinfo is None:
                exp_dt = exp_dt.replace(tzinfo=timezone.utc)
            if exp_dt < datetime.now(timezone.utc):
                reasons.append(f"licence_expired:{expiry}")
        except ValueError:
            reasons.append(f"invalid_licence_expiry:{expiry}")

    status = str(record.get("verification_status") or "").strip().lower()
    if status != "verified":
        reasons.append(f"verification_status_not_verified:{status or 'missing'}")

    return len(reasons) == 0, reasons


def normalize_genre(raw: str) -> str:
    clean = (raw or "").strip().lower()
    mapping = {
        "electronica": "Electronic",
        "electronic": "Electronic",
        "edm": "Dance",
        "disco": "Dance",
        "dance": "Dance",
        "ambient": "Ambient",
        "classical": "Classical",
        "soundtrack": "Instrumental",
        "instrumental": "Instrumental",
        "contemporary": "Chill",
        "chill": "Chill",
        "lo-fi": "Lo-Fi",
        "lofi": "Lo-Fi",
        "jazz": "Jazz",
        "blues": "Jazz",
        "rock": "Rock",
        "pop": "Pop",
        "hip-hop": "Hip-Hop",
        "urban": "Hip-Hop",
        "rap": "Hip-Hop",
        "funk": "R&B",
        "r&b": "R&B",
        "soul": "R&B",
        "acoustic": "Acoustic",
        "folk": "Acoustic",
        "indie": "Indie",
        "alternative": "Alternative",
        "modern": "Alternative",
        "reggae": "Chill",
        "latin": "Pop",
        "african": "World",
        "world": "World",
        "indian": "Indian",
        "hindustani": "Indian",
        "sitar": "Indian",
        "tabla": "Indian",
        "bollywood": "Indian",
        "carnatic": "Indian",
    }
    if clean in mapping:
        return mapping[clean]
    for g in ALLOWED_GENRES:
        if g.lower() == clean:
            return g
    return "Instrumental"


def normalize_mood(raw: str) -> str:
    clean = (raw or "").strip().lower()
    mapping = {
        "happy": "Happy",
        "bright": "Happy",
        "bouncy": "Happy",
        "sad": "Sad",
        "somber": "Sad",
        "melancholic": "Sad",
        "relaxed": "Relaxed",
        "calming": "Relaxed",
        "chill": "Relaxed",
        "focus": "Focus",
        "mysterious": "Focus",
        "energetic": "Energetic",
        "action": "Energetic",
        "driving": "Energetic",
        "romantic": "Romantic",
        "workout": "Workout",
        "night drive": "Night Drive",
        "grooving": "Night Drive",
        "study": "Study",
        "party": "Party",
    }
    if clean in mapping:
        return mapping[clean]
    for m in ALLOWED_MOODS:
        if m.lower() == clean:
            return m
    return "Focus"


def load_manifest(manifest_path: str = MANIFEST_PATH) -> Dict[str, Any]:
    if not os.path.isfile(manifest_path):
        return {
            "schema_version": "1.0",
            "generated_at": datetime.now(timezone.utc).isoformat(),
            "policy": "Zero non-commercial (NC), zero unverified records; commercial sound recording and composition rights required.",
            "tracks": [],
        }
    with open(manifest_path, "r", encoding="utf-8") as f:
        data = json.load(f)
    if isinstance(data, list):
        return {"schema_version": "1.0", "tracks": data}
    if not isinstance(data, dict):
        return {"schema_version": "1.0", "tracks": []}
    data.setdefault("tracks", [])
    return data


def save_manifest(manifest: Dict[str, Any], manifest_path: str = MANIFEST_PATH) -> None:
    os.makedirs(os.path.dirname(manifest_path), exist_ok=True)
    manifest["generated_at"] = datetime.now(timezone.utc).isoformat()
    with open(manifest_path, "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2, ensure_ascii=False)


def audit_and_rebuild(
    music_dir: str = PUBLIC_MUSIC_DIR,
    write_outputs: bool = True,
) -> Dict[str, Any]:
    """
    Audit all records in license-manifest.json against real audio & artwork files on disk,
    quarantine non-compliant entries, and optionally rebuild catalog.json & LICENSES.md.
    """
    ensure_music_dirs(music_dir)
    manifest_path = os.path.join(music_dir, "license-manifest.json")
    catalog_path = os.path.join(music_dir, "catalog.json")
    licenses_md_path = os.path.join(music_dir, "LICENSES.md")

    manifest = load_manifest(manifest_path)
    records: List[Dict[str, Any]] = manifest.get("tracks", [])

    seen_ids = set()
    seen_hashes: Dict[str, str] = {}
    duplicate_ids: List[str] = []
    duplicate_hashes: List[Tuple[str, str]] = []
    missing_audio: List[str] = []
    invalid_audio: List[Dict[str, Any]] = []
    missing_artwork: List[str] = []
    quarantined: List[Dict[str, Any]] = []
    verified_catalog: List[Dict[str, Any]] = []
    verified_manifest_records: List[Dict[str, Any]] = []
    total_size_bytes = 0

    for rec in records:
        tid = str(rec.get("track_id") or "").strip()
        if not tid:
            quarantined.append({"track_id": "<empty>", "reasons": ["missing_track_id"]})
            continue

        if tid in seen_ids:
            duplicate_ids.append(tid)
            quarantined.append({"track_id": tid, "reasons": ["duplicate_track_id"]})
            continue
        seen_ids.add(tid)

        eligible, lic_reasons = is_licence_commercially_eligible(rec)

        filename = str(rec.get("downloaded_filename") or "").strip()
        audio_path = os.path.join(music_dir, "tracks", os.path.basename(filename)) if filename else ""
        if not audio_path or not os.path.isfile(audio_path):
            missing_audio.append(tid)
            quarantined.append({"track_id": tid, "reasons": lic_reasons + ["missing_audio_file"]})
            continue

        audio_info = inspect_audio_file(audio_path)
        if not audio_info.get("valid"):
            invalid_audio.append({"track_id": tid, "error": audio_info.get("error")})
            quarantined.append({"track_id": tid, "reasons": lic_reasons + [str(audio_info.get("error"))]})
            continue

        sha256 = str(audio_info["sha256"])
        if sha256 in seen_hashes:
            duplicate_hashes.append((tid, seen_hashes[sha256]))
            quarantined.append({"track_id": tid, "reasons": lic_reasons + [f"duplicate_audio_sha256_of:{seen_hashes[sha256]}"]})
            continue
        seen_hashes[sha256] = tid
        total_size_bytes += int(audio_info.get("size_bytes", 0))

        art_rel = str(rec.get("artwork_filename") or "").strip()
        art_path = os.path.join(music_dir, "artwork", os.path.basename(art_rel)) if art_rel else ""
        if not art_path or not os.path.isfile(art_path) or os.path.getsize(art_path) < 256:
            missing_artwork.append(tid)
            quarantined.append({"track_id": tid, "reasons": lic_reasons + ["missing_or_empty_artwork"]})
            continue

        total_size_bytes += os.path.getsize(art_path)

        if not eligible:
            quarantined.append({"track_id": tid, "reasons": lic_reasons})
            continue

        # Update measured duration & sha256 on verified record
        rec["audio_sha256"] = sha256
        rec["file_size_bytes"] = int(audio_info["size_bytes"])
        rec["duration_ms"] = int(audio_info["duration_ms"])

        genre = normalize_genre(str(rec.get("genre") or "Instrumental"))
        mood = normalize_mood(str(rec.get("mood") or "Focus"))
        release_year = int(rec.get("release_year") or 2025)

        catalog_item = {
            "id": tid,
            "title": str(rec["title"]).strip(),
            "artist": str(rec["artist"]).strip(),
            "album": str(rec.get("album") or "Nimbus Originals").strip(),
            "genre": genre,
            "mood": mood,
            "bpm": float(rec.get("bpm") or 110),
            "duration_ms": int(audio_info["duration_ms"]),
            "release_year": release_year,
            "artwork": f"/music/artwork/{os.path.basename(art_path)}",
            "audio_source": f"/music/tracks/{os.path.basename(audio_path)}",
            "provider": "nimbus_builtin",
            "rights_status": "verified",
            "commercial_use": True,
            "redistribution_allowed": True,
            "offline_allowed": True,
            "licence_name": str(rec["licence_name"]).strip(),
            "licence_url": str(rec["licence_url"]).strip(),
            "attribution_text": str(rec.get("attribution_text") or "").strip(),
            "audio_sha256": sha256,
        }
        verified_catalog.append(catalog_item)
        verified_manifest_records.append(rec)

    if write_outputs:
        with open(catalog_path, "w", encoding="utf-8") as f:
            json.dump(
                {
                    "schema_version": "1.0",
                    "generated_at": datetime.now(timezone.utc).isoformat(),
                    "provider": "nimbus_builtin",
                    "count": len(verified_catalog),
                    "tracks": verified_catalog,
                },
                f,
                indent=2,
                ensure_ascii=False,
            )

        lines = [
            "# Nimbus Music Player — Built-In Audio Licences & Attributions",
            "",
            "Every bundled track in `frontend/public/music/tracks/` has verified commercial use, app bundling, redistribution, and offline playback rights covering **both the sound recording and the underlying composition**.",
            "Non-commercial (`CC BY-NC*`), `All Rights Reserved`, and unverified works are strictly excluded and quarantined.",
            "",
            f"- **Verified Bundled Tracks**: {len(verified_manifest_records)}",
            f"- **Quarantined / Unverified Excluded**: {len(quarantined)}",
            f"- **Last Rebuilt**: {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M:%SZ')}",
            "",
            "| ID | Title | Artist | Licence | Composition Rights | Recording Rights | Attribution |",
            "|---|---|---|---|---|---|---|",
        ]
        for r in verified_manifest_records:
            attr = str(r.get("attribution_text") or "N/A").replace("\n", " ").replace("|", "\\|")
            lines.append(
                f"| `{r['track_id']}` | {str(r['title']).replace('|', '/')} | {str(r['artist']).replace('|', '/')} | "
                f"[{r['licence_name']}]({r['licence_url']}) | {r['composition_rights']} | {r['sound_recording_rights']} | {attr} |"
            )
        lines.append("")
        lines.append("## Detailed Per-Track Attribution Texts")
        lines.append("")
        for r in verified_manifest_records:
            lines.append(f"### {r['track_id']} — {r['title']} ({r['artist']})")
            lines.append(f"- **Copyright Owner**: {r['copyright_owner']}")
            lines.append(f"- **Licence**: [{r['licence_name']}]({r['licence_url']})")
            lines.append(f"- **Source URL**: {r['original_audio_url']}")
            lines.append(f"- **File**: `tracks/{os.path.basename(str(r['downloaded_filename']))}` (`sha256:{r.get('audio_sha256', '')[:16]}...`)")
            lines.append(f"- **Rights Verification**: {r['verification_evidence']}")
            lines.append(f"- **Required Credit**: {r['attribution_text']}")
            lines.append("")

        with open(licenses_md_path, "w", encoding="utf-8") as f:
            f.write("\n".join(lines))

    return {
        "total_manifest_records": len(records),
        "verified_tracks": len(verified_catalog),
        "unverified_or_quarantined": len(quarantined),
        "missing_audio_files": missing_audio,
        "invalid_audio_files": invalid_audio,
        "missing_artwork_files": missing_artwork,
        "duplicate_ids": duplicate_ids,
        "duplicate_hashes": duplicate_hashes,
        "quarantined_details": quarantined,
        "total_size_bytes": total_size_bytes,
        "total_size_mb": round(total_size_bytes / (1024 * 1024), 2),
        "catalog_path": catalog_path,
        "licenses_md_path": licenses_md_path,
    }


def register_track(
    record: Dict[str, Any],
    manifest_path: str = MANIFEST_PATH,
) -> Dict[str, Any]:
    """
    Register or update a track in license-manifest.json.
    Refuses to store a track marked 'verified' unless required licence fields and
    verification evidence pass strict checks.
    """
    if str(record.get("verification_status") or "").lower() == "verified":
        ok, reasons = is_licence_commercially_eligible(record)
        if not ok:
            raise ValueError(
                "Refusing to mark track as 'verified' for commercial distribution: " + ", ".join(reasons)
            )
    else:
        record["verification_status"] = record.get("verification_status") or "unverified"

    manifest = load_manifest(manifest_path)
    tracks = [t for t in manifest.get("tracks", []) if t.get("track_id") != record.get("track_id")]
    tracks.append(record)
    manifest["tracks"] = sorted(tracks, key=lambda x: str(x.get("track_id") or ""))
    save_manifest(manifest, manifest_path)
    return record


def remove_track(track_id: str, manifest_path: str = MANIFEST_PATH) -> bool:
    manifest = load_manifest(manifest_path)
    orig = len(manifest.get("tracks", []))
    manifest["tracks"] = [t for t in manifest.get("tracks", []) if t.get("track_id") != track_id]
    if len(manifest["tracks"]) == orig:
        return False
    save_manifest(manifest, manifest_path)
    return True


def main() -> int:
    parser = argparse.ArgumentParser(description="Nimbus Commercial Music Library Admin CLI")
    sub = parser.add_subparsers(dest="cmd", required=True)

    p_rebuild = sub.add_parser("rebuild", help="Audit manifest and rebuild catalog.json & LICENSES.md")
    p_rebuild.add_argument("--music-dir", default=PUBLIC_MUSIC_DIR)

    p_remove = sub.add_parser("remove-track", help="Remove a track from license-manifest.json and rebuild")
    p_remove.add_argument("--track-id", required=True)
    p_remove.add_argument("--music-dir", default=PUBLIC_MUSIC_DIR)

    p_import = sub.add_parser("import-track", help="Import and strictly verify a licensed track record JSON")
    p_import.add_argument("--json-record", required=True, help="Path to single-track licence metadata JSON")
    p_import.add_argument("--music-dir", default=PUBLIC_MUSIC_DIR)

    args = parser.parse_args()

    if args.cmd == "rebuild":
        report = audit_and_rebuild(music_dir=args.music_dir, write_outputs=True)
        print(json.dumps(report, indent=2))
        return 0

    if args.cmd == "remove-track":
        mpath = os.path.join(args.music_dir, "license-manifest.json")
        if not remove_track(args.track_id, manifest_path=mpath):
            print(f"Track ID '{args.track_id}' not found in manifest.", file=sys.stderr)
            return 1
        report = audit_and_rebuild(music_dir=args.music_dir, write_outputs=True)
        print(json.dumps(report, indent=2))
        return 0

    if args.cmd == "import-track":
        with open(args.json_record, "r", encoding="utf-8") as f:
            rec = json.load(f)
        mpath = os.path.join(args.music_dir, "license-manifest.json")
        register_track(rec, manifest_path=mpath)
        report = audit_and_rebuild(music_dir=args.music_dir, write_outputs=True)
        print(json.dumps(report, indent=2))
        return 0

    return 1


if __name__ == "__main__":
    sys.exit(main())
