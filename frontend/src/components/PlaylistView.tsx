import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  Shuffle,
  Edit3,
  Check,
  Search,
  Sparkles,
  Plus,
  RefreshCw,
  ArrowUp,
  ArrowDown,
  Upload,
  BookmarkPlus,
} from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { usePlayerStore } from '../store/usePlayerStore';
import { API_BASE_URL } from '../lib/config';
import { Track } from '../types';
import { PlaylistCover } from './PlaylistCover';
import { TrackRow } from './TrackRow';

export const PlaylistView: React.FC = () => {
  const {
    playlists,
    selectedPlaylistId,
    selectedMixData,
    setTrack,
    addMultipleToQueue,
    cycleShuffleMode,
    updatePlaylistDetails,
    addTrackToPlaylist,
    reorderPlaylistTracks,
    createPlaylist,
    openPlaylist,
    setActiveView,
  } = usePlayerStore(
    useShallow((s) => ({
      playlists: s.playlists,
      selectedPlaylistId: s.selectedPlaylistId,
      selectedMixData: s.selectedMixData,
      setTrack: s.setTrack,
      addMultipleToQueue: s.addMultipleToQueue,
      cycleShuffleMode: s.cycleShuffleMode,
      updatePlaylistDetails: s.updatePlaylistDetails,
      addTrackToPlaylist: s.addTrackToPlaylist,
      reorderPlaylistTracks: s.reorderPlaylistTracks,
      createPlaylist: s.createPlaylist,
      openPlaylist: s.openPlaylist,
      setActiveView: s.setActiveView,
    }))
  );

  const savedPlaylist = playlists.find((p) => p.id === selectedPlaylistId) || null;
  const activeTitle = savedPlaylist ? savedPlaylist.name : selectedMixData?.title || 'Playlist';
  const activeDesc = savedPlaylist ? savedPlaylist.description || '' : selectedMixData?.subtitle || '';
  const activeTracks = savedPlaylist ? savedPlaylist.tracks : selectedMixData?.tracks || [];

  const [isEditing, setIsEditing] = useState(false);
  const [titleDraft, setTitleDraft] = useState(activeTitle);
  const [descDraft, setDescDraft] = useState(activeDesc);
  const [filterQuery, setFilterQuery] = useState('');
  const [enhanceTracks, setEnhanceTracks] = useState<Track[]>([]);
  const [loadingEnhance, setLoadingEnhance] = useState(false);
  const coverInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setTitleDraft(activeTitle);
    setDescDraft(activeDesc);
    setIsEditing(false);
  }, [activeTitle, activeDesc, selectedPlaylistId]);

  const loadEnhanceRecommendations = async () => {
    const seed = activeTracks[0];
    if (!seed) return;
    setLoadingEnhance(true);
    try {
      const g = seed.genre ? `&genre=${encodeURIComponent(seed.genre)}` : '';
      const res = await fetch(`${API_BASE_URL}/api/radio/${encodeURIComponent(seed.id)}?limit=12${g}`);
      if (res.ok) {
        const data = await res.json();
        const existingIds = new Set(activeTracks.map((t) => t.id));
        const filtered = (data.tracks || []).filter((t: Track) => !existingIds.has(t.id)).slice(0, 6);
        setEnhanceTracks(filtered);
      }
    } catch (e) {
      console.warn('[PlaylistView] Enhance load error:', e);
    } finally {
      setLoadingEnhance(false);
    }
  };

  useEffect(() => {
    void loadEnhanceRecommendations();
  }, [selectedPlaylistId, activeTracks[0]?.id]);

  const filteredTracks = useMemo(() => {
    const q = filterQuery.trim().toLowerCase();
    if (!q) return activeTracks;
    return activeTracks.filter(
      (t) =>
        (t.name || t.title || '').toLowerCase().includes(q) ||
        (t.artists || t.artist || '').toLowerCase().includes(q)
    );
  }, [activeTracks, filterQuery]);

  const handleCoverUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!savedPlaylist) return;
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        updatePlaylistDetails(savedPlaylist.id, savedPlaylist.name, savedPlaylist.description, reader.result);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  if (!savedPlaylist && !selectedMixData) {
    return (
      <div className="p-8 text-center text-zinc-400">
        Playlist not found.{' '}
        <button onClick={() => setActiveView('library')} className="text-[#fa405e] underline">
          Return to Library
        </button>
      </div>
    );
  }

  return (
    <div className="px-4 sm:px-8 pt-6 pb-36 md:pb-28 max-w-6xl mx-auto space-y-6 select-none">
      {/* Studio Hero Banner */}
      <div className="glass-panel rounded-3xl p-5 sm:p-7 flex flex-col sm:flex-row items-center sm:items-end gap-6 shadow-2xl">
        <div className="relative group flex-shrink-0">
          <PlaylistCover
            tracks={activeTracks}
            customCover={savedPlaylist?.customCover}
            className="w-40 h-40 sm:w-48 sm:h-48"
          />
          {savedPlaylist && (
            <>
              <button
                onClick={() => coverInputRef.current?.click()}
                className="absolute inset-0 rounded-2xl bg-black/55 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center text-xs font-semibold text-white gap-1.5"
              >
                <Upload className="w-5 h-5" />
                <span>Custom Cover</span>
              </button>
              <input
                ref={coverInputRef}
                type="file"
                accept="image/*"
                onChange={handleCoverUpload}
                className="hidden"
              />
            </>
          )}
        </div>

        <div className="flex-1 min-w-0 text-center sm:text-left space-y-3">
          <div className="text-[11px] font-mono uppercase tracking-widest text-[#fa405e] font-bold">
            {savedPlaylist ? 'Playlist Studio' : 'Personalized Mix'}
          </div>

          {isEditing && savedPlaylist ? (
            <div className="space-y-2">
              <input
                type="text"
                value={titleDraft}
                onChange={(e) => setTitleDraft(e.target.value)}
                className="w-full px-3 py-1.5 rounded-xl bg-black/50 border border-white/20 text-xl font-display font-bold text-white outline-none focus:border-[#fa405e]"
              />
              <input
                type="text"
                value={descDraft}
                onChange={(e) => setDescDraft(e.target.value)}
                placeholder="Add playlist description..."
                className="w-full px-3 py-1.5 rounded-xl bg-black/40 border border-white/15 text-xs text-zinc-200 outline-none focus:border-[#8b5cf6]"
              />
              <button
                onClick={() => {
                  updatePlaylistDetails(savedPlaylist.id, titleDraft, descDraft);
                  setIsEditing(false);
                }}
                className="px-4 py-1.5 rounded-full bg-white text-zinc-950 text-xs font-bold inline-flex items-center gap-1"
              >
                <Check className="w-3.5 h-3.5" />
                Save Details
              </button>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-center sm:justify-start gap-2.5">
                <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-white tracking-tight truncate">
                  {activeTitle}
                </h1>
                {savedPlaylist && (
                  <button
                    onClick={() => setIsEditing(true)}
                    className="p-1.5 rounded-full bg-white/[0.06] hover:bg-white/15 text-zinc-300 hover:text-white"
                    title="Edit Title & Description"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                )}
              </div>
              {activeDesc && <p className="text-xs sm:text-sm text-zinc-300">{activeDesc}</p>}
              <p className="text-xs font-mono text-zinc-400">
                {activeTracks.length} {activeTracks.length === 1 ? 'track' : 'tracks'}
              </p>
            </>
          )}

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5 pt-1">
            <button
              onClick={() => {
                if (activeTracks.length === 0) return;
                void setTrack(activeTracks[0], true, true);
                if (activeTracks.length > 1) addMultipleToQueue(activeTracks.slice(1));
              }}
              disabled={activeTracks.length === 0}
              className="px-6 py-2.5 rounded-full bg-gradient-to-r from-[#fa405e] to-[#8b5cf6] text-white text-xs font-bold flex items-center gap-2 shadow-lg shadow-[#fa405e]/25 disabled:opacity-40"
            >
              <Play className="w-4 h-4 fill-white" />
              Play All
            </button>

            <button
              onClick={() => {
                if (activeTracks.length === 0) return;
                const shuffled = [...activeTracks].sort(() => Math.random() - 0.5);
                cycleShuffleMode();
                void setTrack(shuffled[0], true, true);
                if (shuffled.length > 1) addMultipleToQueue(shuffled.slice(1));
              }}
              disabled={activeTracks.length === 0}
              className="px-4 py-2.5 rounded-full bg-white/[0.08] hover:bg-white/15 border border-white/15 text-xs font-semibold text-white flex items-center gap-1.5 disabled:opacity-40"
            >
              <Shuffle className="w-3.5 h-3.5" />
              Shuffle
            </button>

            {!savedPlaylist && selectedMixData && (
              <button
                onClick={() => {
                  const created = createPlaylist(
                    selectedMixData.title,
                    selectedMixData.tracks[0],
                    selectedMixData.subtitle
                  );
                  if (created) {
                    for (const t of selectedMixData.tracks.slice(1)) {
                      addTrackToPlaylist(created.id, t);
                    }
                    openPlaylist(created.id);
                  }
                }}
                className="px-4 py-2.5 rounded-full bg-white text-zinc-950 text-xs font-bold flex items-center gap-1.5"
              >
                <BookmarkPlus className="w-3.5 h-3.5" />
                Save to Library
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Inline Filter */}
      <div className="flex items-center gap-2.5 px-4 py-2.5 rounded-2xl bg-white/[0.05] border border-white/10 max-w-md">
        <Search className="w-4 h-4 text-zinc-400" />
        <input
          type="text"
          value={filterQuery}
          onChange={(e) => setFilterQuery(e.target.value)}
          placeholder="Filter tracks in playlist..."
          className="flex-1 bg-transparent border-none outline-none text-xs text-white placeholder:text-zinc-500"
        />
      </div>

      {/* Track List */}
      <div className="space-y-1.5">
        {filteredTracks.length === 0 ? (
          <div className="py-12 text-center glass-panel rounded-3xl text-xs font-mono text-zinc-400">
            {activeTracks.length === 0
              ? 'This playlist is empty. Add songs from Enhance below or Search (/).'
              : 'No tracks match your filter.'}
          </div>
        ) : (
          filteredTracks.map((track, idx) => (
            <TrackRow
              key={`${track.id}-${idx}`}
              track={track}
              index={idx}
              playlistId={savedPlaylist?.id}
              extraAction={
                savedPlaylist && !filterQuery ? (
                  <div className="hidden sm:flex items-center gap-0.5">
                    <button
                      onClick={() => reorderPlaylistTracks(savedPlaylist.id, idx, idx - 1)}
                      disabled={idx === 0}
                      className="p-1 rounded text-zinc-500 hover:text-white disabled:opacity-25"
                      title="Move up"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => reorderPlaylistTracks(savedPlaylist.id, idx, idx + 1)}
                      disabled={idx === activeTracks.length - 1}
                      className="p-1 rounded text-zinc-500 hover:text-white disabled:opacity-25"
                      title="Move down"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : undefined
              }
            />
          ))
        )}
      </div>

      {/* Recommended Songs (Enhance) */}
      {savedPlaylist && (
        <section className="glass-panel rounded-3xl p-5 space-y-3 border border-white/10">
          <div className="flex items-center justify-between">
            <div>
              <div className="flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-[#fa405e] font-bold">
                <Sparkles className="w-3.5 h-3.5" />
                Recommended Songs (Enhance)
              </div>
              <p className="text-xs text-zinc-400">
                KNN sonic matches tailored to this playlist
              </p>
            </div>

            <button
              onClick={() => void loadEnhanceRecommendations()}
              className="px-3 py-1.5 rounded-full bg-white/[0.06] hover:bg-white/15 border border-white/10 text-xs text-zinc-200 flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingEnhance ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>

          {enhanceTracks.length === 0 ? (
            <p className="text-xs font-mono text-zinc-500 py-3">
              Add at least one track to generate smart recommendations.
            </p>
          ) : (
            <div className="space-y-1.5">
              {enhanceTracks.map((rec) => (
                <TrackRow
                  key={`enh-${rec.id}`}
                  track={rec}
                  compact
                  extraAction={
                    <button
                      onClick={() => {
                        addTrackToPlaylist(savedPlaylist.id, rec);
                        setEnhanceTracks((prev) => prev.filter((t) => t.id !== rec.id));
                      }}
                      className="px-2.5 py-1 rounded-full bg-white text-zinc-950 text-[11px] font-bold flex items-center gap-1 hover:scale-105 transition-transform"
                    >
                      <Plus className="w-3 h-3" />
                      Add
                    </button>
                  }
                />
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
