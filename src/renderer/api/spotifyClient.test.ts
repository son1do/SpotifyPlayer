import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ElectronAPI } from '../../shared/types';
import {
  getPlaybackState,
  getRateLimitRemainingSeconds,
  SpotifyApiError,
} from './spotifyClient';

function installMockElectronAPI(overrides: Partial<ElectronAPI> = {}) {
  const api = {
    getAccessToken: vi.fn().mockResolvedValue('valid-token'),
    getAuthStatus: vi.fn().mockResolvedValue({
      authenticated: false,
      hasClientId: true,
      redirectUri: 'http://127.0.0.1:43821/callback',
    }),
    ...overrides,
  } as unknown as ElectronAPI;
  Object.defineProperty(window, 'electronAPI', {
    value: api,
    configurable: true,
    writable: true,
  });
  return api;
}

describe('spotifyClient', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-13T00:00:00Z'));
    installMockElectronAPI();
  });

  afterEach(() => {
    vi.advanceTimersByTime(120_000);
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('parses active playback state from Spotify API', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          is_playing: true,
          progress_ms: 42_000,
          shuffle_state: true,
          repeat_state: 'context',
          device: {
            id: 'dev-1',
            name: 'Spotify Mini Player',
            volume_percent: 65,
            supports_volume: true,
          },
          item: {
            id: 'trk-1',
            name: 'Night Drive',
            duration_ms: 195_000,
            uri: 'spotify:track:trk-1',
            artists: [{ id: 'art-1', name: 'Synthwave' }],
            album: {
              id: 'alb-1',
              name: 'Midnight',
              images: [
                { url: 'https://img/640.jpg', width: 640, height: 640 },
                { url: 'https://img/300.jpg', width: 300, height: 300 },
              ],
            },
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const state = await getPlaybackState();
    expect(state).not.toBeNull();
    expect(state?.isPlaying).toBe(true);
    expect(state?.progressMs).toBe(42_000);
    expect(state?.volumePercent).toBe(65);
    expect(state?.deviceId).toBe('dev-1');
    expect(state?.track?.id).toBe('trk-1');
    expect(state?.track?.albumArtUrl).toBe('https://img/300.jpg');
  });

  it('returns null on 204 No Content', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response(null, { status: 204 }));
    expect(await getPlaybackState()).toBeNull();
  });

  it('throws 503 instead of 401 when token refresh transiently fails while authenticated', async () => {
    installMockElectronAPI({
      getAccessToken: vi.fn().mockResolvedValue(null),
      getAuthStatus: vi.fn().mockResolvedValue({
        authenticated: true,
        hasClientId: true,
        redirectUri: 'http://127.0.0.1:43821/callback',
      }),
    });

    await expect(getPlaybackState()).rejects.toMatchObject({
      name: 'SpotifyApiError',
      status: 503,
    });
  });

  it('throws 401 when unauthenticated and token is null', async () => {
    installMockElectronAPI({
      getAccessToken: vi.fn().mockResolvedValue(null),
      getAuthStatus: vi.fn().mockResolvedValue({
        authenticated: false,
        hasClientId: true,
        redirectUri: 'http://127.0.0.1:43821/callback',
      }),
    });

    await expect(getPlaybackState()).rejects.toMatchObject({
      name: 'SpotifyApiError',
      status: 401,
    });
  });

  it('activates global 429 rate-limit backoff and short-circuits subsequent calls', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(null, {
        status: 429,
        headers: { 'Retry-After': '15' },
      })
    );

    await expect(getPlaybackState()).rejects.toBeInstanceOf(SpotifyApiError);
    expect(getRateLimitRemainingSeconds()).toBeGreaterThanOrEqual(15);

    // Subsequent call during backoff must fail immediately without calling fetch
    await expect(getPlaybackState()).rejects.toMatchObject({ status: 429 });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // After backoff expires, requests resume normally
    vi.advanceTimersByTime(16_000);
    expect(getRateLimitRemainingSeconds()).toBe(0);
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));
    expect(await getPlaybackState()).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('respects Retry-After values longer than 60 seconds on 429', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(null, {
        status: 429,
        headers: { 'Retry-After': '90' },
      })
    );

    await expect(getPlaybackState()).rejects.toMatchObject({ status: 429, retryAfterSeconds: 90 });
    expect(getRateLimitRemainingSeconds()).toBeGreaterThanOrEqual(90);
    vi.advanceTimersByTime(91_000);
    expect(getRateLimitRemainingSeconds()).toBe(0);
  });
});
