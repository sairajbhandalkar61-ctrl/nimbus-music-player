import { Capacitor, registerPlugin } from '@capacitor/core';
import { API_BASE_URL } from '../lib/config';
import { ProvidersStatusResponse, Track } from '../types';

export interface AppleMusicNativePlugin {
  isAvailable(): Promise<{ available: boolean; reason?: string }>;
  configure(opts: { developerToken: string }): Promise<{ configured: boolean }>;
  authorize(): Promise<{ authorized: boolean; storefront?: string; hasSubscription?: boolean }>;
  unauthorize(): Promise<void>;
  playTrack(opts: { trackId: string }): Promise<void>;
  pause(): Promise<void>;
  resume(): Promise<void>;
  stop(): Promise<void>;
  seekTo(opts: { seconds: number }): Promise<void>;
  getPlaybackState(): Promise<{ isPlaying: boolean; currentTime: number; duration: number }>;
}

export interface NimbusAudioNativePlugin {
  requestAudioPermission(): Promise<{ granted: boolean }>;
  pickLocalAudioFiles(): Promise<{
    files: Array<{ name: string; uri: string; size: number; mimeType?: string; title?: string; artist?: string; album?: string; durationMs?: number }>;
  }>;
  pickMusicFolder(): Promise<{
    files: Array<{ name: string; uri: string; size: number; mimeType?: string; title?: string; artist?: string; album?: string; durationMs?: number }>;
  }>;
  updatePlaybackNotification(opts: {
    title: string;
    artist: string;
    album?: string;
    isPlaying: boolean;
  }): Promise<void>;
  addListener(
    eventName: 'mediaAction',
    listenerFunc: (event: { action: 'play' | 'pause' | 'next' | 'previous' | 'stop' }) => void
  ): Promise<{ remove: () => Promise<void> }>;
}

export const AppleMusicNative = registerPlugin<AppleMusicNativePlugin>('AppleMusic');
export const NimbusAudioNative = registerPlugin<NimbusAudioNativePlugin>('NimbusAudio');

export interface AppleMusicClientState {
  configured: boolean;
  authorized: boolean;
  hasSubscription: boolean;
  storefront: string;
  isAuthorizing: boolean;
  nativeBridgeAvailable: boolean;
  error: string | null;
  setupSteps: string[];
  missing: string[];
}

export interface MusicKitInstance {
  isAuthorized: boolean;
  storefrontId?: string;
  musicUserToken?: string;
  volume: number;
  currentPlaybackTime: number;
  currentPlaybackDuration: number;
  playbackState: number;
  setQueue(opts: { song: string; startPlaying?: boolean }): Promise<unknown>;
  play(): Promise<void>;
  pause(): void;
  stop(): void;
  seekToTime(time: number): Promise<void>;
  authorize(): Promise<string>;
  unauthorize(): Promise<void>;
  addEventListener(name: string, cb: (event?: unknown) => void): void;
  removeEventListener(name: string, cb: (event?: unknown) => void): void;
  api: {
    music(path: string, params?: Record<string, string | number>): Promise<{
      data?: {
        results?: {
          songs?: { data?: Array<Record<string, unknown>> };
        };
      };
    }>;
  };
}

declare global {
  interface Window {
    MusicKit?: {
      configure(config: {
        developerToken: string;
        app: { name: string; build: string };
      }): Promise<MusicKitInstance> | MusicKitInstance;
      getInstance(): MusicKitInstance;
      PlaybackStates?: Record<string, number>;
    };
  }
}

const MUSICKIT_SCRIPT_URL = 'https://js-cdn.music.apple.com/musickit/v3/musickit.js';

class AppleMusicClientService {
  private sdkLoadPromise: Promise<void> | null = null;
  private instance: MusicKitInstance | null = null;
  private developerToken: string | null = null;

  public isNativeAndroid(): boolean {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  }

  public async loadMusicKitJs(): Promise<void> {
    if (typeof window === 'undefined') return;
    if (window.MusicKit) return;
    if (this.sdkLoadPromise) return this.sdkLoadPromise;

    this.sdkLoadPromise = new Promise<void>((resolve, reject) => {
      const existing = document.querySelector(`script[src="${MUSICKIT_SCRIPT_URL}"]`);
      if (existing) {
        existing.addEventListener('load', () => resolve(), { once: true });
        existing.addEventListener('error', () => reject(new Error('Failed loading MusicKit JS SDK')), {
          once: true,
        });
        return;
      }

      const script = document.createElement('script');
      script.src = MUSICKIT_SCRIPT_URL;
      script.async = true;
      script.crossOrigin = 'anonymous';
      script.onload = () => {
        if (window.MusicKit) {
          resolve();
        } else {
          document.addEventListener('musickitloaded', () => resolve(), { once: true });
        }
      };
      script.onerror = () => reject(new Error('Unable to load Apple MusicKit JS v3 from Apple CDN'));
      document.head.appendChild(script);
    });

    return this.sdkLoadPromise;
  }

  public async fetchProvidersStatus(): Promise<ProvidersStatusResponse | null> {
    try {
      const res = await fetch(`${API_BASE_URL}/api/providers/status`);
      if (res.ok) {
        return (await res.json()) as ProvidersStatusResponse;
      }
    } catch {
      // Backend unreachable or offline
    }
    return null;
  }

  public async fetchDeveloperToken(): Promise<string> {
    const res = await fetch(`${API_BASE_URL}/api/apple-music/developer-token`);
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.token) {
      throw new Error(
        data.error ||
          'Apple Music developer token is unavailable. Configure APPLE_TEAM_ID, APPLE_KEY_ID, and .p8 private key on the backend.'
      );
    }
    this.developerToken = data.token as string;
    return this.developerToken;
  }

  public async ensureConfigured(): Promise<MusicKitInstance | null> {
    if (this.isNativeAndroid()) {
      const check = await AppleMusicNative.isAvailable().catch(() => ({
        available: false,
        reason: 'Native MusicKit bridge unavailable',
      }));
      if (!check.available) {
        throw new Error(check.reason || 'Apple MusicKit Android AAR libraries are not installed yet.');
      }
      const token = await this.fetchDeveloperToken();
      await AppleMusicNative.configure({ developerToken: token });
      return null;
    }

    if (this.instance) return this.instance;

    const token = await this.fetchDeveloperToken();
    await this.loadMusicKitJs();
    if (!window.MusicKit) {
      throw new Error('MusicKit JS SDK did not initialize.');
    }

    try {
      this.instance = await window.MusicKit.configure({
        developerToken: token,
        app: {
          name: 'Nimbus Music Player',
          build: '2.0.0',
        },
      });
    } catch {
      this.instance = window.MusicKit.getInstance();
    }
    return this.instance;
  }

  public getInstance(): MusicKitInstance | null {
    if (this.instance) return this.instance;
    try {
      return window.MusicKit?.getInstance() || null;
    } catch {
      return null;
    }
  }

  public async authorize(): Promise<{
    authorized: boolean;
    storefront: string;
    hasSubscription: boolean;
  }> {
    if (this.isNativeAndroid()) {
      await this.ensureConfigured();
      const res = await AppleMusicNative.authorize();
      return {
        authorized: Boolean(res.authorized),
        storefront: res.storefront || 'us',
        hasSubscription: Boolean(res.hasSubscription),
      };
    }

    const mk = await this.ensureConfigured();
    if (!mk) {
      throw new Error('MusicKit instance unavailable.');
    }

    const userToken = await mk.authorize();
    const authorized = Boolean(userToken && mk.isAuthorized);
    const storefront = (mk.storefrontId || 'us').toLowerCase();

    return {
      authorized,
      storefront,
      hasSubscription: authorized,
    };
  }

  public async unauthorize(): Promise<void> {
    if (this.isNativeAndroid()) {
      await AppleMusicNative.unauthorize().catch(() => {});
      return;
    }
    const mk = this.getInstance();
    if (mk) {
      await mk.unauthorize();
    }
  }

  public async searchCatalog(query: string, storefront = 'us', limit = 12): Promise<{
    tracks: Track[];
    error: string | null;
    configured: boolean;
  }> {
    const cleanQ = query.trim();
    if (!cleanQ) return { tracks: [], error: null, configured: true };

    // 1. Prefer live MusicKit JS catalog API if user is connected on Web
    const mk = this.getInstance();
    if (mk && mk.isAuthorized) {
      try {
        const sf = mk.storefrontId || storefront || 'us';
        const resp = await mk.api.music(`/v1/catalog/${sf}/search`, {
          term: cleanQ,
          types: 'songs',
          limit,
        });
        const rawSongs = resp.data?.results?.songs?.data || [];
        const tracks: Track[] = rawSongs.map((s: Record<string, unknown>) => {
          const id = String(s.id || '');
          const attrs = (s.attributes as Record<string, unknown>) || {};
          const art = (attrs.artwork as Record<string, string>) || {};
          const artUrl = art.url ? art.url.replace('{w}', '600').replace('{h}', '600') : null;
          const durMs = Number(attrs.durationInMillis || 0);
          const genres = Array.isArray(attrs.genreNames) ? attrs.genreNames : [];
          return {
            id: `apple_${id}`,
            provider_track_id: id,
            name: String(attrs.name || 'Untitled'),
            title: String(attrs.name || 'Untitled'),
            artists: String(attrs.artistName || 'Unknown Artist'),
            artist: String(attrs.artistName || 'Unknown Artist'),
            album: String(attrs.albumName || ''),
            year: parseInt(String(attrs.releaseDate || '2024').slice(0, 4), 10) || 2024,
            decade: 2020,
            popularity: 88,
            duration_ms: durMs,
            duration: durMs ? Math.round(durMs / 1000) : 0,
            valence: 0.62,
            energy: 0.66,
            danceability: 0.68,
            tempo: 120,
            key: 0,
            mode: 1,
            mood: 'euphoric',
            genre: String(genres[0] || 'pop').toLowerCase(),
            artworkUrl: artUrl,
            artwork: artUrl,
            trackViewUrl: typeof attrs.url === 'string' ? attrs.url : null,
            is_full_track: true,
            is_live: false,
            source: 'apple_music',
          };
        });
        return { tracks, error: null, configured: true };
      } catch (err) {
        console.warn('[AppleMusic] MusicKit JS catalog search fallback to backend:', err);
      }
    }

    // 2. Fallback to backend /api/apple-music/search (which signs request cleanly via FastAPI developer token)
    try {
      const res = await fetch(
        `${API_BASE_URL}/api/apple-music/search?q=${encodeURIComponent(cleanQ)}&storefront=${encodeURIComponent(
          storefront
        )}&limit=${limit}`
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return {
          tracks: [],
          configured: data.configured !== false,
          error: data.error || 'Apple Music search requires backend developer credentials.',
        };
      }
      return { tracks: data.tracks || [], error: null, configured: true };
    } catch {
      return {
        tracks: [],
        configured: false,
        error: 'Unable to reach Apple Music catalog service.',
      };
    }
  }
}

export const appleMusicService = new AppleMusicClientService();
