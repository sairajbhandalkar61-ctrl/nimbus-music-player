import React, { useState } from 'react';
import {
  Menu,
  Home,
  Compass,
  Library,
  Plus,
  Heart,
  ListMusic,
  Download,
  Settings,
  Music2,
} from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { usePlayerStore } from '../store/usePlayerStore';

export const Sidebar: React.FC = () => {
  const {
    activeView,
    phoenixTab,
    sidebarCollapsed,
    toggleSidebar,
    setActiveView,
    setPhoenixTab,
    setLibraryTab,
    setAddMusicOpen,
    setSettingsOpen,
    playlists,
    likedTracks,
    offlineTracks,
    selectedPlaylistId,
    openPlaylist,
    openAddPlaylistModal,
  } = usePlayerStore(
    useShallow((s) => ({
      activeView: s.activeView,
      phoenixTab: s.phoenixTab,
      sidebarCollapsed: s.sidebarCollapsed,
      toggleSidebar: s.toggleSidebar,
      setActiveView: s.setActiveView,
      setPhoenixTab: s.setPhoenixTab,
      setLibraryTab: s.setLibraryTab,
      setAddMusicOpen: s.setAddMusicOpen,
      setSettingsOpen: s.setSettingsOpen,
      playlists: s.playlists,
      likedTracks: s.likedTracks,
      offlineTracks: s.offlineTracks,
      selectedPlaylistId: s.selectedPlaylistId,
      openPlaylist: s.openPlaylist,
      openAddPlaylistModal: s.openAddPlaylistModal,
    }))
  );

  const [isCreating, setIsCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const createPlaylist = usePlayerStore((s) => s.createPlaylist);
  const currentTrack = usePlayerStore((s) => s.currentTrack);

  const navItems: Array<{
    id: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    active: boolean;
    onClick: () => void;
  }> = [
    {
      id: 'mansion',
      label: 'Mansion',
      icon: Home,
      active: activeView === 'home' && phoenixTab === 'mansion',
      onClick: () => setPhoenixTab('mansion'),
    },
    {
      id: 'tracks',
      label: 'Tracks',
      icon: Music2,
      active: activeView === 'home' && phoenixTab === 'tracks',
      onClick: () => setPhoenixTab('tracks'),
    },
    {
      id: 'discover',
      label: 'Discover',
      icon: Compass,
      active: activeView === 'explore' || phoenixTab === 'discover',
      onClick: () => setPhoenixTab('discover'),
    },
    {
      id: 'library',
      label: 'Library & Studio',
      icon: Library,
      active: activeView === 'library',
      onClick: () => setActiveView('library'),
    },
  ];

  const handleQuickCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const created = createPlaylist(newName, currentTrack || undefined);
    setNewName('');
    setIsCreating(false);
    if (created) {
      openPlaylist(created.id);
    }
  };

  return (
    <aside
      className={`hidden md:flex flex-col flex-shrink-0 h-full bg-white/[0.03] backdrop-blur-2xl border-r border-white/10 transition-all duration-300 select-none pb-24 ${
        sidebarCollapsed ? 'w-[72px]' : 'w-60'
      }`}
    >
      {/* Top Hamburger + N I M B U S Brand */}
      <div className="h-16 px-4 flex items-center gap-3 border-b border-white/10">
        <button
          onClick={toggleSidebar}
          className="p-2 rounded-xl text-zinc-300 hover:text-white hover:bg-white/10 transition-colors flex-shrink-0"
          title={sidebarCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
          aria-label="Toggle sidebar"
        >
          <Menu className="w-5 h-5" />
        </button>

        {!sidebarCollapsed && (
          <button
            onClick={() => setPhoenixTab('tracks')}
            className="flex items-center gap-2 min-w-0 group"
          >
            <span className="w-2.5 h-2.5 rounded-full bg-[#1DB954] shadow-[0_0_10px_rgba(29,185,84,0.85)] group-hover:scale-125 transition-transform flex-shrink-0" />
            <span className="font-geometric text-sm font-bold tracking-[0.24em] text-white truncate">
              NIMBUS
            </span>
          </button>
        )}
      </div>

      {/* Primary Nav Links */}
      <nav className="p-2.5 space-y-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = item.active;
          return (
            <button
              key={item.id}
              onClick={item.onClick}
              title={item.label}
              className={`w-full px-3 py-2.5 rounded-xl flex items-center gap-3.5 text-sm font-medium transition-all ${
                isActive
                  ? 'bg-white/15 text-white border border-white/15 font-semibold'
                  : 'text-zinc-400 hover:text-white hover:bg-white/[0.06] border border-transparent'
              } ${sidebarCollapsed ? 'justify-center px-0' : ''}`}
            >
              <Icon className={`w-5 h-5 flex-shrink-0 ${isActive ? 'text-[#1DB954]' : ''}`} />
              {!sidebarCollapsed && <span>{item.label}</span>}
            </button>
          );
        })}
      </nav>

      <div className="mx-3 my-1 border-t border-white/10" />

      {/* + New Playlist Button */}
      <div className="px-2.5 py-1.5">
        {isCreating && !sidebarCollapsed ? (
          <form onSubmit={handleQuickCreate} className="space-y-1.5 p-2 rounded-xl bg-white/[0.06] border border-white/10">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Playlist name..."
              autoFocus
              className="w-full px-2.5 py-1.5 rounded-lg bg-black/50 border border-white/15 text-xs text-white placeholder:text-zinc-500 outline-none focus:border-[#fa405e]"
            />
            <div className="flex gap-1.5">
              <button
                type="submit"
                className="flex-1 py-1 rounded-lg bg-gradient-to-r from-[#fa405e] to-[#8b5cf6] text-white text-[11px] font-bold"
              >
                Create
              </button>
              <button
                type="button"
                onClick={() => setIsCreating(false)}
                className="px-2.5 py-1 rounded-lg bg-white/10 text-zinc-300 text-[11px]"
              >
                Cancel
              </button>
            </div>
          </form>
        ) : (
          <button
            onClick={() => {
              if (sidebarCollapsed) {
                openAddPlaylistModal(true, { prefillTrack: currentTrack });
              } else {
                setIsCreating(true);
              }
            }}
            title="New Playlist"
            className={`w-full py-2 rounded-full bg-white/[0.07] hover:bg-white/[0.14] border border-white/10 text-xs font-semibold text-white flex items-center gap-2 transition-colors ${
              sidebarCollapsed ? 'justify-center px-0' : 'px-3.5'
            }`}
          >
            <Plus className="w-4 h-4 text-[#1DB954] flex-shrink-0" />
            {!sidebarCollapsed && <span>New Playlist</span>}
          </button>
        )}

        <button
          onClick={() => setAddMusicOpen(true)}
          title="Add Music (Import Files / Apple Music)"
          className={`mt-2 w-full py-2 rounded-full bg-[#1DB954]/90 hover:brightness-110 text-xs font-bold text-black flex items-center gap-2 transition-all ${
            sidebarCollapsed ? 'justify-center px-0' : 'px-3.5'
          }`}
        >
          <Plus className="w-4 h-4 flex-shrink-0" />
          {!sidebarCollapsed && <span>Add Music</span>}
        </button>

        <button
          onClick={() => setSettingsOpen(true, 'main')}
          title="Phoenix Settings & Customization"
          className={`mt-2 w-full py-2 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs font-semibold text-white/85 flex items-center gap-2 transition-colors ${
            sidebarCollapsed ? 'justify-center px-0' : 'px-3.5'
          }`}
        >
          <Settings className="w-4 h-4 text-[#02c9d3] flex-shrink-0" />
          {!sidebarCollapsed && <span>Settings</span>}
        </button>
      </div>

      {/* Scrollable Pinned / Saved Playlists */}
      <div className="flex-1 overflow-y-auto px-2.5 py-1.5 space-y-1">
        <button
          onClick={() => {
            setActiveView('library');
            setLibraryTab('liked');
          }}
          title="Liked Songs"
          className={`w-full px-2.5 py-2 rounded-xl flex items-center gap-3 text-left hover:bg-white/[0.07] transition-colors ${
            sidebarCollapsed ? 'justify-center px-0' : ''
          }`}
        >
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#fa405e] to-[#8b5cf6] flex items-center justify-center flex-shrink-0 shadow">
            <Heart className="w-3.5 h-3.5 text-white fill-white" />
          </div>
          {!sidebarCollapsed && (
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-white truncate">Liked Songs</div>
              <div className="text-[10px] font-mono text-zinc-500">{likedTracks.length} tracks</div>
            </div>
          )}
        </button>

        <button
          onClick={() => {
            setActiveView('library');
            setLibraryTab('downloaded');
          }}
          title="Downloaded Offline"
          className={`w-full px-2.5 py-2 rounded-xl flex items-center gap-3 text-left hover:bg-white/[0.07] transition-colors ${
            sidebarCollapsed ? 'justify-center px-0' : ''
          }`}
        >
          <div className="w-8 h-8 rounded-lg bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center flex-shrink-0">
            <Download className="w-3.5 h-3.5 text-emerald-400" />
          </div>
          {!sidebarCollapsed && (
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-white truncate">Downloaded</div>
              <div className="text-[10px] font-mono text-zinc-500">{offlineTracks.length} cached</div>
            </div>
          )}
        </button>

        {playlists.map((pl) => {
          const active = activeView === 'playlist' && selectedPlaylistId === pl.id;
          return (
            <button
              key={pl.id}
              onClick={() => openPlaylist(pl.id)}
              title={pl.name}
              className={`w-full px-2.5 py-2 rounded-xl flex items-center gap-3 text-left transition-colors ${
                active ? 'bg-white/15 text-white' : 'hover:bg-white/[0.07] text-zinc-300'
              } ${sidebarCollapsed ? 'justify-center px-0' : ''}`}
            >
              <div className="w-8 h-8 rounded-lg bg-white/[0.06] border border-white/10 flex items-center justify-center flex-shrink-0">
                <ListMusic className="w-3.5 h-3.5 text-[#8b5cf6]" />
              </div>
              {!sidebarCollapsed && (
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-white truncate">{pl.name}</div>
                  <div className="text-[10px] font-mono text-zinc-500">{pl.tracks.length} tracks</div>
                </div>
              )}
            </button>
          );
        })}
      </div>
    </aside>
  );
};
