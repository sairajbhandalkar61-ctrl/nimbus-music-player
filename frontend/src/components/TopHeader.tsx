import React, { useEffect, useState } from 'react';
import { Search, Sliders, Moon, Sparkles, Plus, ShieldCheck, Languages, WifiOff } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { usePlayerStore } from '../store/usePlayerStore';
import { MusicLanguage, SleepTimerMode } from '../types';

const SLEEP_OPTIONS: Array<{ mode: SleepTimerMode; label: string }> = [
  { mode: '15m', label: '15 min' },
  { mode: '30m', label: '30 min' },
  { mode: '45m', label: '45 min' },
  { mode: '60m', label: '60 min' },
  { mode: 'end_of_track', label: 'End of track' },
  { mode: 'off', label: 'Off' },
];

const LANGUAGE_OPTIONS: Array<{ id: MusicLanguage; label: string }> = [
  { id: 'All', label: 'All Languages' },
  { id: 'Hindi', label: 'Hindi' },
  { id: 'Marathi', label: 'Marathi' },
  { id: 'Punjabi', label: 'Punjabi' },
  { id: 'English', label: 'English' },
  { id: 'Tamil', label: 'Tamil' },
  { id: 'Telugu', label: 'Telugu' },
];

export const TopHeader: React.FC = () => {
  const {
    setActiveView,
    setSearchOpen,
    setAddMusicOpen,
    setProviderSettingsOpen,
    appleMusicState,
    isEqOpen,
    setEqOpen,
    eqPreset,
    crossfadeSeconds,
    volumeNormalization,
    playbackSpeed,
    sleepTimerMode,
    setSleepTimer,
    isAuraOpen,
    setAuraOpen,
    preferredLanguages,
    togglePreferredLanguage,
    isOnline,
  } = usePlayerStore(
    useShallow((s) => ({
      setActiveView: s.setActiveView,
      setSearchOpen: s.setSearchOpen,
      setAddMusicOpen: s.setAddMusicOpen,
      setProviderSettingsOpen: s.setProviderSettingsOpen,
      appleMusicState: s.appleMusicState,
      isEqOpen: s.isEqOpen,
      setEqOpen: s.setEqOpen,
      eqPreset: s.eqPreset,
      crossfadeSeconds: s.crossfadeSeconds,
      volumeNormalization: s.volumeNormalization,
      playbackSpeed: s.playbackSpeed,
      sleepTimerMode: s.sleepTimerMode,
      setSleepTimer: s.setSleepTimer,
      isAuraOpen: s.isAuraOpen,
      setAuraOpen: s.setAuraOpen,
      preferredLanguages: s.preferredLanguages,
      togglePreferredLanguage: s.togglePreferredLanguage,
      isOnline: s.isOnline,
    }))
  );

  const [sleepOpen, setSleepOpen] = useState(false);
  const [langOpen, setLangOpen] = useState(false);

  const langLabel =
    preferredLanguages.includes('All') || preferredLanguages.length === 0
      ? 'All'
      : preferredLanguages.length === 1
        ? preferredLanguages[0]
        : `${preferredLanguages[0]} +${preferredLanguages.length - 1}`;

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      const activeEl = document.activeElement as HTMLElement | null;
      const tag = (activeEl?.tagName || '').toUpperCase();
      const isTyping =
        tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || activeEl?.isContentEditable;

      if (((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') || (e.key === '/' && !isTyping)) {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [setSearchOpen]);

  const audioCustomized =
    isEqOpen || eqPreset !== 'flat' || crossfadeSeconds > 0 || volumeNormalization || playbackSpeed !== 1;

  return (
    <header className="sticky top-0 z-30 h-16 px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-4 bg-[#08080a]/55 backdrop-blur-xl border-b border-white/10 select-none">
      {/* Mobile Compact Brand */}
      <button
        onClick={() => setActiveView('home')}
        className="flex md:hidden items-center gap-1.5 flex-shrink-0"
        title="Nimbus Home"
      >
        <span className="w-2 h-2 rounded-full bg-gradient-to-tr from-[#fa405e] to-[#8b5cf6] shadow-[0_0_10px_rgba(250,64,94,0.8)]" />
        <span className="font-display text-xs font-extrabold tracking-[0.16em] text-white">
          NIMBUS
        </span>
      </button>

      {/* Global Search Trigger Pill */}
      <button
        onClick={() => setSearchOpen(true)}
        className="flex-1 max-w-xl px-3.5 py-2 rounded-full bg-white/[0.06] hover:bg-white/[0.1] border border-white/10 flex items-center justify-between gap-2 transition-colors min-w-0"
        title="Search songs, artists, albums, moods (/)"
      >
        <span className="flex items-center gap-2.5 min-w-0">
          <Search className="w-4 h-4 text-[#fa405e] flex-shrink-0" />
          <span className="text-xs sm:text-sm text-zinc-400 truncate">
            Search songs, artists, albums, moods...
          </span>
        </span>
        <kbd className="hidden sm:inline text-[10px] font-mono bg-white/10 px-1.5 py-0.5 rounded text-zinc-400">
          /
        </kbd>
      </button>

      {/* Right Actions: Language Pill | Offline Status | + Add Music | Providers | EQ | Timer | Wrapped */}
      <div className="flex items-center gap-1.5 sm:gap-2 flex-shrink-0 relative">
        {!isOnline && (
          <span className="px-2 py-1 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-200 text-[10px] font-mono font-bold flex items-center gap-1">
            <WifiOff className="w-3 h-3" />
            <span className="hidden sm:inline">Offline</span>
          </span>
        )}

        {/* Gaana-style Music Language Selector */}
        <div className="relative">
          <button
            onClick={() => {
              setLangOpen((v) => !v);
              setSleepOpen(false);
            }}
            className="p-2 sm:px-3 sm:py-1.5 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs text-zinc-200 flex items-center gap-1.5 transition-colors"
            title="Select Music Languages (Hindi, Marathi, Punjabi, English, Tamil, Telugu)"
          >
            <Languages className="w-3.5 h-3.5 text-[#fa405e]" />
            <span className="hidden md:inline font-medium">{langLabel}</span>
          </button>

          {langOpen && (
            <div className="absolute right-0 mt-2 w-48 p-2 rounded-2xl glass-dark border border-white/15 shadow-2xl z-50 space-y-1">
              <div className="px-2 py-1 text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                Music Languages
              </div>
              {LANGUAGE_OPTIONS.map((opt) => {
                const selected = preferredLanguages.includes(opt.id);
                return (
                  <button
                    key={opt.id}
                    onClick={() => togglePreferredLanguage(opt.id)}
                    className={`w-full text-left px-2.5 py-1.5 rounded-xl text-xs transition-colors flex items-center justify-between ${
                      selected
                        ? 'bg-gradient-to-r from-[#fa405e]/20 to-[#8b5cf6]/20 text-white font-semibold'
                        : 'text-zinc-300 hover:bg-white/10'
                    }`}
                  >
                    <span>{opt.label}</span>
                    {selected && <span className="w-1.5 h-1.5 rounded-full bg-[#fa405e]" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <button
          onClick={() => setAddMusicOpen(true)}
          className="p-2 sm:px-3.5 sm:py-1.5 rounded-full bg-gradient-to-r from-[#fa405e] to-[#8b5cf6] hover:brightness-110 text-white text-xs font-bold flex items-center gap-1.5 shadow-md shadow-[#fa405e]/20 transition-all"
          title="Import local audio files, folders, or add from Apple Music"
        >
          <Plus className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Add Music</span>
        </button>

        <button
          onClick={() => setProviderSettingsOpen(true)}
          className={`p-2 sm:px-3 sm:py-1.5 rounded-full border text-xs flex items-center gap-1.5 transition-colors relative ${
            appleMusicState.authorized
              ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200'
              : 'bg-white/[0.06] hover:bg-white/[0.12] border-white/10 text-zinc-300'
          }`}
          title="Streaming Providers & Apple Music Settings"
        >
          <ShieldCheck className={`w-3.5 h-3.5 ${appleMusicState.authorized ? 'text-emerald-400' : 'text-[#8b5cf6]'}`} />
          <span className="hidden lg:inline font-medium">Providers</span>
        </button>

        <button
          onClick={() => setEqOpen(!isEqOpen)}
          className={`p-2 sm:px-3 sm:py-1.5 rounded-full border text-xs flex items-center gap-1.5 transition-colors ${
            audioCustomized
              ? 'bg-[#fa405e]/20 border-[#fa405e]/40 text-white'
              : 'bg-white/[0.06] hover:bg-white/[0.12] border-white/10 text-zinc-300'
          }`}
          title="5-Band EQ, Speed & Normalization"
        >
          <Sliders className="w-3.5 h-3.5 text-[#fa405e]" />
          <span className="hidden lg:inline font-medium">Audio EQ</span>
        </button>

        <div className="relative hidden sm:block">
          <button
            onClick={() => setSleepOpen((v) => !v)}
            className={`p-2 sm:px-3 sm:py-1.5 rounded-full border text-xs flex items-center gap-1.5 transition-colors ${
              sleepTimerMode !== 'off'
                ? 'bg-amber-500/20 border-amber-400/40 text-amber-300'
                : 'bg-white/[0.06] hover:bg-white/[0.12] border-white/10 text-zinc-300'
            }`}
            title="Sleep Timer"
          >
            <Moon className="w-3.5 h-3.5" />
            <span className="hidden xl:inline font-medium">
              {sleepTimerMode === 'off' ? 'Timer' : sleepTimerMode}
            </span>
          </button>

          {sleepOpen && (
            <div className="absolute right-0 mt-2 w-40 p-1.5 rounded-2xl glass-dark border border-white/15 shadow-2xl z-50 space-y-0.5">
              <div className="px-2.5 py-1 text-[10px] font-mono uppercase text-zinc-500">
                Sleep Timer
              </div>
              {SLEEP_OPTIONS.map((opt) => (
                <button
                  key={opt.mode}
                  onClick={() => {
                    setSleepTimer(opt.mode);
                    setSleepOpen(false);
                  }}
                  className={`w-full text-left px-2.5 py-1.5 rounded-xl text-xs transition-colors flex items-center justify-between ${
                    sleepTimerMode === opt.mode
                      ? 'bg-[#fa405e]/20 text-[#fa405e] font-semibold'
                      : 'text-zinc-300 hover:bg-white/10'
                  }`}
                >
                  <span>{opt.label}</span>
                  {sleepTimerMode === opt.mode && (
                    <span className="w-1.5 h-1.5 rounded-full bg-[#fa405e]" />
                  )}
                </button>
              ))}
            </div>
          )}
        </div>

        <button
          onClick={() => setAuraOpen(!isAuraOpen)}
          className={`p-2 sm:px-3 sm:py-1.5 rounded-full border text-xs flex items-center gap-1.5 transition-colors ${
            isAuraOpen
              ? 'bg-[#8b5cf6]/25 border-[#8b5cf6]/50 text-white'
              : 'bg-white/[0.06] hover:bg-white/[0.12] border-white/10 text-zinc-200'
          }`}
          title="Nimbus Wrapped (Your Aura)"
        >
          <Sparkles className="w-3.5 h-3.5 text-[#8b5cf6]" />
          <span className="hidden sm:inline font-medium">Wrapped</span>
        </button>
      </div>
    </header>
  );
};
