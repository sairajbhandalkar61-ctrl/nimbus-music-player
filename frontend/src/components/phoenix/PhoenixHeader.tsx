import React, { useEffect, useRef, useState } from 'react';
import {
  Languages,
  Moon,
  Plus,
  Search,
  Settings,
  Sliders,
  Sparkles,
  WifiOff,
} from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { usePlayerStore } from '../../store/usePlayerStore';
import { MusicLanguage, PhoenixTab } from '../../types';
import { NimbusWordmark, PhoenixSpectrumIcon } from './PhoenixIcons';

const PHOENIX_TABS: Array<{ id: PhoenixTab; label: string }> = [
  { id: 'mansion', label: 'MANSION' },
  { id: 'tracks', label: 'TRACKS' },
  { id: 'albums', label: 'ALBUMS' },
  { id: 'artists', label: 'ARTISTS' },
  { id: 'genres', label: 'GENRES' },
  { id: 'playlists', label: 'PLAYLISTS' },
  { id: 'discover', label: 'DISCOVER' },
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

export const PhoenixHeader: React.FC = () => {
  const {
    activeView,
    phoenixTab,
    setPhoenixTab,
    setSearchOpen,
    setAddMusicOpen,
    setSettingsOpen,
    setPhoenixVisualizerOpen,
    setVisualizerState,
    visualizerActive,
    toggleAmoledNightMode,
    dynamicArtBg,
    isOnline,
    setEqOpen,
    setAuraOpen,
    preferredLanguages,
    togglePreferredLanguage,
  } = usePlayerStore(
    useShallow((s) => ({
      activeView: s.activeView,
      phoenixTab: s.phoenixTab,
      setPhoenixTab: s.setPhoenixTab,
      setSearchOpen: s.setSearchOpen,
      setAddMusicOpen: s.setAddMusicOpen,
      setSettingsOpen: s.setSettingsOpen,
      setPhoenixVisualizerOpen: s.setPhoenixVisualizerOpen,
      setVisualizerState: s.setVisualizerState,
      visualizerActive: s.visualizerActive,
      toggleAmoledNightMode: s.toggleAmoledNightMode,
      dynamicArtBg: s.phoenixSettings.dynamicArtBg,
      isOnline: s.isOnline,
      setEqOpen: s.setEqOpen,
      setAuraOpen: s.setAuraOpen,
      preferredLanguages: s.preferredLanguages,
      togglePreferredLanguage: s.togglePreferredLanguage,
    }))
  );

  const [langOpen, setLangOpen] = useState(false);
  const langRef = useRef<HTMLDivElement>(null);
  const tabRowRef = useRef<HTMLDivElement>(null);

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

  useEffect(() => {
    if (!langOpen) return;
    const onDown = (e: MouseEvent) => {
      if (langRef.current && !langRef.current.contains(e.target as Node)) {
        setLangOpen(false);
      }
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [langOpen]);

  const effectiveTab: PhoenixTab = activeView === 'explore' ? 'discover' : phoenixTab;

  return (
    <header className="sticky top-0 z-30 select-none pt-1.5 sm:pt-2 bg-gradient-to-b from-black/55 via-black/25 to-transparent backdrop-blur-md">
      {/* Top Bar: Geometric Brand (left) + Phoenix Action Row (right) */}
      <div className="h-12 px-3 sm:px-6 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => setPhoenixTab('tracks')}
            className="flex items-center gap-2 group"
            title="Nimbus"
          >
            <NimbusWordmark className="text-[22px] sm:text-[26px]" />
          </button>

          {!isOnline && (
            <span className="ml-1 px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/35 text-amber-200 text-[10px] font-mono font-semibold inline-flex items-center gap-1">
              <WifiOff className="w-3 h-3" />
              <span className="hidden sm:inline">Offline</span>
            </span>
          )}
        </div>

        {/* Right Actions: Visualizer, AMOLED Moon, Add Music, Desktop Quick Studio Tools, Search, Settings */}
        <div className="flex items-center gap-2.5 sm:gap-4 flex-shrink-0">
          <button
            type="button"
            onClick={() => {
              if (visualizerActive) {
                setVisualizerState(false, false);
              } else {
                setPhoenixVisualizerOpen(true);
              }
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              setPhoenixVisualizerOpen(true);
            }}
            className="p-1.5 rounded-full hover:bg-white/10 transition-colors"
            title={visualizerActive ? 'Stop Phoenix Visualizer (Right-click to tune)' : 'Phoenix Visualizer'}
            aria-label="Phoenix Visualizer"
          >
            <PhoenixSpectrumIcon className="w-5 h-5 text-white" active={visualizerActive} />
          </button>

          <button
            type="button"
            onClick={toggleAmoledNightMode}
            className={`p-1.5 rounded-full hover:bg-white/10 transition-colors ${
              !dynamicArtBg ? 'text-[#02c9d3]' : 'text-white/80 hover:text-white'
            }`}
            title={dynamicArtBg ? 'Switch to AMOLED Pure Black' : 'Restore Dynamic Blurred Artwork'}
            aria-label="Toggle AMOLED Night Mode"
          >
            <Moon className={`w-[19px] h-[19px] ${!dynamicArtBg ? 'fill-current' : ''}`} />
          </button>

          {/* Language Selector (compact pill) */}
          <div className="relative" ref={langRef}>
            <button
              type="button"
              onClick={() => setLangOpen((v) => !v)}
              className="p-1.5 rounded-full text-white/80 hover:text-white hover:bg-white/10 transition-colors"
              title="Music Languages"
              aria-label="Music Languages"
            >
              <Languages className="w-[19px] h-[19px]" />
            </button>
            {langOpen && (
              <div className="absolute right-0 mt-2 w-44 p-1.5 rounded-[12px] bg-black/90 backdrop-blur-2xl border border-white/15 shadow-2xl z-50 space-y-0.5">
                <div className="px-2.5 py-1 text-[10px] font-mono uppercase tracking-wider text-white/45">
                  Music Languages
                </div>
                {LANGUAGE_OPTIONS.map((opt) => {
                  const selected = preferredLanguages.includes(opt.id);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => togglePreferredLanguage(opt.id)}
                      className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between transition-colors ${
                        selected ? 'bg-[#1DB954]/20 text-white font-semibold' : 'text-white/75 hover:bg-white/10'
                      }`}
                    >
                      <span>{opt.label}</span>
                      {selected && <span className="w-1.5 h-1.5 rounded-full bg-[#1DB954]" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setEqOpen(true)}
            className="hidden sm:inline-flex p-1.5 rounded-full text-white/80 hover:text-white hover:bg-white/10 transition-colors"
            title="Audio Equalizer & Normalization"
            aria-label="Audio Equalizer"
          >
            <Sliders className="w-[18px] h-[18px]" />
          </button>

          <button
            type="button"
            onClick={() => setAuraOpen(true)}
            className="hidden md:inline-flex p-1.5 rounded-full text-white/80 hover:text-white hover:bg-white/10 transition-colors"
            title="Nimbus Wrapped"
            aria-label="Nimbus Wrapped"
          >
            <Sparkles className="w-[18px] h-[18px]" />
          </button>

          <button
            type="button"
            onClick={() => setAddMusicOpen(true)}
            className="p-1.5 rounded-full text-white/85 hover:text-[#1DB954] hover:bg-white/10 transition-colors"
            title="Add Music (Import Files, Folders, Apple Music)"
            aria-label="Add Music"
          >
            <Plus className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="p-1.5 rounded-full text-white/90 hover:text-white hover:bg-white/10 transition-colors"
            title="Search Songs, Albums, Artists (/)"
            aria-label="Search"
          >
            <Search className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => setSettingsOpen(true, 'main')}
            className="p-1.5 rounded-full text-white/90 hover:text-[#02c9d3] hover:bg-white/10 transition-colors"
            title="Settings (Interface, Glass Effect, Filters, Privacy)"
            aria-label="Settings"
          >
            <Settings className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Horizontal Uppercase Scrollable Tab Strip (MANSION · TRACKS · ALBUMS · ARTISTS · GENRES · PLAYLISTS · DISCOVER) */}
      <nav
        ref={tabRowRef}
        className="flex items-center gap-5 sm:gap-7 px-4 sm:px-6 pt-1 pb-2.5 overflow-x-auto no-scrollbar"
        aria-label="Primary Library Sections"
      >
        {PHOENIX_TABS.map((tab) => {
          const isActive = activeView === 'home' ? effectiveTab === tab.id : tab.id === 'discover' && activeView === 'explore';
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setPhoenixTab(tab.id)}
              className={`font-raleway font-semibold text-[18px] sm:text-[21px] tracking-[0.04em] whitespace-nowrap transition-colors duration-200 ${
                isActive ? 'text-white' : 'text-white/25 hover:text-white/60'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
};
