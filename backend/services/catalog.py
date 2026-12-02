import gc
import os
import sys
from typing import Dict, List, Optional, Any, Set
import numpy as np

# Ensure project root is in sys.path so src can be imported
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..")))

from backend.paths import get_resource_path
from src.data_preprocessing import load_and_preprocess
from src.recommender import train_knn_model, recommend_by_id


class MusicCatalog:
    _instance = None

    def __init__(self):
        self.df = None
        self.X_scaled = None
        self.id_to_index: Dict[str, int] = {}
        self.knn_model = None
        self._search_records = []
        self._cols: Dict[str, Any] = {}
        self._gallery_cache: Dict[str, List[Dict[str, Any]]] = {}

        # Fast index lookup sets for <1ms filtering
        self._genre_indices: Dict[str, List[int]] = {}
        self._mood_indices: Dict[str, Set[int]] = {}
        self._decade_indices: Dict[int, Set[int]] = {}
        self._initialized = False

    @classmethod
    def get_instance(cls):
        if cls._instance is None:
            cls._instance = MusicCatalog()
        return cls._instance

    def initialize(self, csv_path: Optional[str] = None):
        if self._initialized:
            return

        if not csv_path:
            candidates = [
                get_resource_path("data", "spotify_dataset.csv"),
                os.path.join(os.getcwd(), "data", "spotify_dataset.csv"),
                "data/spotify_dataset.csv",
            ]
            for cand in candidates:
                if os.path.exists(cand):
                    csv_path = cand
                    break

        if not csv_path or not os.path.exists(csv_path):
            raise FileNotFoundError(f"Spotify dataset CSV not found. Checked {csv_path}")

        print(f"[Catalog] Loading and preprocessing dataset from {csv_path}...")
        self.df, self.X_scaled = load_and_preprocess(csv_path)
        self.id_to_index = self.df.attrs.get("id_to_index", {})

        print(f"[Catalog] Loaded {len(self.df)} unique tracks. Fitting KNN recommendation model...")
        self.knn_model = train_knn_model(self.X_scaled, n_neighbors=50)

        print("[Catalog] Indexing lightweight columnar arrays & search tables...")
        n = len(self.df)
        self._cols = {
            "id": self.df["id"].astype(str).to_numpy(),
            "name": self.df["name"].astype(str).to_numpy(),
            "artists": self.df["artists_clean"].astype(str).to_numpy(),
            "album": self.df["album"].fillna("").astype(str).to_numpy() if "album" in self.df.columns else np.full(n, "", dtype=object),
            "year": self.df["year"].to_numpy(dtype=np.int16) if "year" in self.df.columns else np.zeros(n, dtype=np.int16),
            "popularity": self.df["popularity"].to_numpy(dtype=np.int16) if "popularity" in self.df.columns else np.zeros(n, dtype=np.int16),
            "duration_ms": self.df["duration_ms"].to_numpy(dtype=np.int32) if "duration_ms" in self.df.columns else np.zeros(n, dtype=np.int32),
            "valence": self.df["valence"].to_numpy(dtype=np.float32) if "valence" in self.df.columns else np.full(n, 0.5, dtype=np.float32),
            "energy": self.df["energy"].to_numpy(dtype=np.float32) if "energy" in self.df.columns else np.full(n, 0.5, dtype=np.float32),
            "danceability": self.df["danceability"].to_numpy(dtype=np.float32) if "danceability" in self.df.columns else np.full(n, 0.5, dtype=np.float32),
            "loudness": self.df["loudness"].to_numpy(dtype=np.float32) if "loudness" in self.df.columns else np.full(n, -10.0, dtype=np.float32),
            "speechiness": self.df["speechiness"].to_numpy(dtype=np.float32) if "speechiness" in self.df.columns else np.full(n, 0.05, dtype=np.float32),
            "acousticness": self.df["acousticness"].to_numpy(dtype=np.float32) if "acousticness" in self.df.columns else np.full(n, 0.5, dtype=np.float32),
            "instrumentalness": self.df["instrumentalness"].to_numpy(dtype=np.float32) if "instrumentalness" in self.df.columns else np.zeros(n, dtype=np.float32),
            "liveness": self.df["liveness"].to_numpy(dtype=np.float32) if "liveness" in self.df.columns else np.full(n, 0.1, dtype=np.float32),
            "tempo": self.df["tempo"].to_numpy(dtype=np.float32) if "tempo" in self.df.columns else np.full(n, 120.0, dtype=np.float32),
            "key": self.df["key"].to_numpy(dtype=np.int16) if "key" in self.df.columns else np.zeros(n, dtype=np.int16),
            "mode": self.df["mode"].to_numpy(dtype=np.int16) if "mode" in self.df.columns else np.ones(n, dtype=np.int16),
            "mood": self.df["mood"].to_numpy(),
            "genre": self.df["genre"].to_numpy(),
            "decade": self.df["decade"].to_numpy(dtype=np.int16) if "decade" in self.df.columns else np.full(n, 2000, dtype=np.int16),
        }

        names = self._cols["name"]
        artists = self._cols["artists"]
        popularities = self._cols["popularity"]
        genres = self._cols["genre"]
        moods = self._cols["mood"]
        decades = self._cols["decade"]

        self._search_records = [
            (
                f"{names[i].lower()} {artists[i].lower()}",
                int(popularities[i]),
                i,
            )
            for i in range(n)
        ]

        # Build index maps (lists keep popularity order since df is pre-sorted)
        self._genre_indices.clear()
        self._mood_indices.clear()
        self._decade_indices.clear()
        for i in range(n):
            g = str(genres[i]).strip().lower()
            m = str(moods[i]).strip().lower()
            d = int(decades[i])

            if g not in self._genre_indices:
                self._genre_indices[g] = []
            self._genre_indices[g].append(i)

            if m not in self._mood_indices:
                self._mood_indices[m] = set()
            self._mood_indices[m].add(i)

            if d not in self._decade_indices:
                self._decade_indices[d] = set()
            self._decade_indices[d].add(i)

        gc.collect()
        print(f"[Catalog] MusicCatalog ready ({len(self._genre_indices)} genres indexed)!")
        self._initialized = True

    def _row_to_dict(self, idx: int) -> Dict[str, Any]:
        c = self._cols
        album_val = str(c["album"][idx]) if "album" in c else ""
        return {
            "id": str(c["id"][idx]),
            "name": str(c["name"][idx]),
            "artists": str(c["artists"][idx]),
            "album": album_val or None,
            "year": int(c["year"][idx]),
            "popularity": int(c["popularity"][idx]),
            "duration_ms": int(c["duration_ms"][idx]),
            "valence": float(c["valence"][idx]),
            "energy": float(c["energy"][idx]),
            "danceability": float(c["danceability"][idx]),
            "loudness": float(c["loudness"][idx]),
            "speechiness": float(c["speechiness"][idx]),
            "acousticness": float(c["acousticness"][idx]),
            "instrumentalness": float(c["instrumentalness"][idx]),
            "liveness": float(c["liveness"][idx]),
            "tempo": float(c["tempo"][idx]),
            "key": int(c["key"][idx]),
            "mode": int(c["mode"][idx]),
            "mood": str(c["mood"][idx]),
            "genre": str(c["genre"][idx]),
            "decade": int(c["decade"][idx]),
        }

    def get_track(self, track_id: str) -> Optional[Dict[str, Any]]:
        idx = self.id_to_index.get(track_id)
        if idx is None:
            return None
        return self._row_to_dict(idx)

    def search(self, query: str, limit: int = 8) -> List[Dict[str, Any]]:
        if not query or not query.strip():
            return [self._row_to_dict(i) for i in range(min(limit, len(self._search_records)))]

        q_terms = [t for t in query.lower().split() if t]
        matches = []
        for text, popularity, idx in self._search_records:
            if all(term in text for term in q_terms):
                matches.append((popularity, idx))
                if len(matches) >= limit * 10:
                    break

        matches.sort(key=lambda item: item[0], reverse=True)
        return [self._row_to_dict(idx) for _, idx in matches[:limit]]

    def get_genres(self) -> List[Dict[str, Any]]:
        """Return all indexed genres sorted by track count descending."""
        items = [
            {"genre": g, "count": len(idxs)}
            for g, idxs in self._genre_indices.items()
            if g and idxs
        ]
        items.sort(key=lambda item: item["count"], reverse=True)
        return items

    def get_genre_tracks(self, genres: List[str], limit: int = 30) -> List[Dict[str, Any]]:
        """Retrieve top popularity-ranked tracks matching any genre in list."""
        seen_idx: Set[int] = set()
        candidates: List[int] = []
        for raw_g in genres:
            g_key = raw_g.strip().lower()
            for idx in self._genre_indices.get(g_key, []):
                if idx not in seen_idx:
                    seen_idx.add(idx)
                    candidates.append(idx)
        candidates.sort()  # Lower row index = higher popularity
        return [self._row_to_dict(i) for i in candidates[:limit]]

    def recommend(self, track_id: str, k: int = 8) -> List[Dict[str, Any]]:
        return recommend_by_id(track_id, self.df, self.X_scaled, self.knn_model, self.id_to_index, top_k=k)

    def mix(
        self,
        valence: float = 0.5,
        energy: float = 0.5,
        danceability: float = 0.5,
        acousticness: float = 0.5,
        tempo: float = 120.0,
        limit: int = 20,
        genre: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        """Find tracks closest to target acoustic parameters via standardized Euclidean distance."""
        if self.df is None or self.X_scaled is None:
            return []

        scaler = self.df.attrs.get("scaler")
        features = self.df.attrs.get("features", [])
        target_map = {
            "valence": float(np.clip(valence, 0.0, 1.0)),
            "energy": float(np.clip(energy, 0.0, 1.0)),
            "danceability": float(np.clip(danceability, 0.0, 1.0)),
            "acousticness": float(np.clip(acousticness, 0.0, 1.0)),
            "tempo": float(np.clip(tempo, 40.0, 220.0)),
        }

        col_indices = [features.index(name) for name in target_map if name in features]
        if not col_indices or scaler is None:
            return [self._row_to_dict(i) for i in range(min(limit, len(self._search_records)))]

        target_scaled = np.array(
            [
                (target_map[features[c]] - scaler.mean_[c]) / (scaler.scale_[c] or 1.0)
                for c in col_indices
            ],
            dtype=np.float32,
        )

        g_key = genre.strip().lower() if genre else None
        if g_key and g_key != "all" and g_key in self._genre_indices and self._genre_indices[g_key]:
            subset = np.array(self._genre_indices[g_key], dtype=np.int64)
            X_sub = self.X_scaled[subset][:, col_indices]
            dists = np.linalg.norm(X_sub - target_scaled, axis=1)
            pop = self._cols["popularity"][subset].astype(np.float32) / 100.0
            score = dists - (pop * 0.12)
            k = min(limit, len(score))
            top_local = np.argpartition(score, k - 1)[:k]
            top_local = top_local[np.argsort(score[top_local])]
            return [
                {**self._row_to_dict(int(subset[int(li)])), "similarity": round(float(1.0 / (1.0 + dists[int(li)])), 4)}
                for li in top_local
            ]

        X_sub = self.X_scaled[:, col_indices]
        dists = np.linalg.norm(X_sub - target_scaled, axis=1)

        pop = self._cols["popularity"].astype(np.float32) / 100.0
        score = dists - (pop * 0.12)

        k = min(limit, len(score))
        top_idx = np.argpartition(score, k - 1)[:k]
        top_idx = top_idx[np.argsort(score[top_idx])]

        results = []
        for idx in top_idx:
            item = self._row_to_dict(int(idx))
            item["similarity"] = round(float(1.0 / (1.0 + dists[int(idx)])), 4)
            results.append(item)
        return results

    def get_gallery(
        self,
        genre: Optional[str] = None,
        mood: Optional[str] = None,
        decade: Optional[int] = None,
        limit: int = 60,
    ) -> List[Dict[str, Any]]:
        g_key = (genre or "all").strip().lower()
        m_key = (mood or "all").strip().lower()
        d_key = decade or 0
        cache_key = f"{g_key}_{m_key}_{d_key}"

        if cache_key in self._gallery_cache and len(self._gallery_cache[cache_key]) >= limit:
            return self._gallery_cache[cache_key][:limit]

        total = len(self._search_records)
        if g_key != "all":
            if g_key in self._genre_indices:
                candidates = self._genre_indices[g_key]
            else:
                # Substring match across any explicit genre tag (e.g. "kpop" / "synth")
                candidates = [
                    idx
                    for gk, idxs in self._genre_indices.items()
                    if g_key in gk
                    for idx in idxs
                ]
        else:
            candidates = range(total)

        has_mood = m_key != "all" and m_key in self._mood_indices
        mood_set = self._mood_indices[m_key] if has_mood else None

        has_decade = d_key > 0 and d_key in self._decade_indices
        decade_set = self._decade_indices[d_key] if has_decade else None

        results = []
        for idx in candidates:
            if mood_set is not None and idx not in mood_set:
                continue
            if decade_set is not None and idx not in decade_set:
                continue
            results.append(self._row_to_dict(idx))
            if len(results) >= limit:
                break

        self._gallery_cache[cache_key] = results
        return results

    def _diverse_neighbors(
        self,
        seed_vec: np.ndarray,
        limit: int = 25,
        exclude_ids: Optional[Set[str]] = None,
        n_pool: int = 100,
    ) -> List[Dict[str, Any]]:
        """Query KNN neighbors with per-artist diversity caps and subtle similarity scoring."""
        if self.knn_model is None or self.X_scaled is None or not self._search_records:
            return []

        exclude = exclude_ids or set()
        k_query = min(max(n_pool, limit * 3), len(self._search_records))
        distances, indices = self.knn_model.kneighbors(
            seed_vec.astype(np.float32).reshape(1, -1),
            n_neighbors=k_query,
        )

        # Two-pass selection: first prefer distinct primary artists, then fill any gap
        picked: List[Dict[str, Any]] = []
        deferred: List[Dict[str, Any]] = []
        artist_counts: Dict[str, int] = {}

        for dist, raw_idx in zip(distances[0], indices[0]):
            idx = int(raw_idx)
            tid = str(self._cols["id"][idx])
            if tid in exclude:
                continue

            item = self._row_to_dict(idx)
            item["similarity"] = round(float(np.clip(1.0 - float(dist), 0.0, 1.0)), 4)

            primary_artist = item["artists"].split(",")[0].strip().lower()
            count = artist_counts.get(primary_artist, 0)
            if count < 2:
                artist_counts[primary_artist] = count + 1
                picked.append(item)
                if len(picked) >= limit:
                    break
            else:
                deferred.append(item)

        if len(picked) < limit and deferred:
            picked.extend(deferred[: limit - len(picked)])
        return picked[:limit]

    def radio(self, track_id: str, limit: int = 25) -> Optional[List[Dict[str, Any]]]:
        """Generate a KNN song radio mix seeded from a catalog track with diversity jitter."""
        idx = self.id_to_index.get(track_id)
        if idx is None or self.X_scaled is None:
            return None

        seed_vec = self.X_scaled[idx].copy()
        # Deterministic micro-jitter derived from track index so repeated listens vary smoothly
        rng = np.random.default_rng(seed=(idx + 17) & 0xFFFFFFFF)
        jitter = rng.normal(0.0, 0.08, size=seed_vec.shape).astype(np.float32)
        candidates = self._diverse_neighbors(
            seed_vec + jitter,
            limit=limit,
            exclude_ids={track_id},
            n_pool=max(90, limit * 4),
        )

        seed_e = float(self._cols["energy"][idx])
        seed_v = float(self._cols["valence"][idx])
        seed_d = float(self._cols["danceability"][idx])
        seed_t = float(self._cols["tempo"][idx])

        for item in candidates:
            item["feature_deltas"] = {
                "energy": round(item["energy"] - seed_e, 3),
                "valence": round(item["valence"] - seed_v, 3),
                "danceability": round(item["danceability"] - seed_d, 3),
                "tempo": round(item["tempo"] - seed_t, 1),
            }
            item["match_reason"] = "Song Radio"
        return candidates

    def made_for_you(
        self,
        liked_ids: Optional[List[str]] = None,
        recent_ids: Optional[List[str]] = None,
        genre: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Build personalized Discover Weekly, Daily Mix 1-4, and On Repeat playlists."""
        liked = [tid for tid in (liked_ids or []) if tid in self.id_to_index]
        recent = [tid for tid in (recent_ids or []) if tid in self.id_to_index]
        seen_ids: Set[str] = set(liked) | set(recent)
        g_key = genre.strip().lower() if genre and genre.strip().lower() != "all" else None

        # Compute weighted taste centroid when user history/likes are available
        vectors = []
        weights = []
        for tid in liked[:40]:
            vectors.append(self.X_scaled[self.id_to_index[tid]])
            weights.append(2.0)
        for tid in recent[:40]:
            vectors.append(self.X_scaled[self.id_to_index[tid]])
            weights.append(1.0)

        if g_key and g_key in self._genre_indices:
            genre_pool = [self._row_to_dict(i) for i in self._genre_indices[g_key][:80] if str(self._cols["id"][i]) not in seen_ids]
            discover_weekly = genre_pool[:25]
        elif vectors:
            centroid = np.average(np.stack(vectors, axis=0), axis=0, weights=weights).astype(np.float32)
            discover_weekly = self._diverse_neighbors(
                centroid,
                limit=25,
                exclude_ids=seen_ids,
                n_pool=160,
            )
        else:
            # Cold-start fallback: blend diverse top tracks skipping initial spotlight items
            discover_weekly = [
                self._row_to_dict(i)
                for i in range(12, min(12 + 75, len(self._search_records)), 3)
            ][:25]

        # 4 Daily Mixes tailored across distinct mood & acoustic clusters
        mix_specs = [
            ("daily-mix-1", "Daily Mix 1", "Euphoric & Upbeat Pop/Dance", {"valence": 0.78, "energy": 0.78, "danceability": 0.76, "acousticness": 0.14, "tempo": 122.0}),
            ("daily-mix-2", "Daily Mix 2", "Midnight Chill & Downtempo", {"valence": 0.42, "energy": 0.36, "danceability": 0.56, "acousticness": 0.52, "tempo": 96.0}),
            ("daily-mix-3", "Daily Mix 3", "High-Voltage Electronic & Drive", {"valence": 0.56, "energy": 0.88, "danceability": 0.74, "acousticness": 0.08, "tempo": 130.0}),
            ("daily-mix-4", "Daily Mix 4", "Warm Acoustic & Indie Blend", {"valence": 0.58, "energy": 0.42, "danceability": 0.52, "acousticness": 0.78, "tempo": 104.0}),
        ]

        daily_mixes = []
        for mix_id, title, subtitle, params in mix_specs:
            mix_tracks = self.mix(**params, limit=15, genre=g_key)
            daily_mixes.append({
                "id": mix_id,
                "title": title,
                "subtitle": subtitle,
                "tracks": mix_tracks,
            })

        # On Repeat: unique recent/liked tracks, fallback to popular rotation
        on_repeat_ids: List[str] = []
        seen_repeat: Set[str] = set()
        for tid in [*recent, *liked]:
            if tid not in seen_repeat:
                seen_repeat.add(tid)
                on_repeat_ids.append(tid)
            if len(on_repeat_ids) >= 20:
                break

        if on_repeat_ids:
            on_repeat = [self._row_to_dict(self.id_to_index[tid]) for tid in on_repeat_ids]
        else:
            on_repeat = [self._row_to_dict(i) for i in range(min(20, len(self._search_records)))]

        return {
            "discover_weekly": {
                "id": "discover-weekly",
                "title": "Discover Weekly",
                "subtitle": "25 fresh KNN picks matched to your taste",
                "tracks": discover_weekly,
            },
            "daily_mixes": daily_mixes,
            "on_repeat": {
                "id": "on-repeat",
                "title": "On Repeat",
                "subtitle": "Songs you keep coming back to",
                "tracks": on_repeat,
            },
        }

    def artist_profile(self, artist_name: str, limit: int = 25) -> Dict[str, Any]:
        """Retrieve popular catalog tracks, average Audio DNA, and similar artists."""
        q = (artist_name or "").strip().lower()
        if not q:
            return {"name": artist_name, "tracks": [], "stats": {}, "fans_also_like": []}

        artists_arr = self._cols.get("artists", [])
        exact_indices: List[int] = []
        sub_indices: List[int] = []

        for idx, raw_artists in enumerate(artists_arr):
            lower_str = str(raw_artists).lower()
            tokens = [tok.strip() for tok in lower_str.split(",")]
            if q in tokens:
                exact_indices.append(idx)
            elif q in lower_str and len(sub_indices) < 60:
                sub_indices.append(idx)

        matched = exact_indices if exact_indices else sub_indices
        top_indices = matched[:limit]
        tracks = [self._row_to_dict(i) for i in top_indices]

        if not matched or self.X_scaled is None:
            return {
                "name": artist_name,
                "genre": "indie",
                "tracks": tracks,
                "stats": {
                    "track_count": 0,
                    "avg_bpm": 118,
                    "avg_energy": 0.6,
                    "avg_valence": 0.55,
                    "avg_danceability": 0.62,
                },
                "fans_also_like": [],
            }

        idx_arr = np.array(matched[:100], dtype=np.int64)
        avg_bpm = round(float(np.mean(self._cols["tempo"][idx_arr])), 1)
        avg_energy = round(float(np.mean(self._cols["energy"][idx_arr])), 3)
        avg_valence = round(float(np.mean(self._cols["valence"][idx_arr])), 3)
        avg_dance = round(float(np.mean(self._cols["danceability"][idx_arr])), 3)

        genres_matched = [str(self._cols["genre"][i]) for i in idx_arr]
        dominant_genre = max(set(genres_matched), key=genres_matched.count) if genres_matched else "indie"
        canonical_name = str(artists_arr[matched[0]]).split(",")[0].strip() if exact_indices else artist_name.strip()

        centroid = np.mean(self.X_scaled[idx_arr], axis=0, keepdims=True).astype(np.float32)
        k_query = min(160, len(self._search_records))
        distances, nn_indices = self.knn_model.kneighbors(centroid, n_neighbors=k_query)

        similar_artists: List[Dict[str, Any]] = []
        seen_artists: Set[str] = {q, canonical_name.lower()}

        for dist, raw_idx in zip(distances[0], nn_indices[0]):
            n_idx = int(raw_idx)
            primary = str(artists_arr[n_idx]).split(",")[0].strip()
            p_low = primary.lower()
            if not primary or p_low in seen_artists:
                continue
            seen_artists.add(p_low)
            sample = self._row_to_dict(n_idx)
            similar_artists.append({
                "name": primary,
                "genre": sample["genre"],
                "similarity": round(float(np.clip(1.0 - float(dist), 0.0, 1.0)), 4),
                "sample_track": sample,
            })
            if len(similar_artists) >= 8:
                break

        return {
            "name": canonical_name,
            "genre": dominant_genre,
            "tracks": tracks,
            "stats": {
                "track_count": len(matched),
                "avg_bpm": avg_bpm,
                "avg_energy": avg_energy,
                "avg_valence": avg_valence,
                "avg_danceability": avg_dance,
            },
            "fans_also_like": similar_artists,
        }


catalog = MusicCatalog.get_instance()
