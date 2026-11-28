import { Track } from '../../types';
import { API_BASE_URL } from '../../lib/config';
import { audioEngine } from '../audioEngine';
import { synthEngine } from '../synthEngine';
import { PlaybackAdapter, PlaybackAdapterCallbacks, PlaybackStatus } from './types';

/**
 * Plays tracks from contracted B2B commercial online catalog providers (e.g. 7digital).
 * Fetches an official authorized stream reference from the Nimbus backend and NEVER
 * proxies, scrapes, caches offline, or substitutes preview clips.
 */
export class LicensedOnlineMusicAdapter implements PlaybackAdapter {
  public readonly id = 'commercial_online' as const;
  private status: PlaybackStatus = 'idle';
  private callbacks: PlaybackAdapterCallbacks = {};
  private lastDuration = 0;

  public supports(track: Track): boolean {
    return Boolean(
      track.provider === 'commercial_online' ||
        track.source === 'commercial_online' ||
        track.id.startsWith('7d_')
    );
  }

  public setCallbacks(callbacks: PlaybackAdapterCallbacks): void {
    this.callbacks = callbacks;
  }

  private bindEngineCallbacks(): void {
    audioEngine.setPlaybackCallbacks(
      (time, duration) => {
        this.lastDuration = duration;
        this.callbacks.onTimeUpdate?.(time, duration);
      },
      () => {
        this.status = 'ended';
        this.callbacks.onStatusChange?.('ended');
        this.callbacks.onEnded?.();
      }
    );
  }

  public async play(
    track: Track,
    opts?: { crossfadeSeconds?: number; forceRestart?: boolean }
  ): Promise<void> {
    if (track.playable === false) {
      const msg = `"${track.name}" is metadata-only and does not have an authorized stream.`;
      this.status = 'error';
      this.callbacks.onError?.(msg);
      throw new Error(msg);
    }

    this.status = 'loading';
    this.callbacks.onStatusChange?.('loading');
    this.bindEngineCallbacks();
    synthEngine.stop();

    const refId = encodeURIComponent(track.provider_track_id || track.id);
    const resp = await fetch(`${API_BASE_URL}/api/music/commercial/stream/${refId}`);
    const payload = await resp.json().catch(() => ({}));
    if (!resp.ok || !payload.stream_url) {
      this.status = 'error';
      const msg =
        payload.error ||
        'Commercial online streaming provider is not configured on backend. Add licensed provider credentials in .env.';
      this.callbacks.onStatusChange?.('error');
      this.callbacks.onError?.(msg);
      throw new Error(msg);
    }

    await audioEngine.playUrl(
      String(payload.stream_url),
      opts?.crossfadeSeconds ?? 0,
      opts?.forceRestart ?? false
    );
    this.status = 'playing';
    this.callbacks.onStatusChange?.('playing');
  }

  public pause(): void {
    audioEngine.pause();
    this.status = 'paused';
    this.callbacks.onStatusChange?.('paused');
  }

  public resume(): void {
    this.bindEngineCallbacks();
    audioEngine.resume();
    this.status = 'playing';
    this.callbacks.onStatusChange?.('playing');
  }

  public stop(): void {
    audioEngine.pause();
    this.status = 'idle';
    this.callbacks.onStatusChange?.('idle');
  }

  public seek(seconds: number): void {
    audioEngine.seek(seconds);
  }

  public setVolume(volume: number): void {
    audioEngine.setVolume(volume);
  }

  public getCurrentTime(): number {
    return audioEngine.getPlaybackTime();
  }

  public getDuration(): number {
    const el = audioEngine.getAudioElement();
    if (el && Number.isFinite(el.duration) && el.duration > 0) {
      return el.duration;
    }
    return this.lastDuration || 0;
  }

  public getStatus(): PlaybackStatus {
    return this.status;
  }
}
