import React from 'react';
import { Home, Compass, Library, Search } from 'lucide-react';
import { usePlayerStore } from '../store/usePlayerStore';

export const MobileNav: React.FC = () => {
  const { activeView, setActiveView, setSearchOpen, isSearchOpen } = usePlayerStore();

  const items = [
    { id: 'home' as const, label: 'Home', icon: Home, onClick: () => setActiveView('home') },
    { id: 'explore' as const, label: 'Explore', icon: Compass, onClick: () => setActiveView('explore') },
    { id: 'library' as const, label: 'Library', icon: Library, onClick: () => setActiveView('library') },
    { id: 'search' as const, label: 'Search', icon: Search, onClick: () => setSearchOpen(true) },
  ];

  return (
    <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-14 bg-[#08080a]/95 backdrop-blur-xl border-t border-white/10 px-2 grid grid-cols-4 items-center select-none">
      {items.map((item) => {
        const Icon = item.icon;
        const active =
          item.id === 'search' ? isSearchOpen : !isSearchOpen && activeView === item.id;
        return (
          <button
            key={item.id}
            onClick={item.onClick}
            className={`flex flex-col items-center justify-center gap-0.5 py-1 transition-colors ${
              active ? 'text-[#fa405e]' : 'text-zinc-400 hover:text-white'
            }`}
          >
            <Icon className="w-4 h-4" />
            <span className="text-[10px] font-medium">{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
};
