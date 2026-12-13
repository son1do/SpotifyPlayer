export type ViewMode = 'normal' | 'cover' | 'mini' | 'expanded';
export type StartupViewMode = 'last' | ViewMode;
export type BackgroundEffect =
  | 'aurora'
  | 'cosmic'
  | 'rain'
  | 'wave'
  | 'nebula'
  | 'orbit'
  | 'static';
export type ThemeMode = 'dark' | 'light' | 'amoled' | 'vibrant';
export type UiScale = 0.9 | 1 | 1.15;

export interface WindowPosition {
  x: number;
  y: number;
}

export interface AppSettings {
  clientId: string;
  alwaysOnTop: boolean;
  viewMode: ViewMode;
  startupViewMode: StartupViewMode;
  theme: ThemeMode;
  backgroundEffect: BackgroundEffect;
  uiScale: UiScale;
  showLyrics: boolean;
  enableWebPlayback: boolean;
  autoSwitchWebPlayback: boolean;
  volumePercent: number;
  windowPosition?: WindowPosition;
}

export interface WidevineStatus {
  available: boolean;
  ready: boolean;
  detail: string;
}

export type HealthSeverity = 'ok' | 'warning' | 'error' | 'muted';

export interface CredentialHealthItem {
  severity: HealthSeverity;
  label: string;
  detail: string;
  daysLeft?: number | null;
  expiresAt?: string | null;
}

export interface CredentialHealth {
  vmp: CredentialHealthItem;
  auth: CredentialHealthItem;
  clientId: CredentialHealthItem;
  hasWarning: boolean;
  hasError: boolean;
}

export interface AuthStatus {
  authenticated: boolean;
  hasClientId: boolean;
  redirectUri: string;
}

export interface UpdateInfo {
  currentVersion: string;
  latestVersion: string | null;
  hasUpdate: boolean;
  releaseUrl: string;
  checkedAt: number;
  error?: string;
}

export interface ClickThroughState {
  enabled: boolean;
  shortcut: string;
}

export type ThumbarCommand = 'previous' | 'togglePlay' | 'next';

export interface ThumbarState {
  canControl: boolean;
  canSkip: boolean;
  isPlaying: boolean;
}

export interface SpotifyTrack {
  id: string;
  name: string;
  artists: string;
  primaryArtist: string;
  artistId: string | null;
  albumId: string | null;
  albumName: string;
  albumArtUrl: string | null;
  durationMs: number;
  uri: string;
}

export interface SpotifyAlbum {
  id: string;
  name: string;
  artists: string;
  imageUrl: string | null;
  totalTracks: number | null;
  releaseDate: string;
  uri: string;
}

export interface SpotifyArtist {
  id: string;
  name: string;
  imageUrl: string | null;
  genres: string[];
  uri: string;
}

export type SpotifySearchType = 'track' | 'album' | 'artist' | 'playlist';

export interface SpotifyDevice {
  id: string;
  name: string;
  type: string;
  isActive: boolean;
  volumePercent: number | null;
}

export interface SpotifyPlaylist {
  id: string;
  name: string;
  uri: string;
  imageUrl: string | null;
  trackCount: number | null;
  ownerName: string;
}

export interface SpotifyQueueData {
  currentlyPlaying: SpotifyTrack | null;
  queue: SpotifyTrack[];
}

export interface SpotifyPlaybackState {
  isPlaying: boolean;
  progressMs: number;
  volumePercent: number | null;
  deviceId: string | null;
  deviceName: string | null;
  supportsVolume: boolean;
  shuffleState: boolean;
  repeatState: 'off' | 'track' | 'context';
  track: SpotifyTrack | null;
  fetchedAt: number;
}

export interface ElectronAPI {
  getSettings: () => Promise<AppSettings>;
  setClientId: (clientId: string) => Promise<AppSettings>;
  setAlwaysOnTop: (value: boolean) => Promise<boolean>;
  setViewMode: (mode: ViewMode) => Promise<ViewMode>;
  setStartupViewMode: (mode: StartupViewMode) => Promise<StartupViewMode>;
  setTheme: (theme: ThemeMode) => Promise<ThemeMode>;
  setBackgroundEffect: (effect: BackgroundEffect) => Promise<BackgroundEffect>;
  setUiScale: (scale: UiScale) => Promise<UiScale>;
  setShowLyrics: (show: boolean) => Promise<boolean>;
  setEnableWebPlayback: (enabled: boolean) => Promise<boolean>;
  setAutoSwitchWebPlayback: (enabled: boolean) => Promise<boolean>;
  setVolumePercent: (volume: number) => Promise<number>;
  getWidevineStatus: () => Promise<WidevineStatus>;
  getCredentialHealth: () => Promise<CredentialHealth>;
  setSettingsOpen: (open: boolean) => Promise<void>;
  setOverlayOpen: (open: boolean) => Promise<void>;
  getClickThrough: () => Promise<ClickThroughState>;
  setClickThrough: (enabled: boolean) => Promise<ClickThroughState>;
  onClickThroughChanged: (callback: (state: ClickThroughState) => void) => () => void;
  updateThumbarState: (state: ThumbarState) => Promise<void>;
  onThumbarCommand: (callback: (command: ThumbarCommand) => void) => () => void;
  onSystemResumed: (callback: () => void) => () => void;
  getAppVersion: () => Promise<string>;
  checkForUpdates: () => Promise<UpdateInfo>;
  minimizeWindow: () => Promise<void>;
  closeWindow: () => Promise<void>;
  startWindowDrag: () => void;
  moveWindowDrag: () => void;
  endWindowDrag: () => void;
  getAuthStatus: () => Promise<AuthStatus>;
  login: () => Promise<AuthStatus>;
  logout: () => Promise<AuthStatus>;
  getAccessToken: () => Promise<string | null>;
  openExternal: (url: string) => Promise<void>;
}

declare global {
  interface Window {
    electronAPI: ElectronAPI;
  }
}
