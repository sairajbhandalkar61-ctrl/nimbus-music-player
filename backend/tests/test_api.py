import pytest
from fastapi.testclient import TestClient
from backend.main import app
from backend.services.catalog import catalog

@pytest.fixture(scope="session", autouse=True)
def init_catalog():
    # Ensure catalog is loaded
    catalog.initialize()

@pytest.fixture
def client():
    with TestClient(app) as test_client:
        yield test_client

def test_health(client):
    response = client.get("/api/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "healthy"
    assert data["tracks_loaded"] > 100000

def test_search_ranking_and_case_insensitivity(client):
    # Test case-insensitivity: "beatles" vs "BEATLES"
    res1 = client.get("/api/search?q=beatles&limit=8")
    assert res1.status_code == 200
    data1 = res1.json()
    assert len(data1["tracks"]) > 0

    res2 = client.get("/api/search?q=BEATLES&limit=8")
    assert res2.status_code == 200
    data2 = res2.json()
    assert len(data2["tracks"]) == len(data1["tracks"])
    # Same top track ID
    assert data1["tracks"][0]["id"] == data2["tracks"][0]["id"]

    # Verify ranked by popularity descending
    popularities = [t["popularity"] for t in data1["tracks"]]
    assert popularities == sorted(popularities, reverse=True)

def test_recommend_k_up_to_10(client):
    # Find a seed track (e.g. Queen or Beatles or top track)
    search_res = client.get("/api/search?q=queen&limit=1")
    assert search_res.status_code == 200
    seed_track = search_res.json()["tracks"][0]
    track_id = seed_track["id"]

    # Test k = 10
    rec_res = client.get(f"/api/recommend/{track_id}?k=10")
    assert rec_res.status_code == 200
    data = rec_res.json()
    recs = data["recommendations"]

    # Must return exactly 10 recommendations (fixing the old n_neighbors=6 bug where only 5 were returned)
    assert len(recs) == 10
    # Every recommendation must have a similarity score between 0.0 and 1.0 + match breakdown
    for r in recs:
        assert 0.0 <= r["similarity"] <= 1.0
        assert r["id"] != track_id  # Should not recommend itself
        assert "feature_deltas" in r
        assert "match_reason" in r

def test_duplicate_title_handling_by_id(client):
    # In Spotify dataset, many songs share titles (e.g. "Stay", "Intro", "Home")
    # Finding tracks with identical names but different artists/IDs
    matches = catalog.df[catalog.df["name"].str.lower() == "stay"]
    assert len(matches) > 1, "Expected multiple tracks named 'Stay'"

    track_id_1 = str(matches.iloc[0]["id"])
    track_id_2 = str(matches.iloc[1]["id"])
    assert track_id_1 != track_id_2

    # Querying by ID must retrieve the exact corresponding track
    res1 = client.get(f"/api/track/{track_id_1}")
    assert res1.status_code == 200
    assert res1.json()["id"] == track_id_1
    assert res1.json()["artists"] == str(matches.iloc[0]["artists_clean"])

    res2 = client.get(f"/api/track/{track_id_2}")
    assert res2.status_code == 200
    assert res2.json()["id"] == track_id_2
    assert res2.json()["artists"] == str(matches.iloc[1]["artists_clean"])

def test_gallery_filtering(client):
    # Filter by mood="chill" and decade=1980
    res = client.get("/api/gallery?mood=chill&decade=1980&limit=10")
    assert res.status_code == 200
    data = res.json()
    tracks = data["tracks"]
    assert len(tracks) > 0
    for t in tracks:
        assert t["mood"] == "chill"
        assert t["decade"] == 1980

def test_stream_proxy_allowlist_and_cors(client):
    # Disallowed host should return 403 Forbidden
    res_disallowed = client.get("/api/stream?url=https://malicious-site.com/audio.mp3")
    assert res_disallowed.status_code == 403

    # Allowed host check: e.g. audio-ssl.itunes.apple.com
    # Even if mocked or live, should validate host and return appropriate response/headers
    from backend.services.proxy import is_allowed_audio_url
    assert is_allowed_audio_url("https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview123.m4a") is True
    assert is_allowed_audio_url("https://example.com/audio.mp3") is False


def test_vibe_mix(client):
    payload = {
        "valence": 0.85,
        "energy": 0.8,
        "danceability": 0.75,
        "acousticness": 0.15,
        "tempo": 122.0,
        "limit": 8,
    }
    res = client.post("/api/mix", json=payload)
    assert res.status_code == 200
    data = res.json()
    assert data["count"] == 8
    assert len(data["tracks"]) == 8
    for t in data["tracks"]:
        assert "id" in t and "name" in t and "similarity" in t


def test_capacitor_and_mobile_cors(client):
    for origin in ("https://localhost", "http://localhost", "capacitor://localhost"):
        res = client.get("/api/health", headers={"Origin": origin})
        assert res.status_code == 200
        assert res.headers.get("access-control-allow-origin") == origin

        preflight = client.options(
            "/api/mix",
            headers={
                "Origin": origin,
                "Access-Control-Request-Method": "POST",
                "Access-Control-Request-Headers": "content-type",
            },
        )
        assert preflight.status_code == 200
        assert preflight.headers.get("access-control-allow-origin") == origin


def test_local_music_upload_metadata_and_range_stream(client, tmp_path, monkeypatch):
    import io
    import wave
    from backend.services import local_music

    # Point local music dir at isolated temp directory
    monkeypatch.setattr(local_music, "get_music_dir", lambda: str(tmp_path))

    # Build a valid short PCM WAV file in memory
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(8000)
        wf.writeframes(b"\x00\x01" * 4000)
    wav_bytes = buf.getvalue()

    upload_res = client.post(
        "/api/local/upload",
        files={"file": ("Daft Punk - Midnight Test.wav", wav_bytes, "audio/wav")},
    )
    assert upload_res.status_code == 200
    track = upload_res.json()["track"]
    assert track["title"] == "Midnight Test"
    assert track["artist"] == "Daft Punk"
    assert track["is_full_track"] is True
    assert track["source"] == "local"
    assert track["duration"] >= 0.4

    list_res = client.get("/api/local/tracks")
    assert list_res.status_code == 200
    assert any(t["id"] == track["id"] for t in list_res.json()["tracks"])

    # Embedded artwork missing -> 404
    art_res = client.get(f"/api/local/artwork/{track['id']}")
    assert art_res.status_code == 404

    # HTTP Range request -> 206 Partial Content
    stream_res = client.get(
        f"/api/local/stream/{track['id']}",
        headers={"Range": "bytes=0-127"},
    )
    assert stream_res.status_code == 206
    assert stream_res.headers.get("accept-ranges") == "bytes"
    assert stream_res.headers.get("access-control-allow-origin") == "*"
    assert stream_res.headers.get("content-range", "").startswith("bytes 0-127/")
    assert len(stream_res.content) == 128


def test_audius_track_normalization():
    from backend.services.audius import AudiusService

    sample = {
        "id": "M2l69g9",
        "title": "Test Full Track",
        "genre": "Electronic",
        "mood": "Upbeat",
        "duration": 215,
        "bpm": 124,
        "play_count": 12000,
        "artwork": {"480x480": "https://cdn.audius.example/480.jpg"},
        "user": {"name": "DJ Nimbus", "handle": "djnimbus"},
        "is_streamable": True,
    }
    norm = AudiusService.normalize_track(sample)
    assert norm is not None
    assert norm["id"] == "audius_M2l69g9"
    assert norm["title"] == "Test Full Track"
    assert norm["artist"] == "DJ Nimbus"
    assert norm["artist_handle"] == "djnimbus"
    assert norm["duration"] == 215
    assert norm["artwork"] == "https://cdn.audius.example/480.jpg"
    assert norm["stream_url"] == "/api/full/stream/M2l69g9"
    assert norm["is_full_track"] is True
    assert norm["source"] == "audius"


def test_made_for_you_radio_and_artist(client):
    search_res = client.get("/api/search?q=queen&limit=3")
    assert search_res.status_code == 200
    seed = search_res.json()["tracks"][0]
    seed_id = seed["id"]

    # Made For You
    mfy_res = client.post(
        "/api/made-for-you",
        json={"liked_ids": [seed_id], "recent_ids": []},
    )
    assert mfy_res.status_code == 200
    mfy = mfy_res.json()
    assert len(mfy["discover_weekly"]["tracks"]) == 25
    assert all(t["id"] != seed_id for t in mfy["discover_weekly"]["tracks"])
    assert len(mfy["daily_mixes"]) == 4
    assert len(mfy["on_repeat"]["tracks"]) >= 1

    # Song Radio
    radio_res = client.get(f"/api/radio/{seed_id}?limit=25")
    assert radio_res.status_code == 200
    radio_data = radio_res.json()
    assert radio_data["count"] == 25
    assert all(t["id"] != seed_id for t in radio_data["tracks"])

    # Artist Profile
    artist_res = client.get("/api/artist/Queen")
    assert artist_res.status_code == 200
    artist_data = artist_res.json()
    assert artist_data["name"].lower() == "queen"
    assert len(artist_data["tracks"]) > 0
    assert artist_data["stats"]["avg_bpm"] > 0
    assert len(artist_data["fans_also_like"]) >= 1


def test_multigenre_catalog_and_categories(client, tmp_path, monkeypatch):
    import io
    import wave
    from backend.services import local_music

    genres_res = client.get("/api/catalog/genres")
    assert genres_res.status_code == 200
    genres_data = genres_res.json()
    assert genres_data["count"] >= 100
    genre_names = {g["genre"] for g in genres_data["genres"]}
    for required in ("indian", "k-pop", "anime", "hip-hop", "classical", "jazz", "study", "electronic", "rock", "pop"):
        assert required in genre_names, f"Expected genre '{required}' in upgraded catalog"

    # Genre filtering in /api/mix
    mix_res = client.post("/api/mix", json={"valence": 0.7, "energy": 0.7, "genre": "indian", "limit": 5})
    assert mix_res.status_code == 200
    mix_tracks = mix_res.json()["tracks"]
    assert len(mix_tracks) == 5
    assert all(t["genre"] == "indian" for t in mix_tracks)

    # Categories listing
    cats_res = client.get("/api/categories")
    assert cats_res.status_code == 200
    cats = cats_res.json()
    assert cats["count"] >= 20
    assert {"regional", "genres", "vibes"} <= set(cats["groups"].keys())

    # SSRF / allowlist protections on live radio & archive stream proxies
    assert client.get("/api/radio-live/stream?url=http://127.0.0.1:8080/live").status_code == 403
    assert client.get("/api/archive/stream?url=https://evil.example.com/file.mp3").status_code == 403

    # Subfolder category local music upload & /api/local/categories
    monkeypatch.setattr(local_music, "get_music_dir", lambda: str(tmp_path))
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(8000)
        wf.writeframes(b"\x00\x01" * 2000)
    up = client.post(
        "/api/local/upload",
        data={"folder": "Bollywood"},
        files={"file": ("Arijit - Test.wav", buf.getvalue(), "audio/wav")},
    )
    assert up.status_code == 200
    assert up.json()["track"]["folder"] == "Bollywood"
    cat_res = client.get("/api/local/categories")
    assert cat_res.status_code == 200
    assert "Bollywood" in cat_res.json()["folders"]


def test_apple_music_jwt_generation_and_missing_credentials(client, tmp_path, monkeypatch):
    import jwt
    from cryptography.hazmat.primitives import serialization
    from cryptography.hazmat.primitives.asymmetric import ec
    from backend.services.apple_music import apple_music_service

    # 1. Missing credentials must fail cleanly with HTTP 503 and structured error without exposing secrets
    for var in ("APPLE_TEAM_ID", "APPLE_KEY_ID", "APPLE_MEDIA_ID", "APPLE_PRIVATE_KEY_PATH", "APPLE_PRIVATE_KEY"):
        monkeypatch.delenv(var, raising=False)
    apple_music_service.clear_cache()

    unconf_res = client.get("/api/apple-music/developer-token")
    assert unconf_res.status_code == 503
    unconf_json = unconf_res.json()
    assert unconf_json["configured"] is False
    assert "APPLE_TEAM_ID" in unconf_json["missing"]

    status_res = client.get("/api/providers/status")
    assert status_res.status_code == 200
    status_data = status_res.json()
    assert status_data["apple_music"]["configured"] is False
    assert status_data["local_library"]["enabled"] is True
    assert status_data["nimbus_discovery"]["enabled"] is True

    # 2. Valid ephemeral EC P-256 key (.p8) generates verifiable ES256 developer JWT
    private_key = ec.generate_private_key(ec.SECP256R1())
    pem_bytes = private_key.private_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PrivateFormat.PKCS8,
        encryption_algorithm=serialization.NoEncryption(),
    )
    key_file = tmp_path / "ephemeral_test_key.p8"
    key_file.write_bytes(pem_bytes)

    monkeypatch.setenv("APPLE_TEAM_ID", "TESTTEAM12")
    monkeypatch.setenv("APPLE_KEY_ID", "TESTKEY123")
    monkeypatch.setenv("APPLE_MEDIA_ID", "media.com.nimbus.test")
    monkeypatch.setenv("APPLE_PRIVATE_KEY_PATH", str(key_file))
    apple_music_service.clear_cache()

    token_res = client.get("/api/apple-music/developer-token")
    assert token_res.status_code == 200
    payload = token_res.json()
    assert payload["algorithm"] == "ES256"
    token_str = payload["token"]

    header = jwt.get_unverified_header(token_str)
    assert header["alg"] == "ES256"
    assert header["kid"] == "TESTKEY123"

    decoded = jwt.decode(
        token_str,
        private_key.public_key(),
        algorithms=["ES256"],
    )
    assert decoded["iss"] == "TESTTEAM12"
    assert decoded["exp"] > decoded["iat"]

    conf_status = client.get("/api/providers/status").json()
    assert conf_status["apple_music"]["configured"] is True
    assert conf_status["apple_music"]["has_private_key"] is True
    assert "BEGIN PRIVATE KEY" not in str(conf_status)

    apple_music_service.clear_cache()


def test_youtube_status_and_live_endpoints(client, monkeypatch):
    from backend.services.audius import audius_service
    from backend.services.radio import radio_service
    from backend.services.youtube_music import youtube_music_service

    # Unconfigured YouTube key must fail gracefully with 200 & empty list (no 5xx)
    monkeypatch.delenv("YOUTUBE_API_KEY", raising=False)
    yt_status = client.get("/api/youtube/status")
    assert yt_status.status_code == 200
    assert yt_status.json()["configured"] is False
    assert yt_status.json()["offline_allowed"] is False

    yt_trend = client.get("/api/youtube/trending?language=hindi&limit=5")
    assert yt_trend.status_code == 200
    assert yt_trend.json()["configured"] is False
    assert yt_trend.json()["tracks"] == []

    # Mock Audius & Radio calls to verify /api/live/* and /api/radio/stations cleanly without external network flake
    sample_track = {
        "id": "audius_live1",
        "title": "Midnight Monsoon",
        "name": "Midnight Monsoon",
        "artist": "Nimbus Live",
        "artists": "Nimbus Live",
        "duration": 195,
        "duration_ms": 195000,
        "genre": "Electronic",
        "mood": "euphoric",
        "stream_url": "/api/full/stream/live1",
        "is_full_track": True,
        "source": "audius",
        "valence": 0.7,
        "energy": 0.8,
        "danceability": 0.75,
        "tempo": 122.0,
    }

    async def fake_trending(*args, **kwargs):
        return [sample_track]

    async def fake_new_releases(*args, **kwargs):
        return [sample_track]

    async def fake_search(*args, **kwargs):
        return [sample_track]

    async def fake_yt_trending(*args, **kwargs):
        return {"configured": False, "tracks": []}

    async def fake_radio(*args, **kwargs):
        return [
            {
                "id": "radio_test1",
                "title": "Bollywood Mirchi 24/7",
                "name": "Bollywood Mirchi 24/7",
                "artists": "Hindi • India",
                "is_live": True,
                "source": "radio",
                "stream_url": "/api/radio-live/stream?url=https://stream.example/live.mp3",
            }
        ]

    monkeypatch.setattr(audius_service, "get_trending_tracks", fake_trending)
    monkeypatch.setattr(audius_service, "get_new_releases", fake_new_releases)
    monkeypatch.setattr(audius_service, "search_tracks", fake_search)
    monkeypatch.setattr(youtube_music_service, "get_trending", fake_yt_trending)
    monkeypatch.setattr(radio_service, "get_stations_by_category", fake_radio)

    r_live = client.get("/api/live/trending?limit=5")
    assert r_live.status_code == 200
    assert r_live.json()["tracks"][0]["id"] == "audius_live1"

    r_new = client.get("/api/live/new-releases?language=hindi&limit=5")
    assert r_new.status_code == 200
    assert r_new.json()["count"] >= 1

    r_search = client.get("/api/live/search?q=monsoon&limit=5")
    assert r_search.status_code == 200
    assert r_search.json()["tracks"][0]["name"] == "Midnight Monsoon"

    r_rad = client.get("/api/radio/stations?category=bollywood&limit=5")
    assert r_rad.status_code == 200
    assert r_rad.json()["tracks"][0]["is_live"] is True

    # Made For You with language preference
    r_mfy = client.post("/api/made-for-you", json={"liked_ids": [], "recent_ids": [], "languages": ["Hindi"]})
    assert r_mfy.status_code == 200
    assert len(r_mfy.json()["daily_mixes"]) == 4
