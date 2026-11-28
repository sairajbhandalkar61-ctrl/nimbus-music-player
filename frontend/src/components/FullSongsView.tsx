import React, { useEffect, useMemo, useState } from 'react';
import { Disc3, Play, Heart, ListPlus, Radio, Sparkles, Clock } from 'lucide-react';
import { usePlayerStore } from '../store/usePlayerStore';
import { SongArtwork } from './SongArtwork';
import { API_BASE_URL } from '../lib/config';
import { Track } from '../types';

const FULL_GENRES = [
  'All',
  'Electronic',
  'Hip-Hop/Rap',
  'Pop',
  'R&B/Soul',
  'Rock',
  'Lo-Fi',
  'Indie',
  'Acoustic',
  'Jazz',
  'Classical',
  'Ambient',
  'Soundtrack',
  'World',
  'Latin',
  'Reggae',
  'Metal',
] as const;

const fullCache = new Map<string, Track[]>();

function formatSeconds(sec?: number): string {
  const s = Math.max(0, Math.round(sec || 0));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem < 10 ? '0' : ''}${rem}`;
}

export const FullSongsView: React.FC = () => {
  const {
    currentTrack,
    isPlaying,
    likedTracks,
    setTrack,
    addToQueue,
    addMultipleToQueue,
    toggleLike,
  } = usePlayerStore();

  const [selectedGenre, setSelectedGenre] = useState<string>('All');
  const [tracks, setTracks] = useState<Track[]>(() => fullCache.get('All') || []);
  const [isLoading, setIsLoading] = useState<boolean>(() => !fullCache.has('All'));
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const likedIds = useMemo(() => new Set(likedTracks.map((t) => t.id)), [likedTracks]);

  useEffect(() => {
    if (fullCache.has(selectedGenre)) {
      setTracks(fullCache.get(selectedGenre)!);
      setIsLoading(false);
      return;
    }

    let mounted = true;
    setIsLoading(true);
    const genreQuery =
      selectedGenre === 'All' ? '' : `&genre=${encodeURIComponent(selectedGenre)}`;

    fetch(`${API_BASE_URL}/api/full/trending?limit=30${genreQuery}`)
      .then((res) => (res.ok ? res.json() : { tracks: [] }))
      .then((data) => {
        if (!mounted) return;
        const list: Track[] = data.tracks || [];
        fullCache.set(selectedGenre, list);
        setTracks(list);
      })
      .catch((err) => {
        console.warn('[FullSongs] Failed loading trending tracks:', err);
      })
      .finally(() => {
        if (mounted) setIsLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [selectedGenre]);

  const handlePlayAll = () => {
    if (tracks.length === 0) return;
    void setTrack(tracks[0], true, true);
    if (tracks.length > 1) {
      addMultipleToQueue(tracks.slice(1));
    }
    setStatusMsg(`Queued ${tracks.length} full-length tracks`);
    setTimeout(() => setStatusMsg(null), 2500);
  };

  return (
    <div className="space-y-4">
      {/* Header & Play All */}
      <div className="glass-panel rounded-3xl p-4 sm:p-5 space-y-3.5 shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded-full bg-gradient-to-r from-[#fa405e] to-[#8b5cf6] text-white font-mono text-[10px] font-bold uppercase tracking-wider">
                FULL AUDIO
              </span>
              <span className="text-[11px] font-mono text-zinc-400 flex items-center gap-1">
                <Radio className="w-3 h-3 text-emerald-400" />
                Audius Full-Length Stream
              </span>
            </div>
            <h3 className="font-display text-lg sm:text-xl font-bold text-white mt-1">
              Full-Length Trending Tracks
            </h3>
          </div>

          <button
            onClick={handlePlayAll}
            disabled={tracks.length === 0}
            className="px-4 py-2 rounded-full bg-white text-zinc-950 font-bold text-xs flex items-center gap-1.5 hover:scale-105 transition-transform disabled:opacity-40 self-start sm:self-auto"
          >
            <Play className="w-3.5 h-3.5 fill-zinc-950" />
            <span>Play All ({tracks.length})</span>
          </button>
        </div>

        {/* Genre Filter Chips */}
        <div className="flex flex-wrap gap-1.5">
          {FULL_GENRES.map((genre) => {
            const active = selectedGenre === genre;
            return (
              <button
                key={genre}
                onClick={() => setSelectedGenre(genre)}
                className={`px-3 py-1 rounded-full text-xs font-medium transition-all ${
                  active
                    ? 'bg-gradient-to-r from-[#fa405e] to-[#8b5cf6] text-white font-semibold shadow-md shadow-[#fa405e]/20'
                    : 'bg-white/[0.05] text-zinc-300 hover:text-white hover:bg-white/10 border border-white/10'
                }`}
              >
                {genre}
              </button>
            );
          })}
        </div>

        {statusMsg && (
          <div className="px-3 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-xs font-mono text-emerald-300">
            {statusMsg}
          </div>
        )}
      </div>

      {/* Results Grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 animate-pulse">
          {Array.from({ length: 9 }).map((_, idx) => (
            <div key={idx} className="h-20 rounded-2xl bg-white/[0.04] border border-white/10" />
          ))}
        </div>
      ) : tracks.length === 0 ? (
        <div className="py-12 text-center glass-panel rounded-3xl text-xs font-mono text-zinc-400">
          No full-length tracks returned for {selectedGenre}. Try another genre or Search (`/`).
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {tracks.map((track) => {
            const active = currentTrack?.id === track.id;
            const durSec = track.duration || Math.round((track.duration_ms || 0) / 1000);
            const liked = likedIds.has(track.id);

            return (
              <div
                key={track.id}
                onClick={() => void setTrack(track, true, true)}
                className={`group p-3 rounded-2xl song-card flex items-center justify-between gap-3 cursor-pointer border transition-all ${
                  active
                    ? 'border-[#fa405e] !bg-[#1c1c2a] shadow-lg shadow-[#fa405e]/15'
                    : 'border-white/5 hover:border-white/20'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div className="w-12 h-12 rounded-xl overflow-hidden flex-shrink-0 relative bg-zinc-900">
                    <SongArtwork track={track} className="w-full h-full" showVinylEffect={false} />
                    <div
                      className={`absolute inset-0 bg-black/45 flex items-center justify-center transition-opacity ${
                        active && isPlaying ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                      }`}
                    >
                      <Play className="w-4 h-4 fill-white text-white ml-0.5" />
                    </div>
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <h5 className="text-xs sm:text-sm font-semibold text-white truncate group-hover:text-[#fa405e] transition-colors">
                        {track.name || track.title}
                      </h5>
                      <span className="px-1.5 py-0.2 rounded bg-emerald-500/20 border border-emerald-400/30 text-[9px] font-mono font-bold text-emerald-300 flex-shrink-0">
                        FULL
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-400 truncate mt-0.5">
                      {track.artists || track.artist}
                      {track.artist_handle ? ` (@${track.artist_handle})` : ''}
                    </p>
                    <div className="flex items-center gap-2 text-[10px] font-mono text-zinc-500 mt-0.5">
                      <span className="truncate max-w-[120px]">{track.genre}</span>
                      {durSec > 0 && (
                        <span className="flex items-center gap-0.5 text-zinc-400">
                          <Clock className="w-2.5 h-2.5" />
                          {formatSeconds(durSec)}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div
                  className="flex items-center gap-1 flex-shrink-0"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    onClick={() => toggleLike(track)}
                    className={`p-1.5 rounded-lg hover:bg-white/10 ${
                      liked ? 'text-[#fa405e]' : 'text-zinc-400 hover:text-white'
                    }`}
                    title="Like"
                  >
                    <Heart className={`w-4 h-4 ${liked ? 'fill-[#fa405e]' : ''}`} />
                  </button>
                  <button
                    onClick={() => {
                      addToQueue(track);
                      setStatusMsg(`Added "${track.name || track.title}" to Queue`);
                      setTimeout(() => setStatusMsg(null), 2000);
                    }}
                    className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10"
                    title="Add to Queue"
                  >
                    <ListPlus className="w-4 h-4" />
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
