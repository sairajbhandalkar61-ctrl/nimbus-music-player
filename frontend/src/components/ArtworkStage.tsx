import React, { useRef, useState } from 'react';
import { motion, AnimatePresence, useMotionValue, useSpring, useTransform } from 'framer-motion';
import { Play, Pause } from 'lucide-react';
import { Track } from '../types';
import { SongArtwork } from './SongArtwork';
import { useTrackPalette } from '../utils/colorExtract';

interface ArtworkStageProps {
  track: Track | null;
  isPlaying: boolean;
  skipDirection: 1 | -1;
  onTogglePlay: () => void;
  onNext: () => void;
  onPrev: () => void;
  layoutId?: string;
}

/**
 * Apple Music-style album artwork stage featuring:
 * - Play (1.0) vs Pause (0.92) spring scale + color-matched drop-shadow glow
 * - Pointer-driven 3D perspective tilt (±6deg) & specular glass sheen on desktop hover
 * - Horizontal drag/swipe gesture with rubber-band resistance to skip Next / Prev
 */
export const ArtworkStage: React.FC<ArtworkStageProps> = ({
  track,
  isPlaying,
  skipDirection,
  onTogglePlay,
  onNext,
  onPrev,
  layoutId,
}) => {
  const cardRef = useRef<HTMLDivElement>(null);
  const palette = useTrackPalette(track);
  const [hovering, setHovering] = useState(false);
  const [sheenPos, setSheenPos] = useState({ x: 50, y: 50 });

  const tiltXRaw = useMotionValue(0);
  const tiltYRaw = useMotionValue(0);
  const rotateX = useSpring(tiltXRaw, { stiffness: 260, damping: 24 });
  const rotateY = useSpring(tiltYRaw, { stiffness: 260, damping: 24 });

  const dragX = useMotionValue(0);
  const dragOpacity = useTransform(dragX, [-160, 0, 160], [0.55, 1, 0.55]);

  const primaryRgb = palette.primary.map((c) => Math.round(c * 255)).join(',');
  const accentRgb = palette.accent.map((c) => Math.round(c * 255)).join(',');

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' || !cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / Math.max(rect.width, 1);
    const ny = (e.clientY - rect.top) / Math.max(rect.height, 1);
    // Max ±6deg perspective tilt
    tiltYRaw.set((nx - 0.5) * 12);
    tiltXRaw.set((0.5 - ny) * 12);
    setSheenPos({ x: nx * 100, y: ny * 100 });
  };

  const handlePointerLeave = () => {
    setHovering(false);
    tiltXRaw.set(0);
    tiltYRaw.set(0);
  };

  return (
    <div
      className="relative flex items-center justify-center w-full"
      style={{ perspective: '950px' }}
    >
      {/* Dynamic color-matched ambient glow halo */}
      <div
        className="absolute w-72 h-72 sm:w-88 sm:h-88 rounded-[42px] blur-3xl pointer-events-none transition-all duration-700"
        style={{
          background: `radial-gradient(circle, rgba(${accentRgb}, 0.55) 0%, rgba(${primaryRgb}, 0.35) 50%, transparent 78%)`,
          transform: isPlaying ? 'scale(1.06)' : 'scale(0.84)',
          opacity: isPlaying ? 0.85 : 0.32,
          willChange: 'transform, opacity',
        }}
      />

      <motion.div
        ref={cardRef}
        layoutId={layoutId}
        style={{
          rotateX,
          rotateY,
          x: dragX,
          opacity: dragOpacity,
          willChange: 'transform',
          boxShadow: isPlaying
            ? `0 34px 74px -12px rgba(0,0,0,0.85), 0 18px 46px -8px rgba(${accentRgb}, 0.42)`
            : `0 18px 36px -10px rgba(0,0,0,0.75), 0 8px 22px -6px rgba(${primaryRgb}, 0.18)`,
        }}
        animate={{
          scale: isPlaying ? 1.0 : 0.92,
        }}
        transition={{
          type: 'spring',
          stiffness: 290,
          damping: 25,
        }}
        drag="x"
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={0.32}
        onDragEnd={(_, info) => {
          if (info.offset.x <= -75 || info.velocity.x <= -420) {
            onNext();
          } else if (info.offset.x >= 75 || info.velocity.x >= 420) {
            onPrev();
          }
        }}
        onPointerEnter={() => setHovering(true)}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        onClick={onTogglePlay}
        className="group relative w-64 h-64 sm:w-80 sm:h-80 rounded-3xl overflow-hidden border border-white/15 cursor-grab active:cursor-grabbing bg-zinc-900 select-none"
      >
        <AnimatePresence mode="wait" custom={skipDirection}>
          <motion.div
            key={track?.id || 'empty-art'}
            initial={{
              opacity: 0,
              x: skipDirection * 42,
              scale: 0.94,
              filter: 'blur(6px)',
            }}
            animate={{
              opacity: 1,
              x: 0,
              scale: 1,
              filter: 'blur(0px)',
            }}
            exit={{
              opacity: 0,
              x: -skipDirection * 42,
              scale: 0.94,
              filter: 'blur(6px)',
            }}
            transition={{ type: 'spring', stiffness: 280, damping: 26 }}
            className="w-full h-full"
          >
            <SongArtwork
              track={track}
              className="w-full h-full object-cover pointer-events-none"
            />
          </motion.div>
        </AnimatePresence>

        {/* Pointer-driven diagonal specular glass sheen */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-opacity duration-300"
          style={{
            opacity: hovering ? 0.55 : 0.14,
            background: `radial-gradient(circle at ${sheenPos.x}% ${sheenPos.y}%, rgba(255,255,255,0.28) 0%, rgba(255,255,255,0.06) 28%, transparent 65%)`,
          }}
        />

        {/* Hover Play/Pause Center Overlay */}
        <div className="pointer-events-none absolute inset-0 bg-black/35 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center backdrop-blur-[1px]">
          <div className="w-14 h-14 rounded-full bg-white text-zinc-950 flex items-center justify-center shadow-2xl">
            {isPlaying ? (
              <Pause className="w-6 h-6 fill-zinc-950" />
            ) : (
              <Play className="w-6 h-6 fill-zinc-950 ml-0.5" />
            )}
          </div>
        </div>
      </motion.div>
    </div>
  );
};
