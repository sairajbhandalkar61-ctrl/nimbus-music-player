import React from 'react';
import { Track } from '../types';
import { getTrackSourceBadge } from '../audio/UnifiedPlaybackController';
import { SourceBadgeType } from '../audio/adapters/types';

interface SourceBadgeProps {
  track?: Track | null;
  badge?: SourceBadgeType;
  size?: 'xs' | 'sm';
  className?: string;
}

const BADGE_STYLES: Record<SourceBadgeType, string> = {
  'BUILT-IN': 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300',
  ONLINE: 'bg-cyan-500/20 border-cyan-400/40 text-cyan-300',
  YOUTUBE: 'bg-red-500/20 border-red-500/45 text-red-300',
  LOCAL: 'bg-sky-500/15 border-sky-400/35 text-sky-300',
  'APPLE MUSIC': 'bg-[#fa405e]/20 border-[#fa405e]/45 text-[#fda4af]',
  FULL: 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300',
  ARCHIVE: 'bg-violet-500/15 border-violet-400/35 text-violet-300',
  LIVE: 'bg-rose-500/20 border-rose-500/45 text-rose-300',
  PREVIEW: 'bg-white/[0.06] border-white/10 text-zinc-400',
};

const LABEL_MAP: Record<'xs' | 'sm', Record<SourceBadgeType, string>> = {
  xs: {
    'BUILT-IN': 'BUILT-IN',
    ONLINE: 'ONLINE',
    YOUTUBE: 'YOUTUBE',
    LOCAL: 'LOCAL',
    'APPLE MUSIC': 'APPLE MUSIC',
    FULL: 'FULL',
    ARCHIVE: 'ARCHIVE',
    LIVE: 'LIVE',
    PREVIEW: 'PREVIEW',
  },
  sm: {
    'BUILT-IN': 'BUILT-IN OFFLINE',
    ONLINE: 'LICENSED ONLINE',
    YOUTUBE: 'YOUTUBE MUSIC',
    LOCAL: 'LOCAL AUDIO',
    'APPLE MUSIC': 'APPLE MUSIC',
    FULL: 'FULL SONG',
    ARCHIVE: 'ARCHIVE AUDIO',
    LIVE: 'LIVE RADIO',
    PREVIEW: '30S PREVIEW',
  },
};

export const SourceBadge: React.FC<SourceBadgeProps> = ({
  track,
  badge,
  size = 'xs',
  className = '',
}) => {
  const resolved = badge || getTrackSourceBadge(track);
  const style = BADGE_STYLES[resolved];
  const label = LABEL_MAP[size][resolved];

  return (
    <span
      className={`rounded font-mono font-bold uppercase flex-shrink-0 border inline-flex items-center gap-1 ${
        size === 'sm' ? 'px-2 py-0.5 text-[10px] rounded-full' : 'px-1.5 py-[1px] text-[9px]'
      } ${style} ${className}`}
    >
      {resolved === 'LIVE' && (
        <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse" />
      )}
      {label}
    </span>
  );
};
