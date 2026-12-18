import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SpotifyTrack } from '../../shared/types';
import {
  fetchSyncedLyrics,
  getCurrentLyricIndex,
  getCurrentLyricLine,
  type LyricLine,
} from './lyricsClient';

function makeTrack(id: string, overrides: Partial<SpotifyTrack> = {}): SpotifyTrack {
  return {
    id,
    name: 'Test Song',
    artists: 'Artist A, Artist B',
    primaryArtist: 'Artist A',
    artistId: 'artist-1',
    albumId: 'album-1',
    albumName: 'Test Album',
    albumArtUrl: null,
    durationMs: 210_000,
    uri: `spotify:track:${id}`,
    ...overrides,
  };
}

describe('lyricsClient', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe('getCurrentLyricIndex / getCurrentLyricLine', () => {
    const lines: LyricLine[] = [
      { timeMs: 10_000, text: 'Line 1' },
      { timeMs: 20_000, text: 'Line 2' },
      { timeMs: 35_000, text: 'Line 3' },
    ];

    it('returns -1 and null for empty lines or before first lyric', () => {
      expect(getCurrentLyricIndex([], 5_000)).toBe(-1);
      expect(getCurrentLyricLine([], 5_000)).toBeNull();
      expect(getCurrentLyricIndex(lines, 5_000)).toBe(-1);
      expect(getCurrentLyricLine(lines, 5_000)).toBeNull();
    });

    it('applies 200ms lead time and binary-searches active line', () => {
      expect(getCurrentLyricIndex(lines, 9_800)).toBe(0);
      expect(getCurrentLyricLine(lines, 9_800)).toBe('Line 1');
      expect(getCurrentLyricIndex(lines, 19_799)).toBe(0);
      expect(getCurrentLyricIndex(lines, 19_800)).toBe(1);
      expect(getCurrentLyricLine(lines, 40_000)).toBe('Line 3');
    });
  });

  describe('fetchSyncedLyrics', () => {
    it('parses multi-timestamp LRC lines, sorts them, and caches the result', async () => {
      const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            syncedLyrics: [
              '[00:20.5] Second line',
              '[00:10.05][00:30.125] Repeated chorus',
              '[00:15.00]   ',
            ].join('\n'),
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      );

      const track = makeTrack('track-parse-cache');
      const result = await fetchSyncedLyrics(track);

      expect(result).toEqual([
        { timeMs: 10_050, text: 'Repeated chorus' },
        { timeMs: 20_500, text: 'Second line' },
        { timeMs: 30_125, text: 'Repeated chorus' },
      ]);
      expect(fetchMock).toHaveBeenCalledTimes(1);

      // Subsequent call hits in-memory cache
      const cached = await fetchSyncedLyrics(track);
      expect(cached).toEqual(result);
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('falls back to /api/search when /api/get returns 404', async () => {
      const fetchMock = vi
        .spyOn(globalThis, 'fetch')
        .mockResolvedValueOnce(new Response(null, { status: 404 }))
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify([
              { syncedLyrics: null },
              { syncedLyrics: '[00:05.00] Found via search' },
            ]),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          )
        );

      const result = await fetchSyncedLyrics(makeTrack('track-fallback'));
      expect(result).toEqual([{ timeMs: 5_000, text: 'Found via search' }]);
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it('does not cache empty result on transient 5xx/network error so retries succeed', async () => {
      const fetchMock = vi
        .spyOn(globalThis, 'fetch')
        .mockRejectedValueOnce(new Error('network down'))
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ syncedLyrics: '[00:03.00] Recovered' }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          })
        );

      const track = makeTrack('track-transient');
      const first = await fetchSyncedLyrics(track);
      expect(first).toEqual([]);

      const second = await fetchSyncedLyrics(track);
      expect(second).toEqual([{ timeMs: 3_000, text: 'Recovered' }]);
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it('caches empty result when LRCLIB definitively has no lyrics (404 + empty search)', async () => {
      const fetchMock = vi
        .spyOn(globalThis, 'fetch')
        .mockResolvedValueOnce(new Response(null, { status: 404 }))
        .mockResolvedValueOnce(
          new Response(JSON.stringify([]), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          })
        );

      const track = makeTrack('track-not-found');
      expect(await fetchSyncedLyrics(track)).toEqual([]);
      expect(await fetchSyncedLyrics(track)).toEqual([]);
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it('deduplicates concurrent in-flight fetches for the same track', async () => {
      let resolveFetch!: (res: Response) => void;
      const pending = new Promise<Response>((resolve) => {
        resolveFetch = resolve;
      });
      const fetchMock = vi.spyOn(globalThis, 'fetch').mockReturnValueOnce(pending);

      const track = makeTrack('track-concurrent');
      const p1 = fetchSyncedLyrics(track);
      const p2 = fetchSyncedLyrics(track);
      resolveFetch(
        new Response(JSON.stringify({ syncedLyrics: '[00:02.00] Shared' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      );

      const [r1, r2] = await Promise.all([p1, p2]);
      expect(r1).toEqual([{ timeMs: 2_000, text: 'Shared' }]);
      expect(r2).toEqual(r1);
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
  });
});
