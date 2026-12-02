"""Official YouTube Data API v3 service for trending music & embeddable IFrame playback.

Strictly legal & ToS compliant:
- Uses official YouTube Data API v3 (`YOUTUBE_API_KEY` from environment).
- Never scrapes YouTube pages or calls `yt-dlp`.
- Never permits offline downloading (`offline_allowed = False`).
- Gracefully falls back with `configured = False` when API key is unset.
"""

from __future__ import annotations

import os
import re
import time
from typing import Any, Dict, List, Optional, Tuple

import httpx

YT_API_BASE = "https://www.googleapis.com/youtube/v3"
HTTP_TIMEOUT = httpx.Timeout(connect=5.0, read=10.0, write=10.0, pool=10.0)
CACHE_TTL_SEC = 720.0  # 12-minute TTL cache

LANGUAGE_QUERIES: Dict[str, str] = {
    "hindi": "latest hindi bollywood songs 2025 audio",
    "marathi": "latest marathi songs hits official",
    "punjabi": "latest punjabi songs hits official",
    "tamil": "latest tamil hits official songs",
    "telugu": "latest telugu hits official songs",
    "english": "top english pop music hits official",
}


def parse_iso8601_duration(raw: Optional[str]) -> int:
    if not raw:
        return 0
    match = re.match(r"^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$", raw.strip())
    if not match:
        return 0
    hours = int(match.group(1) or 0)
    minutes = int(match.group(2) or 0)
    seconds = int(match.group(3) or 0)
    return hours * 3600 + minutes * 60 + seconds


class YouTubeMusicService:
    def __init__(self) -> None:
        self._cache: Dict[str, Tuple[float, List[Dict[str, Any]]]] = {}

    @staticmethod
    def get_api_key() -> str:
        return os.environ.get("YOUTUBE_API_KEY", "").strip()

    def get_status(self) -> Dict[str, Any]:
        configured = bool(self.get_api_key())
        return {
            "configured": configured,
            "enabled": configured,
            "provider": "youtube_data_v3",
            "playback_mode": "official_iframe",
            "offline_allowed": False,
            "missing": [] if configured else ["YOUTUBE_API_KEY"],
            "setup_steps": []
            if configured
            else [
                "Open Google Cloud Console (console.cloud.google.com) and create a free project.",
                "Enable 'YouTube Data API v3' and create an API key.",
                "Set YOUTUBE_API_KEY=your_key_here in .env (and Render Environment Variables if hosted).",
            ],
        }

    @staticmethod
    def _clean_artist_title(raw_title: str, channel_title: str) -> Tuple[str, str]:
        cleaned = re.sub(
            r"\s*[\(\[](?:Official\s*(?:Music\s*)?Video|Full\s*Video|Lyrical|Lyrics|4K|HD|Audio)[\)\]]",
            "",
            raw_title,
            flags=re.IGNORECASE,
        ).strip()
        artist = re.sub(r"\s*-\s*Topic$", "", channel_title or "YouTube Music", flags=re.IGNORECASE).strip()
        if " - " in cleaned:
            parts = cleaned.split(" - ", 1)
            if len(parts[0].strip()) >= 2 and len(parts[1].strip()) >= 2:
                return parts[1].strip(), parts[0].strip()
        return cleaned or raw_title, artist or "YouTube Music"

    def normalize_video(self, item: Dict[str, Any], language: str = "all") -> Optional[Dict[str, Any]]:
        vid = item.get("id")
        if isinstance(vid, dict):
            vid = vid.get("videoId")
        video_id = str(vid or "").strip()
        if not video_id:
            return None

        status = item.get("status") if isinstance(item.get("status"), dict) else {}
        if status and status.get("embeddable") is False:
            return None

        snippet = item.get("snippet") if isinstance(item.get("snippet"), dict) else {}
        raw_title = str(snippet.get("title") or "Untitled Music Video").strip()
        channel = str(snippet.get("channelTitle") or "YouTube Music").strip()
        title, artist = self._clean_artist_title(raw_title, channel)

        thumbs = snippet.get("thumbnails") if isinstance(snippet.get("thumbnails"), dict) else {}
        artwork = (
            (thumbs.get("high") or {}).get("url")
            or (thumbs.get("medium") or {}).get("url")
            or (thumbs.get("default") or {}).get("url")
            or f"https://i.ytimg.com/vi/{video_id}/hqdefault.jpg"
        )

        content = item.get("contentDetails") if isinstance(item.get("contentDetails"), dict) else {}
        duration_sec = parse_iso8601_duration(content.get("duration")) or 210

        published = str(snippet.get("publishedAt") or "2025")
        try:
            year = int(published[:4])
        except ValueError:
            year = 2025

        lang_label = language.strip().lower() if language and language != "all" else "music"

        return {
            "id": f"yt_{video_id}",
            "youtube_video_id": video_id,
            "name": title,
            "title": title,
            "artists": artist,
            "artist": artist,
            "album": channel,
            "artwork": artwork,
            "artworkUrl": artwork,
            "stream_url": None,  # Played strictly via Official YouTube IFrame Player API
            "trackViewUrl": f"https://www.youtube.com/watch?v={video_id}",
            "duration": duration_sec,
            "duration_ms": duration_sec * 1000,
            "genre": lang_label,
            "mood": "euphoric",
            "source": "youtube",
            "provider": "youtube_iframe",
            "provider_track_id": video_id,
            "is_full_track": True,
            "is_live": False,
            "offline_allowed": False,
            "playable": True,
            "year": year,
            "decade": (year // 10) * 10,
            "popularity": 92,
            "valence": 0.65,
            "energy": 0.72,
            "danceability": 0.70,
            "tempo": 118.0,
            "key": 0,
            "mode": 1,
        }

    async def get_trending(
        self,
        language: str = "all",
        region: str = "IN",
        limit: int = 20,
    ) -> Dict[str, Any]:
        api_key = self.get_api_key()
        if not api_key:
            return {
                "configured": False,
                "tracks": [],
                "message": "Set YOUTUBE_API_KEY in .env to unlock Trending India & mainstream releases.",
            }

        lang_key = (language or "all").strip().lower()
        if lang_key in LANGUAGE_QUERIES and lang_key != "all":
            return await self.search(LANGUAGE_QUERIES[lang_key], language=lang_key, limit=limit)

        cache_key = f"trending:{region.upper()}:{lang_key}"
        now = time.monotonic()
        cached = self._cache.get(cache_key)
        if cached and (now - cached[0]) < CACHE_TTL_SEC:
            return {"configured": True, "tracks": cached[1][:limit]}

        params = {
            "part": "snippet,contentDetails,status",
            "chart": "mostPopular",
            "regionCode": region.upper(),
            "videoCategoryId": "10",
            "maxResults": min(30, max(limit + 5, 20)),
            "key": api_key,
        }
        tracks: List[Dict[str, Any]] = []
        try:
            async with httpx.AsyncClient(timeout=HTTP_TIMEOUT, follow_redirects=True) as client:
                resp = await client.get(f"{YT_API_BASE}/videos", params=params)
                if resp.status_code == 200:
                    items = resp.json().get("items") or []
                    for item in items:
                        norm = self.normalize_video(item, language=lang_key)
                        if norm:
                            tracks.append(norm)
        except Exception as e:
            print(f"[YouTube] Trending fetch warning: {e}")
            return {"configured": True, "tracks": [], "error": str(e)}

        self._cache[cache_key] = (now, tracks)
        return {"configured": True, "tracks": tracks[:limit]}

    async def search(
        self,
        query: str,
        language: str = "all",
        limit: int = 20,
    ) -> Dict[str, Any]:
        api_key = self.get_api_key()
        if not api_key:
            return {
                "configured": False,
                "tracks": [],
                "message": "Set YOUTUBE_API_KEY in .env to search official YouTube Music tracks.",
            }

        q_clean = (query or "").strip()
        lang_key = (language or "all").strip().lower()
        if not q_clean:
            return await self.get_trending(language=lang_key, limit=limit)

        cache_key = f"search:{q_clean.lower()}:{lang_key}"
        now = time.monotonic()
        cached = self._cache.get(cache_key)
        if cached and (now - cached[0]) < CACHE_TTL_SEC:
            return {"configured": True, "tracks": cached[1][:limit]}

        effective_q = f"{q_clean} {lang_key} song" if lang_key != "all" and lang_key not in q_clean.lower() else q_clean
        search_params = {
            "part": "snippet",
            "type": "video",
            "videoCategoryId": "10",
            "videoEmbeddable": "true",
            "maxResults": min(25, max(limit + 5, 16)),
            "q": effective_q,
            "key": api_key,
        }

        tracks: List[Dict[str, Any]] = []
        try:
            async with httpx.AsyncClient(timeout=HTTP_TIMEOUT, follow_redirects=True) as client:
                s_resp = await client.get(f"{YT_API_BASE}/search", params=search_params)
                if s_resp.status_code != 200:
                    return {"configured": True, "tracks": [], "error": f"YouTube API HTTP {s_resp.status_code}"}

                s_items = s_resp.json().get("items") or []
                video_ids = [
                    str((it.get("id") or {}).get("videoId") or "")
                    for it in s_items
                    if (it.get("id") or {}).get("videoId")
                ]
                if not video_ids:
                    return {"configured": True, "tracks": []}

                v_resp = await client.get(
                    f"{YT_API_BASE}/videos",
                    params={
                        "part": "snippet,contentDetails,status",
                        "id": ",".join(video_ids),
                        "key": api_key,
                    },
                )
                details = v_resp.json().get("items") or [] if v_resp.status_code == 200 else s_items
                for item in details:
                    norm = self.normalize_video(item, language=lang_key)
                    if norm:
                        tracks.append(norm)
        except Exception as e:
            print(f"[YouTube] Search warning: {e}")
            return {"configured": True, "tracks": [], "error": str(e)}

        self._cache[cache_key] = (now, tracks)
        return {"configured": True, "tracks": tracks[:limit]}


youtube_music_service = YouTubeMusicService()
