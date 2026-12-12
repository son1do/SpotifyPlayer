import type {
  SpotifyDevice,
  SpotifyPlaybackState,
  SpotifyPlaylist,
  SpotifyQueueData,
  SpotifyTrack,
} from '../../shared/types';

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

interface RawTrackItem {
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
}

function mapRawTrack(item?: RawTrackItem | null): SpotifyTrack | null {
  if (!item || !item.id || !item.name) return null;
  return {
    id: item.id,
    name: item.name,
    artists: item.artists?.map((a) => a.name).join(', ') || 'Unknown Artist',
    albumName: item.album?.name || '',
    albumArtUrl:
      item.album?.images?.[1]?.url || item.album?.images?.[0]?.url || null,
    durationMs: item.duration_ms || 0,
    uri: item.uri || '',
  };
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
  item?: RawTrackItem | null;
}

export async function getPlaybackState(): Promise<SpotifyPlaybackState | null> {
  const data = await requestSpotify<RawPlaybackResponse>('/me/player');
  if (!data) return null;

  const track = mapRawTrack(data.item);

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

function toTrackUri(trackIdOrUri: string): string {
  return trackIdOrUri.startsWith('spotify:') ? trackIdOrUri : `spotify:track:${trackIdOrUri}`;
}

export async function checkTrackSaved(trackIdOrUri: string): Promise<boolean> {
  const uri = toTrackUri(trackIdOrUri);
  const result = await requestSpotify<boolean[]>(
    `/me/library/contains?uris=${encodeURIComponent(uri)}`,
    {},
    false
  );
  return Boolean(result?.[0]);
}

export async function saveTrack(trackIdOrUri: string): Promise<void> {
  const uri = toTrackUri(trackIdOrUri);
  await requestSpotify(`/me/library?uris=${encodeURIComponent(uri)}`, {
    method: 'PUT',
  });
}

export async function removeSavedTrack(trackIdOrUri: string): Promise<void> {
  const uri = toTrackUri(trackIdOrUri);
  await requestSpotify(`/me/library?uris=${encodeURIComponent(uri)}`, {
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

export async function playTrackUri(uri: string): Promise<void> {
  await requestSpotify('/me/player/play', {
    method: 'PUT',
    body: JSON.stringify({ uris: [uri] }),
  });
}

export async function playContextUri(contextUri: string): Promise<void> {
  await requestSpotify('/me/player/play', {
    method: 'PUT',
    body: JSON.stringify({ context_uri: contextUri }),
  });
}

export async function playContextTrack(contextUri: string, trackUri: string): Promise<void> {
  await requestSpotify('/me/player/play', {
    method: 'PUT',
    body: JSON.stringify({
      context_uri: contextUri,
      offset: { uri: trackUri },
    }),
  });
}

export async function addToQueue(uri: string): Promise<void> {
  await requestSpotify(`/me/player/queue?uri=${encodeURIComponent(uri)}`, {
    method: 'POST',
  });
}

interface RawSearchResponse {
  tracks?: {
    items?: RawTrackItem[];
    next?: string | null;
  };
}

export async function searchSpotifyTracks(
  query: string,
  offset = 0
): Promise<{ tracks: SpotifyTrack[]; hasMore: boolean }> {
  const trimmed = query.trim();
  if (!trimmed) return { tracks: [], hasMore: false };
  const params = new URLSearchParams({
    q: trimmed,
    type: 'track',
    limit: '10',
    offset: String(Math.max(0, offset)),
  });
  const data = await requestSpotify<RawSearchResponse>(`/search?${params.toString()}`, {}, false);
  const tracks = (data?.tracks?.items || [])
    .map((item) => mapRawTrack(item))
    .filter((t): t is SpotifyTrack => Boolean(t));
  return {
    tracks,
    hasMore: Boolean(data?.tracks?.next),
  };
}

interface RawSavedTracksResponse {
  items?: Array<{
    track?: RawTrackItem | null;
  }>;
}

export async function getSavedTracks(limit = 30): Promise<SpotifyTrack[]> {
  const data = await requestSpotify<RawSavedTracksResponse>(
    `/me/tracks?limit=${Math.min(50, Math.max(1, limit))}`,
    {},
    false
  );
  return (data?.items || [])
    .map((entry) => mapRawTrack(entry.track))
    .filter((t): t is SpotifyTrack => Boolean(t));
}

interface RawPlaylistItemsResponse {
  items?: Array<{
    item?: RawTrackItem | null;
    track?: RawTrackItem | null;
  }>;
}

export async function getPlaylistTracks(playlistId: string): Promise<SpotifyTrack[]> {
  const data = await requestSpotify<RawPlaylistItemsResponse>(
    `/playlists/${encodeURIComponent(playlistId)}/items?limit=50`,
    {},
    false
  );
  return (data?.items || [])
    .map((entry) => mapRawTrack(entry.item || entry.track))
    .filter((t): t is SpotifyTrack => Boolean(t));
}

interface RawQueueResponse {
  currently_playing?: RawTrackItem | null;
  queue?: RawTrackItem[];
}

export async function getPlaybackQueue(): Promise<SpotifyQueueData> {
  const data = await requestSpotify<RawQueueResponse>('/me/player/queue', {}, false);
  const currentlyPlaying = mapRawTrack(data?.currently_playing);
  const queue = (data?.queue || [])
    .map((item) => mapRawTrack(item))
    .filter((t): t is SpotifyTrack => Boolean(t))
    .slice(0, 20);
  return { currentlyPlaying, queue };
}

interface RawPlaylistsResponse {
  items?: Array<{
    id?: string;
    name?: string;
    uri?: string;
    images?: Array<{ url: string }>;
    items?: { total?: number };
    tracks?: { total?: number };
    owner?: { display_name?: string };
  } | null>;
}

export async function getUserPlaylists(): Promise<SpotifyPlaylist[]> {
  const data = await requestSpotify<RawPlaylistsResponse>('/me/playlists?limit=20', {}, false);
  return (data?.items || [])
    .filter((item): item is NonNullable<typeof item> & { id: string; name: string; uri: string } =>
      Boolean(item?.id && item?.name && item?.uri)
    )
    .map((item) => ({
      id: item.id,
      name: item.name,
      uri: item.uri,
      imageUrl: item.images?.[0]?.url || null,
      trackCount:
        typeof item.items?.total === 'number'
          ? item.items.total
          : typeof item.tracks?.total === 'number'
            ? item.tracks.total
            : null,
      ownerName: item.owner?.display_name || '',
    }));
}

interface RawRecentlyPlayedResponse {
  items?: Array<{
    track?: RawTrackItem | null;
  }>;
}

export async function getRecentlyPlayed(): Promise<SpotifyTrack[]> {
  const data = await requestSpotify<RawRecentlyPlayedResponse>(
    '/me/player/recently-played?limit=20',
    {},
    false
  );
  const seen = new Set<string>();
  const tracks: SpotifyTrack[] = [];
  for (const entry of data?.items || []) {
    const track = mapRawTrack(entry.track);
    if (track && !seen.has(track.id)) {
      seen.add(track.id);
      tracks.push(track);
    }
  }
  return tracks;
}
