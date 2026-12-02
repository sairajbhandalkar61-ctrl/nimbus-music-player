import React from 'react';
import { Music } from 'lucide-react';
import { resolveApiUrl } from '../../lib/config';

interface ArtistCollageProps {
  name: string;
  artworks: string[];
  circular?: boolean;
  className?: string;
}

export const ArtistCollage: React.FC<ArtistCollageProps> = ({
  name,
  artworks,
  circular = false,
  className = 'w-full aspect-square',
}) => {
  const urls = artworks
    .map((a) => resolveApiUrl(a))
    .filter((u): u is string => Boolean(u))
    .slice(0, 4);

  const shapeClass = circular ? 'rounded-full' : 'rounded-[12px]';
  const initial = (name || 'A').trim().charAt(0).toUpperCase();

  if (urls.length === 0) {
    return (
      <div
        className={`${className} ${shapeClass} bg-gradient-to-br from-zinc-800 via-zinc-900 to-black border border-white/10 flex flex-col items-center justify-center overflow-hidden shadow-md`}
      >
        <Music className="w-6 h-6 text-white/40 mb-1" />
        <span className="text-lg font-urban font-bold text-white/75">{initial}</span>
      </div>
    );
  }

  if (urls.length === 1) {
    return (
      <div className={`${className} ${shapeClass} overflow-hidden bg-zinc-900 shadow-md`}>
        <img src={urls[0]} alt={name} className="w-full h-full object-cover" loading="lazy" />
      </div>
    );
  }

  if (urls.length === 2) {
    return (
      <div className={`${className} ${shapeClass} overflow-hidden grid grid-rows-2 bg-zinc-900 shadow-md`}>
        <img src={urls[0]} alt="" className="w-full h-full object-cover" loading="lazy" />
        <img src={urls[1]} alt="" className="w-full h-full object-cover" loading="lazy" />
      </div>
    );
  }

  if (urls.length === 3) {
    return (
      <div className={`${className} ${shapeClass} overflow-hidden grid grid-rows-2 bg-zinc-900 shadow-md`}>
        <div className="grid grid-cols-2 w-full h-full">
          <img src={urls[0]} alt="" className="w-full h-full object-cover" loading="lazy" />
          <img src={urls[1]} alt="" className="w-full h-full object-cover" loading="lazy" />
        </div>
        <img src={urls[2]} alt="" className="w-full h-full object-cover" loading="lazy" />
      </div>
    );
  }

  return (
    <div className={`${className} ${shapeClass} overflow-hidden grid grid-cols-2 grid-rows-2 bg-zinc-900 shadow-md`}>
      {urls.map((u, idx) => (
        <img key={idx} src={u} alt="" className="w-full h-full object-cover" loading="lazy" />
      ))}
    </div>
  );
};
