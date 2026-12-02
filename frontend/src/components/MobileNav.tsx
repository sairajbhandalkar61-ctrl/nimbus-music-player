import React from 'react';
import { Home, Compass, Library, Download } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { usePlayerStore } from '../store/usePlayerStore';

export const MobileNav: React.FC = () => {
  const { activeView, libraryTab, isSearchOpen, offlineCount, setActiveView, setLibraryTab, setSearchOpen } =
    usePlayerStore(
      useShallow((s) => ({
        activeView: s.activeView,
        libraryTab: s.libraryTab,
        isSearchOpen: s.isSearchOpen,
        offlineCount: s.offlineTracks.length,
        setActiveView: s.setActiveView,
        setLibraryTab: s.setLibraryTab,
        setSearchOpen: s.setSearchOpen,
      }))
    );

  const items = [
    {
      id: 'home' as const,
      label: 'Home',
      icon: Home,
      active: !isSearchOpen && activeView === 'home',
      onClick: () => {
        setSearchOpen(false);
        setActiveView('home');
      },
    },
    {
      id: 'explore' as const,
      label: 'Explore',
      icon: Compass,
      active: !isSearchOpen && activeView === 'explore',
      onClick: () => {
        setSearchOpen(false);
        setActiveView('explore');
      },
    },
    {
      id: 'library' as const,
      label: 'Library',
      icon: Library,
      active: !isSearchOpen && activeView === 'library' && libraryTab !== 'downloaded',
      onClick: () => {
        setSearchOpen(false);
        if (libraryTab === 'downloaded') setLibraryTab('playlists');
        setActiveView('library');
      },
    },
    {
      id: 'downloads' as const,
      label: 'Downloads',
      icon: Download,
      badge: offlineCount,
      active: !isSearchOpen && activeView === 'library' && libraryTab === 'downloaded',
      onClick: () => {
        setSearchOpen(false);
        setLibraryTab('downloaded');
        setActiveView('library');
      },
    },
  ];

  return (
    <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-14 bg-[#08080a]/95 backdrop-blur-xl border-t border-white/10 px-2 grid grid-cols-4 items-center select-none">
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <button
            key={item.id}
            onClick={item.onClick}
            className={`relative flex flex-col items-center justify-center gap-0.5 py-1 transition-colors ${
              item.active ? 'text-[#fa405e]' : 'text-zinc-400 hover:text-white'
            }`}
          >
            <div className="relative">
              <Icon className="w-4 h-4" />
              {typeof item.badge === 'number' && item.badge > 0 && (
                <span className="absolute -top-1.5 -right-2.5 min-w-[14px] h-3.5 px-1 rounded-full bg-emerald-500 text-[8px] font-mono font-bold text-zinc-950 flex items-center justify-center">
                  {item.badge}
                </span>
              )}
            </div>
            <span className="text-[10px] font-medium">{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
};
