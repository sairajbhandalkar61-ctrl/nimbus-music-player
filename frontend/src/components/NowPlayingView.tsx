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
import { usePlayerStore } from '../store/usePlayerStore';
import { unifiedPlaybackController } from '../audio/UnifiedPlaybackController';
import { isTrackOfflineDownloadable } from '../lib/offlineCache';
import { NowPlayingMode, NowPlayingTab, Track } from '../types';
import { useTrackPalette } from '../utils/colorExtract';
import { SongArtwork } from './SongArtwork';
import { ArtworkStage } from './ArtworkStage';
import { DiscPlayer } from './DiscPlayer';
import { VisualizerCanvas } from './VisualizerCanvas';
import { WaveformScrubber } from './WaveformScrubber';
import { KaraokeLyrics } from './KaraokeLyrics';
import { HeartBurstButton } from './HeartBurstButton';
import { PlayingEqualizer } from './PlayingEqualizer';
import { SourceBadge } from './SourceBadge';

const STAGE_MODES: Array<{ id: NowPlayingMode; label: string; shortLabel: string; icon: React.ReactNode }> = [
  { id: 'artwork', label: 'Artwork', shortLabel: 'Art', icon: <ImageIcon className="w-3.5 h-3.5" /> },
  { id: 'vinyl', label: 'Vinyl + Radial', shortLabel: 'Vinyl', icon: <Disc className="w-3.5 h-3.5" /> },
  { id: 'spectrum', label: 'Spectrum', shortLabel: 'Wave', icon: <Activity className="w-3.5 h-3.5" /> },
  { id: 'video', label: 'Mini Video', shortLabel: 'Video', icon: <Video className="w-3.5 h-3.5" /> },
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
    openContextMenu,
    setEqOpen,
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
      openContextMenu: s.openContextMenu,
      setEqOpen: s.setEqOpen,
    }))
  );

  const [mobilePane, setMobilePane] = useState<'stage' | 'tabs'>('stage');
  const ytStageSlotRef = useRef<HTMLDivElement>(null);
  const dragControls = useDragControls();
  const palette = useTrackPalette(currentTrack);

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

  // Attach official YouTube IFrame into stage slot when Mini Video mode is open
  useEffect(() => {
    if (isNowPlayingOpen && nowPlayingMode === 'video' && isYoutubeTrack && ytStageSlotRef.current) {
      unifiedPlaybackController.youtubeAdapter.attachContainer(ytStageSlotRef.current);
    }
  }, [isNowPlayingOpen, nowPlayingMode, isYoutubeTrack, currentTrack?.id]);

  const primaryRgb = palette.primary.map((c) => Math.round(c * 255)).join(',');
  const accentRgb = palette.accent.map((c) => Math.round(c * 255)).join(',');
  const titleWords = (currentTrack?.name || 'No Track Selected').split(' ');

  return (
    <AnimatePresence>
      {isNowPlayingOpen && (
        <motion.section
          key="now-playing-overlay"
          initial={{ y: '100%' }}
          animate={{ y: 0 }}
          exit={{ y: '100%' }}
          transition={{ type: 'spring', damping: 30, stiffness: 300 }}
          drag="y"
          dragListener={false}
          dragControls={dragControls}
          dragConstraints={{ top: 0 }}
          dragElastic={{ top: 0, bottom: 0.38 }}
          onDragEnd={(_, info) => {
            if (info.offset.y > 120 || info.velocity.y > 460) {
              setNowPlayingOpen(false);
            }
          }}
          className="fixed inset-0 z-50 bg-[#08080a]/92 backdrop-blur-3xl flex flex-col overflow-hidden text-white select-none"
        >
          {/* Dynamic Cover-Art Color-Matched Ambient Glow */}
          <div
            className="pointer-events-none fixed inset-0 transition-all duration-[900ms]"
            style={{
              background: `radial-gradient(ellipse at 25% 32%, rgba(${primaryRgb}, 0.24), transparent 56%), radial-gradient(ellipse at 78% 72%, rgba(${accentRgb}, 0.22), transparent 56%)`,
            }}
          />

          {/* Top Drag Handle + Header Bar */}
          <div
            onPointerDown={(e) => dragControls.start(e)}
            className="relative z-10 pt-2 pb-1 flex justify-center cursor-grab active:cursor-grabbing touch-none sm:hidden"
          >
            <div className="w-10 h-1 rounded-full bg-white/25" />
          </div>

          <header className="relative z-10 flex items-center justify-between gap-2 px-4 sm:px-8 pt-2 sm:pt-4 pb-3 border-b border-white/[0.06]">
            <motion.button
              whileTap={{ scale: 0.88 }}
              onClick={() => setNowPlayingOpen(false)}
              title="Minimize Now Playing (Esc)"
              className="p-2 rounded-full bg-white/[0.06] hover:bg-white/15 border border-white/10 text-zinc-200 transition-colors"
            >
              <ChevronDown className="w-5 h-5" />
            </motion.button>

            {/* Visual Stage Mode Switcher */}
            <div className="flex items-center gap-0.5 sm:gap-1 p-1 rounded-full bg-white/[0.06] border border-white/10">
              {STAGE_MODES.map((m) => {
                const active = nowPlayingMode === m.id;
                return (
                  <button
                    key={m.id}
                    onClick={() => {
                      setNowPlayingMode(m.id);
                      setMobilePane('stage');
                    }}
                    className={`relative px-2 sm:px-3.5 py-1.5 rounded-full text-[11px] font-medium flex items-center gap-1 sm:gap-1.5 whitespace-nowrap transition-colors ${
                      active ? 'text-white' : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="npModePill"
                        className="absolute inset-0 rounded-full bg-gradient-to-r from-[#fa405e] to-[#8b5cf6] shadow-md -z-10"
                        transition={{ type: 'spring', stiffness: 360, damping: 28 }}
                      />
                    )}
                    {m.icon}
                    <span className="sm:hidden">{m.shortLabel}</span>
                    <span className="hidden sm:inline">{m.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Top-Right Studio Actions */}
            <div className="flex items-center gap-1.5">
              {currentTrack && !isLive && isDownloadable && (
                <motion.button
                  whileTap={{ scale: 0.88 }}
                  onClick={() => {
                    if (isDownloading) return;
                    if (isOffline) {
                      void removeOfflineDownload(currentTrack.id);
                    } else {
                      void downloadTrackOffline(currentTrack);
                    }
                  }}
                  title={
                    isDownloading
                      ? `Downloading ${downloadPct}%`
                      : isOffline
                        ? 'Downloaded Offline (Click to remove)'
                        : 'Download for Offline'
                  }
                  className={`px-2.5 py-2 rounded-full border transition-colors flex items-center gap-1 ${
                    isOffline
                      ? 'bg-emerald-500/20 border-emerald-500/35 text-emerald-300'
                      : 'bg-white/[0.06] border-white/10 text-zinc-300 hover:text-white hover:bg-white/15'
                  }`}
                >
                  {isDownloading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-[#fa405e]" />
                      {downloadPct > 0 && <span className="text-[10px] font-mono">{downloadPct}%</span>}
                    </>
                  ) : isOffline ? (
                    <CheckCircle2 className="w-4 h-4" />
                  ) : (
                    <Download className="w-4 h-4" />
                  )}
                </motion.button>
              )}

              {currentTrack && (
                <motion.button
                  whileTap={{ scale: 0.88 }}
                  onClick={() => openAudioDna(currentTrack)}
                  title="Audio DNA Breakdown"
                  className="hidden sm:flex p-2 rounded-full bg-white/[0.06] hover:bg-white/15 border border-white/10 text-zinc-300 hover:text-white transition-colors"
                >
                  <Sparkles className="w-4 h-4 text-[#fa405e]" />
                </motion.button>
              )}

              <motion.button
                whileTap={{ scale: 0.88 }}
                onClick={() => setEqOpen(true)}
                title="Equalizer & Audio Studio"
                className="p-2 rounded-full bg-white/[0.06] hover:bg-white/15 border border-white/10 text-zinc-300 hover:text-white transition-colors"
              >
                <SlidersHorizontal className="w-4 h-4" />
              </motion.button>

              {currentTrack && (
                <motion.button
                  whileTap={{ scale: 0.88 }}
                  onClick={(e) =>
                    openContextMenu({ track: currentTrack, x: e.clientX, y: e.clientY })
                  }
                  title="Track Actions"
                  className="p-2 rounded-full bg-white/[0.06] hover:bg-white/15 border border-white/10 text-zinc-300 hover:text-white transition-colors"
                >
                  <MoreHorizontal className="w-4 h-4" />
                </motion.button>
              )}
            </div>
          </header>

          {/* Main Split-Screen Body */}
          <div className="relative z-10 flex-1 min-h-0 px-4 sm:px-8 pt-3 pb-2 sm:py-6 grid grid-cols-1 lg:grid-cols-12 gap-6 overflow-hidden">
            {/* LEFT COLUMN: Stage + Kinetic Metadata + Waveform + Transport */}
            <div
              className={`lg:col-span-6 xl:col-span-7 flex flex-col items-center justify-center min-h-0 overflow-y-auto no-scrollbar ${
                mobilePane === 'stage' ? 'flex' : 'hidden lg:flex'
              }`}
            >
              {/* Visual Display Stage */}
              <div className="w-full flex flex-col items-center justify-center min-h-[250px] sm:min-h-[330px] relative">
                {nowPlayingMode === 'video' ? (
                  <div className="w-full max-w-lg rounded-3xl overflow-hidden border border-white/15 bg-black/80 shadow-2xl">
                    {isYoutubeTrack ? (
                      <div
                        id="nimbus-yt-stage-slot"
                        ref={ytStageSlotRef}
                        className="w-full aspect-video bg-black"
                      />
                    ) : (
                      <div className="w-full aspect-video flex flex-col items-center justify-center p-6 text-center space-y-2.5 bg-gradient-to-br from-zinc-900 to-black">
                        <Video className="w-9 h-9 text-red-400 opacity-90" />
                        <div className="text-sm font-display font-bold text-white">
                          Mini Video Stage (Official YouTube IFrame)
                        </div>
                        <p className="text-xs text-zinc-400 max-w-xs">
                          Switch to a YouTube Music search result to stream official video &amp; audio directly in this frame.
                        </p>
                      </div>
                    )}
                  </div>
                ) : nowPlayingMode === 'vinyl' ? (
                  <DiscPlayer compact />
                ) : nowPlayingMode === 'spectrum' ? (
                  <div className="w-full max-w-lg flex flex-col items-center">
                    <AnimatePresence mode="wait">
                      <motion.div
                        key={currentTrack?.id || 'empty-spec'}
                        initial={{ opacity: 0, x: skipDirection * 32, scale: 0.94 }}
                        animate={{ opacity: 1, x: 0, scale: isPlaying ? 1.0 : 0.92 }}
                        exit={{ opacity: 0, x: -skipDirection * 32, scale: 0.94 }}
                        transition={{ type: 'spring', stiffness: 280, damping: 25 }}
                        onClick={() => void togglePlay()}
                        className="relative w-44 h-44 sm:w-52 sm:h-52 rounded-3xl overflow-hidden border border-white/15 shadow-[0_24px_60px_rgba(0,0,0,0.85)] cursor-pointer mb-2"
                      >
                        <SongArtwork track={currentTrack} className="w-full h-full object-cover" />
                      </motion.div>
                    </AnimatePresence>
                    <VisualizerCanvas mode="spectrum" />
                  </div>
                ) : (
                  <ArtworkStage
                    track={currentTrack}
                    isPlaying={isPlaying}
                    skipDirection={skipDirection}
                    layoutId="active-artwork"
                    onTogglePlay={() => void togglePlay()}
                    onNext={() => void next(false)}
                    onPrev={prev}
                  />
                )}
              </div>

              {/* Track Metadata + Like */}
              <div className="w-full max-w-lg mt-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <AnimatePresence mode="wait">
                      <motion.h2
                        key={currentTrack?.id || 'title-empty'}
                        initial="hidden"
                        animate="show"
                        exit="exit"
                        variants={{
                          hidden: {},
                          show: { transition: { staggerChildren: 0.03 } },
                          exit: { opacity: 0, y: -6, transition: { duration: 0.14 } },
                        }}
                        className="font-display text-2xl sm:text-3xl font-bold text-white leading-tight break-words"
                      >
                        {titleWords.map((word, idx) => (
                          <motion.span
                            key={`${word}-${idx}`}
                            variants={{
                              hidden: { opacity: 0, y: 10 },
                              show: { opacity: 1, y: 0 },
                            }}
                            className="inline-block mr-[0.26em]"
                          >
                            {word}
                          </motion.span>
                        ))}
                      </motion.h2>
                    </AnimatePresence>

                    <div className="flex items-center flex-wrap gap-2 mt-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          if (!primaryArtist) return;
                          setNowPlayingOpen(false);
                          openArtist(primaryArtist);
                        }}
                        className="text-sm sm:text-base text-zinc-300 hover:text-white hover:underline truncate max-w-xs"
                      >
                        {currentTrack?.artists || 'Discover Nimbus'}
                      </button>

                      {currentTrack && <SourceBadge track={currentTrack} size="sm" />}

                      {currentTrack?.tempo ? (
                        <button
                          onClick={() => openAudioDna(currentTrack)}
                          className="px-2 py-0.5 rounded-full bg-white/[0.06] hover:bg-white/10 border border-white/10 text-[10px] font-mono text-zinc-300"
                        >
                          {Math.round(currentTrack.tempo)} BPM • DNA
                        </button>
                      ) : null}
                    </div>
                  </div>

                  {currentTrack && (
                    <HeartBurstButton
                      liked={isLiked}
                      onToggle={() => toggleLike(currentTrack)}
                      iconClassName="w-5 h-5"
                    />
                  )}
                </div>

                {/* Interactive Waveform Scrubber */}
                <div className="mt-4">
                  <WaveformScrubber
                    track={currentTrack}
                    duration={duration}
                    isPlaying={isPlaying}
                    isSynthesizing={isSynthesizing}
                    isLive={isLive}
                    onSeek={seek}
                  />
                </div>

                {/* Tactile Transport Row */}
                <div className="flex items-center justify-between mt-3">
                  <motion.button
                    whileTap={{ scale: 0.88 }}
                    onClick={cycleShuffleMode}
                    title={`Shuffle Mode: ${shuffleMode}`}
                    className={`relative p-2.5 rounded-full transition-colors ${
                      shuffleMode === 'smart'
                        ? 'text-[#fa405e] bg-[#fa405e]/15'
                        : shuffleMode === 'shuffle'
                          ? 'text-white bg-white/10'
                          : 'text-zinc-400 hover:text-white hover:bg-white/10'
                    }`}
                  >
                    <Shuffle className="w-5 h-5" />
                    {shuffleMode === 'smart' && (
                      <Sparkles className="w-3 h-3 text-[#8b5cf6] smart-sparkle absolute top-1 right-1" />
                    )}
                  </motion.button>

                  <div className="flex items-center gap-4 sm:gap-6">
                    <motion.button
                      whileTap={{ scale: 0.88 }}
                      onClick={prev}
                      className="p-2.5 rounded-full text-zinc-200 hover:text-white hover:bg-white/10 transition-colors"
                    >
                      <SkipBack className="w-6 h-6 fill-current" />
                    </motion.button>

                    <motion.button
                      whileTap={{ scale: 0.88 }}
                      onClick={() => void togglePlay()}
                      className="w-16 h-16 rounded-full bg-gradient-to-tr from-[#fa405e] to-[#8b5cf6] text-white flex items-center justify-center shadow-[0_0_36px_rgba(250,64,94,0.45)] hover:brightness-110 transition-all"
                    >
                      <AnimatePresence mode="wait" initial={false}>
                        {isBuffering ? (
                          <motion.span
                            key="np-buffering"
                            initial={{ opacity: 0, scale: 0.7 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.7 }}
                            transition={{ duration: 0.14 }}
                          >
                            <Loader2 className="w-7 h-7 animate-spin text-white" />
                          </motion.span>
                        ) : isPlaying ? (
                          <motion.span
                            key="np-pause"
                            initial={{ opacity: 0, scale: 0.7 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.7 }}
                            transition={{ duration: 0.14 }}
                          >
                            <Pause className="w-7 h-7 fill-white" />
                          </motion.span>
                        ) : (
                          <motion.span
                            key="np-play"
                            initial={{ opacity: 0, scale: 0.7 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.7 }}
                            transition={{ duration: 0.14 }}
                          >
                            <Play className="w-7 h-7 fill-white ml-1" />
                          </motion.span>
                        )}
                      </AnimatePresence>
                    </motion.button>

                    <motion.button
                      whileTap={{ scale: 0.88 }}
                      onClick={() => void next(false)}
                      className="p-2.5 rounded-full text-zinc-200 hover:text-white hover:bg-white/10 transition-colors"
                    >
                      <SkipForward className="w-6 h-6 fill-current" />
                    </motion.button>
                  </div>

                  <motion.button
                    whileTap={{ scale: 0.88 }}
                    onClick={cycleRepeatMode}
                    title={`Repeat: ${repeatMode}`}
                    className={`p-2.5 rounded-full transition-colors ${
                      repeatMode !== 'off'
                        ? 'text-[#fa405e] bg-[#fa405e]/15'
                        : 'text-zinc-400 hover:text-white hover:bg-white/10'
                    }`}
                  >
                    {repeatMode === 'one' ? (
                      <Repeat1 className="w-5 h-5" />
                    ) : (
                      <Repeat className="w-5 h-5" />
                    )}
                  </motion.button>
                </div>
              </div>
            </div>

            {/* RIGHT COLUMN: Split-Screen Tabs (UP NEXT | LYRICS | RELATED) */}
            <aside
              className={`lg:col-span-6 xl:col-span-5 flex flex-col min-h-0 rounded-3xl bg-white/[0.03] border border-white/[0.08] overflow-hidden backdrop-blur-xl ${
                mobilePane === 'tabs' ? 'flex' : 'hidden lg:flex'
              }`}
            >
              {/* Tab Strip */}
              <div className="flex items-center border-b border-white/[0.08] px-4 pt-3">
                {PANEL_TABS.map((tab) => {
                  const active = nowPlayingTab === tab.id;
                  const count =
                    tab.id === 'up_next'
                      ? queue.length
                      : tab.id === 'related'
                        ? recommendations.length
                        : null;
                  return (
                    <button
                      key={tab.id}
                      onClick={() => setNowPlayingTab(tab.id)}
                      className={`relative flex-1 pb-3 text-xs font-mono tracking-wider transition-colors flex items-center justify-center gap-1.5 ${
                        active ? 'text-white font-bold' : 'text-zinc-500 hover:text-zinc-200'
                      }`}
                    >
                      <span>{tab.label}</span>
                      {count !== null && count > 0 && (
                        <span className="px-1.5 py-0.2 rounded-full bg-white/10 text-[10px]">
                          {count}
                        </span>
                      )}
                      {active && (
                        <motion.span
                          layoutId="npPanelTabLine"
                          className="absolute bottom-0 left-3 right-3 h-0.5 rounded-full bg-gradient-to-r from-[#fa405e] to-[#8b5cf6]"
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Tab Content Body */}
              <div className="flex-1 min-h-0 overflow-hidden flex flex-col">
                {/* TAB 1: UP NEXT */}
                {nowPlayingTab === 'up_next' && (
                  <div className="flex-1 min-h-0 flex flex-col">
                    <div className="flex items-center justify-between gap-2 px-4 py-2.5 border-b border-white/[0.06] text-xs">
                      <div className="flex items-center gap-2">
                        {currentTrack && (
                          <button
                            onClick={() => void startSongRadio(currentTrack)}
                            className="px-2.5 py-1 rounded-full bg-[#fa405e]/15 hover:bg-[#fa405e]/25 border border-[#fa405e]/30 text-[#fa405e] font-medium flex items-center gap-1 transition-colors"
                          >
                            <Radio className="w-3 h-3" />
                            Song Radio
                          </button>
                        )}
                        <button
                          onClick={toggleAutoPlayRadio}
                          className={`px-2.5 py-1 rounded-full border font-medium transition-colors ${
                            autoPlayRadio
                              ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                              : 'bg-white/5 border-white/10 text-zinc-400'
                          }`}
                        >
                          Autoplay {autoPlayRadio ? 'ON' : 'OFF'}
                        </button>
                      </div>

                      {queue.length > 0 && (
                        <button
                          onClick={clearQueue}
                          className="text-zinc-400 hover:text-rose-400 flex items-center gap-1 text-[11px]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Clear
                        </button>
                      )}
                    </div>

                    <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
                      {currentTrack && (
                        <div className="flex items-center gap-3 p-2.5 rounded-2xl bg-[#fa405e]/10 border border-[#fa405e]/25 mb-2">
                          <div className="relative w-10 h-10 rounded-lg overflow-hidden shrink-0">
                            <SongArtwork track={currentTrack} className="w-full h-full object-cover" />
                            <div className="absolute inset-0 bg-black/45 flex items-center justify-center">
                              <PlayingEqualizer isPlaying={isPlaying} />
                            </div>
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-[10px] font-mono uppercase text-[#fa405e] font-bold">
                              Now Playing
                            </p>
                            <p className="text-xs font-semibold text-white truncate">
                              {currentTrack.name}
                            </p>
                            <p className="text-[11px] text-zinc-400 truncate">{currentTrack.artists}</p>
                          </div>
                        </div>
                      )}

                      {queue.length === 0 ? (
                        <div className="py-12 text-center text-zinc-500 px-4">
                          <ListMusic className="w-8 h-8 mx-auto mb-2 opacity-40" />
                          <p className="text-sm text-zinc-300 font-medium">Queue is empty</p>
                          <p className="text-xs text-zinc-500 mt-1">
                            Add songs via ••• or start Song Radio for infinite listening.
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
                              openContextMenu({ track, x: e.clientX, y: e.clientY });
                            }}
                            className="group flex items-center gap-2.5 p-2 rounded-xl hover:bg-white/[0.06] transition-colors cursor-pointer"
                          >
                            <div className="w-9 h-9 rounded-lg overflow-hidden shrink-0 bg-zinc-900">
                              <SongArtwork track={track} className="w-full h-full object-cover" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <p className="text-xs font-semibold text-zinc-100 truncate">
                                  {track.name}
                                </p>
                                {track.isRecommended && (
                                  <span className="px-1.5 py-0.2 rounded-full bg-[#8b5cf6]/20 border border-[#8b5cf6]/40 text-[#c4b5fd] text-[9px] font-mono shrink-0">
                                    ✨ Recommended
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-zinc-400 truncate">{track.artists}</p>
                            </div>
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className="flex items-center gap-0.5 opacity-80 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity"
                            >
                              {idx > 0 && (
                                <button
                                  onClick={() => moveQueueItem(idx, idx - 1)}
                                  title="Move Up"
                                  className="p-1 text-zinc-400 hover:text-white"
                                >
                                  <ArrowUp className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {idx < queue.length - 1 && (
                                <button
                                  onClick={() => moveQueueItem(idx, idx + 1)}
                                  title="Move Down"
                                  className="p-1 text-zinc-400 hover:text-white"
                                >
                                  <ArrowDown className="w-3.5 h-3.5" />
                                </button>
                              )}
                              <button
                                onClick={() => removeFromQueue(idx)}
                                title="Remove"
                                className="p-1 text-zinc-500 hover:text-rose-400"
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

                {/* TAB 2: KARAOKE LYRICS */}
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

                {/* TAB 3: RELATED */}
                {nowPlayingTab === 'related' && (
                  <div className="flex-1 overflow-y-auto p-3 space-y-2">
                    {isLoadingRecs ? (
                      <div className="space-y-2.5 p-2">
                        {Array.from({ length: 6 }).map((_, i) => (
                          <div
                            key={i}
                            className="h-14 rounded-2xl bg-white/[0.04] animate-pulse"
                          />
                        ))}
                      </div>
                    ) : recommendations.length === 0 ? (
                      <div className="py-12 text-center text-zinc-500 px-4">
                        <Sparkles className="w-8 h-8 mx-auto mb-2 opacity-40" />
                        <p className="text-sm text-zinc-300">No acoustic neighbors loaded</p>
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
                              openContextMenu({ track: rec, x: e.clientX, y: e.clientY });
                            }}
                            className="group p-2.5 rounded-2xl bg-white/[0.03] hover:bg-white/[0.07] border border-white/[0.06] cursor-pointer transition-colors"
                          >
                            <div className="flex items-center gap-3">
                              <div className="w-11 h-11 rounded-xl overflow-hidden shrink-0 bg-zinc-900">
                                <SongArtwork track={rec} className="w-full h-full object-cover" />
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-2">
                                  <p className="text-xs font-semibold text-white truncate">
                                    {rec.name}
                                  </p>
                                  <span className="px-1.5 py-0.5 rounded-full bg-[#fa405e]/15 text-[#fa405e] text-[10px] font-mono font-bold shrink-0">
                                    {matchPct}% Match
                                  </span>
                                </div>
                                <p className="text-[11px] text-zinc-400 truncate">{rec.artists}</p>

                                <div className="grid grid-cols-3 gap-2 mt-1.5">
                                  <div>
                                    <div className="h-1 rounded-full bg-white/10 overflow-hidden">
                                      <div
                                        className="h-full bg-gradient-to-r from-[#fa405e] to-rose-300"
                                        style={{ width: `${Math.round((rec.energy ?? 0.5) * 100)}%` }}
                                      />
                                    </div>
                                    <span className="text-[9px] font-mono text-zinc-500">ENG</span>
                                  </div>
                                  <div>
                                    <div className="h-1 rounded-full bg-white/10 overflow-hidden">
                                      <div
                                        className="h-full bg-gradient-to-r from-[#8b5cf6] to-sky-300"
                                        style={{ width: `${Math.round((rec.valence ?? 0.5) * 100)}%` }}
                                      />
                                    </div>
                                    <span className="text-[9px] font-mono text-zinc-500">VAL</span>
                                  </div>
                                  <div className="flex items-center justify-end gap-1">
                                    <span className="text-[9px] font-mono text-zinc-400">
                                      {Math.round(rec.tempo || 120)} BPM
                                    </span>
                                  </div>
                                </div>
                              </div>

                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  addToQueue(rec);
                                }}
                                title="Add to Queue"
                                className="px-2 py-1 rounded-lg bg-white/[0.06] hover:bg-white/15 text-[10px] font-mono text-zinc-200 shrink-0"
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

          {/* Mobile Bottom Sheet Tab Handle (UP NEXT | LYRICS | RELATED) */}
          <div className="relative z-20 lg:hidden border-t border-white/[0.08] bg-[#0b0b10]/90 backdrop-blur-xl px-4 py-2 flex items-center justify-between gap-2">
            {mobilePane === 'tabs' ? (
              <button
                onClick={() => setMobilePane('stage')}
                className="w-full py-1.5 rounded-full bg-white/10 text-xs font-mono font-semibold text-white flex items-center justify-center gap-1.5"
              >
                <ChevronDown className="w-4 h-4" />
                Back to Player Stage
              </button>
            ) : (
              <div className="w-full flex items-center justify-around gap-1">
                {PANEL_TABS.map((tab) => (
                  <button
                    key={tab.id}
                    onClick={() => {
                      setNowPlayingTab(tab.id);
                      setMobilePane('tabs');
                    }}
                    className="flex-1 py-1.5 rounded-full text-[11px] font-mono tracking-wider text-zinc-300 hover:text-white hover:bg-white/[0.06] flex items-center justify-center gap-1"
                  >
                    <ChevronUp className="w-3.5 h-3.5 text-[#fa405e]" />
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
