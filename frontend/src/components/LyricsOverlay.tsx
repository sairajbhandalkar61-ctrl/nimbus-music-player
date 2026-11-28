import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Sparkles, Play, Pause, SkipBack, SkipForward } from 'lucide-react';
import { usePlayerStore } from '../store/usePlayerStore';
import { SongArtwork } from './SongArtwork';
import { KaraokeLyrics } from './KaraokeLyrics';

export const LyricsOverlay: React.FC = () => {
  const {
    isLyricsOpen,
    setLyricsOpen,
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    seek,
    togglePlay,
    next,
    prev,
  } = usePlayerStore();

  const formatTimestamp = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  return (
    <AnimatePresence>
      {isLyricsOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
          className="fixed inset-0 z-50 flex flex-col bg-[#08080a]/75 backdrop-blur-xl select-none overflow-hidden"
        >
          {/* Top Bar */}
          <div className="max-w-4xl w-full mx-auto px-4 sm:px-8 pt-5 pb-4 flex items-center justify-between gap-3 border-b border-white/10">
            <div className="flex items-center gap-3 min-w-0">
              {currentTrack && (
                <div className="w-11 h-11 rounded-xl overflow-hidden flex-shrink-0 border border-white/15 shadow-lg">
                  <SongArtwork track={currentTrack} className="w-full h-full" showVinylEffect={false} />
                </div>
              )}
              <div className="min-w-0">
                <h3 className="font-display text-base sm:text-lg font-extrabold text-white truncate">
                  {currentTrack?.name || 'Lyrics'}
                </h3>
                <p className="text-xs text-zinc-400 truncate">{currentTrack?.artists}</p>
              </div>
            </div>

            <button
              onClick={() => setLyricsOpen(false)}
              className="p-2 rounded-full bg-white/[0.08] hover:bg-white/[0.15] border border-white/10 text-zinc-200 transition-colors"
              title="Close Lyrics"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Shared Centered Karaoke Lyrics Stage */}
          <div className="flex-1 min-h-0 max-w-3xl w-full mx-auto flex flex-col">
            <KaraokeLyrics
              track={currentTrack}
              currentTime={currentTime}
              isPlaying={isPlaying}
              active={isLyricsOpen}
              centered
              onSeekAndPlay={(time) => {
                seek(time);
                if (!isPlaying) void togglePlay();
              }}
            />
          </div>

          {/* Bottom Mini Transport Pill */}
          <div className="pb-5 pt-3 px-4 flex justify-center">
            <div className="px-5 py-2.5 rounded-full glass-panel flex items-center gap-4 shadow-2xl">
              <Sparkles className="w-3.5 h-3.5 text-[#fa405e] hidden sm:block" />
              <span className="text-[11px] font-mono text-zinc-400">
                {formatTimestamp(currentTime)} / {formatTimestamp(duration)}
              </span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => void prev()}
                  className="p-1.5 text-zinc-300 hover:text-white transition-colors"
                >
                  <SkipBack className="w-4 h-4" />
                </button>
                <button
                  onClick={() => void togglePlay()}
                  className="w-9 h-9 rounded-full bg-white text-zinc-950 flex items-center justify-center shadow"
                >
                  {isPlaying ? (
                    <Pause className="w-4 h-4 fill-zinc-950" />
                  ) : (
                    <Play className="w-4 h-4 fill-zinc-950 ml-0.5" />
                  )}
                </button>
                <button
                  onClick={() => void next(false)}
                  className="p-1.5 text-zinc-300 hover:text-white transition-colors"
                >
                  <SkipForward className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
