import React from 'react';
import { Pencil, Plus } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { usePlayerStore } from '../../store/usePlayerStore';

export const PlaylistsTabView: React.FC = () => {
  const {
    playlists,
    likedTracks,
    offlineTracks,
    openPlaylist,
    openVirtualMix,
    openAddPlaylistModal,
    setActiveView,
    setLibraryTab,
  } = usePlayerStore(
    useShallow((s) => ({
      playlists: s.playlists,
      likedTracks: s.likedTracks,
      offlineTracks: s.offlineTracks,
      openPlaylist: s.openPlaylist,
      openVirtualMix: s.openVirtualMix,
      openAddPlaylistModal: s.openAddPlaylistModal,
      setActiveView: s.setActiveView,
      setLibraryTab: s.setLibraryTab,
    }))
  );

  return (
    <div className="relative px-4 sm:px-6 pt-3 pb-24 space-y-4 select-none min-h-[60vh]">
      {/* Liked Songs Banner Card */}
      <button
        type="button"
        onClick={() =>
          openVirtualMix({
            title: 'Liked Songs',
            subtitle: `${likedTracks.length} favourite tracks`,
            tracks: likedTracks,
          })
        }
        className="phoenix-glass h-36 sm:h-44 w-full rounded-[12px] flex flex-col items-center justify-center px-6 text-center hover:bg-white/[0.06] active:scale-[0.99] transition-all"
      >
        <span className="text-[20px] sm:text-[22px] font-urban font-semibold text-white">
          Liked Songs
        </span>
        <span className="text-xs font-urban text-white/50 mt-1">
          {likedTracks.length} {likedTracks.length === 1 ? 'Track' : 'Tracks'}
        </span>
      </button>

      {/* User Playlists Banner Cards matching playlists.png */}
      {playlists.length === 0 ? (
        <div className="pt-8 flex justify-center">
          <button
            type="button"
            onClick={() => openAddPlaylistModal(true, { editPlaylistId: null })}
            className="phoenix-glass px-8 py-3.5 rounded-[12px] text-base font-urban font-semibold text-white hover:bg-white/[0.08] transition-colors"
          >
            Create Playlist
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {playlists.map((pl) => (
            <div
              key={pl.id}
              onClick={() => openPlaylist(pl.id)}
              onContextMenu={(e) => {
                e.preventDefault();
                openAddPlaylistModal(true, { editPlaylistId: pl.id });
              }}
              className="phoenix-glass relative h-36 sm:h-44 w-full rounded-[12px] flex flex-col items-center justify-center px-6 text-center cursor-pointer hover:bg-white/[0.06] active:scale-[0.99] transition-all group"
            >
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  openAddPlaylistModal(true, { editPlaylistId: pl.id });
                }}
                className="absolute top-3 right-3 p-2 rounded-full text-white/40 hover:text-white hover:bg-white/10 transition-colors"
                title="Modify / Rename / Delete Playlist"
                aria-label={`Edit ${pl.name}`}
              >
                <Pencil className="w-4 h-4" />
              </button>

              <span className="text-[20px] sm:text-[22px] font-urban font-semibold text-white">
                {pl.name}
              </span>
              <span className="text-xs font-urban text-white/50 mt-1">
                {pl.tracks.length} {pl.tracks.length === 1 ? 'Track' : 'Tracks'}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Offline Downloads & Device Files Shortcut */}
      <button
        type="button"
        onClick={() => {
          setLibraryTab('downloaded');
          setActiveView('library');
        }}
        className="phoenix-glass w-full py-3.5 rounded-[12px] text-xs sm:text-sm font-urban font-medium text-white/75 hover:text-white hover:bg-white/[0.06] transition-colors"
      >
        Offline Cache &amp; Local Folders Manager ({offlineTracks.length} downloaded)
      </button>

      {/* Centered Green + FAB matching playlists.png */}
      <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-30">
        <button
          type="button"
          onClick={() => openAddPlaylistModal(true, { editPlaylistId: null })}
          className="w-14 h-14 rounded-full bg-[#1DB954] hover:brightness-110 active:scale-95 text-black shadow-[0_6px_22px_rgba(29,185,84,0.45)] flex items-center justify-center transition-all"
          title="Create Playlist"
          aria-label="Create Playlist"
        >
          <Plus className="w-7 h-7 stroke-[2.5]" />
        </button>
      </div>
    </div>
  );
};
