import hashlib
import os
import time
import urllib.parse
from typing import Any, Dict, List, Optional, Tuple

import httpx
import jwt
from cryptography.hazmat.primitives.serialization import load_pem_private_key

from backend.paths import get_resource_path

# 12 hours token lifetime (well inside Apple's 6-month / 15777000s maximum)
DEFAULT_TOKEN_TTL_SEC = 43200
REFRESH_MARGIN_SEC = 120


class AppleMusicConfigError(RuntimeError):
    """Raised when Apple Music developer credentials are missing or invalid."""

    def __init__(self, message: str, missing: Optional[List[str]] = None):
        super().__init__(message)
        self.missing = missing or []


class AppleMusicService:
    def __init__(self):
        self._cached_token: Optional[str] = None
        self._cached_exp: int = 0
        self._cache_fingerprint: Optional[str] = None

    def _read_config(self) -> Tuple[str, str, str, Optional[str], Optional[str]]:
        team_id = (os.environ.get("APPLE_TEAM_ID") or "").strip()
        key_id = (os.environ.get("APPLE_KEY_ID") or "").strip()
        media_id = (os.environ.get("APPLE_MEDIA_ID") or "").strip()
        key_path_env = (os.environ.get("APPLE_PRIVATE_KEY_PATH") or "").strip()
        key_inline = (os.environ.get("APPLE_PRIVATE_KEY") or "").strip()

        private_pem: Optional[str] = None
        key_error: Optional[str] = None

        if key_inline:
            private_pem = key_inline.replace("\\n", "\n").strip()
        elif key_path_env:
            resolved_path = key_path_env
            if not os.path.isabs(resolved_path):
                candidate = get_resource_path(resolved_path)
                if os.path.exists(candidate):
                    resolved_path = candidate
            if os.path.isfile(resolved_path):
                try:
                    with open(resolved_path, "r", encoding="utf-8") as f:
                        private_pem = f.read().strip()
                except Exception as exc:
                    key_error = f"Unable to read APPLE_PRIVATE_KEY_PATH ({exc})"
            else:
                key_error = f"APPLE_PRIVATE_KEY_PATH file not found: {key_path_env}"

        return team_id, key_id, media_id, private_pem, key_error

    def _missing_fields(self, team_id: str, key_id: str, private_pem: Optional[str]) -> List[str]:
        missing: List[str] = []
        if not team_id:
            missing.append("APPLE_TEAM_ID")
        if not key_id:
            missing.append("APPLE_KEY_ID")
        if not private_pem:
            missing.append("APPLE_PRIVATE_KEY_PATH (or APPLE_PRIVATE_KEY)")
        return missing

    def clear_cache(self) -> None:
        self._cached_token = None
        self._cached_exp = 0
        self._cache_fingerprint = None

    def get_status(self) -> Dict[str, Any]:
        team_id, key_id, media_id, private_pem, key_error = self._read_config()
        missing = self._missing_fields(team_id, key_id, private_pem)
        key_valid = False
        error_msg = key_error

        if private_pem and not error_msg:
            try:
                load_pem_private_key(private_pem.encode("utf-8"), password=None)
                key_valid = True
            except Exception as exc:
                error_msg = f"Invalid ES256 private key PEM: {exc}"

        configured = len(missing) == 0 and key_valid and not error_msg
        now = int(time.time())
        token_active = bool(self._cached_token and (self._cached_exp - now) > REFRESH_MARGIN_SEC)

        return {
            "configured": configured,
            "has_team_id": bool(team_id),
            "has_key_id": bool(key_id),
            "has_media_id": bool(media_id),
            "has_private_key": bool(private_pem) and key_valid,
            "missing": missing,
            "error": error_msg,
            "token_cached": token_active,
            "token_expires_at": self._cached_exp if token_active else None,
            "setup_steps": [
                "Create a MusicKit App ID & Media ID in the Apple Developer Portal.",
                "Generate an Apple MusicKit ES256 private key (.p8) and copy your Key ID & Team ID.",
                "Set APPLE_TEAM_ID, APPLE_KEY_ID, APPLE_MEDIA_ID, and APPLE_PRIVATE_KEY_PATH (or APPLE_PRIVATE_KEY) in root .env.",
                "Restart the FastAPI backend and connect an eligible Apple Music subscriber account in Provider Settings.",
            ],
        }

    def generate_developer_token(self, ttl_seconds: int = DEFAULT_TOKEN_TTL_SEC) -> Dict[str, Any]:
        team_id, key_id, _media_id, private_pem, key_error = self._read_config()
        missing = self._missing_fields(team_id, key_id, private_pem)
        if missing:
            raise AppleMusicConfigError(
                f"Apple Music MusicKit is not configured. Missing: {', '.join(missing)}.",
                missing=missing,
            )
        if key_error or not private_pem:
            raise AppleMusicConfigError(
                key_error or "Apple Music private key could not be loaded.",
                missing=["APPLE_PRIVATE_KEY_PATH"],
            )

        # Fingerprint env config so key/credential updates immediately invalidate stale cached token
        fingerprint = hashlib.sha256(
            f"{team_id}:{key_id}:{private_pem}".encode("utf-8")
        ).hexdigest()

        now = int(time.time())
        if (
            self._cached_token
            and self._cache_fingerprint == fingerprint
            and (self._cached_exp - now) > REFRESH_MARGIN_SEC
        ):
            return {
                "token": self._cached_token,
                "expires_at": self._cached_exp,
                "expires_in": self._cached_exp - now,
                "algorithm": "ES256",
            }

        clamped_ttl = max(300, min(int(ttl_seconds), 15_777_000))
        exp = now + clamped_ttl

        try:
            private_key = load_pem_private_key(private_pem.encode("utf-8"), password=None)
            payload = {
                "iss": team_id,
                "iat": now,
                "exp": exp,
            }
            headers = {
                "alg": "ES256",
                "kid": key_id,
            }
            token = jwt.encode(payload, private_key, algorithm="ES256", headers=headers)
            if isinstance(token, bytes):
                token = token.decode("utf-8")
        except Exception as exc:
            raise AppleMusicConfigError(
                f"Failed to sign ES256 Apple Music developer token: {exc}",
                missing=["APPLE_PRIVATE_KEY_PATH"],
            ) from exc

        self._cached_token = token
        self._cached_exp = exp
        self._cache_fingerprint = fingerprint

        return {
            "token": token,
            "expires_at": exp,
            "expires_in": clamped_ttl,
            "algorithm": "ES256",
        }

    @staticmethod
    def normalize_catalog_song(song: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        raw_id = str(song.get("id") or "").strip()
        attrs = song.get("attributes") or {}
        if not raw_id or not attrs:
            return None

        title = str(attrs.get("name") or "Untitled Track").strip()
        artist = str(attrs.get("artistName") or "Unknown Artist").strip()
        album = str(attrs.get("albumName") or "").strip()
        duration_ms = int(attrs.get("durationInMillis") or 0)
        genres = attrs.get("genreNames") or []
        primary_genre = str(genres[0]).strip() if genres else "pop"
        release_date = str(attrs.get("releaseDate") or "2024")
        try:
            year = int(release_date[:4])
        except ValueError:
            year = 2024

        art = attrs.get("artwork") or {}
        art_template = str(art.get("url") or "")
        artwork_url = (
            art_template.replace("{w}", "600").replace("{h}", "600")
            if art_template
            else None
        )

        return {
            "id": f"apple_{raw_id}",
            "provider_track_id": raw_id,
            "title": title,
            "name": title,
            "artist": artist,
            "artists": artist,
            "album": album,
            "duration": round(duration_ms / 1000, 2) if duration_ms else 0,
            "duration_ms": duration_ms,
            "artwork": artwork_url,
            "artworkUrl": artwork_url,
            "trackViewUrl": attrs.get("url"),
            "genre": primary_genre.lower(),
            "mood": "euphoric",
            "is_full_track": True,
            "is_live": False,
            "source": "apple_music",
            "year": year,
            "decade": (year // 10) * 10,
            "popularity": 88,
            "valence": 0.62,
            "energy": 0.66,
            "danceability": 0.68,
            "tempo": 120.0,
            "key": 0,
            "mode": 1,
        }

    async def search_catalog(
        self, query: str, storefront: str = "us", limit: int = 12
    ) -> Dict[str, Any]:
        clean_q = (query or "").strip()
        if not clean_q:
            return {"query": "", "storefront": storefront, "count": 0, "tracks": []}

        token_info = self.generate_developer_token()
        sf = urllib.parse.quote((storefront or "us").strip().lower(), safe="")
        url = f"https://api.music.apple.com/v1/catalog/{sf}/search"
        params = {
            "term": clean_q,
            "types": "songs",
            "limit": min(25, max(1, int(limit))),
        }
        headers = {
            "Authorization": f"Bearer {token_info['token']}",
            "User-Agent": "NimbusMusicPlayer/1.0",
        }

        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(url, params=params, headers=headers)
            if resp.status_code >= 400:
                raise AppleMusicConfigError(
                    f"Apple Music API returned status {resp.status_code}: {resp.text[:200]}"
                )
            data = resp.json()

        raw_songs = (
            ((data.get("results") or {}).get("songs") or {}).get("data") or []
        )
        tracks: List[Dict[str, Any]] = []
        for s in raw_songs:
            norm = self.normalize_catalog_song(s)
            if norm:
                tracks.append(norm)

        return {
            "query": clean_q,
            "storefront": sf,
            "count": len(tracks),
            "tracks": tracks,
        }


apple_music_service = AppleMusicService()
