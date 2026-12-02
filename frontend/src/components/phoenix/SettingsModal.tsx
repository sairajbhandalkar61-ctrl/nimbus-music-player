import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronRight,
  Folder,
  Image as ImageIcon,
  Lock,
  Pencil,
  RotateCcw,
  Settings,
  ShieldCheck,
  Sliders,
} from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { usePlayerStore } from '../../store/usePlayerStore';
import {
  BackgroundMode,
  MiniPlayerProgressMode,
  PerformanceMode,
  SettingsPageId,
} from '../../types';

const CHANGELOG_ENTRIES = [
  {
    version: 'NIMBUS × PHOENIX — 3.0',
    items: [
      'Full glassmorphic Phoenix spatial UI layered seamlessly over Nimbus audio engine.',
      'Dual Now Playing (Sky Blur & Classic Isolated Color) + Classix/Moderna Mini-Player.',
      'Real Web Audio Ringtone Cutter & Fade-In WAV Exporter, Tag Editor & 1080×2400 Wallpaper Maker.',
      '28 bundled offline tracks across 15 genres (<30 MB APK), 114-genre catalog, Audius, Radio & YouTube.',
    ],
  },
  {
    version: 'EPHEMERAL — 2.4.0 (Reference)',
    items: [
      'Dynamic glass blur, opacity, and shadow customization with live 16:9 preview.',
      'Now Playing Sky full-bleed blurred cover art, gradient-masked lyrics & audiophile telemetry.',
      'Smart Hold Action Sheet, Wallpaper Export, Custom Scan Directories & 30 Seconds Filter.',
    ],
  },
  {
    version: 'PERSEUS / FORTRESS — 2.3.0 / 2.2.0',
    items: ['Adaptive artwork color isolation, Privacy Isolation mode & circular Visualizer dial.'],
  },
  {
    version: 'FALL / HERTZ — 2.1.0 / 2.0.0',
    items: ['Custom default artwork picker, selectable glass aesthetics, and fluid bouncing scroll.'],
  },
];

const QUOTES = [
  'Without music, life would be a mistake. — Friedrich Nietzsche',
  'Where words fail, music speaks. — Hans Christian Andersen',
  'Music gives a soul to the universe, wings to the mind. — Plato',
  'One good thing about music, when it hits you, you feel no pain. — Bob Marley',
];

const OPEN_LICENSES = [
  { name: 'The Phoenix Project (Reference Design)', detail: 'GNU GPL v3.0 — UI & Feature Inspiration (Shaan Faydh)' },
  { name: 'Nimbus Built-In Music Pack', detail: 'CC BY 4.0 / CC0 1.0 Public Domain (28 Curated Multi-Genre Tracks)' },
  { name: 'Urbanist & Raleway Typefaces', detail: 'SIL Open Font License 1.1' },
  { name: 'React, Vite, Zustand & Tailwind CSS', detail: 'MIT License' },
  { name: 'Capacitor Android Runtime', detail: 'MIT License' },
  { name: 'Lucide Icons & Framer Motion', detail: 'ISC / MIT License' },
];

const CurvedHeader: React.FC<{
  title: string;
  onBack: () => void;
  badgeIcon: React.ReactNode;
}> = ({ title, onBack, badgeIcon }) => (
  <div className="relative mb-12 flex-shrink-0">
    <div className="bg-white text-black h-36 sm:h-40 rounded-b-[28px] shadow-[0_8px_28px_rgba(0,0,0,0.45)] px-4 flex flex-col items-center justify-center relative">
      <button
        type="button"
        onClick={onBack}
        className="absolute left-3 top-4 p-2 rounded-full text-black/80 hover:bg-black/10 transition-colors"
        aria-label="Back"
      >
        <ArrowLeft className="w-5 h-5" />
      </button>
      <h1 className="font-geometric text-3xl sm:text-4xl font-bold tracking-[0.14em] text-black">
        {title}
      </h1>
    </div>
    <div className="absolute left-1/2 -translate-x-1/2 -bottom-7 w-14 h-14 rounded-full bg-black shadow-xl flex items-center justify-center">
      {badgeIcon}
    </div>
  </div>
);

const GlassCheckRow: React.FC<{
  title: string;
  subtitle: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  trailingExtra?: React.ReactNode;
}> = ({ title, subtitle, checked, onChange, trailingExtra }) => (
  <div
    onClick={() => onChange(!checked)}
    className="phoenix-glass rounded-[12px] px-4 py-3.5 flex items-center justify-between gap-3 cursor-pointer hover:bg-white/[0.06] transition-colors"
  >
    <div className="min-w-0 flex-1">
      <div className="text-[15px] font-urban font-semibold text-white">{title}</div>
      <div className="text-xs font-urban text-white/55 mt-0.5">{subtitle}</div>
    </div>
    <div className="flex items-center gap-2 flex-shrink-0">
      {trailingExtra}
      <div
        className={`w-5 h-5 rounded-[4px] border flex items-center justify-center transition-colors ${
          checked ? 'bg-[#1DB954] border-[#1DB954] text-black' : 'border-white/35 bg-transparent'
        }`}
      >
        {checked && <Check className="w-3.5 h-3.5 stroke-[3]" />}
      </div>
    </div>
  </div>
);

export const SettingsModal: React.FC = () => {
  const {
    isSettingsOpen,
    settingsPage,
    setSettingsOpen,
    setSettingsPage,
    phoenixSettings,
    updatePhoenixSettings,
    resetGlassSettings,
    performanceMode,
    setPerformanceMode,
    sidebarCollapsed,
    toggleSidebar,
    hiddenTrackIds,
    unhideAllTracks,
    catalogTracks,
    localTracks,
    setEqOpen,
    setProviderSettingsOpen,
    showToast,
  } = usePlayerStore(
    useShallow((s) => ({
      isSettingsOpen: s.isSettingsOpen,
      settingsPage: s.settingsPage,
      setSettingsOpen: s.setSettingsOpen,
      setSettingsPage: s.setSettingsPage,
      phoenixSettings: s.phoenixSettings,
      updatePhoenixSettings: s.updatePhoenixSettings,
      resetGlassSettings: s.resetGlassSettings,
      performanceMode: s.performanceMode,
      setPerformanceMode: s.setPerformanceMode,
      sidebarCollapsed: s.sidebarCollapsed,
      toggleSidebar: s.toggleSidebar,
      hiddenTrackIds: s.hiddenTrackIds,
      unhideAllTracks: s.unhideAllTracks,
      catalogTracks: s.catalogTracks,
      localTracks: s.localTracks,
      setEqOpen: s.setEqOpen,
      setProviderSettingsOpen: s.setProviderSettingsOpen,
      showToast: s.showToast,
    }))
  );

  const [quoteIdx, setQuoteIdx] = useState(0);
  const [customFolderInput, setCustomFolderInput] = useState('');

  const discoveredFolders = useMemo(() => {
    const set = new Set<string>(['nimbus_builtin', 'local', 'Music', 'Downloads']);
    for (const t of [...catalogTracks, ...localTracks]) {
      if (t.folder) set.add(t.folder);
      if (t.genre) set.add(t.genre);
    }
    return Array.from(set).filter((f) => !f.toLowerCase().includes('/android'));
  }, [catalogTracks, localTracks]);

  if (!isSettingsOpen) return null;

  const handleDefaultArtPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        updatePhoenixSettings({ defaultArtworkUrl: reader.result });
        showToast('Custom default artwork saved', 'success');
      }
    };
    reader.readAsDataURL(file);
  };

  const toggleFolderSelection = (folder: string) => {
    const cur = phoenixSettings.selectedFolders;
    const next = cur.includes(folder) ? cur.filter((f) => f !== folder) : [...cur, folder];
    updatePhoenixSettings({ selectedFolders: next });
  };

  const goBack = () => {
    if (settingsPage === 'glass') setSettingsPage('interface');
    else if (settingsPage === 'directories') setSettingsPage('misc');
    else if (settingsPage === 'licenses') setSettingsPage('about');
    else if (settingsPage !== 'main') setSettingsPage('main');
    else setSettingsOpen(false);
  };

  const subPageBar = (title: string, rightAction?: React.ReactNode) => (
    <header className="h-14 px-4 sm:px-6 flex items-center justify-between border-b border-white/10 flex-shrink-0">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={goBack}
          className="p-2 -ml-2 rounded-full text-white hover:bg-white/10"
          aria-label="Back"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h2 className="text-lg font-urban font-semibold tracking-wide text-white uppercase">
          {title}
        </h2>
      </div>
      {rightAction}
    </header>
  );

  return (
    <div className="fixed inset-0 z-[78] bg-black/92 backdrop-blur-2xl text-white flex flex-col overflow-hidden select-none">
      {/* MAIN SETTINGS HUB matching settings.dart */}
      {settingsPage === 'main' && (
        <div className="flex-1 flex flex-col overflow-y-auto">
          <CurvedHeader
            title="SETTINGS"
            onBack={() => setSettingsOpen(false)}
            badgeIcon={<Settings className="w-8 h-8 text-[#02c9d3] animate-[spin_10s_linear_infinite]" />}
          />

          <div className="flex-1 flex flex-col items-center justify-center px-6 pb-12 space-y-6 max-w-md mx-auto w-full">
            {(
              [
                { id: 'interface', label: 'INTERFACE' },
                { id: 'misc', label: 'MISCELLANEOUS' },
                { id: 'privacy', label: 'PRIVACY' },
                { id: 'changelogs', label: 'CHANGELOGS' },
                { id: 'about', label: 'PHOENIX × NIMBUS' },
              ] as Array<{ id: SettingsPageId; label: string }>
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setSettingsPage(item.id)}
                className="w-full py-3.5 text-center text-xl sm:text-2xl font-urban font-normal tracking-wider text-white/90 hover:text-white hover:scale-[1.03] transition-all"
              >
                {item.label}
              </button>
            ))}

            <div className="w-full pt-4 border-t border-white/10 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  setSettingsOpen(false);
                  setEqOpen(true);
                }}
                className="phoenix-glass py-3 px-3 rounded-[12px] text-xs font-urban font-semibold text-white/85 hover:text-white inline-flex items-center justify-center gap-1.5"
              >
                <Sliders className="w-4 h-4 text-[#1DB954]" />
                <span>Audio EQ &amp; DSP</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSettingsOpen(false);
                  setProviderSettingsOpen(true);
                }}
                className="phoenix-glass py-3 px-3 rounded-[12px] text-xs font-urban font-semibold text-white/85 hover:text-white inline-flex items-center justify-center gap-1.5"
              >
                <ShieldCheck className="w-4 h-4 text-[#02c9d3]" />
                <span>Providers &amp; Storage</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* INTERFACE SETTINGS */}
      {settingsPage === 'interface' && (
        <>
          {subPageBar('Interface')}
          <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 max-w-2xl mx-auto w-full space-y-3">
            <button
              type="button"
              onClick={() => setSettingsPage('glass')}
              className="phoenix-glass w-full rounded-[12px] px-4 py-3.5 flex items-center justify-between text-left hover:bg-white/[0.06]"
            >
              <div>
                <div className="text-[15px] font-urban font-semibold text-white">Glass Effect</div>
                <div className="text-xs text-white/55">
                  Adjust blur ({phoenixSettings.glassBlur}px), opacity ({phoenixSettings.glassOpacity}%), shadow ({phoenixSettings.glassShadow}%)
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-white/55" />
            </button>

            <div className="phoenix-glass rounded-[12px] px-4 py-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-[4px] bg-zinc-900 border border-white/15 overflow-hidden flex items-center justify-center flex-shrink-0">
                  {phoenixSettings.defaultArtworkUrl ? (
                    <img src={phoenixSettings.defaultArtworkUrl} alt="Default" className="w-full h-full object-cover" />
                  ) : (
                    <ImageIcon className="w-5 h-5 text-white/45" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="text-[15px] font-urban font-semibold text-white">Default Artwork</div>
                  <div className="text-xs text-white/55">Set custom fallback image for artworkless tracks</div>
                </div>
              </div>
              <div className="flex items-center gap-2 flex-shrink-0">
                {phoenixSettings.defaultArtworkUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      updatePhoenixSettings({ defaultArtworkUrl: null });
                      showToast('Default artwork has been reset', 'info');
                    }}
                    className="px-2.5 py-1 rounded-lg bg-white/10 text-xs text-white/75 hover:text-white"
                  >
                    Reset
                  </button>
                )}
                <label className="px-3 py-1.5 rounded-lg bg-[#1DB954] text-black text-xs font-bold cursor-pointer">
                  Pick
                  <input type="file" accept="image/*" onChange={handleDefaultArtPick} className="hidden" />
                </label>
              </div>
            </div>

            <GlassCheckRow
              title="Fluid"
              subtitle="A fluid bouncing animation on scrolling"
              checked={phoenixSettings.fluidAnimation}
              onChange={(v) => updatePhoenixSettings({ fluidAnimation: v })}
            />

            <GlassCheckRow
              title="Dynamic Background"
              subtitle="Use album art as blurred glass background across screens"
              checked={phoenixSettings.dynamicArtBg}
              onChange={(v) =>
                updatePhoenixSettings({
                  dynamicArtBg: v,
                  backgroundMode: v
                    ? phoenixSettings.backgroundMode === 'amoled'
                      ? 'artwork'
                      : phoenixSettings.backgroundMode
                    : 'amoled',
                })
              }
            />

            <div className="phoenix-glass rounded-[12px] px-4 py-3.5 flex items-center justify-between gap-3">
              <div>
                <div className="text-[15px] font-urban font-semibold text-white">Background Engine</div>
                <div className="text-xs text-white/55">Switch between Phoenix Artwork Blur, WebGL Aurora, or AMOLED</div>
              </div>
              <select
                value={phoenixSettings.backgroundMode}
                onChange={(e) => {
                  const m = e.target.value as BackgroundMode;
                  updatePhoenixSettings({ backgroundMode: m, dynamicArtBg: m !== 'amoled' });
                }}
                className="px-3 py-1.5 rounded-[6px] bg-black/85 border-b-2 border-[#1DB954] text-xs font-urban text-white outline-none"
              >
                <option value="artwork">Phoenix Artwork Blur</option>
                <option value="shader">WebGL Fluid Shader</option>
                <option value="amoled">AMOLED Pure Black</option>
              </select>
            </div>

            <GlassCheckRow
              title="Now Playing Sky"
              subtitle="Full-bleed blurred artwork layout & inline gradient lyrics"
              checked={phoenixSettings.nowPlayingSky}
              onChange={(v) => updatePhoenixSettings({ nowPlayingSky: v })}
            />

            <GlassCheckRow
              title="Classix Mini-Player"
              subtitle="Color-tinted bar (ON) vs blurred Moderna artwork bar (OFF)"
              checked={phoenixSettings.miniPlayerClassix}
              onChange={(v) => updatePhoenixSettings({ miniPlayerClassix: v })}
            />

            <div className="phoenix-glass rounded-[12px] px-4 py-3.5 flex items-center justify-between gap-3">
              <div>
                <div className="text-[15px] font-urban font-semibold text-white">Mini-Player Progress</div>
                <div className="text-xs text-white/55">Show progress bar in mini-player</div>
              </div>
              <select
                value={phoenixSettings.miniPlayerProgress}
                onChange={(e) =>
                  updatePhoenixSettings({ miniPlayerProgress: e.target.value as MiniPlayerProgressMode })
                }
                className="px-3 py-1.5 rounded-[6px] bg-black/85 border-b-2 border-[#1DB954] text-xs font-urban text-white outline-none"
              >
                <option value="top">Top</option>
                <option value="bottom">Bottom</option>
                <option value="hidden">Hidden</option>
              </select>
            </div>

            <GlassCheckRow
              title="Square Art"
              subtitle="Square shaped artwork in track lists"
              checked={phoenixSettings.squareArt}
              onChange={(v) => updatePhoenixSettings({ squareArt: v })}
            />

            <GlassCheckRow
              title="Left Steering"
              subtitle="Position player controls on left side in landscape split-screen"
              checked={phoenixSettings.leftSteering}
              onChange={(v) => updatePhoenixSettings({ leftSteering: v })}
            />

            <GlassCheckRow
              title="Audiophile Data"
              subtitle="Show bitrate, sample rate & format in Now Playing"
              checked={phoenixSettings.audiophileData}
              onChange={(v) => updatePhoenixSettings({ audiophileData: v })}
            />

            <GlassCheckRow
              title="Collapse Desktop Sidebar"
              subtitle="Compact icon rail for wide screens"
              checked={sidebarCollapsed}
              onChange={() => toggleSidebar()}
            />

            <div className="phoenix-glass rounded-[12px] px-4 py-3.5 flex items-center justify-between gap-3">
              <div>
                <div className="text-[15px] font-urban font-semibold text-white">Display Refresh Rate</div>
                <div className="text-xs text-white/55">120Hz Ultra-smooth vs battery saver</div>
              </div>
              <select
                value={performanceMode}
                onChange={(e) => setPerformanceMode(e.target.value as PerformanceMode)}
                className="px-3 py-1.5 rounded-[6px] bg-black/85 border-b-2 border-[#1DB954] text-xs font-urban text-white outline-none"
              >
                <option value="ultra">Ultra (120Hz)</option>
                <option value="balanced">Balanced (60Hz)</option>
                <option value="battery">Battery Saver (30fps)</option>
              </select>
            </div>
          </div>
        </>
      )}

      {/* GLASS EFFECT LIVE CUSTOMIZER matching glass_effect.dart */}
      {settingsPage === 'glass' && (
        <>
          {subPageBar(
            'Glass Effect',
            <button
              type="button"
              onClick={resetGlassSettings}
              className="text-xs font-urban font-semibold text-[#02c9d3] hover:text-white inline-flex items-center gap-1"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          )}
          <div className="flex-1 overflow-y-auto px-6 py-8 max-w-lg mx-auto w-full flex flex-col justify-center space-y-8">
            {/* Live 16:9 Preview Box */}
            <div className="relative aspect-video w-full rounded-[12px] overflow-hidden border border-white/10 p-6 flex items-center justify-center bg-gradient-to-br from-[#028ac4]/45 via-[#fa405e]/35 to-[#13272f]">
              <div className="phoenix-glass w-full h-full rounded-[12px] flex flex-col items-center justify-center text-center px-4">
                <span className="text-lg font-urban font-semibold text-white">Glass Preview</span>
                <span className="text-xs text-white/70 mt-1">
                  Blur {phoenixSettings.glassBlur}px • Fill {phoenixSettings.glassOpacity}% • Shadow {phoenixSettings.glassShadow}%
                </span>
              </div>
            </div>

            <div className="space-y-6">
              <div>
                <div className="flex justify-between text-sm font-urban mb-2">
                  <span>Blur</span>
                  <span className="font-mono text-white/75">{phoenixSettings.glassBlur}px</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={40}
                  step={1}
                  value={phoenixSettings.glassBlur}
                  onChange={(e) => updatePhoenixSettings({ glassBlur: Number(e.target.value) })}
                  className="w-full h-1.5"
                />
              </div>

              <div>
                <div className="flex justify-between text-sm font-urban mb-2">
                  <span>Opacity</span>
                  <span className="font-mono text-white/75">{phoenixSettings.glassOpacity}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={20}
                  step={1}
                  value={phoenixSettings.glassOpacity}
                  onChange={(e) => updatePhoenixSettings({ glassOpacity: Number(e.target.value) })}
                  className="w-full h-1.5"
                />
              </div>

              <div>
                <div className="flex justify-between text-sm font-urban mb-2">
                  <span>Shadow</span>
                  <span className="font-mono text-white/75">{phoenixSettings.glassShadow}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={20}
                  step={1}
                  value={phoenixSettings.glassShadow}
                  onChange={(e) => updatePhoenixSettings({ glassShadow: Number(e.target.value) })}
                  className="w-full h-1.5"
                />
              </div>
            </div>
          </div>
        </>
      )}

      {/* MISCELLANEOUS */}
      {settingsPage === 'misc' && (
        <>
          {subPageBar('Miscellaneous')}
          <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 max-w-2xl mx-auto w-full space-y-3">
            <GlassCheckRow
              title="30 Seconds Rule"
              subtitle="Don't show tracks below 30 seconds"
              checked={phoenixSettings.clutterFree30s}
              onChange={(v) => updatePhoenixSettings({ clutterFree30s: v })}
            />
            <GlassCheckRow
              title="Unknown Artist"
              subtitle="Don't show '<Unknown>' as an Artist"
              checked={phoenixSettings.stopUnknownArtist}
              onChange={(v) => updatePhoenixSettings({ stopUnknownArtist: v })}
            />
            <GlassCheckRow
              title="Custom Scan"
              subtitle={
                phoenixSettings.selectedFolders.length > 0
                  ? `Active folders (${phoenixSettings.selectedFolders.length} selected)`
                  : 'Choose custom directories / categories to display'
              }
              checked={phoenixSettings.customScanEnabled}
              onChange={(v) => updatePhoenixSettings({ customScanEnabled: v })}
              trailingExtra={
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSettingsPage('directories');
                  }}
                  className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-[#02c9d3]"
                  title="Pick Folders"
                >
                  <Pencil className="w-4 h-4" />
                </button>
              }
            />
            <GlassCheckRow
              title="WallPx (Auto Home Backdrop Clear/Sync)"
              subtitle="Sync wallpaper overlay & keep custom backdrop override optional"
              checked={phoenixSettings.wallPxEnabled}
              onChange={(v) =>
                updatePhoenixSettings({
                  wallPxEnabled: v,
                  customHomeBackdropUrl: v ? phoenixSettings.customHomeBackdropUrl : null,
                })
              }
            />

            {hiddenTrackIds.length > 0 && (
              <button
                type="button"
                onClick={unhideAllTracks}
                className="phoenix-glass w-full rounded-[12px] px-4 py-3.5 text-left flex items-center justify-between hover:bg-white/[0.06]"
              >
                <div>
                  <div className="text-[15px] font-urban font-semibold text-white">
                    Restore Hidden / Blacklisted Tracks
                  </div>
                  <div className="text-xs text-white/55">{hiddenTrackIds.length} tracks hidden</div>
                </div>
                <span className="text-xs font-bold text-[#1DB954]">RESTORE</span>
              </button>
            )}
          </div>
        </>
      )}

      {/* DIRECTORIES FOLDER PICKER matching directories.dart */}
      {settingsPage === 'directories' && (
        <div className="flex-1 flex flex-col bg-black text-white">
          <header className="h-14 px-4 flex items-center gap-3 border-b border-white/10">
            <button
              type="button"
              onClick={goBack}
              className="p-2 -ml-2 rounded-full hover:bg-white/10"
              aria-label="Back"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <h2 className="text-base font-urban font-semibold tracking-wider">PICK YOUR FOLDERS</h2>
          </header>

          <div className="px-4 py-3 border-b border-white/10 flex items-center gap-2 bg-[#05464f]/25">
            <Folder className="w-4 h-4 text-[#02c9d3]" />
            <span className="text-xs font-mono text-white/75">Internal / Library Sources (/Android excluded)</span>
          </div>

          <div className="flex-1 overflow-y-auto px-4 py-4 space-y-2.5 max-w-2xl mx-auto w-full pb-24">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const trimmed = customFolderInput.trim();
                if (!trimmed) return;
                if (!phoenixSettings.selectedFolders.includes(trimmed)) {
                  updatePhoenixSettings({
                    selectedFolders: [...phoenixSettings.selectedFolders, trimmed],
                    customScanEnabled: true,
                  });
                }
                setCustomFolderInput('');
              }}
              className="flex gap-2 mb-3"
            >
              <input
                type="text"
                value={customFolderInput}
                onChange={(e) => setCustomFolderInput(e.target.value)}
                placeholder="Add folder / genre keyword..."
                className="flex-1 px-3 py-2 rounded-[10px] bg-white/[0.06] border border-white/15 text-sm outline-none focus:border-[#1DB954]"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-[10px] bg-[#1DB954] text-black text-xs font-bold"
              >
                ADD
              </button>
            </form>

            {discoveredFolders.map((folder) => {
              const checked = phoenixSettings.selectedFolders.includes(folder);
              return (
                <div
                  key={folder}
                  onClick={() => toggleFolderSelection(folder)}
                  className="px-4 py-3 rounded-[10px] bg-white/[0.04] border border-white/10 flex items-center justify-between cursor-pointer hover:bg-white/[0.08]"
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-5 h-5 rounded-[4px] border flex items-center justify-center ${
                        checked ? 'bg-[#1DB954] border-[#1DB954] text-black' : 'border-white/35'
                      }`}
                    >
                      {checked && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                    </div>
                    <span className="text-sm font-urban">{folder}</span>
                  </div>
                  <ChevronRight className="w-4 h-4 text-white/35" />
                </div>
              );
            })}
          </div>

          <div className="fixed bottom-6 left-1/2 -translate-x-1/2">
            <button
              type="button"
              onClick={() => {
                updatePhoenixSettings({ customScanEnabled: phoenixSettings.selectedFolders.length > 0 });
                setSettingsPage('misc');
              }}
              className="px-8 py-3 rounded-full bg-[#1DB954] text-black font-urban font-bold text-sm"
            >
              DONE
            </button>
          </div>
        </div>
      )}

      {/* PRIVACY / ISOLATION matching privacy.dart */}
      {settingsPage === 'privacy' && (
        <div className="flex-1 flex flex-col overflow-y-auto">
          <CurvedHeader
            title="PRIVACY"
            onBack={goBack}
            badgeIcon={<Lock className="w-7 h-7 text-[#02c9d3]" />}
          />

          <div className="flex-1 flex flex-col items-center justify-between px-6 pb-10 max-w-lg mx-auto w-full text-center space-y-6">
            <p className="font-raleway font-semibold text-lg sm:text-xl text-white/95 leading-relaxed">
              Nimbus uses the internet only when streaming or fetching lyrics &amp; cover metadata, and collects zero personal tracking data.
            </p>

            <div className="phoenix-glass w-full rounded-[16px] p-6 space-y-5">
              <p className="text-sm font-urban text-white/75">
                Turn on <strong>Isolation Mode</strong> below to pause all external lyrics and remote cover lookups cleanly.
              </p>

              {/* Elastic SwitcherButton matching switcher_button.dart */}
              <div className="flex items-center justify-center gap-4">
                <span className="text-xs font-mono text-white/60">ISOLATION</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={phoenixSettings.isolationMode}
                  onClick={() => {
                    const next = !phoenixSettings.isolationMode;
                    updatePhoenixSettings({ isolationMode: next });
                    showToast(next ? 'Isolation Mode enabled' : 'Isolation Mode disabled', 'info');
                  }}
                  className={`relative w-[64px] h-[32px] rounded-full transition-colors duration-300 flex items-center px-1 ${
                    phoenixSettings.isolationMode ? 'bg-[#1DB954]' : 'bg-black border border-white/25'
                  }`}
                >
                  <span
                    className={`w-6 h-6 rounded-full bg-white shadow transition-transform duration-500 ease-[cubic-bezier(0.34,1.56,0.64,1)] ${
                      phoenixSettings.isolationMode ? 'translate-x-8' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </div>

            <div className="font-mono text-xs tracking-[0.25em] text-white/45">#PRIVACYMATTERS</div>
          </div>
        </div>
      )}

      {/* CHANGELOGS */}
      {settingsPage === 'changelogs' && (
        <>
          {subPageBar('Changelogs')}
          <div className="flex-1 overflow-y-auto px-6 py-6 max-w-xl mx-auto w-full space-y-6">
            {CHANGELOG_ENTRIES.map((ch, idx) => (
              <div key={ch.version} className="space-y-3">
                <h3 className="text-lg font-urban font-bold text-[#02c9d3]">{ch.version}</h3>
                <ul className="space-y-1.5 text-sm font-urban text-white/80 list-disc pl-5">
                  {ch.items.map((it) => (
                    <li key={it}>{it}</li>
                  ))}
                </ul>
                {idx < CHANGELOG_ENTRIES.length - 1 && (
                  <div className="pt-4">
                    <div className="mx-10 border-t border-white/25 opacity-40" />
                  </div>
                )}
              </div>
            ))}
          </div>
        </>
      )}

      {/* PHOENIX × NIMBUS ABOUT */}
      {settingsPage === 'about' && (
        <>
          {subPageBar('Nimbus × Phoenix')}
          <div className="flex-1 overflow-y-auto px-6 py-8 max-w-md mx-auto w-full flex flex-col items-center text-center space-y-6">
            <div>
              <div className="font-geometric text-3xl font-bold tracking-[0.16em] text-white">NIMBUS</div>
              <div className="text-xs font-mono tracking-[0.25em] text-[#02c9d3] mt-1">
                PHOENIX EDITION • EPHEMERAL
              </div>
            </div>

            <div className="phoenix-glass w-full rounded-[12px] p-5 space-y-2">
              <p className="text-sm font-urban text-white/90">
                Hybrid Streaming + Local Offline Audio Player merged with The Phoenix Project glassmorphic reference experience.
              </p>
              <p className="text-xs font-urban text-white/55">
                Ad-free • Built-in CC BY / CC0 Music • KNN Vibe Recommender
              </p>
            </div>

            <button
              type="button"
              onClick={() => setSettingsPage('privacy')}
              className="phoenix-glass w-full rounded-[12px] py-4 px-5 text-base font-urban font-semibold text-white hover:bg-white/[0.08]"
            >
              DATA PRIVACY
            </button>

            <button
              type="button"
              onClick={() => setQuoteIdx((q) => (q + 1) % QUOTES.length)}
              className="font-raleway italic text-sm text-white/70 hover:text-white transition-colors px-4"
            >
              "{QUOTES[quoteIdx]}"
            </button>

            <button
              type="button"
              onClick={() => setSettingsPage('licenses')}
              className="text-xs font-urban font-semibold text-[#1DB954] hover:underline"
            >
              View Open-Source &amp; Audio Licenses
            </button>
          </div>
        </>
      )}

      {/* LICENSES REGISTRY */}
      {settingsPage === 'licenses' && (
        <div className="flex-1 flex flex-col bg-black text-white">
          {subPageBar('Licenses')}
          <div className="flex-1 overflow-y-auto px-5 py-4 max-w-xl mx-auto w-full divide-y divide-white/15">
            {OPEN_LICENSES.map((lic) => (
              <div key={lic.name} className="py-4">
                <div className="text-base font-urban font-semibold text-white">{lic.name}</div>
                <div className="text-xs font-urban text-white/60 mt-1">{lic.detail}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
