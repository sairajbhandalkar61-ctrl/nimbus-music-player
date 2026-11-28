import React, { useEffect, useMemo, useRef, useState } from 'react';
import { audioEngine } from '../audio/audioEngine';
import { Track } from '../types';

interface WaveformScrubberProps {
  track: Track | null;
  currentTime: number;
  duration: number;
  isPlaying: boolean;
  isSynthesizing: boolean;
  isLive?: boolean;
  onSeek: (seconds: number) => void;
}

const BAR_COUNT = 64;

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function formatTime(secs: number): string {
  if (!Number.isFinite(secs) || secs < 0) return '0:00';
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

/**
 * Interactive multi-bar acoustic waveform scrubber with sub-frame rAF progress,
 * hover bar elevation, and live timestamp tooltip.
 */
export const WaveformScrubber: React.FC<WaveformScrubberProps> = ({
  track,
  currentTime,
  duration,
  isPlaying,
  isSynthesizing,
  isLive = false,
  onSeek,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [smoothTime, setSmoothTime] = useState(currentTime);
  const [hoverState, setHoverState] = useState<{ ratio: number; time: number } | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const maxDur = Math.max(duration || 30, 1);

  // Sync smooth time at 60fps when actively playing
  useEffect(() => {
    setSmoothTime(currentTime);
    if (!isPlaying || isSynthesizing || isLive) return;

    let rafId = 0;
    const tick = () => {
      const live = audioEngine.getPlaybackTime();
      if (live > 0 || currentTime === 0) {
        setSmoothTime(live);
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, isSynthesizing, isLive, currentTime, track?.id]);

  // Deterministic pseudo-acoustic amplitude profile seeded by track metadata
  const bars = useMemo(() => {
    const seed = hashString(track?.id || 'nimbus-default');
    const energy = track?.energy ?? 0.6;
    const dance = track?.danceability ?? 0.6;

    return Array.from({ length: BAR_COUNT }, (_, i) => {
      const pos = i / (BAR_COUNT - 1);
      // Natural song arc: softer intro/outro, taller verses/choruses
      const envelope = Math.sin(pos * Math.PI) * 0.48 + 0.52;
      const harmonic =
        Math.sin(pos * 19 + (seed % 11)) * 0.22 +
        Math.cos(pos * 41 + ((seed >> 4) % 13)) * 0.18;
      const pseudo = (((seed * (i + 7)) % 97) / 97 - 0.5) * 0.25;
      const val = (0.28 + energy * 0.35 + dance * 0.18 + harmonic + pseudo) * envelope;
      return Math.max(0.18, Math.min(1, val));
    });
  }, [track?.id, track?.energy, track?.danceability]);

  const activeTime = hoverState && isDragging ? hoverState.time : smoothTime;
  const progressRatio = Math.min(1, Math.max(0, activeTime / maxDur));

  const resolveRatio = (clientX: number) => {
    const el = containerRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    return Math.min(1, Math.max(0, (clientX - rect.left) / Math.max(rect.width, 1)));
  };

  if (isLive) {
    return (
      <div className="w-full select-none space-y-2 py-2">
        <div className="relative h-2 w-full rounded-full bg-white/10 overflow-hidden pointer-events-none">
          <div className="absolute inset-0 bg-gradient-to-r from-[#fa405e] via-rose-400 to-[#8b5cf6] opacity-90 animate-pulse" />
        </div>
        <div className="flex items-center justify-between text-[11px] font-mono text-rose-300">
          <span className="inline-flex items-center gap-1.5 font-bold">
            <span className="w-2 h-2 rounded-full bg-rose-500 animate-ping" />
            ● LIVE STREAM
          </span>
          <span className="text-zinc-400">Continuous Broadcast</span>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full select-none">
      <div
        ref={containerRef}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          setIsDragging(true);
          const r = resolveRatio(e.clientX);
          const targetSec = r * maxDur;
          setHoverState({ ratio: r, time: targetSec });
          onSeek(targetSec);
        }}
        onPointerMove={(e) => {
          const r = resolveRatio(e.clientX);
          const targetSec = r * maxDur;
          setHoverState({ ratio: r, time: targetSec });
          if (isDragging) {
            onSeek(targetSec);
          }
        }}
        onPointerUp={() => setIsDragging(false)}
        onPointerLeave={() => {
          setHoverState(null);
          setIsDragging(false);
        }}
        className="relative h-12 flex items-center gap-[2px] sm:gap-[3px] cursor-pointer group px-0.5"
        role="slider"
        aria-label="Waveform Scrub Bar"
        aria-valuemin={0}
        aria-valuemax={Math.round(maxDur)}
        aria-valuenow={Math.round(activeTime)}
      >
        {bars.map((heightNorm, idx) => {
          const barPos = (idx + 0.5) / BAR_COUNT;
          const isPlayed = barPos <= progressRatio;
          const isHoveredLead = hoverState ? barPos <= hoverState.ratio && barPos > progressRatio : false;

          // Boost bar height smoothly right near hovered cursor
          let hoverBoost = 1;
          if (hoverState) {
            const dist = Math.abs(barPos - hoverState.ratio);
            if (dist < 0.08) {
              hoverBoost = 1 + (1 - dist / 0.08) * 0.28;
            }
          }

          return (
            <div
              key={idx}
              className="flex-1 h-full flex items-center justify-center"
            >
              <span
                className={`w-full rounded-full transition-colors duration-150 ${
                  isPlayed
                    ? 'bg-gradient-to-t from-[#fa405e] to-[#8b5cf6] shadow-[0_0_8px_rgba(250,64,94,0.45)]'
                    : isHoveredLead
                      ? 'bg-white/55'
                      : 'bg-white/20 group-hover:bg-white/28'
                }`}
                style={{
                  height: `${Math.min(100, Math.round(heightNorm * 78 * hoverBoost))}%`,
                }}
              />
            </div>
          );
        })}

        {/* Floating timestamp preview pill on hover / scrub */}
        {hoverState && (
          <div
            className="pointer-events-none absolute -top-7 -translate-x-1/2 px-2 py-0.5 rounded-md bg-zinc-950/95 border border-white/15 text-[10px] font-mono text-white shadow-lg"
            style={{ left: `${hoverState.ratio * 100}%` }}
          >
            {formatTime(hoverState.time)}
          </div>
        )}
      </div>

      <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-zinc-400 mt-0.5">
        <span>{formatTime(activeTime)}</span>
        <span>{formatTime(maxDur)}</span>
      </div>
    </div>
  );
};
