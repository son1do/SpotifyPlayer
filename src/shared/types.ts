export type ViewMode = 'normal' | 'mini';

export interface WindowPosition {
  x: number;
  y: number;
}

export interface AppSettings {
  clientId: string;
  alwaysOnTop: boolean;
  viewMode: ViewMode;
  windowPosition?: WindowPosition;
}

export interface AuthStatus {
  authenticated: boolean;
  hasClientId: boolean;
  redirectUri: string;
}

export interface SpotifyTrack {
  id: string;
  name: string;
  artists: string;
  albumName: string;
  albumArtUrl: string | null;
  durationMs: number;
  uri: string;
}

export interface SpotifyPlaybackState {
  isPlaying: boolean;
  progressMs: number;
  volumePercent: number | null;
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
  setSettingsOpen: (open: boolean) => Promise<void>;
  minimizeWindow: () => Promise<void>;
  closeWindow: () => Promise<void>;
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
