import { Track } from '../../types';

export type PlaybackStatus = 'idle' | 'loading' | 'playing' | 'paused' | 'ended' | 'error';

export type SourceBadgeType =
  | 'BUILT-IN'
  | 'ONLINE'
  | 'LOCAL'
  | 'APPLE MUSIC'
  | 'YOUTUBE'
  | 'PREVIEW'
  | 'FULL'
  | 'LIVE'
  | 'ARCHIVE';

export interface PlaybackAdapterCallbacks {
  onTimeUpdate?: (time: number, duration: number) => void;
  onEnded?: () => void;
  onStatusChange?: (status: PlaybackStatus) => void;
  onError?: (message: string) => void;
}

export interface PlaybackAdapter {
  readonly id: 'builtin' | 'local' | 'commercial_online' | 'preview' | 'apple_music' | 'youtube';
  supports(track: Track): boolean;
  play(track: Track, opts?: { crossfadeSeconds?: number; forceRestart?: boolean }): Promise<void>;
  pause(): Promise<void> | void;
  resume(): Promise<void> | void;
  seek(seconds: number): Promise<void> | void;
  setVolume(volume: number): void;
  getCurrentTime(): number;
  getDuration(): number;
  getStatus(): PlaybackStatus;
  setCallbacks(callbacks: PlaybackAdapterCallbacks): void;
  stop(): Promise<void> | void;
}
