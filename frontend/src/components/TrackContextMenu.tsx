import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ListStart,
  ListPlus,
  Plus,
  Radio,
  User,
  Download,
  CheckCircle2,
  Activity,
  Trash2,
  ChevronRight,
  Share2,
} from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { usePlayerStore } from '../store/usePlayerStore';
import { isTrackOfflineDownloadable } from '../lib/offlineCache';

export const TrackContextMenu: React.FC = () => {
  const {
    contextMenu,
    closeContextMenu,
    playNextInQueue,
    addToQueue,
    playlists,
    addTrackToPlaylist,
    removeTrackFromPlaylist,
    startSongRadio,
    openArtist,
    downloadTrackOffline,
    offlineTracks,
    removeOfflineDownload,
    openAudioDna,
  } = usePlayerStore(
    useShallow((s) => ({
      contextMenu: s.contextMenu,
      closeContextMenu: s.closeContextMenu,
      playNextInQueue: s.playNextInQueue,
      addToQueue: s.addToQueue,
      playlists: s.playlists,
      addTrackToPlaylist: s.addTrackToPlaylist,
      removeTrackFromPlaylist: s.removeTrackFromPlaylist,
      startSongRadio: s.startSongRadio,
      openArtist: s.openArtist,
      downloadTrackOffline: s.downloadTrackOffline,
      offlineTracks: s.offlineTracks,
      removeOfflineDownload: s.removeOfflineDownload,
      openAudioDna: s.openAudioDna,
    }))
  );

  const [showPlaylists, setShowPlaylists] = useState(false);
  const [copiedInfo, setCopiedInfo] = useState(false);

  useEffect(() => {
    if (!contextMenu) {
      setShowPlaylists(false);
      setCopiedInfo(false);
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeContextMenu();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [contextMenu, closeContextMenu]);

  if (!contextMenu) return null;

  const { track, x, y, playlistId } = contextMenu;
  const primaryArtist = (track.artists || track.artist || 'Unknown Artist').split(',')[0].trim();
  const isOffline = offlineTracks.some((t) => t.id === track.id);
  const isBundledBuiltin =
    track.provider === 'nimbus_builtin' ||
    track.source === 'nimbus_builtin' ||
    track.id.startsWith('nimbus_');
  const isDownloadable = isTrackOfflineDownloadable(track);

  const handleShareTrack = async () => {
    const title = track.name || track.title || 'Track';
    const artist = track.artists || track.artist || 'Unknown Artist';
    const ytLink = track.youtube_video_id
      ? `https://www.youtube.com/watch?v=${track.youtube_video_id}`
      : '';
    const summary = ytLink
      ? `${title} — ${artist}\n${ytLink}\nPlaying in Nimbus Music`
      : `${title} — ${artist} (${track.genre || track.source || 'Nimbus'})`;

    try {
      if (typeof navigator !== 'undefined' && navigator.share) {
        await navigator.share({ title, text: summary, url: ytLink || undefined });
        closeContextMenu();
        return;
      }
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(summary);
      }
      setCopiedInfo(true);
      window.setTimeout(() => {
        closeContextMenu();
      }, 650);
    } catch {
      closeContextMenu();
    }
  };

  // Clamp floating coordinates inside viewport
  const menuW = 244;
  const menuH = 380;
  const left = typeof window !== 'undefined' ? Math.max(12, Math.min(x, window.innerWidth - menuW - 12)) : x;
  const top = typeof window !== 'undefined' ? Math.max(12, Math.min(y, window.innerHeight - menuH - 12)) : y;

  return (
    <AnimatePresence>
      <div
        className="fixed inset-0 z-[70] select-none"
        onClick={closeContextMenu}
        onContextMenu={(e) => {
          e.preventDefault();
          closeContextMenu();
        }}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.94, y: -4 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.94 }}
          transition={{ duration: 0.14 }}
          style={{ left, top, width: menuW }}
          onClick={(e) => e.stopPropagation()}
          className="fixed rounded-2xl glass-dark border border-white/15 shadow-2xl p-1.5 text-xs text-zinc-200 space-y-0.5"
        >
          <div className="px-2.5 py-1.5 border-b border-white/10 mb-1">
            <div className="font-semibold text-white truncate">{track.name || track.title}</div>
            <div className="text-[10px] text-zinc-400 truncate">{track.artists || track.artist}</div>
          </div>

          <button
            onClick={() => {
              playNextInQueue(track);
              closeContextMenu();
            }}
            className="w-full px-2.5 py-2 rounded-xl hover:bg-white/10 flex items-center gap-2.5 transition-colors text-left"
          >
            <ListStart className="w-3.5 h-3.5 text-[#fa405e]" />
            <span>Play Next</span>
          </button>

          <button
            onClick={() => {
              addToQueue(track);
              closeContextMenu();
            }}
            className="w-full px-2.5 py-2 rounded-xl hover:bg-white/10 flex items-center gap-2.5 transition-colors text-left"
          >
            <ListPlus className="w-3.5 h-3.5 text-zinc-300" />
            <span>Add to Queue</span>
          </button>

          <div className="relative">
            <button
              onClick={() => setShowPlaylists((v) => !v)}
              className="w-full px-2.5 py-2 rounded-xl hover:bg-white/10 flex items-center justify-between transition-colors text-left"
            >
              <span className="flex items-center gap-2.5">
                <Plus className="w-3.5 h-3.5 text-[#8b5cf6]" />
                <span>Add to Playlist</span>
              </span>
              <ChevronRight className={`w-3.5 h-3.5 text-zinc-500 transition-transform ${showPlaylists ? 'rotate-90' : ''}`} />
            </button>

            {showPlaylists && (
              <div className="ml-2 mt-0.5 pl-2 border-l border-white/10 space-y-0.5 max-h-32 overflow-y-auto">
                {playlists.length === 0 ? (
                  <div className="px-2 py-1 text-[10px] text-zinc-500 font-mono">No playlists yet</div>
                ) : (
                  playlists.map((pl) => (
                    <button
                      key={pl.id}
                      onClick={() => {
                        addTrackToPlaylist(pl.id, track);
                        closeContextMenu();
                      }}
                      className="w-full px-2 py-1.5 rounded-lg hover:bg-[#8b5cf6]/25 text-left truncate text-[11px]"
                    >
                      + {pl.name}
                    </button>
                  ))
                )}
              </div>
            )}
          </div>

          <button
            onClick={() => {
              void startSongRadio(track);
              closeContextMenu();
            }}
            className="w-full px-2.5 py-2 rounded-xl hover:bg-white/10 flex items-center gap-2.5 transition-colors text-left"
          >
            <Radio className="w-3.5 h-3.5 text-emerald-400" />
            <span>Go to Song Radio</span>
          </button>

          <button
            onClick={() => {
              openArtist(primaryArtist);
              closeContextMenu();
            }}
            className="w-full px-2.5 py-2 rounded-xl hover:bg-white/10 flex items-center gap-2.5 transition-colors text-left"
          >
            <User className="w-3.5 h-3.5 text-cyan-400" />
            <span>Go to Artist</span>
          </button>

          {isBundledBuiltin ? (
            <div className="w-full px-2.5 py-2 rounded-xl text-emerald-300/90 flex items-center gap-2.5 text-left bg-emerald-500/10">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              <span>Bundled Offline Ready</span>
            </div>
          ) : isDownloadable ? (
            <button
              onClick={() => {
                if (isOffline) {
                  void removeOfflineDownload(track.id);
                } else {
                  void downloadTrackOffline(track);
                }
                closeContextMenu();
              }}
              className="w-full px-2.5 py-2 rounded-xl hover:bg-white/10 flex items-center gap-2.5 transition-colors text-left"
            >
              {isOffline ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="text-emerald-300">Remove Offline Cache</span>
                </>
              ) : (
                <>
                  <Download className="w-3.5 h-3.5 text-zinc-300" />
                  <span>Download for Offline</span>
                </>
              )}
            </button>
          ) : null}

          <button
            onClick={() => {
              openAudioDna(track);
              closeContextMenu();
            }}
            className="w-full px-2.5 py-2 rounded-xl hover:bg-white/10 flex items-center gap-2.5 transition-colors text-left"
          >
            <Activity className="w-3.5 h-3.5 text-amber-400" />
            <span>View Audio DNA</span>
          </button>

          <button
            onClick={() => void handleShareTrack()}
            className="w-full px-2.5 py-2 rounded-xl hover:bg-white/10 flex items-center justify-between transition-colors text-left"
          >
            <span className="flex items-center gap-2.5">
              <Share2 className="w-3.5 h-3.5 text-indigo-400" />
              <span>Share / Track Info</span>
            </span>
            {copiedInfo && (
              <span className="text-[10px] font-mono text-emerald-400 font-semibold">Copied</span>
            )}
          </button>

          {playlistId && (
            <button
              onClick={() => {
                removeTrackFromPlaylist(playlistId, track.id);
                closeContextMenu();
              }}
              className="w-full px-2.5 py-2 rounded-xl hover:bg-red-500/15 text-red-400 flex items-center gap-2.5 transition-colors text-left border-t border-white/10 mt-1 pt-2"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Remove from Playlist</span>
            </button>
          )}
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
