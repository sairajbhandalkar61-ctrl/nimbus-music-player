import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  Shuffle,
  Repeat,
  Repeat1,
  Sparkles,
  SlidersHorizontal,
  PanelRight,
  ChevronUp,
  Moon,
  Loader2,
} from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { subscribePlaybackClock, usePlayerStore } from '../store/usePlayerStore';
import { audioEngine } from '../audio/audioEngine';
import { unifiedPlaybackController } from '../audio/UnifiedPlaybackController';
import { SleepTimerMode } from '../types';
import { SongArtwork } from './SongArtwork';
import { HeartBurstButton } from './HeartBurstButton';
import { PlayingEqualizer } from './PlayingEqualizer';
import { SourceBadge } from './SourceBadge';

const SLEEP_OPTIONS: Array<{ mode: SleepTimerMode; label: string }> = [
  { mode: '15m', label: '15 min' },
  { mode: '30m', label: '30 min' },
  { mode: '45m', label: '45 min' },
  { mode: '60m', label: '60 min' },
  { mode: 'end_of_track', label: 'End of track' },
  { mode: 'off', label: 'Off' },
];

const MarqueeText: React.FC<{ text: string; className?: string }> = ({ text, className = '' }) => {
  const wrapRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLSpanElement>(null);
  const [overflowing, setOverflowing] = useState(false);

  useEffect(() => {
    setOverflowing(false);
    const check = () => {
      if (!wrapRef.current || !textRef.current) return;
      const cw = wrapRef.current.clientWidth;
      if (cw < 40) return;
      setOverflowing(textRef.current.scrollWidth > cw + 8);
    };
    const timer = window.setTimeout(check, 60);
    document.fonts?.ready.then(check).catch(() => {});
    window.addEventListener('resize', check);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('resize', check);
    };
  }, [text]);

  return (
    <div ref={wrapRef} className={`nimbus-marquee-wrap overflow-hidden whitespace-nowrap w-full min-w-0 ${className}`}>
      {overflowing ? (
        <div className="nimbus-marquee-track">
          <span className="pr-10">{text}</span>
          <span className="pr-10" aria-hidden="true">{text}</span>
        </div>
      ) : (
        <span ref={textRef} className="inline-block">
          {text}
        </span>
      )}
    </div>
  );
};

export const MiniPlayer: React.FC = () => {
  const {
    currentTrack,
    isPlaying,
    isBuffering,
    duration,
    volume,
    isMuted,
    shuffleMode,
    repeatMode,
    crossfadeSeconds,
    sleepTimerMode,
    sleepTimerEndsAt,
    queue,
    isNowPlayingOpen,
    isDesktopInfoRailOpen,
    isSynthesizing,
    likedTracks,
    togglePlay,
    next,
    prev,
    seek,
    setVolume,
    toggleMute,
    toggleLike,
    cycleShuffleMode,
    cycleRepeatMode,
    setSleepTimer,
    pause,
    setNowPlayingOpen,
    toggleDesktopInfoRail,
    openArtist,
    setEqOpen,
    openHoldSheet,
    phoenixSettings,
  } = usePlayerStore(
    useShallow((s) => ({
      currentTrack: s.currentTrack,
      isPlaying: s.isPlaying,
      isBuffering: s.isBuffering,
      duration: s.duration,
      volume: s.volume,
      isMuted: s.isMuted,
      shuffleMode: s.shuffleMode,
      repeatMode: s.repeatMode,
      crossfadeSeconds: s.crossfadeSeconds,
      sleepTimerMode: s.sleepTimerMode,
      sleepTimerEndsAt: s.sleepTimerEndsAt,
      queue: s.queue,
      isNowPlayingOpen: s.isNowPlayingOpen,
      isDesktopInfoRailOpen: s.isDesktopInfoRailOpen,
      isSynthesizing: s.isSynthesizing,
      likedTracks: s.likedTracks,
      togglePlay: s.togglePlay,
      next: s.next,
      prev: s.prev,
      seek: s.seek,
      setVolume: s.setVolume,
      toggleMute: s.toggleMute,
      toggleLike: s.toggleLike,
      cycleShuffleMode: s.cycleShuffleMode,
      cycleRepeatMode: s.cycleRepeatMode,
      setSleepTimer: s.setSleepTimer,
      pause: s.pause,
      setNowPlayingOpen: s.setNowPlayingOpen,
      toggleDesktopInfoRail: s.toggleDesktopInfoRail,
      openArtist: s.openArtist,
      setEqOpen: s.setEqOpen,
      openHoldSheet: s.openHoldSheet,
      phoenixSettings: s.phoenixSettings,
    }))
  );

  const [isDragging, setIsDragging] = useState(false);
  const [dragValue, setDragValue] = useState(0);
  const [hoverTime, setHoverTime] = useState<{ ratio: number; time: number } | null>(null);
  const [isSleepMenuOpen, setIsSleepMenuOpen] = useState(false);
  const [sleepRemainingLabel, setSleepRemainingLabel] = useState<string | null>(null);
  const [isDesktop, setIsDesktop] = useState(
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 768px)').matches : true
  );
  const crossfadeFiredRef = useRef<string | null>(null);
  const scrubRef = useRef<HTMLDivElement>(null);
  const progressFillRef = useRef<HTMLDivElement>(null);
  const timeDisplayRef = useRef<HTMLSpanElement>(null);
  const lastDisplayedSecRef = useRef<number>(-1);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 768px)');
    const onChange = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    setIsDesktop(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const formatTime = (secs: number) => {
    if (!Number.isFinite(secs) || secs < 0) return '0:00';
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  // Direct-DOM 120Hz progress bar & time updater (zero per-frame React re-renders)
  useEffect(() => {
    const isLiveTrack = Boolean(currentTrack?.is_live || currentTrack?.source === 'radio');
    const maxDurLocal = Math.max(duration || 30, 1);

    const paintTime = (t: number) => {
      const displayVal = isDragging ? dragValue : t;
      const ratio = isLiveTrack ? 1 : Math.min(1, Math.max(0, displayVal / maxDurLocal));
      if (progressFillRef.current) {
        progressFillRef.current.style.width = `${(ratio * 100).toFixed(3)}%`;
      }
      const roundedSec = Math.floor(Math.max(0, displayVal));
      if (timeDisplayRef.current && (lastDisplayedSecRef.current !== roundedSec || isDragging)) {
        lastDisplayedSecRef.current = roundedSec;
        timeDisplayRef.current.textContent = `${formatTime(displayVal)} / ${formatTime(duration)}`;
      }
    };

    paintTime(unifiedPlaybackController.getCurrentTime());

    const unsub = subscribePlaybackClock((t) => {
      if (!isDragging) paintTime(t);
    });

    if (!isPlaying || isSynthesizing || isDragging || isLiveTrack) {
      return unsub;
    }

    let rafId = 0;
    const tick = () => {
      if (document.hidden) {
        rafId = 0;
        return;
      }
      paintTime(unifiedPlaybackController.getCurrentTime());
      rafId = requestAnimationFrame(tick);
    };

    const onVis = () => {
      if (document.hidden) {
        if (rafId) cancelAnimationFrame(rafId);
        rafId = 0;
      } else if (!rafId) {
        rafId = requestAnimationFrame(tick);
      }
    };
    document.addEventListener('visibilitychange', onVis);
    rafId = requestAnimationFrame(tick);

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', onVis);
      unsub();
    };
  }, [isPlaying, isSynthesizing, isDragging, dragValue, duration, currentTrack?.id, currentTrack?.is_live, currentTrack?.source]);

  useEffect(() => {
    crossfadeFiredRef.current = null;
    lastDisplayedSecRef.current = -1;
  }, [currentTrack?.id]);

  // Auto-crossfade + EOT sleep fade via lightweight clock subscription (no 4Hz state churn)
  useEffect(() => {
    return subscribePlaybackClock((timeSec, durSec) => {
      const st = usePlayerStore.getState();
      const track = st.currentTrack;
      if (!track || !st.isPlaying || st.isSynthesizing) return;

      if (
        st.sleepTimerMode === 'end_of_track' &&
        durSec > 6 &&
        durSec - timeSec <= 5 &&
        durSec - timeSec > 0
      ) {
        const ratio = Math.max(0.01, (durSec - timeSec) / 5);
        audioEngine.setSleepFade(ratio, 0.4);
      }

      if (
        !unifiedPlaybackController.isDrmProtectedActive() &&
        st.crossfadeSeconds > 0 &&
        st.repeatMode !== 'one' &&
        st.sleepTimerMode !== 'end_of_track' &&
        durSec > st.crossfadeSeconds + 1.5
      ) {
        const remaining = durSec - timeSec;
        if (
          remaining <= st.crossfadeSeconds &&
          remaining > 0.25 &&
          crossfadeFiredRef.current !== track.id
        ) {
          crossfadeFiredRef.current = track.id;
          void st.next(true);
        }
      }
    });
  }, []);

  // Sleep Timer countdown & 5-second fade-out
  useEffect(() => {
    if (sleepTimerMode === 'off') {
      setSleepRemainingLabel(null);
      audioEngine.resetSleepFade();
      return;
    }

    if (sleepTimerMode === 'end_of_track') {
      setSleepRemainingLabel('EOT');
      return;
    }

    if (!sleepTimerEndsAt) return;

    const tickTimer = () => {
      const remainingMs = sleepTimerEndsAt - Date.now();
      if (remainingMs <= 0) {
        pause();
        audioEngine.resetSleepFade();
        setSleepTimer('off');
        setSleepRemainingLabel(null);
        return;
      }

      const totalSecs = Math.ceil(remainingMs / 1000);
      const mins = Math.floor(totalSecs / 60);
      const secs = totalSecs % 60;
      setSleepRemainingLabel(mins > 0 ? `${mins}m` : `${secs}s`);

      if (remainingMs <= 5000) {
        audioEngine.setSleepFade(Math.max(0.01, remainingMs / 5000), 0.9);
      }
    };

    tickTimer();
    const id = window.setInterval(tickTimer, 1000);
    return () => window.clearInterval(id);
  }, [sleepTimerMode, sleepTimerEndsAt, pause, setSleepTimer]);

  // Global keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const activeEl = document.activeElement as HTMLElement | null;
      const tag = (activeEl?.tagName || '').toUpperCase();
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || activeEl?.isContentEditable) {
        return;
      }

      const s = usePlayerStore.getState();

      if (e.code === 'Space') {
        e.preventDefault();
        void togglePlay();
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        seek(Math.min(s.duration || duration, s.currentTime + 5));
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        seek(Math.max(0, s.currentTime - 5));
      } else if (e.code === 'ArrowUp') {
        e.preventDefault();
        setVolume(Math.min(1, s.volume + 0.05));
      } else if (e.code === 'ArrowDown') {
        e.preventDefault();
        setVolume(Math.max(0, s.volume - 0.05));
      } else if (e.code === 'KeyM') {
        toggleMute();
      } else if (e.code === 'KeyL') {
        toggleLike();
      } else if (e.code === 'KeyQ') {
        e.preventDefault();
        if (isNowPlayingOpen) {
          s.setNowPlayingTab('up_next');
        } else {
          toggleDesktopInfoRail();
        }
      } else if (e.code === 'Escape') {
        if (s.holdSheetState) s.openHoldSheet(null);
        else if (s.ringtoneTrack) s.openRingtoneTool(null);
        else if (s.editSongTrack) s.openEditSongTool(null);
        else if (s.isPhoenixVisualizerOpen) s.setPhoenixVisualizerOpen(false);
        else if (s.addPlaylistModal.open) s.openAddPlaylistModal(false);
        else if (s.isSettingsOpen) s.setSettingsOpen(false);
        else if (s.contextMenu) s.closeContextMenu();
        else if (s.audioDnaTrack) s.openAudioDna(null);
        else if (s.isSearchOpen) s.setSearchOpen(false);
        else if (s.isEqOpen) s.setEqOpen(false);
        else if (s.isAuraOpen) s.setAuraOpen(false);
        else if (s.isAboutOpen) s.setAboutOpen(false);
        else if (s.isNowPlayingOpen) s.setNowPlayingOpen(false);
        else if (s.isRightDrawerOpen || s.isDesktopInfoRailOpen) s.setRightDrawer(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    duration,
    isNowPlayingOpen,
    seek,
    setVolume,
    toggleDesktopInfoRail,
    toggleLike,
    toggleMute,
    togglePlay,
  ]);

  const isLive = Boolean(currentTrack?.is_live || currentTrack?.source === 'radio');
  const displayTime = isDragging ? dragValue : unifiedPlaybackController.getCurrentTime();
  const maxDur = Math.max(duration || 30, 1);
  const progressRatio = isLive ? 1 : Math.min(1, Math.max(0, displayTime / maxDur));
  const primaryArtist = (currentTrack?.artists || 'Unknown Artist').split(',')[0].trim();
  const isLiked = currentTrack ? likedTracks.some((t) => t.id === currentTrack.id) : false;

  const handleScrubPointer = (clientX: number, commit = false) => {
    if (isLive) return;
    const bar = scrubRef.current;
    if (!bar) return;
    const rect = bar.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / Math.max(rect.width, 1)));
    const nextSec = ratio * maxDur;
    setHoverTime({ ratio, time: nextSec });
    if (commit) {
      seek(nextSec);
      setIsDragging(false);
    }
  };

  const isClassix = phoenixSettings.miniPlayerClassix;
  const progressPos = phoenixSettings.miniPlayerProgress;
  const miniArtUrl = currentTrack?.artworkUrl || currentTrack?.artwork || phoenixSettings.defaultArtworkUrl;

  const progressBarEl =
    progressPos !== 'hidden' ? (
      <div
        ref={scrubRef}
        onMouseMove={(e) => {
          if (isLive) return;
          handleScrubPointer(e.clientX, false);
          if (isDragging) {
            const rect = e.currentTarget.getBoundingClientRect();
            const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / Math.max(rect.width, 1)));
            setDragValue(ratio * maxDur);
          }
        }}
        onMouseLeave={() => {
          setHoverTime(null);
          if (isDragging && !isLive) {
            seek(dragValue);
            setIsDragging(false);
          }
        }}
        onMouseDown={(e) => {
          if (isLive) return;
          setIsDragging(true);
          handleScrubPointer(e.clientX, true);
        }}
        className={`group relative w-full h-[2px] bg-white/10 transition-all z-20 ${
          isLive ? 'pointer-events-none' : 'hover:h-1.5 cursor-pointer'
        }`}
      >
        <div
          ref={progressFillRef}
          className={`h-full relative ${isLive ? 'animate-pulse opacity-90' : ''}`}
          style={{
            width: `${progressRatio * 100}%`,
            willChange: 'width',
            backgroundColor: 'var(--now-contrast, #ffffff)',
          }}
        >
          {!isLive && (
            <span className="hidden md:block absolute right-0 top-1/2 -translate-y-1/2 translate-x-1/2 w-2.5 h-2.5 rounded-full bg-white shadow opacity-0 group-hover:opacity-100 transition-opacity" />
          )}
        </div>

        {!isLive && hoverTime && (
          <div
            className="hidden sm:block absolute -top-8 -translate-x-1/2 px-2 py-0.5 rounded-md bg-black/90 border border-white/15 text-[10px] font-mono text-white shadow-lg pointer-events-none"
            style={{ left: `${hoverTime.ratio * 100}%` }}
          >
            {formatTime(hoverTime.time)}
          </div>
        )}
      </div>
    ) : null;

  return (
    <div
      onTouchStart={(e) => {
        const t = e.touches[0];
        if (t) touchStartRef.current = { x: t.clientX, y: t.clientY };
      }}
      onTouchEnd={(e) => {
        const start = touchStartRef.current;
        const t = e.changedTouches[0];
        touchStartRef.current = null;
        if (!start || !t) return;
        const dx = t.clientX - start.x;
        const dy = t.clientY - start.y;
        if (Math.abs(dy) > 36 && dy < 0 && Math.abs(dy) > Math.abs(dx)) {
          setNowPlayingOpen(true);
        } else if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy)) {
          if (dx < 0) void next(false);
          else void prev();
        }
      }}
      className={`fixed left-0 right-0 bottom-0 z-40 transition-all duration-300 ${
        isNowPlayingOpen
          ? 'translate-y-full opacity-0 pointer-events-none'
          : 'translate-y-0 opacity-100'
      }`}
    >
      {progressPos === 'top' && progressBarEl}

      {/* Phoenix Classix or Moderna Frosted Mini-Player */}
      <div
        onClick={() => {
          if (!isDesktop && currentTrack) setNowPlayingOpen(true);
        }}
        onContextMenu={(e) => {
          if (!currentTrack) return;
          e.preventDefault();
          openHoldSheet({ track: currentTrack, mode: 'nowplaying' });
        }}
        className={`relative overflow-hidden px-4 sm:px-6 h-[62px] md:h-[70px] flex items-center justify-between gap-2 sm:gap-4 select-none transition-colors duration-300 ${
          !isClassix ? 'rounded-t-[16px]' : 'border-t border-white/[0.06]'
        }`}
        style={{
          backgroundColor: isClassix ? 'var(--now-color, #13272f)' : 'rgba(10,10,14,0.82)',
          color: 'var(--now-contrast, #ffffff)',
        }}
      >
        {/* Moderna Mode Full-Width Blurred Artwork Background */}
        {!isClassix && miniArtUrl && (
          <>
            <img
              src={miniArtUrl}
              alt=""
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 w-full h-full object-cover scale-110"
              style={{ filter: 'blur(8px)' }}
            />
            <div className="pointer-events-none absolute inset-0 bg-black/30 backdrop-blur-sm" />
          </>
        )}

        {/* LEFT: Mobile Thumbnail (Classix) OR Desktop Transport Cluster */}
        <div className="relative z-10 flex items-center gap-2 sm:gap-3 min-w-0 md:w-[260px] lg:w-[290px]">
          <div className="hidden md:flex items-center gap-1.5">
            <motion.button
              whileTap={{ scale: 0.88 }}
              onClick={prev}
              title="Previous Track"
              className="p-2 rounded-full text-white/80 hover:text-white hover:bg-white/10 transition-colors"
            >
              <SkipBack className="w-4 h-4 fill-current" />
            </motion.button>

            <motion.button
              whileTap={{ scale: 0.88 }}
              onClick={() => void togglePlay()}
              title={isPlaying ? 'Pause (Space)' : 'Play (Space)'}
              className="w-10 h-10 rounded-full bg-white text-black flex items-center justify-center shadow-lg hover:scale-105 transition-transform"
            >
              <AnimatePresence mode="wait" initial={false}>
                {isBuffering ? (
                  <motion.span key="buf" initial={{ scale: 0.7 }} animate={{ scale: 1 }} exit={{ scale: 0.7 }}>
                    <Loader2 className="w-4 h-4 animate-spin text-black" />
                  </motion.span>
                ) : isPlaying ? (
                  <motion.span key="pau" initial={{ scale: 0.7 }} animate={{ scale: 1 }} exit={{ scale: 0.7 }}>
                    <Pause className="w-4 h-4 fill-black" />
                  </motion.span>
                ) : (
                  <motion.span key="ply" initial={{ scale: 0.7 }} animate={{ scale: 1 }} exit={{ scale: 0.7 }}>
                    <Play className="w-4 h-4 fill-black ml-0.5" />
                  </motion.span>
                )}
              </AnimatePresence>
            </motion.button>

            <motion.button
              whileTap={{ scale: 0.88 }}
              onClick={() => void next(false)}
              title="Next Track"
              className="p-2 rounded-full text-white/80 hover:text-white hover:bg-white/10 transition-colors"
            >
              <SkipForward className="w-4 h-4 fill-current" />
            </motion.button>

            {isLive ? (
              <span className="ml-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-500/20 border border-rose-500/40 text-rose-200 text-[10px] font-mono font-bold">
                <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse" />
                LIVE
              </span>
            ) : (
              <span
                ref={timeDisplayRef}
                className="ml-1.5 text-[11px] font-mono tabular-nums text-white/65"
              >
                {formatTime(displayTime)} / {formatTime(duration)}
              </span>
            )}
          </div>

          {/* Mobile Thumbnail (tap artwork toggles Play/Pause just like intuitive tap, tap center expands Now Playing!) */}
          {!isDesktop && isClassix && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                void togglePlay();
              }}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className={`relative ${
                phoenixSettings.squareArt ? 'w-11 h-11' : 'w-14 h-10'
              } rounded-[3px] overflow-hidden shrink-0 shadow-md bg-black/30`}
            >
              <SongArtwork track={currentTrack} showVinylEffect={false} />
              {isBuffering ? (
                <div className="absolute inset-0 bg-black/45 flex items-center justify-center">
                  <Loader2 className="w-4 h-4 animate-spin text-white" />
                </div>
              ) : isPlaying ? (
                <div className="absolute inset-0 bg-black/30 flex items-center justify-center">
                  <PlayingEqualizer isPlaying />
                </div>
              ) : null}
            </button>
          )}
        </div>

        {/* CENTER: Phoenix Signature Centered Track Title + Light Artist Subtitle */}
        <div
          onClick={() => currentTrack && setNowPlayingOpen(true)}
          className="relative z-10 flex-1 min-w-0 flex flex-col items-center justify-center text-center cursor-pointer px-2"
        >
          <div className="flex items-center justify-center gap-2 w-full min-w-0">
            <MarqueeText
              text={currentTrack?.name || 'Choose a song'}
              className="text-[16px] md:text-[15px] font-urban font-normal drop-shadow-[0.5px_0.5px_2px_rgba(0,0,0,0.4)] flex-1 min-w-0 text-center"
            />
            {isDesktop && currentTrack && <SourceBadge track={currentTrack} />}
          </div>
          <div className="flex items-center justify-center gap-1.5 max-w-full min-w-0">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (primaryArtist) openArtist(primaryArtist);
              }}
              className="text-[12px] font-urban font-light text-white/75 hover:text-white truncate max-w-[220px] sm:max-w-sm"
            >
              {currentTrack?.artists || 'Ready to play'}
            </button>
          </div>
        </div>

        {/* RIGHT CONTROLS */}
        <div className="relative z-10 flex items-center gap-1 sm:gap-1.5 shrink-0">
          {!isDesktop && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                void togglePlay();
              }}
              className="p-2 rounded-full text-white/90 hover:bg-white/10 active:scale-90 transition-all"
              aria-label={isPlaying ? 'Pause' : 'Play'}
            >
              {isBuffering ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : isPlaying ? (
                <Pause className="w-5 h-5 fill-current" />
              ) : (
                <Play className="w-5 h-5 fill-current" />
              )}
            </button>
          )}

          {isDesktop && (
            <div className="flex items-center gap-1">
              {currentTrack && (
                <HeartBurstButton
                  liked={isLiked}
                  onToggle={() => toggleLike(currentTrack)}
                  iconClassName="w-4 h-4"
                />
              )}

              <motion.button
                whileTap={{ scale: 0.88 }}
                onClick={cycleShuffleMode}
                title={`Shuffle: ${shuffleMode}`}
                className={`relative p-2 rounded-full transition-colors ${
                  shuffleMode === 'smart'
                    ? 'text-[#1DB954] bg-white/15'
                    : shuffleMode === 'shuffle'
                      ? 'text-white bg-white/10'
                      : 'text-white/65 hover:text-white hover:bg-white/10'
                }`}
              >
                <Shuffle className="w-4 h-4" />
                {shuffleMode === 'smart' && (
                  <Sparkles className="w-2.5 h-2.5 text-[#1DB954] smart-sparkle absolute top-1 right-1" />
                )}
              </motion.button>

              <motion.button
                whileTap={{ scale: 0.88 }}
                onClick={cycleRepeatMode}
                title={`Repeat: ${repeatMode}`}
                className={`p-2 rounded-full transition-colors ${
                  repeatMode !== 'off'
                    ? 'text-[#1DB954] bg-white/15'
                    : 'text-white/65 hover:text-white hover:bg-white/10'
                }`}
              >
                {repeatMode === 'one' ? <Repeat1 className="w-4 h-4" /> : <Repeat className="w-4 h-4" />}
              </motion.button>

              <div className="relative">
                <motion.button
                  whileTap={{ scale: 0.88 }}
                  onClick={() => setIsSleepMenuOpen((p) => !p)}
                  title="Sleep Timer"
                  className={`px-2 py-1.5 rounded-full text-xs font-mono transition-colors flex items-center gap-1 ${
                    sleepTimerMode !== 'off'
                      ? 'text-[#02c9d3] bg-white/15'
                      : 'text-white/65 hover:text-white hover:bg-white/10'
                  }`}
                >
                  <Moon className="w-3.5 h-3.5" />
                  {sleepRemainingLabel && <span className="text-[10px]">{sleepRemainingLabel}</span>}
                </motion.button>

                {isSleepMenuOpen && (
                  <div className="absolute bottom-11 right-0 w-40 rounded-[12px] bg-black/95 backdrop-blur-2xl border border-white/15 shadow-2xl p-1.5 z-50">
                    <p className="px-2.5 py-1 text-[10px] font-mono uppercase tracking-wider text-white/45">
                      Sleep Timer
                    </p>
                    {SLEEP_OPTIONS.map((opt) => (
                      <button
                        key={opt.mode}
                        onClick={() => {
                          setSleepTimer(opt.mode);
                          setIsSleepMenuOpen(false);
                        }}
                        className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs transition-colors flex items-center justify-between ${
                          sleepTimerMode === opt.mode
                            ? 'bg-[#1DB954]/20 text-white font-semibold'
                            : 'text-white/75 hover:bg-white/10'
                        }`}
                      >
                        <span>{opt.label}</span>
                        {sleepTimerMode === opt.mode && <span className="w-1.5 h-1.5 rounded-full bg-[#1DB954]" />}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <motion.button
                whileTap={{ scale: 0.88 }}
                onClick={() => setEqOpen(true)}
                title="Equalizer & Audio Studio"
                className="p-2 rounded-full text-white/65 hover:text-white hover:bg-white/10 transition-colors"
              >
                <SlidersHorizontal className="w-4 h-4" />
              </motion.button>

              <div className="hidden lg:flex items-center gap-1.5 px-1.5">
                <button
                  onClick={toggleMute}
                  title={isMuted ? 'Unmute (M)' : 'Mute (M)'}
                  className="p-1.5 rounded-full text-white/70 hover:text-white transition-colors"
                >
                  {isMuted || volume === 0 ? <VolumeX className="w-4 h-4 text-[#CB0447]" /> : <Volume2 className="w-4 h-4" />}
                </button>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={isMuted ? 0 : volume}
                  onChange={(e) => setVolume(parseFloat(e.target.value))}
                  aria-label="Volume"
                  style={{
                    background: `linear-gradient(to right, #ffffff 0%, #ffffff ${Math.round(
                      (isMuted ? 0 : volume) * 100
                    )}%, rgba(255,255,255,0.16) ${Math.round((isMuted ? 0 : volume) * 100)}%, rgba(255,255,255,0.16) 100%)`,
                  }}
                  className="w-20 h-1 cursor-pointer rounded-full appearance-none"
                />
              </div>

              <motion.button
                whileTap={{ scale: 0.88 }}
                onClick={toggleDesktopInfoRail}
                title={`Toggle Up Next & Match Rail (${queue.length} queued)`}
                className={`relative p-2 rounded-full transition-colors ${
                  isDesktopInfoRailOpen ? 'text-[#1DB954] bg-white/15' : 'text-white/65 hover:text-white hover:bg-white/10'
                }`}
              >
                <PanelRight className="w-4 h-4" />
                {queue.length > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[#1DB954] text-[9px] font-mono font-bold text-black flex items-center justify-center">
                    {queue.length}
                  </span>
                )}
              </motion.button>

              <motion.button
                whileTap={{ scale: 0.88 }}
                onClick={() => setNowPlayingOpen(true)}
                title="Open Now Playing"
                className="p-2 rounded-full text-white/80 hover:text-white hover:bg-white/10 transition-colors"
              >
                <ChevronUp className="w-5 h-5" />
              </motion.button>
            </div>
          )}
        </div>
      </div>

      {progressPos === 'bottom' && progressBarEl}
    </div>
  );
};
