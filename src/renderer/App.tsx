import { useCallback, useEffect, useRef, useState } from 'react';
import { SPOTIFY_REDIRECT_URI } from '../shared/constants';
import type { AppSettings, AuthStatus, SpotifyPlaybackState, ViewMode } from '../shared/types';
import {
  checkTrackSaved,
  getPlaybackState,
  nextTrack,
  pausePlayback,
  playPlayback,
  previousTrack,
  removeSavedTrack,
  saveTrack,
  seekPlayback,
  setPlaybackVolume,
  SpotifyApiError,
} from './api/spotifyClient';
import { FullPlayer } from './components/FullPlayer';
import { MiniPlayer } from './components/MiniPlayer';
import { SettingsView } from './components/SettingsView';

const POLL_INTERVAL_MS = 3000;

export function App() {
  const [settings, setSettings] = useState<AppSettings>({
    clientId: '',
    alwaysOnTop: true,
    viewMode: 'normal',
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

  const lastNonZeroVolumeRef = useRef(50);
  const volumeTimerRef = useRef<number | null>(null);
  const lastCheckedTrackIdRef = useRef<string | null>(null);
  const rateLimitUntilRef = useRef(0);

  const openSettingsPanel = useCallback((open: boolean) => {
    setSettingsOpen(open);
    void window.electronAPI.setSettingsOpen(open);
  }, []);

  useEffect(() => {
    let active = true;
    void (async () => {
      const [loadedSettings, status] = await Promise.all([
        window.electronAPI.getSettings(),
        window.electronAPI.getAuthStatus(),
      ]);
      if (!active) return;
      setSettings(loadedSettings);
      setAuthStatus(status);
      if (!status.authenticated) {
        setSettingsOpen(true);
        void window.electronAPI.setSettingsOpen(true);
      }
      setInitialized(true);
    })();
    return () => {
      active = false;
    };
  }, []);

  const refreshPlayback = useCallback(async () => {
    if (!authStatus.authenticated) return;
    if (Date.now() < rateLimitUntilRef.current) return;

    try {
      const state = await getPlaybackState();
      setPlayback(state);
      setStatusMessage(null);

      if (state) {
        if (!isSeeking) {
          setDisplayProgressMs(state.progressMs);
        }
        if (state.volumePercent !== null) {
          setVolumePercent(state.volumePercent);
          if (state.volumePercent > 0) {
            lastNonZeroVolumeRef.current = state.volumePercent;
          }
        }
        const trackId = state.track?.id ?? null;
        if (trackId && trackId !== lastCheckedTrackIdRef.current) {
          lastCheckedTrackIdRef.current = trackId;
          try {
            const saved = await checkTrackSaved(trackId);
            setIsLiked(saved);
          } catch {
            // Keep previous liked state on transient failure
          }
        } else if (!trackId) {
          lastCheckedTrackIdRef.current = null;
          setIsLiked(false);
        }
      } else {
        lastCheckedTrackIdRef.current = null;
        setDisplayProgressMs(0);
        setIsLiked(false);
      }
    } catch (err) {
      if (err instanceof SpotifyApiError) {
        if (err.status === 401) {
          const updated = await window.electronAPI.getAuthStatus();
          setAuthStatus(updated);
          setAuthError(err.message);
          openSettingsPanel(true);
          return;
        }
        if (err.status === 429) {
          rateLimitUntilRef.current = Date.now() + (err.retryAfterSeconds ?? 5) * 1000;
        }
        setStatusMessage(err.message);
      } else {
        setStatusMessage('通信エラーが発生しました');
      }
    }
  }, [authStatus.authenticated, isSeeking, openSettingsPanel]);

  useEffect(() => {
    if (!initialized || !authStatus.authenticated) return;
    void refreshPlayback();
    const timer = window.setInterval(() => {
      void refreshPlayback();
    }, POLL_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [initialized, authStatus.authenticated, refreshPlayback]);

  useEffect(() => {
    if (!playback?.isPlaying || !playback.track || isSeeking) return;
    const duration = playback.track.durationMs;
    const timer = window.setInterval(() => {
      const elapsed = Date.now() - playback.fetchedAt;
      setDisplayProgressMs(Math.min(duration, playback.progressMs + elapsed));
    }, 250);
    return () => window.clearInterval(timer);
  }, [playback, isSeeking]);

  const runPlaybackAction = useCallback(
    async (action: () => Promise<void>) => {
      try {
        setStatusMessage(null);
        await action();
        window.setTimeout(() => {
          void refreshPlayback();
        }, 350);
      } catch (err) {
        if (err instanceof SpotifyApiError) {
          setStatusMessage(err.message);
        } else {
          setStatusMessage('操作に失敗しました');
        }
      }
    },
    [refreshPlayback]
  );

  const handleTogglePlay = useCallback(() => {
    if (!playback) return;
    const nextIsPlaying = !playback.isPlaying;
    setPlayback((prev) =>
      prev
        ? { ...prev, isPlaying: nextIsPlaying, progressMs: displayProgressMs, fetchedAt: Date.now() }
        : prev
    );
    void runPlaybackAction(() => (nextIsPlaying ? playPlayback() : pausePlayback()));
  }, [playback, displayProgressMs, runPlaybackAction]);

  const handlePrevious = useCallback(() => {
    void runPlaybackAction(previousTrack);
  }, [runPlaybackAction]);

  const handleNext = useCallback(() => {
    void runPlaybackAction(nextTrack);
  }, [runPlaybackAction]);

  const handleSeekStart = useCallback(() => {
    setIsSeeking(true);
  }, []);

  const handleSeekChange = useCallback((ms: number) => {
    setDisplayProgressMs(ms);
  }, []);

  const handleSeekCommit = useCallback(
    (ms: number) => {
      setIsSeeking(false);
      setDisplayProgressMs(ms);
      setPlayback((prev) => (prev ? { ...prev, progressMs: ms, fetchedAt: Date.now() } : prev));
      void runPlaybackAction(() => seekPlayback(ms));
    },
    [runPlaybackAction]
  );

  const handleVolumeChange = useCallback(
    (nextVolume: number) => {
      setVolumePercent(nextVolume);
      if (nextVolume > 0) {
        lastNonZeroVolumeRef.current = nextVolume;
      }
      if (volumeTimerRef.current) {
        window.clearTimeout(volumeTimerRef.current);
      }
      volumeTimerRef.current = window.setTimeout(() => {
        void runPlaybackAction(() => setPlaybackVolume(nextVolume));
      }, 160);
    },
    [runPlaybackAction]
  );

  const handleToggleMute = useCallback(() => {
    const nextVolume = volumePercent === 0 ? lastNonZeroVolumeRef.current || 50 : 0;
    handleVolumeChange(nextVolume);
  }, [volumePercent, handleVolumeChange]);

  const handleToggleLike = useCallback(async () => {
    const trackId = playback?.track?.id;
    if (!trackId || likeBusy) return;

    const target = !isLiked;
    setIsLiked(target);
    setLikeBusy(true);
    try {
      if (target) {
        await saveTrack(trackId);
      } else {
        await removeSavedTrack(trackId);
      }
    } catch (err) {
      setIsLiked(!target);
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

  const handleChangeViewMode = useCallback(async (mode: ViewMode) => {
    const updated = await window.electronAPI.setViewMode(mode);
    setSettings((prev) => ({ ...prev, viewMode: updated }));
  }, []);

  const handleSaveClientId = useCallback(async (clientId: string) => {
    const updated = await window.electronAPI.setClientId(clientId);
    setSettings(updated);
    const status = await window.electronAPI.getAuthStatus();
    setAuthStatus(status);
  }, []);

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
      const status = await window.electronAPI.logout();
      setAuthStatus(status);
      setPlayback(null);
      setIsLiked(false);
      setDisplayProgressMs(0);
    } finally {
      setAuthBusy(false);
    }
  }, []);

  if (!initialized) {
    return <div className="player-shell" />;
  }

  const albumArtUrl = playback?.track?.albumArtUrl ?? null;

  return (
    <div className={`player-shell mode-${settingsOpen ? 'settings' : settings.viewMode}`}>
      {albumArtUrl && !settingsOpen && (
        <div
          className="ambient-backdrop"
          style={{ backgroundImage: `url(${albumArtUrl})` }}
          aria-hidden="true"
        />
      )}

      <div className="player-content">
        {settingsOpen ? (
          <SettingsView
            clientId={settings.clientId}
            authStatus={authStatus}
            canCloseToPlayer={authStatus.authenticated}
            authBusy={authBusy}
            errorMessage={authError}
            onSaveClientId={handleSaveClientId}
            onLogin={handleLogin}
            onLogout={handleLogout}
            onBack={() => openSettingsPanel(false)}
            onCloseApp={() => void window.electronAPI.closeWindow()}
          />
        ) : settings.viewMode === 'mini' ? (
          <MiniPlayer
            playback={playback}
            displayProgressMs={displayProgressMs}
            isLiked={isLiked}
            likeBusy={likeBusy}
            alwaysOnTop={settings.alwaysOnTop}
            onTogglePlay={handleTogglePlay}
            onPrevious={handlePrevious}
            onNext={handleNext}
            onToggleLike={() => void handleToggleLike()}
            onToggleAlwaysOnTop={() => void handleToggleAlwaysOnTop()}
            onSwitchToNormal={() => void handleChangeViewMode('normal')}
            onClose={() => void window.electronAPI.closeWindow()}
          />
        ) : (
          <FullPlayer
            playback={playback}
            displayProgressMs={displayProgressMs}
            isLiked={isLiked}
            likeBusy={likeBusy}
            alwaysOnTop={settings.alwaysOnTop}
            volumePercent={volumePercent}
            statusMessage={statusMessage}
            onTogglePlay={handleTogglePlay}
            onPrevious={handlePrevious}
            onNext={handleNext}
            onSeekStart={handleSeekStart}
            onSeekChange={handleSeekChange}
            onSeekCommit={handleSeekCommit}
            onVolumeChange={handleVolumeChange}
            onToggleMute={handleToggleMute}
            onToggleLike={() => void handleToggleLike()}
            onToggleAlwaysOnTop={() => void handleToggleAlwaysOnTop()}
            onSwitchToMini={() => void handleChangeViewMode('mini')}
            onOpenSettings={() => openSettingsPanel(true)}
            onMinimize={() => void window.electronAPI.minimizeWindow()}
            onClose={() => void window.electronAPI.closeWindow()}
          />
        )}
      </div>
    </div>
  );
}
