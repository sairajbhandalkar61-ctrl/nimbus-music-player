import {
  BackgroundMode,
  MiniPlayerProgressMode,
  SortSpec,
  TrackMetadataOverride,
  TrackPlayMetric,
} from '../types';

export interface PhoenixSettings {
  backgroundMode: BackgroundMode;
  dynamicArtBg: boolean;
  glassBlur: number;
  glassOpacity: number;
  glassShadow: number;
  fluidAnimation: boolean;
  squareArt: boolean;
  leftSteering: boolean;
  audiophileData: boolean;
  nowPlayingSky: boolean;
  miniPlayerClassix: boolean;
  miniPlayerProgress: MiniPlayerProgressMode;
  defaultArtworkUrl: string | null;
  customHomeBackdropUrl: string | null;
  clutterFree30s: boolean;
  stopUnknownArtist: boolean;
  customScanEnabled: boolean;
  selectedFolders: string[];
  isolationMode: boolean;
  wallPxEnabled: boolean;
  visualizerSensitivity: number;
  doubleTapSeekSeconds: number;
}

const SETTINGS_KEY = 'nimbus_phoenix_settings_v1';
const PLAY_METRICS_KEY = 'nimbus_phoenix_metrics_v1';
const METADATA_OVERRIDES_KEY = 'nimbus_track_overrides_v1';
const HIDDEN_IDS_KEY = 'nimbus_hidden_track_ids_v1';
const SORTS_KEY = 'nimbus_phoenix_sorts_v1';

export const DEFAULT_PHOENIX_SETTINGS: PhoenixSettings = {
  backgroundMode: 'artwork',
  dynamicArtBg: true,
  glassBlur: 10,
  glassOpacity: 2,
  glassShadow: 6,
  fluidAnimation: true,
  squareArt: true,
  leftSteering: true,
  audiophileData: true,
  nowPlayingSky: true,
  miniPlayerClassix: true,
  miniPlayerProgress: 'top',
  defaultArtworkUrl: null,
  customHomeBackdropUrl: null,
  clutterFree30s: false,
  stopUnknownArtist: false,
  customScanEnabled: false,
  selectedFolders: [],
  isolationMode: false,
  wallPxEnabled: false,
  visualizerSensitivity: 50,
  doubleTapSeekSeconds: 10,
};

export interface PhoenixSortsState {
  tracks: SortSpec<'title' | 'date' | 'album' | 'artist'>;
  albums: SortSpec<'date' | 'title'>;
  artists: SortSpec<'title' | 'date' | 'album'>;
  genres: SortSpec<'title' | 'date' | 'album' | 'artist'>;
}

export const DEFAULT_SORTS: PhoenixSortsState = {
  tracks: { by: 'title', dir: 'asc' },
  albums: { by: 'title', dir: 'asc' },
  artists: { by: 'title', dir: 'asc' },
  genres: { by: 'title', dir: 'asc' },
};

export function loadPhoenixSettings(): PhoenixSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_PHOENIX_SETTINGS };
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_PHOENIX_SETTINGS, ...parsed };
  } catch {
    return { ...DEFAULT_PHOENIX_SETTINGS };
  }
}

export function savePhoenixSettings(settings: PhoenixSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage quota errors
  }
}

export function applyPhoenixCssVariables(settings: PhoenixSettings): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.style.setProperty('--glass-blur', `${Math.max(0, Math.min(40, settings.glassBlur))}px`);
  root.style.setProperty('--glass-opacity', `${Math.max(0, Math.min(20, settings.glassOpacity)) / 100}`);
  root.style.setProperty(
    '--glass-shadow-opacity',
    `${Math.max(0, Math.min(20, settings.glassShadow)) / 100}`
  );
}

export function loadPlayMetrics(): Record<string, TrackPlayMetric> {
  try {
    const raw = localStorage.getItem(PLAY_METRICS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function savePlayMetrics(metrics: Record<string, TrackPlayMetric>): void {
  try {
    localStorage.setItem(PLAY_METRICS_KEY, JSON.stringify(metrics));
  } catch {
    // ignore
  }
}

export function loadMetadataOverrides(): Record<string, TrackMetadataOverride> {
  try {
    const raw = localStorage.getItem(METADATA_OVERRIDES_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function saveMetadataOverrides(overrides: Record<string, TrackMetadataOverride>): void {
  try {
    localStorage.setItem(METADATA_OVERRIDES_KEY, JSON.stringify(overrides));
  } catch {
    // ignore
  }
}

export function loadHiddenTrackIds(): string[] {
  try {
    const raw = localStorage.getItem(HIDDEN_IDS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveHiddenTrackIds(ids: string[]): void {
  try {
    localStorage.setItem(HIDDEN_IDS_KEY, JSON.stringify(ids));
  } catch {
    // ignore
  }
}

export function loadPhoenixSorts(): PhoenixSortsState {
  try {
    const raw = localStorage.getItem(SORTS_KEY);
    if (!raw) return DEFAULT_SORTS;
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_SORTS, ...parsed };
  } catch {
    return DEFAULT_SORTS;
  }
}

export function savePhoenixSorts(sorts: PhoenixSortsState): void {
  try {
    localStorage.setItem(SORTS_KEY, JSON.stringify(sorts));
  } catch {
    // ignore
  }
}
