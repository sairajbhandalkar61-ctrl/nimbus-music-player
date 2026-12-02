import React, { useEffect, useRef, useState } from 'react';
import { MotionConfig, AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, Languages, Maximize2, WifiOff, X } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { usePlayerStore } from './store/usePlayerStore';
import { API_BASE_URL } from './lib/config';
import { unifiedPlaybackController } from './audio/UnifiedPlaybackController';
import { MusicLanguage } from './types';
import { Sidebar } from './components/Sidebar';
import { ExploreView } from './components/ExploreView';
import { LibraryView } from './components/LibraryView';
import { PlaylistView } from './components/PlaylistView';
import { ArtistView } from './components/ArtistView';
import { MiniPlayer } from './components/MiniPlayer';
import { NowPlayingView } from './components/NowPlayingView';
import { RightDrawer } from './components/RightDrawer';
import { TrackContextMenu } from './components/TrackContextMenu';
import { AudioDnaModal } from './components/AudioDnaModal';
import { SearchModal } from './components/SearchModal';
import { EqualizerModal } from './components/EqualizerModal';
import { AuraModal } from './components/AuraModal';
import { AboutModal } from './components/AboutModal';
import { AddMusicModal } from './components/AddMusicModal';
import { ProviderSettingsModal } from './components/ProviderSettingsModal';
import { GlobalDropOverlay } from './components/GlobalDropOverlay';
import { ArtworkBackdrop } from './components/phoenix/ArtworkBackdrop';
import { PhoenixHeader } from './components/phoenix/PhoenixHeader';
import { MansionView } from './components/phoenix/MansionView';
import { TracksTabView } from './components/phoenix/TracksTabView';
import { AlbumsTabView } from './components/phoenix/AlbumsTabView';
import { ArtistsTabView } from './components/phoenix/ArtistsTabView';
import { GenresTabView } from './components/phoenix/GenresTabView';
import { PlaylistsTabView } from './components/phoenix/PlaylistsTabView';
import { GlassHoldSheet } from './components/phoenix/GlassHoldSheet';
import { RingtoneModal } from './components/phoenix/RingtoneModal';
import { SongEditModal } from './components/phoenix/SongEditModal';
import { PhoenixVisualizerModal } from './components/phoenix/PhoenixVisualizerModal';
import { AddPlaylistModal } from './components/phoenix/AddPlaylistModal';
import { SettingsModal } from './components/phoenix/SettingsModal';
import { GlassToast } from './components/phoenix/GlassToast';

const ONBOARDING_LANGUAGES: Array<{ id: MusicLanguage; label: string }> = [
  { id: 'All', label: 'All Languages' },
  { id: 'Hindi', label: 'Hindi' },
  { id: 'Marathi', label: 'Marathi' },
  { id: 'Punjabi', label: 'Punjabi' },
  { id: 'English', label: 'English' },
  { id: 'Tamil', label: 'Tamil' },
  { id: 'Telugu', label: 'Telugu' },
];

export const App: React.FC = () => {
  const {
    currentTrack,
    setTrack,
    activeView,
    phoenixTab,
    setActiveView,
    setLibraryTab,
    selectedPlaylistId,
    selectedArtistName,
    selectedAlbumName,
    selectedGenreName,
    isUnlocked,
    unlockAudio,
    initPlaybackBridge,
    importLocalFilesWithOptions,
    addMultipleToQueue,
    playbackError,
    clearPlaybackError,
    setProviderSettingsOpen,
    isOnline,
    isNowPlayingOpen,
    nowPlayingMode,
    setNowPlayingOpen,
    hasPickedLanguages,
    preferredLanguages,
    togglePreferredLanguage,
    dismissLanguageOnboarding,
  } = usePlayerStore(
    useShallow((s) => ({
      currentTrack: s.currentTrack,
      setTrack: s.setTrack,
      activeView: s.activeView,
      phoenixTab: s.phoenixTab,
      setActiveView: s.setActiveView,
      setLibraryTab: s.setLibraryTab,
      selectedPlaylistId: s.selectedPlaylistId,
      selectedArtistName: s.selectedArtistName,
      selectedAlbumName: s.selectedAlbumName,
      selectedGenreName: s.selectedGenreName,
      isUnlocked: s.isUnlocked,
      unlockAudio: s.unlockAudio,
      initPlaybackBridge: s.initPlaybackBridge,
      importLocalFilesWithOptions: s.importLocalFilesWithOptions,
      addMultipleToQueue: s.addMultipleToQueue,
      playbackError: s.playbackError,
      clearPlaybackError: s.clearPlaybackError,
      setProviderSettingsOpen: s.setProviderSettingsOpen,
      isOnline: s.isOnline,
      isNowPlayingOpen: s.isNowPlayingOpen,
      nowPlayingMode: s.nowPlayingMode,
      setNowPlayingOpen: s.setNowPlayingOpen,
      hasPickedLanguages: s.hasPickedLanguages,
      preferredLanguages: s.preferredLanguages,
      togglePreferredLanguage: s.togglePreferredLanguage,
      dismissLanguageOnboarding: s.dismissLanguageOnboarding,
    }))
  );

  const mainScrollRef = useRef<HTMLDivElement>(null);
  const ytMiniSlotRef = useRef<HTMLDivElement>(null);
  const [isGlobalDragging, setIsGlobalDragging] = useState(false);
  const dragDepthRef = useRef(0);

  // Attach compliant visible mini YouTube IFrame slot whenever YouTube plays outside Mini Video stage
  const isYoutubeActive = currentTrack?.source === 'youtube' || Boolean(currentTrack?.youtube_video_id);
  const showYtMiniSlot = isYoutubeActive && (!isNowPlayingOpen || nowPlayingMode !== 'video');
  useEffect(() => {
    if (showYtMiniSlot && ytMiniSlotRef.current) {
      unifiedPlaybackController.youtubeAdapter.attachContainer(ytMiniSlotRef.current);
    }
  }, [showYtMiniSlot, currentTrack?.id]);

  // Wire unified playback controller + hydrate local IndexedDB tracks + check providers
  useEffect(() => {
    const cleanup = initPlaybackBridge();
    return cleanup;
  }, [initPlaybackBridge]);

  // Unlock Web Audio context silently on first user interaction (zero splash gate)
  useEffect(() => {
    if (isUnlocked) return;
    const handleUnlock = () => {
      unlockAudio();
    };
    window.addEventListener('pointerdown', handleUnlock, { once: true, passive: true });
    window.addEventListener('keydown', handleUnlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', handleUnlock);
      window.removeEventListener('keydown', handleUnlock);
    };
  }, [isUnlocked, unlockAudio]);

  // Seed an initial track softly in the background if none is loaded
  useEffect(() => {
    if (currentTrack) return;
    let cancelled = false;

    const loadInitialTrack = async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/api/music/catalog?limit=1`);
        if (res.ok) {
          const data = await res.json();
          if (!cancelled && data.tracks?.length > 0) {
            await setTrack(data.tracks[0], false);
            return;
          }
        }
      } catch {
        // Fallback cleanly to bundled offline catalog.json below
      }

      try {
        const res = await fetch('/music/catalog.json');
        if (res.ok) {
          const data = await res.json();
          if (!cancelled && data.tracks?.length > 0) {
            await setTrack(data.tracks[0], false);
            return;
          }
        }
      } catch {
        // Fallback to Audius trending below
      }

      try {
        const res = await fetch(`${API_BASE_URL}/api/full/trending?limit=1`);
        if (res.ok) {
          const data = await res.json();
          if (!cancelled && data.tracks?.length > 0) {
            await setTrack(data.tracks[0], false);
            return;
          }
        }
      } catch {
        // Fallback to catalog search below
      }

      try {
        const res = await fetch(`${API_BASE_URL}/api/search?q=queen&limit=1`);
        if (res.ok) {
          const data = await res.json();
          if (!cancelled && data.tracks?.length > 0) {
            await setTrack(data.tracks[0], false);
          }
        }
      } catch (e) {
        console.warn('[App] Initial track load skipped:', e);
      }
    };

    void loadInitialTrack();
    return () => {
      cancelled = true;
    };
  }, [currentTrack, setTrack]);

  // Scroll main feed smoothly back to top on route navigation
  useEffect(() => {
    if (mainScrollRef.current) {
      mainScrollRef.current.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [activeView, phoenixTab, selectedPlaylistId, selectedArtistName, selectedAlbumName, selectedGenreName]);

  // Global drag-and-drop overlay & multi-file local audio import
  const handleDragEnter = (e: React.DragEvent<HTMLDivElement>) => {
    if (e.dataTransfer.types.includes('Files')) {
      e.preventDefault();
      dragDepthRef.current += 1;
      setIsGlobalDragging(true);
    }
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    if (e.dataTransfer.types.includes('Files')) {
      e.preventDefault();
    }
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    if (e.dataTransfer.types.includes('Files')) {
      dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
      if (dragDepthRef.current === 0) {
        setIsGlobalDragging(false);
      }
    }
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    dragDepthRef.current = 0;
    setIsGlobalDragging(false);
    if (!e.dataTransfer.files || e.dataTransfer.files.length === 0) return;
    const hasAudio = Array.from(e.dataTransfer.files).some(
      (f) => /\.(mp3|wav|flac|m4a|ogg|aac|opus|webm)$/i.test(f.name) || f.type.startsWith('audio/')
    );
    if (!hasAudio) return;

    e.preventDefault();
    const { imported } = await importLocalFilesWithOptions(e.dataTransfer.files, null);
    if (imported.length > 0) {
      await setTrack(imported[0], true, true);
      if (imported.length > 1) {
        addMultipleToQueue(imported.slice(1));
      }
    }
  };

  const normalizedView =
    activeView === 'stage'
      ? 'home'
      : activeView === 'mixer'
        ? 'explore'
        : activeView === 'gallery'
          ? 'library'
          : activeView;

  return (
    <MotionConfig reducedMotion="user">
      <div
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={(e) => void handleDrop(e)}
        className="relative w-screen h-screen overflow-hidden bg-black text-zinc-100 flex flex-col md:flex-row"
      >
        {/* 1. Dynamic Blurred Cover Art / WebGL Aurora / AMOLED Black Backdrop */}
        <ArtworkBackdrop />

        {/* 2. Collapsible Desktop Navigation Rail */}
        <Sidebar />

        {/* 3. Main Content Column */}
        <div className="flex-1 flex flex-col min-w-0 min-h-0 relative z-10">
          <PhoenixHeader />

          {/* Offline Connectivity Mode Banner */}
          <AnimatePresence>
            {!isOnline && (
              <motion.div
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                className="mx-3 sm:mx-6 mt-2 px-4 py-2 rounded-2xl bg-amber-500/15 border border-amber-400/35 backdrop-blur-xl flex flex-wrap items-center justify-between gap-2 text-xs text-amber-100 z-30"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <WifiOff className="w-4 h-4 text-amber-300 shrink-0" />
                  <span className="truncate font-medium">
                    Offline Mode — Playing Downloaded &amp; Local Music
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setLibraryTab('downloaded');
                    setActiveView('library');
                  }}
                  className="px-2.5 py-1 rounded-full bg-amber-500/25 hover:bg-amber-500/35 border border-amber-400/40 text-amber-100 text-[11px] font-semibold shrink-0"
                >
                  Open Downloads
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Gaana-style Non-Blocking Music Language Onboarding */}
          <AnimatePresence>
            {!hasPickedLanguages && (
              <motion.div
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                className="mx-3 sm:mx-6 mt-2 px-4 py-3 rounded-2xl glass border border-white/15 flex flex-wrap items-center justify-between gap-3 text-xs z-30"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 font-display font-bold text-white">
                    <Languages className="w-4 h-4 text-[#fa405e]" />
                    Pick Your Music Languages:
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {ONBOARDING_LANGUAGES.map((lang) => {
                      const active = preferredLanguages.includes(lang.id);
                      return (
                        <button
                          key={lang.id}
                          type="button"
                          onClick={() => togglePreferredLanguage(lang.id)}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-medium transition-all border ${
                            active
                              ? 'bg-gradient-to-r from-[#fa405e] to-[#8b5cf6] border-transparent text-white font-semibold'
                              : 'bg-white/[0.06] border-white/10 text-zinc-300 hover:bg-white/12'
                          }`}
                        >
                          {lang.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={dismissLanguageOnboarding}
                  className="px-3 py-1.5 rounded-full bg-white text-zinc-950 font-bold text-[11px] hover:scale-105 transition-transform shrink-0"
                >
                  Save &amp; Personalize
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Provider / Playback Error Banner */}
          <AnimatePresence>
            {playbackError && (
              <motion.div
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="mx-3 sm:mx-6 mt-2 px-4 py-2.5 rounded-2xl bg-rose-500/15 border border-rose-500/40 backdrop-blur-xl flex flex-wrap items-center justify-between gap-2 text-xs text-rose-100 z-30"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span className="truncate">{playbackError}</span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {playbackError.toLowerCase().includes('apple') && (
                    <button
                      type="button"
                      onClick={() => {
                        clearPlaybackError();
                        setProviderSettingsOpen(true);
                      }}
                      className="px-2.5 py-1 rounded-full bg-[#fa405e] text-white text-[11px] font-bold"
                    >
                      Provider Settings
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={clearPlaybackError}
                    className="p-1 rounded-full hover:bg-white/10 text-rose-200"
                    aria-label="Dismiss error"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <main
            id="nimbus-main-scroll"
            ref={mainScrollRef}
            className="flex-1 overflow-y-auto min-h-0 overscroll-contain pb-24"
          >
            <AnimatePresence mode="wait">
              <motion.div
                key={`${normalizedView}-${phoenixTab}-${selectedPlaylistId || ''}-${selectedArtistName || ''}-${selectedAlbumName || ''}-${selectedGenreName || ''}`}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -5 }}
                transition={{ duration: 0.18 }}
                className="min-h-full"
              >
                {normalizedView === 'home' && phoenixTab === 'mansion' && <MansionView />}
                {normalizedView === 'home' && phoenixTab === 'tracks' && <TracksTabView />}
                {normalizedView === 'home' && phoenixTab === 'albums' && <AlbumsTabView />}
                {normalizedView === 'home' && phoenixTab === 'artists' && <ArtistsTabView />}
                {normalizedView === 'home' && phoenixTab === 'genres' && <GenresTabView />}
                {normalizedView === 'home' && phoenixTab === 'playlists' && <PlaylistsTabView />}
                {normalizedView === 'home' && phoenixTab === 'discover' && <ExploreView />}
                {normalizedView === 'explore' && <ExploreView />}
                {normalizedView === 'library' && <LibraryView />}
                {normalizedView === 'playlist' && <PlaylistView />}
                {normalizedView === 'artist' && <ArtistView />}
              </motion.div>
            </AnimatePresence>
          </main>
        </div>

        {/* 4. Compliant Floating YouTube Stage + Persistent Phoenix Mini-Player */}
        {showYtMiniSlot && (
          <div className="fixed right-3 sm:right-6 bottom-20 md:bottom-24 z-[55] w-52 sm:w-64 rounded-2xl overflow-hidden bg-zinc-950/95 border border-white/15 shadow-2xl">
            <div className="px-2.5 py-1 flex items-center justify-between bg-black/70 border-b border-white/10 text-[10px] font-mono text-zinc-300">
              <span>YouTube Official</span>
              <button
                type="button"
                onClick={() => setNowPlayingOpen(true)}
                className="p-0.5 rounded hover:bg-white/10 text-white"
                title="Expand YouTube Video Stage"
              >
                <Maximize2 className="w-3 h-3" />
              </button>
            </div>
            <div
              id="nimbus-yt-mini-slot"
              ref={ytMiniSlotRef}
              className="w-full aspect-video bg-black"
            />
          </div>
        )}
        <MiniPlayer />

        {/* 5. Full-Screen Sky & Classic Now Playing Overlay */}
        <NowPlayingView />

        {/* 6. Desktop & Mobile Slide-Over AI Match / Up Next Drawer */}
        <RightDrawer />

        {/* 7. Phoenix & Nimbus Overlays, Tools & Settings */}
        <GlobalDropOverlay visible={isGlobalDragging} />
        <TrackContextMenu />
        <GlassHoldSheet />
        <RingtoneModal />
        <SongEditModal />
        <PhoenixVisualizerModal />
        <AddPlaylistModal />
        <SettingsModal />
        <GlassToast />
        <AddMusicModal />
        <ProviderSettingsModal />
        <AudioDnaModal />
        <SearchModal />
        <EqualizerModal />
        <AuraModal />
        <AboutModal />
      </div>
    </MotionConfig>
  );
};

export default App;
