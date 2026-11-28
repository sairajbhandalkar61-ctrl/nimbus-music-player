import { API_BASE_URL, resolveApiUrl } from '../lib/config';
import { Track } from '../types';
import { sanitizeTrackForStorage } from './libraryStorage';

const CACHE_NAME = 'nimbus-offline-audio-v1';
const OFFLINE_META_KEY = 'nimbus_offline_tracks_v1';

function getOfflineCacheKey(trackId: string): string {
  return `https://nimbus.offline.local/audio/${encodeURIComponent(trackId)}`;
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

function saveOfflineTracks(tracks: Track[]): void {
  try {
    localStorage.setItem(OFFLINE_META_KEY, JSON.stringify(tracks.map(sanitizeTrackForStorage)));
  } catch (e) {
    console.warn('[OfflineCache] Failed saving metadata:', e);
  }
}

export function getTrackAudioFetchUrl(track: Track): string | null {
  if (track.audio_source) return resolveApiUrl(track.audio_source);
  if (track.stream_url) return resolveApiUrl(track.stream_url);
  if (track.localUrl) return track.localUrl;
  if (track.previewUrl) return `${API_BASE_URL}/api/stream?url=${encodeURIComponent(track.previewUrl)}`;
  return null;
}

export async function cacheTrackOffline(track: Track): Promise<boolean> {
  if (typeof window === 'undefined' || !('caches' in window)) return false;

  // Enforce commercial licence & DRM permissions: never download DRM or offline-disallowed streams
  if (
    track.offline_allowed === false ||
    track.source === 'apple_music' ||
    track.source === 'commercial_online' ||
    track.provider === 'commercial_online' ||
    track.id.startsWith('apple_') ||
    track.id.startsWith('7d_')
  ) {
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
    const resp = await fetch(sourceUrl);
    if (!resp.ok) return false;

    const blob = await resp.blob();
    const cache = await caches.open(CACHE_NAME);
    const cacheResp = new Response(blob, {
      status: 200,
      headers: {
        'Content-Type': resp.headers.get('Content-Type') || 'audio/mpeg',
      },
    });
    await cache.put(getOfflineCacheKey(track.id), cacheResp);

    const existing = loadOfflineTracks().filter((t) => t.id !== track.id);
    const savedTrack: Track = {
      ...sanitizeTrackForStorage(resolvedTrack),
      downloadedOffline: true,
    };
    saveOfflineTracks([savedTrack, ...existing]);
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

export async function removeOfflineTrack(trackId: string): Promise<Track[]> {
  if (typeof window !== 'undefined' && 'caches' in window) {
    try {
      const cache = await caches.open(CACHE_NAME);
      await cache.delete(getOfflineCacheKey(trackId));
    } catch {
      // Ignore cache delete errors
    }
  }
  const updated = loadOfflineTracks().filter((t) => t.id !== trackId);
  saveOfflineTracks(updated);
  return updated;
}
