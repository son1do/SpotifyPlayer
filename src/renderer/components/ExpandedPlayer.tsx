import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  Disc3,
  FolderPlus,
  Heart,
  Laptop,
  ListPlus,
  Lock,
  Minus,
  Music2,
  Pause,
  Pin,
  PinOff,
  Play,
  RefreshCw,
  Repeat,
  Repeat1,
  Search,
  Settings,
  Shuffle,
  SkipBack,
  SkipForward,
  Smartphone,
  Speaker,
  User,
  Volume1,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  SpotifyAlbum,
  SpotifyArtist,
  SpotifyDevice,
  SpotifyPlaybackState,
  SpotifyPlaylist,
  SpotifyQueueData,
  SpotifySearchType,
  SpotifyTrack,
  ViewMode,
} from '../../shared/types';
import type { LyricLine } from '../api/lyricsClient';
import {
  addTrackToPlaylist,
  getAlbumTracks,
  getArtistImageUrl,
  getArtistTracks,
  getPlaylistTracksPage,
  getSavedTracksPage,
  searchSpotify,
  SpotifyApiError,
} from '../api/spotifyClient';
import { MarqueeText } from './MarqueeText';
import { ViewModeMenu } from './ViewModeMenu';
import { WaveformSeekBar } from './WaveformSeekBar';

type ExplorerTab = 'search' | 'playlists' | 'liked' | 'recent' | 'queue' | 'lyrics';

interface DrilldownState {
  kind: 'album' | 'artist' | 'playlist';
  title: string;
  subtitle?: string;
  imageUrl?: string | null;
  contextUri?: string;
  playlistId?: string;
  tracks: SpotifyTrack[];
  loading: boolean;
  loadingMore?: boolean;
  hasMore?: boolean;
  nextOffset?: number;
  error: string | null;
}

interface ExpandedPlayerProps {
  playback: SpotifyPlaybackState | null;
  canPlay: boolean;
  displayProgressMs: number;
  isLiked: boolean;
  likeBusy: boolean;
  alwaysOnTop: boolean;
  clickThroughEnabled: boolean;
  clickThroughShortcut: string;
  hasUpdate: boolean;
  hasHealthWarning?: boolean;
  lyrics: LyricLine[];
  activeLyricIndex: number;
  currentLyric: string | null;
  lyricsLoading: boolean;
  volumePercent: number;
  statusMessage: string | null;
  devices: SpotifyDevice[];
  devicesLoading: boolean;
  queueData: SpotifyQueueData | null;
  queueLoading: boolean;
  playlists: SpotifyPlaylist[];
  playlistsHasMore: boolean;
  playlistsLoadingMore: boolean;
  recentTracks: SpotifyTrack[];
  libraryLoading: boolean;
  libraryScopeError: boolean;
  onRefreshDevices: () => Promise<void>;
  onSelectDevice: (deviceId: string) => Promise<void>;
  onRefreshQueue: () => Promise<void>;
  onRefreshLibrary: () => Promise<void>;
  onLoadMorePlaylists: () => Promise<void>;
  onPlayTrackUri: (uri: string) => Promise<void>;
  onPlayContextUri: (uri: string) => Promise<void>;
  onPlayContextTrack: (contextUri: string, trackUri: string) => Promise<void>;
  onAddToQueue: (uri: string) => Promise<boolean>;
  onTogglePlay: () => void;
  onPrevious: () => void;
  onNext: () => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onSeekStart: () => void;
  onSeekChange: (ms: number) => void;
  onSeekCommit: (ms: number) => void;
  onVolumeStart: () => void;
  onVolumeChange: (volume: number) => void;
  onVolumeCommit: (volume: number) => void;
  onVolumeWheel: (deltaY: number) => void;
  onToggleMute: () => void;
  onToggleLike: () => void;
  onToggleAlwaysOnTop: () => void;
  onToggleClickThrough: () => void;
  onChangeViewMode: (mode: ViewMode) => void;
  onOpenSettings: () => void;
  onMinimize: () => void;
  onClose: () => void;
}

const SEARCH_TYPE_OPTIONS: Array<{ value: SpotifySearchType; label: string }> = [
  { value: 'track', label: '曲' },
  { value: 'album', label: 'アルバム' },
  { value: 'artist', label: 'アーティスト' },
  { value: 'playlist', label: 'プレイリスト' },
];

function formatTime(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

function DeviceTypeIcon({ type }: { type: string }) {
  const lower = type.toLowerCase();
  if (lower.includes('phone')) return <Smartphone size={13} />;
  if (lower.includes('speaker') || lower.includes('cast') || lower.includes('avr')) {
    return <Speaker size={13} />;
  }
  return <Laptop size={13} />;
}

export function ExpandedPlayer({
  playback,
  canPlay,
  displayProgressMs,
  isLiked,
  likeBusy,
  alwaysOnTop,
  clickThroughEnabled,
  clickThroughShortcut,
  hasUpdate,
  hasHealthWarning,
  lyrics,
  activeLyricIndex,
  currentLyric,
  lyricsLoading,
  volumePercent,
  statusMessage,
  devices,
  devicesLoading,
  queueData,
  queueLoading,
  playlists,
  playlistsHasMore,
  playlistsLoadingMore,
  recentTracks,
  libraryLoading,
  libraryScopeError,
  onRefreshDevices,
  onSelectDevice,
  onRefreshQueue,
  onRefreshLibrary,
  onLoadMorePlaylists,
  onPlayTrackUri,
  onPlayContextUri,
  onPlayContextTrack,
  onAddToQueue,
  onTogglePlay,
  onPrevious,
  onNext,
  onToggleShuffle,
  onCycleRepeat,
  onSeekStart,
  onSeekChange,
  onSeekCommit,
  onVolumeStart,
  onVolumeChange,
  onVolumeCommit,
  onVolumeWheel,
  onToggleMute,
  onToggleLike,
  onToggleAlwaysOnTop,
  onToggleClickThrough,
  onChangeViewMode,
  onOpenSettings,
  onMinimize,
  onClose,
}: ExpandedPlayerProps) {
  const [activeTab, setActiveTab] = useState<ExplorerTab>('search');
  const [devicesOpen, setDevicesOpen] = useState(false);
  const [heartBurst, setHeartBurst] = useState(false);

  // Search state
  const [query, setQuery] = useState('');
  const [searchType, setSearchType] = useState<SpotifySearchType>('track');
  const [searchTracks, setSearchTracks] = useState<SpotifyTrack[]>([]);
  const [searchAlbums, setSearchAlbums] = useState<SpotifyAlbum[]>([]);
  const [searchArtists, setSearchArtists] = useState<SpotifyArtist[]>([]);
  const [searchPlaylists, setSearchPlaylists] = useState<SpotifyPlaylist[]>([]);
  const [searchHasMore, setSearchHasMore] = useState(false);
  const [searchNextOffset, setSearchNextOffset] = useState(0);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const searchSeqRef = useRef(0);
  const searchDebounceTimerRef = useRef<number | null>(null);
  const prevQueryRef = useRef('');
  const drilldownSeqRef = useRef(0);
  const savedSeqRef = useRef(0);

  // Unified drill-down view (album / artist / playlist tracks)
  const [drilldown, setDrilldown] = useState<DrilldownState | null>(null);

  // Saved tracks (Liked Songs) state
  const [savedTracks, setSavedTracks] = useState<SpotifyTrack[]>([]);
  const [savedHasMore, setSavedHasMore] = useState(false);
  const [savedNextOffset, setSavedNextOffset] = useState(0);
  const [savedLoading, setSavedLoading] = useState(false);
  const [savedError, setSavedError] = useState<string | null>(null);
  const [savedLoaded, setSavedLoaded] = useState(false);

  // Add to playlist modal state
  const [addTargetTrack, setAddTargetTrack] = useState<SpotifyTrack | null>(null);
  const [addingPlaylistId, setAddingPlaylistId] = useState<string | null>(null);
  const [addedPlaylistId, setAddedPlaylistId] = useState<string | null>(null);
  const [addPlaylistError, setAddPlaylistError] = useState<string | null>(null);
  const [addScopeError, setAddScopeError] = useState(false);

  // Queued confirmation feedback
  const [queuedUri, setQueuedUri] = useState<string | null>(null);
  const queuedTimerRef = useRef<number | null>(null);
  const addModalCloseTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (queuedTimerRef.current !== null) {
        window.clearTimeout(queuedTimerRef.current);
      }
      if (addModalCloseTimerRef.current !== null) {
        window.clearTimeout(addModalCloseTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!addTargetTrack && !devicesOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (addModalCloseTimerRef.current !== null) {
          window.clearTimeout(addModalCloseTimerRef.current);
          addModalCloseTimerRef.current = null;
        }
        setAddTargetTrack(null);
        setAddedPlaylistId(null);
        setDevicesOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [addTargetTrack, devicesOpen]);

  const lyricsScrollRef = useRef<HTMLDivElement | null>(null);
  const activeLyricRef = useRef<HTMLButtonElement | null>(null);
  const prevLikedRef = useRef(isLiked);
  const tabListRef = useRef<HTMLDivElement | null>(null);
  const tabBtnRefs = useRef<Partial<Record<ExplorerTab, HTMLButtonElement | null>>>({});
  const [tabIndicator, setTabIndicator] = useState<{ left: number; width: number }>({
    left: 0,
    width: 0,
  });
  const [artworkTilt, setArtworkTilt] = useState<{
    rx: number;
    ry: number;
    gx: number;
    gy: number;
    active: boolean;
  }>({ rx: 0, ry: 0, gx: 50, gy: 50, active: false });
  const [volumeTooltipVisible, setVolumeTooltipVisible] = useState(false);

  useEffect(() => {
    const updateIndicator = () => {
      const btn = tabBtnRefs.current[activeTab];
      if (!btn) return;
      setTabIndicator({ left: btn.offsetLeft, width: btn.offsetWidth });
    };
    updateIndicator();
    const listEl = tabListRef.current;
    if (!listEl || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(updateIndicator);
    observer.observe(listEl);
    return () => observer.disconnect();
  }, [activeTab]);

  useEffect(() => {
    if (!prevLikedRef.current && isLiked) {
      setHeartBurst(true);
      const timer = window.setTimeout(() => setHeartBurst(false), 620);
      prevLikedRef.current = isLiked;
      return () => window.clearTimeout(timer);
    }
    prevLikedRef.current = isLiked;
  }, [isLiked]);

  useEffect(() => {
    const container = lyricsScrollRef.current;
    const item = activeLyricRef.current;
    if (activeTab === 'lyrics' && container && item) {
      const targetTop =
        item.offsetTop - container.clientHeight / 2 + item.clientHeight / 2;
      container.scrollTo({
        top: Math.max(0, targetTop),
        behavior: 'smooth',
      });
    }
  }, [activeTab, activeLyricIndex]);

  const runSearch = useCallback(
    async (q: string, type: SpotifySearchType, offset = 0, append = false) => {
      const trimmed = q.trim();
      const seq = ++searchSeqRef.current;
      if (!trimmed) {
        setSearchTracks([]);
        setSearchAlbums([]);
        setSearchArtists([]);
        setSearchPlaylists([]);
        setSearchHasMore(false);
        setSearchNextOffset(0);
        setSearchError(null);
        return;
      }
      setSearchLoading(true);
      setSearchError(null);
      const mergeById = <T extends { id: string }>(prev: T[], next: T[]): T[] => {
        const seen = new Set(prev.map((item) => item.id));
        const merged = [...prev];
        for (const item of next) {
          if (!seen.has(item.id)) {
            seen.add(item.id);
            merged.push(item);
          }
        }
        return merged;
      };
      try {
        const pages = !append && offset === 0 ? 2 : 1;
        const res = await searchSpotify(trimmed, type, offset, pages);
        if (seq !== searchSeqRef.current) return;
        if (type === 'track') {
          setSearchTracks((prev) => (append ? mergeById(prev, res.tracks) : res.tracks));
        } else if (type === 'album') {
          setSearchAlbums((prev) => (append ? mergeById(prev, res.albums) : res.albums));
        } else if (type === 'artist') {
          setSearchArtists((prev) => (append ? mergeById(prev, res.artists) : res.artists));
        } else {
          setSearchPlaylists((prev) => (append ? mergeById(prev, res.playlists) : res.playlists));
        }
        setSearchHasMore(res.hasMore);
        setSearchNextOffset(res.nextOffset);
      } catch (err) {
        if (seq !== searchSeqRef.current) return;
        setSearchError(err instanceof SpotifyApiError ? err.message : '検索に失敗しました');
      } finally {
        if (seq === searchSeqRef.current) {
          setSearchLoading(false);
        }
      }
    },
    []
  );

  // Debounced search on query or searchType change
  useEffect(() => {
    const trimmed = query.trim();
    const queryChanged = trimmed !== prevQueryRef.current;
    prevQueryRef.current = trimmed;

    setSearchHasMore(false);
    setSearchNextOffset(0);
    setSearchError(null);

    if (!trimmed) {
      searchSeqRef.current += 1;
      setSearchTracks([]);
      setSearchAlbums([]);
      setSearchArtists([]);
      setSearchPlaylists([]);
      setSearchLoading(false);
      return;
    }

    if (queryChanged) {
      setSearchTracks([]);
      setSearchAlbums([]);
      setSearchArtists([]);
      setSearchPlaylists([]);
    }

    setActiveTab('search');
    drilldownSeqRef.current += 1;
    setDrilldown(null);
    setSearchLoading(true);
    if (searchDebounceTimerRef.current) {
      window.clearTimeout(searchDebounceTimerRef.current);
    }
    searchDebounceTimerRef.current = window.setTimeout(() => {
      searchDebounceTimerRef.current = null;
      void runSearch(query, searchType, 0, false);
    }, 350);
    return () => {
      if (searchDebounceTimerRef.current) {
        window.clearTimeout(searchDebounceTimerRef.current);
        searchDebounceTimerRef.current = null;
      }
    };
  }, [query, searchType, runSearch]);

  const loadSavedTracks = useCallback(async (offset = 0, append = false) => {
    const seq = ++savedSeqRef.current;
    setSavedLoading(true);
    setSavedError(null);
    try {
      const page = await getSavedTracksPage(offset, 50);
      if (seq !== savedSeqRef.current) return;
      setSavedTracks((prev) => {
        if (!append) return page.items;
        const seen = new Set(prev.map((t) => t.id));
        const merged = [...prev];
        for (const item of page.items) {
          if (!seen.has(item.id)) {
            seen.add(item.id);
            merged.push(item);
          }
        }
        return merged;
      });
      setSavedHasMore(page.hasMore);
      setSavedNextOffset(page.nextOffset);
      setSavedLoaded(true);
    } catch (err) {
      if (seq !== savedSeqRef.current) return;
      setSavedError(err instanceof SpotifyApiError ? err.message : 'お気に入り曲の取得に失敗しました');
    } finally {
      if (seq === savedSeqRef.current) {
        setSavedLoading(false);
      }
    }
  }, []);

  const openAlbumDrilldown = useCallback(
    async (albumId: string, albumName: string, albumArtUrl: string | null, albumUri?: string) => {
      const seq = ++drilldownSeqRef.current;
      setActiveTab('search');
      setDrilldown({
        kind: 'album',
        title: albumName || 'アルバム',
        imageUrl: albumArtUrl,
        contextUri: albumUri || `spotify:album:${albumId}`,
        tracks: [],
        loading: true,
        error: null,
      });
      try {
        const items = await getAlbumTracks(albumId, albumName, albumArtUrl);
        if (seq !== drilldownSeqRef.current) return;
        setDrilldown((prev) => (prev ? { ...prev, tracks: items, loading: false } : prev));
      } catch (err) {
        if (seq !== drilldownSeqRef.current) return;
        setDrilldown((prev) =>
          prev
            ? {
                ...prev,
                loading: false,
                error: err instanceof SpotifyApiError ? err.message : 'アルバムの曲一覧を取得できませんでした',
              }
            : prev
        );
      }
    },
    []
  );

  const openArtistDrilldown = useCallback(
    async (
      artistId: string | null,
      artistName: string,
      artistUri?: string,
      artistImageUrl?: string | null
    ) => {
      const seq = ++drilldownSeqRef.current;
      setActiveTab('search');
      setDrilldown({
        kind: 'artist',
        title: artistName,
        subtitle: 'アーティストの楽曲',
        imageUrl: artistImageUrl ?? null,
        contextUri: artistUri,
        tracks: [],
        loading: true,
        error: null,
      });
      try {
        const [items, fetchedImageUrl] = await Promise.all([
          getArtistTracks(artistId, artistName),
          !artistImageUrl && artistId ? getArtistImageUrl(artistId) : Promise.resolve(null),
        ]);
        if (seq !== drilldownSeqRef.current) return;
        setDrilldown((prev) =>
          prev
            ? {
                ...prev,
                imageUrl: prev.imageUrl || fetchedImageUrl || null,
                tracks: items,
                loading: false,
              }
            : prev
        );
      } catch (err) {
        if (seq !== drilldownSeqRef.current) return;
        setDrilldown((prev) =>
          prev
            ? {
                ...prev,
                loading: false,
                error: err instanceof SpotifyApiError ? err.message : 'アーティストの楽曲を取得できませんでした',
              }
            : prev
        );
      }
    },
    []
  );

  const openPlaylistDrilldown = useCallback(async (pl: SpotifyPlaylist, targetTab?: ExplorerTab) => {
    const seq = ++drilldownSeqRef.current;
    if (targetTab) setActiveTab(targetTab);
    setDrilldown({
      kind: 'playlist',
      title: pl.name,
      subtitle: pl.ownerName || undefined,
      imageUrl: pl.imageUrl,
      contextUri: pl.uri,
      playlistId: pl.id,
      tracks: [],
      loading: true,
      loadingMore: false,
      hasMore: false,
      nextOffset: 0,
      error: null,
    });
    try {
      const page = await getPlaylistTracksPage(pl.id, 0, 50);
      if (seq !== drilldownSeqRef.current) return;
      setDrilldown((prev) =>
        prev
          ? {
              ...prev,
              tracks: page.items,
              hasMore: page.hasMore,
              nextOffset: page.nextOffset,
              loading: false,
            }
          : prev
      );
    } catch (err) {
      if (seq !== drilldownSeqRef.current) return;
      setDrilldown((prev) =>
        prev
          ? {
              ...prev,
              loading: false,
              error: err instanceof SpotifyApiError ? err.message : 'プレイリストの曲一覧を取得できませんでした',
            }
          : prev
      );
    }
  }, []);

  const loadMorePlaylistTracks = useCallback(async () => {
    if (
      !drilldown ||
      drilldown.kind !== 'playlist' ||
      !drilldown.playlistId ||
      !drilldown.hasMore ||
      drilldown.loadingMore
    ) {
      return;
    }
    const seq = drilldownSeqRef.current;
    const targetId = drilldown.playlistId;
    const nextOffset = drilldown.nextOffset ?? drilldown.tracks.length;
    setDrilldown((prev) => (prev ? { ...prev, loadingMore: true } : prev));
    try {
      const page = await getPlaylistTracksPage(targetId, nextOffset, 50);
      if (seq !== drilldownSeqRef.current) return;
      setDrilldown((prev) => {
        if (!prev || prev.playlistId !== targetId) return prev;
        return {
          ...prev,
          tracks: [...prev.tracks, ...page.items],
          hasMore: page.hasMore,
          nextOffset: page.nextOffset,
          loadingMore: false,
        };
      });
    } catch (err) {
      if (seq !== drilldownSeqRef.current) return;
      setDrilldown((prev) =>
        prev
          ? {
              ...prev,
              loadingMore: false,
              error: err instanceof SpotifyApiError ? err.message : '追加の曲を取得できませんでした',
            }
          : prev
      );
    }
  }, [drilldown]);

  const handleSelectTab = (tab: ExplorerTab) => {
    setActiveTab(tab);
    drilldownSeqRef.current += 1;
    setDrilldown(null);
    if ((tab === 'playlists' || tab === 'recent') && playlists.length === 0 && recentTracks.length === 0) {
      void onRefreshLibrary();
    } else if (tab === 'liked' && !savedLoaded) {
      void loadSavedTracks();
    } else if (tab === 'queue') {
      void onRefreshQueue();
    }
  };

  const handleQueueClick = async (e: React.MouseEvent, uri: string) => {
    e.stopPropagation();
    const ok = await onAddToQueue(uri);
    if (!ok) return;
    setQueuedUri(uri);
    if (queuedTimerRef.current !== null) {
      window.clearTimeout(queuedTimerRef.current);
    }
    queuedTimerRef.current = window.setTimeout(() => {
      queuedTimerRef.current = null;
      setQueuedUri((prev) => (prev === uri ? null : prev));
    }, 1500);
  };

  const handleOpenAddToPlaylist = (e: React.MouseEvent, target: SpotifyTrack) => {
    e.stopPropagation();
    if (addModalCloseTimerRef.current !== null) {
      window.clearTimeout(addModalCloseTimerRef.current);
      addModalCloseTimerRef.current = null;
    }
    setAddTargetTrack(target);
    setAddedPlaylistId(null);
    setAddPlaylistError(null);
    setAddScopeError(false);
    if (playlists.length === 0) {
      void onRefreshLibrary();
    }
  };

  const handleConfirmAddToPlaylist = async (playlistId: string) => {
    if (!addTargetTrack || addingPlaylistId) return;
    setAddingPlaylistId(playlistId);
    setAddPlaylistError(null);
    setAddScopeError(false);
    try {
      await addTrackToPlaylist(playlistId, addTargetTrack.uri);
      setAddedPlaylistId(playlistId);
      if (addModalCloseTimerRef.current !== null) {
        window.clearTimeout(addModalCloseTimerRef.current);
      }
      addModalCloseTimerRef.current = window.setTimeout(() => {
        addModalCloseTimerRef.current = null;
        setAddTargetTrack(null);
        setAddedPlaylistId(null);
      }, 850);
    } catch (err) {
      if (err instanceof SpotifyApiError && err.status === 403) {
        setAddScopeError(true);
      } else {
        setAddPlaylistError(
          err instanceof SpotifyApiError ? err.message : 'プレイリストへの追加に失敗しました'
        );
      }
    } finally {
      setAddingPlaylistId(null);
    }
  };

  const track = playback?.track ?? null;
  const durationMs = track?.durationMs ?? 0;
  const isPlaying = Boolean(playback?.isPlaying);
  const supportsVolume = playback?.supportsVolume ?? true;
  const repeatState = playback?.repeatState ?? 'off';
  const VolumeIcon =
    volumePercent === 0 ? VolumeX : volumePercent < 50 ? Volume1 : Volume2;

  const currentSearchCount =
    searchType === 'track'
      ? searchTracks.length
      : searchType === 'album'
        ? searchAlbums.length
        : searchType === 'artist'
          ? searchArtists.length
          : searchPlaylists.length;

  const trackProgressPercent =
    durationMs > 0 ? Math.max(0, Math.min(100, (displayProgressMs / durationMs) * 100)) : 0;

  const renderTrackList = (
    items: SpotifyTrack[],
    onPlay: (t: SpotifyTrack) => void,
    emptyText: string,
    showRank = false
  ) => {
    if (items.length === 0) {
      return <div className="panel-empty">{emptyText}</div>;
    }
    return items.map((item, idx) => {
      const isCurrent = track?.id === item.id;
      const isQueued = queuedUri === item.uri;
      return (
        <div
          key={`${item.id}-${idx}`}
          className={`exp-track-row ${isCurrent ? 'is-current' : ''}`}
          style={
            isCurrent
              ? ({ '--row-progress': `${trackProgressPercent.toFixed(1)}%` } as React.CSSProperties)
              : undefined
          }
          onClick={() => onPlay(item)}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.target !== e.currentTarget) return;
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onPlay(item);
            }
          }}
        >
          {showRank && (
            <span className={`exp-track-rank ${isCurrent ? 'is-accent' : ''}`}>
              {String(idx + 1).padStart(2, '0')}
            </span>
          )}
          <div className="media-thumb">
            {item.albumArtUrl ? <img src={item.albumArtUrl} alt="" /> : <Music2 size={14} />}
            {isCurrent && isPlaying ? (
              <span className="exp-thumb-eq" aria-hidden="true">
                <span className="eq-bars is-playing">
                  <i />
                  <i />
                  <i />
                </span>
              </span>
            ) : (
              <span className="exp-thumb-play" aria-hidden="true">
                <Play size={12} fill="currentColor" className="play-icon-offset" />
              </span>
            )}
          </div>
          <div className="media-info">
            <div className={`media-title ${isCurrent ? 'is-accent' : ''}`}>{item.name}</div>
            <div className="media-sub">{item.artists}</div>
          </div>
          <span className="exp-track-duration">{formatTime(item.durationMs)}</span>
          <button
            type="button"
            className="icon-btn exp-queue-btn"
            onClick={(e) => handleOpenAddToPlaylist(e, item)}
            title="プレイリストに追加"
            aria-label="プレイリストに追加"
          >
            <FolderPlus size={12} />
          </button>
          <button
            type="button"
            className={`icon-btn exp-queue-btn ${isQueued ? 'is-active' : ''}`}
            onClick={(e) => void handleQueueClick(e, item.uri)}
            title={isQueued ? 'キューに追加しました' : '次に再生（キューに追加）'}
            aria-label="次に再生に追加"
          >
            {isQueued ? <Check size={13} /> : <ListPlus size={13} />}
          </button>
        </div>
      );
    });
  };

  const renderSkeletonRows = (count = 6) => (
    <div className="exp-skeleton-list" aria-hidden="true">
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="exp-skeleton-row">
          <div className="exp-skeleton-thumb shimmer-block" />
          <div className="exp-skeleton-lines">
            <div
              className="exp-skeleton-line shimmer-block"
              style={{ width: `${56 + ((idx * 17) % 34)}%` }}
            />
            <div
              className="exp-skeleton-line is-sub shimmer-block"
              style={{ width: `${34 + ((idx * 13) % 28)}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  );

  return (
    <div className="expanded-player drag-region">
      <div className="top-bar expanded-top-bar drag-region">
        <button
          type="button"
          className={`device-pill no-drag ${devicesOpen ? 'is-open' : ''}`}
          onClick={() => {
            const next = !devicesOpen;
            setDevicesOpen(next);
            if (next) void onRefreshDevices();
          }}
          title="再生デバイスを切り替え"
        >
          {isPlaying ? (
            <span className="eq-bars is-playing" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
          ) : (
            <span className="status-dot" />
          )}
          <span className="device-name">{playback?.deviceName || 'Spotify 未再生'}</span>
          <ChevronDown size={11} className="device-chevron" />
        </button>

        <div className="top-bar-spacer drag-region" aria-hidden="true" />

        <div className="window-actions no-drag">
          <button
            type="button"
            className={`icon-btn ${clickThroughEnabled ? 'is-active' : ''}`}
            onClick={onToggleClickThrough}
            title={`クリック透過ロック (${clickThroughShortcut} で切替)`}
            aria-label="クリック透過ロックを切り替え"
          >
            <Lock size={12} />
          </button>
          <button
            type="button"
            className={`icon-btn ${alwaysOnTop ? 'is-active' : ''}`}
            onClick={onToggleAlwaysOnTop}
            title={alwaysOnTop ? '常に最前面: ON' : '常に最前面: OFF'}
            aria-label="常に最前面を切り替え"
          >
            {alwaysOnTop ? <Pin size={13} /> : <PinOff size={13} />}
          </button>
          <ViewModeMenu currentMode="expanded" onChangeMode={onChangeViewMode} />
          <button
            type="button"
            className="icon-btn settings-icon-btn"
            onClick={onOpenSettings}
            title={
              hasHealthWarning
                ? '設定（署名・認証の確認が必要）'
                : hasUpdate
                  ? '設定（アップデートあり）'
                  : '設定'
            }
            aria-label="設定を開く"
          >
            <Settings size={13} />
            {(hasHealthWarning || hasUpdate) && (
              <span
                className={`update-dot ${hasHealthWarning ? 'is-warning' : ''}`}
                aria-hidden="true"
              />
            )}
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={onMinimize}
            title="最小化"
            aria-label="ウィンドウを最小化"
          >
            <Minus size={13} />
          </button>
          <button
            type="button"
            className="icon-btn close-btn"
            onClick={onClose}
            title="閉じる"
            aria-label="アプリを閉じる"
          >
            <X size={13} />
          </button>
        </div>
      </div>

      <div className="expanded-body">
        {/* Left Pane: Now Playing */}
        <div
          className="expanded-left"
          onWheel={(e) => onVolumeWheel(e.deltaY)}
        >
          <button
            type="button"
            className={`exp-artwork-stage no-drag ${isPlaying ? 'is-playing' : 'is-paused'} ${track?.albumId ? 'is-jumpable' : ''} ${artworkTilt.active ? 'is-tilting' : ''}`}
            disabled={!track?.albumId}
            style={
              {
                '--tilt-x': `${artworkTilt.rx}deg`,
                '--tilt-y': `${artworkTilt.ry}deg`,
                '--glare-x': `${artworkTilt.gx}%`,
                '--glare-y': `${artworkTilt.gy}%`,
              } as React.CSSProperties
            }
            onMouseMove={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              if (rect.width <= 0 || rect.height <= 0) return;
              const nx = (e.clientX - rect.left) / rect.width;
              const ny = (e.clientY - rect.top) / rect.height;
              setArtworkTilt({
                rx: Number(((0.5 - ny) * 10).toFixed(2)),
                ry: Number(((nx - 0.5) * 10).toFixed(2)),
                gx: Math.round(nx * 100),
                gy: Math.round(ny * 100),
                active: true,
              });
            }}
            onMouseLeave={() => {
              setArtworkTilt({ rx: 0, ry: 0, gx: 50, gy: 50, active: false });
            }}
            onClick={() => {
              if (track?.albumId) {
                void openAlbumDrilldown(track.albumId, track.albumName, track.albumArtUrl);
              }
            }}
            title={track?.albumId ? `アルバム「${track.albumName}」の収録曲を表示` : undefined}
          >
            {track?.albumArtUrl && (
              <div
                className="exp-artwork-glow"
                style={{ backgroundImage: `url(${track.albumArtUrl})` }}
                aria-hidden="true"
              />
            )}
            <div className={`exp-vinyl-disc ${isPlaying ? 'is-spinning' : ''}`} aria-hidden="true">
              <span className="vinyl-grooves" />
              <span className="vinyl-label" />
            </div>
            <div className="exp-artwork-box">
              {track?.albumArtUrl ? (
                <img
                  key={track.id}
                  src={track.albumArtUrl}
                  alt={track.albumName}
                  className="artwork-img artwork-fade"
                  draggable={false}
                />
              ) : (
                <div className="artwork-placeholder">
                  <Music2 size={38} />
                </div>
              )}
              <span className="exp-artwork-glare" aria-hidden="true" />
            </div>
            {track?.albumArtUrl && (
              <div
                className="exp-artwork-reflection"
                style={{ backgroundImage: `url(${track.albumArtUrl})` }}
                aria-hidden="true"
              />
            )}
          </button>

          <div className="exp-meta-row">
            <div className="track-meta" key={track?.id || 'empty'}>
              <MarqueeText
                text={track ? track.name : '再生中の曲はありません'}
                className="track-title track-fade"
              />
              {track ? (
                <>
                  <button
                    type="button"
                    className="exp-jump-link no-drag"
                    onClick={() => void openArtistDrilldown(track.artistId, track.primaryArtist)}
                    title={`${track.primaryArtist} の楽曲を表示`}
                  >
                    <MarqueeText text={track.artists} className="track-artist track-fade" />
                  </button>
                  {track.albumName && (
                    <button
                      type="button"
                      className="exp-context-chip no-drag"
                      disabled={!track.albumId}
                      onClick={() => {
                        if (track.albumId) {
                          void openAlbumDrilldown(track.albumId, track.albumName, track.albumArtUrl);
                        }
                      }}
                      title={track.albumName}
                    >
                      <Disc3 size={10} />
                      <span>{track.albumName}</span>
                    </button>
                  )}
                </>
              ) : (
                <MarqueeText
                  text="右から曲を検索・選択して再生"
                  className="track-artist track-fade"
                />
              )}
            </div>

            <div className="exp-meta-actions no-drag">
              <button
                type="button"
                className="icon-btn"
                onClick={(e) => track && handleOpenAddToPlaylist(e, track)}
                disabled={!track}
                title="この曲をプレイリストに追加"
                aria-label="プレイリストに追加"
              >
                <FolderPlus size={14} />
              </button>
              <button
                type="button"
                className={`like-btn ${isLiked ? 'is-liked' : ''} ${heartBurst ? 'is-bursting' : ''}`}
                onClick={onToggleLike}
                disabled={!track || likeBusy}
                title={isLiked ? 'お気に入りから削除' : 'お気に入りに追加'}
                aria-label="お気に入りを切り替え"
              >
                <Heart size={16} fill={isLiked ? 'currentColor' : 'none'} className="heart-icon" />
                {heartBurst && (
                  <span className="heart-particles" aria-hidden="true">
                    <i />
                    <i />
                    <i />
                    <i />
                    <i />
                    <i />
                  </span>
                )}
              </button>
            </div>
          </div>

          {statusMessage && <div className="status-banner">{statusMessage}</div>}

          <WaveformSeekBar
            trackId={track?.id ?? null}
            progressMs={displayProgressMs}
            durationMs={durationMs}
            disabled={!track || durationMs <= 0}
            onSeekStart={onSeekStart}
            onSeekChange={onSeekChange}
            onSeekCommit={onSeekCommit}
          />

          <div className="exp-transport no-drag">
            <button
              type="button"
              className={`icon-btn mode-btn ${playback?.shuffleState ? 'is-active' : ''}`}
              onClick={onToggleShuffle}
              disabled={!playback}
              title={playback?.shuffleState ? 'シャッフル: ON' : 'シャッフル: OFF'}
            >
              <Shuffle size={13} />
            </button>
            <button
              type="button"
              className="control-btn"
              onClick={onPrevious}
              disabled={!playback}
              title="前の曲"
            >
              <SkipBack size={16} fill="currentColor" />
            </button>
            <button
              type="button"
              className={`play-btn ${isPlaying ? 'is-playing' : ''}`}
              onClick={onTogglePlay}
              disabled={!canPlay}
              title={isPlaying ? '一時停止' : '再生'}
            >
              <span key={isPlaying ? 'pause' : 'play'} className="icon-morph">
                {isPlaying ? (
                  <Pause size={16} fill="currentColor" />
                ) : (
                  <Play size={16} fill="currentColor" className="play-icon-offset" />
                )}
              </span>
            </button>
            <button
              type="button"
              className="control-btn"
              onClick={onNext}
              disabled={!playback}
              title="次の曲"
            >
              <SkipForward size={16} fill="currentColor" />
            </button>
            <button
              type="button"
              className={`icon-btn mode-btn ${repeatState !== 'off' ? 'is-active' : ''}`}
              onClick={onCycleRepeat}
              disabled={!playback}
              title={
                repeatState === 'track'
                  ? 'リピート: 1曲'
                  : repeatState === 'context'
                    ? 'リピート: 全曲'
                    : 'リピート: OFF'
              }
            >
              {repeatState === 'track' ? <Repeat1 size={13} /> : <Repeat size={13} />}
            </button>
          </div>

          <div className={`exp-volume-row ${volumePercent === 0 ? 'is-muted' : ''}`}>
            <button
              type="button"
              className="icon-btn no-drag"
              onClick={onToggleMute}
              disabled={!playback || !supportsVolume}
              aria-label="ミュートを切り替え"
            >
              <VolumeIcon size={14} />
            </button>
            <div
              className="exp-volume-slider-wrap no-drag"
              onMouseEnter={() => {
                if (playback && supportsVolume) setVolumeTooltipVisible(true);
              }}
              onMouseLeave={() => setVolumeTooltipVisible(false)}
            >
              {volumeTooltipVisible && playback && supportsVolume && (
                <span
                  className="exp-volume-tooltip"
                  style={{ left: `${Math.max(8, Math.min(92, volumePercent))}%` }}
                  aria-hidden="true"
                >
                  {volumePercent === 0 ? 'ミュート' : `${volumePercent}%`}
                </span>
              )}
              <input
                type="range"
                className="range-slider exp-volume-slider no-drag"
                min={0}
                max={100}
                value={volumePercent}
                disabled={!playback || !supportsVolume}
                style={{ '--range-progress': `${volumePercent}%` } as React.CSSProperties}
                onPointerDown={(e) => {
                  try {
                    e.currentTarget.setPointerCapture?.(e.pointerId);
                  } catch {
                    // Ignore if pointer capture is unavailable
                  }
                  setVolumeTooltipVisible(true);
                  onVolumeStart();
                }}
                onChange={(e) => onVolumeChange(Number(e.target.value))}
                onPointerUp={(e) => {
                  onVolumeCommit(Number(e.currentTarget.value));
                  setVolumeTooltipVisible(false);
                }}
                onPointerCancel={(e) => {
                  onVolumeCommit(Number(e.currentTarget.value));
                  setVolumeTooltipVisible(false);
                }}
                onKeyUp={(e) => onVolumeCommit(Number(e.currentTarget.value))}
                aria-label="音量"
              />
            </div>
            <span className="time-label">{volumePercent}%</span>
          </div>

          <button
            type="button"
            className="lyrics-bar is-clickable no-drag"
            onClick={() => {
              setDrilldown(null);
              setActiveTab('lyrics');
            }}
            title="右パネルで同期歌詞を見る"
          >
            <div key={currentLyric || 'none'} className="lyric-fade">
              <MarqueeText
                text={
                  !track
                    ? '♪ 曲を再生すると歌詞を表示'
                    : lyricsLoading
                      ? '♪ 歌詞を検索中...'
                      : currentLyric || '♪ 同期歌詞なし'
                }
                className={`lyrics-text ${currentLyric ? 'has-lyric' : ''}`}
              />
            </div>
          </button>
        </div>

        {/* Right Pane: Search / Library / Queue / Lyrics Explorer */}
        <div className="expanded-right no-drag">
          <form
            className="exp-search-bar"
            onSubmit={(e) => {
              e.preventDefault();
              if (searchDebounceTimerRef.current) {
                window.clearTimeout(searchDebounceTimerRef.current);
                searchDebounceTimerRef.current = null;
              }
              setActiveTab('search');
              drilldownSeqRef.current += 1;
              setDrilldown(null);
              void runSearch(query, searchType, 0, false);
            }}
          >
            <Search size={14} className="exp-search-icon" />
            <input
              type="text"
              className="exp-search-input"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="曲・アルバム・アーティストを検索..."
              spellCheck={false}
            />
            {query && (
              <button
                type="button"
                className="icon-btn"
                onClick={() => {
                  setQuery('');
                  setDrilldown(null);
                }}
                title="検索をクリア"
                aria-label="検索をクリア"
              >
                <X size={12} />
              </button>
            )}
          </form>

          <div className="exp-tabs-row">
            <div ref={tabListRef} className="exp-tabs">
              {tabIndicator.width > 0 && (
                <span
                  className="exp-tab-indicator"
                  style={{
                    transform: `translateX(${tabIndicator.left}px)`,
                    width: `${tabIndicator.width}px`,
                  }}
                  aria-hidden="true"
                />
              )}
              {(
                [
                  ['search', '検索'],
                  ['playlists', 'プレイリスト'],
                  ['liked', 'お気に入り'],
                  ['recent', '最近の曲'],
                  ['queue', 'キュー'],
                  ['lyrics', '歌詞'],
                ] as Array<[ExplorerTab, string]>
              ).map(([key, label]) => (
                <button
                  key={key}
                  ref={(el) => {
                    tabBtnRefs.current[key] = el;
                  }}
                  type="button"
                  className={`panel-tab ${activeTab === key ? 'is-active' : ''}`}
                  onClick={() => handleSelectTab(key)}
                >
                  {label}
                </button>
              ))}
            </div>

            {activeTab !== 'search' && activeTab !== 'lyrics' && (
              <button
                type="button"
                className="icon-btn"
                disabled={queueLoading || libraryLoading || savedLoading}
                onClick={() => {
                  if (activeTab === 'queue') void onRefreshQueue();
                  else if (activeTab === 'liked') void loadSavedTracks(0, false);
                  else void onRefreshLibrary();
                }}
                title="一覧を更新"
                aria-label="一覧を更新"
              >
                <RefreshCw
                  size={12}
                  className={queueLoading || libraryLoading || savedLoading ? 'spin' : ''}
                />
              </button>
            )}
          </div>

          {activeTab === 'search' && !drilldown && (
            <div className="exp-search-types">
              {SEARCH_TYPE_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  className={`exp-type-chip ${searchType === opt.value ? 'is-selected' : ''}`}
                  onClick={() => setSearchType(opt.value)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}

          <div
            ref={activeTab === 'lyrics' ? lyricsScrollRef : null}
            className={`panel-scroll exp-scroll ${activeTab === 'lyrics' ? 'lyrics-scroll' : ''}`}
          >
            {drilldown ? (
              <div key={`drill-${drilldown.kind}-${drilldown.title}`} className="exp-view-enter-forward">
                <div className={`exp-hero-header is-${drilldown.kind}`}>
                  {drilldown.imageUrl && (
                    <div
                      className="exp-hero-backdrop"
                      style={{ backgroundImage: `url(${drilldown.imageUrl})` }}
                      aria-hidden="true"
                    />
                  )}
                  <button
                    type="button"
                    className="icon-btn exp-hero-back"
                    onClick={() => {
                      drilldownSeqRef.current += 1;
                      setDrilldown(null);
                    }}
                    title="戻る"
                    aria-label="戻る"
                  >
                    <ArrowLeft size={13} />
                  </button>
                  <div className={`exp-hero-thumb ${drilldown.kind === 'artist' ? 'is-round' : ''}`}>
                    {drilldown.imageUrl ? (
                      <img src={drilldown.imageUrl} alt="" />
                    ) : drilldown.kind === 'artist' ? (
                      <User size={18} />
                    ) : (
                      <Disc3 size={18} />
                    )}
                  </div>
                  <div className="exp-sub-meta">
                    <span className="exp-sub-title">{drilldown.title}</span>
                    <span className="exp-sub-caption">
                      {[
                        drilldown.subtitle,
                        !drilldown.loading && drilldown.tracks.length > 0
                          ? `${drilldown.tracks.length}${drilldown.hasMore ? '+' : ''}曲`
                          : null,
                      ]
                        .filter(Boolean)
                        .join(' ・ ')}
                    </span>
                  </div>
                  {drilldown.contextUri && drilldown.kind !== 'artist' && (
                    <button
                      type="button"
                      className="exp-play-all-btn"
                      onClick={() => void onPlayContextUri(drilldown.contextUri!)}
                    >
                      <Play size={11} fill="currentColor" />
                      再生
                    </button>
                  )}
                </div>

                {drilldown.error && drilldown.tracks.length === 0 ? (
                  <div className="panel-empty">{drilldown.error}</div>
                ) : drilldown.loading ? (
                  renderSkeletonRows(6)
                ) : (
                  <>
                    {renderTrackList(
                      drilldown.tracks,
                      (t) =>
                        drilldown.contextUri && drilldown.kind !== 'artist'
                          ? void onPlayContextTrack(drilldown.contextUri, t.uri)
                          : void onPlayTrackUri(t.uri),
                      '表示できる曲がありません。',
                      drilldown.kind === 'artist'
                    )}
                    {drilldown.error && <div className="status-banner">{drilldown.error}</div>}
                    {drilldown.kind === 'playlist' && drilldown.hasMore && (
                      <button
                        type="button"
                        className="exp-load-more-btn"
                        disabled={Boolean(drilldown.loadingMore)}
                        onClick={() => void loadMorePlaylistTracks()}
                      >
                        {drilldown.loadingMore ? '読み込み中...' : 'さらに読み込む'}
                      </button>
                    )}
                  </>
                )}
              </div>
            ) : activeTab === 'search' ? (
              <div key="tab-search" className="exp-view-enter">
                {searchError && currentSearchCount === 0 ? (
                  <div className="panel-empty">{searchError}</div>
                ) : searchLoading && currentSearchCount === 0 ? (
                  renderSkeletonRows(6)
                ) : !query.trim() ? (
                  <div className="panel-empty">
                    検索バーから曲・アルバム・アーティスト・プレイリストを検索できます。左のジャケットやアーティスト名をクリックしても展開できます。
                  </div>
                ) : searchType === 'track' ? (
                  <>
                    {renderTrackList(
                      searchTracks,
                      (t) => void onPlayTrackUri(t.uri),
                      '一致する曲が見つかりませんでした。'
                    )}
                    {searchError && <div className="status-banner">{searchError}</div>}
                    {searchHasMore && (
                      <button
                        type="button"
                        className="exp-load-more-btn"
                        disabled={searchLoading}
                        onClick={() => void runSearch(query, 'track', searchNextOffset, true)}
                      >
                        {searchLoading ? '読み込み中...' : 'さらに読み込む'}
                      </button>
                    )}
                  </>
                ) : searchType === 'album' ? (
                  searchAlbums.length === 0 ? (
                    <div className="panel-empty">一致するアルバムが見つかりませんでした。</div>
                  ) : (
                    <>
                      {searchAlbums.map((al) => (
                        <button
                          key={al.id}
                          type="button"
                          className="media-row is-clickable"
                          onClick={() =>
                            void openAlbumDrilldown(al.id, al.name, al.imageUrl, al.uri)
                          }
                        >
                          <div className="media-thumb">
                            {al.imageUrl ? <img src={al.imageUrl} alt="" /> : <Disc3 size={14} />}
                          </div>
                          <div className="media-info">
                            <div className="media-title">{al.name}</div>
                            <div className="media-sub">
                              {al.artists}
                              {al.totalTracks !== null ? `・${al.totalTracks}曲` : ''}
                            </div>
                          </div>
                        </button>
                      ))}
                      {searchError && <div className="status-banner">{searchError}</div>}
                      {searchHasMore && (
                        <button
                          type="button"
                          className="exp-load-more-btn"
                          disabled={searchLoading}
                          onClick={() => void runSearch(query, 'album', searchNextOffset, true)}
                        >
                          {searchLoading ? '読み込み中...' : 'さらに読み込む'}
                        </button>
                      )}
                    </>
                  )
                ) : searchType === 'artist' ? (
                  searchArtists.length === 0 ? (
                    <div className="panel-empty">一致するアーティストが見つかりませんでした。</div>
                  ) : (
                    <>
                      {searchArtists.map((ar) => (
                        <button
                          key={ar.id}
                          type="button"
                          className="media-row is-clickable"
                          onClick={() => void openArtistDrilldown(ar.id, ar.name, ar.uri, ar.imageUrl)}
                        >
                          <div className="media-thumb is-round">
                            {ar.imageUrl ? <img src={ar.imageUrl} alt="" /> : <User size={14} />}
                          </div>
                          <div className="media-info">
                            <div className="media-title">{ar.name}</div>
                            <div className="media-sub">
                              {ar.genres.length > 0 ? ar.genres.join(' / ') : 'アーティスト'}
                            </div>
                          </div>
                        </button>
                      ))}
                      {searchError && <div className="status-banner">{searchError}</div>}
                      {searchHasMore && (
                        <button
                          type="button"
                          className="exp-load-more-btn"
                          disabled={searchLoading}
                          onClick={() => void runSearch(query, 'artist', searchNextOffset, true)}
                        >
                          {searchLoading ? '読み込み中...' : 'さらに読み込む'}
                        </button>
                      )}
                    </>
                  )
                ) : searchPlaylists.length === 0 ? (
                  <div className="panel-empty">一致するプレイリストが見つかりませんでした。</div>
                ) : (
                  <>
                    {searchPlaylists.map((pl) => (
                      <button
                        key={pl.id}
                        type="button"
                        className="media-row is-clickable"
                        onClick={() => void openPlaylistDrilldown(pl)}
                      >
                        <div className="media-thumb">
                          {pl.imageUrl ? <img src={pl.imageUrl} alt="" /> : <Music2 size={14} />}
                        </div>
                        <div className="media-info">
                          <div className="media-title">{pl.name}</div>
                          <div className="media-sub">
                            {pl.trackCount !== null ? `${pl.trackCount}曲` : ''}
                            {pl.trackCount !== null && pl.ownerName ? '・' : ''}
                            {pl.ownerName}
                          </div>
                        </div>
                      </button>
                    ))}
                    {searchError && <div className="status-banner">{searchError}</div>}
                    {searchHasMore && (
                      <button
                        type="button"
                        className="exp-load-more-btn"
                        disabled={searchLoading}
                        onClick={() =>
                          void runSearch(query, 'playlist', searchNextOffset, true)
                        }
                      >
                        {searchLoading ? '読み込み中...' : 'さらに読み込む'}
                      </button>
                    )}
                  </>
                )}
              </div>
            ) : activeTab === 'playlists' ? (
              <div key="tab-playlists" className="exp-view-enter">
                {libraryScopeError ? (
                  <div className="panel-empty">
                    <p>プレイリストの取得には新しい権限が必要です。設定から一度ログアウトして再ログインしてください。</p>
                    <button type="button" className="relogin-hint-btn" onClick={onOpenSettings}>
                      設定を開く
                    </button>
                  </div>
                ) : libraryLoading && playlists.length === 0 ? (
                  renderSkeletonRows(6)
                ) : playlists.length === 0 ? (
                  <div className="panel-empty">プレイリストがありません。</div>
                ) : (
                  <>
                    {playlists.map((pl) => (
                      <button
                        key={pl.id}
                        type="button"
                        className="media-row is-clickable"
                        onClick={() => void openPlaylistDrilldown(pl)}
                      >
                        <div className="media-thumb">
                          {pl.imageUrl ? <img src={pl.imageUrl} alt="" /> : <Music2 size={14} />}
                        </div>
                        <div className="media-info">
                          <div className="media-title">{pl.name}</div>
                          <div className="media-sub">
                            {pl.trackCount !== null ? `${pl.trackCount}曲` : ''}
                            {pl.trackCount !== null && pl.ownerName ? '・' : ''}
                            {pl.ownerName}
                          </div>
                        </div>
                      </button>
                    ))}
                    {playlistsHasMore && (
                      <button
                        type="button"
                        className="exp-load-more-btn"
                        disabled={playlistsLoadingMore}
                        onClick={() => void onLoadMorePlaylists()}
                      >
                        {playlistsLoadingMore ? '読み込み中...' : 'さらに読み込む'}
                      </button>
                    )}
                  </>
                )}
              </div>
            ) : activeTab === 'liked' ? (
              <div key="tab-liked" className="exp-view-enter">
                {savedError && savedTracks.length === 0 ? (
                  <div className="panel-empty">{savedError}</div>
                ) : savedLoading && savedTracks.length === 0 ? (
                  renderSkeletonRows(6)
                ) : (
                  <>
                    {renderTrackList(
                      savedTracks,
                      (t) => void onPlayTrackUri(t.uri),
                      'お気に入りの曲はありません。'
                    )}
                    {savedError && <div className="status-banner">{savedError}</div>}
                    {savedHasMore && (
                      <button
                        type="button"
                        className="exp-load-more-btn"
                        disabled={savedLoading}
                        onClick={() => void loadSavedTracks(savedNextOffset, true)}
                      >
                        {savedLoading ? '読み込み中...' : 'さらに読み込む'}
                      </button>
                    )}
                  </>
                )}
              </div>
            ) : activeTab === 'recent' ? (
              <div key="tab-recent" className="exp-view-enter">
                {libraryScopeError ? (
                  <div className="panel-empty">
                    <p>再生履歴の取得には新しい権限が必要です。設定から再ログインしてください。</p>
                    <button type="button" className="relogin-hint-btn" onClick={onOpenSettings}>
                      設定を開く
                    </button>
                  </div>
                ) : libraryLoading && recentTracks.length === 0 ? (
                  renderSkeletonRows(6)
                ) : (
                  renderTrackList(
                    recentTracks,
                    (t) => void onPlayTrackUri(t.uri),
                    '最近再生した曲がありません。'
                  )
                )}
              </div>
            ) : activeTab === 'queue' ? (
              <div key="tab-queue" className="exp-view-enter">
                {queueLoading && !queueData ? (
                  renderSkeletonRows(5)
                ) : !queueData || (queueData.queue.length === 0 && !queueData.currentlyPlaying) ? (
                  <div className="panel-empty">再生キューがありません。</div>
                ) : (
                  <>
                    {queueData.currentlyPlaying && (
                      <>
                        <div className="panel-section-label">再生中</div>
                        <div className="exp-queue-now-card">
                          {queueData.currentlyPlaying.albumArtUrl && (
                            <div
                              className="exp-queue-now-glow"
                              style={{ backgroundImage: `url(${queueData.currentlyPlaying.albumArtUrl})` }}
                              aria-hidden="true"
                            />
                          )}
                          <div className="media-thumb exp-queue-now-thumb">
                            {queueData.currentlyPlaying.albumArtUrl ? (
                              <img src={queueData.currentlyPlaying.albumArtUrl} alt="" />
                            ) : (
                              <Music2 size={14} />
                            )}
                            {isPlaying && (
                              <span className="exp-thumb-eq" aria-hidden="true">
                                <span className="eq-bars is-playing">
                                  <i />
                                  <i />
                                  <i />
                                </span>
                              </span>
                            )}
                          </div>
                          <div className="media-info">
                            <div className="media-title is-accent">
                              {queueData.currentlyPlaying.name}
                            </div>
                            <div className="media-sub">{queueData.currentlyPlaying.artists}</div>
                          </div>
                          <span className="exp-queue-remaining">
                            -{formatTime(Math.max(0, (queueData.currentlyPlaying.durationMs || durationMs) - displayProgressMs))}
                          </span>
                        </div>
                      </>
                    )}
                    {queueData.queue.length > 0 && (
                      <>
                        <div className="panel-section-label">次に再生</div>
                        {renderTrackList(
                          queueData.queue,
                          (t) => void onPlayTrackUri(t.uri),
                          '次に再生される曲はありません。'
                        )}
                      </>
                    )}
                  </>
                )}
              </div>
            ) : (
              <div key="tab-lyrics" className="exp-view-enter">
                {lyricsLoading ? (
                  renderSkeletonRows(5)
                ) : lyrics.length === 0 ? (
                  <div className="panel-empty">この曲の同期歌詞は見つかりませんでした。</div>
                ) : (
                  lyrics.map((line, index) => {
                    const isActive = index === activeLyricIndex;
                    const distance =
                      activeLyricIndex >= 0 ? Math.abs(index - activeLyricIndex) : 0;
                    const focusClass = isActive
                      ? 'is-active'
                      : distance === 1
                        ? 'is-near'
                        : distance === 2
                          ? 'is-mid'
                          : activeLyricIndex >= 0
                            ? 'is-far'
                            : '';
                    return (
                      <button
                        key={`${line.timeMs}-${index}`}
                        ref={isActive ? activeLyricRef : null}
                        type="button"
                        className={`lyric-line-btn ${focusClass}`}
                        onClick={() => onSeekCommit(line.timeMs)}
                      >
                        <span className="lyric-time">{formatTime(line.timeMs)}</span>
                        <span className="lyric-line-text">{line.text}</span>
                      </button>
                    );
                  })
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Add to Playlist Modal */}
      {addTargetTrack && (
        <div className="panel-overlay no-drag" onClick={() => setAddTargetTrack(null)}>
          <div className="panel-sheet exp-device-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="panel-header">
              <span className="exp-modal-title" title={addTargetTrack.name}>
                プレイリストに追加: {addTargetTrack.name}
              </span>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setAddTargetTrack(null)}
                title="閉じる"
              >
                <X size={12} />
              </button>
            </div>
            <div className="panel-scroll">
              {addScopeError ? (
                <div className="panel-empty">
                  <p>
                    プレイリストへの追加には新しい権限が必要です。設定から一度ログアウトして再ログインしてください。
                  </p>
                  <button
                    type="button"
                    className="relogin-hint-btn"
                    onClick={() => {
                      setAddTargetTrack(null);
                      onOpenSettings();
                    }}
                  >
                    設定を開く
                  </button>
                </div>
              ) : (
                <>
                  {addPlaylistError && <div className="error-box">{addPlaylistError}</div>}
                  {libraryLoading && playlists.length === 0 ? (
                    <div className="panel-empty">プレイリストを読み込み中...</div>
                  ) : playlists.length === 0 ? (
                    <div className="panel-empty">追加できるプレイリストがありません。</div>
                  ) : (
                    playlists.map((pl) => {
                      const isAdded = addedPlaylistId === pl.id;
                      const isBusy = addingPlaylistId === pl.id;
                      return (
                        <button
                          key={pl.id}
                          type="button"
                          className={`device-item ${isAdded ? 'is-active' : ''}`}
                          disabled={Boolean(addingPlaylistId)}
                          onClick={() => void handleConfirmAddToPlaylist(pl.id)}
                        >
                          <div className="media-thumb exp-mini-thumb">
                            {pl.imageUrl ? <img src={pl.imageUrl} alt="" /> : <Music2 size={12} />}
                          </div>
                          <span className="device-item-name">{pl.name}</span>
                          {isAdded ? (
                            <Check size={13} className="device-check" />
                          ) : isBusy ? (
                            <RefreshCw size={12} className="spin" />
                          ) : null}
                        </button>
                      );
                    })
                  )}
                  {playlistsHasMore && (
                    <button
                      type="button"
                      className="exp-load-more-btn"
                      disabled={playlistsLoadingMore}
                      onClick={() => void onLoadMorePlaylists()}
                    >
                      {playlistsLoadingMore ? '読み込み中...' : 'さらに読み込む'}
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Device Switcher Modal */}
      {devicesOpen && (
        <div className="panel-overlay no-drag" onClick={() => setDevicesOpen(false)}>
          <div className="panel-sheet exp-device-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="panel-header">
              <span>再生デバイス</span>
              <div className="panel-header-actions">
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => void onRefreshDevices()}
                  disabled={devicesLoading}
                  title="更新"
                >
                  <RefreshCw size={12} className={devicesLoading ? 'spin' : ''} />
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => setDevicesOpen(false)}
                  title="閉じる"
                >
                  <X size={12} />
                </button>
              </div>
            </div>
            <div className="panel-scroll">
              {devicesLoading && devices.length === 0 ? (
                <div className="panel-empty">デバイスを取得中...</div>
              ) : devices.length === 0 ? (
                <div className="panel-empty">
                  利用可能なデバイスがありません。Spotify アプリを起動してください。
                </div>
              ) : (
                devices.map((device) => (
                  <button
                    key={device.id}
                    type="button"
                    className={`device-item ${device.isActive ? 'is-active' : ''}`}
                    onClick={async () => {
                      await onSelectDevice(device.id);
                      setDevicesOpen(false);
                    }}
                  >
                    <DeviceTypeIcon type={device.type} />
                    <span className="device-item-name">{device.name}</span>
                    {device.isActive && <Check size={13} className="device-check" />}
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
