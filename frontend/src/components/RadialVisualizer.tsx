import React, { useEffect, useRef } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { audioEngine } from '../audio/audioEngine';
import { usePlayerStore } from '../store/usePlayerStore';

interface RadialVisualizerProps {
  radius: number;
}

export const RadialVisualizer: React.FC<RadialVisualizerProps> = ({ radius }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { isPlaying, performanceMode } = usePlayerStore(
    useShallow((s) => ({
      isPlaying: s.isPlaying,
      performanceMode: s.performanceMode,
    }))
  );
  const smoothedBars = useRef<Float32Array>(new Float32Array(64));
  const targetBars = useRef<Float32Array>(new Float32Array(64));

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    const numBars = 64;
    const rawDpr = window.devicePixelRatio || 1;
    const dpr =
      performanceMode === 'ultra'
        ? Math.min(rawDpr, 2)
        : performanceMode === 'battery'
          ? Math.min(rawDpr, 1)
          : Math.min(rawDpr, 1.35);
    const minFrameMs =
      performanceMode === 'ultra' ? 0 : performanceMode === 'battery' ? 32 : 16;
    const size = radius * 2 + 160;

    canvas.width = size * dpr;
    canvas.height = size * dpr;
    canvas.style.width = `${size}px`;
    canvas.style.height = `${size}px`;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    let animId = 0;
    let lastTime = performance.now();
    let lastDrawTime = 0;
    let running = false;

    const drawOnce = (dt: number) => {
      ctx.clearRect(0, 0, size, size);

      const centerX = size / 2;
      const centerY = size / 2;
      const baseRadius = radius + 8;
      const damp = 1 - Math.exp(-16 * dt);
      let maxDelta = 0;

      for (let i = 0; i < numBars; i++) {
        const target = isPlaying ? targetBars.current[i] : 3;
        const prevVal = smoothedBars.current[i];
        const nextVal = prevVal + (target - prevVal) * damp;
        smoothedBars.current[i] = nextVal;
        maxDelta = Math.max(maxDelta, Math.abs(target - nextVal));

        const angle = (i / numBars) * Math.PI * 2 - Math.PI / 2;
        const barHeight = nextVal;

        const x1 = centerX + Math.cos(angle) * baseRadius;
        const y1 = centerY + Math.sin(angle) * baseRadius;
        const x2 = centerX + Math.cos(angle) * (baseRadius + barHeight);
        const y2 = centerY + Math.sin(angle) * (baseRadius + barHeight);

        // Symmetric crimson-rose (#fa405e) to violet (#8b5cf6) gradient around the disc
        const t = Math.abs((i / numBars) * 2 - 1);
        const r = Math.round(250 + (139 - 250) * t);
        const g = Math.round(64 + (92 - 64) * t);
        const b = Math.round(94 + (246 - 94) * t);
        const alpha = isPlaying ? 0.4 + Math.min(0.6, barHeight / 44) : 0.14;

        ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${alpha})`;
        ctx.lineWidth = 2.6;
        ctx.lineCap = 'round';

        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
      return maxDelta;
    };

    const render = (now: number) => {
      if (document.hidden) {
        running = false;
        animId = 0;
        return;
      }
      if (minFrameMs > 0 && now - lastDrawTime < minFrameMs) {
        animId = requestAnimationFrame(render);
        return;
      }
      const dt = Math.min(Math.max((now - lastTime) / 1000, 0.001), 0.1);
      lastTime = now;
      lastDrawTime = now;

      const maxDelta = drawOnce(dt);

      if (!isPlaying && maxDelta < 0.05) {
        running = false;
        animId = 0;
        return;
      }
      animId = requestAnimationFrame(render);
    };

    const startLoop = () => {
      if (running || document.hidden) return;
      running = true;
      lastTime = performance.now();
      animId = requestAnimationFrame(render);
    };

    const unsub = audioEngine.subscribeFrequency((data) => {
      const raw = data.rawFrequencies;
      for (let i = 0; i < numBars; i++) {
        targetBars.current[i] = isPlaying ? (raw[i] / 255) * 48 : 3;
      }
      if (isPlaying && !running && !document.hidden) {
        startLoop();
      }
    });

    const onVisibilityChange = () => {
      if (document.hidden) {
        if (animId) cancelAnimationFrame(animId);
        animId = 0;
        running = false;
      } else {
        startLoop();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    drawOnce(0.016);
    startLoop();

    return () => {
      if (animId) cancelAnimationFrame(animId);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      unsub();
    };
  }, [radius, isPlaying, performanceMode]);

  return (
    <canvas
      ref={canvasRef}
      style={{ willChange: 'transform' }}
      className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none"
    />
  );
};
