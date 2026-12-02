import React, { useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { Play, Pause, Music } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { usePlayerStore } from '../store/usePlayerStore';
import { audioEngine } from '../audio/audioEngine';
import { VisualizerCanvas } from './VisualizerCanvas';

interface DiscPlayerProps {
  compact?: boolean;
}

export const DiscPlayer: React.FC<DiscPlayerProps> = ({ compact = false }) => {
  const { currentTrack, isPlaying, togglePlay, isSynthesizing, performanceMode } = usePlayerStore(
    useShallow((s) => ({
      currentTrack: s.currentTrack,
      isPlaying: s.isPlaying,
      togglePlay: s.togglePlay,
      isSynthesizing: s.isSynthesizing,
      performanceMode: s.performanceMode,
    }))
  );
  const discRef = useRef<HTMLDivElement>(null);
  const pulseHaloRef = useRef<HTMLDivElement>(null);
  const rotation = useRef(0);
  const angularVelocity = useRef(0);
  const smoothedBass = useRef(0);

  const discRadius = compact ? 122 : 142;

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    let latestBass = 0;
    const unsub = audioEngine.subscribeFrequency((data) => {
      latestBass = data.bass;
    });

    const minFrameMs =
      performanceMode === 'ultra' ? 0 : performanceMode === 'battery' ? 32 : 16;
    let lastTime = performance.now();
    let lastDrawTime = 0;
    let animId = 0;
    let running = false;

    const tick = (now: number) => {
      if (document.hidden) {
        running = false;
        animId = 0;
        return;
      }
      if (minFrameMs > 0 && now - lastDrawTime < minFrameMs) {
        animId = requestAnimationFrame(tick);
        return;
      }

      const dt = Math.min(Math.max((now - lastTime) / 1000, 0.001), 0.1);
      lastTime = now;
      lastDrawTime = now;

      const targetVel = isPlaying ? 0.85 : 0.0;
      const damp = 1 - Math.exp(-2.6 * dt);
      angularVelocity.current += (targetVel - angularVelocity.current) * damp;
      rotation.current += angularVelocity.current * dt;

      const beatPhase = (now * 0.001 * (currentTrack?.tempo || 115)) / 60;
      const isAmbientPulse =
        isSynthesizing ||
        currentTrack?.source === 'apple_music' ||
        Boolean(currentTrack?.id?.startsWith('apple_'));
      const effectiveBass = isPlaying
        ? isAmbientPulse && latestBass < 0.05
          ? 0.22 + 0.14 * Math.abs(Math.sin(beatPhase * Math.PI))
          : latestBass
        : 0;

      const bassDamp = 1 - Math.exp(-14 * dt);
      smoothedBass.current += (effectiveBass - smoothedBass.current) * bassDamp;
      const pulseScale = 1 + smoothedBass.current * 0.045;

      if (discRef.current) {
        discRef.current.style.transform = `rotate(${rotation.current}rad)`;
      }
      if (pulseHaloRef.current) {
        pulseHaloRef.current.style.transform = `scale(${pulseScale.toFixed(4)})`;
        pulseHaloRef.current.style.opacity = isPlaying
          ? (0.55 + smoothedBass.current * 0.45).toFixed(3)
          : '0.35';
      }

      // Auto-sleep rAF when paused and rotational inertia + bass halo have settled
      if (!isPlaying && angularVelocity.current < 0.001 && smoothedBass.current < 0.001) {
        angularVelocity.current = 0;
        smoothedBass.current = 0;
        running = false;
        animId = 0;
        return;
      }

      animId = requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (running || document.hidden) return;
      running = true;
      lastTime = performance.now();
      animId = requestAnimationFrame(tick);
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        if (animId) cancelAnimationFrame(animId);
        animId = 0;
        running = false;
      } else if (isPlaying || angularVelocity.current >= 0.001 || smoothedBass.current >= 0.001) {
        startLoop();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    if (isPlaying || angularVelocity.current >= 0.001 || smoothedBass.current >= 0.001) {
      startLoop();
    }

    return () => {
      if (animId) cancelAnimationFrame(animId);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      unsub();
    };
  }, [isPlaying, currentTrack, isSynthesizing, performanceMode]);

  return (
    <div className="relative flex items-center justify-center my-1 sm:my-3 scale-[0.82] sm:scale-95 md:scale-100 select-none">
      {/* Bass-Reactive Outer Halo (GPU-composited transform/opacity only) */}
      <div
        ref={pulseHaloRef}
        style={{ willChange: 'transform, opacity' }}
        className="absolute w-72 h-72 rounded-full blur-3xl pointer-events-none bg-gradient-to-tr from-[#fa405e]/35 via-[#8b5cf6]/30 to-transparent transition-opacity duration-500"
      />

      {/* Audio-Reactive 96-Bar Radial Visualizer */}
      <VisualizerCanvas mode="radial" radius={discRadius} />

      {/* Turntable Tonearm SVG (pivots onto vinyl when playing) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-5 -right-5 sm:-right-7 z-20 origin-[42px_20px] transition-transform duration-700 ease-out"
        style={{
          transform: isPlaying ? 'rotate(24deg)' : 'rotate(2deg)',
        }}
      >
        <svg width="72" height="148" viewBox="0 0 72 148" fill="none">
          <circle cx="42" cy="20" r="14" fill="#18181b" stroke="rgba(255,255,255,0.2)" strokeWidth="2" />
          <circle cx="42" cy="20" r="5" fill="#fa405e" />
          <path
            d="M42 20 L38 102 L23 128"
            stroke="url(#tonearmGrad)"
            strokeWidth="4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <rect
            x="14"
            y="122"
            width="13"
            height="19"
            rx="3"
            transform="rotate(28 14 122)"
            fill="#27272a"
            stroke="rgba(255,255,255,0.3)"
            strokeWidth="1.2"
          />
          <defs>
            <linearGradient id="tonearmGrad" x1="42" y1="20" x2="23" y2="128" gradientUnits="userSpaceOnUse">
              <stop stopColor="#e4e4e7" />
              <stop offset="1" stopColor="#71717a" />
            </linearGradient>
          </defs>
        </svg>
      </div>

      {/* Spinning Inertia Vinyl Disc */}
      <div
        onClick={() => void togglePlay()}
        className="relative group cursor-pointer z-10"
        style={{ width: `${discRadius * 2}px`, height: `${discRadius * 2}px` }}
      >
        <div
          ref={discRef}
          className="w-full h-full rounded-full shadow-[0_24px_60px_rgba(0,0,0,0.85)] relative overflow-hidden transition-shadow duration-500 border border-white/10 group-hover:shadow-[0_25px_70px_rgba(250,64,94,0.3)]"
          style={{
            background: 'radial-gradient(circle, #181822 0%, #0b0b10 68%, #040406 100%)',
            willChange: 'transform',
          }}
        >
          {/* Realistic Vinyl Microgrooves */}
          <div className="absolute inset-0 rounded-full opacity-45 bg-[radial-gradient(circle_at_center,_transparent_28%,_rgba(255,255,255,0.08)_29%,_transparent_30%,_rgba(255,255,255,0.05)_44%,_transparent_45%,_rgba(255,255,255,0.07)_58%,_transparent_59%,_rgba(255,255,255,0.06)_74%,_transparent_75%,_rgba(255,255,255,0.08)_89%,_transparent_90%)]" />

          {/* Specular Anisotropic Shine */}
          <div
            className="absolute inset-0 rounded-full pointer-events-none opacity-65"
            style={{
              background:
                'conic-gradient(from 40deg, transparent 0deg, rgba(255,255,255,0.14) 35deg, transparent 80deg, transparent 180deg, rgba(250,64,94,0.12) 220deg, transparent 270deg)',
            }}
          />

          {/* Glowing Rose / Album Art Center Label */}
          <div className="absolute inset-[25%] rounded-full overflow-hidden border-2 border-[#fa405e]/60 shadow-[0_0_28px_rgba(250,64,94,0.4)] bg-zinc-900 flex items-center justify-center">
            {currentTrack?.artworkUrl ? (
              <img
                src={currentTrack.artworkUrl}
                alt={currentTrack.name}
                className="w-full h-full object-cover"
                crossOrigin="anonymous"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-tr from-[#fa405e]/65 via-[#8b5cf6]/60 to-[#08080a] text-white">
                <Music className="w-8 h-8 opacity-90 mb-1" />
                <span className="text-[9px] font-mono tracking-widest uppercase opacity-90">
                  NIMBUS
                </span>
              </div>
            )}

            {/* Center Vinyl Spindle Hole */}
            <div className="absolute w-5 h-5 rounded-full bg-[#08080a] border-2 border-white/30 shadow-inner flex items-center justify-center">
              <div className="w-1.5 h-1.5 rounded-full bg-zinc-950" />
            </div>
          </div>
        </div>

        {/* Hover / Play State Center Badge */}
        <div className="absolute inset-0 rounded-full flex items-center justify-center pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-300 bg-black/40 backdrop-blur-[2px]">
          <div className="w-14 h-14 rounded-full bg-white/95 text-zinc-950 flex items-center justify-center shadow-2xl scale-95 group-hover:scale-100 transition-transform">
            {isPlaying ? (
              <Pause className="w-6 h-6 fill-zinc-950" />
            ) : (
              <Play className="w-6 h-6 fill-zinc-950 ml-1" />
            )}
          </div>
        </div>
      </div>

      {/* Synthesizer Indicator Badge */}
      {isSynthesizing && isPlaying && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="absolute -bottom-3 px-3 py-1 rounded-full glass-pill border-[#fa405e]/40 text-[#fa405e] text-[10px] font-mono tracking-wider flex items-center gap-1.5 shadow-lg"
        >
          <span className="w-1.5 h-1.5 rounded-full bg-[#fa405e] animate-ping" />
          GENERATIVE AMBIENT SYNTH
        </motion.div>
      )}
    </div>
  );
};
