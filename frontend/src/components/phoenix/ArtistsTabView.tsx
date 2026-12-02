import React, { useMemo } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { usePlayerStore } from '../../store/usePlayerStore';
import { Track } from '../../types';
import { filterLibraryTracks, groupArtists } from '../../utils/phoenixLibrary';
import { ArtistCollage } from './ArtistCollage';

export const ArtistsTabView: React.FC = () => {
  const {
    catalogTracks,
    localTracks,
    offlineTracks,
    phoenixSettings,
    phoenixSorts,
    hiddenTrackIds,
    openArtist,
  } = usePlayerStore(
    useShallow((s) => ({
      catalogTracks: s.catalogTracks,
      localTracks: s.localTracks,
      offlineTracks: s.offlineTracks,
      phoenixSettings: s.phoenixSettings,
      phoenixSorts: s.phoenixSorts,
      hiddenTrackIds: s.hiddenTrackIds,
      openArtist: s.openArtist,
    }))
  );

  const artists = useMemo(() => {
    const map = new Map<string, Track>();
    for (const t of [...localTracks, ...offlineTracks, ...catalogTracks]) {
      if (!map.has(t.id)) map.set(t.id, t);
    }
    const filtered = filterLibraryTracks(Array.from(map.values()), phoenixSettings, hiddenTrackIds);
    return groupArtists(filtered, phoenixSorts.artists);
  }, [localTracks, offlineTracks, catalogTracks, phoenixSettings, hiddenTrackIds, phoenixSorts.artists]);

  return (
    <div className="px-4 sm:px-6 pt-3 pb-10 select-none">
      <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-5 gap-3.5 sm:gap-5">
        {artists.map((artist) => (
          <button
            key={artist.name}
            type="button"
            onClick={() => openArtist(artist.name)}
            className="text-center group flex flex-col items-center"
          >
            <ArtistCollage
              name={artist.name}
              artworks={artist.artworkCandidates}
              className="w-full aspect-square mb-2 group-hover:scale-[1.03] transition-transform"
            />
            <div className="text-[11px] sm:text-xs font-urban font-semibold uppercase tracking-wide text-white/90 line-clamp-2 leading-tight">
              {artist.name}
            </div>
          </button>
        ))}
      </div>
    </div>
  );
};
