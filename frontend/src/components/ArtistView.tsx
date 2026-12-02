import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Play, Shuffle, User, UserCheck, UserPlus, Sparkles } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { usePlayerStore } from '../store/usePlayerStore';
import { API_BASE_URL } from '../lib/config';
import { ArtistProfileResponse } from '../types';
import { TrackRow } from './TrackRow';

export const ArtistView: React.FC = () => {
  const {
    selectedArtistName,
    followedArtists,
    toggleFollowArtist,
    setTrack,
    addMultipleToQueue,
    openArtist,
    setActiveView,
  } = usePlayerStore(
    useShallow((s) => ({
      selectedArtistName: s.selectedArtistName,
      followedArtists: s.followedArtists,
      toggleFollowArtist: s.toggleFollowArtist,
      setTrack: s.setTrack,
      addMultipleToQueue: s.addMultipleToQueue,
      openArtist: s.openArtist,
      setActiveView: s.setActiveView,
    }))
  );

  const [profile, setProfile] = useState<ArtistProfileResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const heroBannerRef = useRef<HTMLImageElement>(null);

  // Subtle GPU scroll parallax on artist hero artwork
  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const scroller = document.getElementById('nimbus-main-scroll');
    if (!scroller) return;

    const onScroll = () => {
      if (!heroBannerRef.current) return;
      const offset = Math.min(72, scroller.scrollTop * 0.25);
      heroBannerRef.current.style.transform = `translate3d(0, ${offset}px, 0) scale(1.12)`;
    };

    scroller.addEventListener('scroll', onScroll, { passive: true });
    return () => scroller.removeEventListener('scroll', onScroll);
  }, [selectedArtistName]);

  useEffect(() => {
    if (!selectedArtistName) return;
    let active = true;
    setLoading(true);

    fetch(`${API_BASE_URL}/api/artist/${encodeURIComponent(selectedArtistName)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active) setProfile(data);
      })
      .catch((e) => console.warn('[ArtistView] Error loading profile:', e))
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [selectedArtistName]);

  if (!selectedArtistName) return null;

  const isFollowing = followedArtists.some(
    (a) => a.toLowerCase() === (profile?.name || selectedArtistName).toLowerCase()
  );
  const heroArt = profile?.tracks.find((t) => t.artworkUrl || t.artwork)?.artworkUrl ||
    profile?.tracks.find((t) => t.artwork)?.artwork;

  return (
    <div className="px-4 sm:px-8 pt-4 pb-36 md:pb-28 max-w-6xl mx-auto space-y-8 select-none">
      <button
        onClick={() => setActiveView('home')}
        className="px-3.5 py-1.5 rounded-full bg-white/[0.06] hover:bg-white/15 border border-white/10 text-xs text-zinc-200 inline-flex items-center gap-1.5"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        Back to Home
      </button>

      {/* Blurred Hero Banner */}
      <div className="relative rounded-3xl overflow-hidden border border-white/15 bg-zinc-950 p-6 sm:p-10 shadow-2xl">
        {heroArt && (
          <img
            ref={heroBannerRef}
            src={heroArt}
            alt={selectedArtistName}
            className="absolute inset-0 w-full h-full object-cover opacity-35 blur-2xl scale-110 pointer-events-none will-change-transform"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#08080a] via-[#08080a]/70 to-transparent pointer-events-none" />

        <div className="relative z-10 flex flex-col sm:flex-row items-center sm:items-end gap-6">
          <div className="w-32 h-32 sm:w-40 sm:h-40 rounded-full overflow-hidden border-2 border-white/25 bg-gradient-to-tr from-[#fa405e]/45 to-[#8b5cf6]/45 flex items-center justify-center shadow-2xl flex-shrink-0">
            {heroArt ? (
              <img src={heroArt} alt={selectedArtistName} className="w-full h-full object-cover" />
            ) : (
              <User className="w-12 h-12 text-white" />
            )}
          </div>

          <div className="flex-1 text-center sm:text-left space-y-3 min-w-0">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#fa405e]/20 border border-[#fa405e]/40 text-[#fa405e] text-[10px] font-mono font-bold uppercase tracking-widest">
              <Sparkles className="w-3 h-3" />
              Artist Profile • {profile?.genre || 'Recording Artist'}
            </div>

            <h1 className="font-display text-3xl sm:text-5xl font-extrabold text-white tracking-tight truncate">
              {profile?.name || selectedArtistName}
            </h1>

            {profile?.stats && (
              <div className="flex flex-wrap justify-center sm:justify-start gap-2 text-[11px] font-mono text-zinc-300">
                <span className="px-2.5 py-0.5 rounded-full bg-white/10">
                  {Math.round(profile.stats.avg_bpm || 120)} Avg BPM
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-white/10">
                  {Math.round((profile.stats.avg_energy ?? 0.6) * 100)}% Energy
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-white/10">
                  {Math.round((profile.stats.avg_valence ?? 0.55) * 100)}% Valence
                </span>
              </div>
            )}

            <div className="flex flex-wrap justify-center sm:justify-start gap-2.5 pt-1">
              <button
                onClick={() => {
                  if (!profile?.tracks.length) return;
                  void setTrack(profile.tracks[0], true, true);
                  if (profile.tracks.length > 1) addMultipleToQueue(profile.tracks.slice(1));
                }}
                disabled={!profile?.tracks.length}
                className="px-6 py-2.5 rounded-full bg-gradient-to-r from-[#fa405e] to-[#8b5cf6] text-white text-xs font-bold flex items-center gap-2 shadow-lg shadow-[#fa405e]/25 disabled:opacity-40"
              >
                <Play className="w-4 h-4 fill-white" />
                Play Popular
              </button>

              <button
                onClick={() => {
                  if (!profile?.tracks.length) return;
                  const shuffled = [...profile.tracks].sort(() => Math.random() - 0.5);
                  void setTrack(shuffled[0], true, true);
                  if (shuffled.length > 1) addMultipleToQueue(shuffled.slice(1));
                }}
                disabled={!profile?.tracks.length}
                className="px-4 py-2.5 rounded-full bg-white/[0.08] hover:bg-white/15 border border-white/15 text-xs font-semibold text-white flex items-center gap-1.5 disabled:opacity-40"
              >
                <Shuffle className="w-3.5 h-3.5" />
                Shuffle
              </button>

              <button
                onClick={() => toggleFollowArtist(profile?.name || selectedArtistName)}
                className={`px-4 py-2.5 rounded-full border text-xs font-bold flex items-center gap-1.5 transition-all ${
                  isFollowing
                    ? 'bg-white text-zinc-950 border-white'
                    : 'bg-white/[0.06] text-white border-white/20 hover:bg-white/15'
                }`}
              >
                {isFollowing ? <UserCheck className="w-3.5 h-3.5" /> : <UserPlus className="w-3.5 h-3.5" />}
                <span>{isFollowing ? 'Following' : 'Follow'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Popular Tracks */}
      <section className="space-y-3">
        <h2 className="font-display text-2xl font-extrabold text-white">Popular</h2>
        {loading ? (
          <div className="space-y-2 animate-pulse">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="h-14 rounded-xl bg-white/[0.05]" />
            ))}
          </div>
        ) : !profile || profile.tracks.length === 0 ? (
          <div className="py-10 text-center glass-panel rounded-3xl text-xs font-mono text-zinc-400">
            No catalog or Audius tracks found for "{selectedArtistName}".
          </div>
        ) : (
          <div className="space-y-1.5">
            {profile.tracks.map((track, idx) => (
              <TrackRow key={`${track.id}-${idx}`} track={track} index={idx} />
            ))}
          </div>
        )}
      </section>

      {/* Fans Also Like Carousel */}
      {profile && profile.fans_also_like.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-display text-2xl font-extrabold text-white">Fans Also Like</h2>
          <div className="flex gap-4 overflow-x-auto pb-2">
            {profile.fans_also_like.map((fan) => (
              <button
                key={fan.name}
                onClick={() => openArtist(fan.name)}
                className="group w-32 flex-shrink-0 flex flex-col items-center text-center gap-2 p-2.5 rounded-2xl hover:bg-white/[0.06] transition-colors"
              >
                <div className="w-24 h-24 rounded-full overflow-hidden border-2 border-white/15 group-hover:border-[#fa405e] bg-gradient-to-tr from-[#fa405e]/40 to-[#8b5cf6]/40 flex items-center justify-center">
                  {fan.artworkUrl ? (
                    <img src={fan.artworkUrl} alt={fan.name} className="w-full h-full object-cover" />
                  ) : (
                    <User className="w-8 h-8 text-white/80" />
                  )}
                </div>
                <div className="w-full">
                  <div className="text-xs font-semibold text-white truncate">{fan.name}</div>
                  <div className="text-[10px] font-mono text-zinc-400">
                    {Math.round(fan.similarity * 100)}% DNA match
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
