import { Track } from '../types';
import { audioEngine } from './audioEngine';
import { NimbusBuiltInAudioAdapter } from './adapters/NimbusBuiltInAudioAdapter';
import { LicensedOnlineMusicAdapter } from './adapters/LicensedOnlineMusicAdapter';
import { LocalAudioAdapter } from './adapters/LocalAudioAdapter';
import { ITunesPreviewAdapter } from './adapters/ITunesPreviewAdapter';
import { AppleMusicAdapter } from './adapters/AppleMusicAdapter';
import { YouTubeAdapter } from './youtubeAdapter';
import {
  PlaybackAdapter,
  PlaybackAdapterCallbacks,
  PlaybackStatus,
  SourceBadgeType,
} from './adapters/types';

export function getTrackSourceBadge(track?: Track | null): SourceBadgeType {
  if (!track) return 'LOCAL';
  if (track.is_live || track.source === 'radio' || track.id.startsWith('radio_')) return 'LIVE';
  if (
    track.source === 'youtube' ||
    track.provider === 'youtube_iframe' ||
    track.youtube_video_id ||
    track.id.startsWith('yt_')
  ) {
    return 'YOUTUBE';
  }
  if (track.source === 'apple_music' || track.id.startsWith('apple_')) return 'APPLE MUSIC';
  if (
    track.provider === 'nimbus_builtin' ||
    track.source === 'nimbus_builtin' ||
    track.id.startsWith('nimbus_') ||
    track.audio_source?.startsWith('/music/')
  ) {
    return 'BUILT-IN';
  }
  if (
    track.provider === 'commercial_online' ||
    track.source === 'commercial_online' ||
    track.id.startsWith('7d_')
  ) {
    return 'ONLINE';
  }
  if (track.isLocal || track.source === 'local' || track.id.startsWith('local')) return 'LOCAL';
  if (track.source === 'archive' || track.id.startsWith('archive_')) return 'ARCHIVE';
  if (track.is_full_track || track.source === 'audius' || track.id.startsWith('audius_')) return 'FULL';
  return 'PREVIEW';
}

/**
 * Coordinates provider-independent playback across AppleMusicAdapter (MusicKit),
 * NimbusBuiltInAudioAdapter (offline verified bundle), LicensedOnlineMusicAdapter (B2B 7digital),
 * LocalAudioAdapter (IndexedDB + drag-drop), and ITunesPreviewAdapter cleanly stopping
 * the prior adapter on source transitions without breaking Web Audio DSP.
 */
class UnifiedPlaybackController {
  private static instance: UnifiedPlaybackController;

  public readonly builtInAdapter = new NimbusBuiltInAudioAdapter();
  public readonly licensedOnlineAdapter = new LicensedOnlineMusicAdapter();
  public readonly localAdapter = new LocalAudioAdapter();
  public readonly previewAdapter = new ITunesPreviewAdapter();
  public readonly appleMusicAdapter = new AppleMusicAdapter();
  public readonly youtubeAdapter = new YouTubeAdapter();

  private readonly adapters: PlaybackAdapter[];
  private activeAdapter: PlaybackAdapter | null = null;
  private activeTrack: Track | null = null;
  private volume = 0.85;
  private callbacks: PlaybackAdapterCallbacks = {};
  private playSeq = 0;

  private constructor() {
    this.adapters = [
      this.youtubeAdapter,
      this.appleMusicAdapter,
      this.builtInAdapter,
      this.licensedOnlineAdapter,
      this.localAdapter,
      this.previewAdapter,
    ];
    for (const adapter of this.adapters) {
      adapter.setCallbacks({
        onTimeUpdate: (t, d) => {
          if (this.activeAdapter === adapter) {
            this.callbacks.onTimeUpdate?.(t, d);
          }
        },
        onEnded: () => {
          if (this.activeAdapter === adapter) {
            this.callbacks.onEnded?.();
          }
        },
        onStatusChange: (s) => {
          if (this.activeAdapter === adapter) {
            this.callbacks.onStatusChange?.(s);
          }
        },
        onError: (msg) => {
          if (this.activeAdapter === adapter) {
            this.callbacks.onError?.(msg);
          }
        },
      });
    }
  }

  public static getInstance(): UnifiedPlaybackController {
    if (!UnifiedPlaybackController.instance) {
      UnifiedPlaybackController.instance = new UnifiedPlaybackController();
    }
    return UnifiedPlaybackController.instance;
  }

  public setCallbacks(callbacks: PlaybackAdapterCallbacks): void {
    this.callbacks = callbacks;
  }

  public resolveAdapter(track: Track): PlaybackAdapter {
    return this.adapters.find((a) => a.supports(track)) || this.previewAdapter;
  }

  public isDrmProtectedActive(): boolean {
    return this.activeAdapter?.id === 'apple_music';
  }

  public isUsingSynth(): boolean {
    return this.activeAdapter === this.previewAdapter && this.previewAdapter.isUsingSynth();
  }

  public async play(
    track: Track,
    opts?: { crossfadeSeconds?: number; forceRestart?: boolean }
  ): Promise<{ adapter: PlaybackAdapter; usingSynth: boolean }> {
    const seq = ++this.playSeq;

    // Reject non-playable / unverified commercial records upfront before touching Web Audio
    if (track.playable === false) {
      const msg = `"${track.name}" does not have a playable audio source available.`;
      this.callbacks.onError?.(msg);
      throw new Error(msg);
    }
    if (track.rights_status && track.rights_status !== 'verified') {
      const msg = `"${track.name}" is blocked by licensing verification (${track.rights_status}).`;
      this.callbacks.onError?.(msg);
      throw new Error(msg);
    }

    const nextAdapter = this.resolveAdapter(track);

    if (
      this.activeAdapter === nextAdapter &&
      this.activeTrack?.id === track.id &&
      !opts?.forceRestart &&
      nextAdapter.getStatus() === 'paused'
    ) {
      nextAdapter.setVolume(this.volume);
      await nextAdapter.resume();
      return {
        adapter: nextAdapter,
        usingSynth: this.isUsingSynth(),
      };
    }

    // Stop prior adapter cleanly before switching playback providers
    if (this.activeAdapter && this.activeAdapter !== nextAdapter) {
      await this.activeAdapter.stop();
      if (seq !== this.playSeq) {
        return {
          adapter: nextAdapter,
          usingSynth: false,
        };
      }
    }

    this.activeAdapter = nextAdapter;
    this.activeTrack = track;
    nextAdapter.setVolume(this.volume);

    await nextAdapter.play(track, opts);
    if (seq !== this.playSeq && this.activeAdapter === nextAdapter && this.activeTrack?.id === track.id) {
      await nextAdapter.stop();
    }
    return {
      adapter: nextAdapter,
      usingSynth: nextAdapter === this.previewAdapter && this.previewAdapter.isUsingSynth(),
    };
  }

  public async pause(): Promise<void> {
    if (this.activeAdapter) {
      await this.activeAdapter.pause();
    } else {
      audioEngine.pause();
    }
  }

  public async resume(): Promise<void> {
    if (this.activeAdapter) {
      await this.activeAdapter.resume();
    } else {
      audioEngine.resume();
    }
  }

  public async seek(seconds: number): Promise<void> {
    if (this.activeTrack?.is_live) return;
    if (this.activeAdapter) {
      await this.activeAdapter.seek(seconds);
    } else {
      audioEngine.seek(seconds);
    }
  }

  public setVolume(volume: number): void {
    this.volume = Math.max(0, Math.min(1, volume));
    audioEngine.setVolume(this.volume);
    this.appleMusicAdapter.setVolume(this.volume);
  }

  public getCurrentTime(): number {
    return this.activeAdapter ? this.activeAdapter.getCurrentTime() : audioEngine.getPlaybackTime();
  }

  public getDuration(): number {
    return this.activeAdapter ? this.activeAdapter.getDuration() : 30;
  }

  public getStatus(): PlaybackStatus {
    return this.activeAdapter ? this.activeAdapter.getStatus() : 'idle';
  }
}

export const unifiedPlaybackController = UnifiedPlaybackController.getInstance();
