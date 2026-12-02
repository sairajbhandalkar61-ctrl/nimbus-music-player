import time
import urllib.parse
from typing import Any, Dict, List, Optional
import httpx

RADIO_MIRRORS = [
    "https://de1.api.radio-browser.info",
    "https://fr1.api.radio-browser.info",
    "https://nl1.api.radio-browser.info",
]

HEADERS = {"User-Agent": "NimbusMusicPlayer/1.0"}
CACHE_TTL_SEC = 900.0
HTTP_TIMEOUT = httpx.Timeout(connect=5.0, read=10.0, write=10.0, pool=10.0)

CATEGORY_PARAMS: Dict[str, Dict[str, str]] = {
    "bollywood": {"tag": "bollywood"},
    "hindi": {"tag": "hindi"},
    "marathi": {"tag": "marathi"},
    "punjabi": {"tag": "punjabi"},
    "tamil": {"tag": "tamil"},
    "telugu": {"tag": "telugu"},
    "english": {"tag": "pop"},
    "all": {"tag": "hits"},
    "lofi": {"tag": "lofi"},
    "kpop": {"tag": "kpop"},
    "jazz": {"tag": "jazz"},
    "classical": {"tag": "classical"},
    "rock": {"tag": "rock"},
    "hiphop": {"tag": "hiphop"},
    "retro": {"tag": "90s"},
    "synthwave": {"tag": "synthwave"},
    "devotional": {"tag": "devotional"},
    "chill": {"tag": "chill"},
}

CATEGORY_VIBES: Dict[str, tuple[float, float, float]] = {
    "bollywood": (0.72, 0.72, 0.74),
    "hindi": (0.68, 0.68, 0.70),
    "marathi": (0.74, 0.72, 0.72),
    "punjabi": (0.78, 0.84, 0.82),
    "lofi": (0.44, 0.30, 0.54),
    "kpop": (0.76, 0.80, 0.80),
    "jazz": (0.58, 0.42, 0.56),
    "classical": (0.45, 0.28, 0.34),
    "rock": (0.54, 0.84, 0.58),
    "hiphop": (0.58, 0.76, 0.82),
    "retro": (0.74, 0.68, 0.72),
    "synthwave": (0.52, 0.78, 0.72),
    "devotional": (0.55, 0.25, 0.35),
    "chill": (0.52, 0.34, 0.55),
}


class RadioService:
    def __init__(self):
        self._cache: Dict[str, tuple[float, List[Dict[str, Any]]]] = {}

    async def _query_stations(self, params: Dict[str, Any]) -> List[Dict[str, Any]]:
        query_params = {
            "hidebroken": "true",
            "order": "clickcount",
            "reverse": "true",
            **params,
        }
        async with httpx.AsyncClient(timeout=HTTP_TIMEOUT, follow_redirects=True, headers=HEADERS) as client:
            for base in RADIO_MIRRORS:
                try:
                    resp = await client.get(f"{base}/json/stations/search", params=query_params)
                    if resp.status_code == 200:
                        payload = resp.json()
                        if isinstance(payload, list):
                            return payload
                except Exception as e:
                    print(f"[Radio] Mirror error on {base}: {e}")
                    continue
        return []

    @staticmethod
    def normalize_station(raw: Dict[str, Any], category_hint: str = "live-radio") -> Optional[Dict[str, Any]]:
        uuid = str(raw.get("stationuuid") or "").strip()
        name = str(raw.get("name") or "").strip()
        stream = str(raw.get("url_resolved") or raw.get("url") or "").strip()

        if not uuid or not name or not stream.startswith("https://"):
            return None

        # Skip non-browser friendly codecs like raw playlists
        lower_stream = stream.lower()
        if lower_stream.endswith(".pls") or lower_stream.endswith(".m3u") or lower_stream.endswith(".m3u8"):
            return None

        country = str(raw.get("country") or "").strip()
        tags = str(raw.get("tags") or "").strip()
        first_tags = ", ".join([t.strip().title() for t in tags.split(",") if t.strip()][:2])
        artist_parts = [p for p in [first_tags or category_hint.title(), country] if p]
        artist_label = " • ".join(artist_parts) if artist_parts else "24/7 Live Radio"

        favicon = str(raw.get("favicon") or "").strip()
        artwork = favicon if favicon.startswith("https://") else None

        cat_low = category_hint.lower()
        valence, energy, danceability = CATEGORY_VIBES.get(cat_low, (0.62, 0.64, 0.66))

        encoded_url = urllib.parse.quote(stream, safe="")
        return {
            "id": f"radio_{uuid}",
            "title": name,
            "name": name,
            "artist": artist_label,
            "artists": artist_label,
            "album": country or "Live Radio",
            "artwork": artwork,
            "artworkUrl": artwork,
            "stream_url": f"/api/radio-live/stream?url={encoded_url}",
            "duration": 0,
            "duration_ms": 0,
            "genre": cat_low or "live-radio",
            "mood": "live",
            "is_live": True,
            "is_full_track": True,
            "source": "radio",
            "year": 2026,
            "decade": 2020,
            "popularity": 90,
            "valence": valence,
            "energy": energy,
            "danceability": danceability,
            "tempo": 116.0,
            "key": 0,
            "mode": 1,
        }

    async def get_stations_by_category(self, category: str = "bollywood", limit: int = 25) -> List[Dict[str, Any]]:
        cat_key = (category or "bollywood").strip().lower()
        now = time.monotonic()
        cached = self._cache.get(f"cat:{cat_key}")
        if cached and (now - cached[0]) < CACHE_TTL_SEC and len(cached[1]) >= limit:
            return cached[1][:limit]

        search_spec = CATEGORY_PARAMS.get(cat_key, {"tag": cat_key})
        raw_list = await self._query_stations({**search_spec, "limit": min(120, max(limit * 3, 45))})

        # Secondary fallback search by name if tag returned few stations (e.g. regional Marathi/Tamil)
        if len(raw_list) < limit and "tag" in search_spec:
            more = await self._query_stations({"name": search_spec["tag"], "limit": 50})
            raw_list = raw_list + more

        results: List[Dict[str, Any]] = []
        seen_names = set()
        for st in raw_list:
            norm = self.normalize_station(st, category_hint=cat_key)
            if not norm:
                continue
            name_key = norm["name"].lower()
            if name_key in seen_names:
                continue
            seen_names.add(name_key)
            results.append(norm)
            if len(results) >= max(limit, 30):
                break

        self._cache[f"cat:{cat_key}"] = (now, results)
        return results[:limit]

    async def search_stations(self, query: str, limit: int = 25) -> List[Dict[str, Any]]:
        q = (query or "").strip()
        if not q:
            return await self.get_stations_by_category("bollywood", limit=limit)

        q_low = q.lower()
        raw_by_name = await self._query_stations({"name": q, "limit": min(80, limit * 3)})
        raw_by_tag = await self._query_stations({"tag": q_low, "limit": min(60, limit * 2)})

        results: List[Dict[str, Any]] = []
        seen = set()
        for st in raw_by_name + raw_by_tag:
            norm = self.normalize_station(st, category_hint=q_low)
            if not norm:
                continue
            if norm["id"] in seen or norm["name"].lower() in seen:
                continue
            seen.add(norm["id"])
            seen.add(norm["name"].lower())
            results.append(norm)
            if len(results) >= limit:
                break
        return results


radio_service = RadioService()
