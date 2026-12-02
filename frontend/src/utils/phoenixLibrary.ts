import { SortSpec, Track, TrackMetadataOverride } from '../types';
import { PhoenixSettings } from './phoenixStorage';

export interface AlbumGroup {
  name: string;
  artist: string;
  artworkUrl?: string | null;
  tracks: Track[];
  latestYear: number;
}

export interface ArtistGroup {
  name: string;
  artworkCandidates: string[];
  albums: string[];
  tracks: Track[];
  genre: string;
}

export interface GenreGroup {
  name: string;
  tracks: Track[];
  artworkUrl?: string | null;
}

/**
 * Strip parenthetical/bracket tags & "feat." suffixes cleanly (matches Phoenix aestheticText).
 */
export function aestheticText(title: string): string {
  let clean = title || 'Untitled';
  for (let i = 0; i < 4; i++) {
    clean = clean.replace(/\s*[\(\[].*?[\)\]]\s*/g, ' ').trim();
  }
  const featIdx = clean.search(/\s+(feat\.?|ft\.?)\b/i);
  if (featIdx > 0) {
    clean = clean.slice(0, featIdx).trim();
  }
  return clean || title || 'Untitled';
}

export function applyTrackOverrides(
  track: Track,
  overrides: Record<string, TrackMetadataOverride>
): Track {
  const patch = overrides[track.id];
  if (!patch) return track;
  const nextName = patch.name ?? track.name;
  const nextArtists = patch.artists ?? track.artists;
  const nextAlbum = patch.album ?? track.album;
  const nextGenre = patch.genre ?? track.genre;
  const nextArtwork = patch.artworkUrl ?? track.artworkUrl;
  return {
    ...track,
    name: nextName,
    title: nextName,
    artists: nextArtists,
    artist: nextArtists,
    album: nextAlbum,
    genre: nextGenre,
    artworkUrl: nextArtwork,
    artwork: nextArtwork,
  };
}

export function filterLibraryTracks(
  tracks: Track[],
  settings: PhoenixSettings,
  hiddenTrackIds: string[]
): Track[] {
  const hiddenSet = new Set(hiddenTrackIds);
  const folders = settings.selectedFolders.map((f) => f.toLowerCase());

  return tracks.filter((t) => {
    if (hiddenSet.has(t.id)) return false;
    if (settings.clutterFree30s) {
      const durMs =
        t.duration_ms ||
        (typeof t.duration === 'number' && t.duration > 0 ? Math.round(t.duration * 1000) : 0);
      if (durMs > 0 && durMs < 30000 && !t.is_live) return false;
    }
    if (settings.stopUnknownArtist) {
      const a = (t.artists || t.artist || '').trim().toLowerCase();
      if (!a || a === '<unknown>' || a === 'unknown' || a === 'unknown artist') return false;
    }
    if (settings.customScanEnabled && folders.length > 0) {
      const trackPath = `${t.folder || ''} ${t.audio_source || ''} ${t.fileKey || ''} ${t.source || ''}`.toLowerCase();
      if (!folders.some((f) => trackPath.includes(f))) {
        return false;
      }
    }
    return true;
  });
}

export function sortTracks(
  tracks: Track[],
  spec: SortSpec<'title' | 'date' | 'album' | 'artist'>
): Track[] {
  const dir = spec.dir === 'desc' ? -1 : 1;
  return [...tracks].sort((a, b) => {
    if (spec.by === 'date') {
      return ((a.year || 0) - (b.year || 0)) * dir;
    }
    if (spec.by === 'album') {
      const cmp = (a.album || '').localeCompare(b.album || '', undefined, { sensitivity: 'base' });
      if (cmp !== 0) return cmp * dir;
    } else if (spec.by === 'artist') {
      const cmp = (a.artists || '').localeCompare(b.artists || '', undefined, { sensitivity: 'base' });
      if (cmp !== 0) return cmp * dir;
    }
    return (a.name || '').localeCompare(b.name || '', undefined, { sensitivity: 'base' }) * dir;
  });
}

export function groupAlbums(tracks: Track[], spec: SortSpec<'date' | 'title'>): AlbumGroup[] {
  const map = new Map<string, AlbumGroup>();
  for (const t of tracks) {
    const albumName = (t.album || (t.genre ? `${t.genre} Collection` : 'Singles')).trim();
    const key = albumName.toLowerCase();
    let entry = map.get(key);
    if (!entry) {
      entry = {
        name: albumName,
        artist: (t.artists || 'Unknown Artist').split(',')[0].trim(),
        artworkUrl: t.artworkUrl || t.artwork || null,
        tracks: [],
        latestYear: t.year || 2024,
      };
      map.set(key, entry);
    }
    entry.tracks.push(t);
    if (!entry.artworkUrl && (t.artworkUrl || t.artwork)) {
      entry.artworkUrl = t.artworkUrl || t.artwork;
    }
    if ((t.year || 0) > entry.latestYear) entry.latestYear = t.year || entry.latestYear;
  }

  const dir = spec.dir === 'desc' ? -1 : 1;
  return Array.from(map.values()).sort((a, b) => {
    if (spec.by === 'date') return (a.latestYear - b.latestYear) * dir;
    return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }) * dir;
  });
}

export function primaryArtistName(raw?: string | null): string {
  const base = (raw || 'Unknown Artist').split(',')[0];
  const featCut = base.search(/\s+(feat\.?|ft\.?)\b/i);
  return (featCut > 0 ? base.slice(0, featCut) : base).trim() || 'Unknown Artist';
}

export function groupArtists(
  tracks: Track[],
  spec: SortSpec<'title' | 'date' | 'album'>
): ArtistGroup[] {
  const map = new Map<string, ArtistGroup>();
  for (const t of tracks) {
    const name = primaryArtistName(t.artists || t.artist);
    const key = name.toLowerCase();
    let entry = map.get(key);
    if (!entry) {
      entry = {
        name,
        artworkCandidates: [],
        albums: [],
        tracks: [],
        genre: t.genre || 'Music',
      };
      map.set(key, entry);
    }
    entry.tracks.push(t);
    const art = t.artworkUrl || t.artwork;
    if (art && !entry.artworkCandidates.includes(art) && entry.artworkCandidates.length < 4) {
      entry.artworkCandidates.push(art);
    }
    const alb = (t.album || '').trim();
    if (alb && !entry.albums.includes(alb)) entry.albums.push(alb);
  }

  const dir = spec.dir === 'desc' ? -1 : 1;
  return Array.from(map.values()).sort((a, b) => {
    if (spec.by === 'album') return (a.albums.length - b.albums.length) * dir;
    if (spec.by === 'date') return (a.tracks.length - b.tracks.length) * dir;
    return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }) * dir;
  });
}

export function groupGenres(
  tracks: Track[],
  sortSpec?: SortSpec<'title' | 'date' | 'album' | 'artist'>
): GenreGroup[] {
  const map = new Map<string, GenreGroup>();
  for (const t of tracks) {
    const genre = (t.genre || t.mood || 'Mixed').trim();
    const key = genre.toLowerCase();
    let entry = map.get(key);
    if (!entry) {
      entry = {
        name: genre,
        tracks: [],
        artworkUrl: t.artworkUrl || t.artwork || null,
      };
      map.set(key, entry);
    }
    entry.tracks.push(t);
    if (!entry.artworkUrl && (t.artworkUrl || t.artwork)) {
      entry.artworkUrl = t.artworkUrl || t.artwork;
    }
  }
  return Array.from(map.values())
    .map((g) => ({
      ...g,
      tracks: sortSpec ? sortTracks(g.tracks, sortSpec) : g.tracks,
    }))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
}

/**
 * Derive realistic audiophile telemetry line matching Phoenix's footer readout.
 */
export function getAudiophileSpecLine(track: Track | null, sampleRate = 44100): string {
  if (!track) return '44.1 kHz • Web Audio DSP';
  if (track.is_live || track.source === 'radio') return '128 Kbps • Live Radio Stream';
  if (track.source === 'youtube') return '256 Kbps • YouTube Official IFrame';
  if (track.source === 'apple_music') return '256 Kbps • 44100 Hz • AAC MusicKit';
  if (track.source === 'nimbus_builtin' || track.id.startsWith('nimbus_')) {
    return `64 Kbps • ${sampleRate} Hz • MP3 Stereo`;
  }
  if (track.isLocal) {
    const secs =
      track.duration_ms && track.duration_ms > 0
        ? track.duration_ms / 1000
        : track.duration && track.duration > 0
          ? track.duration
          : 0;
    const kbps =
      track.fileSizeBytes && secs > 1
        ? Math.max(48, Math.round((track.fileSizeBytes * 8) / secs / 1000))
        : 320;
    const extMatch = (track.fileKey || track.audio_source || '').match(/\.([a-z0-9]+)$/i);
    const fmt = extMatch ? extMatch[1].toUpperCase() : 'LOCAL';
    return `${kbps} Kbps • ${sampleRate} Hz • ${fmt}`;
  }
  if (track.source === 'audius') return `320 Kbps • ${sampleRate} Hz • Audius Stream`;
  if (track.source === 'archive') return `192 Kbps • ${sampleRate} Hz • Internet Archive`;
  return `256 Kbps • ${sampleRate} Hz • Stereo`;
}

async function loadImageForCanvas(src: string | null | undefined): Promise<HTMLImageElement | null> {
  if (!src) return null;
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/**
 * Generates Phoenix-style blurred minimalist portrait PNG wallpaper (1080x2400).
 */
export async function generateWallpaperBlob(
  track: Track,
  artworkSrc: string | null | undefined
): Promise<Blob | null> {
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 2400;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#0c1418';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const img = await loadImageForCanvas(artworkSrc);
  if (img) {
    ctx.save();
    ctx.filter = 'blur(54px)';
    const scale = Math.max(canvas.width / img.width, canvas.height / img.height) * 1.15;
    const w = img.width * scale;
    const h = img.height * scale;
    ctx.drawImage(img, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
    ctx.restore();
  }

  ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '100 84px "Raleway", "Urbanist", sans-serif';
  const title = aestheticText(track.name);
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 18;
  ctx.fillText(title, canvas.width / 2, canvas.height * 0.5, canvas.width - 140);

  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), 'image/png'));
}

/**
 * Generates Phoenix-style Share Now Playing Story Card PNG (1080x1920).
 */
export async function generateShareCardBlob(
  track: Track,
  artworkSrc: string | null | undefined,
  specLine: string
): Promise<Blob | null> {
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1920;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#080b0f';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const img = await loadImageForCanvas(artworkSrc);
  if (img) {
    ctx.save();
    ctx.filter = 'blur(50px)';
    const scale = Math.max(canvas.width / img.width, canvas.height / img.height) * 1.15;
    const w = img.width * scale;
    const h = img.height * scale;
    ctx.drawImage(img, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
    ctx.restore();
  }

  ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Sharp centered cover art card
  const artSize = 720;
  const artX = (canvas.width - artSize) / 2;
  const artY = 390;
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
  ctx.shadowBlur = 45;
  ctx.shadowOffsetY = 18;
  ctx.fillStyle = '#141820';
  ctx.beginPath();
  ctx.roundRect(artX, artY, artSize, artSize, 32);
  ctx.fill();
  ctx.clip();
  if (img) {
    const scale = Math.max(artSize / img.width, artSize / img.height);
    const dw = img.width * scale;
    const dh = img.height * scale;
    ctx.drawImage(img, artX + (artSize - dw) / 2, artY + (artSize - dh) / 2, dw, dh);
  }
  ctx.restore();

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'left';
  ctx.font = '600 58px "Urbanist", sans-serif';
  ctx.fillText(track.name, artX, artY + artSize + 115, artSize);

  ctx.fillStyle = 'rgba(255,255,255,0.72)';
  ctx.font = '400 34px "Urbanist", sans-serif';
  const sub = `${track.artists}${track.album ? ` - ${track.album}` : ''}`;
  ctx.fillText(sub, artX, artY + artSize + 185, artSize);

  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.textAlign = 'center';
  ctx.font = '600 26px "Urbanist", sans-serif';
  ctx.fillText(specLine, canvas.width / 2, 1740);

  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.font = '700 32px "Urbanist", sans-serif';
  ctx.fillText('N I M B U S', canvas.width / 2, 1815);

  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), 'image/png'));
}

/**
 * Trim any playable audio URL/blob cleanly with fade-in gain ramp and export 16-bit PCM WAV.
 */
export async function renderTrimmedRingtoneWav(
  audioFetchUrl: string,
  startSec: number,
  endSec: number,
  fadeInSec: number
): Promise<Blob> {
  const resp = await fetch(audioFetchUrl);
  if (!resp.ok) {
    throw new Error(`Unable to read audio stream (HTTP ${resp.status})`);
  }
  const arrayBuf = await resp.arrayBuffer();
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const decodeCtx = new AudioCtx();
  let decoded: AudioBuffer;
  try {
    decoded = await decodeCtx.decodeAudioData(arrayBuf.slice(0));
  } finally {
    void decodeCtx.close().catch(() => {});
  }

  const safeStart = Math.max(0, Math.min(startSec, Math.max(0, decoded.duration - 0.5)));
  const safeEnd = Math.max(safeStart + 0.5, Math.min(endSec, decoded.duration));
  const clipDuration = safeEnd - safeStart;
  const sampleRate = decoded.sampleRate;
  const channels = Math.min(2, decoded.numberOfChannels);
  const frameCount = Math.max(1, Math.floor(clipDuration * sampleRate));

  const offline = new OfflineAudioContext(channels, frameCount, sampleRate);
  const source = offline.createBufferSource();
  source.buffer = decoded;
  const gain = offline.createGain();
  const clampedFade = Math.min(fadeInSec, clipDuration * 0.9);
  if (clampedFade > 0.05) {
    gain.gain.setValueAtTime(0.001, 0);
    gain.gain.linearRampToValueAtTime(1.0, clampedFade);
  } else {
    gain.gain.setValueAtTime(1.0, 0);
  }
  source.connect(gain);
  gain.connect(offline.destination);
  source.start(0, safeStart, clipDuration);

  const rendered = await offline.startRendering();
  return encodeAudioBufferToWav(rendered);
}

function encodeAudioBufferToWav(buffer: AudioBuffer): Blob {
  const numChannels = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const length = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = length * blockAlign;
  const arrayBuffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(arrayBuffer);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  const channelData = Array.from({ length: numChannels }, (_, c) => buffer.getChannelData(c));
  let offset = 44;
  for (let i = 0; i < length; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = Math.max(-1, Math.min(1, channelData[ch][i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([arrayBuffer], { type: 'audio/wav' });
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 15000);
}
