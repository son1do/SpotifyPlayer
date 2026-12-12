export const SPOTIFY_REDIRECT_HOST = '127.0.0.1';
export const SPOTIFY_REDIRECT_PORT = 43821;
export const SPOTIFY_REDIRECT_PATH = '/callback';
export const SPOTIFY_REDIRECT_URI = `http://${SPOTIFY_REDIRECT_HOST}:${SPOTIFY_REDIRECT_PORT}${SPOTIFY_REDIRECT_PATH}`;

export const SPOTIFY_SCOPES = [
  'user-read-playback-state',
  'user-modify-playback-state',
  'user-read-currently-playing',
  'user-library-read',
  'user-library-modify',
] as const;

export const WINDOW_SIZES = {
  normal: { width: 356, height: 196 },
  normalLyrics: { width: 356, height: 228 },
  mini: { width: 320, height: 74 },
  settings: { width: 356, height: 404 },
} as const;
