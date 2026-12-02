import { Track } from '../../types';
import { resolveApiUrl } from '../../lib/config';
import { audioEngine } from '../audioEngine';
import { synthEngine } from '../synthEngine';
import { resolveOfflineUrl } from '../../utils/offlineCache';
import { loadLocalAudioUrl } from '../../utils/libraryStorage';
import { PlaybackAdapter, PlaybackAdapterCallbacks, PlaybackStatus } from './types';

/**
 * Plays local IndexedDB files, local backend `music/` tracks, and open Web Audio
 * streams (Audius, Live Radio, Internet Archive) through Nimbus's 5-band EQ,
 * DynamicsCompressor, crossfade, and 64-bin FFT analyser pipeline.
 */
export class LocalAudioAdapter implements PlaybackAdapter {
  public readonly id = 'local' as const;
  private status: PlaybackStatus = 'idle';
  private callbacks: PlaybackAdapterCallbacks = {};
  private lastDuration = 0;

  public supports(track: Track): boolean {
    if (track.source === 'apple_music' || track.id.startsWith('apple_')) return false;
    return Boolean(
      track.isLocal ||
        track.source === 'local' ||
        track.source === 'audius' ||
        track.source === 'radio' ||
        track.source === 'archive' ||
        track.stream_url ||
        track.id.startsWith('local') ||
        track.id.startsWith('audius_') ||
        track.id.startsWith('radio_') ||
        track.id.startsWith('archive_')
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
    const crossfade = opts?.crossfadeSeconds ?? 0;
    const forceRestart = opts?.forceRestart ?? false;

    this.status = 'loading';
    this.callbacks.onStatusChange?.('loading');
    this.bindEngineCallbacks();
    synthEngine.stop();

    const offlineUrl = await resolveOfflineUrl(track.id);
    if (offlineUrl) {
      await audioEngine.playUrl(offlineUrl, crossfade, forceRestart);
      this.status = 'playing';
      this.callbacks.onStatusChange?.('playing');
      return;
    }

    const directUrl = resolveApiUrl(track.stream_url);
    if (directUrl) {
      await audioEngine.playUrl(directUrl, crossfade, forceRestart);
      this.status = 'playing';
      this.callbacks.onStatusChange?.('playing');
      return;
    }

    if (track.isLocal) {
      const url = track.localUrl || (await loadLocalAudioUrl(track.id));
      if (!url) {
        this.status = 'error';
        this.callbacks.onStatusChange?.('error');
        const msg = `Local audio file "${track.name}" is missing from browser storage. Re-import the file in + Add Music.`;
        this.callbacks.onError?.(msg);
        throw new Error(msg);
      }
      await audioEngine.playUrl(url, crossfade, forceRestart);
      this.status = 'playing';
      this.callbacks.onStatusChange?.('playing');
      return;
    }

    this.status = 'error';
    const msg = `No playable local/stream URL found for "${track.name}".`;
    this.callbacks.onError?.(msg);
    throw new Error(msg);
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
