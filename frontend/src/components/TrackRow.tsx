import React from 'react';
import { Play, MoreVertical, Sparkles, CheckCircle2, Plus, Download, Loader2 } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { Track } from '../types';
import { usePlayerStore } from '../store/usePlayerStore';
import { isTrackOfflineDownloadable } from '../lib/offlineCache';
import { SongArtwork } from './SongArtwork';
import { PlayingEqualizer } from './PlayingEqualizer';
import { HeartBurstButton } from './HeartBurstButton';
import { SourceBadge } from './SourceBadge';

interface TrackRowProps {
  track: Track;
  index?: number;
  playlistId?: string;
  compact?: boolean;
  showDuration?: boolean;
  showAlbum?: boolean;
  onSaveRecommended?: (track: Track) => void;
  extraAction?: React.ReactNode;
  onRowClick?: () => void;
}

export function formatDuration(sec?: number, ms?: number): string {
  const s = Math.max(0, Math.round(sec || (ms ? ms / 1000 : 0)));
  if (!s) return '0:30';
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem < 10 ? '0' : ''}${rem}`;
}

export const TrackRow: React.FC<TrackRowProps> = React.memo(({
  track,
  index,
  playlistId,
  compact = false,
  showDuration = true,
  showAlbum = false,
  onSaveRecommended,
  extraAction,
  onRowClick,
}) => {
  const {
    isActive,
    isPlaying,
    isLiked,
    isOffline,
    isDownloading,
    downloadPct,
    setTrack,
    toggleLike,
    openArtist,
    openContextMenu,
    downloadTrackOffline,
    removeOfflineDownload,
  } = usePlayerStore(
    useShallow((s) => ({
      isActive: s.currentTrack?.id === track.id,
      isPlaying: s.isPlaying,
      isLiked: s.likedTracks.some((t) => t.id === track.id),
      isOffline: s.offlineTracks.some((t) => t.id === track.id),
      isDownloading: Boolean(s.downloadingIds[track.id]),
      downloadPct: s.downloadProgress[track.id] ?? 0,
      setTrack: s.setTrack,
      toggleLike: s.toggleLike,
      openArtist: s.openArtist,
      openContextMenu: s.openContextMenu,
      downloadTrackOffline: s.downloadTrackOffline,
      removeOfflineDownload: s.removeOfflineDownload,
    }))
  );

  const isLive = Boolean(track.is_live || track.source === 'radio');
  const isDownloadable = isTrackOfflineDownloadable(track);
  const title = track.name || track.title || 'Untitled Track';
  const artistStr = track.artists || track.artist || 'Unknown Artist';
  const primaryArtist = artistStr.split(',')[0].trim();

  const handlePlay = () => {
    if (onRowClick) {
      onRowClick();
    } else {
      void setTrack(track, true, true);
    }
  };

  const handleContext = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    openContextMenu({ track, x: e.clientX, y: e.clientY, playlistId });
  };

  return (
    <div
      onClick={handlePlay}
      onContextMenu={handleContext}
      className={`track-row-virtual group rounded-xl flex items-center justify-between gap-2.5 cursor-pointer border transition-all ${
        compact ? 'px-2.5 py-2' : 'px-3 py-2.5'
      } ${
        isActive
          ? 'bg-white/[0.1] border-[#fa405e]/45 shadow-md shadow-[#fa405e]/10'
          : 'song-card border-transparent hover:border-white/15'
      }`}
    >
      <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
        {typeof index === 'number' && !compact && (
          <div className="w-5 text-center flex-shrink-0 hidden sm:flex items-center justify-center">
            {isActive ? (
              <PlayingEqualizer isPlaying={isPlaying} />
            ) : (
              <span className="text-xs font-mono text-zinc-500 group-hover:hidden">{index + 1}</span>
            )}
            {!isActive && (
              <Play className="w-3.5 h-3.5 text-white fill-white hidden group-hover:block" />
            )}
          </div>
        )}

        {/* Artwork Thumbnail + Active EQ Overlay */}
        <div
          className={`${compact ? 'w-10 h-10' : 'w-11 h-11'} rounded-lg overflow-hidden flex-shrink-0 relative bg-zinc-900 border border-white/10`}
        >
          <SongArtwork track={track} className="w-full h-full" showVinylEffect={false} />
          <div
            className={`absolute inset-0 bg-black/50 flex items-center justify-center transition-opacity ${
              isActive ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
            }`}
          >
            {isActive ? (
              <PlayingEqualizer isPlaying={isPlaying} />
            ) : (
              <Play className="w-3.5 h-3.5 fill-white text-white ml-0.5" />
            )}
          </div>
        </div>

        {/* Title + Badges + Artist */}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 min-w-0">
            <span
              className={`text-xs sm:text-sm font-semibold truncate transition-colors ${
                isActive ? 'text-[#fa405e]' : 'text-white group-hover:text-white'
              }`}
            >
              {title}
            </span>
            <SourceBadge track={track} />
            {isOffline && (
              <span title="Cached offline" className="flex-shrink-0">
                <CheckCircle2 className="w-3 h-3 text-emerald-400" />
              </span>
            )}
            {track.isRecommended && (
              <span className="px-1.5 py-[1px] rounded-full bg-gradient-to-r from-[#fa405e]/20 to-[#8b5cf6]/20 border border-[#8b5cf6]/40 text-[9px] font-mono text-[#d8b4fe] flex items-center gap-0.5 flex-shrink-0">
                <Sparkles className="w-2.5 h-2.5 text-[#fa405e]" />
                <span className="hidden sm:inline">Recommended</span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 text-[11px] text-zinc-400 truncate mt-0.5">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                openArtist(primaryArtist);
              }}
              className="hover:text-white hover:underline truncate text-left"
              title={`Open ${primaryArtist} Artist Page`}
            >
              {artistStr}
            </button>
            {showAlbum && track.album && (
              <>
                <span className="text-zinc-600 hidden sm:inline">•</span>
                <span className="text-zinc-500 truncate max-w-[130px] hidden sm:inline">
                  {track.album}
                </span>
              </>
            )}
            {showDuration && (
              <>
                <span className="text-zinc-600">•</span>
                <span className="font-mono text-[10px] text-zinc-500 flex-shrink-0">
                  {isLive ? '24/7 Live' : formatDuration(track.duration, track.duration_ms)}
                </span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Right Actions */}
      <div className="flex items-center gap-1 flex-shrink-0" onClick={(e) => e.stopPropagation()}>
        {track.isRecommended && onSaveRecommended && (
          <button
            onClick={() => onSaveRecommended(track)}
            className="px-2 py-1 rounded-full bg-white/10 hover:bg-white/20 text-[10px] font-mono text-white flex items-center gap-1"
            title="Save recommended track"
          >
            <Plus className="w-3 h-3" />
            <span className="hidden sm:inline">Save</span>
          </button>
        )}

        {extraAction}

        {isDownloadable && (
          <button
            type="button"
            onClick={() => {
              if (isDownloading) return;
              if (isOffline) {
                void removeOfflineDownload(track.id);
              } else {
                void downloadTrackOffline(track);
              }
            }}
            title={
              isDownloading
                ? `Downloading ${downloadPct}%`
                : isOffline
                  ? 'Downloaded offline (click to remove)'
                  : 'Download for Offline playback'
            }
            aria-label={isOffline ? 'Remove offline download' : 'Download offline'}
            className={`p-1.5 rounded-lg transition-colors flex items-center gap-0.5 ${
              isOffline
                ? 'text-emerald-400 hover:bg-emerald-500/15'
                : 'text-zinc-400 hover:text-white hover:bg-white/10'
            }`}
          >
            {isDownloading ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#fa405e]" />
                {downloadPct > 0 && (
                  <span className="text-[9px] font-mono text-[#fa405e]">{downloadPct}%</span>
                )}
              </>
            ) : isOffline ? (
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
          </button>
        )}

        <HeartBurstButton
          liked={isLiked}
          onToggle={() => toggleLike(track)}
          className="p-1.5 rounded-lg hover:bg-white/10"
          iconClassName="w-3.5 h-3.5"
        />

        <button
          onClick={handleContext}
          className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 transition-colors"
          title="Track Options"
          aria-label="Track options"
        >
          <MoreVertical className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
});
