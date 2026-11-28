"""Download maharshipandya/spotify-tracks-dataset (114k tracks, 125 explicit genres)
and merge with the legacy Spotify catalog into data/spotify_dataset.csv (~150k rows).
"""
import os
import shutil
import sys
import urllib.request
import pandas as pd

MULTIGENRE_URL = (
    "https://huggingface.co/datasets/maharshipandya/spotify-tracks-dataset/resolve/main/dataset.csv"
)

PROJECT_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
DATA_DIR = os.path.join(PROJECT_ROOT, "data")
LEGACY_CSV = os.path.join(DATA_DIR, "spotify_dataset.csv")
BACKUP_CSV = os.path.join(DATA_DIR, "spotify_dataset_backup.csv")
MULTIGENRE_CSV = os.path.join(DATA_DIR, "spotify_tracks_multigenre.csv")

SHARED_FEATURES = [
    "popularity",
    "duration_ms",
    "explicit",
    "danceability",
    "energy",
    "key",
    "loudness",
    "mode",
    "speechiness",
    "acousticness",
    "instrumentalness",
    "liveness",
    "valence",
    "tempo",
]


def download_multigenre_dataset() -> str:
    os.makedirs(DATA_DIR, exist_ok=True)
    if os.path.exists(MULTIGENRE_CSV) and os.path.getsize(MULTIGENRE_CSV) > 10_000_000:
        print(f"[Upgrade] Using cached multi-genre CSV at {MULTIGENRE_CSV}")
        return MULTIGENRE_CSV

    print(f"[Upgrade] Downloading multi-genre Spotify dataset from:\n  {MULTIGENRE_URL}")
    req = urllib.request.Request(MULTIGENRE_URL, headers={"User-Agent": "NimbusMusicPlayer/1.0"})
    with urllib.request.urlopen(req, timeout=120) as resp, open(MULTIGENRE_CSV, "wb") as out:
        shutil.copyfileobj(resp, out)
    size_mb = os.path.getsize(MULTIGENRE_CSV) / (1024 * 1024)
    print(f"[Upgrade] Downloaded {size_mb:.2f} MB -> {MULTIGENRE_CSV}")
    return MULTIGENRE_CSV


def upgrade_catalog(legacy_cap: int = 60_000, total_cap: int = 150_000) -> None:
    download_multigenre_dataset()

    # Preserve pristine original CSV backup on first run
    if not os.path.exists(BACKUP_CSV) and os.path.exists(LEGACY_CSV):
        print(f"[Upgrade] Backing up original catalog -> {BACKUP_CSV}")
        shutil.copy2(LEGACY_CSV, BACKUP_CSV)

    legacy_source = BACKUP_CSV if os.path.exists(BACKUP_CSV) else LEGACY_CSV
    print(f"[Upgrade] Loading multi-genre dataset from {MULTIGENRE_CSV}...")
    df_multi = pd.read_csv(MULTIGENRE_CSV, low_memory=False)
    df_multi.dropna(subset=["track_id", "track_name", "artists"], inplace=True)

    # Normalize multi-genre schema -> Nimbus schema
    multi_norm = pd.DataFrame({
        "id": df_multi["track_id"].astype(str).str.strip(),
        "name": df_multi["track_name"].astype(str).str.strip(),
        "artists": df_multi["artists"].astype(str).str.replace(";", ", ", regex=False).str.strip(),
        "genre": df_multi["track_genre"].astype(str).str.strip().str.lower(),
        "album": (
            df_multi["album_name"].fillna("").astype(str).str.strip()
            if "album_name" in df_multi.columns
            else ""
        ),
        "year": 2022,
        "release_date": "2022",
    })

    for col in SHARED_FEATURES:
        if col in df_multi.columns:
            if col == "explicit":
                multi_norm[col] = df_multi[col].astype(bool).astype(int)
            else:
                multi_norm[col] = pd.to_numeric(df_multi[col], errors="coerce").fillna(0)
        else:
            multi_norm[col] = 0

    # Keep highest-popularity row per unique track_id in multi-genre set
    multi_norm.sort_values(by="popularity", ascending=False, inplace=True)
    multi_norm.drop_duplicates(subset=["id"], keep="first", inplace=True)
    print(f"[Upgrade] Unique multi-genre tracks: {len(multi_norm)} across {multi_norm['genre'].nunique()} genres.")

    if os.path.exists(legacy_source):
        print(f"[Upgrade] Loading legacy catalog from {legacy_source}...")
        df_legacy = pd.read_csv(legacy_source, low_memory=False)
        df_legacy.dropna(subset=["id", "name", "artists"], inplace=True)
        df_legacy["id"] = df_legacy["id"].astype(str).str.strip()
        df_legacy["genre"] = ""
        df_legacy["album"] = ""

        # Exclude IDs already present in multi-genre set so explicit genres stay intact
        multi_ids = set(multi_norm["id"].tolist())
        df_legacy = df_legacy[~df_legacy["id"].isin(multi_ids)].copy()

        remaining_budget = max(10_000, min(legacy_cap, total_cap - len(multi_norm)))
        if "popularity" in df_legacy.columns:
            df_legacy["popularity"] = pd.to_numeric(df_legacy["popularity"], errors="coerce").fillna(0)
            df_legacy.sort_values(by="popularity", ascending=False, inplace=True)

        # Ensure classic pre-2000 decades (e.g. 1980s) stay well represented even if newer tracks score higher popularity
        df_classic = df_legacy[pd.to_numeric(df_legacy.get("year", 2000), errors="coerce").fillna(2000) < 2000].head(18_000)
        df_modern = df_legacy[~df_legacy["id"].isin(set(df_classic["id"].tolist()))].head(max(0, remaining_budget - len(df_classic)))
        legacy_selected = pd.concat([df_classic, df_modern], ignore_index=True)

        target_cols = [
            "id", "name", "artists", "album", "genre", "year", "release_date", *SHARED_FEATURES
        ]
        for c in target_cols:
            if c not in legacy_selected.columns:
                legacy_selected[c] = "" if c in ("album", "genre", "release_date") else 0

        merged = pd.concat(
            [multi_norm[target_cols], legacy_selected[target_cols]],
            ignore_index=True,
        )
    else:
        merged = multi_norm

    merged.drop_duplicates(subset=["id"], keep="first", inplace=True)
    merged.to_csv(LEGACY_CSV, index=False)
    print(f"[Upgrade] Saved merged catalog ({len(merged)} rows) -> {LEGACY_CSV}")


if __name__ == "__main__":
    try:
        upgrade_catalog()
    except Exception as exc:
        print(f"[Upgrade] ERROR: {exc}", file=sys.stderr)
        sys.exit(1)
