import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence, useDragControls } from 'framer-motion';
import {
  ChevronDown,
  ChevronUp,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Shuffle,
  Repeat,
  Repeat1,
  Sparkles,
  SlidersHorizontal,
  MoreHorizontal,
  Download,
  CheckCircle2,
  Loader2,
  Radio,
  Trash2,
  ArrowUp,
  ArrowDown,
  ListMusic,
  Disc,
  Image as ImageIcon,
  Activity,
  Video,
} from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import {
  subscribePlaybackClock,
  usePlayerStore,
} from '../store/usePlayerStore';
import { unifiedPlaybackController } from '../audio/UnifiedPlaybackController';
import { audioEngine } from '../audio/audioEngine';
import { isTrackOfflineDownloadable } from '../lib/offlineCache';
import { resolveApiUrl } from '../lib/config';
import { NowPlayingMode, NowPlayingTab, Track } from '../types';
import { useTrackPalette } from '../utils/colorExtract';
import { getAudiophileSpecLine } from '../utils/phoenixLibrary';
import { SongArtwork, globalArtworkCache } from './SongArtwork';
import { DiscPlayer } from './DiscPlayer';
import { VisualizerCanvas } from './VisualizerCanvas';
import { WaveformScrubber } from './WaveformScrubber';
import { KaraokeLyrics } from './KaraokeLyrics';
import { HeartBurstButton } from './HeartBurstButton';
import { PlayingEqualizer } from './PlayingEqualizer';
import { SourceBadge } from './SourceBadge';
import { PhoenixLyricsIcon, PhoenixSpectrumIcon } from './phoenix/PhoenixIcons';

const STAGE_MODES: Array<{ id: NowPlayingMode; label: string; shortLabel: string; icon: React.ReactNode }> = [
  { id: 'artwork', label: 'Artwork', shortLabel: 'Art', icon: <ImageIcon className="w-3.5 h-3.5" /> },
  { id: 'vinyl', label: 'Vinyl', shortLabel: 'Vinyl', icon: <Disc className="w-3.5 h-3.5" /> },
  { id: 'spectrum', label: 'Wave', shortLabel: 'Wave', icon: <Activity className="w-3.5 h-3.5" /> },
  { id: 'video', label: 'Video', shortLabel: 'Video', icon: <Video className="w-3.5 h-3.5" /> },
];

const PANEL_TABS: Array<{ id: NowPlayingTab; label: string }> = [
  { id: 'up_next', label: 'UP NEXT' },
  { id: 'lyrics', label: 'LYRICS' },
  { id: 'related', label: 'RELATED' },
];

function computeMatchPercent(seed: Track | null, candidate: Track): number {
  if (typeof candidate.similarity === 'number') {
    return Math.min(99, Math.max(70, Math.round(candidate.similarity * 100)));
  }
  if (!seed) return 90;
  const diff =
    Math.pow((seed.energy ?? 0.5) - (candidate.energy ?? 0.5), 2) +
    Math.pow((seed.valence ?? 0.5) - (candidate.valence ?? 0.5), 2) +
    Math.pow((seed.danceability ?? 0.5) - (candidate.danceability ?? 0.5), 2) +
    Math.pow(((seed.tempo ?? 120) - (candidate.tempo ?? 120)) / 100, 2);
  return Math.min(99, Math.max(68, Math.round((1 - Math.sqrt(diff) / 1.7) * 100)));
}

function fmtTimestamp(secs: number): string {
  if (!Number.isFinite(secs) || secs < 0) return '00:00';
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60);
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

export const NowPlayingView: React.FC = () => {
  const {
    isNowPlayingOpen,
    setNowPlayingOpen,
    nowPlayingMode,
    setNowPlayingMode,
    nowPlayingTab,
    setNowPlayingTab,
    currentTrack,
    isPlaying,
    isBuffering,
    duration,
    isSynthesizing,
    skipDirection,
    shuffleMode,
    repeatMode,
    autoPlayRadio,
    queue,
    recommendations,
    isLoadingRecs,
    offlineTracks,
    downloadingIds,
    downloadProgress,
    likedTracks,
    phoenixSettings,
    visualizerActive,
    togglePlay,
    toggleLike,
    next,
    prev,
    seek,
    cycleShuffleMode,
    cycleRepeatMode,
    toggleAutoPlayRadio,
    startSongRadio,
    setTrack,
    removeFromQueue,
    moveQueueItem,
    clearQueue,
    addToQueue,
    downloadTrackOffline,
    removeOfflineDownload,
    openArtist,
    openAudioDna,
    openHoldSheet,
    setEqOpen,
    setPhoenixVisualizerOpen,
    setVisualizerState,
  } = usePlayerStore(
    useShallow((s) => ({
      isNowPlayingOpen: s.isNowPlayingOpen,
      setNowPlayingOpen: s.setNowPlayingOpen,
      nowPlayingMode: s.nowPlayingMode,
      setNowPlayingMode: s.setNowPlayingMode,
      nowPlayingTab: s.nowPlayingTab,
      setNowPlayingTab: s.setNowPlayingTab,
      currentTrack: s.currentTrack,
      isPlaying: s.isPlaying,
      isBuffering: s.isBuffering,
      duration: s.duration,
      isSynthesizing: s.isSynthesizing,
      skipDirection: s.skipDirection,
      shuffleMode: s.shuffleMode,
      repeatMode: s.repeatMode,
      autoPlayRadio: s.autoPlayRadio,
      queue: s.queue,
      recommendations: s.recommendations,
      isLoadingRecs: s.isLoadingRecs,
      offlineTracks: s.offlineTracks,
      downloadingIds: s.downloadingIds,
      downloadProgress: s.downloadProgress,
      likedTracks: s.likedTracks,
      phoenixSettings: s.phoenixSettings,
      visualizerActive: s.visualizerActive,
      togglePlay: s.togglePlay,
      toggleLike: s.toggleLike,
      next: s.next,
      prev: s.prev,
      seek: s.seek,
      cycleShuffleMode: s.cycleShuffleMode,
      cycleRepeatMode: s.cycleRepeatMode,
      toggleAutoPlayRadio: s.toggleAutoPlayRadio,
      startSongRadio: s.startSongRadio,
      setTrack: s.setTrack,
      removeFromQueue: s.removeFromQueue,
      moveQueueItem: s.moveQueueItem,
      clearQueue: s.clearQueue,
      addToQueue: s.addToQueue,
      downloadTrackOffline: s.downloadTrackOffline,
      removeOfflineDownload: s.removeOfflineDownload,
      openArtist: s.openArtist,
      openAudioDna: s.openAudioDna,
      openHoldSheet: s.openHoldSheet,
      setEqOpen: s.setEqOpen,
      setPhoenixVisualizerOpen: s.setPhoenixVisualizerOpen,
      setVisualizerState: s.setVisualizerState,
    }))
  );

  const [mobilePane, setMobilePane] = useState<'stage' | 'tabs'>('stage');
  const [inlineLyrics, setInlineLyrics] = useState(false);
  const [useWaveformSeek, setUseWaveformSeek] = useState(false);
  const ytStageSlotRef = useRef<HTMLDivElement>(null);
  const dragControls = useDragControls();
  const palette = useTrackPalette(currentTrack);

  // 120Hz direct-DOM seekbar refs
  const skyBarRef = useRef<HTMLDivElement>(null);
  const skyFillRef = useRef<HTMLDivElement>(null);
  const skyCurTimeRef = useRef<HTMLSpanElement>(null);
  const skyDurTimeRef = useRef<HTMLSpanElement>(null);
  const coverHoldTimerRef = useRef<number | null>(null);
  const coverTouchStartRef = useRef<{ x: number; y: number; time: number } | null>(null);
  const lastTapTimeRef = useRef<number>(0);

  const isDownloading = currentTrack ? Boolean(downloadingIds[currentTrack.id]) : false;
  const downloadPct = currentTrack ? downloadProgress[currentTrack.id] ?? 0 : 0;
  const isOffline = useMemo(
    () => (currentTrack ? offlineTracks.some((t) => t.id === currentTrack.id) : false),
    [offlineTracks, currentTrack]
  );
  const isLiked = currentTrack ? likedTracks.some((t) => t.id === currentTrack.id) : false;
  const isLive = Boolean(currentTrack?.is_live || currentTrack?.source === 'radio');
  const isYoutubeTrack =
    currentTrack?.source === 'youtube' || Boolean(currentTrack?.youtube_video_id);
  const isDownloadable = currentTrack ? isTrackOfflineDownloadable(currentTrack) : false;
  const primaryArtist = (currentTrack?.artists || 'Unknown Artist').split(',')[0].trim();

  const coverArtUrl =
    (currentTrack ? resolveApiUrl(currentTrack.artworkUrl ?? currentTrack.artwork) : null) ||
    (currentTrack ? globalArtworkCache.get(currentTrack.id) : null) ||
    phoenixSettings.defaultArtworkUrl ||
    null;

  const specLine = useMemo(() => {
    const sr = audioEngine.getAudioContext()?.sampleRate || 44100;
    return getAudiophileSpecLine(currentTrack, sr);
  }, [currentTrack]);

  // Attach official YouTube IFrame into stage slot when Video mode is open
  useEffect(() => {
    if (isNowPlayingOpen && nowPlayingMode === 'video' && isYoutubeTrack && ytStageSlotRef.current) {
      unifiedPlaybackController.youtubeAdapter.attachContainer(ytStageSlotRef.current);
    }
  }, [isNowPlayingOpen, nowPlayingMode, isYoutubeTrack, currentTrack?.id]);

  // Reset inline lyrics when switching to non-artwork mode
  useEffect(() => {
    if (nowPlayingMode !== 'artwork') setInlineLyrics(false);
  }, [nowPlayingMode]);

  // Direct-DOM 120Hz update for Phoenix Sky & Classic linear progress bar
  useEffect(() => {
    if (!isNowPlayingOpen) return;
    const durLocal = Math.max(duration || 30, 1);
    const paint = (t: number) => {
      const ratio = isLive ? 1 : Math.min(1, Math.max(0, t / durLocal));
      if (skyFillRef.current) {
        skyFillRef.current.style.width = `${(ratio * 100).toFixed(3)}%`;
      }
      if (skyCurTimeRef.current) {
        skyCurTimeRef.current.textContent = isLive ? 'LIVE' : fmtTimestamp(t);
      }
      if (skyDurTimeRef.current) {
        skyDurTimeRef.current.textContent = isLive ? '24/7' : fmtTimestamp(duration);
      }
    };
    paint(unifiedPlaybackController.getCurrentTime());
    const unsub = subscribePlaybackClock((t) => paint(t));
    if (!isPlaying || isSynthesizing || isLive) return unsub;

    let rafId = 0;
    const tick = () => {
      if (document.hidden) {
        rafId = 0;
        return;
      }
      paint(unifiedPlaybackController.getCurrentTime());
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      unsub();
    };
  }, [isNowPlayingOpen, isPlaying, isSynthesizing, isLive, duration, currentTrack?.id]);

  const handleSeekBarPointer = (clientX: number) => {
    if (isLive || !skyBarRef.current) return;
    const rect = skyBarRef.current.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / Math.max(rect.width, 1)));
    seek(ratio * Math.max(duration || 30, 1));
  };

  const handleCoverTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const touch = e.touches[0];
    if (!touch) return;
    coverTouchStartRef.current = { x: touch.clientX, y: touch.clientY, time: Date.now() };
    if (coverHoldTimerRef.current) window.clearTimeout(coverHoldTimerRef.current);
    coverHoldTimerRef.current = window.setTimeout(() => {
      if (currentTrack) {
        openHoldSheet({ track: currentTrack, mode: 'nowplaying' });
      }
    }, 520);
  };

  const handleCoverTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (coverHoldTimerRef.current) {
      window.clearTimeout(coverHoldTimerRef.current);
      coverHoldTimerRef.current = null;
    }
    const start = coverTouchStartRef.current;
    const touch = e.changedTouches[0];
    coverTouchStartRef.current = null;
    if (!start || !touch) return;
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) > 54 && Math.abs(dx) > Math.abs(dy)) {
      if (dx < 0) void next(false);
      else void prev();
    }
  };

  const handleCoverTap = () => {
    const now = Date.now();
    if (!phoenixSettings.nowPlayingSky && now - lastTapTimeRef.current < 260) {
      if (currentTrack) toggleLike(currentTrack);
      lastTapTimeRef.current = 0;
      return;
    }
    lastTapTimeRef.current = now;
    if (phoenixSettings.nowPlayingSky) {
      setInlineLyrics((v) => !v);
    } else if (currentTrack) {
      openHoldSheet({ track: currentTrack, mode: 'nowplaying' });
    }
  };

  const primaryRgb = palette.primary.map((c) => Math.round(c * 255)).join(',');
  const useAmoled = !phoenixSettings.dynamicArtBg || phoenixSettings.backgroundMode === 'amoled';
  const useSky = phoenixSettings.nowPlayingSky;

  return (
    <AnimatePresence>
      {isNowPlayingOpen && (
        <motion.section
          key="now-playing-overlay"
          initial={{ y: '100%' }}
          animate={{ y: 0 }}
          exit={{ y: '100%' }}
          transition={{ type: 'spring', damping: 32, stiffness: 310 }}
          drag="y"
          dragListener={false}
          dragControls={dragControls}
          dragConstraints={{ top: 0 }}
          dragElastic={{ top: 0, bottom: 0.36 }}
          onDragEnd={(_, info) => {
            if (info.offset.y > 120 || info.velocity.y > 460) {
              setNowPlayingOpen(false);
            }
          }}
          className="fixed inset-0 z-50 bg-black flex flex-col overflow-hidden text-white select-none"
          style={!useSky && !useAmoled ? { backgroundColor: 'var(--now-color, #13272f)' } : undefined}
        >
          {/* Phoenix Sky Blurred Cover Art Backdrop (skyBlur = 32px, 600ms transition) */}
          {useSky && !useAmoled && (
            <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-black">
              <div
                className="absolute inset-0 transition-colors duration-700"
                style={{
                  background: `radial-gradient(circle at 30% 25%, rgba(${primaryRgb}, 0.55), #06080b 75%)`,
                }}
              />
              {coverArtUrl && (
                <img
                  key={coverArtUrl}
                  src={coverArtUrl}
                  alt=""
                  aria-hidden="true"
                  className="absolute inset-0 w-full h-full object-cover scale-110 transition-opacity duration-500"
                  style={{ filter: 'blur(34px) saturate(1.2)' }}
                />
              )}
              <div className="absolute inset-0 bg-black/25" />
            </div>
          )}

          {/* Top Drag Pill (Mobile) + Compact Header */}
          <div
            onPointerDown={(e) => dragControls.start(e)}
            className="relative z-10 pt-2 pb-1 flex justify-center cursor-grab active:cursor-grabbing touch-none sm:hidden"
          >
            <div className="w-10 h-1 rounded-full bg-white/25" />
          </div>

          <header className="relative z-10 flex items-center justify-between gap-2 px-4 sm:px-8 pt-2 sm:pt-4 pb-2">
            <motion.button
              whileTap={{ scale: 0.88 }}
              onClick={() => setNowPlayingOpen(false)}
              title="Minimize Now Playing (Esc)"
              className="p-2 rounded-full text-white/75 hover:text-white hover:bg-white/10 transition-colors"
            >
              <ChevronDown className="w-5 h-5" />
            </motion.button>

            {/* Stage Mode Switcher (Artwork / Vinyl / Wave / Video) */}
            <div className="phoenix-glass flex items-center gap-0.5 sm:gap-1 p-1 rounded-full">
              {STAGE_MODES.map((m) => {
                const active = nowPlayingMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setNowPlayingMode(m.id);
                      setMobilePane('stage');
                    }}
                    className={`relative px-2.5 sm:px-3.5 py-1 rounded-full text-[11px] font-urban font-medium flex items-center gap-1 whitespace-nowrap transition-colors ${
                      active ? 'bg-white text-black font-semibold' : 'text-white/65 hover:text-white'
                    }`}
                  >
                    {m.icon}
                    <span className="sm:hidden">{m.shortLabel}</span>
                    <span className="hidden sm:inline">{m.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Studio Utility Icons */}
            <div className="flex items-center gap-1">
              {currentTrack && !isLive && isDownloadable && (
                <button
                  type="button"
                  onClick={() => {
                    if (isDownloading) return;
                    if (isOffline) void removeOfflineDownload(currentTrack.id);
                    else void downloadTrackOffline(currentTrack);
                  }}
                  title={isOffline ? 'Downloaded Offline' : 'Download Offline'}
                  className={`p-2 rounded-full transition-colors ${
                    isOffline ? 'text-[#1DB954]' : 'text-white/70 hover:text-white hover:bg-white/10'
                  }`}
                >
                  {isDownloading ? (
                    <Loader2 className="w-4 h-4 animate-spin text-[#028ac4]" />
                  ) : isOffline ? (
                    <CheckCircle2 className="w-4 h-4" />
                  ) : (
                    <Download className="w-4 h-4" />
                  )}
                </button>
              )}

              {currentTrack && (
                <button
                  type="button"
                  onClick={() => openAudioDna(currentTrack)}
                  title="Audio DNA"
                  className="hidden sm:inline-flex p-2 rounded-full text-white/70 hover:text-white hover:bg-white/10 transition-colors"
                >
                  <Sparkles className="w-4 h-4 text-[#02c9d3]" />
                </button>
              )}

              <button
                type="button"
                onClick={() => setEqOpen(true)}
                title="Equalizer & Normalization"
                className="p-2 rounded-full text-white/70 hover:text-white hover:bg-white/10 transition-colors"
              >
                <SlidersHorizontal className="w-4 h-4" />
              </button>

              {currentTrack && (
                <button
                  type="button"
                  onClick={() => openHoldSheet({ track: currentTrack, mode: 'nowplaying' })}
                  title="Options (Share / Tag Edit / Ringtone / Wallpaper)"
                  className="p-2 rounded-full text-white/80 hover:text-white hover:bg-white/10 transition-colors"
                >
                  <MoreHorizontal className="w-5 h-5" />
                </button>
              )}
            </div>
          </header>

          {/* Main Split-Screen Body (supports Left Steering in Landscape!) */}
          <div className="relative z-10 flex-1 min-h-0 px-5 sm:px-8 pt-2 pb-2 sm:py-4 grid grid-cols-1 lg:grid-cols-12 gap-6 overflow-hidden">
            {/* PRIMARY PLAYER COLUMN */}
            <div
              className={`lg:col-span-6 xl:col-span-7 flex flex-col items-center justify-between min-h-0 py-1 sm:py-2 ${
                mobilePane === 'stage' ? 'flex' : 'hidden lg:flex'
              } ${phoenixSettings.leftSteering ? 'lg:order-1' : 'lg:order-2'}`}
            >
              {/* Stage Artwork or Inline Gradient-Masked Lyrics (matching nowplaying.jpg / lyrics.jpg) */}
              <div className="w-full flex-1 min-h-0 flex items-center justify-center relative my-1">
                {nowPlayingMode === 'video' ? (
                  <div className="w-full max-w-lg rounded-[16px] overflow-hidden border border-white/15 bg-black/80 shadow-2xl">
                    {isYoutubeTrack ? (
                      <div id="nimbus-yt-stage-slot" ref={ytStageSlotRef} className="w-full aspect-video bg-black" />
                    ) : (
                      <div className="w-full aspect-video flex flex-col items-center justify-center p-6 text-center space-y-2 bg-black/60">
                        <Video className="w-9 h-9 text-rose-400" />
                        <p className="text-sm font-urban font-semibold text-white">YouTube Video Stage</p>
                        <p className="text-xs text-white/55 max-w-xs">
                          Play any track from Search → YouTube tab to stream official video here.
                        </p>
                      </div>
                    )}
                  </div>
                ) : nowPlayingMode === 'vinyl' ? (
                  <DiscPlayer compact />
                ) : nowPlayingMode === 'spectrum' ? (
                  <div className="w-full max-w-lg flex flex-col items-center">
                    <div
                      onClick={() => void togglePlay()}
                      className="w-44 h-44 sm:w-52 sm:h-52 rounded-[14px] overflow-hidden shadow-2xl cursor-pointer mb-3"
                    >
                      <SongArtwork track={currentTrack} showVinylEffect={false} />
                    </div>
                    <VisualizerCanvas mode="spectrum" />
                  </div>
                ) : inlineLyrics ? (
                  /* Full-Bleed Gradient Masked Centered Lyrics View matching lyrics.jpg */
                  <div
                    onClick={() => setInlineLyrics(false)}
                    className="w-full max-w-lg h-full max-h-[380px] sm:max-h-[430px] overflow-hidden flex flex-col"
                    style={{
                      maskImage: 'linear-gradient(transparent 0%, black 10%, black 90%, transparent 100%)',
                      WebkitMaskImage:
                        'linear-gradient(transparent 0%, black 10%, black 90%, transparent 100%)',
                    }}
                  >
                    <div onClick={(e) => e.stopPropagation()} className="flex-1 min-h-0 overflow-hidden flex flex-col">
                      <KaraokeLyrics
                        track={currentTrack}
                        isPlaying={isPlaying}
                        active={isNowPlayingOpen && inlineLyrics}
                        onSeekAndPlay={(time) => {
                          seek(time);
                          if (!isPlaying) void togglePlay();
                        }}
                      />
                    </div>
                  </div>
                ) : (
                  /* Phoenix NowArt Rounded Square Artwork with Long-Press Hold & Swipe */
                  <motion.div
                    key={currentTrack?.id || 'nowart'}
                    initial={{ opacity: 0, x: skipDirection * 24, scale: 0.96 }}
                    animate={{ opacity: 1, x: 0, scale: isPlaying ? 1 : 0.96 }}
                    transition={{ type: 'spring', stiffness: 280, damping: 24 }}
                    onClick={handleCoverTap}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      if (currentTrack) openHoldSheet({ track: currentTrack, mode: 'nowplaying' });
                    }}
                    onTouchStart={handleCoverTouchStart}
                    onTouchEnd={handleCoverTouchEnd}
                    title="Tap for Lyrics • Long-press for Options (Wallpaper, Ringtone, Tag Edit)"
                    className="w-[78vw] max-w-[330px] sm:max-w-[360px] aspect-square rounded-[12px] overflow-hidden shadow-[0_14px_42px_rgba(0,0,0,0.58)] cursor-pointer bg-zinc-900"
                  >
                    <SongArtwork track={currentTrack} showVinylEffect={false} />
                  </motion.div>
                )}
              </div>

              {/* Controls Cluster (Bottom Half of NowPlayingScreen matching nowplaying.jpg) */}
              <div className="w-full max-w-lg space-y-3 sm:space-y-4 px-2">
                {/* Title + Artist - Album (Left-aligned in Sky mode, Centered in Classic mode) */}
                <div className={`flex items-start gap-3 ${useSky ? 'justify-between text-left' : 'justify-center text-center'}`}>
                  <div className="min-w-0 flex-1">
                    <h2 className="text-[22px] sm:text-[26px] font-urban font-semibold text-white leading-tight truncate">
                      {currentTrack?.name || 'No Track Selected'}
                    </h2>
                    <button
                      type="button"
                      onClick={() => {
                        if (!primaryArtist) return;
                        setNowPlayingOpen(false);
                        openArtist(primaryArtist);
                      }}
                      className="text-[13px] font-urban font-semibold text-white/75 hover:text-white truncate max-w-full mt-0.5 block"
                    >
                      {currentTrack
                        ? `${currentTrack.artists}${currentTrack.album ? ` - ${currentTrack.album}` : ''}`
                        : 'Select a track'}
                    </button>
                  </div>

                  {currentTrack && (
                    <div className="flex items-center gap-1.5 flex-shrink-0 pt-1">
                      <SourceBadge track={currentTrack} size="sm" />
                      <HeartBurstButton
                        liked={isLiked}
                        onToggle={() => toggleLike(currentTrack)}
                        iconClassName="w-5 h-5"
                      />
                    </div>
                  )}
                </div>

                {/* Progress Bar (CyberSkySeekBar vs Waveform toggle) */}
                <div>
                  {useWaveformSeek ? (
                    <WaveformScrubber
                      track={currentTrack}
                      duration={duration}
                      isPlaying={isPlaying}
                      isSynthesizing={isSynthesizing}
                      isLive={isLive}
                      onSeek={seek}
                    />
                  ) : (
                    <div className="space-y-1.5">
                      <div
                        ref={skyBarRef}
                        onClick={(e) => handleSeekBarPointer(e.clientX)}
                        onDoubleClick={() => setUseWaveformSeek((v) => !v)}
                        title="Click to seek (Double-click to switch Waveform scrubber)"
                        className={`relative w-full h-[18px] flex items-center ${
                          isLive ? 'pointer-events-none' : 'cursor-pointer group'
                        }`}
                      >
                        <div className="w-full h-[2.5px] rounded-full bg-white/15 overflow-visible relative">
                          <div
                            ref={skyFillRef}
                            className="h-full bg-white rounded-full relative"
                            style={{ width: '0%', willChange: 'width' }}
                          >
                            {!isLive && (
                              <span className="absolute right-0 top-1/2 -translate-y-1/2 translate-x-1/2 w-2.5 h-2.5 rounded-full bg-white shadow" />
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between text-[12px] font-urban font-normal tabular-nums text-white/75">
                        <span ref={skyCurTimeRef}>00:00</span>
                        <span ref={skyDurTimeRef}>{isLive ? '24/7' : fmtTimestamp(duration)}</span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Transport Row matching nowplaying.jpg: Shuffle · Prev · Frosted Circle Play/Pause · Next · Repeat */}
                <div className="flex items-center justify-between px-1 sm:px-4 pt-1">
                  <button
                    type="button"
                    onClick={cycleShuffleMode}
                    title={`Shuffle: ${shuffleMode}`}
                    className={`relative p-2 rounded-full transition-colors ${
                      shuffleMode !== 'off' ? 'text-[#1DB954]' : 'text-white/55 hover:text-white'
                    }`}
                  >
                    <Shuffle className="w-5 h-5" />
                    {shuffleMode === 'smart' && (
                      <Sparkles className="w-2.5 h-2.5 text-[#1DB954] smart-sparkle absolute top-1 right-0.5" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => void prev()}
                    className="p-2 rounded-full text-white hover:bg-white/10 active:scale-90 transition-all"
                    aria-label="Previous"
                  >
                    <SkipBack className="w-7 h-7 fill-current" />
                  </button>

                  <motion.button
                    whileTap={{ scale: 0.92 }}
                    onClick={() => void togglePlay()}
                    aria-label={isPlaying ? 'Pause' : 'Play'}
                    className="w-14 h-14 sm:w-16 sm:h-16 rounded-full backdrop-blur-2xl border border-white/10 shadow-[0_6px_24px_rgba(0,0,0,0.38)] flex items-center justify-center text-white transition-transform hover:scale-105"
                    style={{
                      backgroundColor: useAmoled
                        ? 'rgba(255,255,255,0.14)'
                        : 'color-mix(in srgb, var(--now-color, #13272f) 60%, rgba(255,255,255,0.16))',
                    }}
                  >
                    {isBuffering ? (
                      <Loader2 className="w-7 h-7 animate-spin" />
                    ) : isPlaying ? (
                      <Pause className="w-7 h-7 fill-current" />
                    ) : (
                      <Play className="w-7 h-7 fill-current ml-0.5" />
                    )}
                  </motion.button>

                  <button
                    type="button"
                    onClick={() => void next(false)}
                    className="p-2 rounded-full text-white hover:bg-white/10 active:scale-90 transition-all"
                    aria-label="Next"
                  >
                    <SkipForward className="w-7 h-7 fill-current" />
                  </button>

                  <button
                    type="button"
                    onClick={cycleRepeatMode}
                    title={`Repeat: ${repeatMode}`}
                    className={`p-2 rounded-full transition-colors ${
                      repeatMode !== 'off' ? 'text-[#1DB954]' : 'text-white/55 hover:text-white'
                    }`}
                  >
                    {repeatMode === 'one' ? <Repeat1 className="w-5 h-5" /> : <Repeat className="w-5 h-5" />}
                  </button>
                </div>

                {/* Bottom 3-Slot Phoenix Bar: Lyrics Toggle | Audiophile Telemetry | Visualizer */}
                <div className="flex items-center justify-between pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setNowPlayingMode('artwork');
                      setInlineLyrics((v) => !v);
                    }}
                    title="Toggle Full-Screen Lyrics"
                    className="p-2 -ml-2 rounded-full hover:bg-white/10 transition-colors"
                    aria-label="Toggle Lyrics"
                  >
                    <PhoenixLyricsIcon className="w-5 h-5 text-white" active={inlineLyrics} />
                  </button>

                  {phoenixSettings.audiophileData ? (
                    <button
                      type="button"
                      onClick={() => setUseWaveformSeek((v) => !v)}
                      title="Audiophile Codec Telemetry (Click to toggle Waveform Scrubber)"
                      className="text-[11px] font-geometric tracking-wide text-white/75 hover:text-white truncate px-2"
                    >
                      {specLine}
                    </button>
                  ) : (
                    <span />
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      if (visualizerActive) {
                        setVisualizerState(false, false);
                      } else {
                        setPhoenixVisualizerOpen(true);
                      }
                    }}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      setPhoenixVisualizerOpen(true);
                    }}
                    title="Phoenix Visualizer (Right-click to customize sensitivity)"
                    className="p-2 -mr-2 rounded-full hover:bg-white/10 transition-colors"
                    aria-label="Phoenix Visualizer"
                  >
                    <PhoenixSpectrumIcon className="w-5 h-5 text-white" active={visualizerActive} />
                  </button>
                </div>
              </div>
            </div>

            {/* SPLIT-SCREEN PANEL COLUMN (UP NEXT | LYRICS | RELATED) */}
            <aside
              className={`lg:col-span-6 xl:col-span-5 flex flex-col min-h-0 phoenix-glass rounded-[16px] overflow-hidden ${
                mobilePane === 'tabs' ? 'flex' : 'hidden lg:flex'
              } ${phoenixSettings.leftSteering ? 'lg:order-2' : 'lg:order-1'}`}
            >
              <div className="flex items-center border-b border-white/[0.08] px-2 pt-2 bg-black/25">
                {PANEL_TABS.map((tab) => {
                  const active = nowPlayingTab === tab.id;
                  const count =
                    tab.id === 'up_next' ? queue.length : tab.id === 'related' ? recommendations.length : null;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setNowPlayingTab(tab.id)}
                      className={`relative flex-1 pb-3 text-xs font-mono tracking-wider transition-colors flex items-center justify-center gap-1.5 ${
                        active ? 'text-white font-bold' : 'text-white/45 hover:text-white/80'
                      }`}
                    >
                      <span>{tab.label}</span>
                      {count !== null && count > 0 && (
                        <span className="px-1.5 py-0.2 rounded-full bg-white/10 text-[10px]">{count}</span>
                      )}
                      {active && (
                        <motion.span
                          layoutId="npPanelTabLine"
                          className="absolute bottom-0 left-3 right-3 h-0.5 rounded-full bg-[#1DB954]"
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="flex-1 min-h-0 overflow-hidden flex flex-col">
                {nowPlayingTab === 'up_next' && (
                  <div className="flex-1 min-h-0 flex flex-col">
                    <div className="flex items-center justify-between gap-2 px-4 py-2.5 border-b border-white/[0.06] text-xs">
                      <div className="flex items-center gap-2">
                        {currentTrack && (
                          <button
                            type="button"
                            onClick={() => void startSongRadio(currentTrack)}
                            className="px-2.5 py-1 rounded-full bg-[#1DB954]/20 hover:bg-[#1DB954]/30 border border-[#1DB954]/35 text-[#1DB954] font-medium flex items-center gap-1"
                          >
                            <Radio className="w-3 h-3" />
                            Song Radio
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={toggleAutoPlayRadio}
                          className={`px-2.5 py-1 rounded-full border font-medium transition-colors ${
                            autoPlayRadio
                              ? 'bg-[#028ac4]/20 border-[#028ac4]/40 text-sky-200'
                              : 'bg-white/5 border-white/10 text-white/50'
                          }`}
                        >
                          Autoplay {autoPlayRadio ? 'ON' : 'OFF'}
                        </button>
                      </div>

                      {queue.length > 0 && (
                        <button
                          type="button"
                          onClick={clearQueue}
                          className="text-white/55 hover:text-[#CB0447] flex items-center gap-1 text-[11px]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Clear
                        </button>
                      )}
                    </div>

                    <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
                      {currentTrack && (
                        <div className="flex items-center gap-3 p-2.5 rounded-[12px] bg-white/10 border border-white/15 mb-2">
                          <div className="relative w-10 h-10 rounded-[3px] overflow-hidden shrink-0">
                            <SongArtwork track={currentTrack} showVinylEffect={false} />
                            <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                              <PlayingEqualizer isPlaying={isPlaying} />
                            </div>
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-[10px] font-mono uppercase text-[#1DB954] font-bold">
                              Now Playing
                            </p>
                            <p className="text-xs font-semibold text-white truncate">{currentTrack.name}</p>
                            <p className="text-[11px] text-white/55 truncate">{currentTrack.artists}</p>
                          </div>
                        </div>
                      )}

                      {queue.length === 0 ? (
                        <div className="py-12 text-center text-white/50 px-4">
                          <ListMusic className="w-8 h-8 mx-auto mb-2 opacity-40" />
                          <p className="text-sm text-white/80 font-medium">Queue is empty</p>
                          <p className="text-xs text-white/50 mt-1">
                            Add songs via Hold Menu or start Song Radio.
                          </p>
                        </div>
                      ) : (
                        queue.map((track, idx) => (
                          <div
                            key={`${track.id}-q-${idx}`}
                            onClick={() => {
                              removeFromQueue(idx);
                              void setTrack(track, true);
                            }}
                            onContextMenu={(e) => {
                              e.preventDefault();
                              openHoldSheet({ track, mode: 'list' });
                            }}
                            className="group flex items-center gap-2.5 p-2 rounded-[10px] hover:bg-white/[0.08] transition-colors cursor-pointer"
                          >
                            <div className="w-9 h-9 rounded-[3px] overflow-hidden shrink-0 bg-zinc-900">
                              <SongArtwork track={track} showVinylEffect={false} />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <p className="text-xs font-semibold text-white truncate">{track.name}</p>
                                {track.isRecommended && (
                                  <span className="px-1.5 py-0.2 rounded-full bg-[#028ac4]/20 text-sky-200 text-[9px] font-mono shrink-0">
                                    AI Mix
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-white/55 truncate">{track.artists}</p>
                            </div>
                            <div onClick={(e) => e.stopPropagation()} className="flex items-center gap-0.5">
                              {idx > 0 && (
                                <button
                                  type="button"
                                  onClick={() => moveQueueItem(idx, idx - 1)}
                                  className="p-1 text-white/45 hover:text-white"
                                >
                                  <ArrowUp className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {idx < queue.length - 1 && (
                                <button
                                  type="button"
                                  onClick={() => moveQueueItem(idx, idx + 1)}
                                  className="p-1 text-white/45 hover:text-white"
                                >
                                  <ArrowDown className="w-3.5 h-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => removeFromQueue(idx)}
                                className="p-1 text-white/45 hover:text-[#CB0447]"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}

                {nowPlayingTab === 'lyrics' && (
                  <KaraokeLyrics
                    track={currentTrack}
                    isPlaying={isPlaying}
                    active={isNowPlayingOpen && nowPlayingTab === 'lyrics'}
                    onSeekAndPlay={(time) => {
                      seek(time);
                      if (!isPlaying) void togglePlay();
                    }}
                  />
                )}

                {nowPlayingTab === 'related' && (
                  <div className="flex-1 overflow-y-auto p-3 space-y-2">
                    {isLoadingRecs ? (
                      <div className="space-y-2.5 p-2">
                        {Array.from({ length: 6 }).map((_, i) => (
                          <div key={i} className="h-14 rounded-[12px] bg-white/[0.04] animate-pulse" />
                        ))}
                      </div>
                    ) : recommendations.length === 0 ? (
                      <div className="py-12 text-center text-white/50 px-4">
                        <Sparkles className="w-8 h-8 mx-auto mb-2 opacity-40" />
                        <p className="text-sm text-white/75">No acoustic neighbors loaded</p>
                      </div>
                    ) : (
                      recommendations.map((rec) => {
                        const matchPct = computeMatchPercent(currentTrack, rec);
                        return (
                          <div
                            key={rec.id}
                            onClick={() => void setTrack(rec, true)}
                            onContextMenu={(e) => {
                              e.preventDefault();
                              openHoldSheet({ track: rec, mode: 'list' });
                            }}
                            className="group p-2.5 rounded-[12px] bg-white/[0.03] hover:bg-white/[0.08] border border-white/[0.05] cursor-pointer transition-colors"
                          >
                            <div className="flex items-center gap-3">
                              <div className="w-11 h-11 rounded-[4px] overflow-hidden shrink-0 bg-zinc-900">
                                <SongArtwork track={rec} showVinylEffect={false} />
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-2">
                                  <p className="text-xs font-semibold text-white truncate">{rec.name}</p>
                                  <span className="px-1.5 py-0.5 rounded-full bg-[#1DB954]/15 text-[#1DB954] text-[10px] font-mono font-bold shrink-0">
                                    {matchPct}% Match
                                  </span>
                                </div>
                                <p className="text-[11px] text-white/55 truncate">{rec.artists}</p>
                              </div>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  addToQueue(rec);
                                }}
                                className="px-2 py-1 rounded-lg bg-white/[0.06] hover:bg-white/15 text-[10px] font-mono text-white/85 shrink-0"
                              >
                                +Q
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                )}
              </div>
            </aside>
          </div>

          {/* Mobile Queue / Lyrics / Related Strip */}
          <div className="relative z-20 lg:hidden border-t border-white/[0.08] bg-black/55 backdrop-blur-xl px-4 py-1.5 flex items-center justify-between gap-2">
            {mobilePane === 'tabs' ? (
              <button
                type="button"
                onClick={() => setMobilePane('stage')}
                className="w-full py-1 rounded-full bg-white/10 text-xs font-mono font-semibold text-white flex items-center justify-center gap-1.5"
              >
                <ChevronDown className="w-4 h-4" />
                Back to Player
              </button>
            ) : (
              <div className="w-full flex items-center justify-around gap-1">
                {PANEL_TABS.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setNowPlayingTab(tab.id);
                      setMobilePane('tabs');
                    }}
                    className="flex-1 py-1 rounded-full text-[11px] font-mono tracking-wider text-white/75 hover:text-white hover:bg-white/[0.08] flex items-center justify-center gap-1"
                  >
                    <ChevronUp className="w-3.5 h-3.5 text-[#02c9d3]" />
                    <span>{tab.label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </motion.section>
      )}
    </AnimatePresence>
  );
};
