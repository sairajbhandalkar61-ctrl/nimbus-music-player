import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  X,
  CheckCircle2,
  AlertCircle,
  KeyRound,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Music2,
  HardDrive,
  Radio,
  Globe2,
  FileCheck2,
  Youtube,
  Zap,
} from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { usePlayerStore } from '../store/usePlayerStore';
import { getLocalStorageStats } from '../utils/libraryStorage';
import { API_BASE_URL } from '../lib/config';
import { AudioQualityMode, CommercialProviderInfo, LicensingStatusSummary, PerformanceMode } from '../types';

export const ProviderSettingsModal: React.FC = () => {
  const {
    isProviderSettingsOpen,
    setProviderSettingsOpen,
    appleMusicState,
    youtubeState,
    refreshProviderStatus,
    connectAppleMusic,
    disconnectAppleMusic,
    localTracks,
    offlineTracks,
    performanceMode,
    setPerformanceMode,
    audioQuality,
    setAudioQuality,
    setAddMusicOpen,
  } = usePlayerStore(
    useShallow((s) => ({
      isProviderSettingsOpen: s.isProviderSettingsOpen,
      setProviderSettingsOpen: s.setProviderSettingsOpen,
      appleMusicState: s.appleMusicState,
      youtubeState: s.youtubeState,
      refreshProviderStatus: s.refreshProviderStatus,
      connectAppleMusic: s.connectAppleMusic,
      disconnectAppleMusic: s.disconnectAppleMusic,
      localTracks: s.localTracks,
      offlineTracks: s.offlineTracks,
      performanceMode: s.performanceMode,
      setPerformanceMode: s.setPerformanceMode,
      audioQuality: s.audioQuality,
      setAudioQuality: s.setAudioQuality,
      setAddMusicOpen: s.setAddMusicOpen,
    }))
  );

  const [commercialProvider, setCommercialProvider] = useState<CommercialProviderInfo | null>(null);
  const [licensingStatus, setLicensingStatus] = useState<LicensingStatusSummary | null>(null);

  useEffect(() => {
    if (isProviderSettingsOpen) {
      void refreshProviderStatus();
      fetch(`${API_BASE_URL}/api/music/providers`)
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          const comm = Array.isArray(d?.providers)
            ? d.providers.find((p: CommercialProviderInfo) => p.id === 'commercial_online')
            : null;
          if (comm) setCommercialProvider(comm);
        })
        .catch(() => {});
      fetch(`${API_BASE_URL}/api/music/licensing-status`)
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d) setLicensingStatus(d);
        })
        .catch(() => {});
    }
  }, [isProviderSettingsOpen, refreshProviderStatus]);

  const localStats = getLocalStorageStats(localTracks);

  return (
    <AnimatePresence>
      {isProviderSettingsOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
          onClick={() => setProviderSettingsOpen(false)}
        >
          <motion.div
            initial={{ scale: 0.95, y: 12 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.95, y: 12 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl glass-dark rounded-3xl border border-white/10 shadow-2xl p-5 sm:p-6 max-h-[90vh] overflow-y-auto space-y-5"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-2xl bg-gradient-to-tr from-[#fa405e] to-[#8b5cf6] flex items-center justify-center shadow">
                  <ShieldCheck className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h2 className="font-display text-base sm:text-lg font-extrabold text-white">
                    Streaming Providers & Sources
                  </h2>
                  <p className="text-[11px] font-mono text-zinc-400">
                    Licensed Apple MusicKit + Offline Local Library + Free Open Streams
                  </p>
                </div>
              </div>
              <button
                onClick={() => setProviderSettingsOpen(false)}
                className="p-2 rounded-full text-zinc-400 hover:text-white hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Apple Music Card */}
            <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-4 space-y-3.5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-[#fa405e]/20 border border-[#fa405e]/40 flex items-center justify-center">
                    <Music2 className="w-4 h-4 text-[#fa405e]" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-display text-sm font-bold text-white">
                        Apple Music (MusicKit)
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold border ${
                          appleMusicState.authorized
                            ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300'
                            : appleMusicState.configured
                              ? 'bg-sky-500/15 border-sky-400/35 text-sky-300'
                              : 'bg-amber-500/15 border-amber-400/35 text-amber-300'
                        }`}
                      >
                        {appleMusicState.authorized
                          ? `CONNECTED (${appleMusicState.storefront.toUpperCase()})`
                          : appleMusicState.configured
                            ? 'CREDENTIALS READY'
                            : 'SETUP REQUIRED'}
                      </span>
                    </div>
                    <p className="text-xs text-zinc-400 mt-0.5">
                      Licensed full-length catalog streaming. Private .p8 keys remain strictly on the backend.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => void refreshProviderStatus()}
                    className="p-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-zinc-300"
                    title="Re-check backend credentials"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>

                  {appleMusicState.authorized ? (
                    <button
                      onClick={() => void disconnectAppleMusic()}
                      className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-rose-500/20 border border-white/15 hover:border-rose-400/40 text-xs font-semibold text-white flex items-center gap-1.5 transition-colors"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      Disconnect
                    </button>
                  ) : (
                    <button
                      disabled={!appleMusicState.configured || appleMusicState.isAuthorizing}
                      onClick={() => void connectAppleMusic()}
                      className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#fa405e] to-[#8b5cf6] disabled:opacity-45 text-xs font-bold text-white flex items-center gap-1.5 shadow-lg shadow-[#fa405e]/20"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      {appleMusicState.isAuthorizing ? 'Signing In...' : 'Connect Apple Music'}
                    </button>
                  )}
                </div>
              </div>

              {appleMusicState.error && (
                <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/35 text-xs text-rose-200 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{appleMusicState.error}</span>
                </div>
              )}

              {!appleMusicState.configured && (
                <div className="p-3.5 rounded-xl bg-black/40 border border-white/10 space-y-2 text-xs text-zinc-300">
                  <div className="flex items-center gap-2 font-semibold text-amber-300">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    Missing Backend Environment Variables:
                  </div>
                  {appleMusicState.missing.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {appleMusicState.missing.map((m) => (
                        <code
                          key={m}
                          className="px-2 py-0.5 rounded bg-white/10 border border-white/10 text-[10px] font-mono text-amber-200"
                        >
                          {m}
                        </code>
                      ))}
                    </div>
                  )}
                  <ol className="list-decimal list-inside space-y-1 text-[11px] text-zinc-400 leading-relaxed pt-1">
                    <li>Create a MusicKit identifier &amp; Media Services ES256 key (.p8) in Apple Developer Portal.</li>
                    <li>Set <code className="text-zinc-200">APPLE_TEAM_ID</code>, <code className="text-zinc-200">APPLE_KEY_ID</code>, and <code className="text-zinc-200">APPLE_PRIVATE_KEY_PATH</code> in root <code className="text-zinc-200">.env</code>.</li>
                    <li>Restart <code className="text-zinc-200">start.py</code> and click refresh above.</li>
                  </ol>
                </div>
              )}

              {appleMusicState.authorized && (
                <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-400/25 text-xs text-emerald-200 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>
                    Signed in cleanly via MusicKit. Search the Apple Music tab or "+ Add Music" for full catalog tracks. Note: DRM streams bypass Web Audio EQ.
                  </span>
                </div>
              )}
            </div>

            {/* Commercial Online B2B Catalog Card (7digital) */}
            <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-cyan-500/20 border border-cyan-400/35 flex items-center justify-center">
                    <Globe2 className="w-4 h-4 text-cyan-300" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-display text-sm font-bold text-white">
                        {commercialProvider?.display_name || '7digital Commercial B2B Catalog'}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold border ${
                          commercialProvider?.configured
                            ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300'
                            : 'bg-amber-500/15 border-amber-400/35 text-amber-300'
                        }`}
                      >
                        {commercialProvider?.configured
                          ? `ACTIVE (${commercialProvider?.territory || 'IN'})`
                          : 'CONTRACT / KEYS NEEDED'}
                      </span>
                    </div>
                    <p className="text-xs text-zinc-400 mt-0.5">
                      Scalable 1,000+ track enterprise streaming catalog (Territory: {commercialProvider?.territory || 'IN'} • Offline DRM restricted)
                    </p>
                  </div>
                </div>
              </div>
              {commercialProvider && !commercialProvider.configured && (
                <div className="text-[11px] font-mono text-zinc-400 bg-black/35 rounded-xl p-2.5 border border-white/10">
                  Missing env vars: {(commercialProvider.missing || ['SEVENTHDIGITAL_CONSUMER_KEY', 'SEVENTHDIGITAL_CONSUMER_SECRET']).join(', ')}
                </div>
              )}
            </div>

            {/* Built-In Licensing Compliance Audit Summary */}
            {licensingStatus && (
              <div className="rounded-2xl bg-emerald-500/10 border border-emerald-400/30 p-4 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <FileCheck2 className="w-5 h-5 text-emerald-400 shrink-0" />
                  <div>
                    <div className="font-display text-sm font-bold text-white">
                      Built-In Offline Library Compliance
                    </div>
                    <div className="text-xs font-mono text-emerald-200/90">
                      {licensingStatus.verified_tracks} verified playable tracks • {licensingStatus.unverified_or_quarantined} quarantined • {licensingStatus.total_size_mb} MB bundled
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Local Offline Storage Card */}
            <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-sky-500/20 border border-sky-400/35 flex items-center justify-center">
                  <HardDrive className="w-4 h-4 text-sky-400" />
                </div>
                <div>
                  <div className="font-display text-sm font-bold text-white">
                    Offline Local Library (IndexedDB)
                  </div>
                  <div className="text-xs text-zinc-400">
                    {localStats.count} imported tracks • {localStats.formattedSize} stored in browser
                  </div>
                </div>
              </div>
              <button
                onClick={() => {
                  setProviderSettingsOpen(false);
                  setAddMusicOpen(true);
                }}
                className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-semibold text-white"
              >
                + Import Audio
              </button>
            </div>

            {/* Free Built-in Providers Summary */}
            <div className="rounded-2xl bg-white/[0.03] border border-white/10 p-4 space-y-2">
              <div className="flex items-center gap-2 text-xs font-display font-bold text-white">
                <Radio className="w-4 h-4 text-[#8b5cf6]" />
                Built-in Zero-Key Discovery &amp; Open Streaming
              </div>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Nimbus Discovery (125-genre KNN + licensed 30s iTunes previews), Audius full tracks ({offlineTracks.length} cached offline), Radio Browser 24/7 live stations, and Internet Archive recordings work out of the box with zero API keys.
              </p>
            </div>

            {/* Official YouTube Data API v3 + IFrame Player Card */}
            <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-red-500/20 border border-red-500/40 flex items-center justify-center">
                    <Youtube className="w-4 h-4 text-red-400" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-display text-sm font-bold text-white">
                        YouTube Music (Official IFrame + API v3)
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold border ${
                          youtubeState.configured
                            ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300'
                            : 'bg-white/[0.08] border-white/15 text-zinc-300'
                        }`}
                      >
                        {youtubeState.configured ? 'CONNECTED' : 'OPTIONAL KEY'}
                      </span>
                    </div>
                    <p className="text-xs text-zinc-400 mt-0.5">
                      Compliant official YouTube IFrame Player API streaming only (no audio ripping or offline caching).
                    </p>
                  </div>
                </div>
              </div>
              {!youtubeState.configured && (
                <div className="p-3 rounded-xl bg-black/35 border border-white/10 text-[11px] text-zinc-400 space-y-1">
                  <div className="font-mono text-zinc-200">
                    Optional Setup: Add <code className="text-rose-300">YOUTUBE_API_KEY</code> to root <code className="text-zinc-200">.env</code>
                  </div>
                  {(youtubeState.setup_steps || []).slice(0, 3).map((step, i) => (
                    <div key={i}>• {step}</div>
                  ))}
                </div>
              )}
            </div>

            {/* 120Hz Engine & Data Saver Quick Controls */}
            <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-display font-bold text-white">
                <Zap className="w-4 h-4 text-[#fa405e]" />
                120Hz Engine &amp; Stream Quality
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="text-[10px] font-mono uppercase text-zinc-400 mb-1.5">Display Refresh</div>
                  <div className="flex gap-1.5 flex-wrap">
                    {(['ultra', 'balanced', 'battery'] as PerformanceMode[]).map((mode) => (
                      <button
                        key={mode}
                        onClick={() => setPerformanceMode(mode)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-mono border transition-colors ${
                          performanceMode === mode
                            ? 'bg-[#fa405e]/25 border-[#fa405e]/55 text-white font-bold'
                            : 'bg-white/[0.05] border-white/10 text-zinc-400 hover:text-white'
                        }`}
                      >
                        {mode === 'ultra' ? 'Ultra 120Hz' : mode === 'balanced' ? 'Balanced' : 'Battery'}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-mono uppercase text-zinc-400 mb-1.5">Audio / Data Saver</div>
                  <div className="flex gap-1.5 flex-wrap">
                    {(['auto', 'high', 'medium', 'saver'] as AudioQualityMode[]).map((q) => (
                      <button
                        key={q}
                        onClick={() => setAudioQuality(q)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-mono border transition-colors ${
                          audioQuality === q
                            ? 'bg-emerald-500/25 border-emerald-400/50 text-emerald-200 font-bold'
                            : 'bg-white/[0.05] border-white/10 text-zinc-400 hover:text-white'
                        }`}
                      >
                        {q === 'saver' ? 'Data Saver' : q.toUpperCase()}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
