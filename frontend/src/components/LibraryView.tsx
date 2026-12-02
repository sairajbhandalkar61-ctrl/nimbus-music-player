import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Heart,
  ListPlus,
  History,
  FolderOpen,
  Download,
  Upload,
  Plus,
  Trash2,
  Music2,
  Radio,
  RefreshCw,
  User,
  CheckCircle2,
  Compass,
  HardDrive,
  Pencil,
  Check,
  X,
} from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { usePlayerStore } from '../store/usePlayerStore';
import { getLocalStorageStats } from '../utils/libraryStorage';
import { getOfflineStorageStats } from '../lib/offlineCache';
import { GalleryView } from './GalleryView';
import { FullSongsView } from './FullSongsView';
import { PlaylistCover } from './PlaylistCover';
import { TrackRow } from './TrackRow';
import { API_BASE_URL } from '../lib/config';
import { LibraryTab, Track } from '../types';

export const LibraryView: React.FC = () => {
  const {
    likedTracks,
    playlists,
    playHistory,
    localTracks,
    offlineTracks,
    followedArtists,
    libraryTab,
    setLibraryTab,
    createPlaylist,
    deletePlaylist,
    openPlaylist,
    openArtist,
    importLocalFiles,
    exportLibrary,
    importLibrary,
    removeOfflineDownload,
    clearAllOfflineDownloads,
    setAddMusicOpen,
    updateLocalTrackMetadata,
    removeLocalTrack,
    currentTrack,
  } = usePlayerStore(
    useShallow((s) => ({
      likedTracks: s.likedTracks,
      playlists: s.playlists,
      playHistory: s.playHistory,
      localTracks: s.localTracks,
      offlineTracks: s.offlineTracks,
      followedArtists: s.followedArtists,
      libraryTab: s.libraryTab,
      setLibraryTab: s.setLibraryTab,
      createPlaylist: s.createPlaylist,
      deletePlaylist: s.deletePlaylist,
      openPlaylist: s.openPlaylist,
      openArtist: s.openArtist,
      importLocalFiles: s.importLocalFiles,
      exportLibrary: s.exportLibrary,
      importLibrary: s.importLibrary,
      removeOfflineDownload: s.removeOfflineDownload,
      clearAllOfflineDownloads: s.clearAllOfflineDownloads,
      setAddMusicOpen: s.setAddMusicOpen,
      updateLocalTrackMetadata: s.updateLocalTrackMetadata,
      removeLocalTrack: s.removeLocalTrack,
      currentTrack: s.currentTrack,
    }))
  );

  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [serverLocalTracks, setServerLocalTracks] = useState<Track[]>([]);
  const [localFolders, setLocalFolders] = useState<string[]>([]);
  const [selectedFolderFilter, setSelectedFolderFilter] = useState<string>('All');
  const [uploadFolder, setUploadFolder] = useState<string>('Bollywood');
  const [isLoadingLocal, setIsLoadingLocal] = useState(false);
  const [editingTrackId, setEditingTrackId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editArtist, setEditArtist] = useState('');
  const [editAlbum, setEditAlbum] = useState('');

  const localStats = useMemo(() => getLocalStorageStats(localTracks), [localTracks]);
  const offlineStats = useMemo(
    () => getOfflineStorageStats(),
    [offlineTracks.length]
  );

  const audioInputRef = useRef<HTMLInputElement>(null);
  const jsonInputRef = useRef<HTMLInputElement>(null);

  const flashStatus = (msg: string) => {
    setStatusMsg(msg);
    setTimeout(() => setStatusMsg(null), 3000);
  };

  const fetchServerLocalTracks = useCallback(async () => {
    setIsLoadingLocal(true);
    try {
      const [tracksRes, catsRes] = await Promise.all([
        fetch(`${API_BASE_URL}/api/local/tracks`),
        fetch(`${API_BASE_URL}/api/local/categories`),
      ]);
      if (tracksRes.ok) {
        const data = await tracksRes.json();
        setServerLocalTracks(data.tracks || []);
      }
      if (catsRes.ok) {
        const catData = await catsRes.json();
        const folders: string[] = catData.folders || [];
        setLocalFolders(folders);
        if (folders.length > 0 && !folders.includes(uploadFolder)) {
          setUploadFolder(folders[0]);
        }
      }
    } catch (e) {
      console.warn('[Library] Could not fetch music/ tracks:', e);
    } finally {
      setIsLoadingLocal(false);
    }
  }, [uploadFolder]);

  useEffect(() => {
    void fetchServerLocalTracks();
  }, [fetchServerLocalTracks]);

  const combinedLocalTracks = useMemo(() => {
    const seen = new Set(serverLocalTracks.map((t) => t.id));
    return [...serverLocalTracks, ...localTracks.filter((t) => !seen.has(t.id))];
  }, [serverLocalTracks, localTracks]);

  const filteredLocalTracks = useMemo(() => {
    if (selectedFolderFilter === 'All') return combinedLocalTracks;
    const fLow = selectedFolderFilter.toLowerCase();
    return combinedLocalTracks.filter(
      (t) =>
        (t.folder || '').toLowerCase() === fLow ||
        (t.genre || '').toLowerCase() === fLow
    );
  }, [combinedLocalTracks, selectedFolderFilter]);

  const knownArtists = useMemo(() => {
    const set = new Map<string, string | null>();
    for (const name of followedArtists) {
      set.set(name, null);
    }
    for (const t of [...likedTracks, ...playHistory.map((h) => h.track), ...combinedLocalTracks]) {
      const primary = (t.artists || t.artist || '').split(',')[0].trim();
      if (!primary || primary === 'Unknown Artist') continue;
      if (!set.has(primary) || !set.get(primary)) {
        set.set(primary, t.artworkUrl || t.artwork || null);
      }
    }
    return Array.from(set.entries()).map(([name, artwork]) => ({
      name,
      artwork,
      followed: followedArtists.some((a) => a.toLowerCase() === name.toLowerCase()),
    }));
  }, [followedArtists, likedTracks, playHistory, combinedLocalTracks]);

  const handleLocalFileUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const accepted = Array.from(files).filter(
      (f) => /\.(mp3|wav|flac|m4a|ogg|aac)$/i.test(f.name) || f.type.startsWith('audio/')
    );
    if (accepted.length === 0) {
      flashStatus('No supported audio files found (MP3, WAV, FLAC, M4A, OGG)');
      return;
    }

    let uploadedCount = 0;
    const fallbackFiles: File[] = [];

    for (const file of accepted) {
      try {
        const formData = new FormData();
        formData.append('file', file);
        if (uploadFolder && uploadFolder !== 'Root') {
          formData.append('folder', uploadFolder);
        }
        const res = await fetch(`${API_BASE_URL}/api/local/upload`, {
          method: 'POST',
          body: formData,
        });
        if (res.ok) uploadedCount += 1;
        else fallbackFiles.push(file);
      } catch {
        fallbackFiles.push(file);
      }
    }

    if (uploadedCount > 0) await fetchServerLocalTracks();
    if (fallbackFiles.length > 0) await importLocalFiles(fallbackFiles);

    flashStatus(
      uploadedCount > 0
        ? `Uploaded ${uploadedCount} track${uploadedCount > 1 ? 's' : ''} into music/`
        : `Imported ${fallbackFiles.length} offline local audio file${fallbackFiles.length > 1 ? 's' : ''}`
    );
    setLibraryTab('local');
  };

  const handleExport = () => {
    const json = exportLibrary();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nimbus-library-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    flashStatus('Library JSON exported');
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const ok = importLibrary(await file.text());
    flashStatus(ok ? 'Library backup restored!' : 'Invalid JSON backup file');
    e.target.value = '';
  };

  if (libraryTab === 'catalog') {
    return <GalleryView onBackToLibrary={() => setLibraryTab('playlists')} />;
  }

  return (
    <div className="px-4 sm:px-8 pt-5 pb-36 md:pb-28 max-w-7xl mx-auto space-y-6 select-none">
      {/* Header & JSON Export/Import */}
      <div className="glass-panel rounded-3xl p-5 sm:p-6 space-y-4 shadow-2xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              Your Library
            </h1>
            <p className="text-xs font-mono text-zinc-400 mt-0.5">
              {playlists.length} playlists • {likedTracks.length} liked • {offlineTracks.length} offline •{' '}
              {combinedLocalTracks.length} local
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setAddMusicOpen(true)}
              className="px-3.5 py-1.5 rounded-full bg-gradient-to-r from-[#fa405e] to-[#8b5cf6] hover:brightness-110 text-xs font-bold text-white flex items-center gap-1.5 shadow-md shadow-[#fa405e]/20"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Music</span>
            </button>
            <button
              onClick={handleExport}
              className="px-3 py-1.5 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs text-zinc-200 flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5 text-[#8b5cf6]" />
              <span>Export</span>
            </button>
            <button
              onClick={() => jsonInputRef.current?.click()}
              className="px-3 py-1.5 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs text-zinc-200 flex items-center gap-1.5"
            >
              <Upload className="w-3.5 h-3.5 text-[#fa405e]" />
              <span>Import</span>
            </button>
            <input
              ref={jsonInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleImportJson}
              className="hidden"
            />
          </div>
        </div>

        {/* Filter Chips */}
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'playlists', label: 'Playlists', icon: ListPlus },
              { id: 'liked', label: 'Liked Songs', icon: Heart },
              { id: 'downloaded', label: 'Downloaded', icon: CheckCircle2 },
              { id: 'local', label: 'Local Files', icon: FolderOpen },
              { id: 'artists', label: 'Artists', icon: User },
              { id: 'history', label: 'History', icon: History },
              { id: 'full', label: 'Full Songs', icon: Radio },
              { id: 'catalog', label: '157k Catalog', icon: Compass },
            ] as Array<{ id: LibraryTab; label: string; icon: React.ComponentType<{ className?: string }> }>
          ).map((item) => {
            const Icon = item.icon;
            const active = libraryTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setLibraryTab(item.id)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-medium flex items-center gap-1.5 transition-all ${
                  active
                    ? 'bg-gradient-to-r from-[#fa405e] to-[#8b5cf6] text-white font-semibold shadow-lg shadow-[#fa405e]/20'
                    : 'bg-white/[0.05] text-zinc-300 hover:text-white hover:bg-white/10 border border-white/10'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {statusMsg && (
          <div className="px-3 py-2 rounded-xl bg-[#fa405e]/20 border border-[#fa405e]/40 text-xs font-mono text-white">
            {statusMsg}
          </div>
        )}
      </div>

      {/* Tab Body */}
      {libraryTab === 'playlists' && (
        <div className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!newPlaylistName.trim()) return;
              const pl = createPlaylist(newPlaylistName, currentTrack || undefined);
              setNewPlaylistName('');
              if (pl) openPlaylist(pl.id);
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={newPlaylistName}
              onChange={(e) => setNewPlaylistName(e.target.value)}
              placeholder="Create a new playlist..."
              className="flex-1 px-4 py-2.5 rounded-2xl bg-white/[0.06] border border-white/10 text-xs text-white placeholder:text-zinc-500 outline-none focus:border-[#fa405e]"
            />
            <button
              type="submit"
              className="px-5 py-2.5 rounded-2xl bg-gradient-to-r from-[#fa405e] to-[#8b5cf6] text-white text-xs font-bold flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              Create
            </button>
          </form>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
            {/* Special Liked Songs Card */}
            <div
              onClick={() => setLibraryTab('liked')}
              className="group p-3 rounded-2xl bg-gradient-to-br from-[#fa405e]/30 via-[#8b5cf6]/25 to-[#08080a] border border-white/15 hover:border-[#fa405e]/50 cursor-pointer transition-all space-y-2.5"
            >
              <div className="aspect-square rounded-xl bg-gradient-to-tr from-[#fa405e] to-[#8b5cf6] flex items-center justify-center shadow-lg">
                <Heart className="w-10 h-10 text-white fill-white" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-white truncate">Liked Songs</h3>
                <p className="text-[11px] font-mono text-zinc-300">{likedTracks.length} tracks</p>
              </div>
            </div>

            {playlists.map((pl) => (
              <div
                key={pl.id}
                onClick={() => openPlaylist(pl.id)}
                className="group p-3 rounded-2xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 cursor-pointer transition-all space-y-2.5 relative"
              >
                <PlaylistCover
                  tracks={pl.tracks}
                  customCover={pl.customCover}
                  className="w-full aspect-square"
                />
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-white truncate group-hover:text-[#fa405e] transition-colors">
                      {pl.name}
                    </h3>
                    <p className="text-[11px] font-mono text-zinc-400">
                      {pl.tracks.length} {pl.tracks.length === 1 ? 'track' : 'tracks'}
                    </p>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      deletePlaylist(pl.id);
                    }}
                    className="p-1.5 rounded-lg text-zinc-500 hover:text-red-400 hover:bg-red-500/10"
                    title="Delete Playlist"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {libraryTab === 'liked' && (
        <div className="space-y-2">
          {likedTracks.length === 0 ? (
            <div className="py-16 text-center glass-panel rounded-3xl text-xs font-mono text-zinc-400">
              Press <kbd className="px-1.5 py-0.5 rounded bg-white/10 text-white">L</kbd> or tap ♥ on any track to save it here.
            </div>
          ) : (
            likedTracks.map((t, i) => <TrackRow key={t.id} track={t} index={i} />)
          )}
        </div>
      )}

      {libraryTab === 'downloaded' && (
        <div className="space-y-3">
          {/* Offline Download Cache Storage Overview */}
          <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/10 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-400/35 flex items-center justify-center">
                <CheckCircle2 className="w-5 h-5 text-emerald-400" />
              </div>
              <div>
                <div className="text-sm font-display font-bold text-white">
                  Offline Downloaded Songs (IndexedDB)
                </div>
                <div className="text-xs font-mono text-zinc-400">
                  {offlineTracks.length} track{offlineTracks.length === 1 ? '' : 's'} cached • {offlineStats.formattedSize} ready offline
                </div>
              </div>
            </div>

            {offlineTracks.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  void clearAllOfflineDownloads();
                  flashStatus('Cleared offline audio cache.');
                }}
                className="px-3.5 py-2 rounded-full bg-red-500/15 hover:bg-red-500/25 border border-red-400/35 text-xs font-semibold text-red-200 flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear All Downloads</span>
              </button>
            )}
          </div>

          {offlineTracks.length === 0 ? (
            <div className="py-16 text-center glass-panel rounded-3xl text-xs font-mono text-zinc-400 space-y-2">
              <CheckCircle2 className="w-8 h-8 text-emerald-400 mx-auto" />
              <p>No tracks downloaded for offline playback yet.</p>
              <p className="text-zinc-500">Tap the Download button on any permitted song or open `•••` → Download for Offline.</p>
            </div>
          ) : (
            offlineTracks.map((t, i) => (
              <TrackRow
                key={t.id}
                track={t}
                index={i}
                extraAction={
                  <button
                    onClick={() => void removeOfflineDownload(t.id)}
                    className="p-1.5 rounded-lg text-zinc-400 hover:text-red-400 hover:bg-red-500/10"
                    title="Remove from offline cache"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                }
              />
            ))
          )}
        </div>
      )}

      {libraryTab === 'local' && (
        <div className="space-y-4">
          {/* IndexedDB Offline Storage Stats + Add Music Shortcut */}
          <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/10 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-sky-500/15 border border-sky-400/35 flex items-center justify-center">
                <HardDrive className="w-5 h-5 text-sky-400" />
              </div>
              <div>
                <div className="text-sm font-display font-bold text-white">
                  Offline Browser Storage (IndexedDB)
                </div>
                <div className="text-xs font-mono text-zinc-400">
                  {localStats.count} imported track{localStats.count === 1 ? '' : 's'} • {localStats.formattedSize} cached offline
                </div>
              </div>
            </div>
            <button
              onClick={() => setAddMusicOpen(true)}
              className="px-4 py-2 rounded-full bg-gradient-to-r from-[#fa405e] to-[#8b5cf6] text-white text-xs font-bold flex items-center gap-1.5 shadow-md shadow-[#fa405e]/20"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Import Files / Folder</span>
            </button>
          </div>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDraggingFiles(true);
            }}
            onDragLeave={() => setIsDraggingFiles(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDraggingFiles(false);
              void handleLocalFileUpload(e.dataTransfer.files);
            }}
            onClick={() => audioInputRef.current?.click()}
            className={`p-6 sm:p-8 rounded-3xl border-2 border-dashed transition-all cursor-pointer text-center ${
              isDraggingFiles
                ? 'border-[#fa405e] bg-[#fa405e]/15'
                : 'border-white/15 bg-white/[0.04] hover:border-white/30'
            }`}
          >
            <Music2 className="w-9 h-9 text-[#fa405e] mx-auto mb-2.5" />
            <p className="text-sm font-semibold text-white">
              Click to upload or drag-and-drop audio files into <code className="text-emerald-300">music/</code> or Offline Storage
            </p>
            <p className="text-xs text-zinc-400 mt-1">
              Supports MP3, WAV, FLAC, M4A, OGG, AAC • Auto-reads ID3 tags &amp; embedded artwork
            </p>
            <input
              ref={audioInputRef}
              type="file"
              multiple
              accept=".mp3,.wav,.flac,.m4a,.ogg,.aac,audio/*"
              onChange={(e) => {
                void handleLocalFileUpload(e.target.files);
                e.target.value = '';
              }}
              className="hidden"
            />
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-1">
            <div className="flex flex-wrap items-center gap-1.5">
              {['All', ...localFolders].map((folderName) => {
                const active = selectedFolderFilter === folderName;
                return (
                  <button
                    key={folderName}
                    onClick={() => setSelectedFolderFilter(folderName)}
                    className={`px-3 py-1 rounded-full text-[11px] font-mono transition-all ${
                      active
                        ? 'bg-gradient-to-r from-[#fa405e] to-[#8b5cf6] text-white font-bold'
                        : 'bg-white/[0.05] text-zinc-300 hover:text-white border border-white/10'
                    }`}
                  >
                    {folderName}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2 self-start sm:self-auto">
              <label className="text-[11px] font-mono text-zinc-400 flex items-center gap-1.5">
                <span>Folder:</span>
                <select
                  value={uploadFolder}
                  onChange={(e) => setUploadFolder(e.target.value)}
                  className="px-2.5 py-1 rounded-full bg-white/[0.08] border border-white/15 text-xs text-white outline-none"
                >
                  <option value="Root" className="bg-zinc-900">Root (music/)</option>
                  {Array.from(new Set([...localFolders, 'Bollywood', 'Marathi', 'Lo-Fi', 'Workout', 'Favorites', 'Retro'])).map((f) => (
                    <option key={f} value={f} className="bg-zinc-900">
                      music/{f}/
                    </option>
                  ))}
                </select>
              </label>

              <button
                onClick={() => void fetchServerLocalTracks()}
                className="px-3 py-1 rounded-full bg-white/[0.05] hover:bg-white/10 border border-white/10 text-[11px] font-mono text-zinc-300 flex items-center gap-1.5"
              >
                <RefreshCw className={`w-3 h-3 ${isLoadingLocal ? 'animate-spin' : ''}`} />
                <span>Rescan</span>
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            {filteredLocalTracks.length === 0 ? (
              <div className="py-10 text-center rounded-2xl bg-white/[0.03] border border-white/10 text-xs font-mono text-zinc-500">
                No local songs found in {selectedFolderFilter === 'All' ? 'your library' : `music/${selectedFolderFilter}/`} yet. Drop or import audio above!
              </div>
            ) : (
              filteredLocalTracks.map((t, i) => {
                const isBrowserLocal = t.id.startsWith('local-');
                const isEditing = editingTrackId === t.id;
                return (
                  <div key={t.id} className="space-y-1.5">
                    <TrackRow
                      track={t}
                      index={i}
                      extraAction={
                        isBrowserLocal ? (
                          <div className="flex items-center gap-0.5">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingTrackId(t.id);
                                setEditTitle(t.name || t.title || '');
                                setEditArtist(t.artists || t.artist || '');
                                setEditAlbum(t.album || '');
                              }}
                              className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10"
                              title="Edit track metadata"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                void removeLocalTrack(t.id);
                                flashStatus(`Removed "${t.name}" from offline storage`);
                              }}
                              className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-400 hover:bg-rose-500/10"
                              title="Remove from offline library"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : undefined
                      }
                    />

                    {isEditing && (
                      <div className="p-3 rounded-2xl bg-white/[0.05] border border-white/15 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                        <input
                          type="text"
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          placeholder="Track Title"
                          className="flex-1 px-3 py-1.5 rounded-xl bg-black/50 border border-white/15 text-xs text-white outline-none focus:border-[#fa405e]"
                        />
                        <input
                          type="text"
                          value={editArtist}
                          onChange={(e) => setEditArtist(e.target.value)}
                          placeholder="Artist"
                          className="flex-1 px-3 py-1.5 rounded-xl bg-black/50 border border-white/15 text-xs text-white outline-none focus:border-[#fa405e]"
                        />
                        <input
                          type="text"
                          value={editAlbum}
                          onChange={(e) => setEditAlbum(e.target.value)}
                          placeholder="Album"
                          className="flex-1 px-3 py-1.5 rounded-xl bg-black/50 border border-white/15 text-xs text-white outline-none focus:border-[#fa405e]"
                        />
                        <div className="flex items-center gap-1.5 self-end sm:self-auto">
                          <button
                            type="button"
                            onClick={() => {
                              updateLocalTrackMetadata(t.id, {
                                name: editTitle,
                                artists: editArtist,
                                album: editAlbum,
                              });
                              setEditingTrackId(null);
                              flashStatus('Track metadata updated');
                            }}
                            className="px-3 py-1.5 rounded-xl bg-emerald-500 text-zinc-950 text-xs font-bold flex items-center gap-1"
                          >
                            <Check className="w-3.5 h-3.5" />
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingTrackId(null)}
                            className="p-1.5 rounded-xl bg-white/10 text-zinc-300"
                            aria-label="Cancel metadata edit"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {libraryTab === 'artists' && (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
          {knownArtists.length === 0 ? (
            <div className="col-span-full py-16 text-center glass-panel rounded-3xl text-xs font-mono text-zinc-400">
              Play or follow artists to build your Artists collection.
            </div>
          ) : (
            knownArtists.map((art) => (
              <button
                key={art.name}
                onClick={() => openArtist(art.name)}
                className="group p-4 rounded-2xl song-card flex flex-col items-center text-center gap-2.5"
              >
                <div className="w-24 h-24 rounded-full overflow-hidden border-2 border-white/15 group-hover:border-[#fa405e] bg-gradient-to-tr from-[#fa405e]/40 to-[#8b5cf6]/40 flex items-center justify-center">
                  {art.artwork ? (
                    <img src={art.artwork} alt={art.name} className="w-full h-full object-cover" />
                  ) : (
                    <User className="w-8 h-8 text-white/80" />
                  )}
                </div>
                <div>
                  <div className="text-xs font-bold text-white truncate max-w-[130px]">{art.name}</div>
                  <div className="text-[10px] font-mono text-zinc-400">
                    {art.followed ? 'Following' : 'Recent Artist'}
                  </div>
                </div>
              </button>
            ))
          )}
        </div>
      )}

      {libraryTab === 'history' && (
        <div className="space-y-1.5">
          {playHistory.length === 0 ? (
            <div className="py-16 text-center glass-panel rounded-3xl text-xs font-mono text-zinc-400">
              Your recently played history will appear here.
            </div>
          ) : (
            playHistory.slice(0, 60).map((item, idx) => (
              <TrackRow key={`${item.track.id}-${item.playedAt}-${idx}`} track={item.track} index={idx} />
            ))
          )}
        </div>
      )}

      {libraryTab === 'full' && <FullSongsView />}
    </div>
  );
};
