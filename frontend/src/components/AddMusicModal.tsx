import React, { useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  X,
  FileAudio,
  FolderOpen,
  UploadCloud,
  Music2,
  Play,
  ListPlus,
  Plus,
  CheckCircle2,
  AlertCircle,
  Search,
  KeyRound,
  Smartphone,
} from 'lucide-react';
import { usePlayerStore } from '../store/usePlayerStore';
import { appleMusicService, NimbusAudioNative } from '../audio/appleMusicService';
import { Track } from '../types';
import { SourceBadge } from './SourceBadge';
import { SongArtwork } from './SongArtwork';

type AddMusicTab = 'files' | 'folder' | 'drop' | 'apple_music';

export const AddMusicModal: React.FC = () => {
  const {
    isAddMusicOpen,
    setAddMusicOpen,
    playlists,
    createPlaylist,
    addTrackToPlaylist,
    addToQueue,
    setTrack,
    importLocalFilesWithOptions,
    importNativeLocalTracks,
    importProgress,
    appleMusicState,
    setProviderSettingsOpen,
  } = usePlayerStore();

  const [activeTab, setActiveTab] = useState<AddMusicTab>('files');
  const [targetPlaylistId, setTargetPlaylistId] = useState<string>('');
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [importSummary, setImportSummary] = useState<string | null>(null);
  const [isDraggingBox, setIsDraggingBox] = useState(false);

  const [amQuery, setAmQuery] = useState('');
  const [amResults, setAmResults] = useState<Track[]>([]);
  const [amLoading, setAmLoading] = useState(false);
  const [amError, setAmError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const isNativeAndroid = appleMusicService.isNativeAndroid();

  const resolveTargetPlaylist = (): string | null => {
    if (targetPlaylistId === '__new__') {
      const name = newPlaylistName.trim();
      if (!name) return null;
      const created = createPlaylist(name);
      if (created) {
        setTargetPlaylistId(created.id);
        setNewPlaylistName('');
        return created.id;
      }
      return null;
    }
    return targetPlaylistId || null;
  };

  const runBrowserFileImport = async (files: FileList | File[]) => {
    setImportSummary(null);
    const playlistId = resolveTargetPlaylist();
    const res = await importLocalFilesWithOptions(files, playlistId);

    const parts: string[] = [];
    if (res.imported.length > 0) {
      parts.push(`Imported ${res.imported.length} track${res.imported.length > 1 ? 's' : ''} into IndexedDB`);
    }
    if (res.skippedDuplicates > 0) {
      parts.push(`${res.skippedDuplicates} duplicate${res.skippedDuplicates > 1 ? 's' : ''} skipped`);
    }
    if (res.errors > 0) {
      parts.push(`${res.errors} failed`);
    }
    if (parts.length === 0) {
      parts.push('No supported audio files found (.mp3, .flac, .m4a, .wav, .ogg, .aac).');
    }
    setImportSummary(parts.join(' • '));
  };

  const handleAndroidPickFiles = async (mode: 'files' | 'folder') => {
    setImportSummary(null);
    try {
      const perm = await NimbusAudioNative.requestAudioPermission();
      if (!perm.granted) {
        setImportSummary('Android audio storage permission was denied.');
        return;
      }
      const picked =
        mode === 'folder'
          ? await NimbusAudioNative.pickMusicFolder()
          : await NimbusAudioNative.pickLocalAudioFiles();
      const playlistId = resolveTargetPlaylist();
      const res = await importNativeLocalTracks(picked.files || [], playlistId);
      setImportSummary(
        `Added ${res.imported.length} device track${res.imported.length === 1 ? '' : 's'}${
          res.skippedDuplicates > 0 ? ` • ${res.skippedDuplicates} duplicates skipped` : ''
        }`
      );
    } catch (err) {
      setImportSummary(err instanceof Error ? err.message : 'Android picker unavailable.');
    }
  };

  const handleAppleMusicSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!amQuery.trim()) return;
    setAmLoading(true);
    setAmError(null);
    const res = await appleMusicService.searchCatalog(
      amQuery,
      appleMusicState.storefront || 'us',
      15
    );
    setAmResults(res.tracks);
    if (res.error) setAmError(res.error);
    setAmLoading(false);
  };

  return (
    <AnimatePresence>
      {isAddMusicOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
          onClick={() => setAddMusicOpen(false)}
        >
          <motion.div
            initial={{ scale: 0.95, y: 14 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.95, y: 14 }}
            transition={{ duration: 0.2 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl glass-dark rounded-3xl border border-white/10 shadow-2xl p-5 sm:p-6 max-h-[90vh] overflow-y-auto space-y-5"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-2xl bg-gradient-to-tr from-[#fa405e] to-[#8b5cf6] flex items-center justify-center shadow-lg shadow-[#fa405e]/20">
                  <Plus className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h2 className="font-display text-base sm:text-lg font-extrabold text-white">
                    Add Music to Nimbus
                  </h2>
                  <p className="text-[11px] font-mono text-zinc-400">
                    Import offline audio files, folders, or search licensed Apple Music
                  </p>
                </div>
              </div>
              <button
                onClick={() => setAddMusicOpen(false)}
                className="p-2 rounded-full text-zinc-400 hover:text-white hover:bg-white/10"
                aria-label="Close Add Music modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* 4 Source Tabs */}
            <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-2xl bg-white/[0.04] border border-white/10">
              {(
                [
                  { id: 'files', label: 'Import Files', icon: FileAudio },
                  { id: 'folder', label: 'Import Folder', icon: FolderOpen },
                  { id: 'drop', label: 'Drag & Drop', icon: UploadCloud },
                  { id: 'apple_music', label: 'Apple Music', icon: Music2 },
                ] as const
              ).map((t) => {
                const Icon = t.icon;
                const active = activeTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveTab(t.id)}
                    className={`flex-1 min-w-[115px] py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                      active
                        ? 'bg-gradient-to-r from-[#fa405e] to-[#8b5cf6] text-white shadow'
                        : 'text-zinc-400 hover:text-white hover:bg-white/[0.05]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Target Playlist Selector (for local imports) */}
            {activeTab !== 'apple_music' && (
              <div className="p-3.5 rounded-2xl bg-white/[0.04] border border-white/10 space-y-2">
                <label className="block text-[11px] font-mono uppercase tracking-wider text-zinc-400">
                  Also add imported tracks to playlist (optional)
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <select
                    value={targetPlaylistId}
                    onChange={(e) => setTargetPlaylistId(e.target.value)}
                    className="flex-1 px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs text-white outline-none focus:border-[#fa405e]"
                  >
                    <option value="">Library Only (Local Audio)</option>
                    {playlists.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.tracks.length} tracks)
                      </option>
                    ))}
                    <option value="__new__">+ Create New Playlist...</option>
                  </select>

                  {targetPlaylistId === '__new__' && (
                    <input
                      type="text"
                      value={newPlaylistName}
                      onChange={(e) => setNewPlaylistName(e.target.value)}
                      placeholder="New playlist name..."
                      className="flex-1 px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs text-white placeholder:text-zinc-500 outline-none focus:border-[#fa405e]"
                    />
                  )}
                </div>
              </div>
            )}

            {/* Tab Content */}
            {activeTab === 'files' && (
              <div className="p-6 rounded-2xl bg-white/[0.03] border border-white/10 text-center space-y-4">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".mp3,.flac,.m4a,.wav,.ogg,.aac,audio/*"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files?.length) {
                      void runBrowserFileImport(e.target.files);
                      e.target.value = '';
                    }
                  }}
                />
                <div className="w-14 h-14 mx-auto rounded-2xl bg-sky-500/15 border border-sky-400/35 flex items-center justify-center">
                  <FileAudio className="w-7 h-7 text-sky-400" />
                </div>
                <div>
                  <h3 className="font-display text-base font-bold text-white">
                    Choose Local Audio Files
                  </h3>
                  <p className="text-xs text-zinc-400 mt-1 max-w-md mx-auto">
                    Select one or more MP3, FLAC, M4A, WAV, OGG, or AAC files. ID3 metadata and cover art are extracted locally and persisted in IndexedDB.
                  </p>
                </div>
                <div className="flex flex-wrap justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-5 py-2.5 rounded-full bg-gradient-to-r from-[#fa405e] to-[#8b5cf6] text-white text-xs font-bold shadow-lg shadow-[#fa405e]/25"
                  >
                    Select Audio Files
                  </button>
                  {isNativeAndroid && (
                    <button
                      type="button"
                      onClick={() => void handleAndroidPickFiles('files')}
                      className="px-5 py-2.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-white text-xs font-semibold flex items-center gap-1.5"
                    >
                      <Smartphone className="w-3.5 h-3.5 text-emerald-400" />
                      Android Media Picker
                    </button>
                  )}
                </div>
              </div>
            )}

            {activeTab === 'folder' && (
              <div className="p-6 rounded-2xl bg-white/[0.03] border border-white/10 text-center space-y-4">
                <input
                  ref={(node) => {
                    folderInputRef.current = node;
                    if (node) {
                      node.setAttribute('webkitdirectory', '');
                      node.setAttribute('directory', '');
                    }
                  }}
                  type="file"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files?.length) {
                      void runBrowserFileImport(e.target.files);
                      e.target.value = '';
                    }
                  }}
                />
                <div className="w-14 h-14 mx-auto rounded-2xl bg-violet-500/15 border border-violet-400/35 flex items-center justify-center">
                  <FolderOpen className="w-7 h-7 text-violet-400" />
                </div>
                <div>
                  <h3 className="font-display text-base font-bold text-white">
                    Scan an Entire Music Folder
                  </h3>
                  <p className="text-xs text-zinc-400 mt-1 max-w-md mx-auto">
                    Imports every supported audio file recursively with automatic duplicate skipping.
                  </p>
                </div>
                <div className="flex flex-wrap justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => folderInputRef.current?.click()}
                    className="px-5 py-2.5 rounded-full bg-gradient-to-r from-[#fa405e] to-[#8b5cf6] text-white text-xs font-bold shadow-lg shadow-[#fa405e]/25"
                  >
                    Choose Folder
                  </button>
                  {isNativeAndroid && (
                    <button
                      type="button"
                      onClick={() => void handleAndroidPickFiles('folder')}
                      className="px-5 py-2.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-white text-xs font-semibold flex items-center gap-1.5"
                    >
                      <Smartphone className="w-3.5 h-3.5 text-emerald-400" />
                      Android SAF Folder
                    </button>
                  )}
                </div>
              </div>
            )}

            {activeTab === 'drop' && (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDraggingBox(true);
                }}
                onDragLeave={() => setIsDraggingBox(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDraggingBox(false);
                  if (e.dataTransfer.files?.length) {
                    void runBrowserFileImport(e.dataTransfer.files);
                  }
                }}
                className={`p-10 rounded-2xl border-2 border-dashed text-center transition-all ${
                  isDraggingBox
                    ? 'border-[#fa405e] bg-[#fa405e]/15'
                    : 'border-white/20 bg-white/[0.02] hover:border-white/35'
                }`}
              >
                <UploadCloud className="w-10 h-10 text-[#fa405e] mx-auto mb-3" />
                <p className="font-display text-sm font-bold text-white">
                  Drag audio files anywhere inside this dropzone
                </p>
                <p className="text-xs text-zinc-400 mt-1">
                  You can also drop files anywhere onto the Nimbus window while using the app.
                </p>
              </div>
            )}

            {activeTab === 'apple_music' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-2xl bg-white/[0.04] border border-white/10">
                  <div className="text-xs">
                    <span className="font-semibold text-white">MusicKit Status: </span>
                    <span className={appleMusicState.authorized ? 'text-emerald-300' : 'text-amber-300'}>
                      {appleMusicState.authorized
                        ? `Authorized (${appleMusicState.storefront.toUpperCase()})`
                        : appleMusicState.configured
                          ? 'Credentials Ready (Not Signed In)'
                          : 'Developer Credentials Missing'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setAddMusicOpen(false);
                      setProviderSettingsOpen(true);
                    }}
                    className="px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-[11px] font-semibold text-white flex items-center gap-1.5"
                  >
                    <KeyRound className="w-3 h-3 text-[#fa405e]" />
                    Provider Settings
                  </button>
                </div>

                <form onSubmit={handleAppleMusicSearch} className="flex gap-2">
                  <div className="flex-1 flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-black/50 border border-white/15 focus-within:border-[#fa405e]">
                    <Search className="w-4 h-4 text-[#fa405e]" />
                    <input
                      type="text"
                      value={amQuery}
                      onChange={(e) => setAmQuery(e.target.value)}
                      placeholder="Search Apple Music catalog..."
                      className="flex-1 bg-transparent text-xs sm:text-sm text-white placeholder:text-zinc-500 outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={amLoading}
                    className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#fa405e] to-[#8b5cf6] text-xs font-bold text-white"
                  >
                    {amLoading ? 'Searching...' : 'Search'}
                  </button>
                </form>

                {amError && (
                  <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-400/35 text-xs text-amber-200 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <span>{amError}</span>
                  </div>
                )}

                {amResults.length > 0 && (
                  <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
                    {amResults.map((track) => (
                      <div
                        key={track.id}
                        className="p-2.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 flex items-center justify-between gap-2.5"
                      >
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          <div className="w-10 h-10 rounded-lg overflow-hidden shrink-0">
                            <SongArtwork track={track} className="w-full h-full" showVinylEffect={false} />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="text-xs font-semibold text-white truncate">
                                {track.name}
                              </span>
                              <SourceBadge track={track} />
                            </div>
                            <div className="text-[11px] text-zinc-400 truncate">
                              {track.artists} {track.album ? `• ${track.album}` : ''}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => void setTrack(track, true, true)}
                            className="p-1.5 rounded-lg bg-[#fa405e] text-white"
                            title="Play Now"
                          >
                            <Play className="w-3.5 h-3.5 fill-white" />
                          </button>
                          <button
                            type="button"
                            onClick={() => addToQueue(track)}
                            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-zinc-200"
                            title="Add to Queue"
                          >
                            <ListPlus className="w-3.5 h-3.5" />
                          </button>
                          {playlists[0] && (
                            <button
                              type="button"
                              onClick={() => addTrackToPlaylist(playlists[0].id, track)}
                              className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-zinc-200"
                              title={`Add to ${playlists[0].name}`}
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Import Progress Bar */}
            {importProgress && (
              <div className="p-3.5 rounded-2xl bg-white/[0.05] border border-white/10 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono text-zinc-200 truncate">
                    Importing {importProgress.current} of {importProgress.total}: {importProgress.fileName}
                  </span>
                  <span className="font-mono text-[#fa405e] font-bold">
                    {Math.round((importProgress.current / Math.max(1, importProgress.total)) * 100)}%
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-[#fa405e] to-[#8b5cf6] transition-all duration-150"
                    style={{
                      width: `${Math.round((importProgress.current / Math.max(1, importProgress.total)) * 100)}%`,
                    }}
                  />
                </div>
              </div>
            )}

            {/* Summary Toast */}
            {importSummary && (
              <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-400/35 text-xs text-emerald-200 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>{importSummary}</span>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
