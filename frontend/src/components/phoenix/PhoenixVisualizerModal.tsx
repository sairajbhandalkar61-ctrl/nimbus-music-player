import React, { useRef } from 'react';
import { X } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { usePlayerStore } from '../../store/usePlayerStore';

export const PhoenixVisualizerModal: React.FC = () => {
  const {
    isPhoenixVisualizerOpen,
    setPhoenixVisualizerOpen,
    sensitivity,
    visualizerActive,
    visualizerBackground,
    updatePhoenixSettings,
    setVisualizerState,
    showToast,
  } = usePlayerStore(
    useShallow((s) => ({
      isPhoenixVisualizerOpen: s.isPhoenixVisualizerOpen,
      setPhoenixVisualizerOpen: s.setPhoenixVisualizerOpen,
      sensitivity: s.phoenixSettings.visualizerSensitivity,
      visualizerActive: s.visualizerActive,
      visualizerBackground: s.visualizerBackground,
      updatePhoenixSettings: s.updatePhoenixSettings,
      setVisualizerState: s.setVisualizerState,
      showToast: s.showToast,
    }))
  );

  const dialRef = useRef<SVGSVGElement>(null);

  if (!isPhoenixVisualizerOpen) return null;

  const updateAngleFromPointer = (clientX: number, clientY: number) => {
    const svg = dialRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const deg = (Math.atan2(clientY - cy, clientX - cx) * 180) / Math.PI;
    // Map -225deg..+45deg or full 360 cleanly starting top (-90deg)
    const norm = (deg + 450) % 360; // 0 at 12 o'clock, clockwise
    const pct = Math.max(0, Math.min(100, Math.round((norm / 360) * 100)));
    updatePhoenixSettings({ visualizerSensitivity: pct });
  };

  const r = 64;
  const circ = 2 * Math.PI * r;
  const dashOffset = circ * (1 - sensitivity / 100);

  return (
    <div
      onClick={() => setPhoenixVisualizerOpen(false)}
      className="fixed inset-0 z-[85] bg-black/55 backdrop-blur-md flex items-center justify-center p-5 select-none"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="phoenix-glass relative w-full max-w-[330px] rounded-[12px] p-6 flex flex-col items-center text-center gap-6"
      >
        <button
          type="button"
          onClick={() => setPhoenixVisualizerOpen(false)}
          className="absolute top-3 right-3 p-1.5 rounded-full text-white/55 hover:text-white hover:bg-white/10 transition-colors"
          aria-label="Close Visualizer"
        >
          <X className="w-4 h-4" />
        </button>
        <h2 className="text-[22px] font-urban font-bold tracking-wide text-white pt-1">
          PHOENIX VISUALIZER
        </h2>

        {/* Circular Interactive Dial matching visualizer.jpg */}
        <div className="relative flex items-center justify-center">
          <svg
            ref={dialRef}
            width="160"
            height="160"
            viewBox="0 0 160 160"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              updateAngleFromPointer(e.clientX, e.clientY);
            }}
            onPointerMove={(e) => {
              if (e.buttons === 1) updateAngleFromPointer(e.clientX, e.clientY);
            }}
            className="cursor-pointer touch-none -rotate-90"
          >
            <circle
              cx="80"
              cy="80"
              r={r}
              fill="none"
              stroke="rgba(0,0,0,0.38)"
              strokeWidth="8"
            />
            <circle
              cx="80"
              cy="80"
              r={r}
              fill="none"
              stroke="#028ac4"
              strokeWidth="8"
              strokeLinecap="round"
              strokeDasharray={circ}
              strokeDashoffset={dashOffset}
            />
          </svg>

          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-[22px] font-urban font-medium text-white">{sensitivity} %</span>
            <span className="text-[11px] font-urban tracking-widest text-white/65">
              SENSITIVITY
            </span>
          </div>
        </div>

        <label className="flex items-center gap-2.5 text-xs font-urban text-white/75 cursor-pointer">
          <input
            type="checkbox"
            checked={visualizerBackground}
            onChange={(e) => setVisualizerState(visualizerActive, e.target.checked)}
            className="accent-[#1DB954] w-4 h-4 rounded"
          />
          <span>Continue glowing when paused</span>
        </label>

        <button
          type="button"
          onClick={() => {
            const nextState = !visualizerActive;
            setVisualizerState(nextState, visualizerBackground);
            setPhoenixVisualizerOpen(false);
            showToast(
              nextState
                ? `Phoenix Visualizer started (${sensitivity}% sensitivity)`
                : 'Phoenix Visualizer stopped',
              nextState ? 'success' : 'info'
            );
          }}
          className="px-8 py-2.5 rounded-[12px] bg-[#1DB954] hover:brightness-110 active:scale-95 text-black font-urban font-bold text-sm tracking-wider transition-all"
        >
          {visualizerActive ? 'STOP' : 'START'}
        </button>

        <p className="text-[11px] font-urban text-white/45 leading-snug">
          Synchronizes live 64-bin FFT bass &amp; RMS beat pulses across the frosted glass canvas.
        </p>
      </div>
    </div>
  );
};
