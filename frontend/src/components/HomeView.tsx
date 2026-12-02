import React, { useEffect, useMemo, useState } from 'react';
import {
  Play,
  Sparkles,
  Radio,
  User,
  Clock,
  Flame,
  ShieldCheck,
  Music2,
  Disc3,
  Plus,
  Loader2,
  Compass,
  Zap,
} from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { usePlayerStore } from '../store/usePlayerStore';
import { API_BASE_URL } from '../lib/config';
import { MadeForYouResponse, MusicGenreCount, MusicMoodCount, Track } from '../types';
import { TrackRow, formatDuration } from './TrackRow';
import { SongArtwork } from './SongArtwork';
import { PlaylistCover } from './PlaylistCover';
import { SourceBadge } from './SourceBadge';
import { useTrackPalette, paletteToCss } from '../utils/colorExtract';

const YTM_MOOD_CHIPS = [
  'All',
  'Energize',
  'Relax',
  'Focus',
  'Workout',
  'Commute',
  'Sad',
  'Party',
  'Romance',
] as const;

const DISCOVERY_HUBS: Array<{
  id: string;
  title: string;
  subtitle: string;
  slug?: string;
  gradient: string;
}> = [
  {
    id: 'top50-india',
    title: 'Top 50 India',
    subtitle: 'Trending hits & regional charts',
    slug: 'bollywood',
    gradient: 'from-[#fa405e]/80 via-rose-600/50 to-zinc-900',
  },
  {
    id: 'bollywood',
    title: 'Bollywood Hits',
    subtitle: 'Hindi film & indie anthems',
    slug: 'bollywood',
    gradient: 'from-amber-500/80 via-[#fa405e]/50 to-zinc-900',
  },
  {
    id: 'retro',
    title: '90s & 2000s Retro',
    subtitle: 'Golden era classics',
    slug: 'retro',
    gradient: 'from-fuchsia-600/75 via-amber-500/45 to-zinc-900',
  },
  {
    id: 'punjabi',
    title: 'Punjabi Beats',
    subtitle: 'High-energy Punjabi bangers',
    slug: 'punjabi',
    gradient: 'from-orange-500/80 via-red-600/50 to-zinc-900',
  },
  {
    id: 'marathi',
    title: 'Marathi Melodies',
    subtitle: 'Ajay-Atul, classics & FM',
    slug: 'marathi',
    gradient: 'from-orange-600/75 via-rose-500/45 to-zinc-900',
  },
  {
    id: 'lofi-study',
    title: 'Lo-Fi & Chill',
    subtitle: 'Beats to focus & unwind',
    slug: 'lofi-study',
    gradient: 'from-violet-600/80 via-indigo-700/55 to-zinc-900',
  },
  {
    id: 'workout',
    title: 'Workout',
    subtitle: 'High-BPM power tracks',
    slug: 'workout',
    gradient: 'from-red-600/80 via-rose-700/50 to-zinc-900',
  },
  {
    id: 'devotional',
    title: 'Devotional / Peaceful',
    subtitle: 'Bhajans, ambient & serenity',
    slug: 'devotional',
    gradient: 'from-amber-400/70 via-purple-700/45 to-zinc-900',
  },
  {
    id: 'live-radio',
    title: '24/7 Live Radio',
    subtitle: 'Tune into live global FM',
    gradient: 'from-emerald-500/75 via-teal-700/50 to-zinc-900',
  },
];

function matchesQuickMood(track: Track, moodChip: string): boolean {
  if (moodChip === 'All') return true;
  const hay = `${track.mood || ''} ${track.genre || ''} ${track.name || ''}`.toLowerCase();
  switch (moodChip) {
    case 'Energize':
      return /energ|pop|edm|dance|upbeat|happy/.test(hay) || (track.energy ?? 0) >= 0.7;
    case 'Relax':
      return /relax|chill|lofi|lo-fi|ambient|acoustic|calm/.test(hay) || (track.energy ?? 1) <= 0.45;
    case 'Focus':
      return /focus|study|lofi|classical|instrumental|piano|ambient/.test(hay) || (track.instrumentalness ?? 0) > 0.35;
    case 'Workout':
      return /work|gym|edm|rock|hip-hop|trap|energetic/.test(hay) || (track.tempo ?? 0) >= 122;
    case 'Commute':
      return /indie|pop|retro|hindi|bollywood|synth|electronic/.test(hay);
    case 'Sad':
      return /sad|melanch|acoustic|slow|ballad|blues/.test(hay) || (track.valence ?? 1) <= 0.35;
    case 'Party':
      return /party|dance|punjabi|edm|club|hip-hop/.test(hay) || (track.danceability ?? 0) >= 0.72;
    case 'Romance':
      return /roman|love|soul|r&b|bollywood|indie/.test(hay);
    default:
      return true;
  }
}

const MIX_GRADIENTS = [
  'from-[#fa405e]/40 via-[#8b5cf6]/30 to-[#08080a]',
  'from-cyan-500/35 via-[#8b5cf6]/30 to-[#08080a]',
  'from-amber-500/35 via-[#fa405e]/30 to-[#08080a]',
  'from-emerald-500/35 via-teal-600/25 to-[#08080a]',
  'from-fuchsia-500/35 via-indigo-600/30 to-[#08080a]',
  'from-rose-500/35 via-orange-500/25 to-[#08080a]',
];

function normalizeBuiltinItem(raw: Track): Track {
  return {
    ...raw,
    name: raw.name || raw.title || 'Untitled Track',
    title: raw.title || raw.name || 'Untitled Track',
    artists: raw.artists || raw.artist || 'Unknown Artist',
    artist: raw.artist || raw.artists || 'Unknown Artist',
    artworkUrl: raw.artworkUrl || raw.artwork,
    stream_url: raw.stream_url || raw.audio_source,
    source: raw.source || (raw.provider === 'nimbus_builtin' ? 'nimbus_builtin' : raw.source),
    is_full_track: true,
    is_live: false,
  };
}

export const HomeView: React.FC = () => {
  const {
    currentTrack,
    likedTracks,
    playHistory,
    localTracks,
    offlineTracks,
    preferredLanguages,
    isOnline,
    setTrack,
    addMultipleToQueue,
    openVirtualMix,
    openArtist,
    openFullSongs,
    setAddMusicOpen,
    setActiveView,
    startSongRadio,
  } = usePlayerStore(
    useShallow((s) => ({
      currentTrack: s.currentTrack,
      likedTracks: s.likedTracks,
      playHistory: s.playHistory,
      localTracks: s.localTracks,
      offlineTracks: s.offlineTracks,
      preferredLanguages: s.preferredLanguages,
      isOnline: s.isOnline,
      setTrack: s.setTrack,
      addMultipleToQueue: s.addMultipleToQueue,
      openVirtualMix: s.openVirtualMix,
      openArtist: s.openArtist,
      openFullSongs: s.openFullSongs,
      setAddMusicOpen: s.setAddMusicOpen,
      setActiveView: s.setActiveView,
      startSongRadio: s.startSongRadio,
    }))
  );
  const palette = useTrackPalette(currentTrack);

  // Quick Mood filter (YTM Mood Chips)
  const [quickMood, setQuickMood] = useState<string>('All');
  const [hubLoadingId, setHubLoadingId] = useState<string | null>(null);

  // Built-in offline + paginated catalogue state
  const [builtinCatalog, setBuiltinCatalog] = useState<Track[]>([]);
  const [allSongs, setAllSongs] = useState<Track[]>([]);
  const [allSongsTotal, setAllSongsTotal] = useState<number>(0);
  const [allSongsHasMore, setAllSongsHasMore] = useState<boolean>(false);
  const [loadingMore, setLoadingMore] = useState<boolean>(false);

  // Dynamic Genres & Moods (ONLY categories with >0 playable verified tracks)
  const [availableGenres, setAvailableGenres] = useState<MusicGenreCount[]>([]);
  const [availableMoods, setAvailableMoods] = useState<MusicMoodCount[]>([]);
  const [selectedGenre, setSelectedGenre] = useState<string>('All');
  const [selectedMood, setSelectedMood] = useState<string>('All');

  // Discovery, Live Releases, Radio, Trending & Local Server
  const [trendingFull, setTrendingFull] = useState<Track[]>([]);
  const [liveNewReleases, setLiveNewReleases] = useState<Track[]>([]);
  const [liveStations, setLiveStations] = useState<Track[]>([]);
  const [madeForYou, setMadeForYou] = useState<MadeForYouResponse | null>(null);
  const [serverLocal, setServerLocal] = useState<Track[]>([]);

  // Initial load: /api/music/catalog + genres + moods + online discovery tailored by preferredLanguages
  useEffect(() => {
    let active = true;

    const loadBuiltinAndCategories = async () => {
      if (isOnline) {
        try {
          const [catRes, genRes, moodRes] = await Promise.all([
            fetch(`${API_BASE_URL}/api/music/catalog?limit=120&offset=0`),
            fetch(`${API_BASE_URL}/api/music/genres`),
            fetch(`${API_BASE_URL}/api/music/moods`),
          ]);
          if (catRes.ok) {
            const catData = await catRes.json();
            const list = (catData.tracks || []).map(normalizeBuiltinItem);
            if (active && list.length > 0) {
              setBuiltinCatalog(list);
            }
            if (genRes.ok) {
              const gData = await genRes.json();
              if (active && Array.isArray(gData.genres)) setAvailableGenres(gData.genres);
            }
            if (moodRes.ok) {
              const mData = await moodRes.json();
              if (active && Array.isArray(mData.moods)) setAvailableMoods(mData.moods);
            }
            return;
          }
        } catch {
          // Offline / backend unreachable -> load directly from bundled /music/catalog.json
        }
      }

      try {
        const offRes = await fetch('/music/catalog.json');
        if (offRes.ok) {
          const offData = await offRes.json();
          const list: Track[] = (offData.tracks || []).map(normalizeBuiltinItem);
          if (active) {
            setBuiltinCatalog(list);
            const gCounts = new Map<string, number>();
            const mCounts = new Map<string, number>();
            for (const t of list) {
              if (t.genre) gCounts.set(t.genre, (gCounts.get(t.genre) || 0) + 1);
              if (t.mood) mCounts.set(t.mood, (mCounts.get(t.mood) || 0) + 1);
            }
            setAvailableGenres(
              Array.from(gCounts.entries())
                .map(([name, count]) => ({ name, count }))
                .sort((a, b) => b.count - a.count)
            );
            setAvailableMoods(
              Array.from(mCounts.entries())
                .map(([name, count]) => ({ name, count }))
                .sort((a, b) => b.count - a.count)
            );
          }
        }
      } catch (e) {
        console.warn('[Home] Offline catalog fallback failed:', e);
      }
    };

    void loadBuiltinAndCategories();

    if (!isOnline) {
      return () => {
        active = false;
      };
    }

    const likedIds = likedTracks.filter(Boolean).map((t) => t.id).slice(0, 30);
    const recentIds = playHistory.filter((h) => h?.track).map((h) => h.track.id).slice(0, 30);
    const pickedLang = preferredLanguages.find((l) => l !== 'All');
    const langTag = pickedLang ? pickedLang.toLowerCase() : 'bollywood';

    fetch(`${API_BASE_URL}/api/made-for-you`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        liked_ids: likedIds,
        recent_ids: recentIds,
        languages: preferredLanguages,
      }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data) setMadeForYou(data);
      })
      .catch(() => {});

    fetch(`${API_BASE_URL}/api/live/trending?limit=16`)
      .then((r) => (r.ok ? r.json() : fetch(`${API_BASE_URL}/api/full/trending?limit=16`).then((fb) => (fb.ok ? fb.json() : null))))
      .then((data) => {
        if (active && data?.tracks) setTrendingFull(data.tracks);
      })
      .catch(() => {});

    fetch(`${API_BASE_URL}/api/live/new-releases?limit=12`)
      .then((r) => (r.ok ? r.json() : fetch(`${API_BASE_URL}/api/full/trending?limit=12`).then((fb) => (fb.ok ? fb.json() : null))))
      .then((data) => {
        if (active && data?.tracks) setLiveNewReleases(data.tracks);
      })
      .catch(() => {});

    fetch(`${API_BASE_URL}/api/radio/stations?tag=${encodeURIComponent(langTag)}&limit=8`)
      .then((r) =>
        r.ok
          ? r.json()
          : fetch(`${API_BASE_URL}/api/radio-live/stations?category=${encodeURIComponent(langTag)}&limit=8`).then((fb) =>
              fb.ok ? fb.json() : null
            )
      )
      .then((data) => {
        const list = data?.stations || data?.tracks || [];
        if (active && Array.isArray(list)) setLiveStations(list);
      })
      .catch(() => {});

    fetch(`${API_BASE_URL}/api/local/tracks`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data?.tracks) setServerLocal(data.tracks);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [likedTracks.length, isOnline, preferredLanguages]);

  // Paginated / filtered All Songs feed (with seamless offline filter fallback)
  useEffect(() => {
    let active = true;
    const params = new URLSearchParams({ limit: '12', offset: '0' });
    if (selectedGenre !== 'All') params.set('genre', selectedGenre);
    if (selectedMood !== 'All') params.set('mood', selectedMood);

    fetch(`${API_BASE_URL}/api/music/catalog?${params.toString()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active) return;
        if (data?.tracks) {
          setAllSongs(data.tracks.map(normalizeBuiltinItem));
          setAllSongsTotal(Number(data.total || data.tracks.length));
          setAllSongsHasMore(Boolean(data.has_more));
          return;
        }
        throw new Error('Fallback to local filter');
      })
      .catch(() => {
        if (!active) return;
        const filtered = builtinCatalog.filter((t) => {
          const gOk = selectedGenre === 'All' || (t.genre || '').toLowerCase() === selectedGenre.toLowerCase();
          const mOk = selectedMood === 'All' || (t.mood || '').toLowerCase() === selectedMood.toLowerCase();
          return gOk && mOk;
        });
        setAllSongs(filtered.slice(0, 12));
        setAllSongsTotal(filtered.length);
        setAllSongsHasMore(filtered.length > 12);
      });

    return () => {
      active = false;
    };
  }, [selectedGenre, selectedMood, builtinCatalog]);

  const handleLoadMoreSongs = async () => {
    if (loadingMore || !allSongsHasMore) return;
    setLoadingMore(true);
    const nextOffset = allSongs.length;
    try {
      const params = new URLSearchParams({ limit: '12', offset: String(nextOffset) });
      if (selectedGenre !== 'All') params.set('genre', selectedGenre);
      if (selectedMood !== 'All') params.set('mood', selectedMood);
      const res = await fetch(`${API_BASE_URL}/api/music/catalog?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        const extra = (data.tracks || []).map(normalizeBuiltinItem);
        setAllSongs((prev) => [...prev, ...extra]);
        setAllSongsHasMore(Boolean(data.has_more));
        setLoadingMore(false);
        return;
      }
    } catch {
      // Offline fallback pagination
    }
    const filtered = builtinCatalog.filter((t) => {
      const gOk = selectedGenre === 'All' || (t.genre || '').toLowerCase() === selectedGenre.toLowerCase();
      const mOk = selectedMood === 'All' || (t.mood || '').toLowerCase() === selectedMood.toLowerCase();
      return gOk && mOk;
    });
    setAllSongs(filtered.slice(0, nextOffset + 12));
    setAllSongsHasMore(filtered.length > nextOffset + 12);
    setLoadingMore(false);
  };

  // Section 1: Featured Music
  const featuredTracks = useMemo(() => {
    return builtinCatalog.slice(0, 6);
  }, [builtinCatalog]);

  // Section 3: Recently Added (local user imports + newest built-in + server local)
  const recentlyAdded = useMemo(() => {
    const seen = new Set<string>();
    const list: Track[] = [];
    for (const t of [...localTracks, ...serverLocal, ...[...builtinCatalog].reverse()]) {
      if (!t || !t.id || seen.has(t.id)) continue;
      seen.add(t.id);
      list.push(t);
      if (list.length >= 9) break;
    }
    return list;
  }, [localTracks, serverLocal, builtinCatalog]);

  // Section 5: Chill & Lo-Fi
  const chillLofiTracks = useMemo(() => {
    return builtinCatalog.filter((t) =>
      ['Chill', 'Lo-Fi', 'Ambient', 'Relaxed', 'Study', 'Focus'].some(
        (k) =>
          (t.genre || '').toLowerCase() === k.toLowerCase() ||
          (t.mood || '').toLowerCase() === k.toLowerCase()
      )
    );
  }, [builtinCatalog]);

  // Section 6: Electronic & Dance
  const electronicDanceTracks = useMemo(() => {
    return builtinCatalog.filter((t) =>
      ['Electronic', 'Dance', 'Hip-Hop', 'Energetic', 'Party'].some(
        (k) =>
          (t.genre || '').toLowerCase() === k.toLowerCase() ||
          (t.mood || '').toLowerCase() === k.toLowerCase()
      )
    );
  }, [builtinCatalog]);

  // Section 7: Recommended For You (Spotify KNN)
  const madeForYouCards = useMemo(() => {
    if (!madeForYou) return [];
    return [madeForYou.discover_weekly, ...madeForYou.daily_mixes, madeForYou.on_repeat];
  }, [madeForYou]);

  // Quick Picks (4-row swipeable pool filtered by Mood chip & online/offline status)
  const quickPickTracks = useMemo(() => {
    const seen = new Set<string>();
    const rawPool = isOnline
      ? [
          ...offlineTracks,
          ...localTracks,
          ...trendingFull,
          ...liveNewReleases,
          ...builtinCatalog,
          ...serverLocal,
        ]
      : [...offlineTracks, ...localTracks, ...builtinCatalog];

    const filtered: Track[] = [];
    for (const t of rawPool) {
      if (!t?.id || seen.has(t.id)) continue;
      if (!matchesQuickMood(t, quickMood)) continue;
      seen.add(t.id);
      filtered.push(t);
      if (filtered.length >= 20) break;
    }
    if (filtered.length < 8) {
      for (const t of rawPool) {
        if (!t?.id || seen.has(t.id)) continue;
        seen.add(t.id);
        filtered.push(t);
        if (filtered.length >= 16) break;
      }
    }
    return filtered;
  }, [isOnline, offlineTracks, localTracks, trendingFull, liveNewReleases, builtinCatalog, serverLocal, quickMood]);

  const handleOpenDiscoveryHub = async (hub: (typeof DISCOVERY_HUBS)[number]) => {
    if (hub.id === 'live-radio') {
      if (liveStations.length > 0) {
        openVirtualMix({
          title: '24/7 Live Radio',
          subtitle: 'Live global & regional radio stations',
          tracks: liveStations,
        });
      } else {
        setActiveView('explore');
      }
      return;
    }

    if (!isOnline || !hub.slug) {
      openVirtualMix({
        title: hub.title,
        subtitle: isOnline ? hub.subtitle : `${hub.subtitle} • Offline Cache`,
        tracks: quickPickTracks.slice(0, 16),
      });
      return;
    }

    setHubLoadingId(hub.id);
    try {
      const res = await fetch(`${API_BASE_URL}/api/categories/${encodeURIComponent(hub.slug)}`);
      if (res.ok) {
        const data = await res.json();
        const tracks: Track[] = data?.tracks || [];
        if (tracks.length > 0) {
          openVirtualMix({
            title: hub.title,
            subtitle: hub.subtitle,
            tracks,
          });
          setHubLoadingId(null);
          return;
        }
      }
    } catch {
      // Fall back cleanly to Explore view or Quick Picks
    }
    setHubLoadingId(null);
    setActiveView('explore');
  };

  const topArtists = useMemo(() => {
    const map = new Map<string, { name: string; genre?: string; artwork?: string | null }>();
    for (const t of [...builtinCatalog, ...trendingFull]) {
      const name = (t.artists || t.artist || '').split(',')[0].trim();
      if (!name || name === 'Unknown Artist') continue;
      const key = name.toLowerCase();
      if (!map.has(key)) {
        map.set(key, { name, genre: t.genre, artwork: t.artworkUrl || t.artwork });
      }
      if (map.size >= 12) break;
    }
    return Array.from(map.values());
  }, [builtinCatalog, trendingFull]);

  return (
    <div className="relative px-4 sm:px-8 pt-5 pb-36 md:pb-28 space-y-9 max-w-7xl mx-auto">
      {/* Dynamic Cover-Art Ambient Color Bleed */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-6 -left-10 -right-10 h-80 -z-10 transition-all duration-[900ms]"
        style={{ background: paletteToCss(palette, 0.24) }}
      />

      {/* 0A. YOUTUBE MUSIC MOOD CHIPS BAR */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        {YTM_MOOD_CHIPS.map((chip) => {
          const active = quickMood === chip;
          return (
            <button
              key={chip}
              type="button"
              onClick={() => setQuickMood(chip)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-all border ${
                active
                  ? 'bg-gradient-to-r from-[#fa405e] to-[#8b5cf6] border-transparent text-white font-semibold shadow-md shadow-[#fa405e]/20'
                  : 'bg-white/[0.06] hover:bg-white/[0.12] border-white/10 text-zinc-200'
              }`}
            >
              {chip}
            </button>
          );
        })}
      </div>

      {/* 0B. QUICK PICKS — 4-ROW SWIPEABLE CAROUSEL */}
      {quickPickTracks.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-[11px] font-mono uppercase tracking-widest text-[#fa405e] flex items-center gap-1">
                <Zap className="w-3 h-3" />
                {isOnline ? 'Start Radio From A Song' : 'Offline & Local Instant Picks'}
              </p>
              <h2 className="font-display text-2xl font-extrabold text-white tracking-tight">
                Quick Picks {quickMood !== 'All' ? `• ${quickMood}` : ''}
              </h2>
            </div>

            <button
              type="button"
              onClick={() => {
                if (quickPickTracks[0]) {
                  void startSongRadio(quickPickTracks[0]);
                }
              }}
              className="px-4 py-1.5 rounded-full bg-white/[0.08] hover:bg-white/[0.16] border border-white/15 text-xs font-semibold text-white flex items-center gap-1.5"
            >
              <Play className="w-3.5 h-3.5 fill-white" />
              Play All
            </button>
          </div>

          <div className="grid grid-rows-4 grid-flow-col auto-cols-[88%] sm:auto-cols-[340px] gap-2 overflow-x-auto no-scrollbar snap-x pb-2">
            {quickPickTracks.map((t) => (
              <div key={`qp-${t.id}`} className="snap-start">
                <TrackRow
                  track={t}
                  compact
                  showDuration
                  onRowClick={() => void startSongRadio(t)}
                />
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 0C. GAANA DISCOVERY HUBS & CHARTS */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-[11px] font-mono uppercase tracking-widest text-[#8b5cf6] flex items-center gap-1">
              <Compass className="w-3 h-3" />
              Charts, Regional Moods &amp; Live Stations
            </p>
            <h2 className="font-display text-2xl font-extrabold text-white tracking-tight">
              Discovery Hubs
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setActiveView('explore')}
            className="text-xs font-mono text-zinc-400 hover:text-white transition-colors"
          >
            All Categories →
          </button>
        </div>

        <div className="flex gap-3 overflow-x-auto no-scrollbar pb-2">
          {DISCOVERY_HUBS.map((hub) => {
            const busy = hubLoadingId === hub.id;
            return (
              <button
                key={hub.id}
                type="button"
                onClick={() => void handleOpenDiscoveryHub(hub)}
                className={`group w-44 sm:w-48 h-24 flex-shrink-0 rounded-2xl p-3.5 text-left border border-white/10 hover:border-white/30 bg-gradient-to-br ${hub.gradient} transition-all flex flex-col justify-between shadow-lg`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-mono uppercase tracking-wider text-white/80">
                    {busy ? 'Loading...' : 'Mix'}
                  </span>
                  {busy ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-white" />
                  ) : (
                    <Play className="w-3.5 h-3.5 text-white/80 group-hover:scale-110 transition-transform" />
                  )}
                </div>
                <div>
                  <div className="font-display text-sm font-extrabold text-white truncate">
                    {hub.title}
                  </div>
                  <div className="text-[10px] text-white/75 truncate">{hub.subtitle}</div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 1. FEATURED MUSIC HERO + GRID */}
      <section className="space-y-4">
        <div className="glass-panel rounded-3xl p-5 sm:p-6 border border-white/10 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shadow-2xl">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-[10px] font-mono font-bold text-emerald-300">
              <ShieldCheck className="w-3.5 h-3.5" />
              COMMERCIAL RIGHTS VERIFIED • OFFLINE READY
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              Featured Music &amp; Instant Offline Library
            </h1>
            <p className="text-xs sm:text-sm text-zinc-400 max-w-2xl">
              Stream {builtinCatalog.length} verified full-length bundled tracks offline right away, import your own audio via drag-and-drop, or explore AI-powered mixes.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {featuredTracks.length > 0 && (
              <button
                onClick={() => {
                  void setTrack(featuredTracks[0], true, true);
                  if (featuredTracks.length > 1) addMultipleToQueue(featuredTracks.slice(1));
                }}
                className="px-4 py-2 rounded-full bg-gradient-to-r from-[#fa405e] to-[#8b5cf6] hover:brightness-110 text-xs font-bold text-white flex items-center gap-1.5 shadow-lg shadow-[#fa405e]/20"
              >
                <Play className="w-3.5 h-3.5 fill-white" />
                Play Featured
              </button>
            )}
            <button
              onClick={() => setAddMusicOpen(true)}
              className="px-4 py-2 rounded-full bg-white/[0.08] hover:bg-white/[0.15] border border-white/15 text-xs font-semibold text-white flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5 text-[#fa405e]" />
              Add Local Music
            </button>
          </div>
        </div>

        {featuredTracks.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {featuredTracks.map((t) => (
              <TrackRow key={`feat-${t.id}`} track={t} compact showDuration />
            ))}
          </div>
        )}
      </section>

      {/* 2. NIMBUS ORIGINALS (Verified Built-In Offline Collection) */}
      {builtinCatalog.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-[11px] font-mono uppercase tracking-widest text-emerald-400 flex items-center gap-1">
                <Disc3 className="w-3 h-3" />
                Inbuilt Songs • Ready Offline ({builtinCatalog.length} Verified)
              </p>
              <h2 className="font-display text-2xl font-extrabold text-white tracking-tight">
                Nimbus Originals
              </h2>
            </div>

            <button
              onClick={() => {
                void setTrack(builtinCatalog[0], true, true);
                if (builtinCatalog.length > 1) addMultipleToQueue(builtinCatalog.slice(1, 20));
              }}
              className="px-4 py-1.5 rounded-full bg-white/[0.08] hover:bg-white/[0.16] border border-white/15 text-xs font-semibold text-white flex items-center gap-1.5"
            >
              <Play className="w-3.5 h-3.5 fill-white" />
              Play All
            </button>
          </div>

          <div className="flex gap-4 overflow-x-auto pb-2">
            {builtinCatalog.slice(0, 24).map((track) => (
              <div
                key={`orig-${track.id}`}
                onClick={() => void setTrack(track, true, true)}
                className="group w-44 flex-shrink-0 rounded-2xl p-3 bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 transition-all cursor-pointer space-y-2.5"
              >
                <div className="relative aspect-square rounded-xl overflow-hidden bg-zinc-900">
                  <SongArtwork
                    track={track}
                    className="w-full h-full group-hover:scale-105 transition-transform duration-300"
                    showVinylEffect={false}
                  />
                  <div className="absolute top-2 left-2">
                    <SourceBadge track={track} />
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      void setTrack(track, true, true);
                    }}
                    className="absolute bottom-2 right-2 w-9 h-9 rounded-full bg-white text-zinc-950 flex items-center justify-center shadow-xl opacity-0 group-hover:opacity-100 transition-opacity"
                    title="Play Track"
                  >
                    <Play className="w-4 h-4 fill-zinc-950 ml-0.5" />
                  </button>
                </div>
                <div>
                  <h4 className="text-sm font-semibold text-white truncate">{track.name}</h4>
                  <div className="flex items-center justify-between text-[11px] text-zinc-400 mt-0.5">
                    <span className="truncate">{track.genre} • {track.mood}</span>
                    <span className="font-mono text-[10px] text-zinc-500 flex items-center gap-0.5 flex-shrink-0 ml-1">
                      <Clock className="w-2.5 h-2.5" />
                      {formatDuration(track.duration, track.duration_ms)}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 3. RECENTLY ADDED (Built-in + User Local IndexedDB Imports) */}
      {recentlyAdded.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[11px] font-mono uppercase tracking-widest text-zinc-400 flex items-center gap-1">
                <Flame className="w-3 h-3 text-[#fa405e]" />
                Built-In &amp; Your Local Imports
              </p>
              <h2 className="font-display text-2xl font-extrabold text-white tracking-tight">
                Recently Added
              </h2>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {recentlyAdded.map((track) => (
              <TrackRow key={`recent-${track.id}`} track={track} compact showAlbum />
            ))}
          </div>
        </section>
      )}

      {/* 4. TRENDING MUSIC (Populated only when genuine popularity / Audius data exists) */}
      {trendingFull.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[11px] font-mono uppercase tracking-widest text-emerald-400 flex items-center gap-1">
                <Radio className="w-3 h-3" />
                Live Streaming Discovery
              </p>
              <h2 className="font-display text-2xl font-extrabold text-white tracking-tight">
                Trending Music
              </h2>
            </div>

            <button
              onClick={openFullSongs}
              className="text-xs font-mono text-zinc-400 hover:text-white transition-colors"
            >
              See all →
            </button>
          </div>

          <div className="flex gap-4 overflow-x-auto pb-2">
            {trendingFull.slice(0, 10).map((track) => {
              const primaryArtist = (track.artists || track.artist || '').split(',')[0].trim();
              return (
                <div
                  key={track.id}
                  onClick={() => void setTrack(track, true, true)}
                  className="group w-44 flex-shrink-0 rounded-2xl p-3 bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 transition-all cursor-pointer space-y-2.5"
                >
                  <div className="relative aspect-square rounded-xl overflow-hidden bg-zinc-900">
                    <SongArtwork
                      track={track}
                      className="w-full h-full group-hover:scale-105 transition-transform duration-300"
                      showVinylEffect={false}
                    />
                    <div className="absolute top-2 left-2">
                      <SourceBadge track={track} />
                    </div>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        void startSongRadio(track);
                      }}
                      className="absolute bottom-2 right-2 w-9 h-9 rounded-full bg-white text-zinc-950 flex items-center justify-center shadow-xl opacity-0 group-hover:opacity-100 transition-opacity"
                      title="Play Track & Radio"
                    >
                      <Play className="w-4 h-4 fill-zinc-950 ml-0.5" />
                    </button>
                  </div>

                  <div>
                    <h4 className="text-sm font-semibold text-white truncate">{track.name || track.title}</h4>
                    <div className="flex items-center justify-between text-[11px] text-zinc-400 mt-0.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openArtist(primaryArtist);
                        }}
                        className="hover:text-white hover:underline truncate"
                      >
                        {primaryArtist}
                      </button>
                      <span className="font-mono text-[10px] text-zinc-500 flex items-center gap-0.5 flex-shrink-0 ml-1">
                        <Clock className="w-2.5 h-2.5" />
                        {formatDuration(track.duration, track.duration_ms)}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 4B. LIVE NEW RELEASES (Auto-updated zero-key stream feed) */}
      {isOnline && liveNewReleases.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[11px] font-mono uppercase tracking-widest text-cyan-400 flex items-center gap-1">
                <Sparkles className="w-3 h-3" />
                Fresh Cloud Releases • Downloadable Offline
              </p>
              <h2 className="font-display text-2xl font-extrabold text-white tracking-tight">
                New Releases
              </h2>
            </div>
            <button
              type="button"
              onClick={openFullSongs}
              className="text-xs font-mono text-zinc-400 hover:text-white transition-colors"
            >
              Explore Full Streams →
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {liveNewReleases.slice(0, 6).map((t) => (
              <TrackRow key={`newrel-${t.id}`} track={t} compact />
            ))}
          </div>
        </section>
      )}

      {/* 4C. 24/7 LIVE RADIO STATIONS (Preferred Language Tailored) */}
      {isOnline && liveStations.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[11px] font-mono uppercase tracking-widest text-rose-400 flex items-center gap-1">
                <Radio className="w-3 h-3" />
                Live 24/7 Streams • Zero Key
              </p>
              <h2 className="font-display text-2xl font-extrabold text-white tracking-tight">
                Live Radio Channels
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setActiveView('explore')}
              className="text-xs font-mono text-zinc-400 hover:text-white transition-colors"
            >
              All Stations →
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {liveStations.slice(0, 4).map((st) => (
              <TrackRow key={`home-radio-${st.id}`} track={st} compact />
            ))}
          </div>
        </section>
      )}

      {/* 5. CHILL & LO-FI */}
      {chillLofiTracks.length > 0 && (
        <section className="space-y-3">
          <div>
            <p className="text-[11px] font-mono uppercase tracking-widest text-sky-400">
              Deep Focus, Study &amp; Atmospheric
            </p>
            <h2 className="font-display text-2xl font-extrabold text-white tracking-tight">
              Chill &amp; Lo-Fi
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {chillLofiTracks.slice(0, 6).map((t) => (
              <TrackRow key={`chill-${t.id}`} track={t} compact />
            ))}
          </div>
        </section>
      )}

      {/* 6. ELECTRONIC & DANCE */}
      {electronicDanceTracks.length > 0 && (
        <section className="space-y-3">
          <div>
            <p className="text-[11px] font-mono uppercase tracking-widest text-[#fa405e]">
              High-Energy Beats &amp; Groove
            </p>
            <h2 className="font-display text-2xl font-extrabold text-white tracking-tight">
              Electronic &amp; Dance
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {electronicDanceTracks.slice(0, 6).map((t) => (
              <TrackRow key={`edm-${t.id}`} track={t} compact />
            ))}
          </div>
        </section>
      )}

      {/* 7. RECOMMENDED FOR YOU (Spotify KNN Acoustic Similarity Mixes) */}
      {madeForYouCards.length > 0 && (
        <section className="space-y-3">
          <div>
            <p className="text-[11px] font-mono uppercase tracking-widest text-[#fa405e] flex items-center gap-1">
              <Sparkles className="w-3 h-3" />
              Spotify KNN Recommendation Engine
            </p>
            <h2 className="font-display text-2xl font-extrabold text-white tracking-tight">
              Recommended For You
            </h2>
          </div>

          <div className="flex gap-4 overflow-x-auto pb-2">
            {madeForYouCards.map((mix, idx) => (
              <div
                key={mix.id}
                onClick={() => openVirtualMix(mix)}
                className="group w-44 sm:w-48 flex-shrink-0 rounded-2xl p-3 bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 transition-all cursor-pointer space-y-2.5"
              >
                <div
                  className={`relative rounded-xl overflow-hidden bg-gradient-to-br ${
                    MIX_GRADIENTS[idx % MIX_GRADIENTS.length]
                  }`}
                >
                  <PlaylistCover tracks={mix.tracks} className="w-full aspect-square" />
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      if (mix.tracks.length > 0) {
                        void setTrack(mix.tracks[0], true, true);
                        if (mix.tracks.length > 1) addMultipleToQueue(mix.tracks.slice(1));
                      }
                    }}
                    className="absolute bottom-2 right-2 w-10 h-10 rounded-full bg-gradient-to-tr from-[#fa405e] to-[#8b5cf6] text-white flex items-center justify-center shadow-xl opacity-0 group-hover:opacity-100 translate-y-1 group-hover:translate-y-0 transition-all"
                    title={`Play ${mix.title}`}
                  >
                    <Play className="w-4 h-4 fill-white ml-0.5" />
                  </button>
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white truncate group-hover:text-[#fa405e] transition-colors">
                    {mix.title}
                  </h3>
                  <p className="text-[11px] text-zinc-400 line-clamp-2 mt-0.5 leading-snug">
                    {mix.subtitle}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Top Artists Quick Links */}
      {topArtists.length > 0 && (
        <section className="space-y-3">
          <div>
            <p className="text-[11px] font-mono uppercase tracking-widest text-zinc-400">
              Artist Profiles &amp; Radios
            </p>
            <h2 className="font-display text-2xl font-extrabold text-white tracking-tight">
              Artists
            </h2>
          </div>

          <div className="flex gap-4 overflow-x-auto pb-2">
            {topArtists.map((artist) => (
              <button
                key={artist.name}
                onClick={() => openArtist(artist.name)}
                className="group w-28 flex-shrink-0 flex flex-col items-center text-center gap-2 p-2 rounded-2xl hover:bg-white/[0.06] transition-colors"
              >
                <div className="w-20 h-20 rounded-full overflow-hidden border-2 border-white/10 group-hover:border-[#fa405e] transition-colors bg-gradient-to-tr from-[#fa405e]/40 to-[#8b5cf6]/40 flex items-center justify-center shadow-xl">
                  {artist.artwork ? (
                    <img
                      src={artist.artwork}
                      alt={artist.name}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <User className="w-7 h-7 text-white/80" />
                  )}
                </div>
                <div className="w-full">
                  <div className="text-xs font-semibold text-white truncate">{artist.name}</div>
                  <div className="text-[10px] font-mono text-zinc-500 capitalize truncate">
                    {artist.genre || 'Artist'}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* 8. ALL SONGS (Paginated Playable Catalogue with Dynamic Genre & Mood Filter Chips) */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-mono uppercase tracking-widest text-zinc-400 flex items-center gap-1">
              <Music2 className="w-3 h-3 text-[#8b5cf6]" />
              Playable Verified Library ({allSongsTotal} tracks)
            </p>
            <h2 className="font-display text-2xl font-extrabold text-white tracking-tight">
              All Songs
            </h2>
          </div>

          {allSongs.length > 0 && (
            <button
              onClick={() => {
                void setTrack(allSongs[0], true, true);
                if (allSongs.length > 1) addMultipleToQueue(allSongs.slice(1));
              }}
              className="px-4 py-1.5 rounded-full bg-white/[0.08] hover:bg-white/[0.16] border border-white/15 text-xs font-semibold text-white flex items-center gap-1.5"
            >
              <Play className="w-3.5 h-3.5 fill-white" />
              Play Filtered
            </button>
          )}
        </div>

        {/* Dynamic Genre Filter Chips (ONLY non-empty playable genres shown) */}
        {availableGenres.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
            <span className="text-[10px] font-mono uppercase text-zinc-500 mr-1 shrink-0">Genre:</span>
            <button
              onClick={() => setSelectedGenre('All')}
              className={`px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap transition-all ${
                selectedGenre === 'All'
                  ? 'bg-gradient-to-r from-[#fa405e] to-[#8b5cf6] text-white font-semibold'
                  : 'bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-zinc-300'
              }`}
            >
              All Genres
            </button>
            {availableGenres.map((g) => (
              <button
                key={g.name}
                onClick={() => setSelectedGenre(g.name)}
                className={`px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap transition-all ${
                  selectedGenre === g.name
                    ? 'bg-gradient-to-r from-[#fa405e] to-[#8b5cf6] text-white font-semibold'
                    : 'bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-zinc-300'
                }`}
              >
                {g.name} <span className="opacity-65 font-mono text-[10px]">({g.count})</span>
              </button>
            ))}
          </div>
        )}

        {/* Dynamic Mood Filter Chips (ONLY non-empty playable moods shown) */}
        {availableMoods.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
            <span className="text-[10px] font-mono uppercase text-zinc-500 mr-1 shrink-0">Mood:</span>
            <button
              onClick={() => setSelectedMood('All')}
              className={`px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap transition-all ${
                selectedMood === 'All'
                  ? 'bg-white text-zinc-950 font-semibold'
                  : 'bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-zinc-300'
              }`}
            >
              All Moods
            </button>
            {availableMoods.map((m) => (
              <button
                key={m.name}
                onClick={() => setSelectedMood(m.name)}
                className={`px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap transition-all ${
                  selectedMood === m.name
                    ? 'bg-white text-zinc-950 font-semibold'
                    : 'bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-zinc-300'
                }`}
              >
                {m.name} <span className="opacity-65 font-mono text-[10px]">({m.count})</span>
              </button>
            ))}
          </div>
        )}

        {/* Paginated Songs Grid */}
        {allSongs.length === 0 ? (
          <div className="py-12 text-center rounded-2xl bg-white/[0.03] border border-white/10 text-xs font-mono text-zinc-400">
            No playable songs match both "{selectedGenre}" and "{selectedMood}".
          </div>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {allSongs.map((t, i) => (
                <TrackRow key={`all-${t.id}`} track={t} index={i} showAlbum />
              ))}
            </div>

            {allSongsHasMore && (
              <div className="flex justify-center pt-2">
                <button
                  onClick={() => void handleLoadMoreSongs()}
                  disabled={loadingMore}
                  className="px-6 py-2 rounded-full bg-white/[0.08] hover:bg-white/[0.15] border border-white/15 text-xs font-semibold text-white flex items-center gap-2"
                >
                  {loadingMore && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{loadingMore ? 'Loading...' : `Load More (${allSongs.length} / ${allSongsTotal})`}</span>
                </button>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
};
