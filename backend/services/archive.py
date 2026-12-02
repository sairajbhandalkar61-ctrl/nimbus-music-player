import asyncio
import time
import urllib.parse
from typing import Any, Dict, List, Optional
import httpx

ARCHIVE_SEARCH_URL = "https://archive.org/advancedsearch.php"
ARCHIVE_METADATA_URL = "https://archive.org/metadata"
HEADERS = {"User-Agent": "NimbusMusicPlayer/1.0"}
CACHE_TTL_SEC = 900.0
HTTP_TIMEOUT = httpx.Timeout(connect=5.0, read=10.0, write=10.0, pool=10.0)

CATEGORY_QUERIES: Dict[str, str] = {
    "classical": 'mediatype:audio AND (subject:("classical music") OR subject:(classical)) AND (mozart OR beethoven OR bach OR chopin OR vivaldi)',
    "jazz": 'mediatype:audio AND (subject:(jazz) OR subject:(swing))',
    "blues": 'mediatype:audio AND subject:(blues)',
    "indian-classical": 'mediatype:audio AND (subject:("indian classical") OR sitar OR hindustani OR carnatic OR raga)',
    "folk": 'mediatype:audio AND subject:(folk) AND format:mp3',
    "ambient": 'mediatype:audio AND (subject:(ambient) OR subject:(meditation) OR subject:(soundscape))',
    "vintage": 'mediatype:audio AND (subject:(vintage) OR subject:(oldies) OR collection:(78rpm))',
}

CATEGORY_VIBES: Dict[str, tuple[float, float, float, float]] = {
    "classical": (0.45, 0.28, 0.34, 96.0),
    "jazz": (0.60, 0.44, 0.58, 112.0),
    "blues": (0.42, 0.48, 0.55, 98.0),
    "indian-classical": (0.52, 0.36, 0.44, 92.0),
    "folk": (0.58, 0.42, 0.52, 106.0),
    "ambient": (0.40, 0.20, 0.32, 82.0),
    "vintage": (0.62, 0.46, 0.60, 114.0),
}


def _parse_length(val: Any) -> int:
    if isinstance(val, (int, float)):
        return max(0, int(val))
    s = str(val or "").strip()
    if not s:
        return 0
    if ":" in s:
        parts = s.split(":")
        try:
            if len(parts) == 2:
                return int(float(parts[0]) * 60 + float(parts[1]))
            if len(parts) == 3:
                return int(float(parts[0]) * 3600 + float(parts[1]) * 60 + float(parts[2]))
        except ValueError:
            return 0
    try:
        return max(0, int(float(s)))
    except ValueError:
        return 0


class InternetArchiveService:
    def __init__(self):
        self._item_cache: Dict[str, Dict[str, Any]] = {}
        self._list_cache: Dict[str, tuple[float, List[Dict[str, Any]]]] = {}

    async def _resolve_item(
        self,
        client: httpx.AsyncClient,
        sem: asyncio.Semaphore,
        doc: Dict[str, Any],
        category: str,
    ) -> Optional[Dict[str, Any]]:
        identifier = str(doc.get("identifier") or "").strip()
        if not identifier:
            return None

        if identifier in self._item_cache:
            return self._item_cache[identifier]

        async with sem:
            try:
                resp = await client.get(f"{ARCHIVE_METADATA_URL}/{urllib.parse.quote(identifier)}")
                if resp.status_code != 200:
                    return None
                meta = resp.json()
            except Exception:
                return None

        files = meta.get("files") or []
        audio_file = None
        for ext_pref in (".mp3", ".ogg"):
            candidates = [
                f for f in files
                if str(f.get("name") or "").lower().endswith(ext_pref)
                and not str(f.get("name") or "").lower().endswith("_64kb.mp3")
                and str(f.get("private") or "").lower() != "true"
            ]
            if not candidates and ext_pref == ".mp3":
                candidates = [
                    f for f in files
                    if str(f.get("name") or "").lower().endswith(".mp3")
                    and str(f.get("private") or "").lower() != "true"
                ]
            if candidates:
                audio_file = candidates[0]
                break

        if not audio_file:
            return None

        filename = str(audio_file.get("name") or "")
        if not filename:
            return None

        direct_url = f"https://archive.org/download/{urllib.parse.quote(identifier)}/{urllib.parse.quote(filename)}"
        encoded_stream = urllib.parse.quote(direct_url, safe="")

        md = meta.get("metadata") or {}
        raw_title = audio_file.get("title") or doc.get("title") or md.get("title") or identifier
        if isinstance(raw_title, list):
            raw_title = raw_title[0]
        raw_creator = audio_file.get("creator") or doc.get("creator") or md.get("creator") or "Internet Archive"
        if isinstance(raw_creator, list):
            raw_creator = ", ".join(str(x) for x in raw_creator[:2])

        duration = _parse_length(audio_file.get("length")) or 180
        raw_year = str(doc.get("year") or md.get("year") or "1975")
        try:
            year = int(raw_year[:4])
        except ValueError:
            year = 1975

        val, eng, dance, tempo = CATEGORY_VIBES.get(category, (0.50, 0.36, 0.48, 104.0))
        artwork = f"https://archive.org/services/img/{urllib.parse.quote(identifier)}"

        track = {
            "id": f"archive_{identifier}",
            "title": str(raw_title).strip(),
            "name": str(raw_title).strip(),
            "artist": str(raw_creator).strip() or "Internet Archive",
            "artists": str(raw_creator).strip() or "Internet Archive",
            "album": str(md.get("title") or "Internet Archive Audio").strip(),
            "duration": duration,
            "duration_ms": duration * 1000,
            "artwork": artwork,
            "artworkUrl": artwork,
            "genre": category,
            "mood": "chill" if eng < 0.5 else "euphoric",
            "stream_url": f"/api/archive/stream?url={encoded_stream}",
            "is_full_track": True,
            "is_live": False,
            "source": "archive",
            "year": year,
            "decade": (year // 10) * 10,
            "popularity": 80,
            "valence": val,
            "energy": eng,
            "danceability": dance,
            "tempo": tempo,
            "key": 0,
            "mode": 1,
        }
        self._item_cache[identifier] = track
        return track

    async def _search_and_resolve(self, lucene_q: str, category: str, limit: int = 20) -> List[Dict[str, Any]]:
        params = {
            "q": lucene_q,
            "fl[]": ["identifier", "title", "creator", "year", "downloads"],
            "sort[]": "downloads desc",
            "rows": min(40, max(limit + 10, 18)),
            "page": 1,
            "output": "json",
        }
        docs: List[Dict[str, Any]] = []
        try:
            async with httpx.AsyncClient(timeout=HTTP_TIMEOUT, follow_redirects=True, headers=HEADERS) as client:
                resp = await client.get(ARCHIVE_SEARCH_URL, params=params)
                if resp.status_code == 200:
                    docs = (resp.json().get("response") or {}).get("docs") or []
                if not docs:
                    return []

                sem = asyncio.Semaphore(5)
                tasks = [self._resolve_item(client, sem, d, category) for d in docs[: limit + 8]]
                resolved = await asyncio.gather(*tasks, return_exceptions=True)
                tracks = [t for t in resolved if isinstance(t, dict)]
                return tracks[:limit]
        except Exception as e:
            print(f"[Archive] Search/resolve failed: {e}")
            return []

    async def browse(self, category: str = "classical", limit: int = 20) -> List[Dict[str, Any]]:
        cat_key = (category or "classical").strip().lower()
        now = time.monotonic()
        cached = self._list_cache.get(f"browse:{cat_key}")
        if cached and (now - cached[0]) < CACHE_TTL_SEC and len(cached[1]) >= limit:
            return cached[1][:limit]

        q = CATEGORY_QUERIES.get(
            cat_key,
            f'mediatype:audio AND (subject:("{cat_key}") OR title:("{cat_key}"))',
        )
        tracks = await self._search_and_resolve(q, category=cat_key, limit=max(limit, 20))
        self._list_cache[f"browse:{cat_key}"] = (now, tracks)
        return tracks[:limit]

    async def search(self, query: str, limit: int = 20) -> List[Dict[str, Any]]:
        q_clean = (query or "").strip()
        if not q_clean:
            return await self.browse("classical", limit=limit)

        cache_key = f"search:{q_clean.lower()}"
        now = time.monotonic()
        cached = self._list_cache.get(cache_key)
        if cached and (now - cached[0]) < CACHE_TTL_SEC and len(cached[1]) >= limit:
            return cached[1][:limit]

        escaped = q_clean.replace('"', "")
        lucene_q = f'mediatype:audio AND (title:("{escaped}") OR creator:("{escaped}") OR subject:("{escaped}"))'
        tracks = await self._search_and_resolve(lucene_q, category="archive", limit=limit)
        self._list_cache[cache_key] = (now, tracks)
        return tracks[:limit]


archive_service = InternetArchiveService()
