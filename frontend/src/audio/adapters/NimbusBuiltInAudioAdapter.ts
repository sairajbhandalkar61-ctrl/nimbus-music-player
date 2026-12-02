import { Track } from '../../types';
import { resolveApiUrl } from '../../lib/config';
import { audioEngine } from '../audioEngine';
import { synthEngine } from '../synthEngine';
import { PlaybackAdapter, PlaybackAdapterCallbacks, PlaybackStatus } from './types';

/**
 * Plays verified bundled built-in offline tracks (`provider === 'nimbus_builtin'`)
 * from `/music/tracks/*` through Web Audio 5-band EQ, DynamicsCompressor,
 * crossfade, and FFT visualizer pipeline cleanly on Web, PWA, Desktop, and Android.
 */
export class NimbusBuiltInAudioAdapter implements PlaybackAdapter {
  public readonly id = 'builtin' as const;
  private status: PlaybackStatus = 'idle';
  private callbacks: PlaybackAdapterCallbacks = {};
  private lastDuration = 0;

  public supports(track: Track): boolean {
    return Boolean(
      track.provider === 'nimbus_builtin' ||
        track.source === 'nimbus_builtin' ||
        track.id.startsWith('nimbus_') ||
        track.audio_source?.startsWith('/music/')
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
      },
      (buffering) => {
        if (this.status === 'idle' || this.status === 'ended') return;
        this.status = buffering ? 'loading' : 'playing';
        this.callbacks.onStatusChange?.(this.status);
      }
    );
  }

  public async play(
    track: Track,
    opts?: { crossfadeSeconds?: number; forceRestart?: boolean }
  ): Promise<void> {
    if (track.rights_status && track.rights_status !== 'verified') {
      const msg = `"${track.name}" cannot play because commercial licensing verification is incomplete (${track.rights_status}).`;
      this.status = 'error';
      this.callbacks.onError?.(msg);
      throw new Error(msg);
    }

    const rawSource = track.audio_source || track.stream_url;
    const playUrl = resolveApiUrl(rawSource);
    if (!playUrl) {
      const msg = `Bundled audio file missing for "${track.name}".`;
      this.status = 'error';
      this.callbacks.onError?.(msg);
      throw new Error(msg);
    }

    this.status = 'loading';
    this.callbacks.onStatusChange?.('loading');
    this.bindEngineCallbacks();
    synthEngine.stop();

    await audioEngine.playUrl(playUrl, opts?.crossfadeSeconds ?? 0, opts?.forceRestart ?? false);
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
