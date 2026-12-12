export const SPOTIFY_REDIRECT_HOST = '127.0.0.1';
export const SPOTIFY_REDIRECT_PORT = 43821;
export const SPOTIFY_REDIRECT_PATH = '/callback';
export const SPOTIFY_REDIRECT_URI = `http://${SPOTIFY_REDIRECT_HOST}:${SPOTIFY_REDIRECT_PORT}${SPOTIFY_REDIRECT_PATH}`;

export const SPOTIFY_SCOPES = [
  'streaming',
  'user-read-email',
  'user-read-private',
  'user-read-playback-state',
  'user-modify-playback-state',
  'user-read-currently-playing',
  'user-library-read',
  'user-library-modify',
  'playlist-read-private',
  'playlist-read-collaborative',
  'playlist-modify-public',
  'playlist-modify-private',
  'user-read-recently-played',
] as const;

export const WINDOW_SIZES = {
  normal: { width: 364, height: 204 },
  normalLyrics: { width: 364, height: 236 },
  overlay: { width: 364, height: 350 },
  cover: { width: 256, height: 292 },
  mini: { width: 336, height: 66 },
  expanded: { width: 684, height: 448 },
  settings: { width: 364, height: 564 },
} as const;
