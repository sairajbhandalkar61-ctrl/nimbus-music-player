import React, { useEffect, useRef } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { audioEngine } from '../audio/audioEngine';
import { AudioFrequencyData } from '../types';
import { usePlayerStore } from '../store/usePlayerStore';

interface VisualizerCanvasProps {
  mode: 'radial' | 'spectrum';
  radius?: number;
  className?: string;
}

interface EmberParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  hueMix: number;
}

export const VisualizerCanvas: React.FC<VisualizerCanvasProps> = ({
  mode,
  radius = 142,
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { isPlaying, currentTrack, isSynthesizing, performanceMode } = usePlayerStore(
    useShallow((s) => ({
      isPlaying: s.isPlaying,
      currentTrack: s.currentTrack,
      isSynthesizing: s.isSynthesizing,
      performanceMode: s.performanceMode,
    }))
  );
  const isPlayingRef = useRef(isPlaying);
  const perfModeRef = useRef(performanceMode);
  const tempoRef = useRef(currentTrack?.tempo || 115);
  const isDrmOrSynthRef = useRef(
    isSynthesizing || currentTrack?.source === 'apple_music' || Boolean(currentTrack?.id?.startsWith('apple_'))
  );
  const freqRef = useRef<AudioFrequencyData>({
    bass: 0,
    mid: 0,
    treble: 0,
    overall: 0,
    rawFrequencies: new Uint8Array(64),
  });

  useEffect(() => {
    isPlayingRef.current = isPlaying;
    perfModeRef.current = performanceMode;
    tempoRef.current = currentTrack?.tempo || 115;
    isDrmOrSynthRef.current =
      isSynthesizing ||
      currentTrack?.source === 'apple_music' ||
      Boolean(currentTrack?.id?.startsWith('apple_'));
  }, [isPlaying, currentTrack, isSynthesizing, performanceMode]);

  useEffect(() => {
    const unsub = audioEngine.subscribeFrequency((data) => {
      freqRef.current = data;
    });
    return unsub;
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const barCount = mode === 'radial' ? 96 : 64;
    const smoothed = new Float32Array(barCount);
    const peaks = new Float32Array(barCount);
    const peakVel = new Float32Array(barCount);

    const particles: EmberParticle[] = Array.from({ length: 18 }, () => ({
      x: Math.random(),
      y: Math.random(),
      vx: (Math.random() - 0.5) * 0.0004,
      vy: -0.0003 - Math.random() * 0.0006,
      size: 1.5 + Math.random() * 2.4,
      alpha: 0.25 + Math.random() * 0.45,
      hueMix: Math.random(),
    }));

    const radialSize = radius * 2 + 176;
    let cssWidth = mode === 'radial' ? radialSize : canvas.clientWidth || 520;
    let cssHeight = mode === 'radial' ? radialSize : canvas.clientHeight || 160;

    const resize = () => {
      const rawDpr = window.devicePixelRatio || 1;
      const dpr =
        perfModeRef.current === 'ultra'
          ? Math.min(rawDpr, 2)
          : perfModeRef.current === 'battery'
            ? Math.min(rawDpr, 1)
            : Math.min(rawDpr, 1.35);
      if (mode === 'radial') {
        cssWidth = radialSize;
        cssHeight = radialSize;
      } else {
        cssWidth = canvas.clientWidth || 520;
        cssHeight = canvas.clientHeight || 160;
      }
      canvas.width = Math.max(1, Math.floor(cssWidth * dpr));
      canvas.height = Math.max(1, Math.floor(cssHeight * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    let animId = 0;
    let lastTime = performance.now();
    let lastDrawTime = 0;

    const drawFrame = (now: number) => {
      if (document.hidden && !prefersReduced) {
        animId = 0;
        return;
      }

      const modePerf = perfModeRef.current;
      const minFrameMs = !isPlayingRef.current
        ? 42
        : modePerf === 'ultra'
          ? 0
          : modePerf === 'battery'
            ? 32
            : 16;

      if (minFrameMs > 0 && now - lastDrawTime < minFrameMs) {
        if (!prefersReduced) {
          animId = requestAnimationFrame(drawFrame);
        }
        return;
      }

      const dt = Math.min(Math.max((now - lastTime) / 1000, 0.001), 0.08);
      lastTime = now;
      lastDrawTime = now;

      ctx.clearRect(0, 0, cssWidth, cssHeight);

      const { rawFrequencies, bass: rawBass } = freqRef.current;
      const active = isPlayingRef.current && !prefersReduced;
      const t = now * 0.0022;
      let hasFftSignal = false;
      for (let j = 0; j < 24; j += 2) {
        if (rawFrequencies[j] > 2) {
          hasFftSignal = true;
          break;
        }
      }
      const useSyntheticPulse = active && (!hasFftSignal || isDrmOrSynthRef.current);
      const beatRate = (tempoRef.current / 60) * Math.PI;
      const bass = useSyntheticPulse
        ? 0.22 + 0.16 * Math.abs(Math.sin(now * 0.001 * beatRate))
        : rawBass;

      if (mode === 'radial') {
        const cx = cssWidth / 2;
        const cy = cssHeight / 2;
        const baseRadius = radius + 12;
        const maxBarHeight = 56;

        for (let i = 0; i < barCount; i++) {
          const mirroredIdx = i < barCount / 2 ? i : barCount - 1 - i;
          const rawIdx = Math.min(
            rawFrequencies.length - 1,
            Math.floor((mirroredIdx / (barCount / 2)) * (rawFrequencies.length * 0.85))
          );

          let rawNorm = rawFrequencies[rawIdx] / 255;
          if (!active) {
            rawNorm = 0.04 + Math.sin(t * 0.7 + i * 0.18) * 0.02;
          } else if (useSyntheticPulse) {
            rawNorm =
              0.16 +
              0.18 * Math.abs(Math.sin(now * 0.001 * beatRate + mirroredIdx * 0.16)) +
              0.08 * Math.sin(t * 1.4 + i * 0.25);
          }

          const attack = rawNorm > smoothed[i] ? 1 - Math.exp(-26 * dt) : 1 - Math.exp(-7.5 * dt);
          smoothed[i] += (rawNorm - smoothed[i]) * attack;

          // Gravity-assisted peak hold cap
          if (smoothed[i] >= peaks[i]) {
            peaks[i] = smoothed[i];
            peakVel[i] = 0;
          } else {
            peakVel[i] += dt * 1.15;
            peaks[i] = Math.max(smoothed[i], peaks[i] - peakVel[i] * dt);
          }

          const angle = (i / barCount) * Math.PI * 2 - Math.PI / 2;
          const barLen = 5 + smoothed[i] * maxBarHeight;

          const x1 = cx + Math.cos(angle) * baseRadius;
          const y1 = cy + Math.sin(angle) * baseRadius;
          const x2 = cx + Math.cos(angle) * (baseRadius + barLen);
          const y2 = cy + Math.sin(angle) * (baseRadius + barLen);

          const mix = i / barCount;
          const r = Math.round(250 - mix * 111);
          const g = Math.round(64 + mix * 28);
          const b = Math.round(94 + mix * 152);
          const alpha = 0.28 + smoothed[i] * 0.72;

          ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${alpha})`;
          ctx.lineWidth = smoothed[i] > 0.52 ? 3 : 2;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();

          if (peaks[i] > 0.14) {
            const px = cx + Math.cos(angle) * (baseRadius + 7 + peaks[i] * maxBarHeight);
            const py = cy + Math.sin(angle) * (baseRadius + 7 + peaks[i] * maxBarHeight);
            ctx.fillStyle = `rgba(255, 255, 255, ${0.25 + peaks[i] * 0.45})`;
            ctx.beginPath();
            ctx.arc(px, py, 1.15, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      } else {
        // Spectrum waveform + floating beat embers
        const midY = cssHeight * 0.56;
        const maxAmp = cssHeight * 0.42;

        if (!prefersReduced) {
          for (const p of particles) {
            const boost = 1 + (active ? bass * 3.5 : 0.15);
            p.x = (p.x + p.vx * boost * dt * 60 + 1) % 1;
            p.y = (p.y + p.vy * boost * dt * 60 + 1) % 1;

            const px = p.x * cssWidth;
            const py = p.y * cssHeight;
            const color =
              p.hueMix > 0.5
                ? `rgba(250, 64, 94, ${p.alpha * (0.4 + bass * 0.7)})`
                : `rgba(139, 92, 246, ${p.alpha * (0.4 + bass * 0.7)})`;
            ctx.fillStyle = color;
            ctx.beginPath();
            ctx.arc(px, py, p.size * (1 + bass * 0.5), 0, Math.PI * 2);
            ctx.fill();
          }
        }

        const pointsUpper: Array<{ x: number; y: number }> = [];
        const pointsLower: Array<{ x: number; y: number }> = [];

        for (let i = 0; i < barCount; i++) {
          const bin = Math.min(
            rawFrequencies.length - 1,
            Math.floor((Math.abs(i - barCount / 2) / (barCount / 2)) * (rawFrequencies.length * 0.85))
          );

          let rawNorm = rawFrequencies[bin] / 255;
          if (!active) {
            const edgeFade = Math.sin((i / (barCount - 1)) * Math.PI);
            rawNorm = (0.05 + 0.04 * Math.sin(t + i * 0.25)) * edgeFade;
          } else if (useSyntheticPulse) {
            const edgeFade = Math.sin((i / (barCount - 1)) * Math.PI);
            rawNorm =
              (0.16 +
                0.22 * Math.abs(Math.sin(now * 0.001 * beatRate + i * 0.2)) +
                0.1 * Math.cos(t * 1.5 - i * 0.3)) *
              edgeFade;
          }

          const attack = rawNorm > smoothed[i] ? 1 - Math.exp(-22 * dt) : 1 - Math.exp(-7 * dt);
          smoothed[i] += (rawNorm - smoothed[i]) * attack;

          const x = (i / (barCount - 1)) * cssWidth;
          const amp = 4 + smoothed[i] * maxAmp;
          pointsUpper.push({ x, y: midY - amp });
          pointsLower.push({ x, y: midY + amp * 0.55 });
        }

        const grad = ctx.createLinearGradient(0, 0, cssWidth, 0);
        grad.addColorStop(0, 'rgba(250, 64, 94, 0.2)');
        grad.addColorStop(0.28, 'rgba(250, 64, 94, 0.9)');
        grad.addColorStop(0.55, 'rgba(139, 92, 246, 0.92)');
        grad.addColorStop(1, 'rgba(56, 189, 248, 0.35)');

        const fillGrad = ctx.createLinearGradient(0, midY - maxAmp, 0, midY + maxAmp * 0.6);
        fillGrad.addColorStop(0, 'rgba(250, 64, 94, 0.35)');
        fillGrad.addColorStop(0.5, 'rgba(139, 92, 246, 0.18)');
        fillGrad.addColorStop(1, 'rgba(250, 64, 94, 0.02)');

        ctx.beginPath();
        ctx.moveTo(pointsUpper[0].x, midY);
        for (let i = 0; i < pointsUpper.length - 1; i++) {
          const xc = (pointsUpper[i].x + pointsUpper[i + 1].x) / 2;
          const yc = (pointsUpper[i].y + pointsUpper[i + 1].y) / 2;
          ctx.quadraticCurveTo(pointsUpper[i].x, pointsUpper[i].y, xc, yc);
        }
        ctx.lineTo(pointsUpper[pointsUpper.length - 1].x, midY);
        for (let i = pointsLower.length - 1; i > 0; i--) {
          const xc = (pointsLower[i].x + pointsLower[i - 1].x) / 2;
          const yc = (pointsLower[i].y + pointsLower[i - 1].y) / 2;
          ctx.quadraticCurveTo(pointsLower[i].x, pointsLower[i].y, xc, yc);
        }
        ctx.closePath();
        ctx.fillStyle = fillGrad;
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(pointsUpper[0].x, pointsUpper[0].y);
        for (let i = 0; i < pointsUpper.length - 1; i++) {
          const xc = (pointsUpper[i].x + pointsUpper[i + 1].x) / 2;
          const yc = (pointsUpper[i].y + pointsUpper[i + 1].y) / 2;
          ctx.quadraticCurveTo(pointsUpper[i].x, pointsUpper[i].y, xc, yc);
        }
        ctx.strokeStyle = grad;
        ctx.lineWidth = 2.4;
        ctx.stroke();

        // Layered translucent harmonic ribbon overlay
        ctx.beginPath();
        ctx.moveTo(pointsUpper[0].x, midY);
        for (let i = 0; i < pointsUpper.length - 1; i++) {
          const offsetY = (pointsUpper[i].y - midY) * 0.62 + midY + Math.sin(t * 1.5 + i * 0.25) * 4;
          const nextY = (pointsUpper[i + 1].y - midY) * 0.62 + midY + Math.sin(t * 1.5 + (i + 1) * 0.25) * 4;
          const xc = (pointsUpper[i].x + pointsUpper[i + 1].x) / 2;
          const yc = (offsetY + nextY) / 2;
          ctx.quadraticCurveTo(pointsUpper[i].x, offsetY, xc, yc);
        }
        ctx.strokeStyle = 'rgba(139, 92, 246, 0.55)';
        ctx.lineWidth = 1.6;
        ctx.stroke();

        // Crisp subtle vertical bars along center baseline
        for (let i = 0; i < barCount; i += 2) {
          const x = (i / (barCount - 1)) * cssWidth;
          const h = 3 + smoothed[i] * maxAmp * 0.72;
          ctx.fillStyle = i % 4 === 0 ? 'rgba(250, 64, 94, 0.45)' : 'rgba(139, 92, 246, 0.4)';
          ctx.fillRect(x - 1, midY - h, 2, h * 1.45);
        }
      }

      if (!prefersReduced && !document.hidden) {
        animId = requestAnimationFrame(drawFrame);
      } else {
        animId = 0;
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        if (animId) cancelAnimationFrame(animId);
        animId = 0;
      } else if (!prefersReduced && !animId) {
        lastTime = performance.now();
        animId = requestAnimationFrame(drawFrame);
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    animId = requestAnimationFrame(drawFrame);

    return () => {
      if (animId) cancelAnimationFrame(animId);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('resize', resize);
    };
  }, [mode, radius, performanceMode]);

  if (mode === 'radial') {
    const size = radius * 2 + 176;
    return (
      <canvas
        ref={canvasRef}
        style={{ width: `${size}px`, height: `${size}px` }}
        className={`pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-0 ${className}`}
      />
    );
  }

  return (
    <canvas
      ref={canvasRef}
      className={`pointer-events-none w-full h-36 sm:h-44 ${className}`}
    />
  );
};
