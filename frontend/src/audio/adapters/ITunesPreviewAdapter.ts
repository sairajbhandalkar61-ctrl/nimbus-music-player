import { Track } from '../../types';
import { API_BASE_URL } from '../../lib/config';
import { audioEngine } from '../audioEngine';
import { synthEngine } from '../synthEngine';
import { resolveOfflineUrl } from '../../utils/offlineCache';
import { PlaybackAdapter, PlaybackAdapterCallbacks, PlaybackStatus } from './types';

/**
 * Plays licensed 30-second iTunes previews (clearly badged PREVIEW) for Spotify
 * discovery catalog tracks, falling back to Nimbus generative Web Audio synth when
 * no preview clip exists.
 */
export class ITunesPreviewAdapter implements PlaybackAdapter {
  public readonly id = 'preview' as const;
  private status: PlaybackStatus = 'idle';
  private callbacks: PlaybackAdapterCallbacks = {};
  private usingSynth = false;
  private synthElapsed = 0;
  private synthTimer: number | null = null;
  private lastTrack: Track | null = null;

  public supports(track: Track): boolean {
    return (
      !track.isLocal &&
      track.source !== 'apple_music' &&
      !track.id.startsWith('apple_') &&
      !track.stream_url
    );
  }

  public setCallbacks(callbacks: PlaybackAdapterCallbacks): void {
    this.callbacks = callbacks;
  }

  private clearSynthTimer(): void {
    if (this.synthTimer) {
      window.clearInterval(this.synthTimer);
      this.synthTimer = null;
    }
  }

  private bindEngineCallbacks(): void {
    audioEngine.setPlaybackCallbacks(
      (time, duration) => {
        if (!this.usingSynth) {
          this.callbacks.onTimeUpdate?.(time, duration);
        }
      },
      () => {
        if (!this.usingSynth) {
          this.status = 'ended';
          this.callbacks.onStatusChange?.('ended');
          this.callbacks.onEnded?.();
        }
      }
    );
  }

  public isUsingSynth(): boolean {
    return this.usingSynth;
  }

  public async play(
    track: Track,
    opts?: { crossfadeSeconds?: number; forceRestart?: boolean }
  ): Promise<void> {
    this.clearSynthTimer();
    this.lastTrack = track;
    this.status = 'loading';
    this.callbacks.onStatusChange?.('loading');
    this.bindEngineCallbacks();

    const offlineUrl = await resolveOfflineUrl(track.id);
    if (offlineUrl) {
      this.usingSynth = false;
      synthEngine.stop();
      await audioEngine.playUrl(offlineUrl, opts?.crossfadeSeconds ?? 0, opts?.forceRestart ?? false);
      this.status = 'playing';
      this.callbacks.onStatusChange?.('playing');
      return;
    }

    if (track.previewUrl) {
      this.usingSynth = false;
      synthEngine.stop();
      const proxyUrl = `${API_BASE_URL}/api/stream?url=${encodeURIComponent(track.previewUrl)}`;
      await audioEngine.playUrl(proxyUrl, opts?.crossfadeSeconds ?? 0, opts?.forceRestart ?? false);
      this.status = 'playing';
      this.callbacks.onStatusChange?.('playing');
      return;
    }

    // Licensed preview unavailable -> fallback to Web Audio ambient synthesizer
    audioEngine.pause();
    await audioEngine.unlock();
    this.usingSynth = true;
    this.synthElapsed = 0;
    synthEngine.start(track);
    this.status = 'playing';
    this.callbacks.onStatusChange?.('playing');
    this.callbacks.onTimeUpdate?.(0, 30);

    this.synthTimer = window.setInterval(() => {
      if (this.status !== 'playing' || !this.usingSynth) return;
      this.synthElapsed = (this.synthElapsed + 0.5) % 30;
      this.callbacks.onTimeUpdate?.(this.synthElapsed, 30);
    }, 500);
  }

  public pause(): void {
    this.clearSynthTimer();
    if (this.usingSynth) {
      synthEngine.stop();
    } else {
      audioEngine.pause();
    }
    this.status = 'paused';
    this.callbacks.onStatusChange?.('paused');
  }

  public resume(): void {
    this.bindEngineCallbacks();
    if (this.usingSynth) {
      if (this.lastTrack) {
        synthEngine.start(this.lastTrack);
        this.status = 'playing';
        this.callbacks.onStatusChange?.('playing');
        this.clearSynthTimer();
        this.synthTimer = window.setInterval(() => {
          if (this.status !== 'playing' || !this.usingSynth) return;
          this.synthElapsed = (this.synthElapsed + 0.5) % 30;
          this.callbacks.onTimeUpdate?.(this.synthElapsed, 30);
        }, 500);
      }
      return;
    }
    audioEngine.resume();
    this.status = 'playing';
    this.callbacks.onStatusChange?.('playing');
  }

  public stop(): void {
    this.clearSynthTimer();
    synthEngine.stop();
    audioEngine.pause();
    this.usingSynth = false;
    this.synthElapsed = 0;
    this.status = 'idle';
    this.callbacks.onStatusChange?.('idle');
  }

  public seek(seconds: number): void {
    if (this.usingSynth) {
      this.synthElapsed = Math.max(0, Math.min(30, seconds));
      this.callbacks.onTimeUpdate?.(this.synthElapsed, 30);
      return;
    }
    audioEngine.seek(seconds);
  }

  public setVolume(volume: number): void {
    audioEngine.setVolume(volume);
  }

  public getCurrentTime(): number {
    return this.usingSynth ? this.synthElapsed : audioEngine.getPlaybackTime();
  }

  public getDuration(): number {
    if (this.usingSynth) return 30;
    const el = audioEngine.getAudioElement();
    if (el && Number.isFinite(el.duration) && el.duration > 0) return el.duration;
    return 30;
  }

  public getStatus(): PlaybackStatus {
    return this.status;
  }
}
