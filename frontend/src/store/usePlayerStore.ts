import { create } from 'zustand';
import { Capacitor } from '@capacitor/core';
import {
  CrossfadeDuration,
  EqPresetId,
  FontWeightMode,
  LibraryTab,
  PlayHistoryItem,
  PlaybackSpeed,
  Playlist,
  RepeatMode,
  RightDrawerTab,
  ShuffleMode,
  NowPlayingMode,
  NowPlayingTab,
  SleepTimerMode,
  Track,
  ViewMode,
} from '../types';
import { audioEngine } from '../audio/audioEngine';
import { synthEngine } from '../audio/synthEngine';
import { unifiedPlaybackController } from '../audio/UnifiedPlaybackController';
import {
  appleMusicService,
  AppleMusicClientState,
  AppleMusicNative,
  NimbusAudioNative,
} from '../audio/appleMusicService';
import { API_BASE_URL, resolveApiUrl } from '../lib/config';
import {
  buildLibraryExportJson,
  deleteLocalAudioAssets,
  hydrateLocalTrackAssets,
  importAndExtractLocalAudioFile,
  isDuplicateLocalFile,
  loadCrossfade,
  loadEqSettings,
  loadFollowedArtists,
  loadLikedTracks,
  loadLocalAudioUrl,
  loadLocalTracks,
  loadNormalization,
  loadPlaybackSpeed,
  loadPlayHistory,
  loadPlaylists,
  parseLibraryImportJson,
  saveCrossfade,
  saveEqSettings,
  saveFollowedArtists,
  saveLikedTracks,
  saveLocalTracks,
  saveNormalization,
  savePlaybackSpeed,
  savePlayHistory,
  savePlaylists,
} from '../utils/libraryStorage';
import {
  cacheTrackOffline,
  loadOfflineTracks,
  removeOfflineTrack,
} from '../utils/offlineCache';

export const EQ_PRESETS: Record<Exclude<EqPresetId, 'custom'>, { label: string; bands: number[] }> = {
  flat: { label: 'Flat', bands: [0, 0, 0, 0, 0] },
  bass_boost: { label: 'Bass Boost', bands: [6, 4, 0, -1, 1] },
  vocal: { label: 'Vocal', bands: [-3, -1, 4, 5, 2] },
  lofi: { label: 'Lo-Fi', bands: [3, 2, -2, -5, -7] },
  electronic: { label: 'Electronic', bands: [5, 2, -2, 3, 5] },
  late_night: { label: 'Late Night', bands: [2, 1, 0, -2, -4] },
};

const initialEq = loadEqSettings();
const initialNorm = loadNormalization();
const initialSpeed = loadPlaybackSpeed();
audioEngine.setEqBands(initialEq.bands);
audioEngine.setNormalization(initialNorm);
audioEngine.setPlaybackRate(initialSpeed);

export interface ContextMenuState {
  track: Track;
  x: number;
  y: number;
  playlistId?: string;
}

interface PlayerStore {
  currentTrack: Track | null;
  queue: Track[];
  history: Track[];
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  isMuted: boolean;
  isUnlocked: boolean;
  isSynthesizing: boolean;
  skipDirection: 1 | -1;

  // Layout & Navigation
  activeView: ViewMode;
  sidebarCollapsed: boolean;
  libraryTab: LibraryTab;
  selectedPlaylistId: string | null;
  selectedArtistName: string | null;
  selectedMixData: { title: string; subtitle: string; tracks: Track[] } | null;
  fontWeight: FontWeightMode;

  // Now Playing & Desktop Info Rail
  isNowPlayingOpen: boolean;
  nowPlayingMode: NowPlayingMode;
  nowPlayingTab: NowPlayingTab;
  isDesktopInfoRailOpen: boolean;

  // Playback Modes & Audio Polish
  shuffle: boolean;
  shuffleMode: ShuffleMode;
  smartCounter: number;
  repeatMode: RepeatMode;
  autoPlayRadio: boolean;
  sleepTimerMode: SleepTimerMode;
  sleepTimerEndsAt: number | null;
  crossfadeSeconds: CrossfadeDuration;
  volumeNormalization: boolean;
  playbackSpeed: PlaybackSpeed;

  // EQ
  eqPreset: EqPresetId;
  eqBands: number[];

  // Library, Offline, & History
  likedTracks: Track[];
  playlists: Playlist[];
  playHistory: PlayHistoryItem[];
  localTracks: Track[];
  offlineTracks: Track[];
  downloadingIds: Record<string, boolean>;
  followedArtists: string[];

  // Modals & Menus
  isSearchOpen: boolean;
  isAddMusicOpen: boolean;
  isProviderSettingsOpen: boolean;
  isAboutOpen: boolean;
  isRightDrawerOpen: boolean;
  rightDrawerTab: RightDrawerTab;
  isRecommendationOpen: boolean;
  isQueueOpen: boolean;
  isLibraryOpen: boolean;
  isEqOpen: boolean;
  isLyricsOpen: boolean;
  isMixerOpen: boolean;
  isAuraOpen: boolean;
  audioDnaTrack: Track | null;
  contextMenu: ContextMenuState | null;
  playbackError: string | null;
  importProgress: {
    active: boolean;
    current: number;
    total: number;
    fileName: string;
    skippedDuplicates: number;
    errors: number;
  } | null;
  appleMusicState: AppleMusicClientState;

  recommendations: Track[];
  isLoadingRecs: boolean;

  // Core Audio & Provider Bridge Actions
  initPlaybackBridge: () => () => void;
  refreshProviderStatus: () => Promise<void>;
  connectAppleMusic: () => Promise<boolean>;
  disconnectAppleMusic: () => Promise<void>;
  hydrateLocalLibrary: () => Promise<void>;
  clearPlaybackError: () => void;
  setPlaybackError: (msg: string | null) => void;
  unlockAudio: () => Promise<boolean>;
  setTrack: (track: Track, autoPlay?: boolean, forceRestart?: boolean, direction?: 1 | -1) => Promise<void>;
  togglePlay: () => Promise<void>;
  play: (forceRestart?: boolean) => Promise<void>;
  pause: () => void;
  next: (isAutoEnded?: boolean) => Promise<void>;
  prev: () => Promise<void>;
  seek: (seconds: number) => void;
  setVolume: (vol: number) => void;
  toggleMute: () => void;
  syncCurrentTime: (time: number, dur: number) => void;
  syncMediaSession: () => void;

  // Queue & Modes
  addToQueue: (track: Track) => void;
  playNextInQueue: (track: Track) => void;
  addMultipleToQueue: (tracks: Track[]) => void;
  removeFromQueue: (index: number) => void;
  moveQueueItem: (fromIndex: number, toIndex: number) => void;
  clearQueue: () => void;
  toggleShuffle: () => void;
  cycleShuffleMode: () => void;
  cycleRepeatMode: () => void;
  toggleAutoPlayRadio: () => void;
  setSleepTimer: (mode: SleepTimerMode) => void;
  startSongRadio: (seedTrack: Track) => Promise<void>;

  // EQ & Audio Polish
  setEqPreset: (preset: EqPresetId) => void;
  setEqBand: (index: number, gainDb: number) => void;
  setCrossfade: (seconds: CrossfadeDuration) => void;
  setVolumeNormalization: (enabled: boolean) => void;
  setPlaybackSpeed: (speed: PlaybackSpeed) => void;

  // Library, Offline, Playlists & Artists
  toggleLike: (track?: Track | null) => void;
  createPlaylist: (name: string, initialTrack?: Track, description?: string) => Playlist | null;
  renamePlaylist: (id: string, name: string) => void;
  updatePlaylistDetails: (id: string, name: string, description?: string, customCover?: string | null) => void;
  deletePlaylist: (id: string) => void;
  addTrackToPlaylist: (playlistId: string, track: Track) => void;
  removeTrackFromPlaylist: (playlistId: string, trackId: string) => void;
  reorderPlaylistTracks: (playlistId: string, fromIndex: number, toIndex: number) => void;
  importLocalFiles: (files: FileList | File[]) => Promise<Track[]>;
  importLocalFilesWithOptions: (
    files: FileList | File[],
    targetPlaylistId?: string | null
  ) => Promise<{ imported: Track[]; skippedDuplicates: number; errors: number }>;
  importNativeLocalTracks: (
    items: Array<{
      name: string;
      uri: string;
      size: number;
      mimeType?: string;
      title?: string;
      artist?: string;
      album?: string;
      durationMs?: number;
    }>,
    targetPlaylistId?: string | null
  ) => Promise<{ imported: Track[]; skippedDuplicates: number; errors: number }>;
  updateLocalTrackMetadata: (
    trackId: string,
    patch: { name?: string; artists?: string; album?: string }
  ) => void;
  removeLocalTrack: (trackId: string) => Promise<void>;
  exportLibrary: () => string;
  importLibrary: (rawJson: string) => boolean;
  downloadTrackOffline: (track: Track) => Promise<boolean>;
  removeOfflineDownload: (trackId: string) => Promise<void>;
  toggleFollowArtist: (artistName: string) => void;

  // UI & Navigation
  toggleFontWeight: () => void;
  toggleSidebar: () => void;
  setActiveView: (view: ViewMode) => void;
  setLibraryTab: (tab: LibraryTab) => void;
  openFullSongs: () => void;
  openPlaylist: (playlistId: string) => void;
  openVirtualMix: (mix: { title: string; subtitle: string; tracks: Track[] }) => void;
  openArtist: (artistName: string) => void;
  setNowPlayingOpen: (open: boolean) => void;
  setNowPlayingMode: (mode: NowPlayingMode) => void;
  setNowPlayingTab: (tab: NowPlayingTab) => void;
  toggleDesktopInfoRail: () => void;
  openAudioDna: (track: Track | null) => void;
  openContextMenu: (menu: ContextMenuState) => void;
  closeContextMenu: () => void;

  setSearchOpen: (open: boolean) => void;
  setAddMusicOpen: (open: boolean) => void;
  setProviderSettingsOpen: (open: boolean) => void;
  setAboutOpen: (open: boolean) => void;
  setRecommendationOpen: (open: boolean) => void;
  setQueueOpen: (open: boolean) => void;
  setRightDrawer: (open: boolean, tab?: RightDrawerTab) => void;
  setRightDrawerTab: (tab: RightDrawerTab) => void;
  setLibraryOpen: (open: boolean) => void;
  setEqOpen: (open: boolean) => void;
  setLyricsOpen: (open: boolean) => void;
  setMixerOpen: (open: boolean) => void;
  setAuraOpen: (open: boolean) => void;
  fetchRecommendations: (trackId: string, k?: number) => Promise<void>;
}

const closeModals = {
  isSearchOpen: false,
  isAddMusicOpen: false,
  isProviderSettingsOpen: false,
  isAboutOpen: false,
  isEqOpen: false,
  isAuraOpen: false,
  audioDnaTrack: null,
  contextMenu: null,
};

function normalizeTrackFields(track: Track): Track {
  const art = track.artworkUrl ?? track.artwork;
  const isBuiltin =
    track.provider === 'nimbus_builtin' ||
    track.source === 'nimbus_builtin' ||
    String(track.id || '').startsWith('nimbus_') ||
    Boolean(track.audio_source?.startsWith('/music/'));
  const isCommercial =
    track.provider === 'commercial_online' ||
    track.source === 'commercial_online' ||
    String(track.id || '').startsWith('7d_');
  return {
    ...track,
    name: track.name || track.title || 'Untitled Track',
    title: track.title || track.name || 'Untitled Track',
    artists: track.artists || track.artist || 'Unknown Artist',
    artist: track.artist || track.artists || 'Unknown Artist',
    artworkUrl: resolveApiUrl(art) || undefined,
    artwork: resolveApiUrl(art) || undefined,
    stream_url: track.stream_url || (isBuiltin ? track.audio_source : undefined),
    source: track.source || (isBuiltin ? 'nimbus_builtin' : isCommercial ? 'commercial_online' : undefined),
    is_full_track: track.is_full_track ?? (isBuiltin || isCommercial),
    duration_ms:
      track.duration_ms ||
      (typeof track.duration === 'number' && track.duration > 0 ? Math.round(track.duration * 1000) : 0),
  };
}

export const usePlayerStore = create<PlayerStore>((set, get) => ({
  currentTrack: null,
  queue: [],
  history: [],
  isPlaying: false,
  currentTime: 0,
  duration: 30,
  volume: 0.85,
  isMuted: false,
  isUnlocked: false,
  isSynthesizing: false,
  skipDirection: 1,

  activeView: 'home',
  sidebarCollapsed: false,
  libraryTab: 'playlists',
  selectedPlaylistId: null,
  selectedArtistName: null,
  selectedMixData: null,
  fontWeight: 'bold',

  isNowPlayingOpen: false,
  nowPlayingMode: 'vinyl',
  nowPlayingTab: 'up_next',
  isDesktopInfoRailOpen: false,

  shuffle: false,
  shuffleMode: 'off',
  smartCounter: 0,
  repeatMode: 'off',
  autoPlayRadio: true,
  sleepTimerMode: 'off',
  sleepTimerEndsAt: null,
  crossfadeSeconds: loadCrossfade(),
  volumeNormalization: initialNorm,
  playbackSpeed: initialSpeed,

  eqPreset: initialEq.preset,
  eqBands: initialEq.bands,

  likedTracks: loadLikedTracks(),
  playlists: loadPlaylists(),
  playHistory: loadPlayHistory(),
  localTracks: loadLocalTracks(),
  offlineTracks: loadOfflineTracks(),
  downloadingIds: {},
  followedArtists: loadFollowedArtists(),

  isSearchOpen: false,
  isAddMusicOpen: false,
  isProviderSettingsOpen: false,
  isAboutOpen: false,
  isRightDrawerOpen: false,
  rightDrawerTab: 'both',
  isRecommendationOpen: false,
  isQueueOpen: false,
  isLibraryOpen: false,
  isEqOpen: false,
  isLyricsOpen: false,
  isMixerOpen: false,
  isAuraOpen: false,
  audioDnaTrack: null,
  contextMenu: null,
  playbackError: null,
  importProgress: null,
  appleMusicState: {
    configured: false,
    authorized: false,
    hasSubscription: false,
    storefront: 'us',
    isAuthorizing: false,
    nativeBridgeAvailable: false,
    error: null,
    setupSteps: [],
    missing: [],
  },

  recommendations: [],
  isLoadingRecs: false,

  initPlaybackBridge: () => {
    unifiedPlaybackController.setCallbacks({
      onTimeUpdate: (time, dur) => {
        get().syncCurrentTime(time, dur);
      },
      onEnded: () => {
        void get().next(true);
      },
      onError: (msg) => {
        set({ isPlaying: false, isSynthesizing: false, playbackError: msg });
      },
    });

    void get().hydrateLocalLibrary();
    void get().refreshProviderStatus();

    let cleanupNative: (() => Promise<void>) | null = null;
    if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android') {
      void NimbusAudioNative.addListener('mediaAction', ({ action }) => {
        if (action === 'play') void get().play();
        else if (action === 'pause') get().pause();
        else if (action === 'next') void get().next(false);
        else if (action === 'previous') void get().prev();
        else if (action === 'stop') get().pause();
      })
        .then((handle) => {
          cleanupNative = handle.remove;
        })
        .catch(() => {});
    }

    return () => {
      if (cleanupNative) void cleanupNative();
    };
  },

  refreshProviderStatus: async () => {
    const status = await appleMusicService.fetchProvidersStatus();
    let nativeBridgeAvailable = false;
    if (appleMusicService.isNativeAndroid()) {
      const check = await AppleMusicNative.isAvailable().catch(() => ({
        available: false,
      }));
      nativeBridgeAvailable = Boolean(check.available);
    }

    const mk = appleMusicService.getInstance();
    set((s) => ({
      appleMusicState: {
        ...s.appleMusicState,
        configured: Boolean(status?.apple_music?.configured),
        missing: status?.apple_music?.missing || [],
        setupSteps: status?.apple_music?.setup_steps || [],
        error: status?.apple_music?.error || null,
        authorized: mk ? Boolean(mk.isAuthorized) : s.appleMusicState.authorized,
        storefront: mk?.storefrontId ? mk.storefrontId.toLowerCase() : s.appleMusicState.storefront,
        hasSubscription: mk ? Boolean(mk.isAuthorized) : s.appleMusicState.hasSubscription,
        nativeBridgeAvailable,
      },
    }));
  },

  connectAppleMusic: async () => {
    set((s) => ({
      appleMusicState: { ...s.appleMusicState, isAuthorizing: true, error: null },
    }));
    try {
      const auth = await appleMusicService.authorize();
      set((s) => ({
        appleMusicState: {
          ...s.appleMusicState,
          authorized: auth.authorized,
          storefront: auth.storefront || 'us',
          hasSubscription: auth.hasSubscription,
          isAuthorizing: false,
          error: null,
        },
      }));
      return auth.authorized;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Apple Music authorization failed.';
      set((s) => ({
        appleMusicState: {
          ...s.appleMusicState,
          isAuthorizing: false,
          error: msg,
        },
      }));
      return false;
    }
  },

  disconnectAppleMusic: async () => {
    const { currentTrack, pause } = get();
    if (currentTrack?.source === 'apple_music' || currentTrack?.id?.startsWith('apple_')) {
      pause();
    }
    await appleMusicService.unauthorize();
    set((s) => ({
      appleMusicState: {
        ...s.appleMusicState,
        authorized: false,
        hasSubscription: false,
        error: null,
      },
    }));
  },

  hydrateLocalLibrary: async () => {
    const current = get().localTracks;
    if (current.length === 0) return;
    const hydrated = await hydrateLocalTrackAssets(current);
    set({ localTracks: hydrated });
  },

  clearPlaybackError: () => set({ playbackError: null }),
  setPlaybackError: (msg: string | null) => set({ playbackError: msg }),

  unlockAudio: async () => {
    const success = await audioEngine.unlock();
    if (success) {
      audioEngine.setEqBands(get().eqBands);
      audioEngine.setNormalization(get().volumeNormalization);
      audioEngine.setPlaybackRate(get().playbackSpeed);
      audioEngine.setVolume(get().isMuted ? 0 : get().volume);
      set({ isUnlocked: true });
    }
    return success;
  },

  syncMediaSession: () => {
    const { currentTrack, isPlaying } = get();
    if (!currentTrack) return;
    audioEngine.updateMediaSession(currentTrack, isPlaying, {
      onNext: () => { void get().next(false); },
      onPrev: () => { void get().prev(); },
      onPlay: () => { void get().play(); },
      onPause: () => { get().pause(); },
      onSeek: (time) => { get().seek(time); },
    });

    if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android') {
      void NimbusAudioNative.updatePlaybackNotification({
        title: currentTrack.name || currentTrack.title || 'Nimbus',
        artist: currentTrack.artists || currentTrack.artist || 'Nimbus',
        album: currentTrack.album || '',
        isPlaying,
      }).catch(() => {});
    }
  },

  setTrack: async (
    track: Track,
    autoPlay: boolean = true,
    forceRestart: boolean = false,
    direction: 1 | -1 = 1
  ) => {
    const { currentTrack, history, playHistory } = get();
    if (currentTrack && currentTrack.id !== track.id) {
      set({ history: [currentTrack, ...history.slice(0, 30)] });
    }

    let resolvedTrack = normalizeTrackFields(track);
    if (resolvedTrack.isLocal && !resolvedTrack.stream_url && !resolvedTrack.localUrl) {
      const restoredUrl = await loadLocalAudioUrl(resolvedTrack.id);
      if (restoredUrl) {
        resolvedTrack.localUrl = restoredUrl;
      }
    }

    if (autoPlay) {
      const updatedLog = [{ track: resolvedTrack, playedAt: Date.now() }, ...playHistory].slice(0, 200);
      savePlayHistory(updatedLog);
      set({ playHistory: updatedLog });
    }

    const initialDuration = resolvedTrack.is_live
      ? 0
      : typeof resolvedTrack.duration === 'number' && resolvedTrack.duration > 0
        ? resolvedTrack.duration
        : resolvedTrack.duration_ms > 0 &&
            (resolvedTrack.is_full_track || resolvedTrack.isLocal || resolvedTrack.stream_url)
          ? resolvedTrack.duration_ms / 1000
          : 30;

    set({
      currentTrack: resolvedTrack,
      currentTime: 0,
      duration: initialDuration,
      isPlaying: false,
      skipDirection: direction,
    });

    const isCatalogTrack =
      !resolvedTrack.isLocal &&
      !resolvedTrack.is_live &&
      !resolvedTrack.stream_url &&
      !resolvedTrack.audio_source &&
      resolvedTrack.source !== 'audius' &&
      resolvedTrack.source !== 'local' &&
      resolvedTrack.source !== 'radio' &&
      resolvedTrack.source !== 'archive' &&
      resolvedTrack.source !== 'apple_music' &&
      resolvedTrack.source !== 'nimbus_builtin' &&
      resolvedTrack.source !== 'commercial_online' &&
      resolvedTrack.provider !== 'nimbus_builtin' &&
      resolvedTrack.provider !== 'commercial_online' &&
      !resolvedTrack.id.startsWith('audius_') &&
      !resolvedTrack.id.startsWith('local') &&
      !resolvedTrack.id.startsWith('radio_') &&
      !resolvedTrack.id.startsWith('archive_') &&
      !resolvedTrack.id.startsWith('apple_') &&
      !resolvedTrack.id.startsWith('nimbus_') &&
      !resolvedTrack.id.startsWith('7d_');

    if (isCatalogTrack && (!resolvedTrack.artworkUrl || resolvedTrack.previewUrl === undefined)) {
      try {
        const res = await fetch(`${API_BASE_URL}/api/preview/${resolvedTrack.id}`);
        if (res.ok) {
          const previewData = await res.json();
          resolvedTrack = {
            ...resolvedTrack,
            artworkUrl: previewData.artworkUrl || resolvedTrack.artworkUrl,
            previewUrl: previewData.previewUrl,
            trackViewUrl: previewData.trackViewUrl,
          };
          if (get().currentTrack?.id === resolvedTrack.id) {
            set({ currentTrack: resolvedTrack });
          }
        }
      } catch (e) {
        console.warn('Error fetching preview for track:', e);
      }
    }

    if (
      !resolvedTrack.isLocal &&
      resolvedTrack.source !== 'local' &&
      resolvedTrack.source !== 'apple_music' &&
      !resolvedTrack.id.startsWith('apple_')
    ) {
      void get().fetchRecommendations(resolvedTrack.id, 10);
    } else {
      set({ recommendations: [] });
    }

    get().syncMediaSession();

    if (autoPlay) {
      await get().play(forceRestart);
    }
  },

  play: async (forceRestart: boolean = false) => {
    const { currentTrack, isUnlocked, unlockAudio, crossfadeSeconds } = get();
    if (!currentTrack) return;

    set({ playbackError: null });

    if (!isUnlocked) {
      await unlockAudio();
    }

    try {
      const result = await unifiedPlaybackController.play(currentTrack, {
        crossfadeSeconds,
        forceRestart,
      });

      if (currentTrack.isLocal && !currentTrack.localUrl) {
        const url = await loadLocalAudioUrl(currentTrack.id);
        if (url) {
          set({ currentTrack: { ...currentTrack, localUrl: url } });
        }
      }

      set({
        isPlaying: true,
        isSynthesizing: result.usingSynth,
        duration: result.usingSynth ? 30 : get().duration,
        playbackError: null,
      });
      get().syncMediaSession();
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Playback failed for this track.';
      set({ isPlaying: false, isSynthesizing: false, playbackError: message });
    }
  },

  pause: () => {
    void unifiedPlaybackController.pause();
    set({ isPlaying: false, isSynthesizing: false });
    get().syncMediaSession();
  },

  togglePlay: async () => {
    const { isPlaying, currentTrack, play, pause } = get();
    if (!currentTrack) return;
    if (isPlaying) {
      pause();
    } else {
      await play();
    }
  },

  next: async (isAutoEnded: boolean = false) => {
    const {
      queue,
      recommendations,
      currentTrack,
      shuffle,
      shuffleMode,
      smartCounter,
      repeatMode,
      autoPlayRadio,
      setTrack,
      play,
      seek,
      pause,
    } = get();

    if (isAutoEnded && get().sleepTimerMode === 'end_of_track') {
      pause();
      audioEngine.resetSleepFade();
      set({ sleepTimerMode: 'off', sleepTimerEndsAt: null });
      return;
    }

    if (isAutoEnded && repeatMode === 'one' && currentTrack) {
      seek(0);
      await play(true);
      return;
    }

    // Smart Shuffle: inject a freshly fetched recommended track every 3 songs
    if (shuffleMode === 'smart' && currentTrack && (smartCounter + 1) % 3 === 0) {
      let smartPool = recommendations;
      if (smartPool.length === 0 && !currentTrack.id.startsWith('local')) {
        try {
          const g = currentTrack.genre ? `?genre=${encodeURIComponent(currentTrack.genre)}&limit=10` : '?limit=10';
          const res = await fetch(`${API_BASE_URL}/api/radio/${encodeURIComponent(currentTrack.id)}${g}`);
          if (res.ok) {
            const data = await res.json();
            smartPool = data.tracks || [];
          }
        } catch {
          // Ignore transient failure
        }
      }

      if (smartPool.length > 0) {
        const idx = Math.floor(Math.random() * smartPool.length);
        const recTrack: Track = { ...smartPool[idx], isRecommended: true };
        set({
          smartCounter: 0,
          recommendations: smartPool.filter((_, i) => i !== idx),
        });
        await setTrack(recTrack, true, true, 1);
        return;
      }
    }

    if (queue.length > 0) {
      const idx = shuffle ? Math.floor(Math.random() * queue.length) : 0;
      const nextTrack = queue[idx];
      const nextQueue = queue.filter((_, i) => i !== idx);
      if (repeatMode === 'all' && currentTrack) {
        nextQueue.push(currentTrack);
      }
      set({ queue: nextQueue, smartCounter: smartCounter + 1 });
      await setTrack(nextTrack, true, true, 1);
      return;
    }

    if (autoPlayRadio) {
      let recs = recommendations;
      if (recs.length === 0 && currentTrack && !currentTrack.isLocal) {
        await get().fetchRecommendations(currentTrack.id, 10);
        recs = get().recommendations;
      }

      if (recs.length > 0) {
        const idx = shuffle ? Math.floor(Math.random() * recs.length) : 0;
        const nextRec: Track = {
          ...recs[idx],
          isRecommended: shuffleMode === 'smart' ? true : recs[idx].isRecommended,
        };
        set({
          recommendations: recs.filter((_, i) => i !== idx),
          smartCounter: smartCounter + 1,
        });
        await setTrack(nextRec, true, true, 1);
        return;
      }
    }

    if (repeatMode === 'all' && currentTrack) {
      seek(0);
      await play(true);
      return;
    }

    pause();
  },

  prev: async () => {
    const { history, currentTime, setTrack, seek } = get();
    if (currentTime > 3) {
      seek(0);
      return;
    }
    if (history.length > 0) {
      const [prevTrack, ...rest] = history;
      set({ history: rest });
      await setTrack(prevTrack, true, true, -1);
    } else {
      seek(0);
    }
  },

  seek: (seconds: number) => {
    const { duration, currentTrack } = get();
    if (currentTrack?.is_live || currentTrack?.source === 'radio') return;
    const clamped = Math.max(0, Math.min(seconds, duration || 30));
    void unifiedPlaybackController.seek(clamped);
    set({ currentTime: clamped });
    audioEngine.updateMediaSessionPosition(clamped, duration);
  },

  setVolume: (vol: number) => {
    const clamped = Math.max(0, Math.min(1, vol));
    unifiedPlaybackController.setVolume(clamped);
    set({ volume: clamped, isMuted: clamped === 0 });
  },

  toggleMute: () => {
    const { isMuted, volume } = get();
    if (isMuted) {
      const restored = volume || 0.85;
      unifiedPlaybackController.setVolume(restored);
      set({ isMuted: false, volume: restored });
    } else {
      unifiedPlaybackController.setVolume(0);
      set({ isMuted: true });
    }
  },

  syncCurrentTime: (time: number, dur: number) => {
    if (get().currentTrack?.is_live) {
      set({ currentTime: time, duration: 0 });
      return;
    }
    const safeDur = dur && !isNaN(dur) && isFinite(dur) && dur > 0 ? dur : 30;
    set({ currentTime: time, duration: safeDur });
    audioEngine.updateMediaSessionPosition(time, safeDur);
  },

  // Queue & Playback Modes
  addToQueue: (track: Track) => {
    set((state) => ({ queue: [...state.queue, normalizeTrackFields(track)] }));
  },

  playNextInQueue: (track: Track) => {
    set((state) => ({ queue: [normalizeTrackFields(track), ...state.queue] }));
  },

  addMultipleToQueue: (tracks: Track[]) => {
    set((state) => ({ queue: [...state.queue, ...tracks.map(normalizeTrackFields)] }));
  },

  removeFromQueue: (index: number) => {
    set((state) => ({ queue: state.queue.filter((_, i) => i !== index) }));
  },

  moveQueueItem: (fromIndex: number, toIndex: number) => {
    set((state) => {
      if (toIndex < 0 || toIndex >= state.queue.length || fromIndex === toIndex) return state;
      const updated = [...state.queue];
      const [moved] = updated.splice(fromIndex, 1);
      updated.splice(toIndex, 0, moved);
      return { queue: updated };
    });
  },

  clearQueue: () => set({ queue: [] }),

  toggleShuffle: () => {
    get().cycleShuffleMode();
  },

  cycleShuffleMode: () => {
    set((state) => {
      const order: ShuffleMode[] = ['off', 'shuffle', 'smart'];
      const nextMode = order[(order.indexOf(state.shuffleMode) + 1) % order.length];
      return {
        shuffleMode: nextMode,
        shuffle: nextMode !== 'off',
        smartCounter: 0,
      };
    });
  },

  cycleRepeatMode: () => {
    set((state) => {
      const order: RepeatMode[] = ['off', 'all', 'one'];
      const nextIdx = (order.indexOf(state.repeatMode) + 1) % order.length;
      return { repeatMode: order[nextIdx] };
    });
  },

  toggleAutoPlayRadio: () => set((state) => ({ autoPlayRadio: !state.autoPlayRadio })),

  setSleepTimer: (mode: SleepTimerMode) => {
    audioEngine.resetSleepFade();
    const minuteMap: Record<string, number> = {
      '15m': 15,
      '30m': 30,
      '45m': 45,
      '60m': 60,
    };
    const mins = minuteMap[mode];
    set({
      sleepTimerMode: mode,
      sleepTimerEndsAt: mins ? Date.now() + mins * 60 * 1000 : null,
    });
  },

  startSongRadio: async (seedTrack: Track) => {
    try {
      const g = seedTrack.genre ? `&genre=${encodeURIComponent(seedTrack.genre)}` : '';
      const res = await fetch(`${API_BASE_URL}/api/radio/${encodeURIComponent(seedTrack.id)}?limit=25${g}`);
      if (res.ok) {
        const data = await res.json();
        const tracks: Track[] = (data.tracks || []).map(normalizeTrackFields);
        if (tracks.length > 0) {
          set({ queue: tracks.slice(1), shuffleMode: 'smart', shuffle: true });
          await get().setTrack(tracks[0], true, true, 1);
          return;
        }
      }
    } catch (e) {
      console.warn('[Radio] Failed building song radio:', e);
    }
    await get().setTrack(seedTrack, true, true, 1);
  },

  // EQ & Audio Polish
  setEqPreset: (preset: EqPresetId) => {
    if (preset === 'custom') {
      set({ eqPreset: 'custom' });
      saveEqSettings({ preset: 'custom', bands: get().eqBands });
      return;
    }
    const bands = [...EQ_PRESETS[preset].bands];
    audioEngine.setEqBands(bands);
    saveEqSettings({ preset, bands });
    set({ eqPreset: preset, eqBands: bands });
  },

  setEqBand: (index: number, gainDb: number) => {
    const clamped = Math.max(-12, Math.min(12, gainDb));
    const bands = [...get().eqBands];
    bands[index] = clamped;
    audioEngine.setEqBands(bands);
    saveEqSettings({ preset: 'custom', bands });
    set({ eqPreset: 'custom', eqBands: bands });
  },

  setCrossfade: (seconds: CrossfadeDuration) => {
    saveCrossfade(seconds);
    set({ crossfadeSeconds: seconds });
  },

  setVolumeNormalization: (enabled: boolean) => {
    audioEngine.setNormalization(enabled);
    saveNormalization(enabled);
    set({ volumeNormalization: enabled });
  },

  setPlaybackSpeed: (speed: PlaybackSpeed) => {
    audioEngine.setPlaybackRate(speed);
    savePlaybackSpeed(speed);
    set({ playbackSpeed: speed });
  },

  // Library, Offline, Playlists & Artists
  toggleLike: (trackArg?: Track | null) => {
    const target = trackArg ?? get().currentTrack;
    if (!target) return;
    const normalized = { ...normalizeTrackFields(target), isRecommended: false };
    const { likedTracks } = get();
    const exists = likedTracks.some((t) => t.id === normalized.id);
    const updated = exists
      ? likedTracks.filter((t) => t.id !== normalized.id)
      : [normalized, ...likedTracks];
    saveLikedTracks(updated);
    set({ likedTracks: updated });
  },

  createPlaylist: (name: string, initialTrack?: Track, description?: string) => {
    const trimmed = name.trim();
    if (!trimmed) return null;
    const newPlaylist: Playlist = {
      id: `pl-${Date.now().toString(36)}`,
      name: trimmed,
      description: description?.trim() || '',
      customCover: null,
      tracks: initialTrack ? [normalizeTrackFields(initialTrack)] : [],
      createdAt: Date.now(),
    };
    const updated = [newPlaylist, ...get().playlists];
    savePlaylists(updated);
    set({ playlists: updated });
    return newPlaylist;
  },

  renamePlaylist: (id: string, name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const updated = get().playlists.map((p) => (p.id === id ? { ...p, name: trimmed } : p));
    savePlaylists(updated);
    set({ playlists: updated });
  },

  updatePlaylistDetails: (id: string, name: string, description?: string, customCover?: string | null) => {
    const trimmed = name.trim();
    const updated = get().playlists.map((p) =>
      p.id === id
        ? {
            ...p,
            name: trimmed || p.name,
            description: description !== undefined ? description : p.description,
            customCover: customCover !== undefined ? customCover : p.customCover,
          }
        : p
    );
    savePlaylists(updated);
    set({ playlists: updated });
  },

  deletePlaylist: (id: string) => {
    const updated = get().playlists.filter((p) => p.id !== id);
    savePlaylists(updated);
    set((state) => ({
      playlists: updated,
      selectedPlaylistId: state.selectedPlaylistId === id ? null : state.selectedPlaylistId,
      activeView: state.activeView === 'playlist' && state.selectedPlaylistId === id ? 'library' : state.activeView,
    }));
  },

  addTrackToPlaylist: (playlistId: string, track: Track) => {
    const norm = normalizeTrackFields(track);
    const updated = get().playlists.map((p) => {
      if (p.id !== playlistId) return p;
      if (p.tracks.some((t) => t.id === norm.id)) return p;
      return { ...p, tracks: [...p.tracks, norm] };
    });
    savePlaylists(updated);
    set({ playlists: updated });
  },

  removeTrackFromPlaylist: (playlistId: string, trackId: string) => {
    const updated = get().playlists.map((p) =>
      p.id === playlistId ? { ...p, tracks: p.tracks.filter((t) => t.id !== trackId) } : p
    );
    savePlaylists(updated);
    set({ playlists: updated });
  },

  reorderPlaylistTracks: (playlistId: string, fromIndex: number, toIndex: number) => {
    const updated = get().playlists.map((p) => {
      if (p.id !== playlistId) return p;
      if (toIndex < 0 || toIndex >= p.tracks.length || fromIndex === toIndex) return p;
      const list = [...p.tracks];
      const [moved] = list.splice(fromIndex, 1);
      list.splice(toIndex, 0, moved);
      return { ...p, tracks: list };
    });
    savePlaylists(updated);
    set({ playlists: updated });
  },

  importLocalFilesWithOptions: async (
    files: FileList | File[],
    targetPlaylistId: string | null = null
  ) => {
    const accepted = Array.from(files).filter(
      (f) => /\.(mp3|wav|flac|m4a|ogg|aac|opus|webm)$/i.test(f.name) || f.type.startsWith('audio/')
    );
    const imported: Track[] = [];
    let skippedDuplicates = 0;
    let errors = 0;

    if (accepted.length === 0) {
      return { imported, skippedDuplicates, errors };
    }

    for (let i = 0; i < accepted.length; i++) {
      const file = accepted[i];
      set({
        importProgress: {
          active: true,
          current: i + 1,
          total: accepted.length,
          fileName: file.name,
          skippedDuplicates,
          errors,
        },
      });

      const currentPool = [...imported, ...get().localTracks];
      if (isDuplicateLocalFile(file, currentPool)) {
        skippedDuplicates += 1;
        continue;
      }

      try {
        const track = await importAndExtractLocalAudioFile(file);
        imported.push(track);
      } catch (err) {
        console.warn('[LocalImport] Failed importing file:', file.name, err);
        errors += 1;
      }
    }

    if (imported.length > 0) {
      set((state) => {
        const existingIds = new Set(state.localTracks.map((t) => t.id));
        const uniqueNew = imported.filter((t) => !existingIds.has(t.id));
        const combined = [...uniqueNew, ...state.localTracks];
        saveLocalTracks(combined);

        let nextPlaylists = state.playlists;
        if (targetPlaylistId) {
          nextPlaylists = state.playlists.map((p) => {
            if (p.id !== targetPlaylistId) return p;
            const plIds = new Set(p.tracks.map((t) => t.id));
            const additions = uniqueNew.filter((t) => !plIds.has(t.id));
            return additions.length > 0 ? { ...p, tracks: [...p.tracks, ...additions] } : p;
          });
          savePlaylists(nextPlaylists);
        }

        return { localTracks: combined, playlists: nextPlaylists };
      });
    }

    set({ importProgress: null });
    return { imported, skippedDuplicates, errors };
  },

  importLocalFiles: async (files: FileList | File[]) => {
    const res = await get().importLocalFilesWithOptions(files, null);
    return res.imported;
  },

  importNativeLocalTracks: async (items, targetPlaylistId = null) => {
    const imported: Track[] = [];
    let skippedDuplicates = 0;
    const nowYear = new Date().getFullYear();

    for (const item of items) {
      const fp = `${(item.name || '').trim().toLowerCase()}::${item.size || 0}`;
      const existing = [...imported, ...get().localTracks];
      if (item.size > 0 && existing.some((t) => t.fileKey === fp)) {
        skippedDuplicates += 1;
        continue;
      }

      let hash = 0;
      const seed = item.uri || fp;
      for (let i = 0; i < seed.length; i++) {
        hash = (hash << 5) - hash + seed.charCodeAt(i);
        hash |= 0;
      }
      const id = `local-saf-${Math.abs(hash).toString(36)}`;
      const baseTitle = (item.title || item.name || 'Local Audio').replace(/\.[^/.]+$/, '').trim();
      const durMs = item.durationMs && item.durationMs > 0 ? item.durationMs : 0;

      imported.push({
        id,
        name: baseTitle,
        title: baseTitle,
        artists: item.artist || 'Device Audio',
        artist: item.artist || 'Device Audio',
        album: item.album || 'Device Library',
        year: nowYear,
        decade: Math.floor(nowYear / 10) * 10,
        popularity: 100,
        duration_ms: durMs,
        duration: durMs ? Math.round(durMs / 1000) : 0,
        valence: 0.55,
        energy: 0.65,
        danceability: 0.6,
        tempo: 120,
        key: 0,
        mode: 1,
        mood: 'local',
        genre: 'local',
        is_full_track: true,
        is_live: false,
        isLocal: true,
        source: 'local',
        stream_url: Capacitor.convertFileSrc(item.uri),
        fileSizeBytes: item.size || 0,
        fileKey: fp,
      });
    }

    if (imported.length > 0) {
      set((state) => {
        const existingIds = new Set(state.localTracks.map((t) => t.id));
        const uniqueNew = imported.filter((t) => !existingIds.has(t.id));
        const combined = [...uniqueNew, ...state.localTracks];
        saveLocalTracks(combined);

        let nextPlaylists = state.playlists;
        if (targetPlaylistId) {
          nextPlaylists = state.playlists.map((p) => {
            if (p.id !== targetPlaylistId) return p;
            const plIds = new Set(p.tracks.map((t) => t.id));
            const additions = uniqueNew.filter((t) => !plIds.has(t.id));
            return additions.length > 0 ? { ...p, tracks: [...p.tracks, ...additions] } : p;
          });
          savePlaylists(nextPlaylists);
        }

        return { localTracks: combined, playlists: nextPlaylists };
      });
    }

    return { imported, skippedDuplicates, errors: 0 };
  },

  updateLocalTrackMetadata: (trackId, patch) => {
    const cleanPatch = (t: Track): Track => {
      if (t.id !== trackId) return t;
      const nextName = patch.name !== undefined ? patch.name.trim() || t.name : t.name;
      const nextArtists = patch.artists !== undefined ? patch.artists.trim() || t.artists : t.artists;
      const nextAlbum = patch.album !== undefined ? patch.album.trim() : t.album;
      return {
        ...t,
        name: nextName,
        title: nextName,
        artists: nextArtists,
        artist: nextArtists,
        album: nextAlbum,
      };
    };

    set((state) => {
      const localTracks = state.localTracks.map(cleanPatch);
      const likedTracks = state.likedTracks.map(cleanPatch);
      const playlists = state.playlists.map((p) => ({
        ...p,
        tracks: p.tracks.map(cleanPatch),
      }));
      const currentTrack = state.currentTrack ? cleanPatch(state.currentTrack) : null;

      saveLocalTracks(localTracks);
      saveLikedTracks(likedTracks);
      savePlaylists(playlists);

      return { localTracks, likedTracks, playlists, currentTrack };
    });
  },

  removeLocalTrack: async (trackId: string) => {
    const { currentTrack, pause } = get();
    if (currentTrack?.id === trackId) {
      pause();
      set({ currentTrack: null, currentTime: 0 });
    }
    await deleteLocalAudioAssets(trackId);
    set((state) => {
      const localTracks = state.localTracks.filter((t) => t.id !== trackId);
      const likedTracks = state.likedTracks.filter((t) => t.id !== trackId);
      const queue = state.queue.filter((t) => t.id !== trackId);
      const playlists = state.playlists.map((p) => ({
        ...p,
        tracks: p.tracks.filter((t) => t.id !== trackId),
      }));
      saveLocalTracks(localTracks);
      saveLikedTracks(likedTracks);
      savePlaylists(playlists);
      return { localTracks, likedTracks, queue, playlists };
    });
  },

  exportLibrary: () => {
    const { likedTracks, playlists, playHistory } = get();
    return buildLibraryExportJson(likedTracks, playlists, playHistory);
  },

  importLibrary: (rawJson: string) => {
    const parsed = parseLibraryImportJson(rawJson);
    if (!parsed) return false;
    saveLikedTracks(parsed.likedTracks);
    savePlaylists(parsed.playlists);
    savePlayHistory(parsed.playHistory);
    set({
      likedTracks: parsed.likedTracks,
      playlists: parsed.playlists,
      playHistory: parsed.playHistory,
    });
    return true;
  },

  downloadTrackOffline: async (track: Track) => {
    set((s) => ({ downloadingIds: { ...s.downloadingIds, [track.id]: true } }));
    const ok = await cacheTrackOffline(normalizeTrackFields(track));
    set((s) => {
      const nextDownloading = { ...s.downloadingIds };
      delete nextDownloading[track.id];
      return {
        downloadingIds: nextDownloading,
        offlineTracks: loadOfflineTracks(),
      };
    });
    return ok;
  },

  removeOfflineDownload: async (trackId: string) => {
    const updated = await removeOfflineTrack(trackId);
    set({ offlineTracks: updated });
  },

  toggleFollowArtist: (artistName: string) => {
    const clean = artistName.trim();
    if (!clean) return;
    const { followedArtists } = get();
    const exists = followedArtists.some((a) => a.toLowerCase() === clean.toLowerCase());
    const updated = exists
      ? followedArtists.filter((a) => a.toLowerCase() !== clean.toLowerCase())
      : [clean, ...followedArtists];
    saveFollowedArtists(updated);
    set({ followedArtists: updated });
  },

  // UI & Navigation
  toggleFontWeight: () => {
    set((state) => ({
      fontWeight: state.fontWeight === 'regular' ? 'bold' : 'regular',
    }));
  },

  toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),

  setActiveView: (view: ViewMode) => {
    // Normalize legacy view aliases cleanly
    const mapped: ViewMode =
      view === 'stage' ? 'home' : view === 'mixer' || view === 'gallery' ? 'explore' : view;
    set({ activeView: mapped, isNowPlayingOpen: false });
  },

  setLibraryTab: (tab: LibraryTab) => set({ libraryTab: tab }),

  openFullSongs: () =>
    set({
      ...closeModals,
      activeView: 'library',
      libraryTab: 'full',
      isNowPlayingOpen: false,
    }),

  openPlaylist: (playlistId: string) =>
    set({
      ...closeModals,
      activeView: 'playlist',
      selectedPlaylistId: playlistId,
      selectedMixData: null,
      isNowPlayingOpen: false,
    }),

  openVirtualMix: (mix: { title: string; subtitle: string; tracks: Track[] }) =>
    set({
      ...closeModals,
      activeView: 'playlist',
      selectedPlaylistId: null,
      selectedMixData: { ...mix, tracks: mix.tracks.map(normalizeTrackFields) },
      isNowPlayingOpen: false,
    }),

  openArtist: (artistName: string) =>
    set({
      ...closeModals,
      activeView: 'artist',
      selectedArtistName: artistName.trim(),
      isNowPlayingOpen: false,
    }),

  setNowPlayingOpen: (open: boolean) => set({ isNowPlayingOpen: open }),
  setNowPlayingMode: (mode: NowPlayingMode) => set({ nowPlayingMode: mode }),
  setNowPlayingTab: (tab: NowPlayingTab) => set({ nowPlayingTab: tab }),
  toggleDesktopInfoRail: () => set((s) => ({ isDesktopInfoRailOpen: !s.isDesktopInfoRailOpen })),
  openAudioDna: (track: Track | null) => set({ ...closeModals, audioDnaTrack: track }),
  openContextMenu: (menu: ContextMenuState) => set({ contextMenu: menu }),
  closeContextMenu: () => set({ contextMenu: null }),

  setSearchOpen: (open: boolean) => set({ ...closeModals, isSearchOpen: open }),
  setAddMusicOpen: (open: boolean) => set({ ...closeModals, isAddMusicOpen: open }),
  setProviderSettingsOpen: (open: boolean) =>
    set({ ...closeModals, isProviderSettingsOpen: open }),
  setAboutOpen: (open: boolean) => set({ ...closeModals, isAboutOpen: open }),
  setEqOpen: (open: boolean) => set({ ...closeModals, isEqOpen: open }),
  setAuraOpen: (open: boolean) => set({ ...closeModals, isAuraOpen: open }),

  setRightDrawer: (open: boolean, tab?: RightDrawerTab) =>
    set((state) => ({
      isRightDrawerOpen: open,
      rightDrawerTab: tab ?? state.rightDrawerTab,
      isDesktopInfoRailOpen: open,
      nowPlayingTab: tab === 'match' ? 'related' : tab === 'queue' ? 'up_next' : state.nowPlayingTab,
    })),

  setRightDrawerTab: (tab: RightDrawerTab) =>
    set({
      rightDrawerTab: tab,
      isRecommendationOpen: tab !== 'queue',
      isQueueOpen: tab !== 'match',
    }),

  setRecommendationOpen: (open: boolean) =>
    set({ isNowPlayingOpen: open, nowPlayingTab: 'related' }),

  setQueueOpen: (open: boolean) =>
    set({ isDesktopInfoRailOpen: open }),

  setLibraryOpen: (open: boolean) =>
    set({ isLibraryOpen: open, activeView: open ? 'library' : get().activeView, isNowPlayingOpen: false }),

  setLyricsOpen: (open: boolean) =>
    set({ isNowPlayingOpen: open, nowPlayingTab: 'lyrics' }),

  setMixerOpen: (open: boolean) =>
    set({ isMixerOpen: open, activeView: open ? 'explore' : get().activeView, isNowPlayingOpen: false }),

  fetchRecommendations: async (trackId: string, k: number = 10) => {
    if (trackId.startsWith('local-') || trackId.startsWith('local_')) return;
    set({ isLoadingRecs: true });
    try {
      if (trackId.startsWith('nimbus_') || trackId.startsWith('7d_')) {
        const cur = get().currentTrack;
        const gParam = cur?.genre ? `&genre=${encodeURIComponent(cur.genre)}` : '';
        const res = await fetch(`${API_BASE_URL}/api/music/catalog?limit=${k + 4}${gParam}`);
        if (res.ok) {
          const data = await res.json();
          let filtered = (data.tracks || []).filter((t: Track) => t.id !== trackId).slice(0, k);
          if (filtered.length < 3) {
            const allRes = await fetch(`${API_BASE_URL}/api/music/catalog?limit=${k + 4}`);
            if (allRes.ok) {
              const allData = await allRes.json();
              filtered = (allData.tracks || []).filter((t: Track) => t.id !== trackId).slice(0, k);
            }
          }
          set({ recommendations: filtered.map(normalizeTrackFields) });
        }
        return;
      }

      if (trackId.startsWith('radio_')) {
        const cat = get().currentTrack?.genre || 'bollywood';
        const res = await fetch(`${API_BASE_URL}/api/radio-live/stations?category=${encodeURIComponent(cat)}&limit=${k + 2}`);
        if (res.ok) {
          const data = await res.json();
          const filtered = (data.tracks || []).filter((t: Track) => t.id !== trackId).slice(0, k);
          set({ recommendations: filtered.map(normalizeTrackFields) });
        }
        return;
      }

      if (trackId.startsWith('archive_')) {
        const cat = get().currentTrack?.genre || 'classical';
        const res = await fetch(`${API_BASE_URL}/api/archive/browse?category=${encodeURIComponent(cat)}&limit=${k + 2}`);
        if (res.ok) {
          const data = await res.json();
          const filtered = (data.tracks || []).filter((t: Track) => t.id !== trackId).slice(0, k);
          set({ recommendations: filtered.map(normalizeTrackFields) });
        }
        return;
      }

      if (trackId.startsWith('audius_')) {
        const seedGenre = get().currentTrack?.genre;
        const genreQuery =
          seedGenre && seedGenre !== 'Single' ? `&genre=${encodeURIComponent(seedGenre)}` : '';
        const res = await fetch(`${API_BASE_URL}/api/full/trending?limit=${k + 2}${genreQuery}`);
        if (res.ok) {
          const data = await res.json();
          const filtered = (data.tracks || []).filter((t: Track) => t.id !== trackId).slice(0, k);
          set({ recommendations: filtered.map(normalizeTrackFields) });
        }
        return;
      }

      const res = await fetch(`${API_BASE_URL}/api/recommend/${trackId}?k=${k}`);
      if (res.ok) {
        const data = await res.json();
        set({ recommendations: (data.recommendations || []).map(normalizeTrackFields) });
      }
    } catch (e) {
      console.warn('Failed to load recommendations:', e);
    } finally {
      set({ isLoadingRecs: false });
    }
  },
}));
