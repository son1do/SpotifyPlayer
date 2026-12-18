import type { SpotifyTrack } from '../../shared/types';

export interface LyricLine {
  timeMs: number;
  text: string;
}

interface LrcLibResponse {
  syncedLyrics?: string | null;
}

const lyricsCache = new Map<string, LyricLine[]>();

function parseLrc(lrc: string): LyricLine[] {
  const lines: LyricLine[] = [];
  const timeRegex = /\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/g;

  for (const rawLine of lrc.split(/\r?\n/)) {
    const timestamps: number[] = [];
    let match: RegExpExecArray | null;
    timeRegex.lastIndex = 0;

    while ((match = timeRegex.exec(rawLine)) !== null) {
      const minutes = Number(match[1]);
      const seconds = Number(match[2]);
      const fraction = match[3] || '0';
      const ms =
        fraction.length === 1
          ? Number(fraction) * 100
          : fraction.length === 2
            ? Number(fraction) * 10
            : Number(fraction);
      timestamps.push((minutes * 60 + seconds) * 1000 + ms);
    }

    if (timestamps.length === 0) continue;
    const text = rawLine.replace(timeRegex, '').trim();
    if (!text) continue;

    for (const timeMs of timestamps) {
      lines.push({ timeMs, text });
    }
  }

  lines.sort((a, b) => a.timeMs - b.timeMs);
  return lines;
}

const LYRICS_FETCH_TIMEOUT_MS = 8_000;
const inFlightLyrics = new Map<string, Promise<LyricLine[]>>();

async function fetchWithTimeout(url: string): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), LYRICS_FETCH_TIMEOUT_MS);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export async function fetchSyncedLyrics(track: SpotifyTrack): Promise<LyricLine[]> {
  const cached = lyricsCache.get(track.id);
  if (cached) return cached;

  const existing = inFlightLyrics.get(track.id);
  if (existing) return existing;

  const task = (async (): Promise<LyricLine[]> => {
    const primaryArtist = track.artists.split(',')[0]?.trim() || track.artists;
    const durationSec = Math.round(track.durationMs / 1000);

    let hadTransientError = false;

    try {
      const getParams = new URLSearchParams({
        track_name: track.name,
        artist_name: primaryArtist,
        ...(track.albumName ? { album_name: track.albumName } : {}),
        ...(durationSec > 0 ? { duration: String(durationSec) } : {}),
      });

      const res = await fetchWithTimeout(`https://lrclib.net/api/get?${getParams.toString()}`);
      if (res.ok) {
        const data = (await res.json()) as LrcLibResponse;
        if (data.syncedLyrics) {
          const parsed = parseLrc(data.syncedLyrics);
          lyricsCache.set(track.id, parsed);
          return parsed;
        }
      } else if (res.status === 429 || res.status >= 500) {
        hadTransientError = true;
      }

      const searchParams = new URLSearchParams({
        track_name: track.name,
        artist_name: primaryArtist,
      });
      const searchRes = await fetchWithTimeout(
        `https://lrclib.net/api/search?${searchParams.toString()}`
      );
      if (searchRes.ok) {
        const candidates = (await searchRes.json()) as LrcLibResponse[];
        const hit = candidates.find((item) => Boolean(item.syncedLyrics));
        if (hit?.syncedLyrics) {
          const parsed = parseLrc(hit.syncedLyrics);
          lyricsCache.set(track.id, parsed);
          return parsed;
        }
      } else if (searchRes.status === 429 || searchRes.status >= 500) {
        hadTransientError = true;
      }
    } catch {
      hadTransientError = true;
    }

    if (!hadTransientError) {
      lyricsCache.set(track.id, []);
    }
    return [];
  })();

  inFlightLyrics.set(track.id, task);
  try {
    return await task;
  } finally {
    if (inFlightLyrics.get(track.id) === task) {
      inFlightLyrics.delete(track.id);
    }
  }
}

export function getCurrentLyricIndex(lines: LyricLine[], progressMs: number): number {
  if (lines.length === 0) return -1;
  const adjustedMs = progressMs + 200;
  let low = 0;
  let high = lines.length - 1;
  let resultIndex = -1;

  while (low <= high) {
    const mid = (low + high) >> 1;
    if (lines[mid].timeMs <= adjustedMs) {
      resultIndex = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }

  return resultIndex;
}

export function getCurrentLyricLine(lines: LyricLine[], progressMs: number): string | null {
  const index = getCurrentLyricIndex(lines, progressMs);
  return index >= 0 ? lines[index].text : null;
}
