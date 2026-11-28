import React, { useState, useEffect, useRef, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Search, X, Radio, User, ListPlus, Plus, KeyRound, AlertCircle, Play } from 'lucide-react';
import { Track } from '../types';
import { usePlayerStore } from '../store/usePlayerStore';
import { appleMusicService } from '../audio/appleMusicService';
import { API_BASE_URL } from '../lib/config';
import { TrackRow } from './TrackRow';

type SearchTab = 'all' | 'builtin' | 'online' | 'local' | 'catalog' | 'radio' | 'artists';

interface CachedSearchBundle {
  builtin: Track[];
  onlineCommercial: Track[];
  onlineError: string | null;
  catalog: Track[];
  full: Track[];
  radio: Track[];
  archive: Track[];
  serverLocal: Track[];
}

const searchQueryCache = new Map<string, CachedSearchBundle>();

export const SearchModal: React.FC = () => {
  const {
    isSearchOpen,
    setSearchOpen,
    localTracks,
    setTrack,
    openArtist,
    addToQueue,
    playlists,
    addTrackToPlaylist,
    createPlaylist,
    appleMusicState,
    setProviderSettingsOpen,
    setAddMusicOpen,
  } = usePlayerStore();

  const [query, setQuery] = useState('');
  const [sourceTab, setSourceTab] = useState<SearchTab>('all');
  const [builtinResults, setBuiltinResults] = useState<Track[]>([]);
  const [onlineCommercialResults, setOnlineCommercialResults] = useState<Track[]>([]);
  const [onlineCommercialError, setOnlineCommercialError] = useState<string | null>(null);
  const [appleMusicResults, setAppleMusicResults] = useState<Track[]>([]);
  const [appleMusicError, setAppleMusicError] = useState<string | null>(null);
  const [fullResults, setFullResults] = useState<Track[]>([]);
  const [radioResults, setRadioResults] = useState<Track[]>([]);
  const [archiveResults, setArchiveResults] = useState<Track[]>([]);
  const [catalogResults, setCatalogResults] = useState<Track[]>([]);
  const [serverLocalResults, setServerLocalResults] = useState<Track[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [toastText, setToastText] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);
  const requestSeqRef = useRef(0);
  const debounceRef = useRef<number | null>(null);

  const flashToast = (msg: string) => {
    setToastText(msg);
    window.setTimeout(() => setToastText(null), 2200);
  };

  useEffect(() => {
    if (isSearchOpen) {
      setTimeout(() => inputRef.current?.focus(), 50);
      void executeSearch('');
    } else {
      setQuery('');
      if (debounceRef.current) {
        window.clearTimeout(debounceRef.current);
        debounceRef.current = null;
      }
    }
  }, [isSearchOpen]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isSearchOpen) {
        setSearchOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isSearchOpen, setSearchOpen]);

  const executeSearch = async (searchTerm: string) => {
    const reqId = ++requestSeqRef.current;
    const trimmed = searchTerm.trim();
    const cacheKey = trimmed.toLowerCase();

    const cached = searchQueryCache.get(cacheKey);
    if (cached) {
      setBuiltinResults(cached.builtin);
      setOnlineCommercialResults(cached.onlineCommercial);
      setOnlineCommercialError(cached.onlineError);
      setCatalogResults(cached.catalog);
      setFullResults(cached.full);
      setRadioResults(cached.radio);
      setArchiveResults(cached.archive);
      setServerLocalResults(cached.serverLocal);
      setIsSearching(false);
      return;
    }

    setIsSearching(true);
    try {
      const musicLibEndpoint = `${API_BASE_URL}/api/music/search?q=${encodeURIComponent(trimmed)}&limit=36`;
      const fullEndpoint = trimmed
        ? `${API_BASE_URL}/api/full/search?q=${encodeURIComponent(trimmed)}&limit=10`
        : `${API_BASE_URL}/api/full/trending?limit=10`;
      const radioEndpoint = trimmed
        ? `${API_BASE_URL}/api/radio-live/search?q=${encodeURIComponent(trimmed)}&limit=8`
        : `${API_BASE_URL}/api/radio-live/stations?category=bollywood&limit=8`;
      const archiveEndpoint = trimmed
        ? `${API_BASE_URL}/api/archive/search?q=${encodeURIComponent(trimmed)}&limit=6`
        : `${API_BASE_URL}/api/archive/browse?category=classical&limit=6`;
      const catalogEndpoint = `${API_BASE_URL}/api/search?q=${encodeURIComponent(trimmed)}&limit=12`;

      const [libRes, fullRes, radRes, archRes, catRes, locRes, amRes] = await Promise.allSettled([
        fetch(musicLibEndpoint),
        fetch(fullEndpoint),
        fetch(radioEndpoint),
        fetch(archiveEndpoint),
        fetch(catalogEndpoint),
        fetch(`${API_BASE_URL}/api/local/tracks`),
        trimmed
          ? appleMusicService.searchCatalog(trimmed, appleMusicState.storefront || 'us', 10)
          : Promise.resolve({ tracks: [], error: null, configured: appleMusicState.configured }),
      ]);

      if (reqId !== requestSeqRef.current) return;

      let builtin: Track[] = [];
      let onlineComm: Track[] = [];
      let onlineErr: string | null = null;

      if (libRes.status === 'fulfilled' && libRes.value.ok) {
        const libData = await libRes.value.json();
        const rawLib: Track[] = libData.tracks || [];
        builtin = rawLib.filter(
          (t) => t.provider === 'nimbus_builtin' || t.source === 'nimbus_builtin' || t.id.startsWith('nimbus_')
        );
        onlineComm = rawLib.filter(
          (t) => t.provider === 'commercial_online' || t.source === 'commercial_online' || t.id.startsWith('7d_')
        );
        onlineErr = libData.commercial_online_error || null;
      } else {
        // Offline fallback straight to bundled public/music/catalog.json
        try {
          const offRes = await fetch('/music/catalog.json');
          if (offRes.ok) {
            const offData = await offRes.json();
            const qLow = trimmed.toLowerCase();
            builtin = (offData.tracks || []).filter((t: Track) =>
              !qLow
                ? true
                : `${t.title || t.name || ''} ${t.artist || t.artists || ''} ${t.album || ''} ${t.genre || ''} ${t.mood || ''}`
                    .toLowerCase()
                    .includes(qLow)
            );
          }
        } catch {
          // ignore
        }
      }

      const nextFull: Track[] =
        fullRes.status === 'fulfilled' && fullRes.value.ok ? (await fullRes.value.json()).tracks || [] : [];
      const nextRad: Track[] =
        radRes.status === 'fulfilled' && radRes.value.ok ? (await radRes.value.json()).tracks || [] : [];
      const nextArch: Track[] =
        archRes.status === 'fulfilled' && archRes.value.ok ? (await archRes.value.json()).tracks || [] : [];
      const nextCat: Track[] =
        catRes.status === 'fulfilled' && catRes.value.ok ? (await catRes.value.json()).tracks || [] : [];
      const nextLoc: Track[] =
        locRes.status === 'fulfilled' && locRes.value.ok ? (await locRes.value.json()).tracks || [] : [];

      setBuiltinResults(builtin);
      setOnlineCommercialResults(onlineComm);
      setOnlineCommercialError(onlineErr);
      setFullResults(nextFull);
      setRadioResults(nextRad);
      setArchiveResults(nextArch);
      setCatalogResults(nextCat);
      setServerLocalResults(nextLoc);

      if (amRes.status === 'fulfilled') {
        setAppleMusicResults(amRes.value.tracks || []);
        setAppleMusicError(amRes.value.error || null);
      }

      searchQueryCache.set(cacheKey, {
        builtin,
        onlineCommercial: onlineComm,
        onlineError: onlineErr,
        catalog: nextCat,
        full: nextFull,
        radio: nextRad,
        archive: nextArch,
        serverLocal: nextLoc,
      });
    } catch (e) {
      console.warn('Search query error:', e);
    } finally {
      if (reqId === requestSeqRef.current) {
        setIsSearching(false);
      }
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setQuery(val);
    if (debounceRef.current) {
      window.clearTimeout(debounceRef.current);
    }
    debounceRef.current = window.setTimeout(() => {
      void executeSearch(val);
    }, 180);
  };

  const combinedOnline = useMemo(() => {
    return [...onlineCommercialResults, ...appleMusicResults, ...fullResults, ...archiveResults];
  }, [onlineCommercialResults, appleMusicResults, fullResults, archiveResults]);

  const matchingLocal = useMemo(() => {
    const q = query.trim().toLowerCase();
    const seen = new Set(serverLocalResults.map((t) => t.id));
    const merged = [...localTracks, ...serverLocalResults.filter((t) => !seen.has(t.id))];
    if (!q) return merged;
    return merged.filter((t) =>
      `${t.name || t.title || ''} ${t.artists || t.artist || ''} ${t.album || ''} ${t.genre || ''} ${t.mood || ''} ${t.folder || ''}`
        .toLowerCase()
        .includes(q)
    );
  }, [query, serverLocalResults, localTracks]);

  const matchingArtists = useMemo(() => {
    const map = new Map<string, { name: string; count: number; artwork?: string | null }>();
    for (const t of [...builtinResults, ...combinedOnline, ...catalogResults, ...matchingLocal]) {
      const primary = (t.artists || t.artist || '').split(',')[0].trim();
      if (!primary) continue;
      const key = primary.toLowerCase();
      const prev = map.get(key);
      if (prev) {
        prev.count += 1;
        if (!prev.artwork && (t.artworkUrl || t.artwork)) {
          prev.artwork = t.artworkUrl || t.artwork;
        }
      } else {
        map.set(key, { name: primary, count: 1, artwork: t.artworkUrl || t.artwork });
      }
    }
    return Array.from(map.values()).slice(0, 14);
  }, [builtinResults, combinedOnline, catalogResults, matchingLocal]);

  const displayedTracks = useMemo(() => {
    if (sourceTab === 'builtin') return builtinResults;
    if (sourceTab === 'online') return combinedOnline;
    if (sourceTab === 'local') return matchingLocal;
    if (sourceTab === 'catalog') return catalogResults;
    if (sourceTab === 'radio') return radioResults;
    if (sourceTab === 'artists') return [];

    // All Music: prioritize built-in offline -> local -> online -> discovery -> live radio
    const merged: Track[] = [];
    const seen = new Set<string>();
    for (const t of [
      ...builtinResults,
      ...matchingLocal.slice(0, 6),
      ...combinedOnline.slice(0, 12),
      ...catalogResults.slice(0, 10),
      ...radioResults.slice(0, 4),
    ]) {
      if (!seen.has(t.id)) {
        seen.add(t.id);
        merged.push(t);
      }
    }
    return merged;
  }, [sourceTab, builtinResults, matchingLocal, combinedOnline, catalogResults, radioResults]);

  return (
    <AnimatePresence>
      {isSearchOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-start justify-center pt-16 sm:pt-20 px-4 bg-black/75 backdrop-blur-md select-none"
          onClick={() => setSearchOpen(false)}
        >
          <motion.div
            initial={{ scale: 0.95, y: -18 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.95, y: -18 }}
            transition={{ duration: 0.18 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl glass-dark rounded-3xl border border-white/10 shadow-2xl overflow-hidden flex flex-col"
          >
            {/* Search Input Bar */}
            <div className="flex items-center gap-3 px-4 py-3.5 border-b border-white/10">
              <Search className="w-5 h-5 text-[#fa405e]" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={handleInputChange}
                placeholder="Search by title, artist, album, genre, or mood..."
                className="flex-1 bg-transparent border-none outline-none text-white text-sm placeholder:text-zinc-500 font-medium"
              />
              {query && (
                <button
                  onClick={() => {
                    setQuery('');
                    void executeSearch('');
                  }}
                  className="p-1 rounded-full text-zinc-400 hover:text-white"
                  aria-label="Clear search"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Source Filter Tabs: All Music | Built-in Music | Online Music | Local Library | Discovery | Live Radio | Artists */}
            <div className="px-4 py-2.5 border-b border-white/5 flex items-center justify-between gap-2 bg-black/25 overflow-x-auto no-scrollbar">
              <div className="flex items-center gap-1.5">
                {[
                  { id: 'all' as const, label: 'All Music' },
                  { id: 'builtin' as const, label: `Built-in Music (${builtinResults.length})` },
                  { id: 'online' as const, label: `Online Music (${combinedOnline.length})` },
                  { id: 'local' as const, label: `Local Library (${matchingLocal.length})` },
                  { id: 'catalog' as const, label: `Discovery (${catalogResults.length})` },
                  { id: 'radio' as const, label: `Live Radio (${radioResults.length})` },
                  { id: 'artists' as const, label: `Artists (${matchingArtists.length})` },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    onClick={() => setSourceTab(tab.id)}
                    className={`px-3 py-1 rounded-full text-[11px] font-mono whitespace-nowrap transition-all ${
                      sourceTab === tab.id
                        ? 'bg-gradient-to-r from-[#fa405e] to-[#8b5cf6] text-white font-bold'
                        : 'bg-white/[0.05] text-zinc-400 hover:text-white border border-white/10'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <span className="hidden sm:flex items-center gap-1 text-[10px] font-mono text-emerald-400 flex-shrink-0">
                <Radio className="w-3 h-3" />
                CATALOG
              </span>
            </div>

            {toastText && (
              <div className="px-4 py-1.5 bg-emerald-500/15 border-b border-emerald-400/25 text-[11px] font-mono text-emerald-200">
                {toastText}
              </div>
            )}

            {/* Results */}
            <div className="max-h-[430px] overflow-y-auto p-2.5 space-y-1.5">
              {sourceTab === 'online' && (!appleMusicState.configured || onlineCommercialError) && (
                <div className="p-3 rounded-2xl bg-white/[0.04] border border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 text-zinc-300">
                    <AlertCircle className="w-4 h-4 text-[#fa405e] shrink-0" />
                    <span>
                      {onlineCommercialError ||
                        appleMusicError ||
                        'Connect Apple MusicKit or configure 7digital commercial credentials in Provider Settings for licensed online streams.'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchOpen(false);
                      setProviderSettingsOpen(true);
                    }}
                    className="px-3 py-1 rounded-full bg-[#fa405e] text-white text-[11px] font-bold flex items-center gap-1"
                  >
                    <KeyRound className="w-3 h-3" />
                    Providers
                  </button>
                </div>
              )}

              {sourceTab === 'artists' ? (
                matchingArtists.length === 0 ? (
                  <div className="py-10 text-center text-xs font-mono text-zinc-500">
                    No matching artists found.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {matchingArtists.map((art) => (
                      <button
                        key={art.name}
                        onClick={() => {
                          setSearchOpen(false);
                          openArtist(art.name);
                        }}
                        className="p-2.5 rounded-2xl song-card flex items-center gap-3 text-left"
                      >
                        <div className="w-11 h-11 rounded-full bg-gradient-to-tr from-[#fa405e]/40 to-[#8b5cf6]/40 border border-white/15 overflow-hidden flex items-center justify-center flex-shrink-0">
                          {art.artwork ? (
                            <img src={art.artwork} alt={art.name} className="w-full h-full object-cover" />
                          ) : (
                            <User className="w-4 h-4 text-white" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-white truncate">{art.name}</div>
                          <div className="text-[11px] font-mono text-zinc-400">Open Artist Profile</div>
                        </div>
                      </button>
                    ))}
                  </div>
                )
              ) : isSearching && displayedTracks.length === 0 ? (
                <div className="py-10 text-center text-xs font-mono text-zinc-500">
                  Searching Built-in Library, Local Storage, Commercial Catalogs &amp; Live Radio...
                </div>
              ) : displayedTracks.length === 0 ? (
                <div className="py-10 text-center text-xs font-mono text-zinc-500 space-y-2">
                  <p>No matching tracks found in this tab.</p>
                  {sourceTab === 'local' && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchOpen(false);
                        setAddMusicOpen(true);
                      }}
                      className="px-3.5 py-1.5 rounded-full bg-gradient-to-r from-[#fa405e] to-[#8b5cf6] text-white text-[11px] font-bold"
                    >
                      + Import Local Audio
                    </button>
                  )}
                </div>
              ) : (
                displayedTracks.map((track, idx) => (
                  <TrackRow
                    key={`${track.id}-${idx}`}
                    track={track}
                    compact
                    showAlbum
                    onRowClick={() => {
                      void setTrack(track, true, true);
                      setSearchOpen(false);
                    }}
                    extraAction={
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            void setTrack(track, true, true);
                            setSearchOpen(false);
                          }}
                          className="p-1.5 rounded-lg text-zinc-300 hover:text-white hover:bg-[#fa405e]/25"
                          title="Play Now"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            addToQueue(track);
                            flashToast(`Queued "${track.name || track.title}"`);
                          }}
                          className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10"
                          title="Add to Queue"
                        >
                          <ListPlus className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const targetPl = playlists[0] || createPlaylist('Nimbus Quick Mix');
                            if (targetPl) {
                              addTrackToPlaylist(targetPl.id, track);
                              flashToast(`Added "${track.name || track.title}" to ${targetPl.name}`);
                            }
                          }}
                          className="p-1.5 rounded-lg text-zinc-400 hover:text-[#fa405e] hover:bg-white/10"
                          title="Add to Playlist"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    }
                  />
                ))
              )}
            </div>

            <div className="px-4 py-2 bg-white/5 border-t border-white/5 flex items-center justify-between text-[11px] font-mono text-zinc-500">
              <span>Search Title • Artist • Album • Genre • Mood</span>
              <span>Offline Built-in + Local + Licensed Online</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
