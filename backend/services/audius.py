import time
from typing import Any, Dict, List, Optional
import httpx

APP_NAME = "NimbusMusicPlayer"
AUDIUS_DISCOVERY_REGISTRY = "https://api.audius.co"
DISCOVERY_FALLBACK = "https://discoveryprovider.audius.co"
HOST_CACHE_TTL_SEC = 900.0
FEED_CACHE_TTL_SEC = 720.0
HTTP_TIMEOUT = httpx.Timeout(connect=5.0, read=10.0, write=10.0, pool=10.0)

_MOOD_AUDIO_PROFILES: Dict[str, tuple[float, float, float]] = {
    "peaceful": (0.52, 0.25, 0.45),
    "romantic": (0.62, 0.42, 0.55),
    "sentimental": (0.35, 0.34, 0.48),
    "tender": (0.45, 0.30, 0.46),
    "easygoing": (0.60, 0.40, 0.58),
    "yearning": (0.36, 0.52, 0.54),
    "sophisticated": (0.55, 0.48, 0.62),
    "sensual": (0.50, 0.52, 0.70),
    "cool": (0.58, 0.58, 0.72),
    "gritty": (0.32, 0.78, 0.64),
    "somber": (0.20, 0.28, 0.38),
    "melancholy": (0.22, 0.32, 0.42),
    "serious": (0.30, 0.55, 0.50),
    "brooding": (0.25, 0.60, 0.52),
    "fiery": (0.55, 0.88, 0.72),
    "defiant": (0.42, 0.84, 0.68),
    "aggressive": (0.35, 0.92, 0.66),
    "rowdy": (0.68, 0.88, 0.76),
    "excited": (0.82, 0.86, 0.78),
    "energizing": (0.76, 0.85, 0.75),
    "empowering": (0.72, 0.78, 0.70),
    "stirring": (0.56, 0.68, 0.58),
    "lively": (0.80, 0.78, 0.76),
    "upbeat": (0.84, 0.76, 0.78),
}

_GENRE_AUDIO_PROFILES: Dict[str, tuple[float, float, float, str]] = {
    "electronic": (0.62, 0.82, 0.78, "euphoric"),
    "hip-hop/rap": (0.54, 0.72, 0.80, "intense"),
    "pop": (0.72, 0.70, 0.74, "euphoric"),
    "r&b/soul": (0.58, 0.52, 0.72, "chill"),
    "lo-fi": (0.46, 0.32, 0.56, "chill"),
    "indie": (0.52, 0.56, 0.60, "chill"),
    "rock": (0.48, 0.80, 0.54, "intense"),
    "ambient": (0.42, 0.22, 0.36, "chill"),
    "acoustic": (0.56, 0.34, 0.52, "chill"),
    "jazz": (0.58, 0.44, 0.58, "chill"),
    "classical": (0.45, 0.28, 0.34, "chill"),
    "soundtrack": (0.48, 0.54, 0.42, "intense"),
    "world": (0.66, 0.62, 0.72, "euphoric"),
    "latin": (0.78, 0.76, 0.84, "euphoric"),
    "reggae": (0.74, 0.56, 0.78, "euphoric"),
    "metal": (0.32, 0.94, 0.46, "intense"),
}


class AudiusService:
    def __init__(self):
        self._cached_host: Optional[str] = None
        self._host_fetched_at: float = 0.0
        self._feed_cache: Dict[str, tuple[float, List[Dict[str, Any]]]] = {}

    async def get_discovery_host(self, force_refresh: bool = False) -> str:
        now = time.monotonic()
        if (
            not force_refresh
            and self._cached_host
            and (now - self._host_fetched_at) < HOST_CACHE_TTL_SEC
        ):
            return self._cached_host

        try:
            async with httpx.AsyncClient(timeout=HTTP_TIMEOUT, follow_redirects=True) as client:
                resp = await client.get(AUDIUS_DISCOVERY_REGISTRY)
                if resp.status_code == 200:
                    payload = resp.json()
                    hosts = payload.get("data") or []
                    for h in hosts:
                        if isinstance(h, str) and h.startswith("http"):
                            self._cached_host = h.rstrip("/")
                            self._host_fetched_at = now
                            return self._cached_host
        except Exception as e:
            print(f"[Audius] Discovery node lookup fallback ({e})")

        self._cached_host = DISCOVERY_FALLBACK
        self._host_fetched_at = now
        return self._cached_host

    async def _get_json(self, path: str, params: Dict[str, Any]) -> List[Dict[str, Any]]:
        host = await self.get_discovery_host()
        candidates = [host]
        if DISCOVERY_FALLBACK not in candidates:
            candidates.append(DISCOVERY_FALLBACK)
        if AUDIUS_DISCOVERY_REGISTRY not in candidates:
            candidates.append(AUDIUS_DISCOVERY_REGISTRY)

        async with httpx.AsyncClient(timeout=HTTP_TIMEOUT, follow_redirects=True) as client:
            for base_url in candidates:
                try:
                    resp = await client.get(f"{base_url}{path}", params=params)
                    if resp.status_code == 200:
                        data = resp.json().get("data")
                        if isinstance(data, list):
                            self._cached_host = base_url
                            self._host_fetched_at = time.monotonic()
                            return data
                except Exception as e:
                    print(f"[Audius] Request error on {base_url}{path}: {e}")
                    continue
        return []

    @staticmethod
    def normalize_track(raw: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        raw_id = str(raw.get("id") or "").strip()
        if not raw_id:
            return None
        if raw.get("is_delete") or raw.get("is_stream_gated"):
            return None
        if raw.get("is_streamable") is False:
            return None

        title = str(raw.get("title") or "Untitled Track").strip()
        user = raw.get("user") if isinstance(raw.get("user"), dict) else {}
        artist = str(user.get("name") or user.get("handle") or "Unknown Artist").strip()
        artist_handle = str(user.get("handle") or "").strip()

        genre = str(raw.get("genre") or "Single").strip()
        raw_mood = str(raw.get("mood") or "").strip()
        duration = int(raw.get("duration") or 0)

        art_obj = raw.get("artwork") if isinstance(raw.get("artwork"), dict) else {}
        artwork = (
            art_obj.get("480x480")
            or art_obj.get("1000x1000")
            or art_obj.get("150x150")
            or None
        )

        # Estimate realistic audio shader coordinates from Audius mood/genre/bpm
        genre_key = genre.lower()
        mood_key = raw_mood.lower()
        if mood_key in _MOOD_AUDIO_PROFILES:
            valence, energy, danceability = _MOOD_AUDIO_PROFILES[mood_key]
        elif genre_key in _GENRE_AUDIO_PROFILES:
            valence, energy, danceability, _ = _GENRE_AUDIO_PROFILES[genre_key]
        else:
            valence, energy, danceability = 0.60, 0.65, 0.68

        resolved_mood = (
            raw_mood.lower()
            if raw_mood
            else _GENRE_AUDIO_PROFILES.get(genre_key, (0.6, 0.65, 0.68, "euphoric" if energy >= 0.5 else "chill"))[3]
        )

        raw_bpm = raw.get("bpm")
        tempo = float(raw_bpm) if isinstance(raw_bpm, (int, float)) and 40 <= raw_bpm <= 220 else 118.0

        release_str = str(raw.get("release_date") or raw.get("created_at") or "2024")
        try:
            year = int(release_str[:4])
            if year < 1950 or year > 2030:
                year = 2024
        except ValueError:
            year = 2024

        play_count = int(raw.get("play_count") or 0)
        popularity = min(99, max(45, 55 + int(play_count / 2500))) if play_count > 0 else 75

        return {
            "id": f"audius_{raw_id}",
            "title": title,
            "name": title,
            "artist": artist,
            "artists": artist,
            "artist_handle": artist_handle,
            "album": genre or "Single",
            "duration": duration,
            "duration_ms": duration * 1000,
            "artwork": artwork,
            "artworkUrl": artwork,
            "genre": genre,
            "mood": resolved_mood,
            "stream_url": f"/api/full/stream/{raw_id}",
            "is_full_track": True,
            "source": "audius",
            "year": year,
            "decade": (year // 10) * 10,
            "popularity": popularity,
            "valence": valence,
            "energy": energy,
            "danceability": danceability,
            "tempo": tempo,
            "key": 0,
            "mode": 1,
        }

    async def get_trending_tracks(
        self,
        genre: Optional[str] = None,
        limit: int = 30,
        time_range: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        g_key = genre.strip() if genre and genre.strip() and genre.strip().lower() != "all" else "all"
        t_key = (time_range or "default").strip().lower()
        cache_key = f"trending:{g_key.lower()}:{t_key}"
        now = time.monotonic()
        cached = self._feed_cache.get(cache_key)
        if cached and (now - cached[0]) < FEED_CACHE_TTL_SEC and len(cached[1]) >= limit:
            return cached[1][:limit]

        params: Dict[str, Any] = {
            "app_name": APP_NAME,
            "limit": min(50, max(limit + 8, 30)),
        }
        if g_key != "all":
            params["genre"] = g_key
        if time_range in ("week", "month", "year", "allTime"):
            params["time"] = time_range

        raw_tracks = await self._get_json("/v1/tracks/trending", params)
        normalized: List[Dict[str, Any]] = []
        for item in raw_tracks:
            track = self.normalize_track(item)
            if track:
                normalized.append(track)

        if normalized:
            self._feed_cache[cache_key] = (now, normalized)
        return normalized[:limit]

    async def get_new_releases(
        self,
        genre: Optional[str] = None,
        language: Optional[str] = None,
        limit: int = 30,
    ) -> List[Dict[str, Any]]:
        lang_key = (language or "all").strip().lower()
        if lang_key in ("hindi", "marathi", "punjabi", "tamil", "telugu", "bollywood"):
            regional_tracks = await self.search_tracks(lang_key, limit=limit)
            if regional_tracks:
                return regional_tracks
        return await self.get_trending_tracks(genre=genre, limit=limit, time_range="week")

    async def search_tracks(self, query: str, limit: int = 30) -> List[Dict[str, Any]]:
        cleaned = (query or "").strip()
        if not cleaned:
            return await self.get_trending_tracks(limit=limit)

        cache_key = f"search:{cleaned.lower()}"
        now = time.monotonic()
        cached = self._feed_cache.get(cache_key)
        if cached and (now - cached[0]) < FEED_CACHE_TTL_SEC and len(cached[1]) >= limit:
            return cached[1][:limit]

        params: Dict[str, Any] = {
            "query": cleaned,
            "app_name": APP_NAME,
            "limit": min(50, max(limit + 8, 25)),
        }
        raw_tracks = await self._get_json("/v1/tracks/search", params)
        normalized: List[Dict[str, Any]] = []
        for item in raw_tracks:
            track = self.normalize_track(item)
            if track:
                normalized.append(track)

        if normalized:
            self._feed_cache[cache_key] = (now, normalized)
        return normalized[:limit]

    async def get_stream_url(self, track_id: str) -> str:
        clean_id = track_id[len("audius_"):] if track_id.startswith("audius_") else track_id
        host = await self.get_discovery_host()
        return f"{host}/v1/tracks/{clean_id}/stream?app_name={APP_NAME}"


audius_service = AudiusService()
