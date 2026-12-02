import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlignLeft, Loader2 } from 'lucide-react';
import { usePlayerStore } from '../store/usePlayerStore';
import { Track } from '../types';
import { CachedLyrics, fetchLyricsForTrack, lyricsCache } from '../utils/lyrics';

interface KaraokeLyricsProps {
  track: Track | null;
  currentTime?: number;
  isPlaying: boolean;
  onSeekAndPlay: (time: number) => void;
  active?: boolean;
  centered?: boolean;
}

const InterludeDots: React.FC = () => (
  <div className="flex items-center gap-2 py-2" aria-label="Instrumental interlude">
    {[0, 1, 2].map((i) => (
      <span
        key={i}
        className="w-2.5 h-2.5 rounded-full bg-gradient-to-tr from-[#fa405e] to-[#8b5cf6] nimbus-interlude-dot shadow-[0_0_12px_rgba(250,64,94,0.5)]"
        style={{ animationDelay: `${i * 0.22}s` }}
      />
    ))}
  </div>
);

/**
 * Shared Karaoke-style synced LRCLIB lyrics renderer with bloom glow,
 * peripheral depth blur, instrumental 3-dot breathing wave, and tap-to-seek.
 */
export const KaraokeLyrics: React.FC<KaraokeLyricsProps> = ({
  track,
  currentTime: currentTimeProp,
  onSeekAndPlay,
  active = true,
  centered = false,
}) => {
  const storeCurrentTime = usePlayerStore((s) => (active ? s.currentTime : 0));
  const currentTime = currentTimeProp ?? storeCurrentTime;
  const [lyricsData, setLyricsData] = useState<CachedLyrics | null>(null);
  const [loading, setLoading] = useState(false);
  const [userScrolled, setUserScrolled] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const activeLineRef = useRef<HTMLButtonElement | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!active || !track) return;

    const cached = lyricsCache.get(track.id);
    if (cached) {
      setLyricsData(cached);
      setLoading(false);
      return;
    }

    let mounted = true;
    setLoading(true);
    setLyricsData(null);

    void fetchLyricsForTrack(track).then((res) => {
      if (mounted) {
        setLyricsData(res);
        setLoading(false);
      }
    });

    return () => {
      mounted = false;
    };
  }, [active, track]);

  const activeIndex = useMemo(() => {
    if (!lyricsData || lyricsData.synced.length === 0) return -1;
    let idx = -1;
    for (let i = 0; i < lyricsData.synced.length; i++) {
      if (lyricsData.synced[i].time <= currentTime + 0.35) {
        idx = i;
      } else {
        break;
      }
    }
    return idx;
  }, [lyricsData, currentTime]);

  useEffect(() => {
    if (!userScrolled && activeIndex >= 0 && activeLineRef.current) {
      activeLineRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [activeIndex, userScrolled]);

  const handleManualScroll = () => {
    setUserScrolled(true);
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setUserScrolled(false), 4500);
  };

  // Detect instrumental intro (>4s before first lyric) or >4s gap after active line
  const showIntroInterlude = useMemo(() => {
    if (!lyricsData?.synced.length) return false;
    const firstTime = lyricsData.synced[0].time;
    return activeIndex === -1 && firstTime > 4.0 && currentTime < firstTime - 0.5;
  }, [lyricsData, activeIndex, currentTime]);

  const showGapInterludeAfter = (idx: number) => {
    if (!lyricsData?.synced.length || idx !== activeIndex) return false;
    const cur = lyricsData.synced[idx];
    const nextLine = lyricsData.synced[idx + 1];
    if (!nextLine) return false;
    const gap = nextLine.time - cur.time;
    return gap > 4.2 && currentTime - cur.time > 2.0 && nextLine.time - currentTime > 0.6;
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col relative">
      {userScrolled && lyricsData?.synced.length ? (
        <button
          onClick={() => {
            setUserScrolled(false);
            activeLineRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }}
          className="absolute top-3 right-4 z-20 px-3 py-1 rounded-full bg-[#fa405e] text-white text-[11px] font-semibold shadow-lg hover:brightness-110"
        >
          Re-sync
        </button>
      ) : null}

      <div
        ref={containerRef}
        onWheel={handleManualScroll}
        onTouchStart={handleManualScroll}
        className={`flex-1 overflow-y-auto px-5 py-6 space-y-3.5 ${
          centered ? 'text-center' : 'text-left'
        }`}
      >
        {loading ? (
          <div className="h-full flex flex-col items-center justify-center text-zinc-400 py-14">
            <Loader2 className="w-6 h-6 animate-spin text-[#fa405e] mb-2" />
            <p className="text-xs font-mono">Fetching synced lyrics...</p>
          </div>
        ) : lyricsData?.synced && lyricsData.synced.length > 0 ? (
          <>
            {showIntroInterlude && (
              <div className={centered ? 'flex justify-center' : ''}>
                <InterludeDots />
              </div>
            )}

            {lyricsData.synced.map((line, i) => {
              const isActive = i === activeIndex;
              const isNear = Math.abs(i - activeIndex) === 1;
              return (
                <React.Fragment key={`${line.time}-${i}`}>
                  <button
                    ref={isActive ? activeLineRef : undefined}
                    onClick={() => onSeekAndPlay(line.time)}
                    className={`group block w-full py-1.5 transition-all duration-300 ${
                      centered ? 'text-center origin-center' : 'text-left origin-left'
                    } ${
                      isActive
                        ? 'text-white text-xl sm:text-2xl font-bold scale-[1.06] drop-shadow-[0_0_22px_rgba(250,64,94,0.52)] opacity-100 blur-0'
                        : isNear
                          ? 'text-zinc-200/80 text-base sm:text-lg font-medium opacity-75 hover:opacity-100 hover:blur-0'
                          : 'text-zinc-400 text-sm sm:text-base opacity-35 blur-[0.6px] hover:opacity-95 hover:blur-0'
                    }`}
                  >
                    {line.text}
                  </button>

                  {showGapInterludeAfter(i) && (
                    <div className={centered ? 'flex justify-center' : 'pl-1'}>
                      <InterludeDots />
                    </div>
                  )}
                </React.Fragment>
              );
            })}
          </>
        ) : lyricsData?.plain ? (
          <pre className="whitespace-pre-wrap font-sans text-sm sm:text-base leading-relaxed text-zinc-200">
            {lyricsData.plain}
          </pre>
        ) : (
          <div className="h-full flex flex-col items-center justify-center text-center text-zinc-500 px-4 py-12">
            <AlignLeft className="w-8 h-8 mb-2 opacity-40" />
            <p className="text-sm font-medium text-zinc-300">No synced lyrics available</p>
            <p className="text-xs text-zinc-500 mt-1">
              This track may be instrumental or not yet indexed on LRCLIB.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
