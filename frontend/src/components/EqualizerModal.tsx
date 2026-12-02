import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Sliders, RotateCcw, Waves, Gauge, Volume2, ShieldAlert, Zap, Wifi } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { EQ_PRESETS, usePlayerStore } from '../store/usePlayerStore';
import { EQ_LABELS } from '../audio/audioEngine';
import { unifiedPlaybackController } from '../audio/UnifiedPlaybackController';
import { AudioQualityMode, CrossfadeDuration, EqPresetId, PerformanceMode, PlaybackSpeed } from '../types';

const PRESET_KEYS: Exclude<EqPresetId, 'custom'>[] = [
  'flat',
  'bass_boost',
  'vocal',
  'lofi',
  'electronic',
  'late_night',
];

const CROSSFADE_OPTIONS: CrossfadeDuration[] = [0, 2, 4, 6];
const SPEED_OPTIONS: PlaybackSpeed[] = [0.75, 1, 1.25, 1.5];
const PERF_MODES: Array<{ id: PerformanceMode; label: string; desc: string }> = [
  { id: 'ultra', label: 'Ultra 120Hz', desc: 'Max refresh & DPR' },
  { id: 'balanced', label: 'Balanced 60Hz', desc: 'Smooth default' },
  { id: 'battery', label: 'Battery Saver', desc: 'Low GPU & 30fps' },
];
const QUALITY_MODES: Array<{ id: AudioQualityMode; label: string }> = [
  { id: 'auto', label: 'Auto' },
  { id: 'high', label: 'High' },
  { id: 'medium', label: 'Medium' },
  { id: 'saver', label: 'Data Saver' },
];

export const EqualizerModal: React.FC = () => {
  const {
    isEqOpen,
    setEqOpen,
    currentTrack,
    eqPreset,
    eqBands,
    setEqPreset,
    setEqBand,
    crossfadeSeconds,
    setCrossfade,
    volumeNormalization,
    setVolumeNormalization,
    playbackSpeed,
    setPlaybackSpeed,
    performanceMode,
    setPerformanceMode,
    audioQuality,
    setAudioQuality,
  } = usePlayerStore(
    useShallow((s) => ({
      isEqOpen: s.isEqOpen,
      setEqOpen: s.setEqOpen,
      currentTrack: s.currentTrack,
      eqPreset: s.eqPreset,
      eqBands: s.eqBands,
      setEqPreset: s.setEqPreset,
      setEqBand: s.setEqBand,
      crossfadeSeconds: s.crossfadeSeconds,
      setCrossfade: s.setCrossfade,
      volumeNormalization: s.volumeNormalization,
      setVolumeNormalization: s.setVolumeNormalization,
      playbackSpeed: s.playbackSpeed,
      setPlaybackSpeed: s.setPlaybackSpeed,
      performanceMode: s.performanceMode,
      setPerformanceMode: s.setPerformanceMode,
      audioQuality: s.audioQuality,
      setAudioQuality: s.setAudioQuality,
    }))
  );

  const isAppleDrmActive =
    unifiedPlaybackController.isDrmProtectedActive() ||
    currentTrack?.source === 'apple_music' ||
    Boolean(currentTrack?.id?.startsWith('apple_'));

  const handleFaderPointer = (
    index: number,
    e: React.MouseEvent<HTMLDivElement> | React.TouchEvent<HTMLDivElement>
  ) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const clientY = 'touches' in e ? e.touches[0]?.clientY : e.clientY;
    if (clientY === undefined) return;
    const ratio = 1 - Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
    const db = Math.round((ratio * 24 - 12) * 2) / 2;
    setEqBand(index, db);
  };

  return (
    <AnimatePresence>
      {isEqOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md select-none"
          onClick={() => setEqOpen(false)}
        >
          <motion.div
            initial={{ scale: 0.95, y: 12 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.95, y: 12 }}
            transition={{ duration: 0.2 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg glass-dark rounded-3xl border border-white/10 shadow-2xl p-5 sm:p-6 max-h-[90vh] overflow-y-auto"
          >
            {/* Header */}
            <div className="flex items-center justify-between pb-4 border-b border-white/10">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-[#fa405e] to-[#8b5cf6] flex items-center justify-center">
                  <Sliders className="w-4 h-4 text-white" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-display font-extrabold text-white tracking-wide">
                    5-Band EQ & Audio Studio
                  </h3>
                  <p className="text-[11px] font-mono text-zinc-400">
                    {eqPreset === 'custom' ? 'Custom Curve' : EQ_PRESETS[eqPreset].label} • {playbackSpeed}x • {volumeNormalization ? 'Normalized' : 'Dynamic'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => setEqPreset('flat')}
                  className="p-1.5 rounded-full text-zinc-400 hover:text-white hover:bg-white/10 transition-colors"
                  title="Reset EQ to Flat"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setEqOpen(false)}
                  className="p-1.5 rounded-full text-zinc-400 hover:text-white hover:bg-white/10 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* DRM Notice for Protected Streams (Apple MusicKit) */}
            {isAppleDrmActive && (
              <div className="mt-4 p-3 rounded-2xl bg-amber-500/15 border border-amber-400/35 text-xs text-amber-200 flex items-start gap-2.5">
                <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold text-white">DRM Protected Stream Active:</span>{' '}
                  Apple Music tracks play natively via Apple MusicKit and bypass browser Web Audio EQ, compressor normalization, and playback speed. Local files and open streams use full 5-band DSP.
                </div>
              </div>
            )}

            {/* Presets */}
            <div className={`py-4 ${isAppleDrmActive ? 'opacity-45 pointer-events-none' : ''}`}>
              <div className="text-[11px] font-mono uppercase tracking-wider text-zinc-400 mb-2">
                Presets
              </div>
              <div className="flex flex-wrap gap-1.5">
                {PRESET_KEYS.map((key) => {
                  const active = eqPreset === key;
                  return (
                    <button
                      key={key}
                      onClick={() => setEqPreset(key)}
                      className={`px-3 py-1.5 rounded-full text-xs font-medium transition-all ${
                        active
                          ? 'bg-gradient-to-r from-[#fa405e] to-[#8b5cf6] text-white font-semibold shadow-lg shadow-[#fa405e]/20'
                          : 'bg-white/[0.06] border border-white/10 text-zinc-300 hover:text-white hover:bg-white/10'
                      }`}
                    >
                      {EQ_PRESETS[key].label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 5 Vertical Faders (-12dB to +12dB) */}
            <div className="py-4 px-3 rounded-2xl bg-white/[0.04] border border-white/10">
              <div className="grid grid-cols-5 gap-2 sm:gap-4 items-center">
                {EQ_LABELS.map((label, idx) => {
                  const val = eqBands[idx] ?? 0;
                  const pct = ((val + 12) / 24) * 100;
                  return (
                    <div key={label} className="flex flex-col items-center gap-2">
                      <span
                        className={`text-[11px] font-mono font-semibold ${
                          val > 0 ? 'text-[#fa405e]' : val < 0 ? 'text-[#8b5cf6]' : 'text-zinc-400'
                        }`}
                      >
                        {val > 0 ? `+${val}` : val}
                      </span>

                      <div
                        className="relative w-10 h-32 flex items-center justify-center cursor-pointer touch-none"
                        onMouseDown={(e) => handleFaderPointer(idx, e)}
                        onMouseMove={(e) => {
                          if (e.buttons === 1) handleFaderPointer(idx, e);
                        }}
                        onTouchStart={(e) => handleFaderPointer(idx, e)}
                        onTouchMove={(e) => handleFaderPointer(idx, e)}
                      >
                        <div className="absolute left-2 right-2 top-1/2 h-px bg-white/20 pointer-events-none" />
                        <div className="relative w-2 h-full rounded-full bg-white/10 overflow-hidden pointer-events-none">
                          <div
                            className="absolute bottom-0 left-0 right-0 rounded-full bg-gradient-to-t from-[#8b5cf6] to-[#fa405e] transition-all duration-75"
                            style={{ height: `${pct}%` }}
                          />
                        </div>
                        <div
                          className="absolute w-4 h-4 rounded-full bg-white shadow-[0_0_12px_rgba(250,64,94,0.75)] border border-white/50 pointer-events-none transition-all duration-75"
                          style={{ bottom: `calc(${pct}% - 8px)` }}
                        />
                        <input
                          type="range"
                          aria-label={`${label} Equalizer Band`}
                          min={-12}
                          max={12}
                          step={0.5}
                          value={val}
                          onChange={(e) => setEqBand(idx, parseFloat(e.target.value))}
                          className="sr-only"
                        />
                      </div>

                      <span className="text-[11px] font-mono text-zinc-300">{label}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Smooth Crossfade */}
            <div className="pt-4 mt-4 border-t border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Waves className="w-4 h-4 text-[#8b5cf6]" />
                <div>
                  <div className="text-xs font-semibold text-white">Smooth Crossfade</div>
                  <div className="text-[10px] font-mono text-zinc-400">Gain overlap between tracks</div>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                {CROSSFADE_OPTIONS.map((sec) => {
                  const active = crossfadeSeconds === sec;
                  return (
                    <button
                      key={sec}
                      onClick={() => setCrossfade(sec)}
                      className={`px-3 py-1 rounded-full text-xs font-mono transition-all border ${
                        active
                          ? 'bg-gradient-to-r from-[#fa405e] to-[#8b5cf6] text-white border-transparent font-bold'
                          : 'bg-white/[0.06] border-white/10 text-zinc-400 hover:text-white'
                      }`}
                    >
                      {sec === 0 ? 'Off' : `${sec}s`}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Volume Normalization (DynamicsCompressorNode) */}
            <div className="pt-4 mt-3 border-t border-white/10 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Volume2 className="w-4 h-4 text-emerald-400" />
                <div>
                  <div className="text-xs font-semibold text-white">Volume Normalization</div>
                  <div className="text-[10px] font-mono text-zinc-400">
                    Steady loudness via Web Audio compressor
                  </div>
                </div>
              </div>
              <button
                onClick={() => setVolumeNormalization(!volumeNormalization)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-mono font-bold border transition-all ${
                  volumeNormalization
                    ? 'bg-emerald-500/25 border-emerald-400/50 text-emerald-300'
                    : 'bg-white/[0.06] border-white/10 text-zinc-400 hover:text-white'
                }`}
              >
                {volumeNormalization ? 'ON' : 'OFF'}
              </button>
            </div>

            {/* Playback Speed */}
            <div className="pt-4 mt-3 border-t border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Gauge className="w-4 h-4 text-cyan-400" />
                <div>
                  <div className="text-xs font-semibold text-white">Playback Speed</div>
                  <div className="text-[10px] font-mono text-zinc-400">Pitch-preserved tempo scaling</div>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                {SPEED_OPTIONS.map((rate) => {
                  const active = playbackSpeed === rate;
                  return (
                    <button
                      key={rate}
                      onClick={() => setPlaybackSpeed(rate)}
                      className={`px-3 py-1 rounded-full text-xs font-mono transition-all border ${
                        active
                          ? 'bg-white text-zinc-950 border-white font-bold'
                          : 'bg-white/[0.06] border-white/10 text-zinc-400 hover:text-white'
                      }`}
                    >
                      {rate}x
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 120Hz Display Performance Mode */}
            <div className="pt-4 mt-3 border-t border-white/10 space-y-2.5">
              <div className="flex items-center gap-2">
                <Zap className="w-4 h-4 text-[#fa405e]" />
                <div>
                  <div className="text-xs font-semibold text-white">Display Refresh &amp; Visual Engine</div>
                  <div className="text-[10px] font-mono text-zinc-400">
                    Adaptive 120Hz shader &amp; visualizer pacing
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {PERF_MODES.map((m) => {
                  const active = performanceMode === m.id;
                  return (
                    <button
                      key={m.id}
                      onClick={() => setPerformanceMode(m.id)}
                      className={`px-2.5 py-2 rounded-xl text-left transition-all border ${
                        active
                          ? 'bg-gradient-to-r from-[#fa405e]/25 to-[#8b5cf6]/25 border-[#fa405e]/55 text-white'
                          : 'bg-white/[0.04] border-white/10 text-zinc-400 hover:text-white'
                      }`}
                    >
                      <div className="text-[11px] font-bold">{m.label}</div>
                      <div className="text-[9px] font-mono opacity-80">{m.desc}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Audio Quality & Data Saver (Gaana-style) */}
            <div className="pt-4 mt-3 border-t border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Wifi className="w-4 h-4 text-emerald-400" />
                <div>
                  <div className="text-xs font-semibold text-white">Stream Quality &amp; Data Saver</div>
                  <div className="text-[10px] font-mono text-zinc-400">
                    Balances fidelity and bandwidth
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1 flex-wrap">
                {QUALITY_MODES.map((q) => {
                  const active = audioQuality === q.id;
                  return (
                    <button
                      key={q.id}
                      onClick={() => setAudioQuality(q.id)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-mono transition-all border ${
                        active
                          ? 'bg-emerald-500/25 border-emerald-400/50 text-emerald-200 font-bold'
                          : 'bg-white/[0.06] border-white/10 text-zinc-400 hover:text-white'
                      }`}
                    >
                      {q.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
