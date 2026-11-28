import { Track } from '../../types';
import { appleMusicService, AppleMusicNative, MusicKitInstance } from '../appleMusicService';
import { PlaybackAdapter, PlaybackAdapterCallbacks, PlaybackStatus } from './types';

/**
 * Licensed Apple Music streaming adapter using official MusicKit JS v3 on Web
 * and the native AppleMusic Capacitor plugin bridge on Android.
 * Protected DRM streams NEVER pass through Web Audio EQ/analyser or backend proxies.
 */
export class AppleMusicAdapter implements PlaybackAdapter {
  public readonly id = 'apple_music' as const;
  private status: PlaybackStatus = 'idle';
  private callbacks: PlaybackAdapterCallbacks = {};
  private volume = 0.85;
  private currentTime = 0;
  private duration = 0;
  private listenersAttached = false;
  private nativePollTimer: number | null = null;
  private wasPlaying = false;

  public supports(track: Track): boolean {
    return track.source === 'apple_music' || track.id.startsWith('apple_');
  }

  public setCallbacks(callbacks: PlaybackAdapterCallbacks): void {
    this.callbacks = callbacks;
  }

  private extractCatalogId(track: Track): string {
    if (track.provider_track_id) return track.provider_track_id;
    return track.id.startsWith('apple_') ? track.id.slice('apple_'.length) : track.id;
  }

  private handlePlaybackTime = () => {
    const mk = appleMusicService.getInstance();
    if (!mk) return;
    this.currentTime = Number(mk.currentPlaybackTime || 0);
    this.duration = Number(mk.currentPlaybackDuration || this.duration || 0);
    this.callbacks.onTimeUpdate?.(this.currentTime, this.duration);
  };

  private handlePlaybackState = () => {
    const mk = appleMusicService.getInstance();
    if (!mk) return;
    // MusicKit v3 PlaybackStates: 0 none, 1 loading, 2 playing, 3 paused, 4 stopped, 5 ended
    const stateCode = mk.playbackState;
    if (stateCode === 2) {
      this.status = 'playing';
      this.wasPlaying = true;
      this.callbacks.onStatusChange?.('playing');
    } else if (stateCode === 3) {
      this.status = 'paused';
      this.callbacks.onStatusChange?.('paused');
    } else if (stateCode === 5 || (this.wasPlaying && stateCode === 10)) {
      this.wasPlaying = false;
      this.status = 'ended';
      this.callbacks.onStatusChange?.('ended');
      this.callbacks.onEnded?.();
    } else if (stateCode === 1 || stateCode === 6 || stateCode === 8) {
      this.status = 'loading';
      this.callbacks.onStatusChange?.('loading');
    }
  };

  private attachListeners(mk: MusicKitInstance): void {
    if (this.listenersAttached) return;
    mk.addEventListener('playbackTimeDidChange', this.handlePlaybackTime);
    mk.addEventListener('playbackStateDidChange', this.handlePlaybackState);
    this.listenersAttached = true;
  }

  private clearNativePoll(): void {
    if (this.nativePollTimer) {
      window.clearInterval(this.nativePollTimer);
      this.nativePollTimer = null;
    }
  }

  public async play(track: Track): Promise<void> {
    this.status = 'loading';
    this.callbacks.onStatusChange?.('loading');
    this.duration = track.duration_ms ? track.duration_ms / 1000 : track.duration || 0;
    this.currentTime = 0;

    const catalogId = this.extractCatalogId(track);

    if (appleMusicService.isNativeAndroid()) {
      try {
        await appleMusicService.ensureConfigured();
        await AppleMusicNative.playTrack({ trackId: catalogId });
        this.status = 'playing';
        this.callbacks.onStatusChange?.('playing');

        this.clearNativePoll();
        this.nativePollTimer = window.setInterval(async () => {
          try {
            const st = await AppleMusicNative.getPlaybackState();
            this.currentTime = st.currentTime || 0;
            this.duration = st.duration || this.duration;
            this.callbacks.onTimeUpdate?.(this.currentTime, this.duration);
          } catch {
            // ignore poll failures
          }
        }, 500);
        return;
      } catch (err) {
        this.status = 'error';
        const msg = err instanceof Error ? err.message : 'Native Apple Music playback failed.';
        this.callbacks.onStatusChange?.('error');
        this.callbacks.onError?.(msg);
        throw new Error(msg);
      }
    }

    // Web MusicKit JS v3 path
    let mk: MusicKitInstance | null = null;
    try {
      mk = await appleMusicService.ensureConfigured();
    } catch (err) {
      this.status = 'error';
      const msg = err instanceof Error ? err.message : 'Apple Music is not configured on backend.';
      this.callbacks.onStatusChange?.('error');
      this.callbacks.onError?.(msg);
      throw new Error(msg);
    }

    if (!mk) {
      this.status = 'error';
      const msg = 'Apple MusicKit SDK unavailable.';
      this.callbacks.onError?.(msg);
      throw new Error(msg);
    }

    if (!mk.isAuthorized) {
      this.status = 'error';
      const msg = 'Sign in with an eligible Apple Music subscription in Provider Settings to stream full tracks.';
      this.callbacks.onStatusChange?.('error');
      this.callbacks.onError?.(msg);
      throw new Error(msg);
    }

    this.attachListeners(mk);
    mk.volume = this.volume;

    try {
      await mk.setQueue({ song: catalogId, startPlaying: true });
      await mk.play();
      this.wasPlaying = true;
      this.status = 'playing';
      this.callbacks.onStatusChange?.('playing');
    } catch (err) {
      this.status = 'error';
      const raw = err instanceof Error ? err.message : String(err);
      const msg = /subscription|403|not authorized/i.test(raw)
        ? 'An active Apple Music subscription is required to stream full songs.'
        : `Apple Music playback failed: ${raw}`;
      this.callbacks.onStatusChange?.('error');
      this.callbacks.onError?.(msg);
      throw new Error(msg);
    }
  }

  public async pause(): Promise<void> {
    if (appleMusicService.isNativeAndroid()) {
      this.clearNativePoll();
      await AppleMusicNative.pause().catch(() => {});
    } else {
      appleMusicService.getInstance()?.pause();
    }
    this.status = 'paused';
    this.callbacks.onStatusChange?.('paused');
  }

  public async resume(): Promise<void> {
    if (appleMusicService.isNativeAndroid()) {
      await AppleMusicNative.resume().catch(() => {});
    } else {
      await appleMusicService.getInstance()?.play();
    }
    this.status = 'playing';
    this.callbacks.onStatusChange?.('playing');
  }

  public async stop(): Promise<void> {
    this.wasPlaying = false;
    this.clearNativePoll();
    if (appleMusicService.isNativeAndroid()) {
      await AppleMusicNative.stop().catch(() => {});
    } else {
      appleMusicService.getInstance()?.stop();
    }
    this.status = 'idle';
    this.callbacks.onStatusChange?.('idle');
  }

  public async seek(seconds: number): Promise<void> {
    if (appleMusicService.isNativeAndroid()) {
      await AppleMusicNative.seekTo({ seconds }).catch(() => {});
      this.currentTime = seconds;
      return;
    }
    const mk = appleMusicService.getInstance();
    if (mk) {
      await mk.seekToTime(seconds).catch(() => {});
      this.currentTime = seconds;
    }
  }

  public setVolume(volume: number): void {
    this.volume = Math.max(0, Math.min(1, volume));
    const mk = appleMusicService.getInstance();
    if (mk) {
      mk.volume = this.volume;
    }
  }

  public getCurrentTime(): number {
    const mk = appleMusicService.getInstance();
    if (mk && typeof mk.currentPlaybackTime === 'number') {
      return mk.currentPlaybackTime;
    }
    return this.currentTime;
  }

  public getDuration(): number {
    const mk = appleMusicService.getInstance();
    if (mk && Number.isFinite(mk.currentPlaybackDuration) && mk.currentPlaybackDuration > 0) {
      return mk.currentPlaybackDuration;
    }
    return this.duration;
  }

  public getStatus(): PlaybackStatus {
    return this.status;
  }
}
