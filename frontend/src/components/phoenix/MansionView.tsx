import React, { useEffect, useMemo, useState } from 'react';
import { Play, Radio, RefreshCw, Sparkles, Compass, HardDrive } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { usePlayerStore } from '../../store/usePlayerStore';
import { API_BASE_URL } from '../../lib/config';
import { MadeForYouResponse, Track } from '../../types';
import { filterLibraryTracks, groupAlbums, groupArtists } from '../../utils/phoenixLibrary';
import { SongArtwork } from '../SongArtwork';
import { PlaylistCover } from '../PlaylistCover';
import { ArtistCollage } from './ArtistCollage';

const YTM_MOOD_CHIPS = [
  'All',
  'Energize',
  'Relax',
  'Focus',
  'Workout',
  'Sad',
  'Party',
  'Romance',
] as const;

export const MansionView: React.FC = () => {
  const {
    catalogTracks,
    localTracks,
    offlineTracks,
    playHistory,
    trackPlayCounts,
    likedTracks,
    phoenixSettings,
    hiddenTrackIds,
    preferredLanguages,
    isOnline,
    isRefreshingCatalog,
    setTrack,
    addMultipleToQueue,
    clearQueue,
    setSelectedAlbumName,
    openArtist,
    openHoldSheet,
    openVirtualMix,
    setPhoenixTab,
    setActiveView,
    setLibraryTab,
    setAuraOpen,
    refreshCatalogTracks,
    startSongRadio,
  } = usePlayerStore(
    useShallow((s) => ({
      catalogTracks: s.catalogTracks,
      localTracks: s.localTracks,
      offlineTracks: s.offlineTracks,
      playHistory: s.playHistory,
      trackPlayCounts: s.trackPlayCounts,
      likedTracks: s.likedTracks,
      phoenixSettings: s.phoenixSettings,
      hiddenTrackIds: s.hiddenTrackIds,
      preferredLanguages: s.preferredLanguages,
      isOnline: s.isOnline,
      isRefreshingCatalog: s.isRefreshingCatalog,
      setTrack: s.setTrack,
      addMultipleToQueue: s.addMultipleToQueue,
      clearQueue: s.clearQueue,
      setSelectedAlbumName: s.setSelectedAlbumName,
      openArtist: s.openArtist,
      openHoldSheet: s.openHoldSheet,
      openVirtualMix: s.openVirtualMix,
      setPhoenixTab: s.setPhoenixTab,
      setActiveView: s.setActiveView,
      setLibraryTab: s.setLibraryTab,
      setAuraOpen: s.setAuraOpen,
      refreshCatalogTracks: s.refreshCatalogTracks,
      startSongRadio: s.startSongRadio,
    }))
  );

  const [selectedMood, setSelectedMood] = useState<string>('All');
  const [madeForYou, setMadeForYou] = useState<MadeForYouResponse | null>(null);
  const [radioStations, setRadioStations] = useState<Track[]>([]);
  const [audiusTrending, setAudiusTrending] = useState<Track[]>([]);

  useEffect(() => {
    if (!isOnline) return;
    let cancelled = false;
    const langParam = preferredLanguages.includes('All') ? '' : preferredLanguages.join(',');

    void (async () => {
      try {
        const [mfyRes, radioRes, audiusRes] = await Promise.allSettled([
          fetch(`${API_BASE_URL}/api/made-for-you?languages=${encodeURIComponent(langParam || 'All')}`),
          fetch(`${API_BASE_URL}/api/radio-live/stations?category=${encodeURIComponent(langParam || 'bollywood')}&limit=10`),
          fetch(`${API_BASE_URL}/api/full/trending?limit=12`),
        ]);
        if (cancelled) return;
        if (mfyRes.status === 'fulfilled' && mfyRes.value.ok) {
          setMadeForYou(await mfyRes.value.json());
        }
        if (radioRes.status === 'fulfilled' && radioRes.value.ok) {
          const rJson = await radioRes.value.json();
          setRadioStations(rJson.tracks || []);
        }
        if (audiusRes.status === 'fulfilled' && audiusRes.value.ok) {
          const aJson = await audiusRes.value.json();
          setAudiusTrending(aJson.tracks || []);
        }
      } catch {
        // online discovery optional
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isOnline, preferredLanguages]);

  const pool = useMemo(() => {
    const map = new Map<string, Track>();
    for (const t of [...localTracks, ...offlineTracks, ...catalogTracks]) {
      if (!map.has(t.id)) map.set(t.id, t);
    }
    return filterLibraryTracks(Array.from(map.values()), phoenixSettings, hiddenTrackIds);
  }, [localTracks, offlineTracks, catalogTracks, phoenixSettings, hiddenTrackIds]);

  const recentlyPlayed = useMemo(() => {
    const seen = new Set<string>();
    const list: Track[] = [];
    for (const h of playHistory) {
      if (!seen.has(h.track.id)) {
        seen.add(h.track.id);
        list.push(h.track);
      }
      if (list.length >= 10) break;
    }
    return list;
  }, [playHistory]);

  const yourFavourite = useMemo(() => {
    return [...pool]
      .filter((t) => (trackPlayCounts[t.id]?.count || 0) > 0)
      .sort((a, b) => (trackPlayCounts[b.id]?.count || 0) - (trackPlayCounts[a.id]?.count || 0))
      .slice(0, 10);
  }, [pool, trackPlayCounts]);

  const trySomethingNew = useMemo(() => {
    const unplayed = pool.filter((t) => !(trackPlayCounts[t.id]?.count > 0));
    if (selectedMood === 'All') return unplayed.slice(0, 10);
    const hayFilter = (t: Track) =>
      `${t.mood || ''} ${t.genre || ''} ${t.name || ''}`.toLowerCase().includes(selectedMood.toLowerCase());
    const matched = pool.filter(hayFilter);
    return (matched.length > 0 ? matched : unplayed).slice(0, 10);
  }, [pool, trackPlayCounts, selectedMood]);

  const favArtists = useMemo(() => {
    const base = yourFavourite.length >= 3 ? yourFavourite : pool;
    return groupArtists(base, { by: 'date', dir: 'desc' }).slice(0, 8);
  }, [yourFavourite, pool]);

  const favAlbums = useMemo(() => {
    const base = yourFavourite.length >= 3 ? yourFavourite : pool;
    return groupAlbums(base, { by: 'title', dir: 'asc' }).slice(0, 8);
  }, [yourFavourite, pool]);

  const quickPicks = useMemo(() => {
    const base =
      selectedMood === 'All'
        ? pool
        : pool.filter((t) =>
            `${t.mood || ''} ${t.genre || ''}`.toLowerCase().includes(selectedMood.toLowerCase())
          );
    return (base.length > 0 ? base : pool).slice(0, 8);
  }, [pool, selectedMood]);

  const playFromList = async (list: Track[], index: number) => {
    const target = list[index];
    if (!target) return;
    clearQueue();
    const rest = [...list.slice(index + 1), ...list.slice(0, index)];
    if (rest.length > 0) addMultipleToQueue(rest);
    await setTrack(target, true, true);
  };

  const scrollClass = phoenixSettings.fluidAnimation ? 'scroll-smooth' : '';

  return (
    <div className={`pb-10 space-y-8 select-none ${scrollClass}`}>
      {/* Mood Filter Strip & Quick Studio Shortcuts */}
      <div className="px-4 sm:px-6 pt-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar max-w-full py-1">
          {YTM_MOOD_CHIPS.map((chip) => {
            const active = selectedMood === chip;
            return (
              <button
                key={chip}
                type="button"
                onClick={() => setSelectedMood(chip)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-urban font-medium transition-all whitespace-nowrap border ${
                  active
                    ? 'bg-white text-black border-white font-semibold'
                    : 'phoenix-glass text-white/80 hover:text-white'
                }`}
              >
                {chip}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void refreshCatalogTracks()}
            className="phoenix-glass px-3 py-1.5 rounded-full text-xs text-white/85 hover:text-white inline-flex items-center gap-1.5"
            title="Pull to Refresh Library"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingCatalog ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setLibraryTab('downloaded');
              setActiveView('library');
            }}
            className="phoenix-glass px-3 py-1.5 rounded-full text-xs text-white/85 hover:text-white inline-flex items-center gap-1.5"
          >
            <HardDrive className="w-3.5 h-3.5 text-[#1DB954]" />
            <span>Library ({localTracks.length + offlineTracks.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setAuraOpen(true)}
            className="phoenix-glass px-3 py-1.5 rounded-full text-xs text-white/85 hover:text-white inline-flex items-center gap-1.5"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#028ac4]" />
            <span>Wrapped</span>
          </button>
        </div>
      </div>

      {/* 1. Phoenix Signature Recently Played Full-Width Frosted Glass Band */}
      {recentlyPlayed.length > 0 && (
        <section className="phoenix-glass py-4 px-4 sm:px-6 border-x-0">
          <h2 className="text-[20px] sm:text-[23px] font-urban font-semibold text-white mb-3.5">
            Recently Played
          </h2>
          <div className="flex gap-4 overflow-x-auto no-scrollbar pb-1">
            {recentlyPlayed.map((t, idx) => (
              <button
                key={`recent-${t.id}`}
                type="button"
                onClick={() => void playFromList(recentlyPlayed, idx)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  openHoldSheet({ track: t, mode: 'list' });
                }}
                className="w-32 sm:w-36 flex-shrink-0 text-center group"
              >
                <div className="w-32 h-32 sm:w-36 sm:h-36 rounded-[12px] overflow-hidden shadow-lg shadow-black/40 mb-2 group-hover:scale-[1.03] transition-transform">
                  <SongArtwork track={t} showVinylEffect={false} />
                </div>
                <div className="text-[13px] font-urban font-medium text-white/95 line-clamp-2 leading-tight">
                  {t.name}
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* 2. Phoenix Your Favourite (Most Played) 3:2 Wide Cards */}
      {yourFavourite.length > 0 && (
        <section className="px-4 sm:px-6">
          <h2 className="text-[20px] sm:text-[23px] font-urban font-semibold text-white mb-3.5">
            Your Favourite
          </h2>
          <div className="flex gap-4 overflow-x-auto no-scrollbar pb-1">
            {yourFavourite.map((t, idx) => (
              <button
                key={`fav-${t.id}`}
                type="button"
                onClick={() => void playFromList(yourFavourite, idx)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  openHoldSheet({ track: t, mode: 'list' });
                }}
                className="w-48 sm:w-56 flex-shrink-0 text-center group"
              >
                <div className="w-48 h-32 sm:w-56 sm:h-36 rounded-[12px] overflow-hidden shadow-lg shadow-black/45 mb-2 group-hover:scale-[1.02] transition-transform">
                  <SongArtwork track={t} showVinylEffect={false} />
                </div>
                <div className="text-[13px] font-urban font-medium text-white/95 truncate">
                  {t.name}
                </div>
                <div className="text-[11px] font-urban text-white/55 truncate">
                  {trackPlayCounts[t.id]?.count || 0} plays • {t.artists}
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* 3. Phoenix Try Something New 3:2 Wide Cards */}
      {trySomethingNew.length > 0 && (
        <section className="px-4 sm:px-6">
          <div className="flex items-center justify-between mb-3.5">
            <h2 className="text-[20px] sm:text-[23px] font-urban font-semibold text-white">
              Try Something New
            </h2>
            <button
              type="button"
              onClick={() => setPhoenixTab('tracks')}
              className="text-xs font-urban text-white/60 hover:text-white"
            >
              See all ({pool.length})
            </button>
          </div>
          <div className="flex gap-4 overflow-x-auto no-scrollbar pb-1">
            {trySomethingNew.map((t, idx) => (
              <button
                key={`new-${t.id}`}
                type="button"
                onClick={() => void playFromList(trySomethingNew, idx)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  openHoldSheet({ track: t, mode: 'list' });
                }}
                className="w-48 sm:w-56 flex-shrink-0 text-center group"
              >
                <div className="relative w-48 h-32 sm:w-56 sm:h-36 rounded-[12px] overflow-hidden shadow-lg shadow-black/45 mb-2 group-hover:scale-[1.02] transition-transform">
                  <SongArtwork track={t} showVinylEffect={false} />
                </div>
                <div className="text-[13px] font-urban font-medium text-white/95 truncate">
                  {t.name}
                </div>
                <div className="text-[11px] font-urban text-white/55 truncate">
                  {t.genre || 'Music'} • {t.artists}
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* 4. Phoenix Favourite Artists Circular Collages */}
      {favArtists.length > 0 && (
        <section className="px-4 sm:px-6">
          <h2 className="text-[20px] sm:text-[23px] font-urban font-semibold text-white mb-3.5">
            Favourite Artists
          </h2>
          <div className="flex gap-4 overflow-x-auto no-scrollbar pb-1">
            {favArtists.map((artist) => (
              <button
                key={`mansion-artist-${artist.name}`}
                type="button"
                onClick={() => openArtist(artist.name)}
                className="w-28 sm:w-32 flex-shrink-0 text-center group"
              >
                <ArtistCollage
                  name={artist.name}
                  artworks={artist.artworkCandidates}
                  circular
                  className="w-28 h-28 sm:w-32 sm:h-32 mb-2 group-hover:scale-[1.04] transition-transform"
                />
                <div className="text-[12px] font-urban font-medium text-white/90 truncate">
                  {artist.name}
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* 5. Phoenix Favourite Albums Square Row */}
      {favAlbums.length > 0 && (
        <section className="px-4 sm:px-6">
          <h2 className="text-[20px] sm:text-[23px] font-urban font-semibold text-white mb-3.5">
            Favourite Albums
          </h2>
          <div className="flex gap-4 overflow-x-auto no-scrollbar pb-1">
            {favAlbums.map((alb) => (
              <button
                key={`mansion-album-${alb.name}`}
                type="button"
                onClick={() => setSelectedAlbumName(alb.name)}
                className="w-32 sm:w-36 flex-shrink-0 text-center group"
              >
                <div className="w-32 h-32 sm:w-36 sm:h-36 rounded-[12px] overflow-hidden shadow-lg shadow-black/45 mb-2 group-hover:scale-[1.03] transition-transform">
                  <SongArtwork track={alb.tracks[0]} showVinylEffect={false} />
                </div>
                <div className="text-[12px] font-urban font-semibold uppercase tracking-wide text-white/90 line-clamp-2">
                  {alb.name}
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* 6. Nimbus Quick Picks (KNN Song Radio on Tap) */}
      {quickPicks.length > 0 && (
        <section className="px-4 sm:px-6">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-[18px] sm:text-[20px] font-urban font-semibold text-white">
              Quick Picks &amp; AI Song Radio
            </h2>
            <button
              type="button"
              onClick={() => setPhoenixTab('discover')}
              className="text-xs font-urban text-[#02c9d3] hover:underline inline-flex items-center gap-1"
            >
              <Compass className="w-3.5 h-3.5" />
              <span>Open Vibe Mixer &amp; 150k Catalog</span>
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {quickPicks.map((t) => (
              <div
                key={`qp-${t.id}`}
                onClick={() => void startSongRadio(t)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  openHoldSheet({ track: t, mode: 'list' });
                }}
                className="phoenix-glass rounded-[10px] p-2.5 flex items-center gap-3 cursor-pointer hover:bg-white/[0.08] transition-colors group"
              >
                <div className="w-11 h-11 rounded-[4px] overflow-hidden flex-shrink-0">
                  <SongArtwork track={t} showVinylEffect={false} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-urban font-medium text-white truncate">{t.name}</div>
                  <div className="text-xs text-white/55 truncate">{t.artists}</div>
                </div>
                <Play className="w-4 h-4 text-white/40 group-hover:text-white flex-shrink-0" />
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 7. Nimbus Made For You & Live Streaming (Online) */}
      {(madeForYou || radioStations.length > 0 || audiusTrending.length > 0) && (
        <section className="px-4 sm:px-6 space-y-5">
          {madeForYou && (
            <div>
              <h2 className="text-[18px] sm:text-[20px] font-urban font-semibold text-white mb-3">
                Made For You
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[madeForYou.discover_weekly, ...madeForYou.daily_mixes.slice(0, 2), madeForYou.on_repeat].map(
                  (mix) => (
                    <button
                      key={mix.id}
                      type="button"
                      onClick={() => openVirtualMix(mix)}
                      className="phoenix-glass rounded-[12px] p-3 text-left hover:bg-white/[0.08] transition-colors"
                    >
                      <div className="aspect-square rounded-[10px] overflow-hidden mb-2.5">
                        <PlaylistCover tracks={mix.tracks} />
                      </div>
                      <div className="text-sm font-urban font-semibold text-white truncate">{mix.title}</div>
                      <div className="text-xs text-white/55 truncate">{mix.subtitle}</div>
                    </button>
                  )
                )}
              </div>
            </div>
          )}

          {radioStations.length > 0 && (
            <div>
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-[18px] font-urban font-semibold text-white flex items-center gap-2">
                  <Radio className="w-4 h-4 text-[#1DB954]" />
                  <span>24/7 Live Radio Channels</span>
                </h2>
                <button
                  type="button"
                  onClick={() => setPhoenixTab('discover')}
                  className="text-xs text-white/60 hover:text-white"
                >
                  All Stations
                </button>
              </div>
              <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
                {radioStations.map((st, idx) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => void playFromList(radioStations, idx)}
                    className="phoenix-glass w-44 flex-shrink-0 rounded-[12px] p-2.5 flex items-center gap-2.5 hover:bg-white/[0.08] transition-colors"
                  >
                    <div className="w-11 h-11 rounded-[8px] overflow-hidden flex-shrink-0">
                      <SongArtwork track={st} showVinylEffect={false} />
                    </div>
                    <div className="min-w-0 text-left">
                      <div className="text-xs font-urban font-semibold text-white truncate">{st.name}</div>
                      <div className="text-[11px] text-[#1DB954] truncate">LIVE FM</div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
};
