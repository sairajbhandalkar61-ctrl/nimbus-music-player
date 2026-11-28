import React from 'react';

interface PlayingEqualizerProps {
  isPlaying: boolean;
  className?: string;
}

/** 4-bar GPU-animated equalizer indicator rendered over active track thumbnails/rows. */
export const PlayingEqualizer: React.FC<PlayingEqualizerProps> = ({ isPlaying, className = '' }) => {
  const delays = ['0ms', '180ms', '90ms', '260ms'];
  return (
    <div
      className={`flex items-end justify-center gap-[2px] h-3.5 w-4 pointer-events-none ${className}`}
      aria-hidden="true"
    >
      {delays.map((delay, idx) => (
        <span
          key={idx}
          style={{ animationDelay: delay }}
          className={`w-[2.5px] h-full rounded-full bg-gradient-to-t from-[#fa405e] to-[#ffffff] ${
            isPlaying ? 'eq-bar' : 'eq-bar-paused opacity-70'
          }`}
        />
      ))}
    </div>
  );
};
