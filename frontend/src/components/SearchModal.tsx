import React, { useState, useEffect, useRef, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Search, X, Radio, User, ListPlus, Plus, KeyRound, AlertCircle, Play, WifiOff } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { Track } from '../types';
import { usePlayerStore } from '../store/usePlayerStore';
import { appleMusicService } from '../audio/appleMusicService';
import { API_BASE_URL } from '../lib/config';
import { TrackRow } from './TrackRow';
import { SongArtwork } from './SongArtwork';
import { ArtistCollage } from './phoenix/ArtistCollage';

type SearchTab = 'all' | 'full' | 'youtube' | 'radio' | 'downloads' | 'local' | 'catalog' | 'artists';

interface CachedSearchBundle {
  builtin: Track[];
  onlineCommercial: Track[];
  onlineError: string | null;
  catalog: Track[];
  full: Track[];
  youtube: Track[];
  youtubeConfigured: boolean;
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
    offlineTracks,
    isOnline,
    setTrack,
    openArtist,
    addToQueue,
    playlists,
    addTrackToPlaylist,
    createPlaylist,
    appleMusicState,
    youtubeState,
    setProviderSettingsOpen,
    setAddMusicOpen,
    setSelectedAlbumName,
  } = usePlayerStore(
    useShallow((s) => ({
      isSearchOpen: s.isSearchOpen,
      setSearchOpen: s.setSearchOpen,
      localTracks: s.localTracks,
      offlineTracks: s.offlineTracks,
      isOnline: s.isOnline,
      setTrack: s.setTrack,
      openArtist: s.openArtist,
      addToQueue: s.addToQueue,
      playlists: s.playlists,
      addTrackToPlaylist: s.addTrackToPlaylist,
      createPlaylist: s.createPlaylist,
      appleMusicState: s.appleMusicState,
      youtubeState: s.youtubeState,
      setProviderSettingsOpen: s.setProviderSettingsOpen,
      setAddMusicOpen: s.setAddMusicOpen,
      setSelectedAlbumName: s.setSelectedAlbumName,
    }))
  );

  const [query, setQuery] = useState('');
  const [sourceTab, setSourceTab] = useState<SearchTab>('all');
  const [builtinResults, setBuiltinResults] = useState<Track[]>([]);
  const [onlineCommercialResults, setOnlineCommercialResults] = useState<Track[]>([]);
  const [onlineCommercialError, setOnlineCommercialError] = useState<string | null>(null);
  const [appleMusicResults, setAppleMusicResults] = useState<Track[]>([]);
  const [appleMusicError, setAppleMusicError] = useState<string | null>(null);
  const [fullResults, setFullResults] = useState<Track[]>([]);
  const [youtubeResults, setYoutubeResults] = useState<Track[]>([]);
  const [youtubeConfigured, setYoutubeConfigured] = useState<boolean>(youtubeState.configured);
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
    if (cached && isOnline) {
      setBuiltinResults(cached.builtin);
      setOnlineCommercialResults(cached.onlineCommercial);
      setOnlineCommercialError(cached.onlineError);
      setCatalogResults(cached.catalog);
      setFullResults(cached.full);
      setYoutubeResults(cached.youtube);
      setYoutubeConfigured(cached.youtubeConfigured);
      setRadioResults(cached.radio);
      setArchiveResults(cached.archive);
      setServerLocalResults(cached.serverLocal);
      setIsSearching(false);
      return;
    }

    setIsSearching(true);
    try {
      if (!isOnline) {
        let builtinOffline: Track[] = [];
        try {
          const offRes = await fetch('/music/catalog.json');
          if (offRes.ok) {
            const offData = await offRes.json();
            const qLow = trimmed.toLowerCase();
            builtinOffline = (offData.tracks || []).filter((t: Track) =>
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
        if (reqId !== requestSeqRef.current) return;
        setBuiltinResults(builtinOffline);
        setOnlineCommercialResults([]);
        setFullResults([]);
        setYoutubeResults([]);
        setRadioResults([]);
        setArchiveResults([]);
        setCatalogResults([]);
        setServerLocalResults([]);
        return;
      }

      const musicLibEndpoint = `${API_BASE_URL}/api/music/search?q=${encodeURIComponent(trimmed)}&limit=36`;
      const fullEndpoint = trimmed
        ? `${API_BASE_URL}/api/live/search?q=${encodeURIComponent(trimmed)}&limit=12`
        : `${API_BASE_URL}/api/live/trending?limit=12`;
      const ytEndpoint = trimmed
        ? `${API_BASE_URL}/api/youtube/search?q=${encodeURIComponent(trimmed)}&limit=12`
        : `${API_BASE_URL}/api/youtube/trending?limit=10`;
      const radioEndpoint = trimmed
        ? `${API_BASE_URL}/api/radio/stations?q=${encodeURIComponent(trimmed)}&limit=10`
        : `${API_BASE_URL}/api/radio/stations?tag=bollywood&limit=10`;
      const archiveEndpoint = trimmed
        ? `${API_BASE_URL}/api/archive/search?q=${encodeURIComponent(trimmed)}&limit=6`
        : `${API_BASE_URL}/api/archive/browse?category=classical&limit=6`;
      const catalogEndpoint = `${API_BASE_URL}/api/search?q=${encodeURIComponent(trimmed)}&limit=12`;

      const [libRes, offClientRes, fullRes, ytRes, radRes, archRes, catRes, locRes, amRes] = await Promise.allSettled([
        fetch(musicLibEndpoint),
        fetch('/music/catalog.json'),
        fetch(fullEndpoint),
        fetch(ytEndpoint),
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
      const seenBuiltinIds = new Set<string>();

      // Instant client-side built-in catalog.json search in parallel with backend
      if (offClientRes.status === 'fulfilled' && offClientRes.value.ok) {
        try {
          const offData = await offClientRes.value.json();
          const qLow = trimmed.toLowerCase();
          for (const t of (offData.tracks || []) as Track[]) {
            const matches = !qLow
              ? true
              : `${t.title || t.name || ''} ${t.artist || t.artists || ''} ${t.album || ''} ${t.genre || ''} ${t.mood || ''}`
                  .toLowerCase()
                  .includes(qLow);
            if (matches && t.id && !seenBuiltinIds.has(t.id)) {
              seenBuiltinIds.add(t.id);
              builtin.push(t);
            }
          }
        } catch {
          // ignore
        }
      }

      if (libRes.status === 'fulfilled' && libRes.value.ok) {
        const libData = await libRes.value.json();
        const rawLib: Track[] = libData.tracks || [];
        for (const t of rawLib) {
          if (t.provider === 'nimbus_builtin' || t.source === 'nimbus_builtin' || t.id.startsWith('nimbus_')) {
            if (!seenBuiltinIds.has(t.id)) {
              seenBuiltinIds.add(t.id);
              builtin.push(t);
            }
          } else if (t.provider === 'commercial_online' || t.source === 'commercial_online' || t.id.startsWith('7d_')) {
            onlineComm.push(t);
          }
        }
        onlineErr = libData.commercial_online_error || null;
      }

      let nextFull: Track[] = [];
      if (fullRes.status === 'fulfilled' && fullRes.value.ok) {
        nextFull = (await fullRes.value.json()).tracks || [];
      } else {
        try {
          const fbUrl = trimmed
            ? `${API_BASE_URL}/api/full/search?q=${encodeURIComponent(trimmed)}&limit=12`
            : `${API_BASE_URL}/api/full/trending?limit=12`;
          const fb = await fetch(fbUrl);
          if (fb.ok) nextFull = (await fb.json()).tracks || [];
        } catch {
          // ignore
        }
      }

      let nextYt: Track[] = [];
      let nextYtConf = youtubeState.configured;
      if (ytRes.status === 'fulfilled' && ytRes.value.ok) {
        const ytData = await ytRes.value.json();
        nextYt = ytData.tracks || [];
        nextYtConf = Boolean(ytData.configured);
      }

      let nextRad: Track[] = [];
      if (radRes.status === 'fulfilled' && radRes.value.ok) {
        const radData = await radRes.value.json();
        nextRad = radData.stations || radData.tracks || [];
      } else {
        try {
          const fbUrl = trimmed
            ? `${API_BASE_URL}/api/radio-live/search?q=${encodeURIComponent(trimmed)}&limit=10`
            : `${API_BASE_URL}/api/radio-live/stations?category=bollywood&limit=10`;
          const fb = await fetch(fbUrl);
          if (fb.ok) {
            const fbData = await fb.json();
            nextRad = fbData.stations || fbData.tracks || [];
          }
        } catch {
          // ignore
        }
      }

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
      setYoutubeResults(nextYt);
      setYoutubeConfigured(nextYtConf);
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
        youtube: nextYt,
        youtubeConfigured: nextYtConf,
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
    }, 300);
  };

  const fullSongTracks = useMemo(() => {
    const seen = new Set<string>();
    const list: Track[] = [];
    for (const t of [
      ...builtinResults,
      ...onlineCommercialResults,
      ...appleMusicResults,
      ...fullResults,
      ...archiveResults,
    ]) {
      if (!t?.id || seen.has(t.id)) continue;
      seen.add(t.id);
      list.push(t);
    }
    return list;
  }, [builtinResults, onlineCommercialResults, appleMusicResults, fullResults, archiveResults]);

  const matchingDownloads = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return offlineTracks;
    return offlineTracks.filter((t) =>
      `${t.name || t.title || ''} ${t.artists || t.artist || ''} ${t.album || ''} ${t.genre || ''} ${t.mood || ''}`
        .toLowerCase()
        .includes(q)
    );
  }, [query, offlineTracks]);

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
    for (const t of [...fullSongTracks, ...youtubeResults, ...catalogResults, ...matchingDownloads, ...matchingLocal]) {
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
  }, [fullSongTracks, youtubeResults, catalogResults, matchingDownloads, matchingLocal]);

  const matchingAlbums = useMemo(() => {
    const map = new Map<string, { name: string; sample: Track }>();
    for (const t of [...fullSongTracks, ...matchingDownloads, ...matchingLocal]) {
      const alb = (t.album || '').trim();
      if (!alb) continue;
      const key = alb.toLowerCase();
      if (!map.has(key)) map.set(key, { name: alb, sample: t });
    }
    return Array.from(map.values()).slice(0, 10);
  }, [fullSongTracks, matchingDownloads, matchingLocal]);

  const displayedTracks = useMemo(() => {
    if (sourceTab === 'full') return fullSongTracks;
    if (sourceTab === 'youtube') return youtubeResults;
    if (sourceTab === 'radio') return radioResults;
    if (sourceTab === 'downloads') return matchingDownloads;
    if (sourceTab === 'local') return matchingLocal;
    if (sourceTab === 'catalog') return catalogResults;
    if (sourceTab === 'artists') return [];

    // All: prioritize offline downloads -> local -> built-in & full streams -> YouTube -> Discovery -> Radio
    const merged: Track[] = [];
    const seen = new Set<string>();
    const pool = isOnline
      ? [
          ...matchingDownloads.slice(0, 4),
          ...matchingLocal.slice(0, 4),
          ...fullSongTracks.slice(0, 14),
          ...youtubeResults.slice(0, 6),
          ...catalogResults.slice(0, 8),
          ...radioResults.slice(0, 4),
        ]
      : [...matchingDownloads, ...matchingLocal, ...builtinResults];

    for (const t of pool) {
      if (!t?.id || seen.has(t.id)) continue;
      seen.add(t.id);
      merged.push(t);
    }
    return merged;
  }, [
    sourceTab,
    isOnline,
    matchingDownloads,
    matchingLocal,
    fullSongTracks,
    builtinResults,
    youtubeResults,
    catalogResults,
    radioResults,
  ]);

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

            {/* Source Filter Chips: All | Full Songs | YouTube | Radio | Downloads | Local | Discovery | Artists */}
            <div className="px-4 py-2.5 border-b border-white/5 flex items-center justify-between gap-2 bg-black/25 overflow-x-auto no-scrollbar">
              <div className="flex items-center gap-1.5">
                {[
                  { id: 'all' as const, label: 'All' },
                  { id: 'full' as const, label: `Full Songs (${fullSongTracks.length})` },
                  { id: 'youtube' as const, label: `YouTube (${youtubeResults.length})` },
                  { id: 'radio' as const, label: `Radio (${radioResults.length})` },
                  { id: 'downloads' as const, label: `Downloads (${matchingDownloads.length})` },
                  { id: 'local' as const, label: `Local (${matchingLocal.length})` },
                  { id: 'catalog' as const, label: `Discovery (${catalogResults.length})` },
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
                {!isOnline ? (
                  <>
                    <WifiOff className="w-3 h-3 text-amber-400" />
                    <span className="text-amber-300">OFFLINE</span>
                  </>
                ) : (
                  <>
                    <Radio className="w-3 h-3" />
                    <span>UNIFIED</span>
                  </>
                )}
              </span>
            </div>

            {toastText && (
              <div className="px-4 py-1.5 bg-emerald-500/15 border-b border-emerald-400/25 text-[11px] font-mono text-emerald-200">
                {toastText}
              </div>
            )}

            {/* Results */}
            <div className="max-h-[430px] overflow-y-auto p-2.5 space-y-2.5">
              {sourceTab === 'all' && matchingAlbums.length > 0 && (
                <div className="px-1.5 pt-1">
                  <div className="text-[11px] font-urban font-semibold uppercase tracking-wider text-white/60 mb-2">
                    Albums
                  </div>
                  <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
                    {matchingAlbums.map((alb) => (
                      <button
                        key={alb.name}
                        type="button"
                        onClick={() => {
                          setSearchOpen(false);
                          setSelectedAlbumName(alb.name);
                        }}
                        className="w-24 flex-shrink-0 text-center group"
                      >
                        <div className="w-24 h-24 rounded-[10px] overflow-hidden shadow-md mb-1 group-hover:scale-[1.03] transition-transform">
                          <SongArtwork track={alb.sample} showVinylEffect={false} />
                        </div>
                        <div className="text-[11px] font-urban text-white/85 truncate">{alb.name}</div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {sourceTab === 'all' && matchingArtists.length > 0 && (
                <div className="px-1.5">
                  <div className="text-[11px] font-urban font-semibold uppercase tracking-wider text-white/60 mb-2">
                    Artists
                  </div>
                  <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
                    {matchingArtists.slice(0, 8).map((art) => (
                      <button
                        key={art.name}
                        type="button"
                        onClick={() => {
                          setSearchOpen(false);
                          openArtist(art.name);
                        }}
                        className="w-20 flex-shrink-0 text-center group"
                      >
                        <ArtistCollage
                          name={art.name}
                          artworks={art.artwork ? [art.artwork] : []}
                          circular
                          className="w-20 h-20 mb-1 group-hover:scale-[1.04] transition-transform"
                        />
                        <div className="text-[11px] font-urban text-white/85 truncate">{art.name}</div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {sourceTab === 'youtube' && !youtubeConfigured && isOnline && (
                <div className="p-3 rounded-2xl bg-white/[0.04] border border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 text-zinc-300">
                    <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                    <span>
                      YouTube Data API v3 is optional &amp; currently unconfigured (`YOUTUBE_API_KEY`). Official YouTube IFrame playback unlocks once configured.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchOpen(false);
                      setProviderSettingsOpen(true);
                    }}
                    className="px-3 py-1 rounded-full bg-red-500/80 hover:bg-red-500 text-white text-[11px] font-bold flex items-center gap-1"
                  >
                    <KeyRound className="w-3 h-3" />
                    Setup Info
                  </button>
                </div>
              )}

              {sourceTab === 'full' && (!appleMusicState.configured || onlineCommercialError) && (
                <div className="p-3 rounded-2xl bg-white/[0.04] border border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 text-zinc-300">
                    <AlertCircle className="w-4 h-4 text-[#fa405e] shrink-0" />
                    <span>
                      {onlineCommercialError ||
                        appleMusicError ||
                        'Zero-key Built-in & Audius full songs play immediately. Optional Apple MusicKit & 7digital keys can be configured in Provider Settings.'}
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
                            <img
                              src={art.artwork}
                              alt={art.name}
                              loading="lazy"
                              decoding="async"
                              className="w-full h-full object-cover"
                            />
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
