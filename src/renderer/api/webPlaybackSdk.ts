import type { SpotifyTrack } from '../../shared/types';

export interface WebPlaybackStatus {
  state: 'disabled' | 'loading' | 'ready' | 'error';
  deviceId: string | null;
  deviceName: string;
  message: string | null;
}

export interface WebPlaybackSdkState {
  isPlaying: boolean;
  progressMs: number;
  shuffleState: boolean;
  repeatState: 'off' | 'track' | 'context';
  track: SpotifyTrack | null;
}

interface SpotifyPlayerOptions {
  name: string;
  getOAuthToken: (cb: (token: string) => void) => void;
  volume?: number;
}

interface SpotifyPlayerInstance {
  connect: () => Promise<boolean>;
  disconnect: () => void;
  setVolume?: (volume: number) => Promise<void>;
  activateElement?: () => Promise<void>;
  addListener: (event: string, cb: (payload: Record<string, unknown>) => void) => boolean;
}

interface SpotifySdkNamespace {
  Player: new (options: SpotifyPlayerOptions) => SpotifyPlayerInstance;
}

declare global {
  interface Window {
    Spotify?: SpotifySdkNamespace;
    onSpotifyWebPlaybackSDKReady?: () => void;
  }
}

const SDK_SCRIPT_URL = 'https://sdk.scdn.co/spotify-player.js';
const DEVICE_NAME = 'Spotify Mini Player';

let sdkLoadPromise: Promise<SpotifySdkNamespace> | null = null;

function loadSpotifyWebPlaybackSdk(): Promise<SpotifySdkNamespace> {
  if (window.Spotify?.Player) {
    return Promise.resolve(window.Spotify);
  }
  if (sdkLoadPromise) {
    return sdkLoadPromise;
  }

  sdkLoadPromise = new Promise<SpotifySdkNamespace>((resolve, reject) => {
    const removeExistingScript = () => {
      const el = document.querySelector<HTMLScriptElement>(`script[src="${SDK_SCRIPT_URL}"]`);
      el?.remove();
    };

    const prevReady = window.onSpotifyWebPlaybackSDKReady;
    const restoreReadyCallback = () => {
      if (window.onSpotifyWebPlaybackSDKReady === handleReady) {
        window.onSpotifyWebPlaybackSDKReady = prevReady;
      }
    };

    const timeoutId = window.setTimeout(() => {
      restoreReadyCallback();
      sdkLoadPromise = null;
      removeExistingScript();
      reject(new Error('Spotify Web Playback SDK の読み込みがタイムアウトしました'));
    }, 15_000);

    const handleReady = () => {
      window.clearTimeout(timeoutId);
      restoreReadyCallback();
      prevReady?.();
      if (window.Spotify?.Player) {
        resolve(window.Spotify);
      } else {
        sdkLoadPromise = null;
        removeExistingScript();
        reject(new Error('Spotify Web Playback SDK の初期化に失敗しました'));
      }
    };

    window.onSpotifyWebPlaybackSDKReady = handleReady;

    removeExistingScript();
    const script = document.createElement('script');
    script.src = SDK_SCRIPT_URL;
    script.async = true;
    script.onerror = () => {
      window.clearTimeout(timeoutId);
      restoreReadyCallback();
      sdkLoadPromise = null;
      script.remove();
      reject(new Error('Spotify Web Playback SDK スクリプトの取得に失敗しました'));
    };
    document.body.appendChild(script);
  });

  return sdkLoadPromise;
}

export interface WebPlaybackController {
  activateElement: () => void;
  setVolume: (volume01: number) => void;
  disconnect: () => void;
}

function extractIdFromUri(uri?: string): string | null {
  if (!uri) return null;
  const parts = uri.split(':');
  return parts.length >= 3 ? parts[2] : null;
}

function parseSdkState(payload: Record<string, unknown> | null): WebPlaybackSdkState | null {
  if (!payload || typeof payload !== 'object') return null;

  const paused = Boolean(payload.paused);
  const position = typeof payload.position === 'number' ? payload.position : 0;
  const shuffle = Boolean(payload.shuffle);
  const repeatMode = typeof payload.repeat_mode === 'number' ? payload.repeat_mode : 0;
  const repeatState: 'off' | 'context' | 'track' =
    repeatMode === 2 ? 'track' : repeatMode === 1 ? 'context' : 'off';

  const trackWindow = payload.track_window as
    | {
        current_track?: {
          id?: string | null;
          uri?: string;
          name?: string;
          duration_ms?: number;
          artists?: Array<{ name?: string; uri?: string }>;
          album?: {
            uri?: string;
            name?: string;
            images?: Array<{ url?: string }>;
          };
        } | null;
      }
    | undefined;

  const rawTrack = trackWindow?.current_track;
  let track: SpotifyTrack | null = null;
  if (rawTrack && rawTrack.name) {
    const id = rawTrack.id || extractIdFromUri(rawTrack.uri) || '';
    if (id) {
      const artistsList = (rawTrack.artists || [])
        .map((a) => a.name)
        .filter((n): n is string => Boolean(n));
      const primaryArtistObj = rawTrack.artists?.[0];
      track = {
        id,
        name: rawTrack.name,
        artists: artistsList.join(', ') || 'Unknown Artist',
        primaryArtist: primaryArtistObj?.name || 'Unknown Artist',
        artistId: extractIdFromUri(primaryArtistObj?.uri),
        albumId: extractIdFromUri(rawTrack.album?.uri),
        albumName: rawTrack.album?.name || '',
        albumArtUrl:
          rawTrack.album?.images?.[1]?.url || rawTrack.album?.images?.[0]?.url || null,
        durationMs: typeof rawTrack.duration_ms === 'number' ? rawTrack.duration_ms : 0,
        uri: rawTrack.uri || `spotify:track:${id}`,
      };
    }
  }

  return {
    isPlaying: !paused,
    progressMs: position,
    shuffleState: shuffle,
    repeatState,
    track,
  };
}

export function startWebPlaybackPlayer(options: {
  getAccessToken: () => Promise<string | null>;
  initialVolume?: number;
  onStatusChange: (status: WebPlaybackStatus) => void;
  onStateChanged: (state: WebPlaybackSdkState | null) => void;
}): WebPlaybackController {
  let disposed = false;
  let player: SpotifyPlayerInstance | null = null;

  const emit = (status: WebPlaybackStatus) => {
    if (!disposed) {
      options.onStatusChange(status);
    }
  };

  emit({
    state: 'loading',
    deviceId: null,
    deviceName: DEVICE_NAME,
    message: '内蔵プレイヤーを接続中...',
  });

  void loadSpotifyWebPlaybackSdk()
    .then(async (sdk) => {
      if (disposed) return;

      const instance = new sdk.Player({
        name: DEVICE_NAME,
        volume: typeof options.initialVolume === 'number' ? options.initialVolume : 0.5,
        getOAuthToken: (cb) => {
          void options
            .getAccessToken()
            .catch(() => null)
            .then((token) => {
              if (disposed) return;
              if (token) {
                cb(token);
              } else {
                cb('');
                emit({
                  state: 'error',
                  deviceId: null,
                  deviceName: DEVICE_NAME,
                  message: 'アクセストークンの取得に失敗しました（再ログインしてください）',
                });
              }
            });
        },
      });

      player = instance;
      let currentDeviceId: string | null = null;

      instance.addListener('ready', (payload) => {
        const deviceId = typeof payload.device_id === 'string' ? payload.device_id : null;
        currentDeviceId = deviceId;
        emit({
          state: 'ready',
          deviceId,
          deviceName: DEVICE_NAME,
          message: null,
        });
      });

      instance.addListener('not_ready', () => {
        currentDeviceId = null;
        emit({
          state: 'loading',
          deviceId: null,
          deviceName: DEVICE_NAME,
          message: '内蔵プレイヤーがオフラインになりました',
        });
      });

      instance.addListener('initialization_error', (payload) => {
        currentDeviceId = null;
        const msg = typeof payload.message === 'string' ? payload.message : 'Unknown error';
        emit({
          state: 'error',
          deviceId: null,
          deviceName: DEVICE_NAME,
          message: `初期化エラー (Widevine/EME): ${msg}`,
        });
      });

      instance.addListener('authentication_error', (payload) => {
        currentDeviceId = null;
        const msg = typeof payload.message === 'string' ? payload.message : 'Unknown error';
        emit({
          state: 'error',
          deviceId: null,
          deviceName: DEVICE_NAME,
          message: `認証エラー（再ログインしてください）: ${msg}`,
        });
      });

      instance.addListener('account_error', (payload) => {
        currentDeviceId = null;
        const msg = typeof payload.message === 'string' ? payload.message : 'Unknown error';
        emit({
          state: 'error',
          deviceId: null,
          deviceName: DEVICE_NAME,
          message: `アカウントエラー（Spotify Premium が必要です）: ${msg}`,
        });
      });

      instance.addListener('playback_error', (payload) => {
        const msg = typeof payload.message === 'string' ? payload.message : 'Unknown error';
        emit({
          state: currentDeviceId ? 'ready' : 'error',
          deviceId: currentDeviceId,
          deviceName: DEVICE_NAME,
          message: `再生エラー (DRM/VMP の可能性): ${msg}`,
        });
      });

      instance.addListener('player_state_changed', (payload) => {
        if (!disposed) {
          options.onStateChanged(parseSdkState(payload));
        }
      });

      const connected = await instance.connect();
      if (!connected && !disposed) {
        emit({
          state: 'error',
          deviceId: null,
          deviceName: DEVICE_NAME,
          message: 'Spotify への内蔵プレイヤー接続に失敗しました',
        });
      }
    })
    .catch((err) => {
      emit({
        state: 'error',
        deviceId: null,
        deviceName: DEVICE_NAME,
        message: err instanceof Error ? err.message : '内蔵プレイヤーの起動に失敗しました',
      });
    });

  return {
    activateElement: () => {
      if (player && typeof player.activateElement === 'function') {
        void player.activateElement().catch(() => {
          // Ignore autoplay unlock errors
        });
      }
    },
    setVolume: (volume01: number) => {
      if (player && typeof player.setVolume === 'function') {
        const clamped = Math.max(0, Math.min(1, volume01));
        void player.setVolume(clamped).catch(() => {
          // Ignore volume update errors
        });
      }
    },
    disconnect: () => {
      disposed = true;
      if (player) {
        try {
          player.disconnect();
        } catch {
          // Ignore disconnect errors
        }
        player = null;
      }
    },
  };
}
