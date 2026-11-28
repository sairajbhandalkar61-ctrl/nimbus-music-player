import React, { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X,
  Sparkles,
  ChevronLeft,
  ChevronRight,
  Download,
  Clock,
  User,
  Disc3,
  Heart,
} from 'lucide-react';
import { usePlayerStore } from '../store/usePlayerStore';
import { SongArtwork } from './SongArtwork';

export const AuraModal: React.FC = () => {
  const { isAuraOpen, setAuraOpen, playHistory, likedTracks, openArtist, setTrack } = usePlayerStore();
  const [slide, setSlide] = useState(0);

  const stats = useMemo(() => {
    const tracks = playHistory.map((h) => h.track);
    const totalPlayed = tracks.length;
    const totalMinutes = Math.max(
      totalPlayed,
      Math.round(
        tracks.reduce((acc, t) => acc + (t.duration || (t.duration_ms ? t.duration_ms / 1000 : 120)), 0) / 60
      )
    );

    if (totalPlayed === 0) {
      return {
        totalPlayed: 0,
        totalMinutes: 0,
        avgBpm: 118,
        avgEnergy: 0.62,
        avgValence: 0.58,
        avgDance: 0.65,
        avgAcoustic: 0.28,
        topArtist: { name: 'Your Next Favorite', count: 0 },
        topTrack: null,
        topArtists: [] as Array<{ name: string; count: number }>,
        persona: 'Fresh Canvas',
        description: 'Play songs on Nimbus to sculpt your personalized Sound Aura story.',
      };
    }

    let sumBpm = 0;
    let sumEnergy = 0;
    let sumValence = 0;
    let sumDance = 0;
    let sumAcoustic = 0;
    const artistCounts = new Map<string, number>();
    const trackCounts = new Map<string, { track: typeof tracks[0]; count: number }>();

    for (const t of tracks) {
      sumBpm += t.tempo || 120;
      sumEnergy += t.energy ?? 0.5;
      sumValence += t.valence ?? 0.5;
      sumDance += t.danceability ?? 0.5;
      sumAcoustic += t.acousticness ?? 0.3;

      const primary = (t.artists || t.artist || 'Unknown').split(',')[0].trim();
      artistCounts.set(primary, (artistCounts.get(primary) || 0) + 1);

      const prev = trackCounts.get(t.id);
      if (prev) prev.count += 1;
      else trackCounts.set(t.id, { track: t, count: 1 });
    }

    const avgBpm = Math.round(sumBpm / totalPlayed);
    const avgEnergy = sumEnergy / totalPlayed;
    const avgValence = sumValence / totalPlayed;
    const avgDance = sumDance / totalPlayed;
    const avgAcoustic = sumAcoustic / totalPlayed;

    const topArtists = Array.from(artistCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([name, count]) => ({ name, count }));

    const topTrack = Array.from(trackCounts.values()).sort((a, b) => b.count - a.count)[0]?.track || tracks[0];

    let persona = 'Kinetic Explorer';
    let description = 'Balanced across moody midnight textures and high-momentum hooks.';
    if (avgValence >= 0.55 && avgEnergy >= 0.6) {
      persona = 'Euphoric Dynamo';
      description = 'Your Sound Aura glows crimson-gold with bright melodies and driving grooves.';
    } else if (avgValence < 0.45 && avgEnergy < 0.55) {
      persona = 'Midnight Dreamer';
      description = 'You drift toward atmospheric nocturnal soundscapes and deep emotion.';
    } else if (avgEnergy >= 0.65 && avgValence < 0.5) {
      persona = 'High-Voltage Pulse';
      description = 'Bold sub-bass rhythms and electric intensity anchor your rotation.';
    } else if (avgAcoustic >= 0.45 && avgEnergy < 0.55) {
      persona = 'Velvet Acoustic';
      description = 'Warm organic instrumentation and intimate storytelling define your taste.';
    }

    return {
      totalPlayed,
      totalMinutes,
      avgBpm,
      avgEnergy,
      avgValence,
      avgDance,
      avgAcoustic,
      topArtist: topArtists[0] || { name: 'Nimbus Discovery', count: 0 },
      topTrack,
      topArtists,
      persona,
      description,
    };
  }, [playHistory]);

  const handleDownloadCard = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 1350;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Background obsidian gradient
    const bg = ctx.createLinearGradient(0, 0, 1080, 1350);
    bg.addColorStop(0, '#08080a');
    bg.addColorStop(0.45, '#2b0f21');
    bg.addColorStop(1, '#120d26');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 1080, 1350);

    // Glow circles
    const glow1 = ctx.createRadialGradient(260, 300, 40, 260, 300, 460);
    glow1.addColorStop(0, 'rgba(250, 64, 94, 0.42)');
    glow1.addColorStop(1, 'transparent');
    ctx.fillStyle = glow1;
    ctx.fillRect(0, 0, 1080, 1350);

    const glow2 = ctx.createRadialGradient(820, 960, 40, 820, 960, 500);
    glow2.addColorStop(0, 'rgba(139, 92, 246, 0.38)');
    glow2.addColorStop(1, 'transparent');
    ctx.fillStyle = glow2;
    ctx.fillRect(0, 0, 1080, 1350);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 42px sans-serif';
    ctx.fillText('N I M B U S   W R A P P E D', 90, 120);

    ctx.fillStyle = '#fa405e';
    ctx.font = 'bold 28px monospace';
    ctx.fillText('SOUND AURA ARCHETYPE', 90, 230);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 82px sans-serif';
    ctx.fillText(stats.persona, 90, 325);

    ctx.fillStyle = '#d4d4d8';
    ctx.font = '32px sans-serif';
    ctx.fillText(`Top Artist: ${stats.topArtist.name}`, 90, 470);
    ctx.fillText(`Favorite Track: ${stats.topTrack?.name || 'Discovering'}`, 90, 535);
    ctx.fillText(`Total Listening: ${stats.totalMinutes} mins (${stats.totalPlayed} plays)`, 90, 600);
    ctx.fillText(`Average Tempo: ${stats.avgBpm} BPM`, 90, 665);

    // Acoustic Bars
    const metrics = [
      ['ENERGY', stats.avgEnergy, '#fa405e'],
      ['VALENCE', stats.avgValence, '#f59e0b'],
      ['DANCEABILITY', stats.avgDance, '#8b5cf6'],
      ['ACOUSTIC', stats.avgAcoustic, '#10b981'],
    ] as const;

    metrics.forEach(([label, val, color], idx) => {
      const y = 800 + idx * 105;
      ctx.fillStyle = '#a1a1aa';
      ctx.font = 'bold 24px monospace';
      ctx.fillText(`${label}  ${Math.round(val * 100)}%`, 90, y);

      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(90, y + 20, 900, 22);

      ctx.fillStyle = color;
      ctx.fillRect(90, y + 20, Math.max(40, Math.round(900 * val)), 22);
    });

    ctx.fillStyle = '#71717a';
    ctx.font = '26px monospace';
    ctx.fillText(`Liked Songs: ${likedTracks.length}  •  nimbus-music-player.onrender.com`, 90, 1265);

    const link = document.createElement('a');
    link.download = `nimbus-wrapped-${new Date().toISOString().slice(0, 10)}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  const totalSlides = 4;

  return (
    <AnimatePresence>
      {isAuraOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => setAuraOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-lg select-none"
        >
          <motion.div
            initial={{ scale: 0.94, y: 16 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.94, y: 16 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl overflow-hidden border border-white/15 bg-gradient-to-br from-[#120d18] via-[#0b0b12] to-[#1a0d16] shadow-2xl p-6 space-y-5 relative"
          >
            {/* Progress Story Bars */}
            <div className="flex items-center gap-1.5">
              {Array.from({ length: totalSlides }).map((_, i) => (
                <button
                  key={i}
                  onClick={() => setSlide(i)}
                  className="flex-1 h-1 rounded-full overflow-hidden bg-white/15"
                  aria-label={`Slide ${i + 1}`}
                >
                  <div
                    className={`h-full transition-all duration-300 ${
                      i <= slide ? 'bg-gradient-to-r from-[#fa405e] to-[#8b5cf6] w-full' : 'w-0'
                    }`}
                  />
                </button>
              ))}
            </div>

            {/* Header */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#fa405e]" />
                <span className="font-mono text-[11px] uppercase tracking-widest text-zinc-300 font-bold">
                  Nimbus Wrapped • {slide + 1}/{totalSlides}
                </span>
              </div>
              <button
                onClick={() => setAuraOpen(false)}
                className="p-1.5 rounded-full bg-white/10 text-zinc-300 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Slide Content */}
            <AnimatePresence mode="wait">
              <motion.div
                key={slide}
                initial={{ opacity: 0, x: 18 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -18 }}
                transition={{ duration: 0.22 }}
                className="min-h-[290px] flex flex-col justify-between"
              >
                {slide === 0 && (
                  <div className="space-y-4">
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#fa405e]/20 text-[#fa405e] text-[11px] font-mono">
                      <Clock className="w-3.5 h-3.5" />
                      Listening Time
                    </div>
                    <div>
                      <div className="font-display text-5xl font-extrabold text-white">
                        {stats.totalMinutes} <span className="text-2xl text-zinc-400">min</span>
                      </div>
                      <p className="text-sm text-zinc-300 mt-2">
                        Across <strong>{stats.totalPlayed}</strong> track plays and{' '}
                        <strong>{likedTracks.length}</strong> liked songs at an average tempo of{' '}
                        <span className="text-[#fa405e] font-mono">{stats.avgBpm} BPM</span>.
                      </p>
                    </div>
                    <div className="grid grid-cols-3 gap-2 pt-2">
                      <div className="p-3 rounded-2xl bg-white/[0.06] border border-white/10 text-center">
                        <div className="text-xl font-display font-bold text-white">{stats.totalPlayed}</div>
                        <div className="text-[10px] font-mono text-zinc-400">PLAYS</div>
                      </div>
                      <div className="p-3 rounded-2xl bg-white/[0.06] border border-white/10 text-center">
                        <div className="text-xl font-display font-bold text-white">{stats.avgBpm}</div>
                        <div className="text-[10px] font-mono text-zinc-400">AVG BPM</div>
                      </div>
                      <div className="p-3 rounded-2xl bg-white/[0.06] border border-white/10 text-center">
                        <div className="text-xl font-display font-bold text-white">{likedTracks.length}</div>
                        <div className="text-[10px] font-mono text-zinc-400">LIKED</div>
                      </div>
                    </div>
                  </div>
                )}

                {slide === 1 && (
                  <div className="space-y-4">
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#8b5cf6]/25 text-[#c4b5fd] text-[11px] font-mono">
                      <User className="w-3.5 h-3.5" />
                      Top Artist & Favorite Song
                    </div>
                    <div
                      onClick={() => {
                        setAuraOpen(false);
                        openArtist(stats.topArtist.name);
                      }}
                      className="p-4 rounded-2xl bg-white/[0.06] border border-white/10 hover:border-[#fa405e]/40 cursor-pointer transition-colors"
                    >
                      <div className="text-[10px] font-mono uppercase text-zinc-400">#1 Artist</div>
                      <div className="font-display text-2xl font-extrabold text-white mt-0.5 truncate">
                        {stats.topArtist.name}
                      </div>
                      <div className="text-xs font-mono text-[#fa405e] mt-0.5">
                        {stats.topArtist.count} plays • Click to view Artist Profile
                      </div>
                    </div>

                    {stats.topTrack && (
                      <div
                        onClick={() => {
                          void setTrack(stats.topTrack!, true, true);
                          setAuraOpen(false);
                        }}
                        className="p-3 rounded-2xl bg-white/[0.06] border border-white/10 hover:border-white/25 cursor-pointer flex items-center gap-3"
                      >
                        <div className="w-12 h-12 rounded-xl overflow-hidden flex-shrink-0">
                          <SongArtwork track={stats.topTrack} className="w-full h-full" showVinylEffect={false} />
                        </div>
                        <div className="min-w-0">
                          <div className="text-[10px] font-mono uppercase text-zinc-400">Top Replay</div>
                          <div className="text-sm font-bold text-white truncate">{stats.topTrack.name}</div>
                          <div className="text-xs text-zinc-400 truncate">{stats.topTrack.artists}</div>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {slide === 2 && (
                  <div className="space-y-4">
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 text-[11px] font-mono">
                      <Disc3 className="w-3.5 h-3.5" />
                      Your Sound Aura
                    </div>
                    <div>
                      <h3 className="font-display text-3xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-[#fa405e] via-white to-[#8b5cf6]">
                        {stats.persona}
                      </h3>
                      <p className="text-xs text-zinc-300 mt-1">{stats.description}</p>
                    </div>
                    <div className="space-y-2.5 pt-1">
                      {[
                        { label: 'Energy', v: stats.avgEnergy, c: 'from-[#fa405e] to-amber-400' },
                        { label: 'Valence', v: stats.avgValence, c: 'from-amber-400 to-[#8b5cf6]' },
                        { label: 'Danceability', v: stats.avgDance, c: 'from-[#8b5cf6] to-cyan-400' },
                        { label: 'Acoustic', v: stats.avgAcoustic, c: 'from-emerald-400 to-cyan-500' },
                      ].map((m) => (
                        <div key={m.label} className="space-y-1">
                          <div className="flex justify-between text-[11px]">
                            <span className="text-zinc-300">{m.label}</span>
                            <span className="font-mono text-zinc-400">{Math.round(m.v * 100)}%</span>
                          </div>
                          <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                            <div
                              className={`h-full rounded-full bg-gradient-to-r ${m.c}`}
                              style={{ width: `${Math.round(m.v * 100)}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {slide === 3 && (
                  <div className="space-y-4 text-center py-2">
                    <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-[#fa405e] to-[#8b5cf6] mx-auto flex items-center justify-center shadow-xl shadow-[#fa405e]/30">
                      <Heart className="w-7 h-7 text-white fill-white" />
                    </div>
                    <div>
                      <div className="text-[11px] font-mono uppercase tracking-widest text-[#fa405e]">
                        Ready to Share
                      </div>
                      <h4 className="font-display text-2xl font-extrabold text-white mt-1">
                        {stats.persona}
                      </h4>
                      <p className="text-xs text-zinc-400 mt-1">
                        {stats.totalMinutes} mins • {stats.topArtist.name} • {stats.avgBpm} BPM
                      </p>
                    </div>
                    <button
                      onClick={handleDownloadCard}
                      className="w-full py-3 rounded-full bg-gradient-to-r from-[#fa405e] to-[#8b5cf6] text-white text-xs font-bold flex items-center justify-center gap-2 shadow-lg shadow-[#fa405e]/25 hover:opacity-95"
                    >
                      <Download className="w-4 h-4" />
                      <span>Download Card (PNG)</span>
                    </button>
                  </div>
                )}
              </motion.div>
            </AnimatePresence>

            {/* Footer Controls */}
            <div className="flex items-center justify-between pt-3 border-t border-white/10">
              <button
                onClick={() => setSlide((s) => Math.max(0, s - 1))}
                disabled={slide === 0}
                className="px-3 py-1.5 rounded-full bg-white/[0.06] text-xs text-zinc-200 disabled:opacity-30 flex items-center gap-1"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Back
              </button>
              <button
                onClick={() => (slide < totalSlides - 1 ? setSlide(slide + 1) : handleDownloadCard())}
                className="px-4 py-1.5 rounded-full bg-white text-zinc-950 text-xs font-bold flex items-center gap-1"
              >
                <span>{slide < totalSlides - 1 ? 'Next' : 'Export PNG'}</span>
                {slide < totalSlides - 1 ? <ChevronRight className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
