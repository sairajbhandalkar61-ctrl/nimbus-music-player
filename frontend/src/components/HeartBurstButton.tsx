import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Heart } from 'lucide-react';

interface HeartBurstButtonProps {
  liked: boolean;
  onToggle: () => void;
  className?: string;
  iconClassName?: string;
  title?: string;
}

const ANGLES = [0, 60, 120, 180, 240, 300];

/** Spring-pop Like button with radiating rose particles on activation. */
export const HeartBurstButton: React.FC<HeartBurstButtonProps> = ({
  liked,
  onToggle,
  className = '',
  iconClassName = 'w-4 h-4',
  title = 'Like',
}) => {
  const [burstKey, setBurstKey] = useState(0);

  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!liked) {
      setBurstKey((k) => k + 1);
    }
    onToggle();
  };

  return (
    <button
      onClick={handleClick}
      className={`relative inline-flex items-center justify-center transition-colors ${className}`}
      title={title}
      aria-label={title}
    >
      <motion.div
        key={liked ? `liked-${burstKey}` : 'unliked'}
        initial={liked ? { scale: 0.72 } : false}
        animate={{ scale: 1 }}
        whileTap={{ scale: 0.85 }}
        transition={{ type: 'spring', stiffness: 520, damping: 18 }}
      >
        <Heart
          className={`${iconClassName} transition-colors ${
            liked ? 'text-[#fa405e] fill-[#fa405e]' : 'text-zinc-400 hover:text-white'
          }`}
        />
      </motion.div>

      <AnimatePresence>
        {burstKey > 0 && liked && (
          <div key={burstKey} className="absolute inset-0 pointer-events-none flex items-center justify-center">
            {ANGLES.map((deg) => {
              const rad = (deg * Math.PI) / 180;
              return (
                <motion.span
                  key={deg}
                  initial={{ x: 0, y: 0, scale: 1, opacity: 1 }}
                  animate={{
                    x: Math.cos(rad) * 14,
                    y: Math.sin(rad) * 14,
                    scale: 0,
                    opacity: 0,
                  }}
                  transition={{ duration: 0.45, ease: 'easeOut' }}
                  className="absolute w-1 h-1 rounded-full bg-[#fa405e]"
                />
              );
            })}
          </div>
        )}
      </AnimatePresence>
    </button>
  );
};
