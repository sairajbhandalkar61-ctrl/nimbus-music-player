import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Check, ListMusic, Trash2 } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { usePlayerStore } from '../../store/usePlayerStore';
import { Track } from '../../types';
import { filterLibraryTracks, sortTracks } from '../../utils/phoenixLibrary';
import { SongArtwork } from '../SongArtwork';

export const AddPlaylistModal: React.FC = () => {
  const {
    addPlaylistModal,
    openAddPlaylistModal,
    playlists,
    catalogTracks,
    localTracks,
    offlineTracks,
    phoenixSettings,
    hiddenTrackIds,
    createPlaylist,
    updatePlaylistDetails,
    deletePlaylist,
    addTrackToPlaylist,
    removeTrackFromPlaylist,
    showToast,
  } = usePlayerStore(
    useShallow((s) => ({
      addPlaylistModal: s.addPlaylistModal,
      openAddPlaylistModal: s.openAddPlaylistModal,
      playlists: s.playlists,
      catalogTracks: s.catalogTracks,
      localTracks: s.localTracks,
      offlineTracks: s.offlineTracks,
      phoenixSettings: s.phoenixSettings,
      hiddenTrackIds: s.hiddenTrackIds,
      createPlaylist: s.createPlaylist,
      updatePlaylistDetails: s.updatePlaylistDetails,
      deletePlaylist: s.deletePlaylist,
      addTrackToPlaylist: s.addTrackToPlaylist,
      removeTrackFromPlaylist: s.removeTrackFromPlaylist,
      showToast: s.showToast,
    }))
  );

  const editingPlaylist = useMemo(
    () =>
      addPlaylistModal.editPlaylistId
        ? playlists.find((p) => p.id === addPlaylistModal.editPlaylistId) || null
        : null,
    [addPlaylistModal.editPlaylistId, playlists]
  );

  const [name, setName] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const allTracks = useMemo(() => {
    const map = new Map<string, Track>();
    for (const t of [...localTracks, ...offlineTracks, ...catalogTracks]) {
      if (!map.has(t.id)) map.set(t.id, t);
    }
    return sortTracks(
      filterLibraryTracks(Array.from(map.values()), phoenixSettings, hiddenTrackIds),
      { by: 'title', dir: 'asc' }
    );
  }, [localTracks, offlineTracks, catalogTracks, phoenixSettings, hiddenTrackIds]);

  useEffect(() => {
    if (!addPlaylistModal.open) return;
    if (editingPlaylist) {
      setName(editingPlaylist.name);
      setSelectedIds(new Set(editingPlaylist.tracks.map((t) => t.id)));
    } else {
      setName('');
      const initial = new Set<string>();
      if (addPlaylistModal.prefillTrack) initial.add(addPlaylistModal.prefillTrack.id);
      setSelectedIds(initial);
    }
  }, [addPlaylistModal, editingPlaylist]);

  if (!addPlaylistModal.open) return null;

  const toggleId = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleSave = () => {
    const clean = name.trim();
    if (!clean) {
      showToast('Enter a playlist name', 'error');
      return;
    }
    const chosenTracks = allTracks.filter((t) => selectedIds.has(t.id));
    if (editingPlaylist) {
      updatePlaylistDetails(editingPlaylist.id, clean, editingPlaylist.description, editingPlaylist.customCover);
      const prevIds = new Set(editingPlaylist.tracks.map((t) => t.id));
      for (const t of chosenTracks) {
        if (!prevIds.has(t.id)) addTrackToPlaylist(editingPlaylist.id, t);
      }
      for (const oldT of editingPlaylist.tracks) {
        if (!selectedIds.has(oldT.id)) removeTrackFromPlaylist(editingPlaylist.id, oldT.id);
      }
      showToast('Playlist updated', 'success');
    } else {
      const pl = createPlaylist(clean, chosenTracks[0]);
      if (pl) {
        for (const t of chosenTracks.slice(1)) addTrackToPlaylist(pl.id, t);
      }
      showToast(`Created "${clean}"`, 'success');
    }
    openAddPlaylistModal(false);
  };

  const handleDelete = () => {
    if (!editingPlaylist) return;
    deletePlaylist(editingPlaylist.id);
    showToast(`Deleted "${editingPlaylist.name}"`, 'info');
    openAddPlaylistModal(false);
  };

  return (
    <div className="fixed inset-0 z-[82] bg-black/75 backdrop-blur-2xl text-white flex flex-col select-none">
      {/* Top Bar + Glass Playlist Name Input matching add_songs.dart */}
      <div className="px-4 sm:px-6 pt-4 pb-3 space-y-3 border-b border-white/10">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => openAddPlaylistModal(false)}
            className="p-2 -ml-2 rounded-full text-white hover:bg-white/10"
            aria-label="Back"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h2 className="text-lg font-urban font-semibold">
            {editingPlaylist ? 'Modify Playlist' : 'Create Playlist'}
          </h2>
        </div>

        <div className="phoenix-glass h-14 px-4 rounded-[12px] flex items-center gap-3">
          <ListMusic className="w-5 h-5 text-white/75 flex-shrink-0" />
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Playlist name..."
            autoFocus
            className="flex-1 bg-transparent text-white placeholder:text-white/40 text-sm sm:text-base font-urban outline-none"
          />
          {editingPlaylist && (
            <button
              type="button"
              onClick={handleDelete}
              className="p-2 -mr-2 rounded-full text-[#CB0047] hover:bg-white/10"
              title="Delete Playlist"
              aria-label="Delete Playlist"
            >
              <Trash2 className="w-5 h-5" />
            </button>
          )}
        </div>
      </div>

      {/* Checklist */}
      <div className="flex-1 overflow-y-auto pb-24 divide-y divide-white/[0.04]">
        {allTracks.map((track) => {
          const checked = selectedIds.has(track.id);
          return (
            <div
              key={track.id}
              onClick={() => toggleId(track.id)}
              className="px-4 sm:px-6 py-2.5 flex items-center gap-3.5 cursor-pointer hover:bg-white/[0.05] transition-colors"
            >
              <div className="w-11 h-11 rounded-[3px] overflow-hidden flex-shrink-0 shadow">
                <SongArtwork track={track} showVinylEffect={false} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-urban text-white/90 truncate">{track.name}</div>
                <div className="text-xs font-urban text-white/50 truncate">{track.artists}</div>
              </div>
              <div
                className={`w-5 h-5 rounded-[4px] border flex items-center justify-center transition-colors ${
                  checked ? 'bg-[#1DB954] border-[#1DB954] text-black' : 'border-white/35 bg-transparent'
                }`}
              >
                {checked && <Check className="w-3.5 h-3.5 stroke-[3]" />}
              </div>
            </div>
          );
        })}
      </div>

      {/* Centered Green CREATE / MODIFY FAB */}
      <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[84]">
        <button
          type="button"
          onClick={handleSave}
          className="px-8 py-3 rounded-full bg-[#1DB954] hover:brightness-110 active:scale-95 text-black font-urban font-bold text-sm tracking-wider shadow-[0_8px_24px_rgba(29,185,84,0.4)] transition-all"
        >
          {editingPlaylist ? 'MODIFY' : 'CREATE'} ({selectedIds.size})
        </button>
      </div>
    </div>
  );
};
