export interface WebPlaybackStatus {
  state: 'disabled' | 'loading' | 'ready' | 'error';
  deviceId: string | null;
  deviceName: string;
  message: string | null;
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
    const timeoutId = window.setTimeout(() => {
      sdkLoadPromise = null;
      reject(new Error('Spotify Web Playback SDK の読み込みがタイムアウトしました'));
    }, 15_000);

    const prevReady = window.onSpotifyWebPlaybackSDKReady;
    window.onSpotifyWebPlaybackSDKReady = () => {
      window.clearTimeout(timeoutId);
      prevReady?.();
      if (window.Spotify?.Player) {
        resolve(window.Spotify);
      } else {
        sdkLoadPromise = null;
        reject(new Error('Spotify Web Playback SDK の初期化に失敗しました'));
      }
    };

    const existing = document.querySelector<HTMLScriptElement>(`script[src="${SDK_SCRIPT_URL}"]`);
    if (!existing) {
      const script = document.createElement('script');
      script.src = SDK_SCRIPT_URL;
      script.async = true;
      script.onerror = () => {
        window.clearTimeout(timeoutId);
        sdkLoadPromise = null;
        reject(new Error('Spotify Web Playback SDK スクリプトの取得に失敗しました'));
      };
      document.body.appendChild(script);
    }
  });

  return sdkLoadPromise;
}

export interface WebPlaybackController {
  activateElement: () => void;
  setVolume: (volume01: number) => void;
  disconnect: () => void;
}

export function startWebPlaybackPlayer(options: {
  getAccessToken: () => Promise<string | null>;
  initialVolume?: number;
  onStatusChange: (status: WebPlaybackStatus) => void;
  onStateChanged: () => void;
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
          void options.getAccessToken().then((token) => {
            if (token && !disposed) {
              cb(token);
            }
          });
        },
      });

      player = instance;

      instance.addListener('ready', (payload) => {
        const deviceId = typeof payload.device_id === 'string' ? payload.device_id : null;
        emit({
          state: 'ready',
          deviceId,
          deviceName: DEVICE_NAME,
          message: null,
        });
      });

      instance.addListener('not_ready', () => {
        emit({
          state: 'loading',
          deviceId: null,
          deviceName: DEVICE_NAME,
          message: '内蔵プレイヤーがオフラインになりました',
        });
      });

      instance.addListener('initialization_error', (payload) => {
        const msg = typeof payload.message === 'string' ? payload.message : 'Unknown error';
        emit({
          state: 'error',
          deviceId: null,
          deviceName: DEVICE_NAME,
          message: `初期化エラー (Widevine/EME): ${msg}`,
        });
      });

      instance.addListener('authentication_error', (payload) => {
        const msg = typeof payload.message === 'string' ? payload.message : 'Unknown error';
        emit({
          state: 'error',
          deviceId: null,
          deviceName: DEVICE_NAME,
          message: `認証エラー（再ログインしてください）: ${msg}`,
        });
      });

      instance.addListener('account_error', (payload) => {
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
          state: 'error',
          deviceId: null,
          deviceName: DEVICE_NAME,
          message: `再生エラー (DRM/VMP の可能性): ${msg}`,
        });
      });

      instance.addListener('player_state_changed', () => {
        if (!disposed) {
          options.onStateChanged();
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
