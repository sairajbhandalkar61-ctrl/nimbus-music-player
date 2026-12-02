export type MoodBucket = 'euphoric' | 'chill' | 'melancholic' | 'intense' | 'local' | 'all';
export type GenreBucket = string;

export interface CategoryDefinition {
  slug: string;
  title: string;
  subtitle: string;
  group: 'regional' | 'genres' | 'vibes';
  gradient: string;
  badge: string;
}

export interface CategoryFeedResponse {
  category: CategoryDefinition;
  count: number;
  tracks: Track[];
  live_stations: Track[];
}

export interface FeatureDeltas {
  energy: number;
  valence: number;
  danceability: number;
  tempo: number;
}

export interface Track {
  id: string;
  name: string;
  title?: string;
  artists: string;
  artist?: string;
  artist_handle?: string;
  album?: string;
  year: number;
  popularity: number;
  duration_ms: number;
  duration?: number;
  valence: number;
  energy: number;
  danceability: number;
  loudness?: number;
  speechiness?: number;
  acousticness?: number;
  instrumentalness?: number;
  liveness?: number;
  tempo: number;
  key: number;
  mode: number;
  mood: string;
  genre?: string;
  decade: number;
  similarity?: number;
  feature_deltas?: FeatureDeltas;
  match_reason?: string;
  artworkUrl?: string | null;
  artwork?: string | null;
  audio_source?: string | null;
  previewUrl?: string | null;
  stream_url?: string | null;
  trackViewUrl?: string | null;
  is_full_track?: boolean;
  is_live?: boolean;
  folder?: string;
  provider?: string;
  provider_track_id?: string;
  youtube_video_id?: string;
  rights_status?: 'verified' | 'unverified' | 'rejected';
  commercial_use?: boolean;
  redistribution_allowed?: boolean;
  offline_allowed?: boolean;
  licence_name?: string | null;
  licence_url?: string | null;
  attribution_text?: string | null;
  playable?: boolean;
  fileSizeBytes?: number;
  fileKey?: string;
  album_custom?: boolean;
  source?:
    | 'spotify'
    | 'audius'
    | 'youtube'
    | 'local'
    | 'radio'
    | 'archive'
    | 'apple_music'
    | 'nimbus_builtin'
    | 'commercial_online';
  isLocal?: boolean;
  localUrl?: string;
  isRecommended?: boolean;
  downloadedOffline?: boolean;
}

export interface MusicGenreCount {
  name: string;
  count: number;
}

export interface MusicMoodCount {
  name: string;
  count: number;
}

export interface CommercialProviderInfo {
  id: string;
  name?: string;
  display_name?: string;
  enabled: boolean;
  configured: boolean;
  offline_permitted?: boolean;
  territory?: string;
  india_supported_by_contract?: boolean;
  track_count?: number;
  missing?: string[];
  error?: string | null;
  activation_steps?: string[];
}

export interface LicensingStatusSummary {
  total_manifest_records: number;
  verified_tracks: number;
  unverified_or_quarantined: number;
  missing_audio_files: string[];
  invalid_audio_files: Array<{ track_id: string; error: string }>;
  missing_artwork_files: string[];
  duplicate_ids: string[];
  duplicate_hashes: Array<[string, string]>;
  total_size_mb: number;
  manifest_present: boolean;
  licenses_md_present: boolean;
  catalog_present: boolean;
}

export interface AppleMusicProviderStatus {
  configured: boolean;
  has_team_id: boolean;
  has_key_id: boolean;
  has_media_id: boolean;
  has_private_key: boolean;
  missing: string[];
  error?: string | null;
  token_cached?: boolean;
  token_expires_at?: number | null;
  setup_steps?: string[];
}

export interface ProvidersStatusResponse {
  nimbus_discovery: { enabled: boolean; tracks_loaded: number; mode: string };
  apple_music: AppleMusicProviderStatus;
  youtube?: {
    configured: boolean;
    enabled: boolean;
    playback_mode: string;
    offline_allowed: boolean;
    missing: string[];
    setup_steps: string[];
  };
  local_library: { enabled: boolean; server_folders: string[] };
  audius: { enabled: boolean };
  live_radio: { enabled: boolean };
  internet_archive: { enabled: boolean };
}

export type MusicLanguage = 'All' | 'Hindi' | 'Marathi' | 'Punjabi' | 'English' | 'Tamil' | 'Telugu';
export type PerformanceMode = 'ultra' | 'balanced' | 'battery';
export type AudioQualityMode = 'auto' | 'high' | 'medium' | 'saver';

export type LibraryTab = 'playlists' | 'liked' | 'downloaded' | 'local' | 'artists' | 'history' | 'full' | 'catalog';
export type ViewMode = 'home' | 'explore' | 'library' | 'playlist' | 'artist' | 'stage' | 'mixer' | 'gallery';
export type PhoenixTab = 'mansion' | 'tracks' | 'albums' | 'artists' | 'genres' | 'playlists' | 'discover';
export type BackgroundMode = 'artwork' | 'shader' | 'amoled';
export type MiniPlayerProgressMode = 'top' | 'bottom' | 'hidden';
export type SettingsPageId =
  | 'main'
  | 'interface'
  | 'glass'
  | 'misc'
  | 'directories'
  | 'privacy'
  | 'changelogs'
  | 'about'
  | 'licenses';

export interface SortSpec<TField extends string = string> {
  by: TField;
  dir: 'asc' | 'desc';
}

export interface TrackMetadataOverride {
  name?: string;
  artists?: string;
  album?: string;
  genre?: string;
  artworkUrl?: string;
}

export interface TrackPlayMetric {
  count: number;
  lastPlayedAt: number;
}

export interface ToastNotice {
  id: number;
  message: string;
  tone: 'success' | 'error' | 'info';
}

export interface HoldSheetState {
  track: Track;
  mode: 'list' | 'nowplaying';
  playlistId?: string;
}
export type RightDrawerTab = 'match' | 'queue' | 'both';
export type NowPlayingMode = 'artwork' | 'vinyl' | 'spectrum' | 'video';
export type NowPlayingTab = 'up_next' | 'lyrics' | 'related';
export type ShuffleMode = 'off' | 'shuffle' | 'smart';
export type PlaybackSpeed = 0.75 | 1 | 1.25 | 1.5;
export type FontWeightMode = 'regular' | 'bold';
export type RepeatMode = 'off' | 'all' | 'one';
export type SleepTimerMode = 'off' | '15m' | '30m' | '45m' | '60m' | 'end_of_track';
export type CrossfadeDuration = 0 | 2 | 4 | 6;
export type EqPresetId = 'flat' | 'bass_boost' | 'vocal' | 'lofi' | 'electronic' | 'late_night' | 'custom';

export interface Playlist {
  id: string;
  name: string;
  description?: string;
  customCover?: string | null;
  tracks: Track[];
  createdAt: number;
}

export interface PlayHistoryItem {
  track: Track;
  playedAt: number;
}

export interface LyricLine {
  time: number;
  text: string;
}

export interface MixParams {
  valence: number;
  energy: number;
  danceability: number;
  acousticness: number;
  tempo: number;
  limit?: number;
}

export interface MadeForYouMix {
  id: string;
  title: string;
  subtitle: string;
  tracks: Track[];
}

export interface MadeForYouResponse {
  discover_weekly: MadeForYouMix;
  daily_mixes: MadeForYouMix[];
  on_repeat: MadeForYouMix;
}

export interface ArtistSimilarEntry {
  name: string;
  genre: string;
  similarity: number;
  artworkUrl?: string | null;
  sample_track?: Track;
}

export interface ArtistProfileResponse {
  name: string;
  genre: string;
  count?: number;
  tracks: Track[];
  stats: {
    track_count: number;
    avg_bpm: number;
    avg_energy: number;
    avg_valence: number;
    avg_danceability?: number;
  };
  fans_also_like: ArtistSimilarEntry[];
}

export interface AudioFrequencyData {
  bass: number;
  mid: number;
  treble: number;
  overall: number;
  rawFrequencies: Uint8Array;
}
