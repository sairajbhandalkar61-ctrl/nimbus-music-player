import { parseBlob } from 'music-metadata';
import { CrossfadeDuration, EqPresetId, PlayHistoryItem, PlaybackSpeed, Playlist, Track } from '../types';

const KEYS = {
  LIKED: 'nimbus_liked_tracks_v1',
  PLAYLISTS: 'nimbus_playlists_v1',
  HISTORY: 'nimbus_play_history_v1',
  LOCAL_TRACKS: 'nimbus_local_tracks_v1',
  EQ: 'nimbus_eq_settings_v1',
  CROSSFADE: 'nimbus_crossfade_v1',
  NORMALIZE: 'nimbus_volume_norm_v1',
  SPEED: 'nimbus_playback_speed_v1',
  FOLLOWED_ARTISTS: 'nimbus_followed_artists_v1',
};

const IDB_NAME = 'nimbus_local_audio_db';
const IDB_VERSION = 2;
const IDB_AUDIO_STORE = 'audio_files';
const IDB_ARTWORK_STORE = 'artwork_files';

const memoryArtworkUrls = new Map<string, string>();
const memoryAudioUrls = new Map<string, string>();

function safeParse<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeSave<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    console.warn(`[Storage] Failed saving ${key}:`, e);
  }
}

/** Strip transient blob: URLs before serializing to JSON/localStorage */
export function sanitizeTrackForStorage(track: Track): Track {
  const cleaned = { ...track };
  if (cleaned.localUrl?.startsWith('blob:')) {
    delete cleaned.localUrl;
  }
  if (cleaned.artworkUrl?.startsWith('blob:')) {
    cleaned.artworkUrl = null;
  }
  if (cleaned.artwork?.startsWith('blob:')) {
    cleaned.artwork = null;
  }
  return cleaned;
}

export function loadLikedTracks(): Track[] {
  return safeParse<Track[]>(KEYS.LIKED, []);
}

export function saveLikedTracks(tracks: Track[]): void {
  safeSave(KEYS.LIKED, tracks.map(sanitizeTrackForStorage));
}

export function loadPlaylists(): Playlist[] {
  return safeParse<Playlist[]>(KEYS.PLAYLISTS, []);
}

export function savePlaylists(playlists: Playlist[]): void {
  safeSave(
    KEYS.PLAYLISTS,
    playlists.map((p) => ({
      ...p,
      tracks: p.tracks.map(sanitizeTrackForStorage),
    }))
  );
}

export function loadPlayHistory(): PlayHistoryItem[] {
  return safeParse<PlayHistoryItem[]>(KEYS.HISTORY, []);
}

export function savePlayHistory(history: PlayHistoryItem[]): void {
  safeSave(
    KEYS.HISTORY,
    history.slice(0, 200).map((item) => ({
      playedAt: item.playedAt,
      track: sanitizeTrackForStorage(item.track),
    }))
  );
}

export function loadLocalTracks(): Track[] {
  return safeParse<Track[]>(KEYS.LOCAL_TRACKS, []);
}

export function saveLocalTracks(tracks: Track[]): void {
  safeSave(KEYS.LOCAL_TRACKS, tracks.map(sanitizeTrackForStorage));
}

export interface StoredEqSettings {
  preset: EqPresetId;
  bands: number[];
}

export function loadEqSettings(): StoredEqSettings {
  const parsed = safeParse<StoredEqSettings | null>(KEYS.EQ, null);
  if (parsed && Array.isArray(parsed.bands) && parsed.bands.length === 5) {
    return parsed;
  }
  return { preset: 'flat', bands: [0, 0, 0, 0, 0] };
}

export function saveEqSettings(settings: StoredEqSettings): void {
  safeSave(KEYS.EQ, settings);
}

export function loadCrossfade(): CrossfadeDuration {
  const val = safeParse<number>(KEYS.CROSSFADE, 0);
  if (val === 2 || val === 4 || val === 6) return val;
  return 0;
}

export function saveCrossfade(seconds: CrossfadeDuration): void {
  safeSave(KEYS.CROSSFADE, seconds);
}

export function loadNormalization(): boolean {
  return Boolean(safeParse<boolean>(KEYS.NORMALIZE, false));
}

export function saveNormalization(enabled: boolean): void {
  safeSave(KEYS.NORMALIZE, enabled);
}

export function loadPlaybackSpeed(): PlaybackSpeed {
  const val = safeParse<number>(KEYS.SPEED, 1);
  if (val === 0.75 || val === 1 || val === 1.25 || val === 1.5) return val;
  return 1;
}

export function savePlaybackSpeed(speed: PlaybackSpeed): void {
  safeSave(KEYS.SPEED, speed);
}

export function loadFollowedArtists(): string[] {
  return safeParse<string[]>(KEYS.FOLLOWED_ARTISTS, []);
}

export function saveFollowedArtists(artists: string[]): void {
  safeSave(KEYS.FOLLOWED_ARTISTS, artists);
}

/** IndexedDB helpers so imported local audio files & cover art persist across restarts */
function openAudioDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(IDB_NAME, IDB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_AUDIO_STORE)) {
        db.createObjectStore(IDB_AUDIO_STORE);
      }
      if (!db.objectStoreNames.contains(IDB_ARTWORK_STORE)) {
        db.createObjectStore(IDB_ARTWORK_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveLocalAudioBlob(trackId: string, file: Blob): Promise<void> {
  try {
    const db = await openAudioDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_AUDIO_STORE, 'readwrite');
      tx.objectStore(IDB_AUDIO_STORE).put(file, trackId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch (e) {
    console.warn('[IDB] Could not persist local audio blob:', e);
  }
}

export async function saveLocalArtworkBlob(trackId: string, artBlob: Blob): Promise<string | null> {
  try {
    const db = await openAudioDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_ARTWORK_STORE, 'readwrite');
      tx.objectStore(IDB_ARTWORK_STORE).put(artBlob, trackId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
    const url = URL.createObjectURL(artBlob);
    memoryArtworkUrls.set(trackId, url);
    return url;
  } catch (e) {
    console.warn('[IDB] Could not persist local artwork blob:', e);
    return null;
  }
}

export async function loadLocalAudioUrl(trackId: string): Promise<string | null> {
  const cached = memoryAudioUrls.get(trackId);
  if (cached) return cached;
  try {
    const db = await openAudioDb();
    const blob = await new Promise<Blob | undefined>((resolve, reject) => {
      const tx = db.transaction(IDB_AUDIO_STORE, 'readonly');
      const req = tx.objectStore(IDB_AUDIO_STORE).get(trackId);
      req.onsuccess = () => resolve(req.result as Blob | undefined);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (blob) {
      const url = URL.createObjectURL(blob);
      memoryAudioUrls.set(trackId, url);
      return url;
    }
  } catch (e) {
    console.warn('[IDB] Could not load local audio blob:', e);
  }
  return null;
}

export async function loadLocalArtworkUrl(trackId: string): Promise<string | null> {
  const cached = memoryArtworkUrls.get(trackId);
  if (cached) return cached;
  try {
    const db = await openAudioDb();
    const blob = await new Promise<Blob | undefined>((resolve, reject) => {
      const tx = db.transaction(IDB_ARTWORK_STORE, 'readonly');
      const req = tx.objectStore(IDB_ARTWORK_STORE).get(trackId);
      req.onsuccess = () => resolve(req.result as Blob | undefined);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (blob) {
      const url = URL.createObjectURL(blob);
      memoryArtworkUrls.set(trackId, url);
      return url;
    }
  } catch {
    // Silent fallback when no artwork was extracted
  }
  return null;
}

export async function deleteLocalAudioAssets(trackId: string): Promise<void> {
  const prevAudio = memoryAudioUrls.get(trackId);
  if (prevAudio) {
    URL.revokeObjectURL(prevAudio);
    memoryAudioUrls.delete(trackId);
  }
  const prevArt = memoryArtworkUrls.get(trackId);
  if (prevArt) {
    URL.revokeObjectURL(prevArt);
    memoryArtworkUrls.delete(trackId);
  }

  try {
    const db = await openAudioDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([IDB_AUDIO_STORE, IDB_ARTWORK_STORE], 'readwrite');
      tx.objectStore(IDB_AUDIO_STORE).delete(trackId);
      tx.objectStore(IDB_ARTWORK_STORE).delete(trackId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch (e) {
    console.warn('[IDB] Failed deleting local track blobs:', e);
  }
}

export async function hydrateLocalTrackAssets(tracks: Track[]): Promise<Track[]> {
  const hydrated: Track[] = [];
  for (const t of tracks) {
    if (!t.isLocal) {
      hydrated.push(t);
      continue;
    }
    const artUrl = t.artworkUrl && !t.artworkUrl.startsWith('blob:')
      ? t.artworkUrl
      : await loadLocalArtworkUrl(t.id);
    hydrated.push({
      ...t,
      artwork: artUrl || t.artwork || null,
      artworkUrl: artUrl || t.artworkUrl || null,
    });
  }
  return hydrated;
}

export function buildFileFingerprint(file: Pick<File, 'name' | 'size'>): string {
  return `${file.name.trim().toLowerCase()}::${file.size}`;
}

export function isDuplicateLocalFile(file: File, existingTracks: Track[]): boolean {
  const fp = buildFileFingerprint(file);
  const hashId = computeLocalTrackId(file);
  return existingTracks.some((t) => t.id === hashId || t.fileKey === fp);
}

export function computeLocalTrackId(file: Pick<File, 'name' | 'size'>): string {
  let hash = 0;
  const seed = `${file.name}:${file.size}`;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash << 5) - hash + seed.charCodeAt(i);
    hash |= 0;
  }
  return `local-${Math.abs(hash).toString(36)}`;
}

/** Basic synchronous filename fallback parser ("Artist - Title.mp3") */
export function parseLocalAudioFile(file: File): Track {
  const baseName = file.name.replace(/\.[^/.]+$/, '').trim();
  let artists = 'Local Audio';
  let title = baseName || 'Untitled Track';

  const dashMatch = baseName.split(/\s+[-\u2013\u2014]\s+/);
  if (dashMatch.length >= 2 && dashMatch[0].trim() && dashMatch[1].trim()) {
    artists = dashMatch[0].trim();
    title = dashMatch.slice(1).join(' - ').trim();
  }

  const id = computeLocalTrackId(file);
  const nowYear = new Date().getFullYear();
  const localUrl = URL.createObjectURL(file);
  memoryAudioUrls.set(id, localUrl);

  return {
    id,
    name: title,
    title,
    artists,
    artist: artists,
    album: 'Local Library',
    year: nowYear,
    popularity: 100,
    duration_ms: 0,
    duration: 0,
    valence: 0.55,
    energy: 0.65,
    danceability: 0.6,
    acousticness: 0.25,
    tempo: 120,
    key: 0,
    mode: 1,
    mood: 'local',
    genre: 'local',
    decade: Math.floor(nowYear / 10) * 10,
    is_full_track: true,
    isLocal: true,
    source: 'local',
    localUrl,
    previewUrl: null,
    fileSizeBytes: file.size,
    fileKey: buildFileFingerprint(file),
  };
}

/**
 * Parses full ID3 / MP4 / FLAC / Vorbis metadata + embedded artwork + exact duration
 * directly in the browser, persisting both audio & artwork blobs in IndexedDB.
 */
export async function importAndExtractLocalAudioFile(file: File): Promise<Track> {
  const base = parseLocalAudioFile(file);
  let extractedArtUrl: string | null = null;

  try {
    const metadata = await parseBlob(file, { duration: true });
    const common = metadata.common;
    const format = metadata.format;

    if (common.title?.trim()) {
      base.name = common.title.trim();
      base.title = base.name;
    }
    const artistVal =
      (Array.isArray(common.artists) && common.artists.length > 0
        ? common.artists.join(', ')
        : common.artist) || '';
    if (artistVal.trim()) {
      base.artists = artistVal.trim();
      base.artist = base.artists;
    }
    if (common.album?.trim()) {
      base.album = common.album.trim();
    }
    if (Array.isArray(common.genres) && common.genres[0]) {
      base.genre = common.genres[0].trim();
    }
    if (common.year && common.year > 1900) {
      base.year = common.year;
      base.decade = Math.floor(common.year / 10) * 10;
    }
    if (typeof format.duration === 'number' && Number.isFinite(format.duration) && format.duration > 0) {
      base.duration = Math.round(format.duration * 100) / 100;
      base.duration_ms = Math.round(format.duration * 1000);
    }
    if (Array.isArray(common.picture) && common.picture.length > 0) {
      const pic = common.picture[0];
      if (pic.data && pic.data.byteLength > 0) {
        const mime = pic.format || 'image/jpeg';
        const copy = new Uint8Array(pic.data.byteLength);
        copy.set(pic.data);
        const artBlob = new Blob([copy], { type: mime });
        extractedArtUrl = await saveLocalArtworkBlob(base.id, artBlob);
      }
    }
  } catch (err) {
    console.warn(`[LocalImport] Metadata fallback for "${file.name}":`, err);
  }

  // Browser HTMLAudioElement duration fallback when container header omits length
  if (!base.duration_ms && base.localUrl) {
    try {
      const probed = await new Promise<number>((resolve) => {
        const a = new Audio();
        const done = (val: number) => {
          a.src = '';
          resolve(val);
        };
        const timer = window.setTimeout(() => done(0), 2500);
        a.addEventListener('loadedmetadata', () => {
          window.clearTimeout(timer);
          done(Number.isFinite(a.duration) && a.duration > 0 ? a.duration : 0);
        });
        a.addEventListener('error', () => {
          window.clearTimeout(timer);
          done(0);
        });
        a.src = base.localUrl!;
      });
      if (probed > 0) {
        base.duration = Math.round(probed * 100) / 100;
        base.duration_ms = Math.round(probed * 1000);
      }
    } catch {
      // ignore duration probe errors
    }
  }

  if (extractedArtUrl) {
    base.artworkUrl = extractedArtUrl;
    base.artwork = extractedArtUrl;
  }

  await saveLocalAudioBlob(base.id, file);
  return base;
}

export function getLocalStorageStats(tracks: Track[]): {
  count: number;
  totalBytes: number;
  formattedSize: string;
} {
  const count = tracks.length;
  const totalBytes = tracks.reduce((acc, t) => acc + (t.fileSizeBytes || 0), 0);
  if (totalBytes <= 0) {
    return { count, totalBytes: 0, formattedSize: '0 MB' };
  }
  const mb = totalBytes / (1024 * 1024);
  if (mb >= 1024) {
    return { count, totalBytes, formattedSize: `${(mb / 1024).toFixed(2)} GB` };
  }
  return { count, totalBytes, formattedSize: `${mb < 1 ? mb.toFixed(1) : Math.round(mb)} MB` };
}

export interface LibraryExportPayload {
  version: number;
  exportedAt: string;
  likedTracks: Track[];
  playlists: Playlist[];
  playHistory: PlayHistoryItem[];
}

export function buildLibraryExportJson(
  likedTracks: Track[],
  playlists: Playlist[],
  playHistory: PlayHistoryItem[]
): string {
  const payload: LibraryExportPayload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    likedTracks: likedTracks.map(sanitizeTrackForStorage),
    playlists: playlists.map((p) => ({
      ...p,
      tracks: p.tracks.map(sanitizeTrackForStorage),
    })),
    playHistory: playHistory.map((h) => ({
      playedAt: h.playedAt,
      track: sanitizeTrackForStorage(h.track),
    })),
  };
  return JSON.stringify(payload, null, 2);
}

export function parseLibraryImportJson(raw: string): LibraryExportPayload | null {
  try {
    const data = JSON.parse(raw);
    if (!data || typeof data !== 'object') return null;
    const likedTracks = Array.isArray(data.likedTracks) ? data.likedTracks : [];
    const playlists = Array.isArray(data.playlists) ? data.playlists : [];
    const playHistory = Array.isArray(data.playHistory) ? data.playHistory : [];
    return {
      version: Number(data.version) || 1,
      exportedAt: String(data.exportedAt || new Date().toISOString()),
      likedTracks,
      playlists,
      playHistory,
    };
  } catch {
    return null;
  }
}
