import React, { useEffect, useRef, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { usePlayerStore } from '../../store/usePlayerStore';
import { resolveApiUrl } from '../../lib/config';
import { useTrackPalette } from '../../utils/colorExtract';
import { globalArtworkCache } from '../SongArtwork';
import { FluidShader } from '../FluidShader';
import { audioEngine } from '../../audio/audioEngine';

function rgbToCss(rgb: [number, number, number]): string {
  const [r, g, b] = rgb.map((v) => Math.max(0, Math.min(255, Math.round(v * 255))));
  return `rgb(${r}, ${g}, ${b})`;
}

export const ArtworkBackdrop: React.FC = () => {
  const {
    currentTrack,
    phoenixSettings,
    visualizerActive,
    isPlaying,
  } = usePlayerStore(
    useShallow((s) => ({
      currentTrack: s.currentTrack,
      phoenixSettings: s.phoenixSettings,
      visualizerActive: s.visualizerActive,
      isPlaying: s.isPlaying,
    }))
  );

  const palette = useTrackPalette(currentTrack);
  const pulseOverlayRef = useRef<HTMLDivElement>(null);

  const rawArt =
    phoenixSettings.customHomeBackdropUrl ||
    (currentTrack ? resolveApiUrl(currentTrack.artworkUrl ?? currentTrack.artwork) : null) ||
    (currentTrack ? globalArtworkCache.get(currentTrack.id) : null) ||
    phoenixSettings.defaultArtworkUrl ||
    null;

  const [layerA, setLayerA] = useState<string | null>(rawArt);
  const [layerB, setLayerB] = useState<string | null>(rawArt);
  const [showA, setShowA] = useState(true);

  useEffect(() => {
    if (showA) {
      setLayerB(rawArt);
      setShowA(false);
    } else {
      setLayerA(rawArt);
      setShowA(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rawArt]);

  // Sync CSS custom properties --now-color & --now-contrast from palette
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const isAmoled = !phoenixSettings.dynamicArtBg || phoenixSettings.backgroundMode === 'amoled';
    const root = document.documentElement;
    if (isAmoled) {
      root.style.setProperty('--now-color', '#000000');
      root.style.setProperty('--now-contrast', '#ffffff');
      return;
    }
    const [r, g, b] = palette.primary.map((v) => Math.round(v * 255));
    const luminance = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    // Deepen slightly like Phoenix isolated dominant backgrounds for clean white legibility
    const deepR = Math.round(r * 0.42);
    const deepG = Math.round(g * 0.42);
    const deepB = Math.round(b * 0.42);
    root.style.setProperty('--now-color', `rgb(${deepR}, ${deepG}, ${deepB})`);
    root.style.setProperty('--now-contrast', luminance > 0.65 ? '#f4f4f5' : '#ffffff');
  }, [palette, phoenixSettings.dynamicArtBg, phoenixSettings.backgroundMode]);

  // Live FFT beat ambient pulse when Phoenix Visualizer is running
  useEffect(() => {
    if (!visualizerActive || !pulseOverlayRef.current) {
      if (pulseOverlayRef.current) pulseOverlayRef.current.style.opacity = '0';
      return;
    }
    const thresh = (100 - phoenixSettings.visualizerSensitivity) * 0.004 + 0.14;
    const unsub = audioEngine.subscribeFrequency((freq) => {
      if (!pulseOverlayRef.current) return;
      if (!isPlaying && !usePlayerStore.getState().visualizerBackground) {
        pulseOverlayRef.current.style.opacity = '0';
        return;
      }
      const peak = Math.max(freq.bass, freq.overall);
      const intensity = peak > thresh ? Math.min(0.65, (peak - thresh) * 1.65) : peak * 0.15;
      pulseOverlayRef.current.style.opacity = intensity.toFixed(3);
    });
    return unsub;
  }, [visualizerActive, isPlaying, phoenixSettings.visualizerSensitivity]);

  const useShader = phoenixSettings.dynamicArtBg && phoenixSettings.backgroundMode === 'shader';
  const useAmoled = !phoenixSettings.dynamicArtBg || phoenixSettings.backgroundMode === 'amoled';

  if (useShader) {
    return <FluidShader />;
  }

  return (
    <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-black">
      {!useAmoled && (
        <>
          {/*Fallback dominant palette gradient while images decode*/}
          <div
            className="absolute inset-0 transition-colors duration-500"
            style={{
              background: `radial-gradient(circle at 22% 28%, ${rgbToCss(palette.primary)} 0%, transparent 62%), radial-gradient(circle at 80% 76%, ${rgbToCss(palette.accent)} 0%, #050608 75%)`,
              opacity: 0.65,
            }}
          />

          {/* Layer A */}
          {layerA && (
            <img
              src={layerA}
              alt=""
              aria-hidden="true"
              className={`absolute inset-0 w-full h-full object-cover scale-110 transition-opacity duration-300 ${
                showA ? 'opacity-100' : 'opacity-0'
              }`}
              style={{ filter: 'blur(28px) saturate(1.25)' }}
            />
          )}

          {/* Layer B */}
          {layerB && (
            <img
              src={layerB}
              alt=""
              aria-hidden="true"
              className={`absolute inset-0 w-full h-full object-cover scale-110 transition-opacity duration-300 ${
                !showA ? 'opacity-100' : 'opacity-0'
              }`}
              style={{ filter: 'blur(28px) saturate(1.25)' }}
            />
          )}

          {/* Phoenix 22% dark glass scrim + subtle top/bottom vignette */}
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(180deg, rgba(0,0,0,0.42) 0%, rgba(0,0,0,0.24) 48%, rgba(0,0,0,0.54) 100%)',
            }}
          />
        </>
      )}

      {/* Beat-reactive Visualizer halo overlay */}
      <div
        ref={pulseOverlayRef}
        className="absolute inset-0 opacity-0 transition-opacity duration-75"
        style={{
          background:
            'radial-gradient(circle at center, rgba(2,138,196,0.34) 0%, rgba(250,64,94,0.18) 45%, transparent 78%)',
        }}
      />
    </div>
  );
};
