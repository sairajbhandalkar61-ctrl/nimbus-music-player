import React, { useMemo } from 'react';
import { ArrowLeft, MoreVertical } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { usePlayerStore } from '../../store/usePlayerStore';
import { SortSpec, Track } from '../../types';
import { filterLibraryTracks, groupAlbums } from '../../utils/phoenixLibrary';
import { SongArtwork } from '../SongArtwork';
import { PlayingEqualizer } from '../PlayingEqualizer';
import { ListHeader } from './ListHeader';

export const AlbumsTabView: React.FC = () => {
  const {
    catalogTracks,
    localTracks,
    offlineTracks,
    selectedAlbumName,
    setSelectedAlbumName,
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
      selectedAlbumName: s.selectedAlbumName,
      setSelectedAlbumName: s.setSelectedAlbumName,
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

  const albums = useMemo(() => {
    const map = new Map<string, Track>();
    for (const t of [...localTracks, ...offlineTracks, ...catalogTracks]) {
      if (!map.has(t.id)) map.set(t.id, t);
    }
    const filtered = filterLibraryTracks(Array.from(map.values()), phoenixSettings, hiddenTrackIds);
    return groupAlbums(filtered, phoenixSorts.albums);
  }, [localTracks, offlineTracks, catalogTracks, phoenixSettings, hiddenTrackIds, phoenixSorts.albums]);

  const activeAlbum = useMemo(
    () =>
      selectedAlbumName
        ? albums.find((a) => a.name.toLowerCase() === selectedAlbumName.toLowerCase()) || null
        : null,
    [albums, selectedAlbumName]
  );

  const playAlbumFromIndex = async (list: Track[], idx: number) => {
    const chosen = list[idx];
    if (!chosen) return;
    clearQueue();
    const rest = [...list.slice(idx + 1), ...list.slice(0, idx)];
    if (rest.length > 0) addMultipleToQueue(rest);
    await setTrack(chosen, true, true);
  };

  if (activeAlbum) {
    return (
      <div className="pb-10 select-none">
        {/* Parallax Album Hero Header matching albums_inside.dart */}
        <div className="relative px-4 sm:px-6 pt-3 pb-7 flex flex-col items-center text-center">
          <button
            type="button"
            onClick={() => setSelectedAlbumName(null)}
            className="self-start p-2 -ml-2 mb-2 rounded-full text-white/85 hover:text-white hover:bg-white/10 transition-colors"
            title="Back to Albums"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <div className="w-48 h-48 sm:w-56 sm:h-56 rounded-[12px] overflow-hidden shadow-[0_12px_32px_rgba(0,0,0,0.55)] mb-4">
            <SongArtwork track={activeAlbum.tracks[0]} showVinylEffect={false} />
          </div>

          <h2 className="text-[20px] sm:text-[22px] font-urban font-semibold text-white max-w-md leading-snug">
            {activeAlbum.name}
          </h2>
          <p className="text-xs sm:text-sm font-urban text-white/55 mt-1">{activeAlbum.artist}</p>
        </div>

        <ListHeader
          count={activeAlbum.tracks.length}
          onShuffle={() => {
            if (activeAlbum.tracks.length === 0) return;
            const r = Math.floor(Math.random() * activeAlbum.tracks.length);
            void playAlbumFromIndex(activeAlbum.tracks, r);
          }}
          onPlayAll={() => void playAlbumFromIndex(activeAlbum.tracks, 0)}
          sortSpec={phoenixSorts.albums}
          sortOptions={[
            { value: 'date', label: 'Date' },
            { value: 'title', label: 'Title' },
          ]}
          onSortChange={(next) => updatePhoenixSort('albums', next as SortSpec<'date' | 'title'>)}
        />

        {/* Clean text-only rows matching albums_inside.dart */}
        <div className="divide-y divide-white/[0.04]">
          {activeAlbum.tracks.map((track, idx) => {
            const playing = currentTrack?.id === track.id;
            return (
              <div
                key={track.id}
                onClick={() => void playAlbumFromIndex(activeAlbum.tracks, idx)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  openHoldSheet({ track, mode: 'list' });
                }}
                className={`px-5 py-3.5 flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                  playing ? 'bg-white/[0.08]' : 'hover:bg-white/[0.04]'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className={`text-[15px] font-urban truncate ${playing ? 'text-white font-semibold' : 'text-white/85'}`}>
                    {track.name}
                  </div>
                  <div className="text-xs font-urban text-white/45 truncate mt-0.5">{track.artists}</div>
                </div>
                <div className="flex items-center gap-2">
                  {playing && <PlayingEqualizer isPlaying={isPlaying} />}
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
    <div className="px-4 sm:px-6 pt-3 pb-10 select-none">
      <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-5 gap-3.5 sm:gap-5">
        {albums.map((alb) => (
          <button
            key={alb.name}
            type="button"
            onClick={() => setSelectedAlbumName(alb.name)}
            className="text-center group flex flex-col items-center"
          >
            <div className="w-full aspect-square rounded-[12px] overflow-hidden shadow-[0_6px_18px_rgba(0,0,0,0.45)] mb-2 group-hover:scale-[1.03] transition-transform">
              <SongArtwork track={alb.tracks[0]} showVinylEffect={false} />
            </div>
            <div className="text-[11px] sm:text-xs font-urban font-semibold uppercase tracking-wide text-white/90 line-clamp-2 leading-tight">
              {alb.name}
            </div>
          </button>
        ))}
      </div>
    </div>
  );
};
