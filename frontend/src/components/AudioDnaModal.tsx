import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Activity, Disc3 } from 'lucide-react';
import { usePlayerStore } from '../store/usePlayerStore';
import { SongArtwork } from './SongArtwork';

const PITCHES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

export const AudioDnaModal: React.FC = () => {
  const { audioDnaTrack, openAudioDna, startSongRadio } = usePlayerStore();

  const features = audioDnaTrack
    ? [
        { label: 'Energy', val: audioDnaTrack.energy ?? 0.5, color: 'from-[#fa405e] to-amber-500' },
        { label: 'Valence (Mood)', val: audioDnaTrack.valence ?? 0.5, color: 'from-amber-400 to-[#8b5cf6]' },
        { label: 'Danceability', val: audioDnaTrack.danceability ?? 0.5, color: 'from-[#8b5cf6] to-cyan-400' },
        { label: 'Acousticness', val: audioDnaTrack.acousticness ?? 0.3, color: 'from-emerald-400 to-teal-500' },
      ]
    : [];

  return (
    <AnimatePresence>
      {audioDnaTrack && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => openAudioDna(null)}
          className="fixed inset-0 z-[75] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md select-none"
        >
          <motion.div
            initial={{ scale: 0.94, y: 12 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.94, y: 12 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md glass-dark rounded-3xl border border-white/10 p-5 sm:p-6 shadow-2xl space-y-5"
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4 text-[#fa405e]" />
                <h3 className="font-display text-base font-extrabold text-white">Acoustic Audio DNA</h3>
              </div>
              <button
                onClick={() => openAudioDna(null)}
                className="p-1.5 rounded-full text-zinc-400 hover:text-white hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-3.5">
              <div className="w-14 h-14 rounded-2xl overflow-hidden flex-shrink-0 border border-white/10">
                <SongArtwork track={audioDnaTrack} className="w-full h-full" showVinylEffect={false} />
              </div>
              <div className="min-w-0">
                <h4 className="font-display text-lg font-bold text-white truncate">
                  {audioDnaTrack.name || audioDnaTrack.title}
                </h4>
                <p className="text-xs text-zinc-400 truncate">{audioDnaTrack.artists || audioDnaTrack.artist}</p>
                <div className="flex flex-wrap gap-1.5 mt-1.5 text-[10px] font-mono text-zinc-300">
                  <span className="px-2 py-0.5 rounded-full bg-white/10">
                    {Math.round(audioDnaTrack.tempo || 120)} BPM
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-white/10">
                    {PITCHES[(audioDnaTrack.key || 0) % 12]} {audioDnaTrack.mode === 1 ? 'Maj' : 'Min'}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-white/10 capitalize">
                    {audioDnaTrack.genre || audioDnaTrack.mood}
                  </span>
                </div>
              </div>
            </div>

            <div className="space-y-3">
              {features.map((f) => {
                const pct = Math.round(Math.max(0, Math.min(1, f.val)) * 100);
                return (
                  <div key={f.label} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-zinc-300">{f.label}</span>
                      <span className="font-mono text-white font-semibold">{pct}%</span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden">
                      <div
                        className={`h-full rounded-full bg-gradient-to-r ${f.color}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <button
              onClick={() => {
                const t = audioDnaTrack;
                openAudioDna(null);
                void startSongRadio(t);
              }}
              className="w-full py-2.5 rounded-full bg-gradient-to-r from-[#fa405e] to-[#8b5cf6] text-white text-xs font-bold flex items-center justify-center gap-2 shadow-lg shadow-[#fa405e]/20"
            >
              <Disc3 className="w-4 h-4" />
              <span>Start KNN Song Radio from this DNA</span>
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
