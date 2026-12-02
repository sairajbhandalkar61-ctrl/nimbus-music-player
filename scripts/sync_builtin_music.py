"""
Reusable folder-sync & verification script for Nimbus Built-In Music (`frontend/public/music/`).

- Scans `frontend/public/music/tracks/` for `.mp3`, `.m4a`, `.flac`, and `.wav` files
- Validates real decodable audio & >30s duration with `mutagen`
- Extracts embedded album artwork (`APIC`, `covr`, FLAC `pictures`) into `artwork/` or generates
  bespoke gradient covers via Pillow when none is embedded
- Rebuilds `catalog.json` & `LICENSES.md` strictly from verified records via `audit_and_rebuild`
- Prints a clean verification table of track count, size (MB), genre breakdown, duration, and artwork
"""

from __future__ import annotations

import argparse
import io
import json
import os
import sys
from collections import Counter
from typing import Any, Dict, List

import mutagen
from PIL import Image

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, ".."))
if REPO_ROOT not in sys.path:
    sys.path.insert(0, REPO_ROOT)

from backend.scripts.acquire_verified_builtin_music import render_editorial_cover  # noqa: E402
from backend.scripts.manage_music_library import (  # noqa: E402
    ARTWORK_DIR,
    CATALOG_PATH,
    PUBLIC_MUSIC_DIR,
    TRACKS_DIR,
    audit_and_rebuild,
    ensure_music_dirs,
    inspect_audio_file,
    load_manifest,
)

SUPPORTED_EXTS = (".mp3", ".m4a", ".flac", ".wav")


def _extract_cover_bytes(audio: Any) -> bytes | None:
    if audio is None:
        return None
    tags = getattr(audio, "tags", None)
    if tags:
        for k in list(tags.keys()):
            kl = str(k)
            if kl.startswith("APIC"):
                data = getattr(tags[k], "data", None)
                if data:
                    return bytes(data)
            if kl == "covr" and isinstance(tags[k], (list, tuple)) and tags[k]:
                return bytes(tags[k][0])
    pics = getattr(audio, "pictures", None)
    if pics:
        data = getattr(pics[0], "data", None)
        if data:
            return bytes(data)
    return None


def sync_builtin_music(music_dir: str = PUBLIC_MUSIC_DIR) -> Dict[str, Any]:
    ensure_music_dirs(music_dir)
    tracks_dir = os.path.join(music_dir, "tracks")
    artwork_dir = os.path.join(music_dir, "artwork")

    manifest = load_manifest(os.path.join(music_dir, "license-manifest.json"))
    manifest_by_file = {
        os.path.basename(str(r.get("downloaded_filename") or "")): r
        for r in manifest.get("tracks", [])
        if r.get("downloaded_filename")
    }

    scanned_files = sorted(
        f for f in os.listdir(tracks_dir)
        if os.path.isfile(os.path.join(tracks_dir, f)) and f.lower().endswith(SUPPORTED_EXTS)
    )

    unregistered: List[str] = []
    invalid_files: List[str] = []
    for fname in scanned_files:
        fpath = os.path.join(tracks_dir, fname)
        info = inspect_audio_file(fpath)
        if not info.get("valid"):
            invalid_files.append(f"{fname} ({info.get('error')})")
            continue

        rec = manifest_by_file.get(fname)
        if not rec:
            unregistered.append(fname)
            continue

        # Ensure artwork exists; extract embedded artwork if missing
        art_name = os.path.basename(str(rec.get("artwork_filename") or ""))
        if not art_name:
            art_name = os.path.splitext(fname)[0] + ".jpg"
        art_path = os.path.join(artwork_dir, art_name)
        if not os.path.isfile(art_path) or os.path.getsize(art_path) < 256:
            extracted = False
            try:
                audio = mutagen.File(fpath)
                cover = _extract_cover_bytes(audio)
                if cover:
                    with Image.open(io.BytesIO(cover)) as img:
                        rgb = img.convert("RGB")
                        rgb.thumbnail((500, 500))
                        rgb.save(art_path, format="JPEG", quality=88, optimize=True)
                    extracted = os.path.isfile(art_path) and os.path.getsize(art_path) >= 256
            except Exception:
                extracted = False
            if not extracted:
                render_editorial_cover(
                    art_path,
                    str(rec.get("track_id") or fname),
                    str(rec.get("title") or fname),
                    str(rec.get("artist") or "Artist"),
                    str(rec.get("genre") or "Instrumental"),
                    str(rec.get("mood") or "Focus"),
                )

    report = audit_and_rebuild(music_dir=music_dir, write_outputs=True)

    with open(os.path.join(music_dir, "catalog.json"), "r", encoding="utf-8") as f:
        catalog_data = json.load(f)
    tracks = catalog_data.get("tracks", [])

    genre_counts = Counter(str(t.get("genre") or "Other") for t in tracks)
    min_dur = min((float(t.get("duration_ms") or 0) / 1000.0 for t in tracks), default=0.0)
    missing_art = [
        t["id"] for t in tracks
        if not os.path.isfile(os.path.join(music_dir, "artwork", os.path.basename(str(t.get("artwork") or ""))))
    ]

    print("=" * 72)
    print("  Nimbus Built-In Music Verification Table")
    print("=" * 72)
    print(f"  Audio files scanned     : {len(scanned_files)}")
    print(f"  Total bundled tracks    : {len(tracks)}")
    print(f"  Total bundle size       : {report['total_size_mb']} MB")
    print(f"  Minimum track duration  : {min_dur:.1f}s (all > 30s: {'YES' if min_dur > 30 else 'NO'})")
    print(f"  Missing artwork files   : {len(missing_art)}")
    print(f"  Invalid/corrupt files   : {len(invalid_files)}")
    print(f"  Quarantined records     : {report['unverified_or_quarantined']}")
    print("  Genres covered          :")
    for g, cnt in genre_counts.most_common():
        print(f"    - {g:<16} : {cnt}")
    if unregistered:
        print(f"  Notice (unlicensed drops not added to commercial catalog.json): {unregistered}")
    if invalid_files:
        print(f"  Invalid audio warnings  : {invalid_files}")
    print("=" * 72)

    return {**report, "genres": dict(genre_counts), "min_duration_sec": round(min_dur, 2)}


def main() -> int:
    parser = argparse.ArgumentParser(description="Sync & verify bundled built-in audio files.")
    parser.add_argument("--music-dir", default=PUBLIC_MUSIC_DIR)
    args = parser.parse_args()
    res = sync_builtin_music(music_dir=args.music_dir)
    return 0 if res.get("verified_tracks", 0) > 0 and res.get("unverified_or_quarantined", 0) == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
