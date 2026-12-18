import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FastForward, Repeat, Repeat1, Shuffle, Volume2, VolumeX } from 'lucide-react';
import { SPOTIFY_REDIRECT_URI } from '../shared/constants';
import type {
  AppSettings,
  AuthStatus,
  BackgroundEffect,
  ClickThroughState,
  CredentialHealth,
  SpotifyDevice,
  SpotifyPlaybackState,
  SpotifyPlaylist,
  SpotifyQueueData,
  SpotifyTrack,
  StartupViewMode,
  ThemeMode,
  UiScale,
  UpdateInfo,
  ViewMode,
  WidevineStatus,
} from '../shared/types';
import {
  startWebPlaybackPlayer,
  type WebPlaybackController,
  type WebPlaybackStatus,
} from './api/webPlaybackSdk';
import {
  fetchSyncedLyrics,
  getCurrentLyricIndex,
  type LyricLine,
} from './api/lyricsClient';
import {
  addToQueue,
  checkTrackSaved,
  getAvailableDevices,
  getPlaybackQueue,
  getPlaybackState,
  getRateLimitRemainingSeconds,
  getRecentlyPlayed,
  getUserPlaylistsPage,
  nextTrack,
  pausePlayback,
  playContextTrack,
  playContextUri,
  playPlayback,
  playTrackUri,
  previousTrack,
  removeSavedTrack,
  saveTrack,
  seekPlayback,
  setPlaybackVolume,
  setRepeatState,
  setShuffleState,
  SpotifyApiError,
  transferPlayback,
} from './api/spotifyClient';
import { CosmicBackdrop } from './components/CosmicBackdrop';
import { CoverPlayer } from './components/CoverPlayer';
import { ExpandedPlayer } from './components/ExpandedPlayer';
import { FullPlayer } from './components/FullPlayer';
import { MiniPlayer } from './components/MiniPlayer';
import { SettingsView } from './components/SettingsView';
import { extractAccentPalette, type AccentPalette } from './utils/colorExtractor';

const POLL_ACTIVE_MS = 5000;
const POLL_IDLE_MS = 12000;
const POLL_SDK_ACTIVE_MS = 15000;

type HudIconType = 'volume' | 'mute' | 'shuffle' | 'repeat' | 'repeat1' | 'seek';

interface HudFeedbackState {
  id: number;
  icon: HudIconType;
  text: string;
}

function formatHudTime(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${min}:${String(sec).padStart(2, '0')}`;
}

export function App() {
  const [settings, setSettings] = useState<AppSettings>({
    clientId: '',
    alwaysOnTop: true,
    viewMode: 'normal',
    startupViewMode: 'last',
    theme: 'dark',
    backgroundEffect: 'aurora',
    uiScale: 1,
    showLyrics: true,
    enableWebPlayback: false,
    autoSwitchWebPlayback: true,
    volumePercent: 50,
  });
  const [authStatus, setAuthStatus] = useState<AuthStatus>({
    authenticated: false,
    hasClientId: false,
    redirectUri: SPOTIFY_REDIRECT_URI,
  });
  const [initialized, setInitialized] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [playback, setPlayback] = useState<SpotifyPlaybackState | null>(null);
  const [displayProgressMs, setDisplayProgressMs] = useState(0);
  const [isSeeking, setIsSeeking] = useState(false);
  const [isLiked, setIsLiked] = useState(false);
  const [likeBusy, setLikeBusy] = useState(false);
  const [volumePercent, setVolumePercent] = useState(50);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const [devices, setDevices] = useState<SpotifyDevice[]>([]);
  const [devicesLoading, setDevicesLoading] = useState(false);

  const [queueData, setQueueData] = useState<SpotifyQueueData | null>(null);
  const [queueLoading, setQueueLoading] = useState(false);

  const [playlists, setPlaylists] = useState<SpotifyPlaylist[]>([]);
  const [playlistsHasMore, setPlaylistsHasMore] = useState(false);
  const [playlistsNextOffset, setPlaylistsNextOffset] = useState(0);
  const [playlistsLoadingMore, setPlaylistsLoadingMore] = useState(false);
  const [recentTracks, setRecentTracks] = useState<SpotifyTrack[]>([]);
  const [libraryLoading, setLibraryLoading] = useState(false);
  const [libraryScopeError, setLibraryScopeError] = useState(false);

  const [lyrics, setLyrics] = useState<LyricLine[]>([]);
  const [lyricsLoading, setLyricsLoading] = useState(false);

  const [accentPalette, setAccentPalette] = useState<AccentPalette | null>(null);
  const [clickThrough, setClickThrough] = useState<ClickThroughState>({
    enabled: false,
    shortcut: 'Ctrl+Shift+L',
  });
  const [appVersion, setAppVersion] = useState('');
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);
  const [updateChecking, setUpdateChecking] = useState(false);
  const [widevineStatus, setWidevineStatus] = useState<WidevineStatus>({
    available: false,
    ready: false,
    detail: '確認中...',
  });
  const [credentialHealth, setCredentialHealth] = useState<CredentialHealth | null>(null);
  const [webPlaybackStatus, setWebPlaybackStatus] = useState<WebPlaybackStatus>({
    state: 'disabled',
    deviceId: null,
    deviceName: 'Spotify Mini Player',
    message: null,
  });
  const [sdkReconnectNonce, setSdkReconnectNonce] = useState(0);
  const [hudFeedback, setHudFeedback] = useState<HudFeedbackState | null>(null);
  const [trackTransitionDir, setTrackTransitionDir] = useState<'next' | 'prev' | 'none'>('none');

  const lastNonZeroVolumeRef = useRef(50);
  const volumePercentRef = useRef(50);
  const isAdjustingVolumeRef = useRef(false);
  const volumeLockUntilRef = useRef(0);
  const isSeekingRef = useRef(false);
  const seekLockUntilRef = useRef(0);
  const authSessionSeqRef = useRef(0);
  const actionRefreshTimerRef = useRef<number | null>(null);
  const trackDirResetTimerRef = useRef<number | null>(null);
  const volumeTimerRef = useRef<number | null>(null);
  const volumeSaveTimerRef = useRef<number | null>(null);
  const lastCheckedTrackIdRef = useRef<string | null>(null);
  const checkSavedSeqRef = useRef(0);
  const refreshInFlightRef = useRef(false);
  const lastRefreshAtRef = useRef(0);
  const playbackRef = useRef<SpotifyPlaybackState | null>(null);
  const webPlaybackDeviceIdRef = useRef<string | null>(null);
  const webPlaybackControllerRef = useRef<WebPlaybackController | null>(null);
  const webPlaybackStatusRef = useRef<WebPlaybackStatus>(webPlaybackStatus);
  const autoSwitchedDeviceIdRef = useRef<string | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const hudTimerRef = useRef<number | null>(null);
  const hudSeqRef = useRef(0);
  const dragCleanupRef = useRef<(() => void) | null>(null);

  const showHud = useCallback((icon: HudIconType, text: string) => {
    hudSeqRef.current += 1;
    setHudFeedback({ id: hudSeqRef.current, icon, text });
    if (hudTimerRef.current !== null) {
      window.clearTimeout(hudTimerRef.current);
    }
    hudTimerRef.current = window.setTimeout(() => {
      hudTimerRef.current = null;
      setHudFeedback(null);
    }, 900);
  }, []);

  const setTransientTrackDir = useCallback((dir: 'next' | 'prev') => {
    setTrackTransitionDir(dir);
    if (trackDirResetTimerRef.current !== null) {
      window.clearTimeout(trackDirResetTimerRef.current);
    }
    trackDirResetTimerRef.current = window.setTimeout(() => {
      trackDirResetTimerRef.current = null;
      setTrackTransitionDir('none');
    }, 1200);
  }, []);

  useEffect(() => {
    return () => {
      authSessionSeqRef.current += 1;
      if (hudTimerRef.current !== null) {
        window.clearTimeout(hudTimerRef.current);
      }
      if (actionRefreshTimerRef.current !== null) {
        window.clearTimeout(actionRefreshTimerRef.current);
      }
      if (trackDirResetTimerRef.current !== null) {
        window.clearTimeout(trackDirResetTimerRef.current);
      }
      dragCleanupRef.current?.();
    };
  }, []);

  // Fallback window drag when Chromium -webkit-app-region: drag misses hit-testing after resize
  const handleShellMouseDown = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (!target || !target.closest('.drag-region')) return;
    if (
      target.closest(
        '.no-drag, button, input, textarea, select, a, [role="button"], [role="slider"], [role="switch"]'
      )
    ) {
      return;
    }

    dragCleanupRef.current?.();
    const startX = e.screenX;
    const startY = e.screenY;
    let dragging = false;

    const cleanup = () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('blur', onMouseUp);
      if (dragCleanupRef.current === cleanup) {
        dragCleanupRef.current = null;
      }
      if (dragging) {
        dragging = false;
        window.electronAPI.endWindowDrag();
      }
    };

    const onMouseMove = (moveEvent: MouseEvent) => {
      if (!dragging) {
        if (Math.hypot(moveEvent.screenX - startX, moveEvent.screenY - startY) < 2) {
          return;
        }
        dragging = true;
        window.electronAPI.startWindowDrag();
      }
      window.electronAPI.moveWindowDrag();
    };

    const onMouseUp = () => {
      cleanup();
    };

    dragCleanupRef.current = cleanup;
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('blur', onMouseUp);
  }, []);

  const refreshCredentialHealth = useCallback(async () => {
    try {
      const health = await window.electronAPI.getCredentialHealth();
      setCredentialHealth(health);
    } catch {
      // Ignore transient IPC errors
    }
  }, []);

  const openSettingsPanel = useCallback(
    (open: boolean) => {
      setSettingsOpen(open);
      void window.electronAPI.setSettingsOpen(open);
      if (open) {
        void refreshCredentialHealth();
      }
    },
    [refreshCredentialHealth]
  );

  const handleOverlayChange = useCallback((open: boolean) => {
    void window.electronAPI.setOverlayOpen(open);
  }, []);

  useEffect(() => {
    let active = true;
    void (async () => {
      const [loadedSettings, status, ctState, wvStatus, version, health] = await Promise.all([
        window.electronAPI.getSettings(),
        window.electronAPI.getAuthStatus(),
        window.electronAPI.getClickThrough(),
        window.electronAPI.getWidevineStatus(),
        window.electronAPI.getAppVersion(),
        window.electronAPI.getCredentialHealth(),
      ]);
      if (!active) return;
      setSettings(loadedSettings);
      setAuthStatus(status);
      setClickThrough(ctState);
      setWidevineStatus(wvStatus);
      setAppVersion(version);
      setCredentialHealth(health);
      const savedVol = Math.max(0, Math.min(100, Math.round(loadedSettings.volumePercent ?? 50)));
      volumePercentRef.current = savedVol;
      setVolumePercent(savedVol);
      if (savedVol > 0) {
        lastNonZeroVolumeRef.current = savedVol;
      }
      if (!status.authenticated) {
        setSettingsOpen(true);
        void window.electronAPI.setSettingsOpen(true);
      }
      setInitialized(true);
    })();
    const unsubscribeClickThrough = window.electronAPI.onClickThroughChanged((state) => {
      setClickThrough(state);
    });
    const updateTimer = window.setTimeout(() => {
      void window.electronAPI.checkForUpdates().then((info) => {
        if (active) setUpdateInfo(info);
      });
    }, 4000);
    return () => {
      active = false;
      unsubscribeClickThrough();
      window.clearTimeout(updateTimer);
    };
  }, []);

  const syncTrackSaved = useCallback((trackId: string | null) => {
    if (!trackId) {
      checkSavedSeqRef.current += 1;
      lastCheckedTrackIdRef.current = null;
      setIsLiked(false);
      return;
    }
    if (trackId === lastCheckedTrackIdRef.current) return;
    if (getRateLimitRemainingSeconds() > 0) return;

    const seq = ++checkSavedSeqRef.current;
    void checkTrackSaved(trackId)
      .then((saved) => {
        if (seq !== checkSavedSeqRef.current) return;
        lastCheckedTrackIdRef.current = trackId;
        setIsLiked(saved);
      })
      .catch(() => {
        // Leave lastCheckedTrackIdRef unchanged so the next poll retries
      });
  }, []);

  const refreshPlayback = useCallback(async () => {
    if (!authStatus.authenticated) return;
    if (refreshInFlightRef.current) return;

    const rateLimitSec = getRateLimitRemainingSeconds();
    if (rateLimitSec > 0) {
      setStatusMessage(`APIリクエスト上限のため待機中です（あと ${rateLimitSec} 秒）`);
      return;
    }

    const sessionSeq = authSessionSeqRef.current;
    refreshInFlightRef.current = true;
    lastRefreshAtRef.current = Date.now();
    try {
      const state = await getPlaybackState();
      if (sessionSeq !== authSessionSeqRef.current) return;

      const preserveSeek =
        state &&
        (isSeekingRef.current || Date.now() < seekLockUntilRef.current) &&
        playbackRef.current?.track?.id === state.track?.id;
      const mergedState =
        state && preserveSeek && playbackRef.current
          ? {
              ...state,
              progressMs: playbackRef.current.progressMs,
              fetchedAt: playbackRef.current.fetchedAt,
            }
          : state;

      playbackRef.current = mergedState;
      setPlayback(mergedState);
      setStatusMessage(null);

      if (mergedState) {
        if (!preserveSeek) {
          setDisplayProgressMs(mergedState.progressMs);
        }
        if (
          mergedState.volumePercent !== null &&
          !isAdjustingVolumeRef.current &&
          Date.now() >= volumeLockUntilRef.current
        ) {
          volumePercentRef.current = mergedState.volumePercent;
          setVolumePercent(mergedState.volumePercent);
          if (mergedState.volumePercent > 0) {
            lastNonZeroVolumeRef.current = mergedState.volumePercent;
          }
        }
        const trackId = mergedState.track?.id ?? null;
        syncTrackSaved(trackId);
      } else {
        syncTrackSaved(null);
        setDisplayProgressMs(0);
      }
    } catch (err) {
      if (sessionSeq !== authSessionSeqRef.current) return;
      if (err instanceof SpotifyApiError) {
        if (err.status === 401) {
          const updated = await window.electronAPI.getAuthStatus();
          if (sessionSeq !== authSessionSeqRef.current) return;
          setAuthStatus(updated);
          setAuthError(err.message);
          openSettingsPanel(true);
          return;
        }
        setStatusMessage(err.message);
      } else {
        setStatusMessage('通信エラーが発生しました');
      }
    } finally {
      refreshInFlightRef.current = false;
    }
  }, [authStatus.authenticated, openSettingsPanel, syncTrackSaved]);

  useEffect(() => {
    if (!initialized || !authStatus.authenticated) return;

    let cancelled = false;
    let timerId: number | null = null;

    const getNextDelay = (): number => {
      const rateLimitSec = getRateLimitRemainingSeconds();
      if (rateLimitSec > 0) {
        return (rateLimitSec + 1) * 1000;
      }
      if (document.hidden) {
        return POLL_IDLE_MS;
      }
      const current = playbackRef.current;
      const sdkDeviceId = webPlaybackDeviceIdRef.current;
      if (sdkDeviceId && current?.deviceId === sdkDeviceId) {
        return POLL_SDK_ACTIVE_MS;
      }
      return current?.isPlaying ? POLL_ACTIVE_MS : POLL_IDLE_MS;
    };

    const scheduleNext = () => {
      if (cancelled) return;
      if (timerId !== null) window.clearTimeout(timerId);
      timerId = window.setTimeout(async () => {
        await refreshPlayback();
        scheduleNext();
      }, getNextDelay());
    };

    void refreshPlayback().then(scheduleNext);

    const handleVisibilityOrFocus = () => {
      if (document.hidden) return;
      if (Date.now() - lastRefreshAtRef.current >= 3000 && getRateLimitRemainingSeconds() === 0) {
        void refreshPlayback().then(scheduleNext);
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('focus', handleVisibilityOrFocus);

    return () => {
      cancelled = true;
      if (timerId !== null) window.clearTimeout(timerId);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('focus', handleVisibilityOrFocus);
    };
  }, [initialized, authStatus.authenticated, refreshPlayback]);

  // Built-in Spotify Web Playback SDK (experimental standalone playback via Castlabs ECS)
  useEffect(() => {
    if (!initialized || !authStatus.authenticated || !settings.enableWebPlayback) {
      webPlaybackControllerRef.current?.disconnect();
      webPlaybackControllerRef.current = null;
      webPlaybackDeviceIdRef.current = null;
      const disabledStatus: WebPlaybackStatus = {
        state: 'disabled',
        deviceId: null,
        deviceName: 'Spotify Mini Player',
        message: null,
      };
      webPlaybackStatusRef.current = disabledStatus;
      setWebPlaybackStatus(disabledStatus);
      return;
    }

    const controller = startWebPlaybackPlayer({
      getAccessToken: () => window.electronAPI.getAccessToken(),
      initialVolume: volumePercentRef.current / 100,
      onStatusChange: (nextStatus) => {
        webPlaybackDeviceIdRef.current = nextStatus.deviceId;
        webPlaybackStatusRef.current = nextStatus;
        setWebPlaybackStatus(nextStatus);
        if (nextStatus.state === 'error' && nextStatus.message) {
          setStatusMessage(nextStatus.message);
        }
      },
      onStateChanged: (sdkState) => {
        if (!sdkState) {
          if (
            webPlaybackDeviceIdRef.current &&
            playbackRef.current?.deviceId === webPlaybackDeviceIdRef.current
          ) {
            void refreshPlayback();
          }
          return;
        }
        const deviceId = webPlaybackDeviceIdRef.current;
        const nextPlayback: SpotifyPlaybackState = {
          isPlaying: sdkState.isPlaying,
          progressMs: sdkState.progressMs,
          volumePercent: volumePercentRef.current,
          deviceId,
          deviceName: 'Spotify Mini Player',
          supportsVolume: true,
          shuffleState: sdkState.shuffleState,
          repeatState: sdkState.repeatState,
          track: sdkState.track,
          fetchedAt: Date.now(),
        };
        playbackRef.current = nextPlayback;
        setPlayback(nextPlayback);
        if (!isSeekingRef.current) {
          setDisplayProgressMs(sdkState.progressMs);
        }
        const trackId = sdkState.track?.id ?? null;
        syncTrackSaved(trackId);
      },
    });
    webPlaybackControllerRef.current = controller;

    return () => {
      controller.disconnect();
      if (webPlaybackControllerRef.current === controller) {
        webPlaybackControllerRef.current = null;
      }
      webPlaybackDeviceIdRef.current = null;
    };
  }, [initialized, authStatus.authenticated, settings.enableWebPlayback, sdkReconnectNonce]);

  // Auto-switch active device to built-in player when ready and nothing else is playing
  useEffect(() => {
    const deviceId = webPlaybackStatus.deviceId;
    if (
      !initialized ||
      !authStatus.authenticated ||
      !settings.enableWebPlayback ||
      !settings.autoSwitchWebPlayback ||
      webPlaybackStatus.state !== 'ready' ||
      !deviceId
    ) {
      if (!settings.enableWebPlayback || !deviceId) {
        autoSwitchedDeviceIdRef.current = null;
      }
      return;
    }

    if (autoSwitchedDeviceIdRef.current === deviceId) return;
    if (getRateLimitRemainingSeconds() > 0) return;

    autoSwitchedDeviceIdRef.current = deviceId;
    let cancelled = false;

    void (async () => {
      try {
        const current = playbackRef.current ?? (await getPlaybackState());
        if (cancelled) return;
        if (current?.deviceId === deviceId || current?.isPlaying) {
          return;
        }
        await transferPlayback(deviceId, false);
        if (!cancelled) {
          void refreshPlayback();
        }
      } catch {
        // Silently ignore auto-transfer failures so normal playback is unaffected
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    initialized,
    authStatus.authenticated,
    settings.enableWebPlayback,
    settings.autoSwitchWebPlayback,
    webPlaybackStatus.state,
    webPlaybackStatus.deviceId,
    refreshPlayback,
  ]);

  // Auto-reconnect on network recovery or OS sleep resume
  useEffect(() => {
    if (!initialized || !authStatus.authenticated) return;

    const triggerReconnect = () => {
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
      }
      reconnectTimerRef.current = window.setTimeout(() => {
        reconnectTimerRef.current = null;
        void refreshPlayback();
        if (settings.enableWebPlayback) {
          const currentStatus = webPlaybackStatusRef.current;
          if (currentStatus.state === 'error' || !currentStatus.deviceId) {
            setSdkReconnectNonce((prev) => prev + 1);
          }
        }
      }, 800);
    };

    window.addEventListener('online', triggerReconnect);
    const unsubscribeResumed = window.electronAPI.onSystemResumed(triggerReconnect);

    return () => {
      window.removeEventListener('online', triggerReconnect);
      unsubscribeResumed();
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
    };
  }, [initialized, authStatus.authenticated, settings.enableWebPlayback, refreshPlayback]);

  useEffect(() => {
    if (!playback?.isPlaying || !playback.track || isSeeking) return;
    const duration = playback.track.durationMs;
    const timer = window.setInterval(() => {
      const elapsed = Date.now() - playback.fetchedAt;
      setDisplayProgressMs(Math.min(duration, playback.progressMs + elapsed));
    }, 250);
    return () => window.clearInterval(timer);
  }, [playback, isSeeking]);

  // Dynamic accent color from album artwork
  const albumArtUrl = playback?.track?.albumArtUrl ?? null;
  useEffect(() => {
    let active = true;
    void extractAccentPalette(albumArtUrl).then((palette) => {
      if (active) setAccentPalette(palette);
    });
    return () => {
      active = false;
    };
  }, [albumArtUrl]);

  // Synced lyrics via LRCLIB (needed in normal and expanded modes)
  const currentTrack = playback?.track ?? null;
  const currentTrackId = currentTrack?.id ?? null;
  useEffect(() => {
    const needsLyrics =
      settings.viewMode === 'expanded' ||
      (settings.viewMode === 'normal' && settings.showLyrics);
    if (!needsLyrics || !currentTrack) {
      setLyrics([]);
      setLyricsLoading(false);
      return;
    }

    let active = true;
    setLyricsLoading(true);
    setLyrics([]);
    void fetchSyncedLyrics(currentTrack).then((lines) => {
      if (!active) return;
      setLyrics(lines);
      setLyricsLoading(false);
    });

    return () => {
      active = false;
    };
  }, [currentTrackId, settings.showLyrics, settings.viewMode]);

  const activeLyricIndex = useMemo(
    () =>
      settings.viewMode === 'expanded' || settings.showLyrics
        ? getCurrentLyricIndex(lyrics, displayProgressMs)
        : -1,
    [settings.viewMode, settings.showLyrics, lyrics, displayProgressMs]
  );

  const currentLyric =
    activeLyricIndex >= 0 ? (lyrics[activeLyricIndex]?.text ?? null) : null;

  const runPlaybackAction = useCallback(
    async (action: () => Promise<void>, rollback?: () => void): Promise<boolean> => {
      const sessionSeq = authSessionSeqRef.current;
      try {
        setStatusMessage(null);
        await action();
        if (sessionSeq !== authSessionSeqRef.current) return false;
        const isBuiltInActive =
          Boolean(webPlaybackDeviceIdRef.current) &&
          playbackRef.current?.deviceId === webPlaybackDeviceIdRef.current;
        if (!isBuiltInActive) {
          if (actionRefreshTimerRef.current !== null) {
            window.clearTimeout(actionRefreshTimerRef.current);
          }
          actionRefreshTimerRef.current = window.setTimeout(() => {
            actionRefreshTimerRef.current = null;
            if (sessionSeq === authSessionSeqRef.current) {
              void refreshPlayback();
            }
          }, 600);
        }
        return true;
      } catch (err) {
        if (sessionSeq !== authSessionSeqRef.current) return false;
        rollback?.();
        if (err instanceof SpotifyApiError) {
          setStatusMessage(err.message);
        } else {
          setStatusMessage('操作に失敗しました');
        }
        return false;
      }
    },
    [refreshPlayback]
  );

  const fallbackDeviceId =
    !playback?.deviceId && webPlaybackStatus.deviceId ? webPlaybackStatus.deviceId : undefined;

  const handleTogglePlay = useCallback(() => {
    webPlaybackControllerRef.current?.activateElement();
    if (!playback) {
      if (webPlaybackStatus.deviceId) {
        const targetId = webPlaybackStatus.deviceId;
        void runPlaybackAction(() => transferPlayback(targetId, true));
      }
      return;
    }
    const prevSnapshot = playback;
    const nextIsPlaying = !playback.isPlaying;
    const optimistic: SpotifyPlaybackState = {
      ...playback,
      isPlaying: nextIsPlaying,
      progressMs: displayProgressMs,
      fetchedAt: Date.now(),
    };
    playbackRef.current = optimistic;
    setPlayback(optimistic);
    void runPlaybackAction(
      () => (nextIsPlaying ? playPlayback(fallbackDeviceId) : pausePlayback()),
      () => {
        playbackRef.current = prevSnapshot;
        setPlayback(prevSnapshot);
        setDisplayProgressMs(prevSnapshot.progressMs);
      }
    );
  }, [playback, displayProgressMs, fallbackDeviceId, webPlaybackStatus.deviceId, runPlaybackAction]);

  const handlePrevious = useCallback(() => {
    setTransientTrackDir('prev');
    void runPlaybackAction(previousTrack);
  }, [runPlaybackAction, setTransientTrackDir]);

  const handleNext = useCallback(() => {
    setTransientTrackDir('next');
    void runPlaybackAction(nextTrack);
  }, [runPlaybackAction, setTransientTrackDir]);

  // Sync Windows taskbar thumbnail toolbar state and handle button clicks
  const canControlThumbar = Boolean(playback || webPlaybackStatus.deviceId);
  const canSkipThumbar = Boolean(playback);
  const isPlayingThumbar = Boolean(playback?.isPlaying);
  useEffect(() => {
    if (!initialized) return;
    void window.electronAPI.updateThumbarState({
      canControl: canControlThumbar,
      canSkip: canSkipThumbar,
      isPlaying: isPlayingThumbar,
    });
  }, [initialized, canControlThumbar, canSkipThumbar, isPlayingThumbar]);

  useEffect(() => {
    return window.electronAPI.onThumbarCommand((command) => {
      if (command === 'previous') {
        handlePrevious();
      } else if (command === 'togglePlay') {
        handleTogglePlay();
      } else if (command === 'next') {
        handleNext();
      }
    });
  }, [handlePrevious, handleTogglePlay, handleNext]);

  const handleToggleShuffle = useCallback(() => {
    if (!playback) return;
    const prevShuffle = playback.shuffleState;
    const nextShuffle = !prevShuffle;
    if (playbackRef.current) {
      playbackRef.current = { ...playbackRef.current, shuffleState: nextShuffle };
    }
    setPlayback((prev) => (prev ? { ...prev, shuffleState: nextShuffle } : prev));
    showHud('shuffle', nextShuffle ? 'シャッフル ON' : 'シャッフル OFF');
    void runPlaybackAction(
      () => setShuffleState(nextShuffle),
      () => {
        if (playbackRef.current) {
          playbackRef.current = { ...playbackRef.current, shuffleState: prevShuffle };
        }
        setPlayback((prev) => (prev ? { ...prev, shuffleState: prevShuffle } : prev));
      }
    );
  }, [playback, runPlaybackAction, showHud]);

  const handleCycleRepeat = useCallback(() => {
    if (!playback) return;
    const prevRepeat = playback.repeatState;
    const nextRepeat: 'off' | 'context' | 'track' =
      prevRepeat === 'off'
        ? 'context'
        : prevRepeat === 'context'
          ? 'track'
          : 'off';
    if (playbackRef.current) {
      playbackRef.current = { ...playbackRef.current, repeatState: nextRepeat };
    }
    setPlayback((prev) => (prev ? { ...prev, repeatState: nextRepeat } : prev));
    showHud(
      nextRepeat === 'track' ? 'repeat1' : 'repeat',
      nextRepeat === 'context'
        ? 'リピート: 全曲'
        : nextRepeat === 'track'
          ? 'リピート: 1曲'
          : 'リピート: OFF'
    );
    void runPlaybackAction(
      () => setRepeatState(nextRepeat),
      () => {
        if (playbackRef.current) {
          playbackRef.current = { ...playbackRef.current, repeatState: prevRepeat };
        }
        setPlayback((prev) => (prev ? { ...prev, repeatState: prevRepeat } : prev));
      }
    );
  }, [playback, runPlaybackAction, showHud]);

  const handleRefreshDevices = useCallback(async () => {
    const sessionSeq = authSessionSeqRef.current;
    setDevicesLoading(true);
    try {
      const list = await getAvailableDevices();
      if (sessionSeq !== authSessionSeqRef.current) return;
      setDevices(list);
    } catch (err) {
      if (sessionSeq !== authSessionSeqRef.current) return;
      if (err instanceof SpotifyApiError) {
        setStatusMessage(err.message);
      }
    } finally {
      if (sessionSeq === authSessionSeqRef.current) {
        setDevicesLoading(false);
      }
    }
  }, []);

  const handleSelectDevice = useCallback(
    async (deviceId: string) => {
      await runPlaybackAction(() => transferPlayback(deviceId, playback?.isPlaying ?? true));
    },
    [playback?.isPlaying, runPlaybackAction]
  );

  const handleRefreshQueue = useCallback(async () => {
    const sessionSeq = authSessionSeqRef.current;
    setQueueLoading(true);
    try {
      const data = await getPlaybackQueue();
      if (sessionSeq !== authSessionSeqRef.current) return;
      setQueueData(data);
    } catch (err) {
      if (sessionSeq !== authSessionSeqRef.current) return;
      if (err instanceof SpotifyApiError) {
        setStatusMessage(err.message);
      }
    } finally {
      if (sessionSeq === authSessionSeqRef.current) {
        setQueueLoading(false);
      }
    }
  }, []);

  const handleRefreshLibrary = useCallback(async () => {
    const sessionSeq = authSessionSeqRef.current;
    setLibraryLoading(true);
    setLibraryScopeError(false);
    try {
      const [plPage, recent] = await Promise.all([
        getUserPlaylistsPage(0, 50),
        getRecentlyPlayed(50),
      ]);
      if (sessionSeq !== authSessionSeqRef.current) return;
      setPlaylists(plPage.items);
      setPlaylistsHasMore(plPage.hasMore);
      setPlaylistsNextOffset(plPage.nextOffset);
      setRecentTracks(recent);
    } catch (err) {
      if (sessionSeq !== authSessionSeqRef.current) return;
      if (err instanceof SpotifyApiError && err.status === 403) {
        setLibraryScopeError(true);
      } else if (err instanceof SpotifyApiError) {
        setStatusMessage(err.message);
      }
    } finally {
      if (sessionSeq === authSessionSeqRef.current) {
        setLibraryLoading(false);
      }
    }
  }, []);

  const handleLoadMorePlaylists = useCallback(async () => {
    if (playlistsLoadingMore || !playlistsHasMore) return;
    const sessionSeq = authSessionSeqRef.current;
    setPlaylistsLoadingMore(true);
    try {
      const page = await getUserPlaylistsPage(playlistsNextOffset, 50);
      if (sessionSeq !== authSessionSeqRef.current) return;
      setPlaylists((prev) => {
        const seen = new Set(prev.map((p) => p.id));
        const merged = [...prev];
        for (const item of page.items) {
          if (!seen.has(item.id)) {
            seen.add(item.id);
            merged.push(item);
          }
        }
        return merged;
      });
      setPlaylistsHasMore(page.hasMore);
      setPlaylistsNextOffset(page.nextOffset);
    } catch (err) {
      if (sessionSeq !== authSessionSeqRef.current) return;
      if (err instanceof SpotifyApiError) {
        setStatusMessage(err.message);
      }
    } finally {
      if (sessionSeq === authSessionSeqRef.current) {
        setPlaylistsLoadingMore(false);
      }
    }
  }, [playlistsLoadingMore, playlistsHasMore, playlistsNextOffset]);

  const handlePlayTrackUri = useCallback(
    async (uri: string) => {
      setTransientTrackDir('next');
      webPlaybackControllerRef.current?.activateElement();
      await runPlaybackAction(() => playTrackUri(uri, fallbackDeviceId));
    },
    [fallbackDeviceId, runPlaybackAction, setTransientTrackDir]
  );

  const handlePlayContextUri = useCallback(
    async (uri: string) => {
      setTrackTransitionDir('next');
      webPlaybackControllerRef.current?.activateElement();
      await runPlaybackAction(() => playContextUri(uri, fallbackDeviceId));
    },
    [fallbackDeviceId, runPlaybackAction]
  );

  const handlePlayContextTrack = useCallback(
    async (contextUri: string, trackUri: string) => {
      setTrackTransitionDir('next');
      webPlaybackControllerRef.current?.activateElement();
      await runPlaybackAction(() => playContextTrack(contextUri, trackUri, fallbackDeviceId));
    },
    [fallbackDeviceId, runPlaybackAction]
  );

  const handleAddToQueue = useCallback(
    async (uri: string): Promise<boolean> => {
      return runPlaybackAction(() => addToQueue(uri));
    },
    [runPlaybackAction]
  );

  const handleSeekStart = useCallback(() => {
    isSeekingRef.current = true;
    setIsSeeking(true);
  }, []);

  const handleSeekChange = useCallback((ms: number) => {
    setDisplayProgressMs(ms);
  }, []);

  const handleSeekCommit = useCallback(
    (ms: number) => {
      isSeekingRef.current = false;
      setIsSeeking(false);
      const now = Date.now();
      seekLockUntilRef.current = now + 1800;
      const prevProgress = playbackRef.current?.progressMs ?? displayProgressMs;
      const prevFetchedAt = playbackRef.current?.fetchedAt ?? now;
      const durationMs = playbackRef.current?.track?.durationMs ?? 0;
      setDisplayProgressMs(ms);
      if (playbackRef.current) {
        playbackRef.current = { ...playbackRef.current, progressMs: ms, fetchedAt: now };
      }
      setPlayback((prev) => (prev ? { ...prev, progressMs: ms, fetchedAt: now } : prev));
      showHud(
        'seek',
        durationMs > 0 ? `${formatHudTime(ms)} / ${formatHudTime(durationMs)}` : formatHudTime(ms)
      );
      void runPlaybackAction(
        () => seekPlayback(ms),
        () => {
          seekLockUntilRef.current = 0;
          setDisplayProgressMs(prevProgress);
          if (playbackRef.current) {
            playbackRef.current = {
              ...playbackRef.current,
              progressMs: prevProgress,
              fetchedAt: prevFetchedAt,
            };
          }
          setPlayback((prev) =>
            prev ? { ...prev, progressMs: prevProgress, fetchedAt: prevFetchedAt } : prev
          );
        }
      );
    },
    [displayProgressMs, runPlaybackAction, showHud]
  );

  // Guard against stuck isSeeking / isAdjustingVolume if a player view unmounts mid-drag
  useEffect(() => {
    isSeekingRef.current = false;
    setIsSeeking(false);
    isAdjustingVolumeRef.current = false;
  }, [settings.viewMode, settingsOpen]);

  const sendVolumeUpdate = useCallback(
    async (clamped: number) => {
      const isBuiltInActive =
        Boolean(webPlaybackStatus.deviceId) && playback?.deviceId === webPlaybackStatus.deviceId;
      if (isBuiltInActive && webPlaybackControllerRef.current) {
        webPlaybackControllerRef.current.setVolume(clamped / 100);
        return;
      }
      try {
        setStatusMessage(null);
        await setPlaybackVolume(clamped);
      } catch (err) {
        if (err instanceof SpotifyApiError) {
          setStatusMessage(err.message);
        } else {
          setStatusMessage('音量の変更に失敗しました');
        }
      }
    },
    [playback?.deviceId, webPlaybackStatus.deviceId]
  );

  const persistVolume = useCallback((clamped: number, immediate = false) => {
    if (volumeSaveTimerRef.current) {
      window.clearTimeout(volumeSaveTimerRef.current);
      volumeSaveTimerRef.current = null;
    }
    if (immediate) {
      void window.electronAPI.setVolumePercent(clamped);
      return;
    }
    volumeSaveTimerRef.current = window.setTimeout(() => {
      volumeSaveTimerRef.current = null;
      void window.electronAPI.setVolumePercent(clamped);
    }, 300);
  }, []);

  useEffect(() => {
    const flushPendingVolume = () => {
      if (volumeSaveTimerRef.current) {
        window.clearTimeout(volumeSaveTimerRef.current);
        volumeSaveTimerRef.current = null;
        void window.electronAPI.setVolumePercent(volumePercentRef.current);
      }
      if (volumeTimerRef.current) {
        window.clearTimeout(volumeTimerRef.current);
        volumeTimerRef.current = null;
      }
    };
    window.addEventListener('beforeunload', flushPendingVolume);
    return () => {
      window.removeEventListener('beforeunload', flushPendingVolume);
      flushPendingVolume();
    };
  }, []);

  const handleVolumeStart = useCallback(() => {
    isAdjustingVolumeRef.current = true;
    volumeLockUntilRef.current = Date.now() + 5000;
  }, []);

  const handleVolumeChange = useCallback(
    (nextVolume: number) => {
      const clamped = Math.max(0, Math.min(100, Math.round(nextVolume)));
      volumePercentRef.current = clamped;
      setVolumePercent(clamped);
      if (clamped > 0) {
        lastNonZeroVolumeRef.current = clamped;
      }
      volumeLockUntilRef.current = Date.now() + 2000;
      persistVolume(clamped);

      const isBuiltInActive =
        Boolean(webPlaybackStatus.deviceId) && playback?.deviceId === webPlaybackStatus.deviceId;
      if (isBuiltInActive && webPlaybackControllerRef.current) {
        webPlaybackControllerRef.current.setVolume(clamped / 100);
        return;
      }

      if (volumeTimerRef.current) {
        window.clearTimeout(volumeTimerRef.current);
      }
      volumeTimerRef.current = window.setTimeout(() => {
        volumeTimerRef.current = null;
        void sendVolumeUpdate(clamped);
      }, 180);
    },
    [playback?.deviceId, webPlaybackStatus.deviceId, sendVolumeUpdate, persistVolume]
  );

  const handleVolumeCommit = useCallback(
    (nextVolume: number) => {
      isAdjustingVolumeRef.current = false;
      const clamped = Math.max(0, Math.min(100, Math.round(nextVolume)));
      volumePercentRef.current = clamped;
      setVolumePercent(clamped);
      if (clamped > 0) {
        lastNonZeroVolumeRef.current = clamped;
      }
      volumeLockUntilRef.current = Date.now() + 2000;
      persistVolume(clamped, true);
      if (volumeTimerRef.current) {
        window.clearTimeout(volumeTimerRef.current);
        volumeTimerRef.current = null;
      }
      void sendVolumeUpdate(clamped);
    },
    [sendVolumeUpdate, persistVolume]
  );

  const handleVolumeWheel = useCallback(
    (deltaY: number) => {
      if (!playback || !playback.supportsVolume) return;
      const step = deltaY < 0 ? 5 : -5;
      const nextVol = Math.max(0, Math.min(100, Math.round(volumePercentRef.current + step)));
      handleVolumeChange(nextVol);
      showHud(nextVol === 0 ? 'mute' : 'volume', nextVol === 0 ? 'ミュート' : `${nextVol}%`);
    },
    [playback, handleVolumeChange, showHud]
  );

  const handleToggleMute = useCallback(() => {
    const current = volumePercentRef.current;
    const nextVolume = current === 0 ? lastNonZeroVolumeRef.current || 50 : 0;
    handleVolumeCommit(nextVolume);
    showHud(nextVolume === 0 ? 'mute' : 'volume', nextVolume === 0 ? 'ミュート' : `${nextVolume}%`);
  }, [handleVolumeCommit, showHud]);

  const handleToggleLike = useCallback(async () => {
    const trackId = playback?.track?.id;
    if (!trackId || likeBusy) return;

    const target = !isLiked;
    checkSavedSeqRef.current += 1;
    const seq = checkSavedSeqRef.current;
    lastCheckedTrackIdRef.current = trackId;
    setIsLiked(target);
    setLikeBusy(true);
    try {
      if (target) {
        await saveTrack(trackId);
      } else {
        await removeSavedTrack(trackId);
      }
    } catch (err) {
      if (playbackRef.current?.track?.id === trackId && checkSavedSeqRef.current === seq) {
        setIsLiked(!target);
      }
      if (err instanceof SpotifyApiError) {
        setStatusMessage(err.message);
      }
    } finally {
      setLikeBusy(false);
    }
  }, [playback?.track?.id, isLiked, likeBusy]);

  const handleToggleAlwaysOnTop = useCallback(async () => {
    const updated = await window.electronAPI.setAlwaysOnTop(!settings.alwaysOnTop);
    setSettings((prev) => ({ ...prev, alwaysOnTop: updated }));
  }, [settings.alwaysOnTop]);

  const handleToggleClickThrough = useCallback(async () => {
    const updated = await window.electronAPI.setClickThrough(!clickThrough.enabled);
    setClickThrough(updated);
  }, [clickThrough.enabled]);

  const handleCheckUpdates = useCallback(async () => {
    setUpdateChecking(true);
    try {
      const info = await window.electronAPI.checkForUpdates();
      setUpdateInfo(info);
    } finally {
      setUpdateChecking(false);
    }
  }, []);

  const handleChangeViewMode = useCallback(async (mode: ViewMode) => {
    const updated = await window.electronAPI.setViewMode(mode);
    setSettings((prev) => ({ ...prev, viewMode: updated }));
  }, []);

  const handleChangeStartupViewMode = useCallback(async (mode: StartupViewMode) => {
    const updated = await window.electronAPI.setStartupViewMode(mode);
    setSettings((prev) => ({ ...prev, startupViewMode: updated }));
  }, []);

  const handleChangeTheme = useCallback(async (theme: ThemeMode) => {
    const updated = await window.electronAPI.setTheme(theme);
    setSettings((prev) => ({ ...prev, theme: updated }));
  }, []);

  const handleChangeBackgroundEffect = useCallback(async (effect: BackgroundEffect) => {
    const updated = await window.electronAPI.setBackgroundEffect(effect);
    setSettings((prev) => ({ ...prev, backgroundEffect: updated }));
  }, []);

  const handleChangeUiScale = useCallback(async (scale: UiScale) => {
    const updated = await window.electronAPI.setUiScale(scale);
    setSettings((prev) => ({ ...prev, uiScale: updated }));
  }, []);

  const handleToggleShowLyrics = useCallback(async () => {
    const updated = await window.electronAPI.setShowLyrics(!settings.showLyrics);
    setSettings((prev) => ({ ...prev, showLyrics: updated }));
  }, [settings.showLyrics]);

  const handleToggleWebPlayback = useCallback(async () => {
    const updated = await window.electronAPI.setEnableWebPlayback(!settings.enableWebPlayback);
    setSettings((prev) => ({ ...prev, enableWebPlayback: updated }));
  }, [settings.enableWebPlayback]);

  const handleToggleAutoSwitchWebPlayback = useCallback(async () => {
    const updated = await window.electronAPI.setAutoSwitchWebPlayback(
      !settings.autoSwitchWebPlayback
    );
    setSettings((prev) => ({ ...prev, autoSwitchWebPlayback: updated }));
  }, [settings.autoSwitchWebPlayback]);

  const handleActivateWebPlayback = useCallback(async () => {
    if (!webPlaybackStatus.deviceId) return;
    webPlaybackControllerRef.current?.activateElement();
    await runPlaybackAction(() => transferPlayback(webPlaybackStatus.deviceId!, true));
  }, [webPlaybackStatus.deviceId, runPlaybackAction]);

  const handleSaveClientId = useCallback(
    async (clientId: string) => {
      const updated = await window.electronAPI.setClientId(clientId);
      setSettings(updated);
      const status = await window.electronAPI.getAuthStatus();
      setAuthStatus(status);
      void refreshCredentialHealth();
    },
    [refreshCredentialHealth]
  );

  const handleLogin = useCallback(
    async (clientId: string) => {
      if (!clientId.trim()) {
        setAuthError('Spotify Client ID を入力してください。');
        return;
      }
      setAuthBusy(true);
      setAuthError(null);
      try {
        const status = await window.electronAPI.login();
        setAuthStatus(status);
        setLibraryScopeError(false);
        if (status.authenticated) {
          openSettingsPanel(false);
        }
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'ログインに失敗しました。');
      } finally {
        setAuthBusy(false);
      }
    },
    [openSettingsPanel]
  );

  const handleLogout = useCallback(async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      authSessionSeqRef.current += 1;
      if (actionRefreshTimerRef.current !== null) {
        window.clearTimeout(actionRefreshTimerRef.current);
        actionRefreshTimerRef.current = null;
      }
      const status = await window.electronAPI.logout();
      setAuthStatus(status);
      checkSavedSeqRef.current += 1;
      lastCheckedTrackIdRef.current = null;
      playbackRef.current = null;
      setPlayback(null);
      setDevices([]);
      setStatusMessage(null);
      setIsLiked(false);
      setDisplayProgressMs(0);
      setLyrics([]);
      setQueueData(null);
      setPlaylists([]);
      setPlaylistsHasMore(false);
      setPlaylistsNextOffset(0);
      setRecentTracks([]);
      setLibraryScopeError(false);
    } finally {
      setAuthBusy(false);
    }
  }, []);

  if (!initialized) {
    return <div className="player-shell theme-dark" />;
  }

  const dynamicStyle =
    accentPalette && !settingsOpen
      ? ({
          '--accent': settings.theme === 'light' ? accentPalette.accentLight : accentPalette.accent,
          '--accent-hover': accentPalette.accentHover,
          '--accent-glow': accentPalette.accentGlow,
          '--mesh-1': accentPalette.mesh1,
          '--mesh-2': accentPalette.mesh2,
          '--mesh-3': accentPalette.mesh3,
          '--vibrant-bg': accentPalette.vibrantBg,
          '--vibrant-bg-2': accentPalette.vibrantBg2,
        } as React.CSSProperties)
      : undefined;

  return (
    <div
      className={`player-shell theme-${settings.theme} mode-${settingsOpen ? 'settings' : settings.viewMode} track-dir-${trackTransitionDir} ${clickThrough.enabled ? 'is-click-through' : ''}`}
      style={dynamicStyle}
      onMouseDown={handleShellMouseDown}
    >
      {clickThrough.enabled && !settingsOpen && (
        <div className="click-through-pill" aria-live="polite">
          クリック透過中 ・ {clickThrough.shortcut} で解除
        </div>
      )}
      {hudFeedback && !settingsOpen && (
        <div key={hudFeedback.id} className="floating-hud" aria-live="polite">
          <span className="floating-hud-icon" aria-hidden="true">
            {hudFeedback.icon === 'mute' ? (
              <VolumeX size={13} />
            ) : hudFeedback.icon === 'volume' ? (
              <Volume2 size={13} />
            ) : hudFeedback.icon === 'shuffle' ? (
              <Shuffle size={13} />
            ) : hudFeedback.icon === 'repeat1' ? (
              <Repeat1 size={13} />
            ) : hudFeedback.icon === 'repeat' ? (
              <Repeat size={13} />
            ) : (
              <FastForward size={13} />
            )}
          </span>
          <span className="floating-hud-text">{hudFeedback.text}</span>
        </div>
      )}
      {!settingsOpen &&
        settings.backgroundEffect !== 'aurora' &&
        settings.backgroundEffect !== 'static' && (
          <CosmicBackdrop
            effect={settings.backgroundEffect}
            isPlaying={Boolean(playback?.isPlaying)}
            theme={settings.theme}
            accentColor={
              accentPalette
                ? settings.theme === 'light'
                  ? accentPalette.accentLight
                  : accentPalette.accent
                : null
            }
          />
        )}
      {!settingsOpen &&
        settings.theme !== 'amoled' &&
        (settings.backgroundEffect === 'aurora' || settings.backgroundEffect === 'static') && (
          <div
            className={`aurora-layer ${
              settings.backgroundEffect === 'aurora' && playback?.isPlaying ? 'is-playing' : ''
            }`}
            aria-hidden="true"
          />
        )}
      {albumArtUrl && !settingsOpen && settings.theme !== 'amoled' && (
        <div
          className="ambient-backdrop"
          style={{ backgroundImage: `url(${albumArtUrl})` }}
          aria-hidden="true"
        />
      )}
      <div className="glass-grain" aria-hidden="true" />

      <div className="player-content">
        {settingsOpen ? (
          <SettingsView
            clientId={settings.clientId}
            theme={settings.theme}
            backgroundEffect={settings.backgroundEffect}
            startupViewMode={settings.startupViewMode}
            uiScale={settings.uiScale}
            showLyrics={settings.showLyrics}
            enableWebPlayback={settings.enableWebPlayback}
            autoSwitchWebPlayback={settings.autoSwitchWebPlayback}
            widevineStatus={widevineStatus}
            credentialHealth={credentialHealth}
            webPlaybackStatus={webPlaybackStatus}
            authStatus={authStatus}
            appVersion={appVersion}
            updateInfo={updateInfo}
            updateChecking={updateChecking}
            canCloseToPlayer={authStatus.authenticated}
            authBusy={authBusy}
            errorMessage={authError}
            onSaveClientId={handleSaveClientId}
            onChangeTheme={handleChangeTheme}
            onChangeBackgroundEffect={handleChangeBackgroundEffect}
            onChangeStartupViewMode={handleChangeStartupViewMode}
            onChangeUiScale={handleChangeUiScale}
            onToggleShowLyrics={handleToggleShowLyrics}
            onToggleWebPlayback={handleToggleWebPlayback}
            onToggleAutoSwitchWebPlayback={handleToggleAutoSwitchWebPlayback}
            onActivateWebPlayback={handleActivateWebPlayback}
            onCheckUpdates={handleCheckUpdates}
            onLogin={handleLogin}
            onLogout={handleLogout}
            onBack={() => openSettingsPanel(false)}
            onCloseApp={() => void window.electronAPI.closeWindow()}
          />
        ) : settings.viewMode === 'mini' ? (
          <MiniPlayer
            playback={playback}
            canPlay={canControlThumbar}
            displayProgressMs={displayProgressMs}
            isLiked={isLiked}
            likeBusy={likeBusy}
            alwaysOnTop={settings.alwaysOnTop}
            onTogglePlay={handleTogglePlay}
            onPrevious={handlePrevious}
            onNext={handleNext}
            onSeekCommit={handleSeekCommit}
            onVolumeWheel={handleVolumeWheel}
            onToggleLike={() => void handleToggleLike()}
            onToggleAlwaysOnTop={() => void handleToggleAlwaysOnTop()}
            onChangeViewMode={(mode) => void handleChangeViewMode(mode)}
            onClose={() => void window.electronAPI.closeWindow()}
          />
        ) : settings.viewMode === 'cover' ? (
          <CoverPlayer
            playback={playback}
            canPlay={canControlThumbar}
            displayProgressMs={displayProgressMs}
            isLiked={isLiked}
            likeBusy={likeBusy}
            alwaysOnTop={settings.alwaysOnTop}
            clickThroughEnabled={clickThrough.enabled}
            clickThroughShortcut={clickThrough.shortcut}
            hasUpdate={Boolean(updateInfo?.hasUpdate)}
            hasHealthWarning={Boolean(credentialHealth?.hasWarning)}
            onTogglePlay={handleTogglePlay}
            onPrevious={handlePrevious}
            onNext={handleNext}
            onSeekCommit={handleSeekCommit}
            onVolumeWheel={handleVolumeWheel}
            onToggleLike={() => void handleToggleLike()}
            onToggleAlwaysOnTop={() => void handleToggleAlwaysOnTop()}
            onToggleClickThrough={() => void handleToggleClickThrough()}
            onChangeViewMode={(mode) => void handleChangeViewMode(mode)}
            onOpenSettings={() => openSettingsPanel(true)}
            onClose={() => void window.electronAPI.closeWindow()}
          />
        ) : settings.viewMode === 'expanded' ? (
          <ExpandedPlayer
            playback={playback}
            canPlay={canControlThumbar}
            displayProgressMs={displayProgressMs}
            isLiked={isLiked}
            likeBusy={likeBusy}
            alwaysOnTop={settings.alwaysOnTop}
            clickThroughEnabled={clickThrough.enabled}
            clickThroughShortcut={clickThrough.shortcut}
            hasUpdate={Boolean(updateInfo?.hasUpdate)}
            hasHealthWarning={Boolean(credentialHealth?.hasWarning)}
            lyrics={lyrics}
            activeLyricIndex={activeLyricIndex}
            currentLyric={currentLyric}
            lyricsLoading={lyricsLoading}
            volumePercent={volumePercent}
            statusMessage={statusMessage}
            devices={devices}
            devicesLoading={devicesLoading}
            queueData={queueData}
            queueLoading={queueLoading}
            playlists={playlists}
            playlistsHasMore={playlistsHasMore}
            playlistsLoadingMore={playlistsLoadingMore}
            recentTracks={recentTracks}
            libraryLoading={libraryLoading}
            libraryScopeError={libraryScopeError}
            onRefreshDevices={handleRefreshDevices}
            onSelectDevice={handleSelectDevice}
            onRefreshQueue={handleRefreshQueue}
            onRefreshLibrary={handleRefreshLibrary}
            onLoadMorePlaylists={handleLoadMorePlaylists}
            onPlayTrackUri={handlePlayTrackUri}
            onPlayContextUri={handlePlayContextUri}
            onPlayContextTrack={handlePlayContextTrack}
            onAddToQueue={handleAddToQueue}
            onTogglePlay={handleTogglePlay}
            onPrevious={handlePrevious}
            onNext={handleNext}
            onToggleShuffle={handleToggleShuffle}
            onCycleRepeat={handleCycleRepeat}
            onSeekStart={handleSeekStart}
            onSeekChange={handleSeekChange}
            onSeekCommit={handleSeekCommit}
            onVolumeStart={handleVolumeStart}
            onVolumeChange={handleVolumeChange}
            onVolumeCommit={handleVolumeCommit}
            onVolumeWheel={handleVolumeWheel}
            onToggleMute={handleToggleMute}
            onToggleLike={() => void handleToggleLike()}
            onToggleAlwaysOnTop={() => void handleToggleAlwaysOnTop()}
            onToggleClickThrough={() => void handleToggleClickThrough()}
            onChangeViewMode={(mode) => void handleChangeViewMode(mode)}
            onOpenSettings={() => openSettingsPanel(true)}
            onMinimize={() => void window.electronAPI.minimizeWindow()}
            onClose={() => void window.electronAPI.closeWindow()}
          />
        ) : (
          <FullPlayer
            playback={playback}
            canPlay={canControlThumbar}
            displayProgressMs={displayProgressMs}
            isLiked={isLiked}
            likeBusy={likeBusy}
            alwaysOnTop={settings.alwaysOnTop}
            clickThroughEnabled={clickThrough.enabled}
            clickThroughShortcut={clickThrough.shortcut}
            hasUpdate={Boolean(updateInfo?.hasUpdate)}
            hasHealthWarning={Boolean(credentialHealth?.hasWarning)}
            showLyrics={settings.showLyrics}
            lyrics={lyrics}
            activeLyricIndex={activeLyricIndex}
            currentLyric={currentLyric}
            lyricsLoading={lyricsLoading}
            volumePercent={volumePercent}
            statusMessage={statusMessage}
            devices={devices}
            devicesLoading={devicesLoading}
            queueData={queueData}
            queueLoading={queueLoading}
            playlists={playlists}
            recentTracks={recentTracks}
            libraryLoading={libraryLoading}
            libraryScopeError={libraryScopeError}
            onOverlayChange={handleOverlayChange}
            onRefreshDevices={handleRefreshDevices}
            onSelectDevice={handleSelectDevice}
            onRefreshQueue={handleRefreshQueue}
            onRefreshLibrary={handleRefreshLibrary}
            onPlayTrackUri={handlePlayTrackUri}
            onPlayContextUri={handlePlayContextUri}
            onTogglePlay={handleTogglePlay}
            onPrevious={handlePrevious}
            onNext={handleNext}
            onToggleShuffle={handleToggleShuffle}
            onCycleRepeat={handleCycleRepeat}
            onSeekStart={handleSeekStart}
            onSeekChange={handleSeekChange}
            onSeekCommit={handleSeekCommit}
            onVolumeStart={handleVolumeStart}
            onVolumeChange={handleVolumeChange}
            onVolumeCommit={handleVolumeCommit}
            onVolumeWheel={handleVolumeWheel}
            onToggleMute={handleToggleMute}
            onToggleLike={() => void handleToggleLike()}
            onToggleAlwaysOnTop={() => void handleToggleAlwaysOnTop()}
            onToggleClickThrough={() => void handleToggleClickThrough()}
            onToggleShowLyrics={() => void handleToggleShowLyrics()}
            onChangeViewMode={(mode) => void handleChangeViewMode(mode)}
            onOpenSettings={() => openSettingsPanel(true)}
            onMinimize={() => void window.electronAPI.minimizeWindow()}
            onClose={() => void window.electronAPI.closeWindow()}
          />
        )}
      </div>
    </div>
  );
}
