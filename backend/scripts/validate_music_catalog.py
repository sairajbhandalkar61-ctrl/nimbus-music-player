"""
Catalogue & Rights Compliance Validation Report CLI for Nimbus Music Player.
Inspects `license-manifest.json`, `catalog.json`, bundled audio streams, and artwork files.
"""

from __future__ import annotations

import argparse
import json
import os
import sys

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
if REPO_ROOT not in sys.path:
    sys.path.insert(0, REPO_ROOT)

from backend.scripts.manage_music_library import PUBLIC_MUSIC_DIR, audit_and_rebuild  # noqa: E402


def main() -> int:
    parser = argparse.ArgumentParser(description="Validate Nimbus bundled commercial music catalogue")
    parser.add_argument("--music-dir", default=PUBLIC_MUSIC_DIR, help="Path to music folder containing manifest & catalog")
    parser.add_argument("--strict", action="store_true", help="Exit non-zero if any quarantined/missing/invalid items exist")
    parser.add_argument("--json", action="store_true", help="Print JSON summary report")
    args = parser.parse_args()

    report = audit_and_rebuild(music_dir=args.music_dir, write_outputs=False)

    if args.json:
        print(json.dumps(report, indent=2))
    else:
        print("=" * 64)
        print("  Nimbus Commercial Music Library Validation Report")
        print("=" * 64)
        print(f"  Total manifest records    : {report['total_manifest_records']}")
        print(f"  Verified playable tracks  : {report['verified_tracks']}")
        print(f"  Unverified / Quarantined  : {report['unverified_or_quarantined']}")
        print(f"  Missing audio files       : {len(report['missing_audio_files'])}")
        print(f"  Invalid/corrupt audio     : {len(report['invalid_audio_files'])}")
        print(f"  Missing artwork files     : {len(report['missing_artwork_files'])}")
        print(f"  Duplicate IDs             : {len(report['duplicate_ids'])}")
        print(f"  Duplicate audio SHA-256   : {len(report['duplicate_hashes'])}")
        print(f"  Total bundled disk size   : {report['total_size_mb']} MB")
        print("=" * 64)
        if report["quarantined_details"]:
            print("Quarantined entries:")
            for q in report["quarantined_details"]:
                print(f"  - {q['track_id']}: {', '.join(q['reasons'])}")

    has_issues = (
        report["verified_tracks"] == 0
        or len(report["missing_audio_files"]) > 0
        or len(report["invalid_audio_files"]) > 0
        or len(report["missing_artwork_files"]) > 0
        or len(report["duplicate_ids"]) > 0
        or len(report["duplicate_hashes"]) > 0
        or report["unverified_or_quarantined"] > 0
    )

    if args.strict and has_issues:
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
