import base64
import hashlib
import os
import re
from typing import Any, Dict, List, Optional, Tuple

from fastapi import HTTPException, Request, Response
from fastapi.responses import StreamingResponse
import mutagen
from mutagen.flac import Picture

from backend.paths import get_music_dir, get_resource_path

SUPPORTED_AUDIO_EXTENSIONS = {".mp3", ".wav", ".flac", ".m4a", ".ogg"}

_AUDIO_MIME_TYPES = {
    ".mp3": "audio/mpeg",
    ".wav": "audio/wav",
    ".flac": "audio/flac",
    ".m4a": "audio/mp4",
    ".ogg": "audio/ogg",
}


def _first_tag(tags: Any, keys: Tuple[str, ...]) -> Optional[str]:
    if not tags:
        return None
    for key in keys:
        val = tags.get(key)
        if val:
            if isinstance(val, (list, tuple)):
                first = str(val[0]).strip()
                if first:
                    return first
            else:
                text = str(val).strip()
                if text:
                    return text
    return None


def _parse_filename_fallback(stem: str) -> Tuple[str, str]:
    cleaned = re.sub(r"[_\s]+", " ", stem).strip()
    if " - " in cleaned:
        parts = cleaned.split(" - ", 1)
        artist = parts[0].strip() or "Unknown Artist"
        title = parts[1].strip() or cleaned
        return artist, title
    return "Unknown Artist", (cleaned or "Untitled Track")


def _extract_embedded_artwork(filepath: str) -> Optional[Tuple[bytes, str]]:
    """Extract embedded cover art bytes and MIME type across MP3/FLAC/M4A/OGG."""
    try:
        raw_audio = mutagen.File(filepath)
    except Exception:
        return None
    if raw_audio is None:
        return None

    # FLAC pictures list
    pictures = getattr(raw_audio, "pictures", None)
    if pictures:
        pic = pictures[0]
        if getattr(pic, "data", None):
            return bytes(pic.data), getattr(pic, "mime", None) or "image/jpeg"

    tags = getattr(raw_audio, "tags", None)
    if not tags:
        return None

    # ID3 APIC frames (MP3 / WAV ID3)
    try:
        for key in list(tags.keys()):
            if str(key).startswith("APIC"):
                frame = tags[key]
                data = getattr(frame, "data", None)
                if data:
                    return bytes(data), getattr(frame, "mime", None) or "image/jpeg"
    except Exception:
        pass

    # MP4/M4A 'covr' atoms
    try:
        covr = tags.get("covr")
        if covr and len(covr) > 0:
            cover = covr[0]
            fmt = getattr(cover, "imageformat", None)
            mime = "image/png" if fmt == 14 else "image/jpeg"
            return bytes(cover), mime
    except Exception:
        pass

    # OGG Vorbis 'metadata_block_picture'
    try:
        b64_pics = tags.get("metadata_block_picture")
        if b64_pics:
            raw_pic = base64.b64decode(b64_pics[0])
            pic = Picture(raw_pic)
            if pic.data:
                return bytes(pic.data), pic.mime or "image/jpeg"
    except Exception:
        pass

    return None


def _parse_audio_file(filepath: str, base_tag: str, folder_category: Optional[str] = None) -> Dict[str, Any]:
    rel_key = f"{base_tag}:{os.path.basename(filepath)}:{os.path.relpath(filepath, get_music_dir()) if filepath.startswith(get_music_dir()) else os.path.basename(filepath)}"
    digest = hashlib.sha1(rel_key.encode("utf-8", errors="ignore")).hexdigest()[:16]
    track_id = f"local_{digest}"

    stem = os.path.splitext(os.path.basename(filepath))[0]
    fallback_artist, fallback_title = _parse_filename_fallback(stem)

    title = fallback_title
    artist = fallback_artist
    album = "Local Library"
    id3_genre = None
    duration = 0.0

    try:
        easy = mutagen.File(filepath, easy=True)
        if easy is not None:
            title = _first_tag(easy.tags, ("title",)) or title
            artist = _first_tag(easy.tags, ("artist", "albumartist")) or artist
            album = _first_tag(easy.tags, ("album",)) or album
            id3_genre = _first_tag(easy.tags, ("genre",))
            if getattr(easy, "info", None) and getattr(easy.info, "length", None):
                duration = round(float(easy.info.length), 2)
    except Exception:
        pass

    if duration <= 0.0:
        try:
            raw_info = mutagen.File(filepath)
            if raw_info is not None and getattr(raw_info, "info", None) and getattr(raw_info.info, "length", None):
                duration = round(float(raw_info.info.length), 2)
        except Exception:
            duration = 0.0

    has_artwork = _extract_embedded_artwork(filepath) is not None
    artwork_url = f"/api/local/artwork/{track_id}" if has_artwork else None

    resolved_folder = folder_category or id3_genre or "General"
    resolved_genre = (folder_category or id3_genre or "local").strip()

    return {
        "id": track_id,
        "title": title,
        "name": title,
        "artist": artist,
        "artists": artist,
        "album": album,
        "duration": duration,
        "duration_ms": int(round(duration * 1000)),
        "artwork": artwork_url,
        "artworkUrl": artwork_url,
        "has_artwork": has_artwork,
        "folder": resolved_folder,
        "genre": resolved_genre,
        "mood": resolved_genre.lower(),
        "stream_url": f"/api/local/stream/{track_id}",
        "is_full_track": True,
        "source": "local",
        "isLocal": True,
        "year": 2024,
        "decade": 2020,
        "popularity": 85,
        "valence": 0.56,
        "energy": 0.6,
        "danceability": 0.65,
        "tempo": 115.0,
        "key": 0,
        "mode": 1,
    }


def _parse_range_header(range_header: str, file_size: int) -> Tuple[int, int]:
    """Parse HTTP Range 'bytes=start-end' cleanly; raise 416 if unsatisfiable."""
    match = re.match(r"^\s*bytes=(\d*)-(\d*)\s*$", range_header)
    if not match:
        raise HTTPException(status_code=416, detail="Invalid Range header")

    start_str, end_str = match.group(1), match.group(2)
    if start_str == "" and end_str == "":
        raise HTTPException(status_code=416, detail="Empty Range header")

    if start_str == "":
        suffix_len = int(end_str)
        if suffix_len <= 0:
            raise HTTPException(status_code=416, detail="Invalid Range suffix")
        start = max(0, file_size - suffix_len)
        end = file_size - 1
    else:
        start = int(start_str)
        end = int(end_str) if end_str != "" else file_size - 1
        end = min(end, file_size - 1)

    if start >= file_size or start > end or start < 0:
        raise HTTPException(
            status_code=416,
            detail="Requested Range Not Satisfiable",
            headers={"Content-Range": f"bytes */{file_size}"},
        )
    return start, end


STARTER_CATEGORIES = ("Bollywood", "Marathi", "Lo-Fi", "Workout", "Favorites")


class LocalMusicService:
    def __init__(self):
        self._track_paths: Dict[str, str] = {}
        self._tracks_cache: List[Dict[str, Any]] = []
        self._folders: List[str] = []

    def ensure_starter_folders(self) -> None:
        music_dir = get_music_dir()
        os.makedirs(music_dir, exist_ok=True)
        has_audio = any(
            os.path.splitext(fn)[1].lower() in SUPPORTED_AUDIO_EXTENSIONS
            for _, _, files in os.walk(music_dir)
            for fn in files
        )
        if not has_audio:
            for folder in STARTER_CATEGORIES:
                os.makedirs(os.path.join(music_dir, folder), exist_ok=True)

    def _scan_roots(self) -> List[Tuple[str, str]]:
        primary = get_music_dir()
        roots: List[Tuple[str, str]] = [("root", primary)]
        legacy_dir = get_resource_path("backend", "music")
        if os.path.isdir(legacy_dir) and os.path.abspath(legacy_dir) != os.path.abspath(primary):
            roots.append(("backend", legacy_dir))
        return roots

    def scan_tracks(self) -> List[Dict[str, Any]]:
        tracks: List[Dict[str, Any]] = []
        path_map: Dict[str, str] = {}
        folders_found: List[str] = []
        seen_folders = set()
        seen_paths = set()

        for base_tag, folder in self._scan_roots():
            if not os.path.isdir(folder):
                continue
            for root_dir, subdirs, files in os.walk(folder):
                subdirs.sort()
                rel_dir = os.path.relpath(root_dir, folder)
                cat_folder = None if rel_dir == "." else rel_dir.split(os.sep)[0]
                if cat_folder and cat_folder not in seen_folders:
                    seen_folders.add(cat_folder)
                    folders_found.append(cat_folder)

                for fname in sorted(files):
                    ext = os.path.splitext(fname)[1].lower()
                    if ext not in SUPPORTED_AUDIO_EXTENSIONS:
                        continue
                    full_path = os.path.abspath(os.path.join(root_dir, fname))
                    if full_path in seen_paths or not os.path.isfile(full_path):
                        continue
                    seen_paths.add(full_path)
                    meta = _parse_audio_file(full_path, base_tag, folder_category=cat_folder)
                    tracks.append(meta)
                    path_map[meta["id"]] = full_path

        self._track_paths = path_map
        self._tracks_cache = tracks
        self._folders = folders_found
        return tracks

    def get_categories(self) -> Dict[str, Any]:
        tracks = self.scan_tracks()
        counts: Dict[str, int] = {f: 0 for f in self._folders}
        for t in tracks:
            cat = t.get("folder") or "General"
            counts[cat] = counts.get(cat, 0) + 1
        ordered = list(dict.fromkeys([*self._folders, *counts.keys()]))
        return {
            "folders": ordered,
            "categories": [{"name": name, "count": counts.get(name, 0)} for name in ordered],
            "total": len(tracks),
        }

    def get_track_path(self, track_id: str) -> Optional[str]:
        path = self._track_paths.get(track_id)
        if not path or not os.path.isfile(path):
            self.scan_tracks()
            path = self._track_paths.get(track_id)
        return path

    def get_artwork(self, track_id: str) -> Optional[Tuple[bytes, str]]:
        filepath = self.get_track_path(track_id)
        if not filepath:
            return None
        return _extract_embedded_artwork(filepath)

    def stream_track(self, track_id: str, request: Request) -> Response:
        filepath = self.get_track_path(track_id)
        if not filepath:
            raise HTTPException(status_code=404, detail=f"Local track '{track_id}' not found.")

        file_size = os.path.getsize(filepath)
        ext = os.path.splitext(filepath)[1].lower()
        media_type = _AUDIO_MIME_TYPES.get(ext, "application/octet-stream")

        if file_size == 0:
            raise HTTPException(status_code=404, detail="Audio file is empty.")

        range_header = request.headers.get("range")
        if range_header:
            start, end = _parse_range_header(range_header, file_size)
            status_code = 206
            content_length = end - start + 1
            headers = {
                "Content-Range": f"bytes {start}-{end}/{file_size}",
                "Accept-Ranges": "bytes",
                "Content-Length": str(content_length),
                "Access-Control-Allow-Origin": "*",
                "Access-Control-Allow-Headers": "Range, Content-Type, Accept",
                "Access-Control-Expose-Headers": "Content-Range, Content-Length, Accept-Ranges",
                "Cache-Control": "no-cache",
            }
        else:
            start = 0
            end = file_size - 1
            status_code = 200
            headers = {
                "Accept-Ranges": "bytes",
                "Content-Length": str(file_size),
                "Access-Control-Allow-Origin": "*",
                "Access-Control-Allow-Headers": "Range, Content-Type, Accept",
                "Access-Control-Expose-Headers": "Content-Range, Content-Length, Accept-Ranges",
                "Cache-Control": "no-cache",
            }

        def file_iterator():
            chunk_size = 65536
            remaining = end - start + 1
            with open(filepath, "rb") as f:
                f.seek(start)
                while remaining > 0:
                    data = f.read(min(chunk_size, remaining))
                    if not data:
                        break
                    remaining -= len(data)
                    yield data

        return StreamingResponse(
            file_iterator(),
            status_code=status_code,
            headers=headers,
            media_type=media_type,
        )

    def save_upload(self, filename: str, content: bytes, folder: Optional[str] = None) -> Dict[str, Any]:
        safe_name = os.path.basename(filename or "").strip()
        safe_name = re.sub(r'[<>:"/\\|?*\x00-\x1f]', "_", safe_name)
        ext = os.path.splitext(safe_name)[1].lower()
        if ext not in SUPPORTED_AUDIO_EXTENSIONS:
            raise HTTPException(
                status_code=400,
                detail=f"Unsupported audio format '{ext}'. Supported: {', '.join(sorted(SUPPORTED_AUDIO_EXTENSIONS))}",
            )
        if not safe_name:
            safe_name = f"uploaded_track{ext}"

        safe_folder = None
        if folder and folder.strip() and folder.strip().lower() not in ("all", "general", "root"):
            safe_folder = re.sub(r'[<>:"/\\|?*\x00-\x1f.]', "", folder.strip()).strip()

        music_dir = get_music_dir()
        dest_dir = os.path.join(music_dir, safe_folder) if safe_folder else music_dir
        os.makedirs(dest_dir, exist_ok=True)
        dest_path = os.path.join(dest_dir, safe_name)
        with open(dest_path, "wb") as f:
            f.write(content)

        self.scan_tracks()
        return _parse_audio_file(dest_path, "root", folder_category=safe_folder)


local_music_service = LocalMusicService()
