import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startWebPlaybackPlayer, type WebPlaybackStatus } from './webPlaybackSdk';

describe('webPlaybackSdk regression tests', () => {
  beforeEach(() => {
    delete window.Spotify;
    delete window.onSpotifyWebPlaybackSDKReady;
    document.body.innerHTML = '';
  });

  afterEach(() => {
    delete window.Spotify;
    delete window.onSpotifyWebPlaybackSDKReady;
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  it('recovers cleanly on retry after SDK script load error instead of hanging forever', async () => {
    const firstStatuses: WebPlaybackStatus[] = [];
    const firstController = startWebPlaybackPlayer({
      getAccessToken: vi.fn().mockResolvedValue('tok-1'),
      onStatusChange: (s) => firstStatuses.push(s),
      onStateChanged: vi.fn(),
    });

    const firstScript = document.querySelector<HTMLScriptElement>(
      'script[src="https://sdk.scdn.co/spotify-player.js"]'
    );
    expect(firstScript).not.toBeNull();
    firstScript?.onerror?.(new Event('error'));

    await vi.waitFor(() => {
      expect(firstStatuses.some((s) => s.state === 'error')).toBe(true);
    });
    firstController.disconnect();
    // Script element should have been removed so retry injects a fresh script
    expect(
      document.querySelector('script[src="https://sdk.scdn.co/spotify-player.js"]')
    ).toBeNull();

    // Retry should succeed when SDK becomes ready
    const secondStatuses: WebPlaybackStatus[] = [];
    const connectMock = vi.fn().mockResolvedValue(true);
    const listeners = new Map<string, (payload: Record<string, unknown>) => void>();

    const secondController = startWebPlaybackPlayer({
      getAccessToken: vi.fn().mockResolvedValue('tok-2'),
      onStatusChange: (s) => secondStatuses.push(s),
      onStateChanged: vi.fn(),
    });

    window.Spotify = {
      Player: class {
        connect = connectMock;
        disconnect = vi.fn();
        addListener = vi.fn((event: string, cb: (payload: Record<string, unknown>) => void) => {
          listeners.set(event, cb);
          return true;
        });
      },
    };
    window.onSpotifyWebPlaybackSDKReady?.();

    await vi.waitFor(() => {
      expect(connectMock).toHaveBeenCalledTimes(1);
    });

    listeners.get('ready')?.({ device_id: 'sdk-dev-99' });
    expect(secondStatuses.at(-1)).toMatchObject({
      state: 'ready',
      deviceId: 'sdk-dev-99',
    });

    secondController.disconnect();
  });

  it('invokes cb with empty string and emits error when getAccessToken fails or returns null', async () => {
    let capturedGetOAuthToken: ((cb: (token: string) => void) => void) | undefined;
    window.Spotify = {
      Player: class {
        constructor(opts: { getOAuthToken: (cb: (token: string) => void) => void }) {
          capturedGetOAuthToken = opts.getOAuthToken;
        }
        connect = vi.fn().mockResolvedValue(true);
        disconnect = vi.fn();
        addListener = vi.fn(() => true);
      },
    };

    const statuses: WebPlaybackStatus[] = [];
    const controller = startWebPlaybackPlayer({
      getAccessToken: vi.fn().mockRejectedValue(new Error('ipc failure')),
      onStatusChange: (s) => statuses.push(s),
      onStateChanged: vi.fn(),
    });

    await vi.waitFor(() => {
      expect(capturedGetOAuthToken).toBeDefined();
    });

    const cb = vi.fn();
    capturedGetOAuthToken?.(cb);

    await vi.waitFor(() => {
      expect(cb).toHaveBeenCalledWith('');
      expect(statuses.at(-1)?.state).toBe('error');
    });

    controller.disconnect();
  });
});
