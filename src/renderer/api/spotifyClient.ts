import type {
  SpotifyAlbum,
  SpotifyArtist,
  SpotifyDevice,
  SpotifyPlaybackState,
  SpotifyPlaylist,
  SpotifyQueueData,
  SpotifySearchType,
  SpotifyTrack,
} from '../../shared/types';

const SPOTIFY_API_BASE = 'https://api.spotify.com/v1';

let globalRateLimitUntil = 0;
let consecutiveRateLimits = 0;

export function getRateLimitRemainingSeconds(): number {
  const remainingMs = globalRateLimitUntil - Date.now();
  return remainingMs > 0 ? Math.ceil(remainingMs / 1000) : 0;
}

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
  const remainingSec = getRateLimitRemainingSeconds();
  if (remainingSec > 0) {
    throw new SpotifyApiError(
      `APIリクエスト上限のため待機中です（あと ${remainingSec} 秒）`,
      429,
      remainingSec
    );
  }

  const token = await window.electronAPI.getAccessToken();
  if (!token) {
    const authStatus = await window.electronAPI.getAuthStatus().catch(() => null);
    if (authStatus?.authenticated) {
      throw new SpotifyApiError(
        '一時的な通信エラーで認証を更新できませんでした。ネットワーク接続を確認してください。',
        503
      );
    }
    throw new SpotifyApiError('Spotifyにログインしてください。', 401);
  }

  const controller = new AbortController();
  const externalSignal = options.signal;
  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }
  const timeoutId = window.setTimeout(() => controller.abort(), 15_000);

  let response: Response;
  try {
    response = await fetch(`${SPOTIFY_API_BASE}${path}`, {
      ...options,
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...options.headers,
      },
    });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError' && !externalSignal?.aborted) {
      throw new SpotifyApiError('Spotify API への接続がタイムアウトしました。', 504);
    }
    throw err;
  } finally {
    window.clearTimeout(timeoutId);
    externalSignal?.removeEventListener('abort', onExternalAbort);
  }

  if (response.status === 204 && allowNoContent) {
    consecutiveRateLimits = 0;
  globalRateLimitUntil = 0;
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
      const now = Date.now();
      if (now >= globalRateLimitUntil) {
        consecutiveRateLimits += 1;
      }
      const headerVal = Number(response.headers.get('Retry-After'));
      const hasRetryAfter = Number.isFinite(headerVal) && headerVal > 0;
      const backoffSec = hasRetryAfter
        ? Math.min(300, Math.ceil(headerVal))
        : Math.min(60, 10 * Math.max(1, consecutiveRateLimits));
      globalRateLimitUntil = Math.max(globalRateLimitUntil, now + backoffSec * 1000);
      const effectiveWaitSec = Math.max(1, Math.ceil((globalRateLimitUntil - now) / 1000));
      throw new SpotifyApiError(
        `APIリクエスト上限に達しました（${effectiveWaitSec} 秒後に自動再開します）`,
        429,
        effectiveWaitSec
      );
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

  consecutiveRateLimits = 0;
  globalRateLimitUntil = 0;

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
  artists?: Array<{ id?: string; name: string }>;
  album?: {
    id?: string;
    name?: string;
    images?: Array<{ url: string; width: number; height: number }>;
  };
}

function mapRawTrack(
  item?: RawTrackItem | null,
  fallbackAlbum?: { id: string; name: string; imageUrl: string | null }
): SpotifyTrack | null {
  if (!item || !item.id || !item.name) return null;
  const primary = item.artists?.[0];
  return {
    id: item.id,
    name: item.name,
    artists: item.artists?.map((a) => a.name).join(', ') || 'Unknown Artist',
    primaryArtist: primary?.name || 'Unknown Artist',
    artistId: primary?.id || null,
    albumId: item.album?.id || fallbackAlbum?.id || null,
    albumName: item.album?.name || fallbackAlbum?.name || '',
    albumArtUrl:
      item.album?.images?.[1]?.url ||
      item.album?.images?.[0]?.url ||
      fallbackAlbum?.imageUrl ||
      null,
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

export async function playPlayback(deviceId?: string): Promise<void> {
  const query = deviceId ? `?device_id=${encodeURIComponent(deviceId)}` : '';
  await requestSpotify(`/me/player/play${query}`, { method: 'PUT' });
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

export async function playTrackUri(uri: string, deviceId?: string): Promise<void> {
  const query = deviceId ? `?device_id=${encodeURIComponent(deviceId)}` : '';
  await requestSpotify(`/me/player/play${query}`, {
    method: 'PUT',
    body: JSON.stringify({ uris: [uri] }),
  });
}

export async function playContextUri(contextUri: string, deviceId?: string): Promise<void> {
  const query = deviceId ? `?device_id=${encodeURIComponent(deviceId)}` : '';
  await requestSpotify(`/me/player/play${query}`, {
    method: 'PUT',
    body: JSON.stringify({ context_uri: contextUri }),
  });
}

export async function playContextTrack(
  contextUri: string,
  trackUri: string,
  deviceId?: string
): Promise<void> {
  const query = deviceId ? `?device_id=${encodeURIComponent(deviceId)}` : '';
  await requestSpotify(`/me/player/play${query}`, {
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

interface RawAlbumItem {
  id?: string;
  name?: string;
  uri?: string;
  release_date?: string;
  total_tracks?: number;
  artists?: Array<{ name: string }>;
  images?: Array<{ url: string }>;
}

interface RawArtistItem {
  id?: string;
  name?: string;
  uri?: string;
  genres?: string[];
  images?: Array<{ url: string }>;
}

interface RawPlaylistItem {
  id?: string;
  name?: string;
  uri?: string;
  images?: Array<{ url: string }>;
  items?: { total?: number };
  tracks?: { total?: number };
  owner?: { display_name?: string };
}

interface RawSearchResponse {
  tracks?: {
    items?: RawTrackItem[];
    next?: string | null;
  };
  albums?: {
    items?: RawAlbumItem[];
    next?: string | null;
  };
  artists?: {
    items?: RawArtistItem[];
    next?: string | null;
  };
  playlists?: {
    items?: Array<RawPlaylistItem | null>;
    next?: string | null;
  };
}

export interface SpotifySearchResult {
  tracks: SpotifyTrack[];
  albums: SpotifyAlbum[];
  artists: SpotifyArtist[];
  playlists: SpotifyPlaylist[];
  hasMore: boolean;
  nextOffset: number;
}

const SEARCH_PAGE_LIMIT = 10;

function dedupeById<T extends { id: string }>(items: T[]): T[] {
  const seen = new Set<string>();
  const result: T[] = [];
  for (const item of items) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      result.push(item);
    }
  }
  return result;
}

async function fetchSearchPage(
  query: string,
  type: SpotifySearchType,
  offset: number
): Promise<SpotifySearchResult> {
  const params = new URLSearchParams({
    q: query,
    type,
    limit: String(SEARCH_PAGE_LIMIT),
    offset: String(Math.max(0, offset)),
  });
  const data = await requestSpotify<RawSearchResponse>(`/search?${params.toString()}`, {}, false);

  const tracks = (data?.tracks?.items || [])
    .map((item) => mapRawTrack(item))
    .filter((t): t is SpotifyTrack => Boolean(t));

  const albums: SpotifyAlbum[] = (data?.albums?.items || [])
    .filter((a): a is RawAlbumItem & { id: string; name: string; uri: string } =>
      Boolean(a?.id && a?.name && a?.uri)
    )
    .map((a) => ({
      id: a.id,
      name: a.name,
      artists: a.artists?.map((ar) => ar.name).join(', ') || 'Unknown Artist',
      imageUrl: a.images?.[1]?.url || a.images?.[0]?.url || null,
      totalTracks: typeof a.total_tracks === 'number' ? a.total_tracks : null,
      releaseDate: a.release_date || '',
      uri: a.uri,
    }));

  const artists: SpotifyArtist[] = (data?.artists?.items || [])
    .filter((a): a is RawArtistItem & { id: string; name: string; uri: string } =>
      Boolean(a?.id && a?.name && a?.uri)
    )
    .map((a) => ({
      id: a.id,
      name: a.name,
      imageUrl: a.images?.[1]?.url || a.images?.[0]?.url || null,
      genres: a.genres?.slice(0, 2) || [],
      uri: a.uri,
    }));

  const playlists: SpotifyPlaylist[] = (data?.playlists?.items || [])
    .filter((p): p is RawPlaylistItem & { id: string; name: string; uri: string } =>
      Boolean(p?.id && p?.name && p?.uri)
    )
    .map((p) => ({
      id: p.id,
      name: p.name,
      uri: p.uri,
      imageUrl: p.images?.[0]?.url || null,
      trackCount:
        typeof p.items?.total === 'number'
          ? p.items.total
          : typeof p.tracks?.total === 'number'
            ? p.tracks.total
            : null,
      ownerName: p.owner?.display_name || '',
    }));

  const hasMore = Boolean(
    type === 'track'
      ? data?.tracks?.next
      : type === 'album'
        ? data?.albums?.next
        : type === 'artist'
          ? data?.artists?.next
          : data?.playlists?.next
  );

  return {
    tracks,
    albums,
    artists,
    playlists,
    hasMore,
    nextOffset: Math.max(0, offset) + SEARCH_PAGE_LIMIT,
  };
}

export async function searchSpotify(
  query: string,
  type: SpotifySearchType,
  offset = 0,
  pages = 1
): Promise<SpotifySearchResult> {
  const trimmed = query.trim();
  const safeOffset = Math.max(0, offset);
  if (!trimmed) {
    return {
      tracks: [],
      albums: [],
      artists: [],
      playlists: [],
      hasMore: false,
      nextOffset: safeOffset,
    };
  }

  const maxPages = Math.min(2, Math.max(1, pages));
  const first = await fetchSearchPage(trimmed, type, safeOffset);
  if (maxPages === 1 || !first.hasMore || getRateLimitRemainingSeconds() > 0) {
    return {
      tracks: dedupeById(first.tracks),
      albums: dedupeById(first.albums),
      artists: dedupeById(first.artists),
      playlists: dedupeById(first.playlists),
      hasMore: first.hasMore,
      nextOffset: first.nextOffset,
    };
  }

  try {
    const second = await fetchSearchPage(trimmed, type, first.nextOffset);
    return {
      tracks: dedupeById([...first.tracks, ...second.tracks]),
      albums: dedupeById([...first.albums, ...second.albums]),
      artists: dedupeById([...first.artists, ...second.artists]),
      playlists: dedupeById([...first.playlists, ...second.playlists]),
      hasMore: second.hasMore,
      nextOffset: second.nextOffset,
    };
  } catch {
    return {
      tracks: dedupeById(first.tracks),
      albums: dedupeById(first.albums),
      artists: dedupeById(first.artists),
      playlists: dedupeById(first.playlists),
      hasMore: first.hasMore,
      nextOffset: first.nextOffset,
    };
  }
}

interface RawAlbumTracksResponse {
  items?: RawTrackItem[];
}

export async function getAlbumTracks(
  albumId: string,
  albumName = '',
  albumArtUrl: string | null = null
): Promise<SpotifyTrack[]> {
  const data = await requestSpotify<RawAlbumTracksResponse>(
    `/albums/${encodeURIComponent(albumId)}/tracks?limit=50`,
    {},
    false
  );
  return (data?.items || [])
    .map((item) =>
      mapRawTrack(item, {
        id: albumId,
        name: albumName,
        imageUrl: albumArtUrl,
      })
    )
    .filter((t): t is SpotifyTrack => Boolean(t));
}

export async function getArtistImageUrl(artistId: string): Promise<string | null> {
  if (!artistId) return null;
  try {
    const data = await requestSpotify<{
      images?: Array<{ url: string; width?: number; height?: number }>;
    }>(`/artists/${encodeURIComponent(artistId)}`, {}, false);
    return data?.images?.[1]?.url || data?.images?.[0]?.url || null;
  } catch {
    return null;
  }
}

export async function getArtistTracks(artistId: string | null, artistName: string): Promise<SpotifyTrack[]> {
  const collected: SpotifyTrack[] = [];

  if (artistId) {
    try {
      const top = await requestSpotify<{ tracks?: RawTrackItem[] }>(
        `/artists/${encodeURIComponent(artistId)}/top-tracks`,
        {},
        false
      );
      const tracks = (top?.tracks || [])
        .map((item) => mapRawTrack(item))
        .filter((t): t is SpotifyTrack => Boolean(t));
      collected.push(...tracks);
      if (collected.length >= 10) {
        return dedupeById(collected);
      }
    } catch {
      // Fallback to search when top-tracks endpoint is restricted
    }
  }

  const trimmedName = artistName.trim();
  if (!trimmedName) {
    return dedupeById(collected);
  }

  const normalizedName = trimmedName.toLowerCase();
  const isMatchingArtist = (t: SpotifyTrack): boolean => {
    if (artistId && t.artistId === artistId) return true;
    return t.artists.toLowerCase().includes(normalizedName);
  };

  try {
    const strictRes = await searchSpotify(`artist:"${trimmedName}"`, 'track', 0, 1);
    collected.push(...strictRes.tracks);
  } catch {
    // Continue to broader search fallback
  }

  let broadTracks: SpotifyTrack[] = [];
  if (dedupeById(collected).length < 15 && getRateLimitRemainingSeconds() === 0) {
    try {
      const broadRes = await searchSpotify(trimmedName, 'track', 0, 2);
      broadTracks = broadRes.tracks;
    } catch {
      // Return whatever was collected so far
    }
  }

  const matchedBroad = broadTracks.filter(isMatchingArtist);
  const prioritized = dedupeById([...collected, ...matchedBroad]);

  if (prioritized.length >= 5) {
    return prioritized.slice(0, 25);
  }

  return dedupeById([...prioritized, ...broadTracks]).slice(0, 25);
}

export async function addTrackToPlaylist(playlistId: string, trackUri: string): Promise<void> {
  try {
    await requestSpotify(`/playlists/${encodeURIComponent(playlistId)}/items`, {
      method: 'POST',
      body: JSON.stringify({ uris: [trackUri] }),
    });
  } catch (err) {
    if (err instanceof SpotifyApiError && err.status === 404) {
      await requestSpotify(`/playlists/${encodeURIComponent(playlistId)}/tracks`, {
        method: 'POST',
        body: JSON.stringify({ uris: [trackUri] }),
      });
      return;
    }
    throw err;
  }
}

export interface SpotifyPagedResult<T> {
  items: T[];
  hasMore: boolean;
  nextOffset: number;
  total: number | null;
}

interface RawSavedTracksResponse {
  items?: Array<{
    track?: RawTrackItem | null;
  }>;
  next?: string | null;
  total?: number;
}

export async function getSavedTracksPage(
  offset = 0,
  limit = 50
): Promise<SpotifyPagedResult<SpotifyTrack>> {
  const safeLimit = Math.min(50, Math.max(1, limit));
  const safeOffset = Math.max(0, offset);
  const data = await requestSpotify<RawSavedTracksResponse>(
    `/me/tracks?limit=${safeLimit}&offset=${safeOffset}`,
    {},
    false
  );
  const items = (data?.items || [])
    .map((entry) => mapRawTrack(entry.track))
    .filter((t): t is SpotifyTrack => Boolean(t));
  return {
    items,
    hasMore: Boolean(data?.next),
    nextOffset: safeOffset + safeLimit,
    total: typeof data?.total === 'number' ? data.total : null,
  };
}

export async function getSavedTracks(limit = 50): Promise<SpotifyTrack[]> {
  const page = await getSavedTracksPage(0, limit);
  return page.items;
}

interface RawPlaylistItemsResponse {
  items?: Array<{
    item?: RawTrackItem | null;
    track?: RawTrackItem | null;
  }>;
  next?: string | null;
  total?: number;
}

export async function getPlaylistTracksPage(
  playlistId: string,
  offset = 0,
  limit = 50
): Promise<SpotifyPagedResult<SpotifyTrack>> {
  const safeLimit = Math.min(50, Math.max(1, limit));
  const safeOffset = Math.max(0, offset);
  const data = await requestSpotify<RawPlaylistItemsResponse>(
    `/playlists/${encodeURIComponent(playlistId)}/items?limit=${safeLimit}&offset=${safeOffset}`,
    {},
    false
  );
  const items = (data?.items || [])
    .map((entry) => mapRawTrack(entry.item || entry.track))
    .filter((t): t is SpotifyTrack => Boolean(t));
  return {
    items,
    hasMore: Boolean(data?.next),
    nextOffset: safeOffset + safeLimit,
    total: typeof data?.total === 'number' ? data.total : null,
  };
}

export async function getPlaylistTracks(playlistId: string): Promise<SpotifyTrack[]> {
  const page = await getPlaylistTracksPage(playlistId, 0, 50);
  return page.items;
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
  next?: string | null;
  total?: number;
}

export async function getUserPlaylistsPage(
  offset = 0,
  limit = 50
): Promise<SpotifyPagedResult<SpotifyPlaylist>> {
  const safeLimit = Math.min(50, Math.max(1, limit));
  const safeOffset = Math.max(0, offset);
  const data = await requestSpotify<RawPlaylistsResponse>(
    `/me/playlists?limit=${safeLimit}&offset=${safeOffset}`,
    {},
    false
  );
  const items = (data?.items || [])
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
  return {
    items,
    hasMore: Boolean(data?.next),
    nextOffset: safeOffset + safeLimit,
    total: typeof data?.total === 'number' ? data.total : null,
  };
}

export async function getUserPlaylists(): Promise<SpotifyPlaylist[]> {
  const page = await getUserPlaylistsPage(0, 50);
  return page.items;
}

interface RawRecentlyPlayedResponse {
  items?: Array<{
    track?: RawTrackItem | null;
  }>;
}

export async function getRecentlyPlayed(limit = 50): Promise<SpotifyTrack[]> {
  const safeLimit = Math.min(50, Math.max(1, limit));
  const data = await requestSpotify<RawRecentlyPlayedResponse>(
    `/me/player/recently-played?limit=${safeLimit}`,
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
