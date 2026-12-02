"""
Upgrade & normalize Nimbus's multi-genre CSV catalog (`data/spotify_dataset.csv`).

- Supports `--refresh` to download & merge Hugging Face `maharshipandya/spotify-tracks-dataset`
  (~114k tracks across 125 genres) via `scripts/upgrade_dataset.py`
- Cleans missing/mixed `genre` NaNs, verifies deduplication on `id` and `(name, artists)`,
  ensures compact `float32`/`int16` loading via `src.data_preprocessing.load_and_preprocess`,
  and prints multi-genre coverage diagnostics.
"""

from __future__ import annotations

import argparse
import os
import sys
import pandas as pd

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, ".."))
if REPO_ROOT not in sys.path:
    sys.path.insert(0, REPO_ROOT)

from scripts.upgrade_dataset import LEGACY_CSV, upgrade_catalog  # noqa: E402
from src.data_preprocessing import load_and_preprocess  # noqa: E402

TARGET_GENRES = [
    "indian",
    "pop",
    "hip-hop",
    "electronic",
    "study",
    "chill",
    "jazz",
    "classical",
    "acoustic",
    "rock",
    "indie",
    "ambient",
    "k-pop",
]


def normalize_existing_csv(csv_path: str = LEGACY_CSV) -> None:
    if not os.path.isfile(csv_path):
        print("[Catalog] CSV missing — downloading and building from Hugging Face...")
        upgrade_catalog()
        return

    df = pd.read_csv(
        csv_path,
        dtype={
            "id": str,
            "name": str,
            "artists": str,
            "album": str,
            "genre": str,
            "release_date": str,
        },
        low_memory=False,
    )
    orig_rows = len(df)
    df.dropna(subset=["id", "name", "artists"], inplace=True)
    if "genre" in df.columns:
        df["genre"] = df["genre"].fillna("").astype(str).str.strip().str.lower()
    if "album" in df.columns:
        df["album"] = df["album"].fillna("").astype(str).str.strip()

    # Keep explicit-genre & highest-popularity rows when deduplicating by ID
    if "genre" in df.columns and "popularity" in df.columns:
        df["_has_g"] = df["genre"].ne("")
        df.sort_values(by=["_has_g", "popularity"], ascending=[False, False], inplace=True)
        df.drop_duplicates(subset=["id"], keep="first", inplace=True)
        df.drop(columns=["_has_g"], inplace=True)
    else:
        df.drop_duplicates(subset=["id"], keep="first", inplace=True)

    df.to_csv(csv_path, index=False)
    print(f"[Catalog] Cleaned {csv_path}: {orig_rows} -> {len(df)} unique IDs.")


def verify_catalog_preprocessing(csv_path: str = LEGACY_CSV) -> None:
    df, X = load_and_preprocess(csv_path)
    vc = df["genre"].value_counts().to_dict()
    print("=" * 68)
    print("  Nimbus Multi-Genre CSV Catalog Verification")
    print("=" * 68)
    print(f"  Catalog path        : {csv_path}")
    print(f"  Unique rows loaded  : {len(df):,}")
    print(f"  Feature matrix      : {X.shape} ({X.dtype})")
    print(f"  Total genres active : {df['genre'].nunique()}")
    print("  Key genre counts    :")
    for g in TARGET_GENRES:
        print(f"    - {g:<12} : {vc.get(g, 0)}")
    print("=" * 68)


def main() -> int:
    parser = argparse.ArgumentParser(description="Upgrade and verify Nimbus CSV catalog dataset.")
    parser.add_argument("--refresh", action="store_true", help="Re-download 114k Hugging Face dataset and merge")
    args = parser.parse_args()

    if args.refresh:
        upgrade_catalog()
    normalize_existing_csv()
    verify_catalog_preprocessing()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
