import { useEffect, useState } from 'react';
import { resolveApiUrl } from '../lib/config';
import { Track } from '../types';

export type RgbTriplet = [number, number, number];

export interface ExtractedPalette {
  primary: RgbTriplet;
  secondary: RgbTriplet;
  accent: RgbTriplet;
}

const paletteCache = new Map<string, ExtractedPalette>();

function clampChannel(val: number): number {
  return Math.max(0.06, Math.min(0.95, val));
}

function boostSaturation([r, g, b]: RgbTriplet): RgbTriplet {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max - min < 0.08) {
    // Low-saturation cover: tint gracefully toward obsidian crimson/violet
    return [clampChannel(l * 0.65 + 0.25), clampChannel(l * 0.25 + 0.08), clampChannel(l * 0.5 + 0.25)];
  }
  const mid = (r + g + b) / 3;
  return [
    clampChannel(mid + (r - mid) * 1.28),
    clampChannel(mid + (g - mid) * 1.28),
    clampChannel(mid + (b - mid) * 1.28),
  ];
}

export function getMoodFallbackPalette(track?: Track | null): ExtractedPalette {
  const v = track?.valence ?? 0.55;
  const e = track?.energy ?? 0.6;
  const primary: RgbTriplet = [
    0.16 + v * 0.45,
    0.08 + (1 - Math.abs(v - 0.55)) * 0.14,
    0.34 + (1 - v) * 0.36,
  ];
  const secondary: RgbTriplet = [
    0.32 + e * 0.32,
    0.10 + (1 - e) * 0.18,
    0.45 + (1 - v) * 0.25,
  ];
  const accent: RgbTriplet = [
    0.58 + v * 0.32,
    0.14 + (1 - Math.abs(e - 0.5)) * 0.22,
    0.26 + (1 - v) * 0.48,
  ];
  return { primary, secondary, accent };
}

export function paletteToCss(palette: ExtractedPalette, alpha = 0.26): string {
  const [r1, g1, b1] = palette.primary.map((c) => Math.round(c * 255));
  const [r2, g2, b2] = palette.accent.map((c) => Math.round(c * 255));
  return `radial-gradient(ellipse at 18% 0%, rgba(${r1}, ${g1}, ${b1}, ${alpha}) 0%, rgba(${r2}, ${g2}, ${b2}, ${
    alpha * 0.65
  }) 38%, transparent 74%)`;
}

/**
 * Extracts 3 vibrant dominant RGB triplets from an artwork URL using an
 * offscreen canvas sampler, with clean mood-derived fallback on CORS blocks.
 */
export async function extractTrackPalette(track?: Track | null): Promise<ExtractedPalette> {
  if (!track) return getMoodFallbackPalette(null);

  const rawUrl = track.artworkUrl || track.artwork || '';
  const resolved = resolveApiUrl(rawUrl);
  const cacheKey = resolved || track.id;

  if (paletteCache.has(cacheKey)) {
    return paletteCache.get(cacheKey)!;
  }

  if (!resolved || typeof document === 'undefined') {
    const fb = getMoodFallbackPalette(track);
    paletteCache.set(cacheKey, fb);
    return fb;
  }

  return new Promise<ExtractedPalette>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';

    const finishFallback = () => {
      const fb = getMoodFallbackPalette(track);
      paletteCache.set(cacheKey, fb);
      resolve(fb);
    };

    const timer = window.setTimeout(finishFallback, 3500);

    img.onload = () => {
      window.clearTimeout(timer);
      try {
        const size = 16;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) return finishFallback();

        ctx.drawImage(img, 0, 0, size, size);
        const { data } = ctx.getImageData(0, 0, size, size);

        // Divide into 3 spatial buckets (upper-left, center, lower-right)weighted by vibrancy
        const buckets: Array<{ r: number; g: number; b: number; w: number }> = [
          { r: 0, g: 0, b: 0, w: 0.001 },
          { r: 0, g: 0, b: 0, w: 0.001 },
          { r: 0, g: 0, b: 0, w: 0.001 },
        ];

        for (let i = 0; i < data.length; i += 4) {
          const r = data[i] / 255;
          const g = data[i + 1] / 255;
          const b = data[i + 2] / 255;
          const a = data[i + 3] / 255;
          if (a < 0.25) continue;

          const lum = 0.299 * r + 0.587 * g + 0.114 * b;
          const sat = Math.max(r, g, b) - Math.min(r, g, b);
          // Skip near-pure black and blown white pixels unless forced
          if (lum < 0.06 || lum > 0.94) continue;

          const pixelIdx = i / 4;
          const bucketIdx = pixelIdx % 3;
          const weight = 0.35 + sat * 2.2 + (1 - Math.abs(lum - 0.5)) * 0.4;

          buckets[bucketIdx].r += r * weight;
          buckets[bucketIdx].g += g * weight;
          buckets[bucketIdx].b += b * weight;
          buckets[bucketIdx].w += weight;
        }

        const primary = boostSaturation([
          buckets[0].r / buckets[0].w,
          buckets[0].g / buckets[0].w,
          buckets[0].b / buckets[0].w,
        ]);
        const secondary = boostSaturation([
          buckets[1].r / buckets[1].w,
          buckets[1].g / buckets[1].w,
          buckets[1].b / buckets[1].w,
        ]);
        const accent = boostSaturation([
          buckets[2].r / buckets[2].w,
          buckets[2].g / buckets[2].w,
          buckets[2].b / buckets[2].w,
        ]);

        const result: ExtractedPalette = { primary, secondary, accent };
        paletteCache.set(cacheKey, result);
        resolve(result);
      } catch {
        // SecurityError if server doesn't send Access-Control-Allow-Origin
        finishFallback();
      }
    };

    img.onerror = () => {
      window.clearTimeout(timer);
      finishFallback();
    };

    img.src = resolved;
  });
}

export function useTrackPalette(track?: Track | null): ExtractedPalette {
  const [palette, setPalette] = useState<ExtractedPalette>(() => getMoodFallbackPalette(track));

  useEffect(() => {
    let active = true;
    const immediate = getMoodFallbackPalette(track);
    setPalette(immediate);

    if (!track) return;
    void extractTrackPalette(track).then((extracted) => {
      if (active) setPalette(extracted);
    });

    return () => {
      active = false;
    };
  }, [track?.id, track?.artworkUrl, track?.artwork, track?.valence, track?.energy]);

  return palette;
}
