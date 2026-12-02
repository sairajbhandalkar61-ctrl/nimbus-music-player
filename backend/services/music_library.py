"""
Scalable SQLite-indexed Commercial Music Library Service for Nimbus.
Designed for 1,000+ tracks with zero RAM audio loading, strict rights quarantine,
cursor/offset pagination, and dynamic category filtering (non-empty genres & moods only).
"""

from __future__ import annotations

import json
import os
import sqlite3
import threading
from typing import Any, Dict, List, Optional

from backend.paths import get_cache_dir, get_resource_path
from backend.scripts.manage_music_library import (
    ALLOWED_GENRES,
    ALLOWED_MOODS,
    audit_and_rebuild,
    normalize_genre,
    normalize_mood,
)


class MusicLibraryService:
    _instance: Optional["MusicLibraryService"] = None

    def __init__(self, music_dir: Optional[str] = None, db_path: Optional[str] = None):
        self._lock = threading.RLock()
        self._explicit_music_dir = music_dir is not None
        self.music_dir = music_dir or os.path.abspath(get_resource_path("frontend", "public", "music"))
        self.db_path = db_path or os.path.join(get_cache_dir(), "nimbus_library.db")
        self._conn: Optional[sqlite3.Connection] = None
        self._licensing_summary: Dict[str, Any] = {}
        self._initialized = False

    @classmethod
    def get_instance(cls) -> "MusicLibraryService":
        if cls._instance is None:
            cls._instance = MusicLibraryService()
        return cls._instance

    def _get_conn(self) -> sqlite3.Connection:
        if self._conn is None:
            os.makedirs(os.path.dirname(self.db_path), exist_ok=True)
            conn = sqlite3.connect(self.db_path, check_same_thread=False)
            conn.row_factory = sqlite3.Row
            conn.execute("PRAGMA journal_mode=WAL;")
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS library_tracks (
                    id TEXT PRIMARY KEY,
                    title TEXT NOT NULL,
                    artist TEXT NOT NULL,
                    album TEXT NOT NULL,
                    genre TEXT NOT NULL,
                    mood TEXT NOT NULL,
                    bpm REAL DEFAULT 110,
                    duration_ms INTEGER NOT NULL DEFAULT 0,
                    release_year INTEGER DEFAULT 2025,
                    popularity INTEGER DEFAULT 80,
                    artwork TEXT,
                    audio_source TEXT,
                    provider TEXT NOT NULL,
                    provider_track_id TEXT,
                    rights_status TEXT NOT NULL,
                    commercial_use INTEGER NOT NULL DEFAULT 0,
                    redistribution_allowed INTEGER NOT NULL DEFAULT 0,
                    offline_allowed INTEGER NOT NULL DEFAULT 0,
                    licence_name TEXT,
                    licence_url TEXT,
                    attribution_text TEXT,
                    audio_sha256 TEXT,
                    playable INTEGER NOT NULL DEFAULT 0,
                    added_order INTEGER NOT NULL DEFAULT 0
                );
                """
            )
            conn.execute("CREATE INDEX IF NOT EXISTS idx_tracks_provider ON library_tracks(provider);")
            conn.execute("CREATE INDEX IF NOT EXISTS idx_tracks_genre ON library_tracks(genre);")
            conn.execute("CREATE INDEX IF NOT EXISTS idx_tracks_mood ON library_tracks(mood);")
            conn.execute("CREATE INDEX IF NOT EXISTS idx_tracks_rights ON library_tracks(rights_status, playable);")
            self._conn = conn
        return self._conn

    def _resolve_music_dir(self) -> str:
        if self._explicit_music_dir:
            return self.music_dir
        candidates = [
            self.music_dir,
            os.path.abspath(get_resource_path("frontend", "dist", "music")),
        ]
        for cand in candidates:
            if os.path.isfile(os.path.join(cand, "license-manifest.json")) or os.path.isfile(
                os.path.join(cand, "catalog.json")
            ):
                self.music_dir = cand
                return cand
        return self.music_dir

    def initialize(self, force_reload: bool = False) -> None:
        with self._lock:
            if self._initialized and not force_reload:
                return

            mdir = self._resolve_music_dir()
            conn = self._get_conn()

            manifest_path = os.path.join(mdir, "license-manifest.json")
            catalog_path = os.path.join(mdir, "catalog.json")

            verified_items: List[Dict[str, Any]] = []
            if os.path.isfile(manifest_path):
                report = audit_and_rebuild(music_dir=mdir, write_outputs=False)
                self._licensing_summary = report
                # Re-build verified rows in memory without mutating files if catalog.json already exists,
                # OR load validated subset filtered strictly by verified manifest IDs.
                if os.path.isfile(catalog_path):
                    with open(catalog_path, "r", encoding="utf-8") as f:
                        cat_data = json.load(f)
                    quarantined_ids = {q.get("track_id") for q in report.get("quarantined_details", [])}
                    missing_ids = set(report.get("missing_audio_files", []))
                    for item in cat_data.get("tracks", []):
                        tid = str(item.get("id") or "")
                        if (
                            tid
                            and tid not in quarantined_ids
                            and tid not in missing_ids
                            and item.get("rights_status") == "verified"
                            and item.get("commercial_use") is True
                        ):
                            audio_rel = str(item.get("audio_source") or "").lstrip("/")
                            disk_audio = (
                                os.path.join(mdir, audio_rel.replace("music/", "", 1))
                                if audio_rel.startswith("music/")
                                else os.path.join(mdir, "tracks", os.path.basename(audio_rel))
                            )
                            if os.path.isfile(disk_audio) and os.path.getsize(disk_audio) > 4096:
                                verified_items.append(item)
            elif os.path.isfile(catalog_path):
                with open(catalog_path, "r", encoding="utf-8") as f:
                    cat_data = json.load(f)
                self._licensing_summary = {
                    "total_manifest_records": 0,
                    "verified_tracks": 0,
                    "unverified_or_quarantined": len(cat_data.get("tracks", [])),
                    "missing_audio_files": [],
                    "invalid_audio_files": [],
                    "missing_artwork_files": [],
                    "duplicate_ids": [],
                    "duplicate_hashes": [],
                    "quarantined_details": [
                        {"track_id": t.get("id"), "reasons": ["missing_license_manifest"]}
                        for t in cat_data.get("tracks", [])
                    ],
                    "total_size_mb": 0.0,
                }
            else:
                self._licensing_summary = {
                    "total_manifest_records": 0,
                    "verified_tracks": 0,
                    "unverified_or_quarantined": 0,
                    "missing_audio_files": [],
                    "invalid_audio_files": [],
                    "missing_artwork_files": [],
                    "duplicate_ids": [],
                    "duplicate_hashes": [],
                    "quarantined_details": [],
                    "total_size_mb": 0.0,
                }

            conn.execute("DELETE FROM library_tracks WHERE provider = 'nimbus_builtin';")
            for idx, item in enumerate(verified_items):
                self._insert_row(conn, item, idx + 1)
            conn.commit()
            self._initialized = True

    def _insert_row(self, conn: sqlite3.Connection, item: Dict[str, Any], order_num: int) -> None:
        tid = str(item.get("id") or "")
        rights = str(item.get("rights_status") or "unverified").lower()
        comm = bool(item.get("commercial_use") is True)
        audio_src = str(item.get("audio_source") or "").strip()
        playable = 1 if (rights == "verified" and comm and bool(audio_src)) else 0

        conn.execute(
            """
            INSERT OR REPLACE INTO library_tracks (
                id, title, artist, album, genre, mood, bpm, duration_ms, release_year, popularity,
                artwork, audio_source, provider, provider_track_id, rights_status,
                commercial_use, redistribution_allowed, offline_allowed,
                licence_name, licence_url, attribution_text, audio_sha256, playable, added_order
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                tid,
                str(item.get("title") or "Untitled"),
                str(item.get("artist") or "Unknown Artist"),
                str(item.get("album") or "Nimbus Originals"),
                normalize_genre(str(item.get("genre") or "Instrumental")),
                normalize_mood(str(item.get("mood") or "Focus")),
                float(item.get("bpm") or 110.0),
                int(item.get("duration_ms") or 0),
                int(item.get("release_year") or 2025),
                int(item.get("popularity") or 85),
                item.get("artwork"),
                audio_src or None,
                str(item.get("provider") or "nimbus_builtin"),
                item.get("provider_track_id"),
                rights,
                1 if comm else 0,
                1 if item.get("redistribution_allowed") is True else 0,
                1 if item.get("offline_allowed") is True else 0,
                item.get("licence_name"),
                item.get("licence_url"),
                item.get("attribution_text"),
                item.get("audio_sha256"),
                playable,
                order_num,
            ),
        )

    def upsert_commercial_tracks(self, items: List[Dict[str, Any]]) -> int:
        """
        Batch-index up to thousands of metadata/track rows into SQLite without loading audio bytes.
        Strictly enforces `playable` & `rights_status` verification checks.
        """
        with self._lock:
            self.initialize()
            conn = self._get_conn()
            for idx, item in enumerate(items):
                self._insert_row(conn, item, idx + 1000)
            conn.commit()
            return len(items)

    def _row_to_track(self, row: sqlite3.Row) -> Dict[str, Any]:
        dur_ms = int(row["duration_ms"] or 0)
        provider = str(row["provider"])
        audio_src = row["audio_source"]
        year = int(row["release_year"] or 2025)
        bpm = float(row["bpm"] or 110.0)
        mood = str(row["mood"] or "Focus")
        is_chill = mood in ("Relaxed", "Focus", "Study", "Sad")
        return {
            "id": row["id"],
            "name": row["title"],
            "title": row["title"],
            "artists": row["artist"],
            "artist": row["artist"],
            "album": row["album"],
            "genre": row["genre"],
            "mood": mood,
            "tempo": bpm,
            "energy": 0.42 if is_chill else 0.76,
            "valence": 0.38 if mood in ("Sad", "Night Drive") else 0.72,
            "danceability": 0.45 if is_chill else 0.78,
            "key": 0,
            "mode": 1,
            "decade": (year // 10) * 10,
            "year": year,
            "popularity": int(row["popularity"] or 85),
            "duration_ms": dur_ms,
            "duration": round(dur_ms / 1000.0, 2) if dur_ms else 0,
            "artwork": row["artwork"],
            "artworkUrl": row["artwork"],
            "audio_source": audio_src,
            "stream_url": audio_src if audio_src and str(audio_src).startswith("/") else None,
            "provider": provider,
            "provider_track_id": row["provider_track_id"],
            "source": "nimbus_builtin" if provider == "nimbus_builtin" else "commercial_online",
            "rights_status": row["rights_status"],
            "commercial_use": bool(row["commercial_use"]),
            "redistribution_allowed": bool(row["redistribution_allowed"]),
            "offline_allowed": bool(row["offline_allowed"]),
            "licence_name": row["licence_name"],
            "licence_url": row["licence_url"],
            "attribution_text": row["attribution_text"],
            "is_full_track": True,
            "is_live": False,
            "playable": bool(row["playable"]),
        }

    def query_catalog(
        self,
        source: Optional[str] = None,
        genre: Optional[str] = None,
        mood: Optional[str] = None,
        verified_only: bool = True,
        limit: int = 50,
        offset: int = 0,
    ) -> Dict[str, Any]:
        with self._lock:
            self.initialize()
            conn = self._get_conn()
            clauses: List[str] = []
            params: List[Any] = []

            if verified_only:
                clauses.append("rights_status = 'verified' AND playable = 1")
            if source and source not in ("all", "any"):
                mapped_src = "nimbus_builtin" if source in ("builtin", "nimbus_builtin") else source
                clauses.append("provider = ?")
                params.append(mapped_src)
            if genre and genre.lower() != "all":
                clauses.append("LOWER(genre) = LOWER(?)")
                params.append(genre.strip())
            if mood and mood.lower() != "all":
                clauses.append("LOWER(mood) = LOWER(?)")
                params.append(mood.strip())

            where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
            total = conn.execute(f"SELECT COUNT(*) FROM library_tracks {where_sql}", params).fetchone()[0]
            rows = conn.execute(
                f"SELECT * FROM library_tracks {where_sql} ORDER BY added_order ASC, id ASC LIMIT ? OFFSET ?",
                [*params, limit, offset],
            ).fetchall()

            tracks = [self._row_to_track(r) for r in rows]
            return {
                "total": int(total),
                "limit": limit,
                "offset": offset,
                "has_more": (offset + len(tracks)) < int(total),
                "tracks": tracks,
            }

    def search(
        self,
        query: str = "",
        source: Optional[str] = None,
        genre: Optional[str] = None,
        mood: Optional[str] = None,
        limit: int = 30,
        offset: int = 0,
    ) -> Dict[str, Any]:
        with self._lock:
            self.initialize()
            conn = self._get_conn()
            clauses = ["rights_status = 'verified' AND playable = 1"]
            params: List[Any] = []

            if source and source not in ("all", "any"):
                mapped_src = "nimbus_builtin" if source in ("builtin", "nimbus_builtin") else source
                clauses.append("provider = ?")
                params.append(mapped_src)
            if genre and genre.lower() != "all":
                clauses.append("LOWER(genre) = LOWER(?)")
                params.append(genre.strip())
            if mood and mood.lower() != "all":
                clauses.append("LOWER(mood) = LOWER(?)")
                params.append(mood.strip())

            q = (query or "").strip().lower()
            if q:
                like_q = f"%{q}%"
                clauses.append(
                    "(LOWER(title) LIKE ? OR LOWER(artist) LIKE ? OR LOWER(album) LIKE ? OR LOWER(genre) LIKE ? OR LOWER(mood) LIKE ?)"
                )
                params.extend([like_q, like_q, like_q, like_q, like_q])

            where_sql = "WHERE " + " AND ".join(clauses)
            total = conn.execute(f"SELECT COUNT(*) FROM library_tracks {where_sql}", params).fetchone()[0]
            rows = conn.execute(
                f"SELECT * FROM library_tracks {where_sql} ORDER BY popularity DESC, added_order ASC LIMIT ? OFFSET ?",
                [*params, limit, offset],
            ).fetchall()
            tracks = [self._row_to_track(r) for r in rows]
            return {
                "query": query,
                "total": int(total),
                "limit": limit,
                "offset": offset,
                "has_more": (offset + len(tracks)) < int(total),
                "tracks": tracks,
            }

    def get_genres(self) -> List[Dict[str, Any]]:
        """Return ONLY normalized genres that have at least 1 verified playable track."""
        with self._lock:
            self.initialize()
            conn = self._get_conn()
            rows = conn.execute(
                """
                SELECT genre, COUNT(*) as cnt
                FROM library_tracks
                WHERE rights_status = 'verified' AND playable = 1
                GROUP BY genre
                HAVING cnt > 0
                ORDER BY cnt DESC, genre ASC
                """
            ).fetchall()
            # Keep order clean across known genres
            found = {r["genre"]: int(r["cnt"]) for r in rows}
            result: List[Dict[str, Any]] = []
            for g in ALLOWED_GENRES:
                if g in found and found[g] > 0:
                    result.append({"name": g, "count": found.pop(g)})
            for g, cnt in sorted(found.items()):
                if cnt > 0:
                    result.append({"name": g, "count": cnt})
            return result

    def get_moods(self) -> List[Dict[str, Any]]:
        """Return ONLY normalized moods that have at least 1 verified playable track."""
        with self._lock:
            self.initialize()
            conn = self._get_conn()
            rows = conn.execute(
                """
                SELECT mood, COUNT(*) as cnt
                FROM library_tracks
                WHERE rights_status = 'verified' AND playable = 1
                GROUP BY mood
                HAVING cnt > 0
                ORDER BY cnt DESC, mood ASC
                """
            ).fetchall()
            found = {r["mood"]: int(r["cnt"]) for r in rows}
            result: List[Dict[str, Any]] = []
            for m in ALLOWED_MOODS:
                if m in found and found[m] > 0:
                    result.append({"name": m, "count": found.pop(m)})
            for m, cnt in sorted(found.items()):
                if cnt > 0:
                    result.append({"name": m, "count": cnt})
            return result

    def get_licensing_status(self) -> Dict[str, Any]:
        with self._lock:
            self.initialize()
            mdir = self.music_dir
            manifest_present = os.path.isfile(os.path.join(mdir, "license-manifest.json"))
            licenses_md_present = os.path.isfile(os.path.join(mdir, "LICENSES.md"))
            catalog_present = os.path.isfile(os.path.join(mdir, "catalog.json"))
            return {
                **self._licensing_summary,
                "music_dir": mdir,
                "manifest_present": manifest_present,
                "licenses_md_present": licenses_md_present,
                "catalog_present": catalog_present,
            }


music_library_service = MusicLibraryService.get_instance()
