import { Track } from '../types';
import { PlaybackAdapter, PlaybackAdapterCallbacks, PlaybackStatus } from './adapters/types';

declare global {
  interface Window {
    YT?: {
      Player: new (
        el: HTMLElement | string,
        opts: {
          videoId?: string;
          width?: string | number;
          height?: string | number;
          playerVars?: Record<string, string | number>;
          events?: {
            onReady?: (e: { target: YTPlayerInstance }) => void;
            onStateChange?: (e: { data: number; target: YTPlayerInstance }) => void;
            onError?: (e: { data: number }) => void;
          };
        }
      ) => YTPlayerInstance;
      PlayerState: {
        UNSTARTED: number;
        ENDED: number;
        PLAYING: number;
        PAUSED: number;
        BUFFERING: number;
        CUED: number;
      };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

interface YTPlayerInstance {
  loadVideoById(videoId: string): void;
  playVideo(): void;
  pauseVideo(): void;
  stopVideo(): void;
  seekTo(seconds: number, allowSeekAhead?: boolean): void;
  setVolume(volume: number): void;
  getCurrentTime(): number;
  getDuration(): number;
  destroy(): void;
}

let ytApiPromise: Promise<void> | null = null;

function loadYouTubeIframeApi(): Promise<void> {
  if (typeof window === 'undefined') return Promise.reject(new Error('No window'));
  if (window.YT && typeof window.YT.Player === 'function') {
    return Promise.resolve();
  }
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise<void>((resolve, reject) => {
    const prevCallback = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prevCallback?.();
      resolve();
    };
    const existing = document.querySelector('script[src*="youtube.com/iframe_api"]');
    if (!existing) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.onerror = () => {
        ytApiPromise = null;
        reject(new Error('Unable to load Official YouTube IFrame Player API'));
      };
      document.head.appendChild(script);
    }
  });
  return ytApiPromise;
}

/**
 * Official YouTube IFrame Player adapter.
 * Complies with YouTube Terms of Service: streams via embedded visible player card,
 * never extracts raw audio URLs, and never supports offline caching.
 */
export class YouTubeAdapter implements PlaybackAdapter {
  public readonly id = 'youtube' as const;
  private status: PlaybackStatus = 'idle';
  private callbacks: PlaybackAdapterCallbacks = {};
  private player: YTPlayerInstance | null = null;
  private hostContainer: HTMLElement | null = null;
  private playerMountEl: HTMLDivElement | null = null;
  private volume = 85;
  private lastDuration = 0;
  private pollTimer: number | null = null;
  private activeVideoId: string | null = null;

  public supports(track: Track): boolean {
    return Boolean(
      track.source === 'youtube' ||
        track.provider === 'youtube_iframe' ||
        track.youtube_video_id ||
        track.id.startsWith('yt_')
    );
  }

  public setCallbacks(callbacks: PlaybackAdapterCallbacks): void {
    this.callbacks = callbacks;
  }

  public attachContainer(el: HTMLElement | null): void {
    this.hostContainer = el;
    if (el && this.playerMountEl && this.playerMountEl.parentElement !== el) {
      el.innerHTML = '';
      el.appendChild(this.playerMountEl);
    }
  }

  private resolveVideoId(track: Track): string | null {
    if (track.youtube_video_id) return track.youtube_video_id;
    if (track.provider_track_id && track.source === 'youtube') return track.provider_track_id;
    if (track.id.startsWith('yt_')) return track.id.slice(3);
    return null;
  }

  private ensureMountElement(): HTMLDivElement {
    const targetParent =
      this.hostContainer ||
      document.getElementById('nimbus-yt-stage-slot') ||
      document.getElementById('nimbus-yt-mini-slot');

    if (!this.playerMountEl) {
      this.playerMountEl = document.createElement('div');
      this.playerMountEl.className = 'w-full h-full';
    }
    if (targetParent && this.playerMountEl.parentElement !== targetParent) {
      targetParent.innerHTML = '';
      targetParent.appendChild(this.playerMountEl);
    } else if (!this.playerMountEl.parentElement) {
      document.body.appendChild(this.playerMountEl);
    }
    return this.playerMountEl;
  }

  private startTimePolling(): void {
    if (this.pollTimer) window.clearInterval(this.pollTimer);
    this.pollTimer = window.setInterval(() => {
      if (!this.player || this.status !== 'playing') return;
      try {
        const t = this.player.getCurrentTime() || 0;
        const d = this.player.getDuration() || this.lastDuration || 0;
        if (d > 0) this.lastDuration = d;
        this.callbacks.onTimeUpdate?.(t, d);
      } catch {
        // Player transiently unready
      }
    }, 250);
  }

  private stopTimePolling(): void {
    if (this.pollTimer) {
      window.clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  public async play(
    track: Track,
    opts?: { crossfadeSeconds?: number; forceRestart?: boolean }
  ): Promise<void> {
    const videoId = this.resolveVideoId(track);
    if (!videoId) {
      const msg = `Invalid YouTube track ID for "${track.name}".`;
      this.status = 'error';
      this.callbacks.onError?.(msg);
      throw new Error(msg);
    }

    this.status = 'loading';
    this.callbacks.onStatusChange?.('loading');
    this.lastDuration = track.duration || (track.duration_ms ? track.duration_ms / 1000 : 0);

    await loadYouTubeIframeApi();
    const mount = this.ensureMountElement();

    if (this.player && this.activeVideoId === videoId && !opts?.forceRestart) {
      this.player.setVolume(this.volume);
      this.player.playVideo();
      this.status = 'playing';
      this.callbacks.onStatusChange?.('playing');
      this.startTimePolling();
      return;
    }

    this.activeVideoId = videoId;

    if (this.player) {
      this.player.loadVideoById(videoId);
      this.player.setVolume(this.volume);
      this.player.playVideo();
      return;
    }

    const innerId = `nimbus-yt-iframe-${Date.now()}`;
    mount.innerHTML = `<div id="${innerId}" style="width:100%;height:100%;"></div>`;

    await new Promise<void>((resolve, reject) => {
      if (!window.YT?.Player) {
        reject(new Error('YouTube IFrame API unavailable'));
        return;
      }

      let settled = false;
      this.player = new window.YT.Player(innerId, {
        videoId,
        width: '100%',
        height: '100%',
        playerVars: {
          autoplay: 1,
          controls: 1,
          modestbranding: 1,
          rel: 0,
          playsinline: 1,
          enablejsapi: 1,
          origin: window.location.origin,
        },
        events: {
          onReady: (ev) => {
            ev.target.setVolume(this.volume);
            ev.target.playVideo();
            this.status = 'playing';
            this.callbacks.onStatusChange?.('playing');
            this.startTimePolling();
            if (!settled) {
              settled = true;
              resolve();
            }
          },
          onStateChange: (ev) => {
            const YTState = window.YT?.PlayerState;
            if (!YTState) return;
            if (ev.data === YTState.PLAYING) {
              this.status = 'playing';
              this.callbacks.onStatusChange?.('playing');
              this.startTimePolling();
            } else if (ev.data === YTState.PAUSED) {
              this.status = 'paused';
              this.callbacks.onStatusChange?.('paused');
            } else if (ev.data === YTState.BUFFERING) {
              this.status = 'loading';
              this.callbacks.onStatusChange?.('loading');
            } else if (ev.data === YTState.ENDED) {
              this.stopTimePolling();
              this.status = 'ended';
              this.callbacks.onStatusChange?.('ended');
              this.callbacks.onEnded?.();
            }
          },
          onError: (ev) => {
            const msg = `YouTube IFrame player cannot embed this video (code ${ev.data}). Skipping to next track or try another release.`;
            this.stopTimePolling();
            this.status = 'error';
            this.callbacks.onError?.(msg);
            if (!settled) {
              settled = true;
              reject(new Error(msg));
            }
          },
        },
      });
    });
  }

  public pause(): void {
    this.stopTimePolling();
    try {
      this.player?.pauseVideo();
    } catch {
      // ignore
    }
    this.status = 'paused';
    this.callbacks.onStatusChange?.('paused');
  }

  public resume(): void {
    try {
      this.player?.playVideo();
    } catch {
      // ignore
    }
    this.status = 'playing';
    this.callbacks.onStatusChange?.('playing');
    this.startTimePolling();
  }

  public stop(): void {
    this.stopTimePolling();
    try {
      this.player?.stopVideo();
    } catch {
      // ignore
    }
    this.activeVideoId = null;
    this.status = 'idle';
    this.callbacks.onStatusChange?.('idle');
  }

  public seek(seconds: number): void {
    try {
      this.player?.seekTo(Math.max(0, seconds), true);
    } catch {
      // ignore
    }
  }

  public setVolume(volume: number): void {
    this.volume = Math.max(0, Math.min(100, Math.round(volume * 100)));
    try {
      this.player?.setVolume(this.volume);
    } catch {
      // ignore
    }
  }

  public getCurrentTime(): number {
    try {
      return this.player?.getCurrentTime() || 0;
    } catch {
      return 0;
    }
  }

  public getDuration(): number {
    try {
      return this.player?.getDuration() || this.lastDuration || 0;
    } catch {
      return this.lastDuration || 0;
    }
  }

  public getStatus(): PlaybackStatus {
    return this.status;
  }
}
