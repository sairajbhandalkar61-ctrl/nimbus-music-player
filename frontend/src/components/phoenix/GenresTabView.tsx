import React, { useMemo } from 'react';
import { ArrowLeft, Compass, MoreVertical } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { usePlayerStore } from '../../store/usePlayerStore';
import { SortSpec, Track } from '../../types';
import { filterLibraryTracks, groupGenres } from '../../utils/phoenixLibrary';
import { SongArtwork } from '../SongArtwork';
import { PlayingEqualizer } from '../PlayingEqualizer';
import { ListHeader } from './ListHeader';

export const GenresTabView: React.FC = () => {
  const {
    catalogTracks,
    localTracks,
    offlineTracks,
    selectedGenreName,
    setSelectedGenreName,
    setPhoenixTab,
    phoenixSettings,
    phoenixSorts,
    hiddenTrackIds,
    currentTrack,
    isPlaying,
    updatePhoenixSort,
    setTrack,
    addMultipleToQueue,
    clearQueue,
    openHoldSheet,
  } = usePlayerStore(
    useShallow((s) => ({
      catalogTracks: s.catalogTracks,
      localTracks: s.localTracks,
      offlineTracks: s.offlineTracks,
      selectedGenreName: s.selectedGenreName,
      setSelectedGenreName: s.setSelectedGenreName,
      setPhoenixTab: s.setPhoenixTab,
      phoenixSettings: s.phoenixSettings,
      phoenixSorts: s.phoenixSorts,
      hiddenTrackIds: s.hiddenTrackIds,
      currentTrack: s.currentTrack,
      isPlaying: s.isPlaying,
      updatePhoenixSort: s.updatePhoenixSort,
      setTrack: s.setTrack,
      addMultipleToQueue: s.addMultipleToQueue,
      clearQueue: s.clearQueue,
      openHoldSheet: s.openHoldSheet,
    }))
  );

  const genres = useMemo(() => {
    const map = new Map<string, Track>();
    for (const t of [...localTracks, ...offlineTracks, ...catalogTracks]) {
      if (!map.has(t.id)) map.set(t.id, t);
    }
    const filtered = filterLibraryTracks(Array.from(map.values()), phoenixSettings, hiddenTrackIds);
    return groupGenres(filtered, phoenixSorts.genres);
  }, [localTracks, offlineTracks, catalogTracks, phoenixSettings, hiddenTrackIds, phoenixSorts.genres]);

  const activeGenre = useMemo(
    () =>
      selectedGenreName
        ? genres.find((g) => g.name.toLowerCase() === selectedGenreName.toLowerCase()) || null
        : null,
    [genres, selectedGenreName]
  );

  const playGenreFromIndex = async (list: Track[], idx: number) => {
    const chosen = list[idx];
    if (!chosen) return;
    clearQueue();
    const rest = [...list.slice(idx + 1), ...list.slice(0, idx)];
    if (rest.length > 0) addMultipleToQueue(rest);
    await setTrack(chosen, true, true);
  };

  if (activeGenre) {
    return (
      <div className="pb-10 select-none">
        <div className="px-4 sm:px-6 py-3 flex items-center gap-3">
          <button
            type="button"
            onClick={() => setSelectedGenreName(null)}
            className="p-2 -ml-2 rounded-full text-white/85 hover:text-white hover:bg-white/10 transition-colors"
            title="Back to Genres"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h2 className="text-[20px] sm:text-[22px] font-urban font-semibold text-white">
            {activeGenre.name}
          </h2>
        </div>

        <ListHeader
          count={activeGenre.tracks.length}
          onShuffle={() => {
            if (activeGenre.tracks.length === 0) return;
            void playGenreFromIndex(
              activeGenre.tracks,
              Math.floor(Math.random() * activeGenre.tracks.length)
            );
          }}
          onPlayAll={() => void playGenreFromIndex(activeGenre.tracks, 0)}
          sortSpec={phoenixSorts.genres}
          sortOptions={[
            { value: 'title', label: 'Title' },
            { value: 'date', label: 'Date' },
            { value: 'album', label: 'Album' },
            { value: 'artist', label: 'Artist' },
          ]}
          onSortChange={(next) =>
            updatePhoenixSort('genres', next as SortSpec<'title' | 'date' | 'album' | 'artist'>)
          }
        />

        <div className="divide-y divide-white/[0.03]">
          {activeGenre.tracks.map((track, idx) => {
            const active = currentTrack?.id === track.id;
            return (
              <div
                key={track.id}
                onClick={() => void playGenreFromIndex(activeGenre.tracks, idx)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  openHoldSheet({ track, mode: 'list' });
                }}
                className={`px-4 sm:px-6 py-2.5 flex items-center gap-3.5 cursor-pointer transition-colors ${
                  active ? 'bg-white/[0.08]' : 'hover:bg-white/[0.04]'
                }`}
              >
                <div className="w-12 h-12 rounded-[3px] overflow-hidden shadow-md flex-shrink-0">
                  <SongArtwork track={track} showVinylEffect={false} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className={`text-[15px] font-urban truncate ${active ? 'text-white font-semibold' : 'text-white/85'}`}>
                    {track.name}
                  </div>
                  <div className="text-xs font-urban text-white/50 truncate">{track.artists}</div>
                </div>
                <div className="flex items-center gap-2">
                  {active && <PlayingEqualizer isPlaying={isPlaying} />}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      openHoldSheet({ track, mode: 'list' });
                    }}
                    className="p-1.5 rounded-full text-white/40 hover:text-white hover:bg-white/10"
                    aria-label="Track options"
                  >
                    <MoreVertical className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="px-4 sm:px-6 pt-3 pb-10 space-y-4 select-none">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {genres.map((genre) => (
          <button
            key={genre.name}
            type="button"
            onClick={() => setSelectedGenreName(genre.name)}
            className="phoenix-glass h-36 sm:h-44 w-full rounded-[12px] flex flex-col items-center justify-center px-6 text-center hover:bg-white/[0.06] active:scale-[0.99] transition-all"
          >
            <span className="text-[20px] sm:text-[22px] font-urban font-semibold text-white">
              {genre.name}
            </span>
            <span className="text-xs font-urban text-white/45 mt-1">
              {genre.tracks.length} {genre.tracks.length === 1 ? 'Track' : 'Tracks'}
            </span>
          </button>
        ))}
      </div>

      {/* Quick link to Nimbus 114-genre Catalog */}
      <button
        type="button"
        onClick={() => setPhoenixTab('discover')}
        className="phoenix-glass w-full py-4 rounded-[12px] flex items-center justify-center gap-2 text-sm font-urban font-semibold text-[#02c9d3] hover:bg-white/[0.06] transition-colors"
      >
        <Compass className="w-4 h-4" />
        <span>Explore All 114 Genres &amp; 134k+ Tracks in Discover</span>
      </button>
    </div>
  );
};
