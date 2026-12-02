# 🎵 Nimbus — Minimalist Audio Player & Recommender

![Nimbus Showcase Banner](nimbus_linkedin_banner.jpg)

> Production-quality, motion-rich music player web app inspired by **daydreamplayer.com**, powered by a **FastAPI** backend, **scikit-learn Cosine Nearest Neighbors** on 157,685 tracks, and a **Vite + React + Three.js** frontend with a 120Hz audio-reactive WebGL fluid shader.

---

## 🌐 Permanent Live Link (24/7 Lifetime Cloud Deployment)

Nimbus is hosted in the cloud and accessible 24/7 on any phone, tablet, laptop, or desktop in the world:

👉 **[https://soundwave-app-production.up.railway.app](https://soundwave-app-production.up.railway.app)**

*No local server or computer needs to be kept on — this cloud URL is permanently live with automatic CI/CD deployment on every GitHub push.*

---

### Local Development & Wi-Fi Access
- **Local Laptop / PC**: `http://localhost:3000`
- **Mobile on Same Wi-Fi (LAN)**: `http://192.168.1.125:3000`
- **Optional Temporary Live Tunnel**: `python run_live.py` (or double-click `run_live.bat`)

---

## 🌟 Key Features

1. **Orchestrated Wordmark Loader & Audio Unlock**
   - Letter-by-letter reveal for `N I M B U S`.
   - "Press to listen" interaction that unlocks the Web Audio Context.

2. **Kinetic Typography & Variable Weight Morph**
   - Bricolage Grotesque variable optical font.
   - Smooth `font-variation-settings` morph toggle (`REGULAR / BOLD`).
   - Kinetic letter-by-letter animated song title on track changes.

3. **120Hz Audio-Reactive Fluid Aurora Shader**
   - Full-screen Three.js WebGL shader reacting to:
     - **Valence**: Shifts color palette from moody deep indigo/cyan to warm amber/crimson.
     - **Energy**: Controls wave flow velocity and turbulence.
     - **Bass**: Dynamic ripple pulse and scale displacement in real time via Web Audio `AnalyserNode`.
   - Delta-time exponential damping ($1 - e^{-\lambda \Delta t}$) with zero per-frame allocations.

4. **Radial Visualizer & Inertia Vinyl Disc**
   - 64 radial frequency bars circling the album artwork.
   - Vinyl rotational physics with smooth acceleration and deceleration damping.
   - Fallback Web Audio ambient synthesizer when an iTunes preview is unavailable.

5. **Cosine KNN Machine Learning Engine**
   - 157,685 unique tracks from the Spotify dataset, deduplicated on `(name, artists)` and indexed by Spotify ID.
   - `StandardScaler` normalization over 9 acoustic features (`valence`, `energy`, `danceability`, `loudness`, `tempo`, `acousticness`, `instrumentalness`, `liveness`, `speechiness`).
   - Dynamic $k$-nearest neighbors query with exact cosine similarity match percentages.

6. **Curated Gallery & Instant Search**
   - Filter tracks by mood quadrants (Euphoric, Chill, Melancholic, Intense) and decade (1960s – 2020s).
   - Instant search modal (`⌘K` or `/`) with real-time popularity ranking.
   - Media Session API support (OS lock screen controls, metadata, and artwork).

7. **Stage, Right AI Match + Up Next Drawer & Vibe Mixer**
   - Floating frosted-glass navbar (`Stage | Vibe Mixer | Library`) over the living aurora shader.
   - Unified slide-over drawer showing KNN **AI Match** score breakdowns (`Energy`, `Valence`, `Tempo`) and a reorderable **Up Next** queue with Shuffle, Repeat, and Auto-Play Radio.
   - **Vibe Mixer** (`POST /api/mix`) with acoustic sliders and one-click presets (*Late Night Focus*, *High-Energy Workout*, *Chill Acoustic*, *Euphoric*).

8. **Hybrid Commercial Music Library, Built-In Offline Tracks & `+ Add Music`**
   - **Verified Bundled Offline Collection (`nimbus_builtin`)**: 22 actual full-length verified tracks (`78.85 MB` on disk across `/music/tracks/*.mp3` + bespoke artwork `/music/artwork/*.jpg`), every track audited via `mutagen` & SHA-256 against [`license-manifest.json`](frontend/public/music/license-manifest.json) and [`LICENSES.md`](frontend/public/music/LICENSES.md) covering both composition and recording (`CC BY 4.0` Incompetech + `CC0 1.0` Musopen Classical).
   - **Scalable 1,000+ SQLite Catalogue & Quarantine Policy**: `MusicLibraryService` (`sqlite3` indexed queries & cursor/offset pagination) filters strict `rights_status = "verified"` tracks cleanly, rejects/quarantines missing or `NC` licences, and dynamically surfaces only genres/moods with playable tracks > 0.
   - **Licensed Commercial Provider Architecture**: Includes **7digital / Songtradr B2B API** (`backend/services/commercial_provider.py`, OAuth 1.0a signing + `IN` territory awareness) and **Apple MusicKit** (`backend/services/apple_music.py`, `ES256` server-only JWT signing) returning clear `503` unconfigured states until contracted keys are added.
   - **In-App `+ Add Music` & Persistent Offline Import**: Multi-file selector, recursive folder scan (`webkitdirectory` + Android SAF), global drag-and-drop overlay, ID3 metadata extraction (`music-metadata`) saved in IndexedDB, duplicate skipping, inline metadata editing, and deletion.
   - **Zero-Key Open Discovery & Studio DSP**: Spotify 125-genre KNN recommendations, iTunes 30s previews, Audius, Radio Browser 24/7 live radio, Internet Archive, 5-band Web Audio EQ (`60Hz–14kHz`), FFT radial visualizer, Aurora WebGL shader, synced LRCLIB lyrics, and Sleep Timer.

---

## 📜 Copyright Compliance, Gap Report & Commercial Provider Evaluation

### Built-In Catalogue Compliance & 1,000-Track Gap Report
- **Included Verified Tracks (`nimbus_builtin`)**: **22 real, full-length MP3 tracks** (`> 57s` each, zero 30s clips, zero fabricated MP3s) with documented `CC BY 4.0` (Kevin MacLeod) and `CC0 1.0` (Musopen Classical) rights covering both master recording and underlying composition (`0` quarantined, `0` missing/corrupt).
- **Remaining 978+ Track Gap to 1,000+ Commercial Tracks**: Acquiring 1,000+ commercial recordings legally cannot be fabricated from unverified scrapes or non-commercial datasets (e.g., MTG-Jamendo `CC BY-NC*` remains strictly separated as research/recommendation tooling inside [`preprocess_mtg_jamendo.py`](backend/scripts/preprocess_mtg_jamendo.py)). To expand beyond the 22 bundled tracks cleanly to 1,000+ tracks:
  1. Execute an enterprise streaming contract with a cleared B2B provider below (`7digital` / `Feed.fm` / `Tuned Global`) covering your target territories (e.g., India `IN`) and populate `.env` keys; or
  2. Commission/license additional independent or CC0/CC-BY-4.0 tracks and ingest each via `python backend/scripts/manage_music_library.py import-track --json-record <file.json>`.

### Commercial B2B Music Provider Evaluation (India & Global)
| Provider | Full-Track Commercial Rights | India (`IN`) Territory | Web & Android Compatibility | Search / Metadata / Artwork | Auth & Royalty Reporting | Offline Playback | Pricing & Commitments |
|---|---|---|---|---|---|---|---|
| **7digital (Songtradr)** *(Integrated Blueprint)* | Yes — 100M+ track catalog via enterprise agreement | Supported per rightsholder clearance (`country=IN`) | REST API (Web `<audio>` + Android native streaming) | Yes (paginated Search, Releases, Artists, Covers) | OAuth 1.0a 2-legged signing + automated usage reporting API | Contracted enterprise apps only (disabled by default in Nimbus) | Custom B2B enterprise quote (monthly minimums + per-stream royalties) |
| **Apple MusicKit** *(Integrated)* | Yes — user must hold an active Apple Music subscription | Yes (`storefront=in`) | MusicKit JS v3 (Web) + MusicKit Android AAR SDK | Full Apple catalog search, albums, high-res art | Backend ES256 developer JWT + Apple ID user OAuth token | Not permitted outside native Apple Music app (DRM bypassed EQ) | Apple Developer Program (\$99/yr) + user subscription required |
| **Feed.fm** | Yes — major/indie pre-cleared radio/clips + Feed Originals | Select regional clearance; verify IPRS/PPL India with sales | Web + iOS + Android SDKs | Managed station/tag & clip metadata + cover art | Tokenized client SDK sessions + built-in indemnification & reporting | Custom/limited per plan (radio model default) | Custom B2B enterprise quote based on MAU / stream hours |
| **Jamendo Licensing** | Independent Royalty-Free Catalog (free API is non-commercial!) | Global independent pool (sidesteps IPRS/PPL) | REST API + direct MP3/stream endpoints | Full track, tag, artist, artwork endpoints | Client ID / OAuth + commercial licence checkout | Yes on Business / Sync licences when permitted | Non-commercial API free (<35k req/mo); commercial flat-fee or custom SDK agreement |
| **MassiveMusic / Songtradr Sync** | Sync / bespoke production / brand curation (paired w/ 7digital infra) | Global enterprise clearance | Custom enterprise delivery / API | Custom curation metadata | Enterprise contract reporting | Per contract | Enterprise bespoke pricing |
| **Tunefind** | **No audio streaming** (Sync & soundtrack metadata lookup only) | Global metadata only | REST JSON API | Movie/TV/Game scene + Apple/Spotify deep links | API key | N/A | Developer / commercial data license |

---

## 🛠️ Admin Library & Validation CLI
```bash
# Audit manifest, validate MP3 durations (>30s) & SHA-256 uniqueness, enforce commercial rights
python backend/scripts/validate_music_catalog.py --strict

# Rebuild catalog.json & LICENSES.md cleanly from license-manifest.json
python backend/scripts/manage_music_library.py rebuild

# Import a verified licensed track JSON (refuses 'verified' without complete commercial fields & evidence)
python backend/scripts/manage_music_library.py import-track --json-record track_meta.json

# Remove a track and rebuild index cleanly
python backend/scripts/manage_music_library.py remove-track --track-id nimbus_0023
```

9. **Installable Everywhere (PWA, Windows `.exe`, Android `.apk`)**
   - Full PWA manifest and Workbox service worker for iOS, Android, Windows, and macOS installation.
   - Native Windows `.exe` wrapper powered by `pywebview` and PyInstaller (`dist/Nimbus/Nimbus.exe`).
   - Native Android wrapper powered by Capacitor (`com.nimbus.musicplayer`) with runtime `READ_MEDIA_AUDIO`, SAF multi-file & folder picking (`NimbusAudioPlugin`), foreground `MediaSession` controls + noisy unplug pause (`NimbusMediaPlaybackService`), and MusicKit AAR reflection bridge (`AppleMusicCapacitorPlugin`).

10. **120Hz High-Refresh-Rate Engine, Gaana + YouTube Music + Spotify Experience & Offline Sync**
    - **Native Android 120Hz Unlock & Adaptive Pacing**: Selects the device's highest native refresh rate via `Window.LayoutParams.preferredDisplayModeId` with WebView hardware acceleration, `Ultra 120Hz` | `Balanced 60Hz` | `Battery Saver` visual controls, GPU-composited animations, visibility/idle sleep on `requestAnimationFrame` loops, and zero-per-frame React re-render clock subscriptions (`subscribePlaybackClock`).
    - **Gaana + YouTube Music + Spotify Fusion**: Persistent Music Language selector (`All | Hindi | Marathi | Punjabi | English | Tamil | Telugu`) driving Personalized Made For You & Radio stations, YouTube Music Mood Chips (`Energize`–`Romance`) & 4-row swipeable Quick Picks, Gaana Discovery Hubs (*Top 50 India*, *Bollywood Hits*, *90s & 2000s Retro*, *Punjabi*, *Marathi*, *Lo-Fi*, *Workout*, *Devotional*, *24/7 Live Radio*), and Audio Quality / Data Saver (`Auto | High | Medium | Data Saver`).
    - **1-Tap Offline Caching & Automatic Offline Continuity**: Download permitted full tracks (`audius`, `archive`, `local`) directly to IndexedDB with streaming `%` progress & offline artwork caching, inspect storage & manage cached songs in the **Downloads** tab, and transition seamlessly when `navigator.onLine` drops.
    - **Optional Official YouTube Music Streaming**: Set `YOUTUBE_API_KEY` in `.env` to search & play official music videos inside Nimbus's compliant visible YouTube IFrame Player (`Mini Video` stage tab & docked mini card, strictly online-only with zero audio extraction).

---

## 🚀 How to Run

### 1. Run Locally (Full-Stack Web + PWA Server)
```bash
# Install backend dependencies
pip install -r backend/requirements.txt

# Copy environment template and optionally add Apple Music credentials
cp .env.example .env

# Build frontend (only needed once or after frontend edits)
cd frontend && npm install && npm run build && cd ..

# Start unified FastAPI + Vite server
python start.py
```
Available at `http://localhost:3000` (PC) and `http://<YOUR_LOCAL_IP>:3000` (Mobile on same Wi-Fi).

> **Tip — Local Music Sources**: Import audio directly inside the app via **+ Add Music** (stored persistently in IndexedDB), or drop audio files into `music/` subfolders on disk for automatic `mutagen` ID3 scanning and HTTP `206` Range streaming.

### 2. Optional: Configure Licensed Apple Music (MusicKit)
Apple Music catalog streaming requires an active Apple Developer account and user Apple Music subscription:
1. In the [Apple Developer Portal](https://developer.apple.com/account/), register a **MusicKit Identifier** (`APPLE_MEDIA_ID`) and generate a **Media Services Private Key** (`.p8`). Note your **Team ID** and **Key ID**.
2. Save the `.p8` file safely outside git (never commit `*.p8` or `.env`) and configure root `.env`:
   ```env
   APPLE_TEAM_ID=YOUR_10_CHAR_TEAM_ID
   APPLE_KEY_ID=YOUR_10_CHAR_KEY_ID
   APPLE_MEDIA_ID=media.com.nimbus.musicplayer
   APPLE_PRIVATE_KEY_PATH=./AuthKey_XXXXXXXXXX.p8
   # Or inline PEM string for containers:
   # APPLE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----"
   ```
3. Restart `python start.py`, open **Providers** in the Nimbus header, and click **Connect Apple Music** to authorize with your Apple ID.
4. *(Native Android Only)*: Place the official Apple MusicKit Android SDK archives (`musickitauth-release.aar` and `mediaplayback-release.aar`) inside `frontend/android/app/libs/` before assembling the APK. Without those proprietary AARs, Android builds still compile cleanly and use `AppleMusic` unavailability fallback messages.

### 2B. Optional: Configure Official YouTube Data API v3
To enable mainstream music search & official **YouTube IFrame** playback inside the **YouTube** search tab and **Mini Video** stage:
1. Enable **YouTube Data API v3** in Google Cloud Console and generate a free API key.
2. Add `YOUTUBE_API_KEY=your_api_key_here` to your root `.env` file.
3. Restart `python start.py`. *(Zero-key built-in offline tracks, Audius full tracks, Radio Browser stations, and Internet Archive recordings work even without a YouTube key.)*

### 2. Install as a Mobile or Desktop PWA
Browsers require **HTTPS** (or `localhost`) to install a Progressive Web App. Deploy to any container host (Railway, Render, or Fly.io) using the included [Dockerfile](Dockerfile) — or open the live HTTPS link above:
- **Android (Chrome / Edge)**: Open the HTTPS URL → tap the browser menu (`⋮`) → **Install app** / **Add to Home screen**.
- **iOS (Safari)**: Open the HTTPS URL → tap **Share** (`□↑`) → **Add to Home Screen**.
- **Windows / macOS (Chrome / Edge)**: Open the URL → click the **Install** icon in the address bar.

### 3. Build Standalone Windows Desktop App (`.exe`)
Package Nimbus into a self-contained Windows application (`dist/Nimbus/Nimbus.exe`) powered by `pywebview` and `PyInstaller`:
```bash
pip install -r requirements-desktop.txt
python build_windows.py
```
Then launch `dist/Nimbus/Nimbus.exe` directly — no separate terminal or browser required.

### 4. Build Native Android App (`.apk` via Capacitor)
Point the Android build at your deployed HTTPS Nimbus backend (see `frontend/.env.example`):
```bash
# In frontend/.env
VITE_API_BASE_URL=https://your-nimbus-backend.onrender.com
```
Then build, sync the Capacitor Android project, and package the APK:
```bash
cd frontend
npm run android:sync
```
- **Android Studio**: run `npm run android:open` and click **Build → Build Bundle(s) / APK(s) → Build APK(s)**.
- **Command Line**:
  ```bash
  cd frontend/android
  ./gradlew assembleDebug    # Windows: gradlew.bat assembleDebug
  ```
Install the generated APK from `frontend/android/app/build/outputs/apk/debug/app-debug.apk` on your Android device.

### 5. Development Mode (Hot Reload)
```bash
# Terminal 1 - FastAPI Backend
python -m uvicorn backend.main:app --host 0.0.0.0 --port 8000 --reload

# Terminal 2 - Vite React Frontend
cd frontend
npm run dev
```

### 6. Optional Live Quick Tunnel
```bash
python run_live.py
```

---

## 🧪 Testing & Verification

Run the automated backend & licensing test suites:
```bash
python -m pytest backend/tests/ -v
python backend/scripts/validate_music_catalog.py --strict
```
Frontend & Capacitor verification:
```bash
cd frontend
npx tsc --noEmit
npm run build
npx cap sync android
```
Latest observed verification results:
- **Backend (`pytest backend/tests/ -v`)**: **18/18 passed** (13 core API tests in `test_api.py` + 5 licensing/SQLite scale/quarantine/MTG-Jamendo tests in `test_music_library.py`).
- **Strict Catalogue Validation (`validate_music_catalog.py --strict`)**: Passed (`22` verified bundled playable tracks, `78.85 MB`, `0` quarantined, `0` missing/corrupt audio files, `0` duplicate IDs or SHA-256 hashes).
- **Frontend (`tsc --noEmit` & `vite build`)**: Passed with `0` TypeScript errors and clean PWA production bundle (`78` precached entries including `/music/catalog.json`, artwork, and all `22` MP3 tracks).
- **Capacitor Sync (`npx cap sync android`)**: Passed cleanly (`0.831s`, `22` tracks and `catalog.json` synced into `android/app/src/main/assets/public/music/`).
- **Android APK (`./gradlew assembleDebug`)**: Not run on this Windows host (Java JDK and Android SDK are not installed locally; Android builds are configured for CI via `.github/workflows/build-android-apk.yml`).

---

## 🛠️ API Reference

| Endpoint | Description |
|---|---|
| `GET /api/music/catalog` | Paginated (`limit`, `offset`) curated catalogue filterable by `source`, `genre`, `mood`, and `verified_only=true` |
| `GET /api/music/search` | Indexed search across title, artist, album, genre, and mood (built-in + configured online provider) |
| `GET /api/music/genres` | Returns ONLY genres with actual playable verified tracks (> 0) and track counts |
| `GET /api/music/moods` | Returns ONLY moods with actual playable verified tracks (> 0) and track counts |
| `GET /api/music/providers` | Provider availability, credential checks, and territory/India status (never exposes secrets) |
| `GET /api/music/licensing-status` | Summary of verified vs. quarantined counts, integrity errors, and manifest presence |
| `GET /api/music/commercial/stream/{id}` | Official authorized commercial stream reference (`503` JSON when unconfigured) |
| `GET /api/providers/status` | Safe unified provider capability check (`nimbus_builtin`, `commercial_online`, `apple_music`, `local_library`) |
| `GET /api/apple-music/developer-token` | Generates cached `ES256` MusicKit developer JWT (`503` JSON when unconfigured) |
| `GET /api/apple-music/search?q=&storefront=&limit=12` | Apple Music catalog song search normalized for Nimbus UI |
| `GET /api/full/trending` / `/search` / `/stream/{id}` | Full-length Audius trending/search & HTTP Range proxy |
| `GET /api/radio-live/stations` / `/search` | Live 24/7 radio streams via Radio Browser API |
| `GET /api/archive/browse` / `/search` | Full-length public recordings via Internet Archive |
| `GET /api/categories` & `/api/categories/{slug}` | Curated regional, genre, and vibe discovery feeds |
| `GET /api/local/tracks` / `/categories` / `/stream/{id}` / `/artwork/{id}` | Auto-scan `music/` folder via `mutagen` + HTTP `206` Range streaming |
| `POST /api/local/upload` | Upload `.mp3`/`.wav`/`.flac`/`.m4a`/`.ogg` into `music/` |
| `GET /api/search?q=&limit=8` & `/api/recommend/{id}` | Spotify 125-genre dataset search & Cosine KNN similarity recommendations |
| `POST /api/mix` & `GET /api/gallery` | Acoustic Vibe Mixer & curated gallery |
| `GET /api/artworks` / `/api/preview/{id}` / `/api/stream?url=` | Artwork resolver, iTunes 30s preview lookup, and allowlisted CORS proxy |
