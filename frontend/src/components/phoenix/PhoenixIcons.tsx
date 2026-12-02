import React from 'react';

export const NimbusWordmark: React.FC<{ className?: string }> = ({ className = '' }) => (
  <span
    className={`relative inline-flex items-center font-geometric font-bold uppercase tracking-[0.06em] text-white select-none leading-none ${className}`}
  >
    <span className="relative inline-block">
      NIMBU
      <span className="relative inline-block">
        S
        {/* Subtle geometric slice accent echoing the reference cut typography */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -left-0.5 right-0 top-[47%] h-[2px] -rotate-12 bg-black/80"
        />
      </span>
    </span>
  </span>
);

export const PhoenixSpectrumIcon: React.FC<{
  className?: string;
  active?: boolean;
}> = ({ className = 'w-5 h-5', active = false }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    className={`${className} transition-opacity duration-200 ${active ? 'opacity-100 text-[#028ac4]' : 'opacity-80'}`}
    aria-hidden="true"
  >
    <rect x="2.5" y="9" width="1.6" height="6" rx="0.8" fill="currentColor" />
    <rect x="6" y="6.5" width="1.6" height="11" rx="0.8" fill="currentColor" />
    <rect x="9.5" y="4" width="1.6" height="16" rx="0.8" fill="currentColor" />
    <rect x="13" y="2.5" width="1.6" height="19" rx="0.8" fill="currentColor" />
    <rect x="16.5" y="5" width="1.6" height="14" rx="0.8" fill="currentColor" />
    <rect x="20" y="8" width="1.6" height="8" rx="0.8" fill="currentColor" />
  </svg>
);

export const PhoenixLyricsIcon: React.FC<{
  className?: string;
  active?: boolean;
}> = ({ className = 'w-5 h-5', active = false }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    className={className}
    aria-hidden="true"
  >
    <path
      d="M5 4h14a3 3 0 0 1 3 3v8.5a3 3 0 0 1-3 3H10l-4.5 3.3A.6.6 0 0 1 4.5 21.3V18.4A3 3 0 0 1 2 15.5V7a3 3 0 0 1 3-3Z"
      fill="currentColor"
      fillOpacity={active ? 1 : 0.42}
    />
    <path
      d="M8.8 9.2h2v2.4a2.2 2.2 0 0 1-1.6 2.1l-.4-.8c.6-.2.9-.7.9-1.2H8.8V9.2Zm4.4 0h2v2.4a2.2 2.2 0 0 1-1.6 2.1l-.4-.8c.6-.2.9-.7.9-1.2h-.9V9.2Z"
      fill={active ? '#08080a' : '#000000'}
    />
  </svg>
);
