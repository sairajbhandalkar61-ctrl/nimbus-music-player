import React, { useEffect, useState } from 'react';
import {
  Wand2,
  Radio,
  Compass,
  Flame,
  Globe2,
  Music,
  Sparkles,
  ArrowLeft,
  Play,
  Shuffle,
  Disc3,
  Archive,
} from 'lucide-react';
import { VibeMixerView } from './VibeMixerView';
import { FullSongsView } from './FullSongsView';
import { GalleryView } from './GalleryView';
import { TrackRow } from './TrackRow';
import { SongArtwork } from './SongArtwork';
import { useShallow } from 'zustand/react/shallow';
import { usePlayerStore } from '../store/usePlayerStore';
import { API_BASE_URL } from '../lib/config';
import { CategoryDefinition, CategoryFeedResponse, Track } from '../types';

type ExploreTab = 'browse' | 'mixer' | 'charts' | 'catalog';

const LIVE_RADIO_PILLS = [
  { id: 'bollywood', label: 'Bollywood' },
  { id: 'hindi', label: 'Hindi' },
  { id: 'marathi', label: 'Marathi' },
  { id: 'punjabi', label: 'Punjabi' },
  { id: 'lofi', label: 'Lo-Fi 24/7' },
  { id: 'kpop', label: 'K-Pop' },
  { id: 'jazz', label: 'Jazz' },
  { id: 'classical', label: 'Classical' },
  { id: 'rock', label: 'Rock' },
  { id: 'hiphop', label: 'Hip-Hop' },
  { id: 'retro', label: '90s Retro' },
  { id: 'devotional', label: 'Devotional' },
  { id: 'chill', label: 'Chill' },
];

const ARCHIVE_PILLS = [
  { id: 'classical', label: 'Classical' },
  { id: 'indian-classical', label: 'Indian Classical' },
  { id: 'jazz', label: 'Vintage Jazz' },
  { id: 'blues', label: 'Blues' },
  { id: 'folk', label: 'Folk & Acoustic' },
  { id: 'ambient', label: 'Ambient' },
  { id: 'vintage', label: '78rpm & Retro' },
];

const radioShelfCache = new Map<string, Track[]>();
const archiveShelfCache = new Map<string, Track[]>();
const categoryDetailCache = new Map<string, CategoryFeedResponse>();

export const ExploreView: React.FC = () => {
  const { setTrack, addMultipleToQueue, preferredLanguages } = usePlayerStore(
    useShallow((s) => ({
      setTrack: s.setTrack,
      addMultipleToQueue: s.addMultipleToQueue,
      preferredLanguages: s.preferredLanguages,
    }))
  );

  const [tab, setTab] = useState<ExploreTab>('browse');
  const [groups, setGroups] = useState<{
    regional: CategoryDefinition[];
    genres: CategoryDefinition[];
    vibes: CategoryDefinition[];
  }>({ regional: [], genres: [], vibes: [] });
  const [loadingCats, setLoadingCats] = useState(true);

  // Selected Category Detail state
  const [selectedCategory, setSelectedCategory] = useState<CategoryDefinition | null>(null);
  const [categoryData, setCategoryData] = useState<CategoryFeedResponse | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Live Radio horizontal shelf (respect preferred music language)
  const initialLang = preferredLanguages.find((l) => l !== 'All');
  const initialRadioTag = initialLang ? initialLang.toLowerCase() : 'bollywood';
  const [radioTag, setRadioTag] = useState(initialRadioTag);
  const [radioStations, setRadioStations] = useState<Track[]>(() => radioShelfCache.get(initialRadioTag) || []);
  const [loadingRadio, setLoadingRadio] = useState(!radioShelfCache.has(initialRadioTag));

  // Internet Archive classics shelf
  const [archiveCat, setArchiveCat] = useState('classical');
  const [archiveTracks, setArchiveTracks] = useState<Track[]>(() => archiveShelfCache.get('classical') || []);
  const [loadingArchive, setLoadingArchive] = useState(!archiveShelfCache.has('classical'));

  useEffect(() => {
    let active = true;
    fetch(`${API_BASE_URL}/api/categories`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data?.groups) {
          setGroups(data.groups);
        }
      })
      .catch((e) => console.warn('[Explore] Failed loading categories:', e))
      .finally(() => {
        if (active) setLoadingCats(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (radioShelfCache.has(radioTag)) {
      setRadioStations(radioShelfCache.get(radioTag)!);
      setLoadingRadio(false);
      return;
    }
    let active = true;
    setLoadingRadio(true);
    fetch(`${API_BASE_URL}/api/radio-live/stations?category=${encodeURIComponent(radioTag)}&limit=14`)
      .then((r) => (r.ok ? r.json() : { tracks: [] }))
      .then((data) => {
        if (!active) return;
        const list: Track[] = data.tracks || [];
        radioShelfCache.set(radioTag, list);
        setRadioStations(list);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingRadio(false);
      });
    return () => {
      active = false;
    };
  }, [radioTag]);

  useEffect(() => {
    if (archiveShelfCache.has(archiveCat)) {
      setArchiveTracks(archiveShelfCache.get(archiveCat)!);
      setLoadingArchive(false);
      return;
    }
    let active = true;
    setLoadingArchive(true);
    fetch(`${API_BASE_URL}/api/archive/browse?category=${encodeURIComponent(archiveCat)}&limit=12`)
      .then((r) => (r.ok ? r.json() : { tracks: [] }))
      .then((data) => {
        if (!active) return;
        const list: Track[] = data.tracks || [];
        archiveShelfCache.set(archiveCat, list);
        setArchiveTracks(list);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingArchive(false);
      });
    return () => {
      active = false;
    };
  }, [archiveCat]);

  const openCategory = async (cat: CategoryDefinition) => {
    setSelectedCategory(cat);
    if (categoryDetailCache.has(cat.slug)) {
      setCategoryData(categoryDetailCache.get(cat.slug)!);
      setLoadingDetail(false);
      return;
    }
    setCategoryData(null);
    setLoadingDetail(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/categories/${encodeURIComponent(cat.slug)}?limit=30`);
      if (res.ok) {
        const data: CategoryFeedResponse = await res.json();
        categoryDetailCache.set(cat.slug, data);
        setCategoryData(data);
      }
    } catch (e) {
      console.warn('[Explore] Category detail load failed:', e);
    } finally {
      setLoadingDetail(false);
    }
  };

  const handlePlayAll = (list: Track[], shuffleOrder = false) => {
    if (!list.length) return;
    const ordered = shuffleOrder
      ? [...list].sort(() => Math.random() - 0.5)
      : list;
    void setTrack(ordered[0], true, true);
    if (ordered.length > 1) {
      addMultipleToQueue(ordered.slice(1));
    }
  };

  return (
    <div className="px-4 sm:px-8 pt-5 pb-36 md:pb-28 max-w-7xl mx-auto space-y-6 select-none">
      {/* Explore Sub-Navigation */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-mono uppercase tracking-widest text-[#fa405e] flex items-center gap-1">
            <Flame className="w-3 h-3" />
            Multi-Genre, Regional, Archive & Live Radio
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            Explore Music Types
          </h1>
        </div>

        <div className="flex items-center gap-1.5 p-1 rounded-full bg-white/[0.05] border border-white/10 self-start md:self-auto overflow-x-auto no-scrollbar max-w-full">
          {[
            { id: 'browse' as const, label: 'Browse Types', icon: Globe2 },
            { id: 'mixer' as const, label: 'Vibe Mixer', icon: Wand2 },
            { id: 'charts' as const, label: 'Audius Charts', icon: Disc3 },
            { id: 'catalog' as const, label: '150k Catalog', icon: Compass },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  setTab(item.id);
                  if (item.id !== 'browse') setSelectedCategory(null);
                }}
                className={`px-3.5 py-1.5 rounded-full text-xs font-medium flex items-center gap-1.5 whitespace-nowrap transition-all ${
                  active
                    ? 'bg-gradient-to-r from-[#fa405e] to-[#8b5cf6] text-white font-semibold shadow-lg shadow-[#fa405e]/20'
                    : 'text-zinc-300 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: BROWSE BY MUSIC TYPE */}
      {tab === 'browse' && (
        selectedCategory ? (
          /* CATEGORY DETAIL VIEW */
          <div className="space-y-6">
            <button
              onClick={() => setSelectedCategory(null)}
              className="px-3.5 py-1.5 rounded-full bg-white/[0.06] hover:bg-white/15 border border-white/10 text-xs text-zinc-200 inline-flex items-center gap-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Explore
            </button>

            <div className={`relative rounded-3xl overflow-hidden border border-white/15 p-6 sm:p-8 bg-gradient-to-br ${selectedCategory.gradient} shadow-2xl`}>
              <div className="relative z-10 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div className="space-y-2">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-black/35 border border-white/15 text-[10px] font-mono uppercase tracking-wider text-white">
                    {selectedCategory.badge}
                  </span>
                  <h2 className="font-display text-3xl sm:text-4xl font-extrabold text-white">
                    {selectedCategory.title}
                  </h2>
                  <p className="text-xs sm:text-sm text-zinc-200/90 max-w-xl">
                    {selectedCategory.subtitle}
                  </p>
                </div>

                {categoryData?.tracks && categoryData.tracks.length > 0 && (
                  <div className="flex items-center gap-2.5 flex-shrink-0">
                    <button
                      onClick={() => handlePlayAll(categoryData.tracks, false)}
                      className="px-5 py-2.5 rounded-full bg-white text-zinc-950 text-xs font-bold flex items-center gap-1.5 shadow-xl hover:scale-105 transition-transform"
                    >
                      <Play className="w-4 h-4 fill-zinc-950" />
                      Play All
                    </button>
                    <button
                      onClick={() => handlePlayAll(categoryData.tracks, true)}
                      className="px-4 py-2.5 rounded-full bg-black/45 hover:bg-black/65 border border-white/20 text-white text-xs font-semibold flex items-center gap-1.5"
                    >
                      <Shuffle className="w-3.5 h-3.5" />
                      Shuffle
                    </button>
                  </div>
                )}
              </div>
            </div>

            {loadingDetail ? (
              <div className="space-y-2.5 animate-pulse">
                {Array.from({ length: 8 }).map((_, i) => (
                  <div key={i} className="h-14 rounded-2xl bg-white/[0.05]" />
                ))}
              </div>
            ) : categoryData?.tracks && categoryData.tracks.length > 0 ? (
              <div className="space-y-6">
                {categoryData.live_stations && categoryData.live_stations.length > 0 && (
                  <section className="space-y-2.5">
                    <h3 className="text-xs font-mono uppercase tracking-wider text-rose-300 flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
                      Live 24/7 Stations in {selectedCategory.title}
                    </h3>
                    <div className="flex gap-3 overflow-x-auto pb-2 no-scrollbar">
                      {categoryData.live_stations.map((st) => (
                        <button
                          key={st.id}
                          onClick={() => void setTrack(st, true, true)}
                          className="w-48 flex-shrink-0 p-3 rounded-2xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-left flex items-center gap-3 transition-colors"
                        >
                          <div className="w-11 h-11 rounded-xl overflow-hidden shrink-0 bg-zinc-900">
                            <SongArtwork track={st} className="w-full h-full" showVinylEffect={false} />
                          </div>
                          <div className="min-w-0">
                            <span className="px-1.5 py-0.2 rounded text-[9px] font-mono font-bold bg-rose-500/20 text-rose-300 border border-rose-500/35">
                              ● LIVE
                            </span>
                            <p className="text-xs font-bold text-white truncate mt-1">{st.name}</p>
                            <p className="text-[10px] text-zinc-400 truncate">{st.artists}</p>
                          </div>
                        </button>
                      ))}
                    </div>
                  </section>
                )}

                <section className="space-y-1.5">
                  {categoryData.tracks.map((track, idx) => (
                    <TrackRow key={`${track.id}-${idx}`} track={track} index={idx} />
                  ))}
                </section>
              </div>
            ) : (
              <div className="py-14 text-center glass-panel rounded-3xl text-xs font-mono text-zinc-400">
                No tracks found for this category yet.
              </div>
            )}
          </div>
        ) : (
          /* BROWSE GRID + LIVE RADIO SHELF + INTERNET ARCHIVE */
          <div className="space-y-9">
            {/* 1. Languages & Regional */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-mono uppercase tracking-widest text-zinc-400 flex items-center gap-1.5">
                    <Globe2 className="w-3.5 h-3.5 text-[#fa405e]" />
                    Regional & Cultural Sounds
                  </p>
                  <h2 className="font-display text-xl sm:text-2xl font-extrabold text-white">
                    Languages & Regional
                  </h2>
                </div>
              </div>

              {loadingCats ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 animate-pulse">
                  {Array.from({ length: 6 }).map((_, i) => (
                    <div key={i} className="h-28 rounded-2xl bg-white/[0.05]" />
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                  {groups.regional.map((cat) => (
                    <button
                      key={cat.slug}
                      onClick={() => void openCategory(cat)}
                      className={`group relative h-28 sm:h-32 rounded-2xl p-4 text-left overflow-hidden border border-white/10 hover:border-white/30 bg-gradient-to-br ${cat.gradient} transition-all flex flex-col justify-between shadow-lg`}
                    >
                      <span className="self-start px-2 py-0.5 rounded-full bg-black/35 text-[9px] font-mono text-white/90 border border-white/10">
                        {cat.badge}
                      </span>
                      <div>
                        <h3 className="font-display text-sm sm:text-base font-extrabold text-white group-hover:translate-x-0.5 transition-transform">
                          {cat.title}
                        </h3>
                        <p className="text-[10px] text-white/75 truncate">{cat.subtitle}</p>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </section>

            {/* 2. Genres, Vibes & Styles */}
            <section className="space-y-3">
              <div>
                <p className="text-[11px] font-mono uppercase tracking-widest text-zinc-400 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#8b5cf6]" />
                  114 Explicit Genres & Mood Vibes
                </p>
                <h2 className="font-display text-xl sm:text-2xl font-extrabold text-white">
                  Genres & Styles
                </h2>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
                {[...groups.genres, ...groups.vibes].map((cat) => (
                  <button
                    key={cat.slug}
                    onClick={() => void openCategory(cat)}
                    className={`group relative h-24 sm:h-28 rounded-2xl p-3.5 text-left overflow-hidden border border-white/10 hover:border-white/30 bg-gradient-to-br ${cat.gradient} transition-all flex flex-col justify-between shadow-md`}
                  >
                    <span className="self-start px-2 py-0.5 rounded-full bg-black/35 text-[9px] font-mono text-white/90">
                      {cat.badge}
                    </span>
                    <div>
                      <h3 className="font-display text-sm sm:text-base font-bold text-white truncate">
                        {cat.title}
                      </h3>
                      <p className="text-[10px] text-white/70 truncate">{cat.subtitle}</p>
                    </div>
                  </button>
                ))}
              </div>
            </section>

            {/* 3. 24/7 Live Radio Stations */}
            <section className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] font-mono uppercase tracking-widest text-rose-400 flex items-center gap-1.5">
                    <Radio className="w-3.5 h-3.5 animate-pulse" />
                    Radio Browser Live Stream Directory
                  </p>
                  <h2 className="font-display text-xl sm:text-2xl font-extrabold text-white">
                    24/7 Live Radio Stations
                  </h2>
                </div>
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
                {LIVE_RADIO_PILLS.map((pill) => {
                  const active = radioTag === pill.id;
                  return (
                    <button
                      key={pill.id}
                      onClick={() => setRadioTag(pill.id)}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-all ${
                        active
                          ? 'bg-gradient-to-r from-[#fa405e] to-[#8b5cf6] text-white font-semibold shadow-lg shadow-[#fa405e]/20'
                          : 'bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-zinc-300'
                      }`}
                    >
                      {pill.label}
                    </button>
                  );
                })}
              </div>

              {loadingRadio && radioStations.length === 0 ? (
                <div className="flex gap-3 overflow-x-auto pb-2 animate-pulse">
                  {Array.from({ length: 6 }).map((_, i) => (
                    <div key={i} className="w-48 h-24 flex-shrink-0 rounded-2xl bg-white/[0.05]" />
                  ))}
                </div>
              ) : radioStations.length === 0 ? (
                <div className="py-8 text-center rounded-2xl bg-white/[0.03] border border-white/10 text-xs font-mono text-zinc-400">
                  No live HTTPS stations reachable right now for "{radioTag}". Try another tag.
                </div>
              ) : (
                <div className="flex gap-3.5 overflow-x-auto pb-2 no-scrollbar">
                  {radioStations.map((st) => (
                    <button
                      key={st.id}
                      onClick={() => void setTrack(st, true, true)}
                      className="group w-56 flex-shrink-0 p-3.5 rounded-2xl bg-white/[0.045] hover:bg-white/[0.095] border border-white/10 hover:border-rose-500/45 transition-all text-left space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="w-12 h-12 rounded-xl overflow-hidden bg-zinc-900 border border-white/10 shrink-0">
                          <SongArtwork track={st} className="w-full h-full" showVinylEffect={false} />
                        </div>
                        <span className="px-2 py-0.5 rounded-full bg-rose-500/20 border border-rose-500/45 text-rose-300 text-[10px] font-mono font-bold inline-flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse" />
                          LIVE
                        </span>
                      </div>
                      <div>
                        <p className="text-sm font-bold text-white truncate group-hover:text-[#fa405e] transition-colors">
                          {st.name}
                        </p>
                        <p className="text-[11px] text-zinc-400 truncate mt-0.5">{st.artists}</p>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </section>

            {/* 4. Internet Archive Classical, Jazz, Folk & Vintage */}
            <section className="space-y-3">
              <div>
                <p className="text-[11px] font-mono uppercase tracking-widest text-amber-400 flex items-center gap-1.5">
                  <Archive className="w-3.5 h-3.5" />
                  Free Full-Length Audio Archives
                </p>
                <h2 className="font-display text-xl sm:text-2xl font-extrabold text-white">
                  Classical, World & Vintage Vault
                </h2>
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
                {ARCHIVE_PILLS.map((pill) => {
                  const active = archiveCat === pill.id;
                  return (
                    <button
                      key={pill.id}
                      onClick={() => setArchiveCat(pill.id)}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-all ${
                        active
                          ? 'bg-gradient-to-r from-[#fa405e] to-[#8b5cf6] text-white font-semibold shadow-lg shadow-[#fa405e]/20'
                          : 'bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-zinc-300'
                      }`}
                    >
                      {pill.label}
                    </button>
                  );
                })}
              </div>

              {loadingArchive && archiveTracks.length === 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 animate-pulse">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <div key={i} className="h-14 rounded-2xl bg-white/[0.05]" />
                  ))}
                </div>
              ) : archiveTracks.length === 0 ? (
                <div className="py-8 text-center rounded-2xl bg-white/[0.03] border border-white/10 text-xs font-mono text-zinc-400">
                  Unable to reach Internet Archive for "{archiveCat}" right now.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {archiveTracks.slice(0, 8).map((t) => (
                    <TrackRow key={t.id} track={t} compact />
                  ))}
                </div>
              )}
            </section>
          </div>
        )
      )}

      {tab === 'mixer' && <VibeMixerView />}

      {tab === 'charts' && <FullSongsView />}

      {tab === 'catalog' && <GalleryView />}
    </div>
  );
};
