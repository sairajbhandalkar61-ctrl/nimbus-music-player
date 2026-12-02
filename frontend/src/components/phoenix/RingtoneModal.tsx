import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, ChevronLeft, ChevronRight, Loader2, Pause, Play } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { usePlayerStore } from '../../store/usePlayerStore';
import { resolveApiUrl } from '../../lib/config';
import { getTrackAudioFetchUrl, resolveOfflineUrl } from '../../lib/offlineCache';
import { renderTrimmedRingtoneWav, triggerBlobDownload } from '../../utils/phoenixLibrary';
import { globalArtworkCache } from '../SongArtwork';

function fmtTenths(sec: number): string {
  const safe = Math.max(0, sec);
  const mins = Math.floor(safe / 60);
  const rem = Math.floor(safe % 60);
  const tenths = Math.floor((safe * 10) % 10);
  return `${mins.toString().padStart(2, '0')}:${rem.toString().padStart(2, '0')}.${tenths}`;
}

export const RingtoneModal: React.FC = () => {
  const { ringtoneTrack, openRingtoneTool, showToast } = usePlayerStore(
    useShallow((s) => ({
      ringtoneTrack: s.ringtoneTrack,
      openRingtoneTool: s.openRingtoneTool,
      showToast: s.showToast,
    }))
  );

  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [totalDur, setTotalDur] = useState<number>(60);
  const [curPos, setCurPos] = useState<number>(0);
  const [isPlayingPreview, setIsPlayingPreview] = useState(false);
  const [startSec, setStartSec] = useState<number>(0);
  const [endSec, setEndSec] = useState<number>(30);
  const [fadeInSec, setFadeInSec] = useState<number>(0);
  const [isProcessing, setIsProcessing] = useState(false);
  const [editingBound, setEditingBound] = useState<'start' | 'end' | null>(null);
  const [minIn, setMinIn] = useState('0');
  const [secIn, setSecIn] = useState('0');
  const [tenthsIn, setTenthsIn] = useState('0');

  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const rangeBarRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ringtoneTrack) {
      if (previewAudioRef.current) {
        previewAudioRef.current.pause();
        previewAudioRef.current = null;
      }
      setIsPlayingPreview(false);
      return;
    }

    let cancelled = false;
    const estDur =
      ringtoneTrack.duration_ms > 0
        ? ringtoneTrack.duration_ms / 1000
        : ringtoneTrack.duration && ringtoneTrack.duration > 0
          ? ringtoneTrack.duration
          : 60;
    setTotalDur(estDur);
    setStartSec(0);
    setEndSec(Math.min(estDur, 35));
    setCurPos(0);
    setFadeInSec(0);

    void (async () => {
      const offlineUrl = await resolveOfflineUrl(ringtoneTrack.id);
      const resolved =
        offlineUrl ||
        ringtoneTrack.localUrl ||
        resolveApiUrl(ringtoneTrack.audio_source || ringtoneTrack.stream_url) ||
        getTrackAudioFetchUrl(ringtoneTrack);
      if (cancelled || !resolved) return;
      setAudioUrl(resolved);

      const el = new Audio(resolved);
      el.crossOrigin = 'anonymous';
      el.addEventListener('loadedmetadata', () => {
        if (!cancelled && Number.isFinite(el.duration) && el.duration > 0) {
          setTotalDur(el.duration);
          setEndSec((prev) => Math.min(el.duration, Math.max(prev, 1)));
        }
      });
      previewAudioRef.current = el;
    })();

    return () => {
      cancelled = true;
      if (previewAudioRef.current) {
        previewAudioRef.current.pause();
        previewAudioRef.current = null;
      }
    };
  }, [ringtoneTrack]);

  // 100ms preview timer respecting range boundaries
  useEffect(() => {
    if (!isPlayingPreview || !previewAudioRef.current) return;
    const id = window.setInterval(() => {
      const el = previewAudioRef.current;
      if (!el) return;
      if (el.currentTime >= endSec || el.ended) {
        el.currentTime = startSec;
      }
      setCurPos(el.currentTime);
    }, 100);
    return () => window.clearInterval(id);
  }, [isPlayingPreview, startSec, endSec]);

  if (!ringtoneTrack) return null;

  const artUrl =
    resolveApiUrl(ringtoneTrack.artworkUrl ?? ringtoneTrack.artwork) ||
    globalArtworkCache.get(ringtoneTrack.id) ||
    null;

  const togglePreview = async () => {
    const el = previewAudioRef.current;
    if (!el) {
      showToast('Audio preview unavailable for DRM/external stream', 'error');
      return;
    }
    if (isPlayingPreview) {
      el.pause();
      setIsPlayingPreview(false);
    } else {
      if (el.currentTime < startSec || el.currentTime >= endSec) {
        el.currentTime = startSec;
      }
      try {
        await el.play();
        setIsPlayingPreview(true);
      } catch {
        showToast('Unable to start audio preview', 'error');
      }
    }
  };

  const openExactModal = (which: 'start' | 'end') => {
    const val = which === 'start' ? startSec : endSec;
    setMinIn(String(Math.floor(val / 60)));
    setSecIn(String(Math.floor(val % 60)));
    setTenthsIn(String(Math.floor((val * 10) % 10)));
    setEditingBound(which);
  };

  const applyExactModal = () => {
    const m = Math.max(0, parseInt(minIn || '0', 10) || 0);
    const s = Math.max(0, Math.min(59, parseInt(secIn || '0', 10) || 0));
    const d = Math.max(0, Math.min(9, parseInt(tenthsIn || '0', 10) || 0));
    const total = m * 60 + s + d / 10;
    if (total < 0 || total >= totalDur) {
      showToast('Values out of range.', 'error');
      return;
    }
    if (editingBound === 'start') {
      const safeStart = Math.min(total, endSec - 1);
      setStartSec(Math.max(0, safeStart));
      if (previewAudioRef.current) previewAudioRef.current.currentTime = Math.max(0, safeStart);
      setCurPos(Math.max(0, safeStart));
    } else if (editingBound === 'end') {
      const safeEnd = Math.max(total, startSec + 1);
      setEndSec(Math.min(totalDur, safeEnd));
    }
    setEditingBound(null);
  };

  const handleSaveRingtone = async () => {
    if (!audioUrl) {
      showToast('Direct audio stream unavailable for trimming', 'error');
      return;
    }
    setIsProcessing(true);
    try {
      const blob = await renderTrimmedRingtoneWav(audioUrl, startSec, endSec, fadeInSec);
      const safeName = ringtoneTrack.name.replace(/[^\w\-]+/g, '-');
      triggerBlobDownload(blob, `${safeName}-ringtone.wav`);
      if (navigator.share) {
        const file = new File([blob], `${safeName}-ringtone.wav`, { type: 'audio/wav' });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file], title: `${ringtoneTrack.name} Ringtone` }).catch(() => {});
        }
      }
      showToast('Trimmed WAV ringtone saved with fade-in!', 'success');
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Failed to trim ringtone', 'error');
    } finally {
      setIsProcessing(false);
    }
  };

  const startPct = (startSec / Math.max(totalDur, 1)) * 100;
  const endPct = (endSec / Math.max(totalDur, 1)) * 100;
  const previewPct = (curPos / Math.max(totalDur, 1)) * 100;

  return (
    <div className="fixed inset-0 z-[85] bg-black text-white flex flex-col overflow-y-auto select-none">
      {artUrl && (
        <img
          src={artUrl}
          alt=""
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 w-full h-full object-cover scale-110"
          style={{ filter: 'blur(26px)' }}
        />
      )}
      <div className="pointer-events-none fixed inset-0 bg-black/35" />

      {/* Header */}
      <header className="relative z-10 h-14 px-4 flex items-center justify-between">
        <button
          type="button"
          onClick={() => openRingtoneTool(null)}
          className="p-2 -ml-2 rounded-full text-white hover:bg-white/10"
          aria-label="Back"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h2 className="text-[18px] font-urban font-semibold tracking-wide">RINGTONE</h2>
        <span className="w-9" />
      </header>

      <div className="relative z-10 flex-1 flex flex-col items-center justify-around px-6 py-4 max-w-md mx-auto w-full">
        {/* Track Title & Preview Seekbar */}
        <div className="w-full space-y-5 text-center">
          <h3 className="text-[20px] font-urban font-semibold truncate px-4">{ringtoneTrack.name}</h3>

          <div className="flex items-center gap-3">
            <span className="text-xs font-mono tabular-nums text-white/80 w-14 text-right">
              {fmtTenths(curPos)}
            </span>
            <input
              type="range"
              min={0}
              max={Math.max(totalDur, 1)}
              step={0.1}
              value={curPos}
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                setCurPos(v);
                if (previewAudioRef.current) previewAudioRef.current.currentTime = v;
              }}
              style={{
                background: `linear-gradient(to right, #ffffff 0%, #ffffff ${previewPct}%, rgba(255,255,255,0.16) ${previewPct}%, rgba(255,255,255,0.16) 100%)`,
              }}
              className="flex-1 h-1 appearance-none rounded-full"
            />
            <span className="text-xs font-mono tabular-nums text-white/80 w-14 text-left">
              {fmtTenths(totalDur)}
            </span>
          </div>

          <button
            type="button"
            onClick={() => void togglePreview()}
            className="w-14 h-14 mx-auto rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors"
            aria-label={isPlayingPreview ? 'Pause preview' : 'Play preview'}
          >
            {isPlayingPreview ? <Pause className="w-8 h-8 fill-white" /> : <Play className="w-8 h-8 fill-white ml-0.5" />}
          </button>
        </div>

        {/* Select Range Dual-Handle Slider matching ringtone.jpg */}
        <div className="w-full space-y-4">
          <div className="text-center text-[18px] font-urban font-medium">Select range</div>

          <div className="flex items-center justify-between text-xs font-mono text-white/85">
            <button
              type="button"
              onClick={() => openExactModal('start')}
              className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20"
              title="Tap to enter exact start timestamp"
            >
              {fmtTenths(startSec)}
            </button>
            <button
              type="button"
              onClick={() => openExactModal('end')}
              className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20"
              title="Tap to enter exact end timestamp"
            >
              {fmtTenths(endSec)}
            </button>
          </div>

          <div
            ref={rangeBarRef}
            className="relative w-full h-10 flex items-center select-none"
          >
            <div className="w-full h-[3px] rounded-full bg-black/25 border border-white/20" />
            <div
              className="absolute h-[4px] bg-white rounded-full"
              style={{ left: `${startPct}%`, width: `${Math.max(0, endPct - startPct)}%` }}
            />

            {/* Start Thumb */}
            <input
              type="range"
              min={0}
              max={Math.max(totalDur, 1)}
              step={0.1}
              value={startSec}
              onChange={(e) => {
                const v = Math.min(parseFloat(e.target.value), endSec - 1);
                setStartSec(Math.max(0, v));
                if (previewAudioRef.current) previewAudioRef.current.currentTime = Math.max(0, v);
                setCurPos(Math.max(0, v));
              }}
              aria-label="Ringtone start"
              className="absolute inset-0 w-full opacity-0 cursor-pointer pointer-events-auto"
              style={{ clipPath: `inset(0 ${100 - (startPct + endPct) / 2}% 0 0)` }}
            />

            {/* End Thumb */}
            <input
              type="range"
              min={0}
              max={Math.max(totalDur, 1)}
              step={0.1}
              value={endSec}
              onChange={(e) => {
                const v = Math.max(parseFloat(e.target.value), startSec + 1);
                setEndSec(Math.min(totalDur, v));
              }}
              aria-label="Ringtone end"
              className="absolute inset-0 w-full opacity-0 cursor-pointer pointer-events-auto"
              style={{ clipPath: `inset(0 0 0 ${(startPct + endPct) / 2}%)` }}
            />

            <div
              className="pointer-events-none absolute -translate-x-1/2 w-8 h-8 rounded-full bg-white text-black shadow-lg flex items-center justify-center"
              style={{ left: `${startPct}%` }}
            >
              <ChevronRight className="w-4 h-4 stroke-[3]" />
            </div>
            <div
              className="pointer-events-none absolute -translate-x-1/2 w-8 h-8 rounded-full bg-white text-black shadow-lg flex items-center justify-center"
              style={{ left: `${endPct}%` }}
            >
              <ChevronLeft className="w-4 h-4 stroke-[3]" />
            </div>
          </div>
        </div>

        {/* Fade In Slider */}
        <div className="w-full space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[18px] font-urban font-medium mx-auto">Fade in</span>
          </div>
          <div className="text-center text-xs font-mono text-white/75">{fadeInSec.toFixed(1)}s</div>
          <input
            type="range"
            min={0}
            max={10}
            step={0.5}
            value={fadeInSec}
            onChange={(e) => setFadeInSec(parseFloat(e.target.value))}
            aria-label="Fade in duration"
            style={{
              background: `linear-gradient(to right, #ffffff 0%, #ffffff ${(fadeInSec / 10) * 100}%, rgba(255,255,255,0.18) ${(fadeInSec / 10) * 100}%, rgba(255,255,255,0.18) 100%)`,
            }}
            className="w-full h-1.5 appearance-none rounded-full"
          />
        </div>

        {/* Green Set Ringtone Button matching ringtone.jpg */}
        <button
          type="button"
          disabled={isProcessing}
          onClick={() => void handleSaveRingtone()}
          className="px-7 py-3 rounded-full bg-[#1DB954] hover:brightness-110 active:scale-95 text-black font-urban font-semibold text-base shadow-[0_8px_24px_rgba(29,185,84,0.4)] inline-flex items-center gap-2 transition-all"
        >
          {isProcessing ? (
            <Loader2 className="w-5 h-5 animate-spin text-black" />
          ) : (
            <Check className="w-5 h-5 stroke-[2.5]" />
          )}
          <span>Set Ringtone</span>
        </button>
      </div>

      {/* Exact MM:SS.d Range Dialog */}
      {editingBound && (
        <div
          onClick={() => setEditingBound(null)}
          className="fixed inset-0 z-[90] bg-black/60 backdrop-blur-md flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="phoenix-glass w-64 rounded-[12px] p-5 space-y-5 text-center"
          >
            <div className="text-sm font-urban font-semibold uppercase tracking-wider">
              {editingBound === 'start' ? 'Start Time' : 'End Time'} (MM:SS.d)
            </div>
            <div className="flex items-center justify-center gap-2">
              <input
                type="number"
                min={0}
                max={99}
                value={minIn}
                onChange={(e) => setMinIn(e.target.value)}
                className="w-14 px-2 py-2 rounded-lg bg-black/50 border border-[#028ac4] text-center text-white text-sm outline-none"
              />
              <span>:</span>
              <input
                type="number"
                min={0}
                max={59}
                value={secIn}
                onChange={(e) => setSecIn(e.target.value)}
                className="w-14 px-2 py-2 rounded-lg bg-black/50 border border-[#028ac4] text-center text-white text-sm outline-none"
              />
              <span>.</span>
              <input
                type="number"
                min={0}
                max={9}
                value={tenthsIn}
                onChange={(e) => setTenthsIn(e.target.value)}
                className="w-12 px-2 py-2 rounded-lg bg-black/50 border border-[#028ac4] text-center text-white text-sm outline-none"
              />
            </div>
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setEditingBound(null)}
                className="px-4 py-2 rounded-[12px] text-xs font-urban text-white/75 hover:bg-white/10"
              >
                CANCEL
              </button>
              <button
                type="button"
                onClick={applyExactModal}
                className="px-4 py-2 rounded-[12px] bg-[#1DB954] text-black font-urban font-semibold text-xs"
              >
                APPLY
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
