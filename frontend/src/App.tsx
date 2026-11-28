import React, { useEffect, useRef, useState } from 'react';
import { MotionConfig, AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, X } from 'lucide-react';
import { usePlayerStore } from './store/usePlayerStore';
import { API_BASE_URL } from './lib/config';
import { FluidShader } from './components/FluidShader';
import { Sidebar } from './components/Sidebar';
import { TopHeader } from './components/TopHeader';
import { MobileNav } from './components/MobileNav';
import { HomeView } from './components/HomeView';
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

export const App: React.FC = () => {
  const {
    currentTrack,
    setTrack,
    activeView,
    selectedPlaylistId,
    selectedArtistName,
    isUnlocked,
    unlockAudio,
    initPlaybackBridge,
    importLocalFilesWithOptions,
    addMultipleToQueue,
    playbackError,
    clearPlaybackError,
    setProviderSettingsOpen,
  } = usePlayerStore();

  const mainScrollRef = useRef<HTMLDivElement>(null);
  const [isGlobalDragging, setIsGlobalDragging] = useState(false);
  const dragDepthRef = useRef(0);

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
  }, [activeView, selectedPlaylistId, selectedArtistName]);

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
        className="relative w-screen h-screen overflow-hidden bg-[#08080a] text-zinc-100 flex flex-col md:flex-row"
      >
        {/* 1. Living WebGL Fluid Aurora Background */}
        <FluidShader />

        {/* 2. YouTube Music Collapsible Desktop Sidebar */}
        <Sidebar />

        {/* 3. Main Content Column */}
        <div className="flex-1 flex flex-col min-w-0 min-h-0 relative z-10">
          <TopHeader />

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
            className="flex-1 overflow-y-auto min-h-0 overscroll-contain pb-36 md:pb-24"
          >
            <AnimatePresence mode="wait">
              <motion.div
                key={`${normalizedView}-${selectedPlaylistId || ''}-${selectedArtistName || ''}`}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2 }}
                className="min-h-full"
              >
                {normalizedView === 'home' && <HomeView />}
                {normalizedView === 'explore' && <ExploreView />}
                {normalizedView === 'library' && <LibraryView />}
                {normalizedView === 'playlist' && <PlaylistView />}
                {normalizedView === 'artist' && <ArtistView />}
              </motion.div>
            </AnimatePresence>
          </main>
        </div>

        {/* 4. Mobile Bottom Navigation + Persistent Mini-Player */}
        <MobileNav />
        <MiniPlayer />

        {/* 5. Full-Screen Split-Screen Now Playing Overlay */}
        <NowPlayingView />

        {/* 6. Desktop & Mobile Slide-Over AI Match / Up Next Drawer */}
        <RightDrawer />

        {/* 7. Global Floating Context Menu, Drop Overlay & Studio Modals */}
        <GlobalDropOverlay visible={isGlobalDragging} />
        <TrackContextMenu />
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
