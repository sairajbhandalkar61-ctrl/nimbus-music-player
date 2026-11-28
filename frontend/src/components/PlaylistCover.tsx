import React from 'react';
import { ListMusic } from 'lucide-react';
import { Track } from '../types';
import { SongArtwork } from './SongArtwork';

interface PlaylistCoverProps {
  tracks: Track[];
  customCover?: string | null;
  className?: string;
}

/** Auto-generates a Spotify-style 2x2 mosaic cover from the first 4 unique covers (or renders custom upload). */
export const PlaylistCover: React.FC<PlaylistCoverProps> = ({
  tracks,
  customCover,
  className = 'w-44 h-44',
}) => {
  if (customCover) {
    return (
      <div className={`relative rounded-2xl overflow-hidden bg-zinc-900 border border-white/15 shadow-2xl ${className}`}>
        <img src={customCover} alt="Playlist cover" className="w-full h-full object-cover" />
      </div>
    );
  }

  const uniqueTracks: Track[] = [];
  const seen = new Set<string>();
  for (const t of tracks) {
    if (!t) continue;
    const key = t.artworkUrl || t.artwork || t.id;
    if (!seen.has(key)) {
      seen.add(key);
      uniqueTracks.push(t);
    }
    if (uniqueTracks.length >= 4) break;
  }

  if (uniqueTracks.length === 0) {
    return (
      <div
        className={`relative rounded-2xl overflow-hidden bg-gradient-to-br from-[#fa405e]/30 via-[#8b5cf6]/25 to-[#08080a] border border-white/15 flex items-center justify-center shadow-2xl ${className}`}
      >
        <ListMusic className="w-12 h-12 text-white/70" />
      </div>
    );
  }

  if (uniqueTracks.length < 4) {
    return (
      <div className={`relative rounded-2xl overflow-hidden bg-zinc-900 border border-white/15 shadow-2xl ${className}`}>
        <SongArtwork track={uniqueTracks[0]} className="w-full h-full" showVinylEffect={false} />
      </div>
    );
  }

  return (
    <div
      className={`relative rounded-2xl overflow-hidden bg-zinc-900 border border-white/15 grid grid-cols-2 grid-rows-2 shadow-2xl ${className}`}
    >
      {uniqueTracks.slice(0, 4).map((t) => (
        <SongArtwork key={t.id} track={t} className="w-full h-full" showVinylEffect={false} />
      ))}
    </div>
  );
};
