import type { SpotifyDevice, SpotifyPlaybackState } from '../../shared/types';

const SPOTIFY_API_BASE = 'https://api.spotify.com/v1';

export class SpotifyApiError extends Error {
  status: number;
  retryAfterSeconds?: number;

  constructor(message: string, status: number, retryAfterSeconds?: number) {
    super(message);
    this.name = 'SpotifyApiError';
    this.status = status;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

async function requestSpotify<T>(
  path: string,
  options: RequestInit = {},
  allowNoContent = true
): Promise<T | null> {
  const token = await window.electronAPI.getAccessToken();
  if (!token) {
    throw new SpotifyApiError('Spotifyにログインしてください。', 401);
  }

  const response = await fetch(`${SPOTIFY_API_BASE}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...options.headers,
    },
  });

  if (response.status === 204 && allowNoContent) {
    return null;
  }

  if (!response.ok) {
    if (response.status === 401) {
      throw new SpotifyApiError('認証の有効期限が切れました。再ログインしてください。', 401);
    }
    if (response.status === 403) {
      throw new SpotifyApiError(
        '操作が拒否されました（Spotify Premium または権限設定を確認してください）。',
        403
      );
    }
    if (response.status === 404) {
      throw new SpotifyApiError(
        'アクティブなSpotifyデバイスが見つかりません。Spotifyアプリで曲を再生してください。',
        404
      );
    }
    if (response.status === 429) {
      const retryAfter = Number(response.headers.get('Retry-After') || '5');
      throw new SpotifyApiError('APIリクエスト上限に達しました。しばらくお待ちください。', 429, retryAfter);
    }

    let message = `Spotify APIエラー (${response.status})`;
    try {
      const payload = (await response.json()) as { error?: { message?: string } };
      if (payload.error?.message) {
        message = payload.error.message;
      }
    } catch {
      // Ignore non-JSON error body
    }
    throw new SpotifyApiError(message, response.status);
  }

  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    return null;
  }

  return (await response.json()) as T;
}

interface RawPlaybackResponse {
  is_playing: boolean;
  progress_ms: number | null;
  shuffle_state: boolean;
  repeat_state: 'off' | 'track' | 'context';
  device?: {
    id?: string | null;
    name?: string;
    volume_percent?: number | null;
    supports_volume?: boolean;
  };
  item?: {
    type?: string;
    id?: string;
    name?: string;
    duration_ms?: number;
    uri?: string;
    artists?: Array<{ name: string }>;
    album?: {
      name?: string;
      images?: Array<{ url: string; width: number; height: number }>;
    };
  } | null;
}

export async function getPlaybackState(): Promise<SpotifyPlaybackState | null> {
  const data = await requestSpotify<RawPlaybackResponse>('/me/player');
  if (!data) return null;

  const item = data.item;
  const track =
    item && item.id && item.name
      ? {
          id: item.id,
          name: item.name,
          artists: item.artists?.map((a) => a.name).join(', ') || 'Unknown Artist',
          albumName: item.album?.name || '',
          albumArtUrl:
            item.album?.images?.[1]?.url || item.album?.images?.[0]?.url || null,
          durationMs: item.duration_ms || 0,
          uri: item.uri || '',
        }
      : null;

  return {
    isPlaying: Boolean(data.is_playing),
    progressMs: data.progress_ms ?? 0,
    volumePercent:
      typeof data.device?.volume_percent === 'number' ? data.device.volume_percent : null,
    deviceId: data.device?.id || null,
    deviceName: data.device?.name || null,
    supportsVolume: data.device?.supports_volume ?? true,
    shuffleState: Boolean(data.shuffle_state),
    repeatState: data.repeat_state || 'off',
    track,
    fetchedAt: Date.now(),
  };
}

export async function playPlayback(): Promise<void> {
  await requestSpotify('/me/player/play', { method: 'PUT' });
}

export async function pausePlayback(): Promise<void> {
  await requestSpotify('/me/player/pause', { method: 'PUT' });
}

export async function nextTrack(): Promise<void> {
  await requestSpotify('/me/player/next', { method: 'POST' });
}

export async function previousTrack(): Promise<void> {
  await requestSpotify('/me/player/previous', { method: 'POST' });
}

export async function seekPlayback(positionMs: number): Promise<void> {
  const clamped = Math.max(0, Math.round(positionMs));
  await requestSpotify(`/me/player/seek?position_ms=${clamped}`, { method: 'PUT' });
}

export async function setPlaybackVolume(volumePercent: number): Promise<void> {
  const clamped = Math.max(0, Math.min(100, Math.round(volumePercent)));
  await requestSpotify(`/me/player/volume?volume_percent=${clamped}`, { method: 'PUT' });
}

export async function checkTrackSaved(trackId: string): Promise<boolean> {
  const result = await requestSpotify<boolean[]>(
    `/me/tracks/contains?ids=${encodeURIComponent(trackId)}`,
    {},
    false
  );
  return Boolean(result?.[0]);
}

export async function saveTrack(trackId: string): Promise<void> {
  await requestSpotify(`/me/tracks?ids=${encodeURIComponent(trackId)}`, {
    method: 'PUT',
  });
}

export async function removeSavedTrack(trackId: string): Promise<void> {
  await requestSpotify(`/me/tracks?ids=${encodeURIComponent(trackId)}`, {
    method: 'DELETE',
  });
}

export async function setShuffleState(enabled: boolean): Promise<void> {
  await requestSpotify(`/me/player/shuffle?state=${enabled ? 'true' : 'false'}`, {
    method: 'PUT',
  });
}

export async function setRepeatState(state: 'off' | 'context' | 'track'): Promise<void> {
  await requestSpotify(`/me/player/repeat?state=${state}`, {
    method: 'PUT',
  });
}

interface RawDevicesResponse {
  devices?: Array<{
    id?: string | null;
    name?: string;
    type?: string;
    is_active?: boolean;
    volume_percent?: number | null;
  }>;
}

export async function getAvailableDevices(): Promise<SpotifyDevice[]> {
  const data = await requestSpotify<RawDevicesResponse>('/me/player/devices', {}, false);
  if (!data?.devices) return [];
  return data.devices
    .filter((d): d is NonNullable<typeof d> & { id: string } => Boolean(d.id))
    .map((d) => ({
      id: d.id,
      name: d.name || 'Unknown Device',
      type: d.type || 'Computer',
      isActive: Boolean(d.is_active),
      volumePercent: typeof d.volume_percent === 'number' ? d.volume_percent : null,
    }));
}

export async function transferPlayback(deviceId: string, play = true): Promise<void> {
  await requestSpotify('/me/player', {
    method: 'PUT',
    body: JSON.stringify({
      device_ids: [deviceId],
      play,
    }),
  });
}
