import asyncio
import mimetypes
import os
import sys
import time
from contextlib import asynccontextmanager
from typing import Optional, List, Dict, Any, Callable, Awaitable

# Ensure project root is in sys.path
PROJECT_ROOT = getattr(sys, "_MEIPASS", os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))
if PROJECT_ROOT not in sys.path:
    sys.path.insert(0, PROJECT_ROOT)


def _load_dotenv_files() -> None:
    """Load optional root .env / .env.local secrets safely without extra dependencies."""
    for fname in (".env", ".env.local"):
        fpath = os.path.join(PROJECT_ROOT, fname)
        if not os.path.isfile(fpath):
            continue
        try:
            with open(fpath, "r", encoding="utf-8") as f:
                for line in f:
                    stripped = line.strip()
                    if not stripped or stripped.startswith("#") or "=" not in stripped:
                        continue
                    key, val = stripped.split("=", 1)
                    key = key.strip()
                    val = val.strip().strip('"').strip("'")
                    if key and key not in os.environ and val:
                        os.environ[key] = val
        except Exception:
            pass


_load_dotenv_files()

# Register explicit MIME types for PWA assets (especially on Windows)
mimetypes.add_type("application/manifest+json", ".webmanifest")
mimetypes.add_type("application/javascript", ".js")
mimetypes.add_type("image/x-icon", ".ico")
mimetypes.add_type("image/png", ".png")
mimetypes.add_type("image/svg+xml", ".svg")

from fastapi import FastAPI, File, Form, HTTPException, Query, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse, FileResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from backend.paths import get_resource_path
from backend.services.catalog import catalog
from backend.services.itunes import itunes_service
from backend.services.proxy import (
    proxy_audio_stream,
    proxy_audius_stream,
    proxy_live_radio_stream,
    proxy_archive_stream,
)
from backend.services.artwork import artwork_service
from backend.services.audius import audius_service
from backend.services.youtube_music import youtube_music_service
from backend.services.local_music import local_music_service
from backend.services.radio import radio_service
from backend.services.archive import archive_service
from backend.services.categories import MUSIC_CATEGORIES, CATEGORY_BY_SLUG
from backend.services.apple_music import apple_music_service, AppleMusicConfigError
from backend.services.music_library import music_library_service
from backend.services.commercial_provider import (
    commercial_provider_service,
    CommercialProviderConfigError,
)

@asynccontextmanager
async def lifespan(app: FastAPI):
    print("[Nimbus Backend] Starting up and loading catalog...")
    catalog.initialize()
    music_library_service.initialize()
    local_music_service.ensure_starter_folders()
    local_tracks = local_music_service.scan_tracks()
    lib_status = music_library_service.get_licensing_status()
    print(
        f"[Nimbus Backend] Built-in library: {lib_status.get('verified_tracks', 0)} verified tracks "
        f"({lib_status.get('unverified_or_quarantined', 0)} quarantined); local folder: {len(local_tracks)} tracks."
    )
    
    # Prewarm top gallery tracks so initial view renders 100% with artworks immediately
    async def prewarm():
        try:
            top_tracks = catalog.get_gallery(limit=60)
            await artwork_service.batch_resolve(top_tracks)
            print(f"[Nimbus Backend] Artwork cache pre-warmed ({len(artwork_service._cache)} covers ready).")
        except Exception as e:
            print(f"[Nimbus Backend] Notice during artwork prewarm: {e}")

    asyncio.create_task(prewarm())
    yield
    print("[Nimbus Backend] Shutting down...")

app = FastAPI(
    title="Nimbus Music Engine API",
    description="Production-quality audio recommendation and streaming engine inspired by daydreamplayer.com",
    version="1.0.0",
    lifespan=lifespan
)

app.add_middleware(GZipMiddleware, minimum_size=1000)

# 12-minute in-memory response TTL cache for live feeds & searches (<20ms repeat latency)
RESPONSE_TTL_SEC = 720.0
_response_ttl_cache: Dict[str, tuple[float, Dict[str, Any]]] = {}


async def _get_or_set_ttl(
    cache_key: str,
    fetcher: Callable[[], Awaitable[Dict[str, Any]]],
    ttl_sec: float = RESPONSE_TTL_SEC,
) -> Dict[str, Any]:
    now = time.monotonic()
    cached = _response_ttl_cache.get(cache_key)
    if cached and (now - cached[0]) < ttl_sec:
        return cached[1]
    data = await fetcher()
    _response_ttl_cache[cache_key] = (now, data)
    return data

# Enable CORS for frontend development, Capacitor native mobile, and production
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "https://localhost",
        "http://localhost",
        "http://localhost:3000",
        "http://localhost:5173",
        "capacitor://localhost",
        "*",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["Content-Range", "Content-Length", "Accept-Ranges"]
)

@app.get("/api/health")
async def health():
    return {
        "status": "healthy",
        "service": "nimbus-backend",
        "tracks_loaded": len(catalog.df) if catalog.df is not None else 0,
    }


@app.get("/api/providers/status")
async def get_providers_status():
    apple_status = apple_music_service.get_status()
    commercial_status = commercial_provider_service.get_status()
    lib_status = music_library_service.get_licensing_status()
    return {
        "nimbus_builtin": {
            "enabled": True,
            "verified_tracks": lib_status.get("verified_tracks", 0),
            "offline_ready": True,
        },
        "commercial_online": commercial_status,
        "nimbus_discovery": {
            "enabled": True,
            "tracks_loaded": len(catalog.df) if catalog.df is not None else 0,
            "mode": "catalog_and_30s_preview",
        },
        "apple_music": apple_status,
        "local_library": {
            "enabled": True,
            "server_folders": local_music_service.get_categories().get("folders", []),
        },
        "audius": {"enabled": True},
        "youtube": youtube_music_service.get_status(),
        "live_radio": {"enabled": True},
        "internet_archive": {"enabled": True},
    }


@app.get("/api/music/catalog")
async def get_music_catalog(
    source: Optional[str] = Query(None, description="Filter by provider: nimbus_builtin, commercial_online, or all"),
    genre: Optional[str] = Query(None, description="Filter by normalized genre"),
    mood: Optional[str] = Query(None, description="Filter by normalized mood"),
    verified_only: bool = Query(True, description="Strictly return verified playable commercial tracks"),
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
):
    return music_library_service.query_catalog(
        source=source,
        genre=genre,
        mood=mood,
        verified_only=verified_only,
        limit=limit,
        offset=offset,
    )


@app.get("/api/music/search")
async def search_music_library(
    q: str = Query("", description="Search across title, artist, album, genre, and mood"),
    source: Optional[str] = Query(None, description="all | nimbus_builtin | commercial_online"),
    genre: Optional[str] = Query(None),
    mood: Optional[str] = Query(None),
    limit: int = Query(30, ge=1, le=100),
    offset: int = Query(0, ge=0),
):
    local_res = music_library_service.search(
        query=q,
        source=source,
        genre=genre,
        mood=mood,
        limit=limit,
        offset=offset,
    )
    online_tracks: List[Dict[str, Any]] = []
    online_error: Optional[str] = None
    online_configured = commercial_provider_service.get_status().get("configured", False)

    if source in (None, "", "all", "commercial_online") and q.strip() and online_configured:
        try:
            online_res = await commercial_provider_service.search_tracks(q, limit=min(15, limit), offset=offset)
            online_tracks = online_res.get("tracks", [])
            online_error = online_res.get("error")
        except CommercialProviderConfigError as exc:
            online_error = str(exc)

    combined = local_res["tracks"] if source == "commercial_online" and not online_tracks else [*local_res["tracks"], *online_tracks]
    if source == "commercial_online":
        combined = [*[t for t in local_res["tracks"] if t.get("provider") == "commercial_online"], *online_tracks]

    return {
        "query": q,
        "total": local_res["total"] + len(online_tracks),
        "limit": limit,
        "offset": offset,
        "has_more": local_res["has_more"],
        "commercial_online_configured": online_configured,
        "commercial_online_error": online_error,
        "tracks": combined,
    }


@app.get("/api/music/genres")
async def get_music_genres():
    return {"genres": music_library_service.get_genres()}


@app.get("/api/music/moods")
async def get_music_moods():
    return {"moods": music_library_service.get_moods()}


@app.get("/api/music/providers")
async def get_music_providers():
    lib_status = music_library_service.get_licensing_status()
    return {
        "providers": [
            {
                "id": "nimbus_builtin",
                "name": "Nimbus Built-In Offline Library",
                "enabled": True,
                "configured": True,
                "offline_permitted": True,
                "territory": "Worldwide",
                "track_count": lib_status.get("verified_tracks", 0),
                "rights_verified": True,
            },
            {
                **commercial_provider_service.get_status(),
                "id": "commercial_online",
                "enabled": commercial_provider_service.get_status().get("configured", False),
            },
            {
                "id": "apple_music",
                "name": "Apple Music (MusicKit User Subscription)",
                "enabled": apple_music_service.get_status().get("configured", False),
                **apple_music_service.get_status(),
                "offline_permitted": False,
            },
            {
                "id": "youtube",
                "name": "Official YouTube IFrame (Data API v3)",
                **youtube_music_service.get_status(),
            },
        ]
    }


@app.get("/api/music/licensing-status")
async def get_music_licensing_status():
    return music_library_service.get_licensing_status()


@app.get("/api/music/commercial/stream/{track_id}")
async def get_commercial_online_stream(track_id: str):
    clean_id = track_id[3:] if track_id.startswith("7d_") else track_id
    try:
        return commercial_provider_service.get_authorized_stream_reference(clean_id)
    except CommercialProviderConfigError as exc:
        return JSONResponse(
            status_code=503,
            content={
                "configured": False,
                "error": str(exc),
                "missing": exc.missing,
            },
        )


@app.get("/api/apple-music/developer-token")
async def get_apple_music_developer_token():
    try:
        return apple_music_service.generate_developer_token()
    except AppleMusicConfigError as exc:
        return JSONResponse(
            status_code=503,
            content={
                "configured": False,
                "error": str(exc),
                "missing": exc.missing,
                "setup_hint": "Set APPLE_TEAM_ID, APPLE_KEY_ID, and APPLE_PRIVATE_KEY_PATH (or APPLE_PRIVATE_KEY) on the backend.",
            },
        )


@app.get("/api/apple-music/search")
async def search_apple_music_catalog(
    q: str = Query("", description="Apple Music catalog search query"),
    storefront: str = Query("us", description="Apple Music storefront (e.g. us, in, gb)"),
    limit: int = Query(12, ge=1, le=25),
):
    try:
        return await apple_music_service.search_catalog(q, storefront=storefront, limit=limit)
    except AppleMusicConfigError as exc:
        return JSONResponse(
            status_code=503,
            content={
                "configured": False,
                "error": str(exc),
                "missing": exc.missing,
                "tracks": [],
            },
        )

@app.get("/api/search")
async def search(
    q: str = Query("", description="Search term for title and artist"),
    limit: int = Query(8, ge=1, le=50, description="Max results")
):
    results = catalog.search(query=q, limit=limit)
    enriched = []
    for t in results:
        tc = dict(t)
        tc["artworkUrl"] = artwork_service.get_cached(t["id"])
        enriched.append(tc)
    return {"query": q, "count": len(enriched), "tracks": enriched}

@app.get("/api/track/{track_id}")
async def get_track(track_id: str):
    track = catalog.get_track(track_id)
    if not track:
        raise HTTPException(status_code=404, detail=f"Track ID '{track_id}' not found.")
    tc = dict(track)
    tc["artworkUrl"] = artwork_service.get_cached(track_id)
    return tc

@app.get("/api/recommend/{track_id}")
async def recommend(
    track_id: str,
    k: int = Query(8, ge=1, le=20, description="Number of recommendations")
):
    track = catalog.get_track(track_id)
    if not track:
        raise HTTPException(status_code=404, detail=f"Track ID '{track_id}' not found.")
    
    seed = dict(track)
    seed["artworkUrl"] = artwork_service.get_cached(track_id)

    recommendations = catalog.recommend(track_id, k=k)
    enriched_recs = []
    missing_for_resolve = []
    for r in recommendations:
        rc = dict(r)
        art = artwork_service.get_cached(r["id"])
        if art:
            rc["artworkUrl"] = art
        else:
            missing_for_resolve.append(rc)
        enriched_recs.append(rc)

    if missing_for_resolve:
        resolved = await artwork_service.batch_resolve(missing_for_resolve)
        for rc in enriched_recs:
            if not rc.get("artworkUrl") and rc["id"] in resolved:
                rc["artworkUrl"] = resolved[rc["id"]]

    return {
        "seed_track": seed,
        "k": len(enriched_recs),
        "recommendations": enriched_recs
    }

@app.get("/api/gallery")
async def get_gallery(
    genre: Optional[str] = Query(None, description="Genre category (pop, rock, hip-hop, electronic, acoustic, jazz, classical, indie)"),
    mood: Optional[str] = Query(None, description="Mood bucket (euphoric, chill, melancholic, intense)"),
    decade: Optional[int] = Query(None, description="Decade (e.g. 1970, 1980, 1990, 2000, 2010, 2020)"),
    limit: int = Query(60, ge=1, le=120, description="Max results")
):
    tracks = catalog.get_gallery(genre=genre, mood=mood, decade=decade, limit=limit)
    enriched = []
    missing_for_resolve = []
    for t in tracks:
        tc = dict(t)
        art = artwork_service.get_cached(t["id"])
        if art:
            tc["artworkUrl"] = art
        else:
            missing_for_resolve.append(tc)
        enriched.append(tc)

    # Concurrently resolve top missing items (up to 30) for fast immediate display
    if missing_for_resolve:
        resolved = await artwork_service.batch_resolve(missing_for_resolve[:30])
        for tc in enriched:
            if not tc.get("artworkUrl") and tc["id"] in resolved:
                tc["artworkUrl"] = resolved[tc["id"]]

    return {
        "genre": genre,
        "mood": mood,
        "decade": decade,
        "count": len(enriched),
        "tracks": enriched
    }

@app.get("/api/catalog/genres")
async def get_catalog_genres():
    genres = catalog.get_genres()
    return {"count": len(genres), "genres": genres}


class MixRequest(BaseModel):
    valence: float = Field(0.5, ge=0.0, le=1.0)
    energy: float = Field(0.5, ge=0.0, le=1.0)
    danceability: float = Field(0.5, ge=0.0, le=1.0)
    acousticness: float = Field(0.5, ge=0.0, le=1.0)
    tempo: float = Field(120.0, ge=40.0, le=220.0)
    limit: int = Field(20, ge=1, le=50)
    genre: Optional[str] = Field(None, description="Optional explicit or inferred genre filter")


async def _enrich_artworks(tracks: List[Dict[str, Any]], resolve_limit: int = 20) -> List[Dict[str, Any]]:
    """Populate cached artworkUrls and concurrently resolve top missing covers."""
    enriched: List[Dict[str, Any]] = []
    missing: List[Dict[str, Any]] = []
    for t in tracks:
        tc = dict(t)
        if tc.get("artworkUrl") or tc.get("artwork"):
            tc["artworkUrl"] = tc.get("artworkUrl") or tc.get("artwork")
            enriched.append(tc)
            continue
        art = artwork_service.get_cached(tc["id"])
        if art:
            tc["artworkUrl"] = art
        else:
            missing.append(tc)
        enriched.append(tc)

    if missing and resolve_limit > 0:
        resolved = await artwork_service.batch_resolve(missing[:resolve_limit])
        for tc in enriched:
            if not tc.get("artworkUrl") and tc["id"] in resolved:
                tc["artworkUrl"] = resolved[tc["id"]]
    return enriched


@app.post("/api/mix")
async def create_vibe_mix(req: MixRequest):
    tracks = catalog.mix(
        valence=req.valence,
        energy=req.energy,
        danceability=req.danceability,
        acousticness=req.acousticness,
        tempo=req.tempo,
        limit=req.limit,
        genre=req.genre,
    )
    enriched = await _enrich_artworks(tracks, resolve_limit=20)
    return {"count": len(enriched), "tracks": enriched}


class MadeForYouRequest(BaseModel):
    liked_ids: List[str] = Field(default_factory=list)
    recent_ids: List[str] = Field(default_factory=list)
    genre: Optional[str] = Field(None, description="Optional genre filter")
    languages: List[str] = Field(default_factory=list, description="Preferred music languages")


@app.post("/api/made-for-you")
async def get_made_for_you(req: MadeForYouRequest):
    resolved_genre = req.genre
    if not resolved_genre and req.languages:
        indian_langs = {"hindi", "marathi", "punjabi", "tamil", "telugu"}
        lowered = {l.strip().lower() for l in req.languages}
        if lowered & indian_langs and "all" not in lowered and not (req.liked_ids or req.recent_ids):
            resolved_genre = "indian"

    payload = catalog.made_for_you(liked_ids=req.liked_ids, recent_ids=req.recent_ids, genre=resolved_genre)

    payload["discover_weekly"]["tracks"] = await _enrich_artworks(
        payload["discover_weekly"]["tracks"], resolve_limit=12
    )
    for mix in payload["daily_mixes"]:
        mix["tracks"] = await _enrich_artworks(mix["tracks"], resolve_limit=6)
    payload["on_repeat"]["tracks"] = await _enrich_artworks(
        payload["on_repeat"]["tracks"], resolve_limit=10
    )
    return payload


@app.get("/api/radio/stations")
@app.get("/api/radio-live/stations")
async def list_live_radio_stations(
    category: str = Query("bollywood", description="Radio tag or language category"),
    limit: int = Query(25, ge=1, le=50),
):
    cat_key = category.strip().lower()

    async def _fetch() -> Dict[str, Any]:
        stations = await radio_service.get_stations_by_category(category=category, limit=limit)
        return {"category": category, "count": len(stations), "tracks": stations}

    return await _get_or_set_ttl(f"radio:stations:{cat_key}:{limit}", _fetch)


@app.get("/api/radio/{track_id}")
async def get_song_radio(
    track_id: str,
    limit: int = Query(25, ge=1, le=50, description="Number of radio tracks"),
    genre: Optional[str] = Query(None, description="Optional genre fallback for non-catalog tracks"),
):
    if track_id.startswith("audius_"):
        pool = await audius_service.get_trending_tracks(genre=genre, limit=min(50, limit + 5))
        tracks = [t for t in pool if t["id"] != track_id][:limit]
        return {"seed_id": track_id, "count": len(tracks), "tracks": tracks}

    if track_id.startswith("radio_"):
        pool = await radio_service.get_stations_by_category(category=genre or "bollywood", limit=min(40, limit + 5))
        tracks = [t for t in pool if t["id"] != track_id][:limit]
        return {"seed_id": track_id, "count": len(tracks), "tracks": tracks}

    if track_id.startswith("archive_"):
        pool = await archive_service.browse(category=genre or "classical", limit=min(40, limit + 5))
        tracks = [t for t in pool if t["id"] != track_id][:limit]
        return {"seed_id": track_id, "count": len(tracks), "tracks": tracks}

    if track_id.startswith("local_") or track_id.startswith("local-"):
        cat_tracks = catalog.get_genre_tracks([genre or "pop"], limit=limit) if genre else catalog.get_gallery(limit=limit)
        enriched_local = await _enrich_artworks(cat_tracks, resolve_limit=16)
        return {"seed_id": track_id, "count": len(enriched_local), "tracks": enriched_local}

    tracks = catalog.radio(track_id=track_id, limit=limit)
    if tracks is None:
        raise HTTPException(status_code=404, detail=f"Track ID '{track_id}' not found.")

    enriched = await _enrich_artworks(tracks, resolve_limit=16)
    return {"seed_id": track_id, "count": len(enriched), "tracks": enriched}


@app.get("/api/artist/{artist_name}")
async def get_artist_profile(artist_name: str):
    decoded_name = artist_name.strip()
    catalog_data, audius_results = await asyncio.gather(
        asyncio.to_thread(catalog.artist_profile, decoded_name),
        audius_service.search_tracks(decoded_name, limit=15),
    )

    q_low = decoded_name.lower()
    audius_matches = [
        t for t in audius_results
        if q_low in str(t.get("artist") or t.get("artists") or "").lower()
    ]
    catalog_tracks = await _enrich_artworks(catalog_data["tracks"], resolve_limit=15)

    combined_tracks = audius_matches + catalog_tracks
    # Enrich sample tracks inside fans_also_like for circular artist avatars
    sample_tracks = [f["sample_track"] for f in catalog_data.get("fans_also_like", []) if f.get("sample_track")]
    if sample_tracks:
        enriched_samples = await _enrich_artworks(sample_tracks, resolve_limit=8)
        art_map = {s["id"]: s.get("artworkUrl") for s in enriched_samples}
        for fan in catalog_data["fans_also_like"]:
            st = fan.get("sample_track")
            if st and st["id"] in art_map:
                st["artworkUrl"] = art_map[st["id"]]
                fan["artworkUrl"] = art_map[st["id"]]

    catalog_data["tracks"] = combined_tracks
    catalog_data["count"] = len(combined_tracks)
    return catalog_data


@app.get("/api/artworks")
async def get_artworks(ids: str = Query(..., description="Comma-separated track IDs")):
    track_ids = [i.strip() for i in ids.split(",") if i.strip()]
    tracks = []
    for tid in track_ids:
        t = catalog.get_track(tid)
        if t:
            tracks.append(t)
        else:
            tracks.append({"id": tid})
    results = await artwork_service.batch_resolve(tracks)
    return {"artworks": results}

@app.get("/api/preview/{track_id}")
async def get_preview(track_id: str):
    track = catalog.get_track(track_id)
    if not track:
        raise HTTPException(status_code=404, detail=f"Track ID '{track_id}' not found.")
    
    preview_info = await itunes_service.get_preview(
        track_id=track_id,
        title=track["name"],
        artist=track["artists"]
    )
    if preview_info.get("artworkUrl"):
        artwork_service._cache[track_id] = preview_info["artworkUrl"]
    elif track_id in artwork_service._cache:
        preview_info["artworkUrl"] = artwork_service._cache[track_id]
        
    return preview_info

@app.get("/api/stream")
async def stream_audio(
    url: str = Query(..., description="Apple preview audio URL"),
    request: Request = None
):
    return await proxy_audio_stream(url, request)


# ---------------------------------------------------------------------------
# Full-Length Live Streaming (Audius Public API + TTL Cache + Byte Ranges)
# ---------------------------------------------------------------------------
@app.get("/api/full/trending")
async def get_full_trending(
    genre: Optional[str] = Query(None, description="Audius genre filter"),
    limit: int = Query(30, ge=1, le=50, description="Max results"),
):
    g_key = (genre or "all").strip().lower()
    return await _get_or_set_ttl(
        f"live:trending:{g_key}:{limit}",
        lambda: _build_audius_trending(genre=genre, limit=limit),
    )


async def _build_audius_trending(genre: Optional[str], limit: int) -> Dict[str, Any]:
    tracks = await audius_service.get_trending_tracks(genre=genre, limit=limit)
    return {"genre": genre or "all", "count": len(tracks), "tracks": tracks}


@app.get("/api/live/trending")
async def get_live_trending(
    genre: Optional[str] = Query(None, description="Optional genre filter"),
    language: Optional[str] = Query(None, description="Preferred language (hindi, marathi, punjabi, tamil, telugu, english, all)"),
    limit: int = Query(30, ge=1, le=50),
):
    g_key = (genre or "all").strip().lower()
    l_key = (language or "all").strip().lower()

    async def _fetch() -> Dict[str, Any]:
        if l_key in ("hindi", "marathi", "punjabi", "tamil", "telugu") and g_key == "all":
            tracks = await audius_service.search_tracks(query=l_key, limit=limit)
            if not tracks:
                tracks = await audius_service.get_trending_tracks(genre=genre, limit=limit)
        else:
            tracks = await audius_service.get_trending_tracks(genre=genre, limit=limit)
        return {"genre": genre or "all", "language": l_key, "count": len(tracks), "tracks": tracks}

    return await _get_or_set_ttl(f"live:trending_lang:{g_key}:{l_key}:{limit}", _fetch)


@app.get("/api/live/new-releases")
async def get_live_new_releases(
    genre: Optional[str] = Query(None, description="Optional genre filter"),
    language: Optional[str] = Query(None, description="Preferred music language"),
    limit: int = Query(24, ge=1, le=50),
):
    g_key = (genre or "all").strip().lower()
    l_key = (language or "all").strip().lower()

    async def _fetch() -> Dict[str, Any]:
        audius_res, yt_res = await asyncio.gather(
            audius_service.get_new_releases(genre=genre, language=l_key, limit=limit),
            youtube_music_service.get_trending(language=l_key, region="IN", limit=min(12, limit)),
            return_exceptions=True,
        )
        audius_tracks = audius_res if isinstance(audius_res, list) else []
        yt_tracks = yt_res.get("tracks", []) if isinstance(yt_res, dict) else []
        merged: List[Dict[str, Any]] = []
        seen = set()
        for t in [*yt_tracks[:8], *audius_tracks]:
            if t["id"] not in seen:
                seen.add(t["id"])
                merged.append(t)
        return {
            "genre": g_key,
            "language": l_key,
            "count": len(merged[:limit]),
            "tracks": merged[:limit],
            "youtube_configured": bool(youtube_music_service.get_api_key()),
        }

    return await _get_or_set_ttl(f"live:new_releases:{g_key}:{l_key}:{limit}", _fetch)


@app.get("/api/full/search")
@app.get("/api/live/search")
async def search_full_tracks(
    q: str = Query("", description="Search query for full-length tracks"),
    limit: int = Query(30, ge=1, le=50, description="Max results"),
):
    q_key = q.strip().lower()

    async def _fetch() -> Dict[str, Any]:
        tracks = await audius_service.search_tracks(query=q, limit=limit)
        return {"query": q, "count": len(tracks), "tracks": tracks}

    return await _get_or_set_ttl(f"live:search:{q_key}:{limit}", _fetch)


@app.get("/api/full/stream/{track_id}")
@app.get("/api/live/stream/{track_id}")
async def stream_full_track(track_id: str, request: Request):
    stream_url = await audius_service.get_stream_url(track_id)
    return await proxy_audius_stream(stream_url, request)


# ---------------------------------------------------------------------------
# Official YouTube Data API v3 (Legal IFrame Player Only — Zero Downloading)
# ---------------------------------------------------------------------------
@app.get("/api/youtube/status")
async def get_youtube_status():
    return youtube_music_service.get_status()


@app.get("/api/youtube/trending")
async def get_youtube_trending(
    language: str = Query("all", description="Preferred language (hindi, marathi, punjabi, tamil, telugu, english, all)"),
    region: str = Query("IN", description="ISO country code (e.g. IN, US)"),
    limit: int = Query(20, ge=1, le=30),
):
    return await _get_or_set_ttl(
        f"yt:trending:{language.lower()}:{region.upper()}:{limit}",
        lambda: youtube_music_service.get_trending(language=language, region=region, limit=limit),
    )


@app.get("/api/youtube/search")
async def search_youtube_music(
    q: str = Query("", description="Song or artist search query"),
    language: str = Query("all", description="Optional language filter"),
    limit: int = Query(20, ge=1, le=30),
):
    return await _get_or_set_ttl(
        f"yt:search:{q.strip().lower()}:{language.lower()}:{limit}",
        lambda: youtube_music_service.search(query=q, language=language, limit=limit),
    )


# ---------------------------------------------------------------------------
# Live Music Radio Stations (Radio Browser Public API)
# ---------------------------------------------------------------------------
@app.get("/api/radio-live/search")
async def search_live_radio_stations(
    q: str = Query("", description="Station name, language, or tag"),
    limit: int = Query(25, ge=1, le=50),
):
    q_key = q.strip().lower()

    async def _fetch() -> Dict[str, Any]:
        stations = await radio_service.search_stations(query=q, limit=limit)
        return {"query": q, "count": len(stations), "tracks": stations}

    return await _get_or_set_ttl(f"radio:search:{q_key}:{limit}", _fetch)


@app.get("/api/radio-live/stream")
async def stream_live_radio(
    url: str = Query(..., description="Resolved HTTPS radio stream URL"),
    request: Request = None,
):
    return await proxy_live_radio_stream(url, request)


# ---------------------------------------------------------------------------
# Classic, World & Instrumental Audio (Internet Archive Public API)
# ---------------------------------------------------------------------------
@app.get("/api/archive/browse")
async def browse_archive_audio(
    category: str = Query("classical", description="Archive collection category"),
    limit: int = Query(20, ge=1, le=40),
):
    tracks = await archive_service.browse(category=category, limit=limit)
    return {"category": category, "count": len(tracks), "tracks": tracks}


@app.get("/api/archive/search")
async def search_archive_audio(
    q: str = Query("", description="Archive audio search query"),
    limit: int = Query(20, ge=1, le=40),
):
    tracks = await archive_service.search(query=q, limit=limit)
    return {"query": q, "count": len(tracks), "tracks": tracks}


@app.get("/api/archive/stream")
async def stream_archive_audio(
    url: str = Query(..., description="Resolved archive.org audio file URL"),
    request: Request = None,
):
    return await proxy_archive_stream(url, request)


# ---------------------------------------------------------------------------
# Unified "Browse by Music Type" (Catalog + Audius + Radio + Archive + Local)
# ---------------------------------------------------------------------------
@app.get("/api/categories")
async def list_music_categories():
    regional = [c for c in MUSIC_CATEGORIES if c["group"] == "regional"]
    genres = [c for c in MUSIC_CATEGORIES if c["group"] == "genres"]
    vibes = [c for c in MUSIC_CATEGORIES if c["group"] == "vibes"]
    return {
        "count": len(MUSIC_CATEGORIES),
        "categories": MUSIC_CATEGORIES,
        "groups": {
            "regional": regional,
            "genres": genres,
            "vibes": vibes,
        },
    }


@app.get("/api/categories/{slug}")
async def get_category_feed(
    slug: str,
    limit: int = Query(30, ge=1, le=60),
):
    cat = CATEGORY_BY_SLUG.get(slug.strip().lower())
    if not cat:
        raise HTTPException(status_code=404, detail=f"Unknown music category '{slug}'.")

    return await _get_or_set_ttl(
        f"category:{cat['slug']}:{limit}",
        lambda: _build_category_feed(cat, limit),
    )


async def _build_category_feed(cat: Dict[str, Any], limit: int) -> Dict[str, Any]:

    cat_genres: List[str] = cat.get("catalog_genres", [])
    cat_terms: List[str] = cat.get("catalog_terms", [])
    cat_decades: List[int] = cat.get("catalog_decades", [])
    audius_genre: Optional[str] = cat.get("audius_genre")
    archive_cat: Optional[str] = cat.get("archive_category")
    radio_tags: List[str] = cat.get("radio_tags", [])
    local_folders: List[str] = [f.lower() for f in cat.get("local_folders", [])]

    async def load_audius():
        if not audius_genre:
            return []
        return await audius_service.get_trending_tracks(genre=audius_genre, limit=12)

    async def load_archive():
        if not archive_cat:
            return []
        return await archive_service.browse(category=archive_cat, limit=12)

    async def load_radio():
        if not radio_tags:
            return []
        batches = await asyncio.gather(
            *[radio_service.get_stations_by_category(category=tag, limit=8) for tag in radio_tags[:4]],
            return_exceptions=True,
        )
        stations: List[Dict[str, Any]] = []
        seen_ids = set()
        for batch in batches:
            if isinstance(batch, list):
                for st in batch:
                    if st["id"] not in seen_ids:
                        seen_ids.add(st["id"])
                        stations.append(st)
        return stations[:16]

    def load_catalog() -> List[Dict[str, Any]]:
        results: List[Dict[str, Any]] = []
        seen_c = set()
        if cat_genres:
            for item in catalog.get_genre_tracks(cat_genres, limit=limit):
                if item["id"] not in seen_c:
                    seen_c.add(item["id"])
                    results.append(item)
        for dec in cat_decades:
            for item in catalog.get_gallery(decade=dec, limit=max(10, limit // max(1, len(cat_decades)))):
                if item["id"] not in seen_c:
                    seen_c.add(item["id"])
                    results.append(item)
        for term in cat_terms:
            for item in catalog.search(query=term, limit=8):
                if item["id"] not in seen_c:
                    seen_c.add(item["id"])
                    results.append(item)
        return results[:limit]

    audius_tracks, archive_tracks, radio_stations, catalog_tracks_raw = await asyncio.gather(
        load_audius(),
        load_archive(),
        load_radio(),
        asyncio.to_thread(load_catalog),
    )

    catalog_tracks = await _enrich_artworks(catalog_tracks_raw, resolve_limit=16)

    local_matches: List[Dict[str, Any]] = []
    if local_folders:
        for lt in local_music_service.scan_tracks():
            if (lt.get("folder") or "").lower() in local_folders or (lt.get("genre") or "").lower() in local_folders:
                local_matches.append(lt)

    # Interleave full playable streams cleanly with curated multi-genre catalog picks
    merged: List[Dict[str, Any]] = []
    seen_all = set()
    for pool in (local_matches, audius_tracks, archive_tracks, catalog_tracks, radio_stations):
        for item in pool:
            if item["id"] not in seen_all:
                seen_all.add(item["id"])
                merged.append(item)

    return {
        "category": cat,
        "count": len(merged[:limit]),
        "tracks": merged[:limit],
        "live_stations": radio_stations,
    }


# ---------------------------------------------------------------------------
# Local Music Folder Scanner & Upload (music/ with mutagen ID3 metadata)
# ---------------------------------------------------------------------------
@app.get("/api/local/tracks")
async def list_local_tracks():
    tracks = local_music_service.scan_tracks()
    return {"count": len(tracks), "tracks": tracks}


@app.get("/api/local/categories")
async def list_local_categories():
    return local_music_service.get_categories()


@app.get("/api/local/stream/{track_id}")
async def stream_local_track(track_id: str, request: Request):
    return local_music_service.stream_track(track_id, request)


@app.get("/api/local/artwork/{track_id}")
async def get_local_artwork(track_id: str):
    art = local_music_service.get_artwork(track_id)
    if not art:
        raise HTTPException(status_code=404, detail="No embedded artwork found for this track.")
    data, mime = art
    return Response(
        content=data,
        media_type=mime,
        headers={
            "Cache-Control": "public, max-age=86400",
            "Access-Control-Allow-Origin": "*",
        },
    )


@app.post("/api/local/upload")
async def upload_local_track(
    file: UploadFile = File(...),
    folder: Optional[str] = Form(None),
):
    content = await file.read()
    track = local_music_service.save_upload(file.filename or "uploaded.mp3", content, folder=folder)
    return {"track": track}

@app.get("/music/{subpath:path}")
async def serve_builtin_music_asset(subpath: str):
    clean = subpath.lstrip("/").replace("\\", "/")
    if ".." in clean.split("/"):
        raise HTTPException(status_code=400, detail="Invalid asset path")

    candidates = [
        os.path.abspath(get_resource_path("frontend", "public", "music")),
        os.path.abspath(get_resource_path("frontend", "dist", "music")),
    ]
    for base_dir in candidates:
        candidate = os.path.abspath(os.path.join(base_dir, clean))
        if candidate.startswith(base_dir + os.sep) and os.path.isfile(candidate):
            ext = os.path.splitext(candidate)[1].lower()
            mtype = MIME_OVERRIDES.get(ext) or mimetypes.guess_type(candidate)[0]
            headers = {"Access-Control-Allow-Origin": "*", "Cache-Control": "public, max-age=86400"}
            return FileResponse(candidate, media_type=mtype, headers=headers)

    raise HTTPException(status_code=404, detail="Music asset not found")


# Mount frontend dist static files if built
frontend_dist = os.path.abspath(get_resource_path("frontend", "dist"))
MIME_OVERRIDES = {
    ".webmanifest": "application/manifest+json",
    ".js": "application/javascript",
    ".mjs": "application/javascript",
    ".css": "text/css",
    ".html": "text/html",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".mp3": "audio/mpeg",
    ".ico": "image/x-icon",
    ".svg": "image/svg+xml",
    ".json": "application/json",
    ".md": "text/markdown",
    ".woff2": "font/woff2",
}
NO_CACHE_FILES = {"sw.js", "registerSW.js", "manifest.webmanifest"}

if os.path.exists(frontend_dist):
    assets_dir = os.path.join(frontend_dist, "assets")
    if os.path.exists(assets_dir):
        app.mount("/assets", StaticFiles(directory=assets_dir), name="assets")

    @app.get("/{full_path:path}")
    async def serve_spa(full_path: str):
        if full_path.startswith("api/"):
            raise HTTPException(status_code=404, detail="API route not found")

        clean_path = full_path.lstrip("/")
        if clean_path:
            candidate = os.path.abspath(os.path.join(frontend_dist, clean_path))
            if candidate.startswith(frontend_dist + os.sep) and os.path.isfile(candidate):
                ext = os.path.splitext(candidate)[1].lower()
                media_type = MIME_OVERRIDES.get(ext)
                headers = {"Cache-Control": "no-cache"} if clean_path in NO_CACHE_FILES else {}
                return FileResponse(candidate, media_type=media_type, headers=headers)
            if os.path.splitext(clean_path)[1]:
                raise HTTPException(status_code=404, detail="Static file not found")

        return FileResponse(os.path.join(frontend_dist, "index.html"), media_type="text/html")

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("backend.main:app", host="127.0.0.1", port=8000, reload=True)
