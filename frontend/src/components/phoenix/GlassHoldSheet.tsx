import React, { useState } from 'react';
import { ChevronLeft } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { usePlayerStore } from '../../store/usePlayerStore';
import { audioEngine } from '../../audio/audioEngine';
import { resolveApiUrl } from '../../lib/config';
import { isTrackOfflineDownloadable } from '../../lib/offlineCache';
import {
  generateShareCardBlob,
  generateWallpaperBlob,
  getAudiophileSpecLine,
  triggerBlobDownload,
} from '../../utils/phoenixLibrary';
import { globalArtworkCache } from '../SongArtwork';

export const GlassHoldSheet: React.FC = () => {
  const {
    holdSheetState,
    openHoldSheet,
    likedTracks,
    playlists,
    offlineTracks,
    toggleLike,
    setTrack,
    playNextInQueue,
    addToQueue,
    addTrackToPlaylist,
    startSongRadio,
    openArtist,
    openAudioDna,
    openEditSongTool,
    openRingtoneTool,
    downloadTrackOffline,
    removeOfflineDownload,
    hideTrack,
    removeLocalTrack,
    openAddPlaylistModal,
    updatePhoenixSettings,
    showToast,
  } = usePlayerStore(
    useShallow((s) => ({
      holdSheetState: s.holdSheetState,
      openHoldSheet: s.openHoldSheet,
      likedTracks: s.likedTracks,
      playlists: s.playlists,
      offlineTracks: s.offlineTracks,
      toggleLike: s.toggleLike,
      setTrack: s.setTrack,
      playNextInQueue: s.playNextInQueue,
      addToQueue: s.addToQueue,
      addTrackToPlaylist: s.addTrackToPlaylist,
      startSongRadio: s.startSongRadio,
      openArtist: s.openArtist,
      openAudioDna: s.openAudioDna,
      openEditSongTool: s.openEditSongTool,
      openRingtoneTool: s.openRingtoneTool,
      downloadTrackOffline: s.downloadTrackOffline,
      removeOfflineDownload: s.removeOfflineDownload,
      hideTrack: s.hideTrack,
      removeLocalTrack: s.removeLocalTrack,
      openAddPlaylistModal: s.openAddPlaylistModal,
      updatePhoenixSettings: s.updatePhoenixSettings,
      showToast: s.showToast,
    }))
  );

  const [pickingPlaylist, setPickingPlaylist] = useState(false);

  if (!holdSheetState) return null;

  const { track, mode } = holdSheetState;
  const isLiked = likedTracks.some((t) => t.id === track.id);
  const isOffline = offlineTracks.some((t) => t.id === track.id);
  const downloadable = isTrackOfflineDownloadable(track);
  const primaryArtist = (track.artists || 'Unknown Artist').split(',')[0].trim();
  const artSrc =
    resolveApiUrl(track.artworkUrl ?? track.artwork) || globalArtworkCache.get(track.id) || null;

  const closeAll = () => {
    setPickingPlaylist(false);
    openHoldSheet(null);
  };

  const handleShareTrack = async () => {
    const shareText = `${track.name} — ${track.artists}${track.album ? ` (${track.album})` : ''}`;
    const url = track.youtube_video_id
      ? `https://www.youtube.com/watch?v=${track.youtube_video_id}`
      : track.trackViewUrl || window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({ title: track.name, text: shareText, url });
        closeAll();
        return;
      } catch {
        // user cancelled or unsupported
      }
    }
    try {
      await navigator.clipboard.writeText(`${shareText}\n${url}`);
      showToast('Copied track details to clipboard', 'success');
    } catch {
      showToast('Unable to share track on this device', 'error');
    }
    closeAll();
  };

  const handleShareNowPlayingCard = async () => {
    try {
      const sr = audioEngine.getAudioContext()?.sampleRate || 44100;
      const blob = await generateShareCardBlob(track, artSrc, getAudiophileSpecLine(track, sr));
      if (!blob) throw new Error('Canvas unavailable');
      const file = new File([blob], `${track.name.replace(/[^\w\-]+/g, '_')}-nimbus.png`, {
        type: 'image/png',
      });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: track.name });
      } else {
        triggerBlobDownload(blob, `${track.name.replace(/[^\w\-]+/g, '_')}-nowplaying.png`);
        showToast('Saved Now Playing card image', 'success');
      }
    } catch {
      showToast('Could not generate share card', 'error');
    }
    closeAll();
  };

  const handleSaveWallpaper = async () => {
    try {
      const blob = await generateWallpaperBlob(track, artSrc);
      if (!blob) throw new Error('Wallpaper render failed');
      triggerBlobDownload(blob, `${track.name.replace(/[^\w\-]+/g, '_')}-wallpaper.png`);
      showToast('Saved blurred artwork wallpaper PNG', 'success');
    } catch {
      showToast('Unable to save wallpaper image', 'error');
    }
    closeAll();
  };

  const handleSetHomeBackdrop = () => {
    if (!artSrc) {
      showToast('This track has no artwork image', 'error');
      closeAll();
      return;
    }
    updatePhoenixSettings({
      customHomeBackdropUrl: artSrc,
      dynamicArtBg: true,
      backgroundMode: 'artwork',
    });
    showToast('Applied artwork as Home Screen backdrop', 'success');
    closeAll();
  };

  const handleRemoveOrDelete = async () => {
    if (track.isLocal && !track.id.startsWith('nimbus_')) {
      await removeLocalTrack(track.id);
      showToast('Deleted local imported track', 'info');
    } else {
      hideTrack(track.id);
    }
    closeAll();
  };

  const actions: Array<{ label: string; onClick: () => void; danger?: boolean }> =
    mode === 'nowplaying'
      ? [
          { label: 'Share Now Playing', onClick: () => void handleShareNowPlayingCard() },
          {
            label: isLiked ? 'Remove From Liked Songs' : 'Add to Liked Songs',
            onClick: () => {
              toggleLike(track);
              showToast(isLiked ? 'Removed from Liked Songs' : 'Added to Liked Songs', 'success');
              closeAll();
            },
          },
          {
            label: 'Add To PlayList',
            onClick: () => {
              if (playlists.length === 0) {
                closeAll();
                openAddPlaylistModal(true, { prefillTrack: track });
              } else {
                setPickingPlaylist(true);
              }
            },
          },
          { label: 'Share File / Link', onClick: () => void handleShareTrack() },
          {
            label: 'Edit File',
            onClick: () => {
              closeAll();
              openEditSongTool(track);
            },
          },
          {
            label: 'Set Ringtone',
            onClick: () => {
              closeAll();
              openRingtoneTool(track);
            },
          },
          { label: 'Save Wallpaper', onClick: () => void handleSaveWallpaper() },
          { label: 'Set As Home Screen', onClick: handleSetHomeBackdrop },
          {
            label: 'View Audio DNA',
            onClick: () => {
              closeAll();
              openAudioDna(track);
            },
          },
          { label: 'Hide / Delete', onClick: () => void handleRemoveOrDelete(), danger: true },
        ]
      : [
          {
            label: 'Play Now',
            onClick: () => {
              void setTrack(track, true, true);
              closeAll();
            },
          },
          {
            label: 'Play Next',
            onClick: () => {
              playNextInQueue(track);
              showToast('Playing next', 'success');
              closeAll();
            },
          },
          {
            label: 'Add To Queue',
            onClick: () => {
              addToQueue(track);
              showToast('Added to queue', 'success');
              closeAll();
            },
          },
          {
            label: 'Add To PlayList',
            onClick: () => {
              if (playlists.length === 0) {
                closeAll();
                openAddPlaylistModal(true, { prefillTrack: track });
              } else {
                setPickingPlaylist(true);
              }
            },
          },
          {
            label: isLiked ? 'Remove From Liked Songs' : 'Add to Liked Songs',
            onClick: () => {
              toggleLike(track);
              showToast(isLiked ? 'Removed from Liked Songs' : 'Added to Liked Songs', 'success');
              closeAll();
            },
          },
          {
            label: 'Start Song Radio',
            onClick: () => {
              void startSongRadio(track);
              closeAll();
            },
          },
          {
            label: 'Go To Artist',
            onClick: () => {
              closeAll();
              openArtist(primaryArtist);
            },
          },
          ...(downloadable
            ? [
                {
                  label: isOffline ? 'Remove Offline Download' : 'Download Offline',
                  onClick: () => {
                    if (isOffline) void removeOfflineDownload(track.id);
                    else void downloadTrackOffline(track);
                    closeAll();
                  },
                },
              ]
            : []),
          { label: 'Share', onClick: () => void handleShareTrack() },
          {
            label: 'Set Ringtone',
            onClick: () => {
              closeAll();
              openRingtoneTool(track);
            },
          },
          {
            label: 'Edit',
            onClick: () => {
              closeAll();
              openEditSongTool(track);
            },
          },
          { label: 'Delete / Hide', onClick: () => void handleRemoveOrDelete(), danger: true },
        ];

  return (
    <div
      onClick={closeAll}
      className="fixed inset-0 z-[80] bg-black/55 backdrop-blur-md flex items-center justify-center p-5 select-none"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="phoenix-glass w-full max-w-[330px] max-h-[82vh] rounded-[12px] overflow-y-auto no-scrollbar py-2"
      >
        {pickingPlaylist ? (
          <div className="p-2 space-y-1">
            <button
              type="button"
              onClick={() => setPickingPlaylist(false)}
              className="w-full px-3 py-2 flex items-center gap-2 text-xs font-urban text-white/65 hover:text-white"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Back to options</span>
            </button>
            <div className="border-t border-white/10 my-1" />
            {playlists.map((pl) => (
              <button
                key={pl.id}
                type="button"
                onClick={() => {
                  const already = pl.tracks.some((t) => t.id === track.id);
                  if (already) {
                    showToast('Song already in playlist', 'error');
                  } else {
                    addTrackToPlaylist(pl.id, track);
                    showToast(`Added to ${pl.name}`, 'success');
                  }
                  closeAll();
                }}
                className="w-full h-12 px-4 text-center text-[15px] font-urban text-white/85 hover:text-white hover:bg-white/[0.08] rounded-lg transition-colors"
              >
                {pl.name}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                closeAll();
                openAddPlaylistModal(true, { prefillTrack: track });
              }}
              className="w-full h-12 px-4 text-center text-[15px] font-urban font-semibold text-[#1DB954] hover:bg-white/[0.08] rounded-lg transition-colors"
            >
              + Create New Playlist
            </button>
          </div>
        ) : (
          <div className="divide-y divide-white/[0.03]">
            {actions.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={item.onClick}
                className={`w-full h-12 px-5 flex items-center justify-center text-center text-[15px] font-urban transition-colors hover:bg-white/[0.08] ${
                  item.danger ? 'text-rose-300' : 'text-white/85 hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
