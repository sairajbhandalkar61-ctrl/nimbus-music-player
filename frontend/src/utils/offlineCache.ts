import { API_BASE_URL, resolveApiUrl } from '../lib/config';
import { Track } from '../types';
import { sanitizeTrackForStorage } from './libraryStorage';

const CACHE_NAME = 'nimbus-offline-audio-v1';
const OFFLINE_META_KEY = 'nimbus_offline_tracks_v1';

function getOfflineCacheKey(trackId: string): string {
  return `https://nimbus.offline.local/audio/${encodeURIComponent(trackId)}`;
}

function getOfflineArtworkKey(trackId: string): string {
  return `https://nimbus.offline.local/artwork/${encodeURIComponent(trackId)}`;
}

export function isTrackOfflineDownloadable(track?: Track | null): boolean {
  if (!track) return false;
  if (
    track.offline_allowed === false ||
    track.is_live ||
    track.provider === 'nimbus_builtin' ||
    track.source === 'nimbus_builtin' ||
    track.source === 'radio' ||
    track.source === 'youtube' ||
    track.provider === 'youtube_iframe' ||
    track.source === 'apple_music' ||
    track.source === 'commercial_online' ||
    track.provider === 'commercial_online' ||
    track.id.startsWith('nimbus_') ||
    track.id.startsWith('yt_') ||
    track.id.startsWith('apple_') ||
    track.id.startsWith('7d_') ||
    track.id.startsWith('radio_')
  ) {
    return false;
  }
  return Boolean(track.audio_source || track.stream_url || track.is_full_track || track.previewUrl);
}

export function loadOfflineTracks(): Track[] {
  try {
    const raw = localStorage.getItem(OFFLINE_META_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveOfflineTracks(tracks: Track[]): void {
  try {
    localStorage.setItem(OFFLINE_META_KEY, JSON.stringify(tracks.map(sanitizeTrackForStorage)));
  } catch (e) {
    console.warn('[OfflineCache] Failed saving metadata:', e);
  }
}

export function getOfflineStorageStats(tracks: Track[] = loadOfflineTracks()): {
  count: number;
  totalBytes: number;
  formattedSize: string;
} {
  let totalBytes = 0;
  for (const t of tracks) {
    if (typeof t.fileSizeBytes === 'number' && t.fileSizeBytes > 0) {
      totalBytes += t.fileSizeBytes;
    }
  }
  const mb = totalBytes / (1024 * 1024);
  const formattedSize =
    totalBytes === 0
      ? '0 MB'
      : mb >= 1
        ? `${mb.toFixed(1)} MB`
        : `${Math.max(1, Math.round(totalBytes / 1024))} KB`;
  return { count: tracks.length, totalBytes, formattedSize };
}

export function getTrackAudioFetchUrl(track: Track): string | null {
  if (track.audio_source) return resolveApiUrl(track.audio_source);
  if (track.stream_url) return resolveApiUrl(track.stream_url);
  if (track.localUrl) return track.localUrl;
  if (track.previewUrl) return `${API_BASE_URL}/api/stream?url=${encodeURIComponent(track.previewUrl)}`;
  return null;
}

export async function cacheTrackOffline(
  track: Track,
  onProgress?: (percent: number) => void
): Promise<boolean> {
  if (typeof window === 'undefined' || !('caches' in window)) return false;

  if (!isTrackOfflineDownloadable(track)) {
    return false;
  }

  let sourceUrl = getTrackAudioFetchUrl(track);
  let resolvedTrack = { ...track };

  // Resolve iTunes preview URL if catalog track doesn't have one yet
  if (!sourceUrl && !track.isLocal && !track.id.startsWith('audius_') && !track.id.startsWith('local')) {
    try {
      const previewRes = await fetch(`${API_BASE_URL}/api/preview/${track.id}`);
      if (previewRes.ok) {
        const previewData = await previewRes.json();
        if (previewData.previewUrl) {
          resolvedTrack.previewUrl = previewData.previewUrl;
          resolvedTrack.artworkUrl = previewData.artworkUrl || resolvedTrack.artworkUrl;
          sourceUrl = `${API_BASE_URL}/api/stream?url=${encodeURIComponent(previewData.previewUrl)}`;
        }
      }
    } catch {
      // Ignore network errors
    }
  }

  if (!sourceUrl) return false;

  try {
    onProgress?.(6);
    const resp = await fetch(sourceUrl);
    if (!resp.ok) return false;

    const totalLen = Number(resp.headers.get('Content-Length') || 0);
    let blob: Blob;

    if (resp.body && typeof resp.body.getReader === 'function') {
      const reader = resp.body.getReader();
      const chunks: BlobPart[] = [];
      let loaded = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          const copy = new Uint8Array(value.byteLength);
          copy.set(value);
          chunks.push(copy.buffer);
          loaded += value.byteLength;
          if (totalLen > 0) {
            onProgress?.(Math.min(96, Math.round((loaded / totalLen) * 95)));
          } else {
            onProgress?.(Math.min(90, 15 + Math.round((loaded / (4 * 1024 * 1024)) * 75)));
          }
        }
      }
      blob = new Blob(chunks, {
        type: resp.headers.get('Content-Type') || 'audio/mpeg',
      });
    } else {
      blob = await resp.blob();
    }

    const cache = await caches.open(CACHE_NAME);
    const cacheResp = new Response(blob, {
      status: 200,
      headers: {
        'Content-Type': resp.headers.get('Content-Type') || 'audio/mpeg',
      },
    });
    await cache.put(getOfflineCacheKey(track.id), cacheResp);

    // Best-effort offline artwork caching so Offline Mode keeps rich covers
    const artUrl = resolveApiUrl(resolvedTrack.artworkUrl || resolvedTrack.artwork);
    if (artUrl) {
      try {
        const artResp = await fetch(artUrl);
        if (artResp.ok) {
          const artBlob = await artResp.blob();
          await cache.put(
            getOfflineArtworkKey(track.id),
            new Response(artBlob, {
              status: 200,
              headers: { 'Content-Type': artResp.headers.get('Content-Type') || 'image/jpeg' },
            })
          );
        }
      } catch {
        // Optional artwork cache failure should never abort audio caching
      }
    }

    const existing = loadOfflineTracks().filter((t) => t.id !== track.id);
    const savedTrack: Track = {
      ...sanitizeTrackForStorage(resolvedTrack),
      fileSizeBytes: blob.size || resolvedTrack.fileSizeBytes,
      downloadedOffline: true,
    };
    saveOfflineTracks([savedTrack, ...existing]);
    onProgress?.(100);
    return true;
  } catch (e) {
    console.warn('[OfflineCache] Cache failed:', e);
    return false;
  }
}

export async function resolveOfflineUrl(trackId: string): Promise<string | null> {
  if (typeof window === 'undefined' || !('caches' in window)) return null;
  try {
    const cache = await caches.open(CACHE_NAME);
    const match = await cache.match(getOfflineCacheKey(trackId));
    if (!match) return null;
    const blob = await match.blob();
    return URL.createObjectURL(blob);
  } catch {
    return null;
  }
}

export async function resolveOfflineArtworkUrl(trackId: string): Promise<string | null> {
  if (typeof window === 'undefined' || !('caches' in window)) return null;
  try {
    const cache = await caches.open(CACHE_NAME);
    const match = await cache.match(getOfflineArtworkKey(trackId));
    if (!match) return null;
    const blob = await match.blob();
    return URL.createObjectURL(blob);
  } catch {
    return null;
  }
}

export async function removeOfflineTrack(trackId: string): Promise<Track[]> {
  if (typeof window !== 'undefined' && 'caches' in window) {
    try {
      const cache = await caches.open(CACHE_NAME);
      await cache.delete(getOfflineCacheKey(trackId));
      await cache.delete(getOfflineArtworkKey(trackId));
    } catch {
      // Ignore cache delete errors
    }
  }
  const updated = loadOfflineTracks().filter((t) => t.id !== trackId);
  saveOfflineTracks(updated);
  return updated;
}

export async function clearAllOfflineTracks(): Promise<Track[]> {
  if (typeof window !== 'undefined' && 'caches' in window) {
    try {
      await caches.delete(CACHE_NAME);
    } catch {
      // ignore
    }
  }
  saveOfflineTracks([]);
  return [];
}
