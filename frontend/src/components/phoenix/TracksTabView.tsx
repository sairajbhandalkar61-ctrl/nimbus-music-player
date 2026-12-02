import React, { useMemo, useRef } from 'react';
import { MoreVertical } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { usePlayerStore } from '../../store/usePlayerStore';
import { SortSpec, Track } from '../../types';
import { filterLibraryTracks, sortTracks } from '../../utils/phoenixLibrary';
import { SongArtwork } from '../SongArtwork';
import { PlayingEqualizer } from '../PlayingEqualizer';
import { ListHeader } from './ListHeader';
import { AwakeningLoader } from './GlassToast';

export const TracksTabView: React.FC = () => {
  const {
    catalogTracks,
    localTracks,
    offlineTracks,
    currentTrack,
    isPlaying,
    isRefreshingCatalog,
    phoenixSettings,
    phoenixSorts,
    hiddenTrackIds,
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
      currentTrack: s.currentTrack,
      isPlaying: s.isPlaying,
      isRefreshingCatalog: s.isRefreshingCatalog,
      phoenixSettings: s.phoenixSettings,
      phoenixSorts: s.phoenixSorts,
      hiddenTrackIds: s.hiddenTrackIds,
      updatePhoenixSort: s.updatePhoenixSort,
      setTrack: s.setTrack,
      addMultipleToQueue: s.addMultipleToQueue,
      clearQueue: s.clearQueue,
      openHoldSheet: s.openHoldSheet,
    }))
  );

  const holdTimerRef = useRef<number | null>(null);

  const tracks = useMemo(() => {
    const map = new Map<string, Track>();
    for (const t of [...localTracks, ...offlineTracks, ...catalogTracks]) {
      if (!map.has(t.id)) map.set(t.id, t);
    }
    const filtered = filterLibraryTracks(Array.from(map.values()), phoenixSettings, hiddenTrackIds);
    return sortTracks(filtered, phoenixSorts.tracks);
  }, [localTracks, offlineTracks, catalogTracks, phoenixSettings, hiddenTrackIds, phoenixSorts.tracks]);

  const playFromIndex = async (list: Track[], idx: number) => {
    const chosen = list[idx];
    if (!chosen) return;
    clearQueue();
    const rest = [...list.slice(idx + 1), ...list.slice(0, idx)];
    if (rest.length > 0) addMultipleToQueue(rest);
    await setTrack(chosen, true, true);
  };

  const handleShuffleAll = async () => {
    if (tracks.length === 0) return;
    const randIdx = Math.floor(Math.random() * tracks.length);
    await playFromIndex(tracks, randIdx);
  };

  const handlePlayAll = async () => {
    if (tracks.length === 0) return;
    await playFromIndex(tracks, 0);
  };

  const startTouchHold = (track: Track) => {
    if (holdTimerRef.current) window.clearTimeout(holdTimerRef.current);
    holdTimerRef.current = window.setTimeout(() => {
      openHoldSheet({ track, mode: 'list' });
    }, 480);
  };

  const clearTouchHold = () => {
    if (holdTimerRef.current) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  };

  if (isRefreshingCatalog && tracks.length === 0) {
    return <AwakeningLoader />;
  }

  return (
    <div className="pb-10 select-none">
      <ListHeader
        count={tracks.length}
        onShuffle={() => void handleShuffleAll()}
        onPlayAll={() => void handlePlayAll()}
        sortSpec={phoenixSorts.tracks}
        sortOptions={[
          { value: 'title', label: 'Title' },
          { value: 'date', label: 'Date' },
          { value: 'album', label: 'Album' },
          { value: 'artist', label: 'Artist' },
        ]}
        onSortChange={(next) =>
          updatePhoenixSort('tracks', next as SortSpec<'title' | 'date' | 'album' | 'artist'>)
        }
      />

      {tracks.length === 0 ? (
        <div className="py-16 px-6 text-center text-white/60 text-sm font-urban">
          No tracks match your current filters. Adjust filters in Settings or add local audio files.
        </div>
      ) : (
        <div className="divide-y divide-white/[0.03]">
          {tracks.map((track, idx) => {
            const active = currentTrack?.id === track.id;
            const artSizeClass = phoenixSettings.squareArt ? 'w-12 h-12' : 'w-16 h-11';
            return (
              <div
                key={track.id}
                onClick={() => void playFromIndex(tracks, idx)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  openHoldSheet({ track, mode: 'list' });
                }}
                onTouchStart={() => startTouchHold(track)}
                onTouchEnd={clearTouchHold}
                onTouchMove={clearTouchHold}
                className={`track-row-virtual px-4 sm:px-6 py-2.5 flex items-center gap-3.5 cursor-pointer transition-colors ${
                  active ? 'bg-white/[0.07]' : 'hover:bg-white/[0.04]'
                }`}
              >
                <div
                  className={`${artSizeClass} rounded-[3px] overflow-hidden shadow-md shadow-black/40 flex-shrink-0`}
                >
                  <SongArtwork track={track} showVinylEffect={false} />
                </div>

                <div className="min-w-0 flex-1">
                  <div
                    className={`text-[15px] font-urban leading-tight line-clamp-2 drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)] ${
                      active ? 'text-white font-semibold' : 'text-white/85 font-normal'
                    }`}
                  >
                    {track.name}
                  </div>
                  <div className="text-[12.5px] font-urban text-white/50 truncate mt-0.5">
                    {track.artists}
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-shrink-0">
                  {active && <PlayingEqualizer isPlaying={isPlaying} />}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      openHoldSheet({ track, mode: 'list' });
                    }}
                    className="p-1.5 rounded-full text-white/40 hover:text-white hover:bg-white/10 transition-colors"
                    title="Track Options"
                    aria-label={`Options for ${track.name}`}
                  >
                    <MoreVertical className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
