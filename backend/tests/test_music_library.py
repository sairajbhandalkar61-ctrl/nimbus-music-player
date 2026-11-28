import json
import os
import sys
import wave
import struct
import math

import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..")))

from backend.main import app  # noqa: E402
from backend.scripts.manage_music_library import (  # noqa: E402
    PUBLIC_MUSIC_DIR,
    audit_and_rebuild,
    is_licence_commercially_eligible,
    register_track,
)
from backend.scripts.preprocess_mtg_jamendo import classify_license_rights  # noqa: E402
from backend.services.music_library import MusicLibraryService  # noqa: E402


def _make_dummy_wav(path: str, seconds: int = 35) -> None:
    """Create a real playable PCM WAV header + tone >30s solely for unit testing file validation."""
    rate = 8000
    n_frames = rate * seconds
    with wave.open(path, "w") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        sample = struct.pack("<h", 500)
        w.writeframes(sample * n_frames)


def test_builtin_catalog_integrity_and_licensing():
    report = audit_and_rebuild(music_dir=PUBLIC_MUSIC_DIR, write_outputs=False)
    assert report["verified_tracks"] >= 20, f"Expected >=20 verified bundled tracks, got {report['verified_tracks']}"
    assert report["unverified_or_quarantined"] == 0, f"Quarantined tracks found: {report['quarantined_details']}"
    assert len(report["missing_audio_files"]) == 0
    assert len(report["invalid_audio_files"]) == 0
    assert len(report["missing_artwork_files"]) == 0
    assert len(report["duplicate_ids"]) == 0
    assert len(report["duplicate_hashes"]) == 0


def test_rights_quarantine_blocks_nc_missing_and_unverified_records(tmp_path):
    mdir = tmp_path / "music"
    tracks_dir = mdir / "tracks"
    art_dir = mdir / "artwork"
    tracks_dir.mkdir(parents=True)
    art_dir.mkdir(parents=True)

    valid_wav = tracks_dir / "t1.wav"
    _make_dummy_wav(str(valid_wav), seconds=36)
    short_wav = tracks_dir / "short.wav"
    _make_dummy_wav(str(short_wav), seconds=10)

    art1 = art_dir / "t1.jpg"
    art1.write_bytes(b"\xff\xd8\xff\xe0" + b"0" * 512)

    mpath = mdir / "license-manifest.json"

    # 1. Attempting to force verified=True without licence evidence must raise ValueError
    with pytest.raises(ValueError):
        register_track(
            {
                "track_id": "bad_missing",
                "title": "No Proof",
                "artist": "Unknown",
                "downloaded_filename": "t1.wav",
                "artwork_filename": "t1.jpg",
                "verification_status": "verified",
            },
            manifest_path=str(mpath),
        )

    # 2. CC BY-NC-SA record must fail commercial eligibility check & be quarantined on audit
    nc_record = {
        "track_id": "bad_nc",
        "title": "NC Song",
        "artist": "Creator",
        "original_audio_url": "https://example.com/nc.wav",
        "downloaded_filename": "t1.wav",
        "artwork_filename": "t1.jpg",
        "copyright_owner": "Creator",
        "sound_recording_rights": "CC BY-NC-SA 4.0",
        "composition_rights": "CC BY-NC-SA 4.0",
        "licence_name": "Creative Commons Attribution-NonCommercial-ShareAlike 4.0",
        "licence_url": "https://creativecommons.org/licenses/by-nc-sa/4.0/",
        "commercial_use": True,
        "redistribution_allowed": True,
        "app_bundling_allowed": True,
        "offline_allowed": True,
        "attribution_required": True,
        "attribution_text": "Creator",
        "territory_restrictions": "Worldwide",
        "verification_status": "verified",
        "verification_evidence": "Fake flag test",
    }
    ok_nc, reasons_nc = is_licence_commercially_eligible(nc_record)
    assert not ok_nc
    assert any("forbidden_licence_term" in r for r in reasons_nc)

    # 3. Put verified + short clip + NC clip in manifest manually and verify quarantine + catalog exclusion
    good_wav = tracks_dir / "good.wav"
    _make_dummy_wav(str(good_wav), seconds=40)
    # Slightly alter frame data so SHA-256 differs from t1.wav
    with wave.open(str(good_wav), "w") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(8000)
        w.writeframes(struct.pack("<h", 900) * (8000 * 40))

    mpath.write_text(
        json.dumps(
            {
                "tracks": [
                    {
                        "track_id": "ok_001",
                        "title": "Verified Full Track",
                        "artist": "Verified Composer",
                        "album": "Test Album",
                        "genre": "Ambient",
                        "mood": "Focus",
                        "original_audio_url": "https://example.com/good.wav",
                        "downloaded_filename": "good.wav",
                        "artwork_filename": "t1.jpg",
                        "copyright_owner": "Verified Composer",
                        "sound_recording_rights": "CC0 1.0",
                        "composition_rights": "CC0 1.0",
                        "licence_name": "Creative Commons CC0 1.0",
                        "licence_url": "https://creativecommons.org/publicdomain/zero/1.0/",
                        "commercial_use": True,
                        "redistribution_allowed": True,
                        "app_bundling_allowed": True,
                        "offline_allowed": True,
                        "attribution_required": False,
                        "attribution_text": "Verified Composer (CC0)",
                        "territory_restrictions": "Worldwide",
                        "verification_status": "verified",
                        "verification_evidence": "Direct CC0 grant",
                    },
                    nc_record,
                    {
                        "track_id": "too_short",
                        "title": "10s Clip",
                        "artist": "Clip Maker",
                        "original_audio_url": "https://example.com/short.wav",
                        "downloaded_filename": "short.wav",
                        "artwork_filename": "t1.jpg",
                        "copyright_owner": "Clip Maker",
                        "sound_recording_rights": "CC0 1.0",
                        "composition_rights": "CC0 1.0",
                        "licence_name": "CC0 1.0",
                        "licence_url": "https://creativecommons.org/publicdomain/zero/1.0/",
                        "commercial_use": True,
                        "redistribution_allowed": True,
                        "app_bundling_allowed": True,
                        "offline_allowed": True,
                        "attribution_required": False,
                        "attribution_text": "Clip Maker",
                        "territory_restrictions": "Worldwide",
                        "verification_status": "verified",
                        "verification_evidence": "Short clip rejection test",
                    },
                ]
            }
        ),
        encoding="utf-8",
    )

    rep = audit_and_rebuild(music_dir=str(mdir), write_outputs=True)
    assert rep["verified_tracks"] == 1
    assert rep["unverified_or_quarantined"] == 2

    svc = MusicLibraryService(music_dir=str(mdir), db_path=str(tmp_path / "test_lib.db"))
    svc.initialize()
    cat = svc.query_catalog(verified_only=True, limit=50, offset=0)
    assert cat["total"] == 1
    assert cat["tracks"][0]["id"] == "ok_001"
    # Verify non-empty genres/moods rule: ONLY Ambient and Focus should appear
    assert [g["name"] for g in svc.get_genres()] == ["Ambient"]
    assert [m["name"] for m in svc.get_moods()] == ["Focus"]


def test_sqlite_library_scales_to_1000_plus_tracks(tmp_path):
    svc = MusicLibraryService(music_dir=str(tmp_path / "empty_music"), db_path=str(tmp_path / "scale_1050.db"))
    svc.initialize()

    batch = []
    for i in range(1050):
        batch.append(
            {
                "id": f"7d_{i:05d}",
                "title": f"Commercial Track {i}",
                "artist": f"Artist {i % 25}",
                "album": f"Album {i % 10}",
                "genre": "Electronic" if i % 2 == 0 else "Pop",
                "mood": "Energetic" if i % 2 == 0 else "Happy",
                "duration_ms": 195000,
                "release_year": 2025,
                "audio_source": f"commercial://7digital/{i}",
                "provider": "commercial_online",
                "provider_track_id": str(i),
                "rights_status": "verified",
                "commercial_use": True,
                "redistribution_allowed": False,
                "offline_allowed": False,
            }
        )
    svc.upsert_commercial_tracks(batch)

    page = svc.query_catalog(limit=50, offset=1000)
    assert page["total"] == 1050
    assert len(page["tracks"]) == 50
    assert page["has_more"] is False

    search_res = svc.search(query="Artist 7", limit=20)
    assert search_res["total"] >= 40
    assert len(search_res["tracks"]) == 20


def test_mtg_jamendo_missing_and_nc_license_quarantine():
    missing_lic = classify_license_rights(None)
    assert missing_lic["rights_status"] == "unverified"
    assert missing_lic["commercial_eligible"] is False
    assert missing_lic["research_only"] is True
    assert "NonCommercial" not in missing_lic["license"]

    nc_lic = classify_license_rights(
        {
            "attribution": "Track by Artist",
            "license": "Creative Commons Attribution-NonCommercial-ShareAlike 3.0",
            "license_url": "https://creativecommons.org/licenses/by-nc-sa/3.0/",
        }
    )
    assert nc_lic["rights_status"] == "rejected_noncommercial"
    assert nc_lic["commercial_eligible"] is False
    assert nc_lic["research_only"] is True


def test_music_api_endpoints_and_unconfigured_commercial_provider(monkeypatch):
    monkeypatch.delenv("SEVENTHDIGITAL_CONSUMER_KEY", raising=False)
    monkeypatch.delenv("SEVENTHDIGITAL_CONSUMER_SECRET", raising=False)

    with TestClient(app) as client:
        cat_res = client.get("/api/music/catalog?limit=10&offset=0")
        assert cat_res.status_code == 200
        cat_data = cat_res.json()
        assert cat_data["total"] >= 20
        assert all(t["rights_status"] == "verified" for t in cat_data["tracks"])

        genres_res = client.get("/api/music/genres")
        assert genres_res.status_code == 200
        assert all(g["count"] > 0 for g in genres_res.json()["genres"])

        moods_res = client.get("/api/music/moods")
        assert moods_res.status_code == 200
        assert all(m["count"] > 0 for m in moods_res.json()["moods"])

        prov_res = client.get("/api/music/providers")
        assert prov_res.status_code == 200
        provs = {p["id"]: p for p in prov_res.json()["providers"]}
        assert provs["nimbus_builtin"]["enabled"] is True
        assert provs["commercial_online"]["configured"] is False
        assert "SEVENTHDIGITAL_CONSUMER_KEY" in provs["commercial_online"]["missing"]

        stream_res = client.get("/api/music/commercial/stream/7d_999")
        assert stream_res.status_code == 503
        assert stream_res.json()["configured"] is False

        lic_res = client.get("/api/music/licensing-status")
        assert lic_res.status_code == 200
        assert lic_res.json()["verified_tracks"] >= 20
        assert lic_res.json()["manifest_present"] is True
        assert lic_res.json()["licenses_md_present"] is True
