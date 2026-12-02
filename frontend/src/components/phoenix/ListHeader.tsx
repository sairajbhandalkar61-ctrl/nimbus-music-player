import React, { useEffect, useRef, useState } from 'react';
import { Check, ListFilter, Play, Shuffle } from 'lucide-react';
import { SortSpec } from '../../types';

interface SortOption {
  value: string;
  label: string;
}

interface ListHeaderProps {
  count: number;
  labelSingular?: string;
  labelPlural?: string;
  onShuffle: () => void;
  onPlayAll: () => void;
  sortSpec?: SortSpec<string>;
  sortOptions?: SortOption[];
  onSortChange?: (next: SortSpec<string>) => void;
  hideSort?: boolean;
  rightExtra?: React.ReactNode;
}

export const ListHeader: React.FC<ListHeaderProps> = ({
  count,
  labelSingular = 'Track',
  labelPlural = 'Tracks',
  onShuffle,
  onPlayAll,
  sortSpec,
  sortOptions = [
    { value: 'title', label: 'Title' },
    { value: 'date', label: 'Date' },
    { value: 'album', label: 'Album' },
    { value: 'artist', label: 'Artist' },
  ],
  onSortChange,
  hideSort = false,
  rightExtra,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const close = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', close);
    return () => window.removeEventListener('mousedown', close);
  }, [menuOpen]);

  return (
    <div className="phoenix-glass-header relative z-20 h-10 px-3 sm:px-5 flex items-center justify-between text-white select-none">
      {/* Left: Sort Menu + Count */}
      <div className="flex items-center gap-2 min-w-0" ref={menuRef}>
        {!hideSort && sortSpec && onSortChange && (
          <div className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              className="p-1.5 -ml-1 rounded-md text-white/85 hover:text-white hover:bg-white/10 transition-colors"
              title="Sort tracks"
              aria-label="Sort list"
            >
              <ListFilter className="w-[18px] h-[18px]" />
            </button>

            {menuOpen && (
              <div className="absolute left-0 top-full mt-1.5 w-44 py-1.5 rounded-md bg-black/90 backdrop-blur-2xl border border-white/15 shadow-2xl z-50 text-xs">
                {sortOptions.map((opt) => {
                  const selected = sortSpec.by === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        onSortChange({ by: opt.value, dir: sortSpec.dir });
                        setMenuOpen(false);
                      }}
                      className="w-full px-3 py-1.5 text-left flex items-center justify-between text-white/90 hover:bg-white/10 transition-colors"
                    >
                      <span>{opt.label}</span>
                      {selected && <Check className="w-3.5 h-3.5 text-[#1DB954]" />}
                    </button>
                  );
                })}
                <div className="my-1 border-t border-white/15" />
                {(['asc', 'desc'] as const).map((dir) => {
                  const selected = sortSpec.dir === dir;
                  return (
                    <button
                      key={dir}
                      type="button"
                      onClick={() => {
                        onSortChange({ by: sortSpec.by, dir });
                        setMenuOpen(false);
                      }}
                      className="w-full px-3 py-1.5 text-left flex items-center justify-between text-white/90 hover:bg-white/10 transition-colors"
                    >
                      <span>{dir === 'asc' ? 'Ascending' : 'Descending'}</span>
                      {selected && <Check className="w-3.5 h-3.5 text-[#1DB954]" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        <span className="text-[14px] sm:text-[15px] font-urban font-normal tracking-tight text-white/95 truncate">
          {count} {count === 1 ? labelSingular : labelPlural}
        </span>
      </div>

      {/* Right: Optional action + Shuffle + Play */}
      <div className="flex items-center gap-3 flex-shrink-0">
        {rightExtra}
        <button
          type="button"
          onClick={onShuffle}
          className="flex items-center gap-1.5 text-[14px] font-urban font-normal text-white/95 hover:text-white active:scale-95 transition-all"
          title="Shuffle Play"
        >
          <Shuffle className="w-4 h-4" />
          <span>Shuffle</span>
        </button>

        <button
          type="button"
          onClick={onPlayAll}
          className="p-1.5 -mr-1 rounded-full text-white hover:bg-white/10 active:scale-90 transition-all"
          title="Play All"
          aria-label="Play All"
        >
          <Play className="w-4 h-4 fill-current" />
        </button>
      </div>
    </div>
  );
};
