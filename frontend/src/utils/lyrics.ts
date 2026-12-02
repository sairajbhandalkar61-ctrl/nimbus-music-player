import { LyricLine, Track } from '../types';
import { usePlayerStore } from '../store/usePlayerStore';

export interface CachedLyrics {
  synced: LyricLine[];
  plain: string | null;
  status: 'found' | 'not_found';
}

export const lyricsCache = new Map<string, CachedLyrics>();

export function parseLrc(lrcText: string): LyricLine[] {
  const lines: LyricLine[] = [];
  const timeTagRegex = /\[(\d{1,3}):(\d{2})(?:\.(\d{1,3}))?\]/g;

  for (const rawLine of lrcText.split(/\r?\n/)) {
    const matches = [...rawLine.matchAll(timeTagRegex)];
    if (matches.length === 0) continue;

    const text = rawLine.replace(timeTagRegex, '').trim();
    for (const m of matches) {
      const mins = parseInt(m[1], 10);
      const secs = parseInt(m[2], 10);
      const fracStr = m[3] || '0';
      const frac = parseInt(fracStr, 10) / Math.pow(10, fracStr.length);
      const time = mins * 60 + secs + frac;
      lines.push({ time, text: text || '♪' });
    }
  }

  return lines.sort((a, b) => a.time - b.time);
}

export async function fetchLyricsForTrack(track: Track): Promise<CachedLyrics> {
  if (lyricsCache.has(track.id)) {
    return lyricsCache.get(track.id)!;
  }

  if (usePlayerStore.getState().phoenixSettings.isolationMode) {
    return { synced: [], plain: null, status: 'not_found' };
  }

  const cleanTitle = track.name
    .replace(/-\s*Remastered.*|\(Remastered.*\)|\(feat\..*?\)|\[.*?\]/gi, '')
    .trim();
  const primaryArtist = track.artists.split(',')[0].trim();

  const tryParse = (payload: { syncedLyrics?: string; plainLyrics?: string } | null): CachedLyrics | null => {
    if (!payload) return null;
    if (payload.syncedLyrics) {
      const synced = parseLrc(payload.syncedLyrics);
      if (synced.length > 0) {
        return { synced, plain: payload.plainLyrics || null, status: 'found' };
      }
    }
    if (payload.plainLyrics) {
      return { synced: [], plain: payload.plainLyrics, status: 'found' };
    }
    return null;
  };

  try {
    const params = new URLSearchParams({
      track_name: cleanTitle,
      artist_name: primaryArtist,
    });
    if (track.duration_ms > 0) {
      params.set('duration', String(Math.round(track.duration_ms / 1000)));
    }

    const res = await fetch(`https://lrclib.net/api/get?${params.toString()}`);
    if (res.ok) {
      const data = await res.json();
      const parsed = tryParse(data);
      if (parsed) {
        lyricsCache.set(track.id, parsed);
        return parsed;
      }
    }

    const searchParams = new URLSearchParams({
      track_name: cleanTitle,
      artist_name: primaryArtist,
    });
    const searchRes = await fetch(`https://lrclib.net/api/search?${searchParams.toString()}`);
    if (searchRes.ok) {
      const list = await searchRes.json();
      if (Array.isArray(list) && list.length > 0) {
        const best = list.find((item) => item?.syncedLyrics) || list[0];
        const parsed = tryParse(best);
        if (parsed) {
          lyricsCache.set(track.id, parsed);
          return parsed;
        }
      }
    }
  } catch (e) {
    console.warn('[Lyrics] LRCLIB lookup failed:', e);
  }

  const empty: CachedLyrics = { synced: [], plain: null, status: 'not_found' };
  lyricsCache.set(track.id, empty);
  return empty;
}
