import { useEffect, useRef, useState } from 'react';
import {
  Captions,
  Check,
  ChevronDown,
  Disc3,
  Heart,
  Laptop,
  Library,
  ListMusic,
  Lock,
  Minimize2,
  Minus,
  MoreHorizontal,
  Music2,
  PanelRightOpen,
  Pause,
  Pin,
  PinOff,
  Play,
  RefreshCw,
  Repeat,
  Repeat1,
  Settings,
  Shuffle,
  SkipBack,
  SkipForward,
  Smartphone,
  Speaker,
  Volume1,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  SpotifyDevice,
  SpotifyPlaybackState,
  SpotifyPlaylist,
  SpotifyQueueData,
  SpotifyTrack,
} from '../../shared/types';
import type { LyricLine } from '../api/lyricsClient';
import { MarqueeText } from './MarqueeText';
import { WaveformSeekBar } from './WaveformSeekBar';

type OverlayPanel = 'none' | 'devices' | 'lyrics' | 'queue' | 'library';
type LibraryTab = 'playlists' | 'recent';

interface FullPlayerProps {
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
  showLyrics: boolean;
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
  recentTracks: SpotifyTrack[];
  libraryLoading: boolean;
  libraryScopeError: boolean;
  onOverlayChange: (open: boolean) => void;
  onRefreshDevices: () => Promise<void>;
  onSelectDevice: (deviceId: string) => Promise<void>;
  onRefreshQueue: () => Promise<void>;
  onRefreshLibrary: () => Promise<void>;
  onPlayTrackUri: (uri: string) => Promise<void>;
  onPlayContextUri: (uri: string) => Promise<void>;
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
  onToggleShowLyrics: () => void;
  onSwitchToExpanded: () => void;
  onSwitchToCover: () => void;
  onSwitchToMini: () => void;
  onOpenSettings: () => void;
  onMinimize: () => void;
  onClose: () => void;
}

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

export function FullPlayer({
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
  showLyrics,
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
  recentTracks,
  libraryLoading,
  libraryScopeError,
  onOverlayChange,
  onRefreshDevices,
  onSelectDevice,
  onRefreshQueue,
  onRefreshLibrary,
  onPlayTrackUri,
  onPlayContextUri,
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
  onToggleShowLyrics,
  onSwitchToExpanded,
  onSwitchToCover,
  onSwitchToMini,
  onOpenSettings,
  onMinimize,
  onClose,
}: FullPlayerProps) {
  const [activePanel, setActivePanel] = useState<OverlayPanel>('none');
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [libraryTab, setLibraryTab] = useState<LibraryTab>('playlists');
  const [heartBurst, setHeartBurst] = useState(false);
  const lyricsScrollRef = useRef<HTMLDivElement | null>(null);
  const activeLyricRef = useRef<HTMLButtonElement | null>(null);
  const prevLikedRef = useRef(isLiked);

  useEffect(() => {
    if (!prevLikedRef.current && isLiked) {
      setHeartBurst(true);
      const timer = window.setTimeout(() => setHeartBurst(false), 620);
      prevLikedRef.current = isLiked;
      return () => window.clearTimeout(timer);
    }
    prevLikedRef.current = isLiked;
  }, [isLiked]);

  const setPanel = (next: OverlayPanel) => {
    setMoreMenuOpen(false);
    setActivePanel(next);
    onOverlayChange(next !== 'none');
  };

  useEffect(() => {
    if (activePanel === 'none' && !moreMenuOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMoreMenuOpen(false);
        if (activePanel !== 'none') {
          setActivePanel('none');
          onOverlayChange(false);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activePanel, moreMenuOpen, onOverlayChange]);

  useEffect(() => {
    return () => {
      onOverlayChange(false);
    };
  }, [onOverlayChange]);

  useEffect(() => {
    const container = lyricsScrollRef.current;
    const item = activeLyricRef.current;
    if (activePanel === 'lyrics' && container && item) {
      const targetTop =
        item.offsetTop - container.clientHeight / 2 + item.clientHeight / 2;
      container.scrollTo({
        top: Math.max(0, targetTop),
        behavior: 'smooth',
      });
    }
  }, [activePanel, activeLyricIndex]);

  const track = playback?.track ?? null;
  const durationMs = track?.durationMs ?? 0;
  const isPlaying = Boolean(playback?.isPlaying);
  const supportsVolume = playback?.supportsVolume ?? true;
  const repeatState = playback?.repeatState ?? 'off';

  const VolumeIcon =
    volumePercent === 0 ? VolumeX : volumePercent < 50 ? Volume1 : Volume2;

  const handleToggleDevices = () => {
    if (activePanel === 'devices') {
      setPanel('none');
      return;
    }
    setPanel('devices');
    void onRefreshDevices();
  };

  const handleToggleQueue = () => {
    if (activePanel === 'queue') {
      setPanel('none');
      return;
    }
    setPanel('queue');
    void onRefreshQueue();
  };

  const handleToggleLibrary = () => {
    if (activePanel === 'library') {
      setPanel('none');
      return;
    }
    setPanel('library');
    void onRefreshLibrary();
  };

  const handleOpenLyricsModal = () => {
    if (!track) return;
    setPanel(activePanel === 'lyrics' ? 'none' : 'lyrics');
  };

  const handleChooseDevice = async (deviceId: string) => {
    await onSelectDevice(deviceId);
    setPanel('none');
  };

  const handleJumpToLyric = (timeMs: number) => {
    onSeekCommit(timeMs);
  };

  return (
    <div
      className="full-player drag-region"
      onWheel={(e) => {
        if (activePanel === 'none' && !moreMenuOpen) {
          onVolumeWheel(e.deltaY);
        }
      }}
    >
      <div className="top-bar drag-region">
        <button
          type="button"
          className={`device-pill no-drag ${activePanel === 'devices' ? 'is-open' : ''}`}
          onClick={handleToggleDevices}
          title="再生デバイスを切り替え"
        >
          {playback?.isPlaying ? (
            <span className="eq-bars is-playing" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
          ) : (
            <span className="status-dot" />
          )}
          <span className="device-name">
            {playback?.deviceName || 'Spotify 未再生'}
          </span>
          <ChevronDown size={11} className="device-chevron" />
        </button>

        <div className="top-bar-spacer drag-region" aria-hidden="true" />

        <div className="window-actions no-drag">
          <button
            type="button"
            className={`icon-btn ${activePanel === 'library' ? 'is-active' : ''}`}
            onClick={handleToggleLibrary}
            title="クイック再生（プレイリスト・最近の曲）"
            aria-label="クイック再生を開く"
          >
            <Library size={13} />
          </button>
          <button
            type="button"
            className={`icon-btn ${activePanel === 'queue' ? 'is-active' : ''}`}
            onClick={handleToggleQueue}
            title="再生キュー"
            aria-label="再生キューを開く"
          >
            <ListMusic size={13} />
          </button>
          <button
            type="button"
            className={`icon-btn ${showLyrics ? 'is-active' : ''}`}
            onClick={onToggleShowLyrics}
            title={showLyrics ? '1行歌詞表示: ON' : '1行歌詞表示: OFF'}
            aria-label="歌詞表示を切り替え"
          >
            <Captions size={13} />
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
          <button
            type="button"
            className="icon-btn"
            onClick={() => {
              setPanel('none');
              onSwitchToExpanded();
            }}
            title="大画面モード（検索・選曲）に切り替え"
            aria-label="大画面モードに切り替え"
          >
            <PanelRightOpen size={13} />
          </button>
          <button
            type="button"
            className={`icon-btn ${moreMenuOpen || clickThroughEnabled ? 'is-active' : ''}`}
            onClick={() => setMoreMenuOpen((prev) => !prev)}
            title="その他の表示モード・ロック"
            aria-label="その他のメニューを開く"
          >
            <MoreHorizontal size={13} />
          </button>
          <button
            type="button"
            className="icon-btn settings-icon-btn"
            onClick={() => {
              setPanel('none');
              onOpenSettings();
            }}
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

      <div className="track-row drag-region">
        <div className={`artwork-stage ${isPlaying ? 'is-playing' : 'is-paused'}`}>
          {track?.albumArtUrl && (
            <div
              className="artwork-glow"
              style={{ backgroundImage: `url(${track.albumArtUrl})` }}
              aria-hidden="true"
            />
          )}
          <div className={`vinyl-disc ${isPlaying ? 'is-spinning' : ''}`} aria-hidden="true">
            <span className="vinyl-grooves" />
            <span className="vinyl-label" />
          </div>
          <div className="artwork-box">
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
                <Music2 size={24} />
              </div>
            )}
          </div>
        </div>

        <div className="track-meta" key={track?.id || 'empty'}>
          <MarqueeText
            text={track ? track.name : '再生中の曲はありません'}
            className="track-title track-fade"
          />
          <MarqueeText
            text={track ? track.artists : 'Spotifyアプリで再生を開始してください'}
            className="track-artist track-fade"
          />
          {statusMessage && <div className="status-banner">{statusMessage}</div>}
        </div>

        <button
          type="button"
          className={`like-btn no-drag ${isLiked ? 'is-liked' : ''} ${heartBurst ? 'is-bursting' : ''}`}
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

      <WaveformSeekBar
        trackId={track?.id ?? null}
        progressMs={displayProgressMs}
        durationMs={durationMs}
        disabled={!track || durationMs <= 0}
        onSeekStart={onSeekStart}
        onSeekChange={onSeekChange}
        onSeekCommit={onSeekCommit}
      />

      <div className="controls-row">
        <div className="transport-controls no-drag">
          <button
            type="button"
            className={`icon-btn mode-btn ${playback?.shuffleState ? 'is-active' : ''}`}
            onClick={onToggleShuffle}
            disabled={!playback}
            title={playback?.shuffleState ? 'シャッフル: ON' : 'シャッフル: OFF'}
            aria-label="シャッフルを切り替え"
          >
            <Shuffle size={13} />
          </button>

          <button
            type="button"
            className="control-btn"
            onClick={onPrevious}
            disabled={!playback}
            title="前の曲"
            aria-label="前の曲"
          >
            <SkipBack size={15} fill="currentColor" />
          </button>

          <button
            type="button"
            className="play-btn"
            onClick={onTogglePlay}
            disabled={!canPlay}
            title={isPlaying ? '一時停止' : '再生'}
            aria-label={isPlaying ? '一時停止' : '再生'}
          >
            <span key={isPlaying ? 'pause' : 'play'} className="icon-morph">
              {isPlaying ? (
                <Pause size={15} fill="currentColor" />
              ) : (
                <Play size={15} fill="currentColor" className="play-icon-offset" />
              )}
            </span>
          </button>

          <button
            type="button"
            className="control-btn"
            onClick={onNext}
            disabled={!playback}
            title="次の曲"
            aria-label="次の曲"
          >
            <SkipForward size={15} fill="currentColor" />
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
            aria-label="リピートモードを切り替え"
          >
            {repeatState === 'track' ? <Repeat1 size={13} /> : <Repeat size={13} />}
          </button>
        </div>

        <div
          className="volume-controls no-drag"
          title={supportsVolume ? `音量 ${volumePercent}%（ホイールで調整可）` : 'このデバイスでは音量調整不可'}
        >
          <button
            type="button"
            className="icon-btn"
            onClick={onToggleMute}
            disabled={!playback || !supportsVolume}
            aria-label="ミュートを切り替え"
          >
            <VolumeIcon size={14} />
          </button>
          <input
            type="range"
            className="range-slider volume-slider"
            min={0}
            max={100}
            value={volumePercent}
            disabled={!playback || !supportsVolume}
            style={{ '--range-progress': `${volumePercent}%` } as React.CSSProperties}
            onPointerDown={onVolumeStart}
            onChange={(e) => onVolumeChange(Number(e.target.value))}
            onPointerUp={(e) => onVolumeCommit(Number(e.currentTarget.value))}
            onPointerCancel={(e) => onVolumeCommit(Number(e.currentTarget.value))}
            onKeyUp={(e) => onVolumeCommit(Number(e.currentTarget.value))}
            aria-label="音量"
          />
        </div>
      </div>

      {showLyrics && (
        <button
          type="button"
          className={`lyrics-bar no-drag ${track ? 'is-clickable' : ''}`}
          onClick={handleOpenLyricsModal}
          disabled={!track}
          title={track ? 'クリックして同期歌詞一覧を開く' : undefined}
        >
          <div key={currentLyric || 'none'} className="lyric-fade">
            <MarqueeText
              text={
                !track
                  ? '♪ 再生すると同期歌詞を表示します'
                  : lyricsLoading
                    ? '♪ 歌詞を検索中...'
                    : currentLyric || '♪ 同期歌詞なし'
              }
              className={`lyrics-text ${currentLyric ? 'has-lyric' : ''}`}
            />
          </div>
        </button>
      )}

      {moreMenuOpen && (
        <div className="top-more-backdrop no-drag" onClick={() => setMoreMenuOpen(false)}>
          <div className="top-more-menu" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="top-more-item"
              onClick={() => {
                setMoreMenuOpen(false);
                setPanel('none');
                onSwitchToCover();
              }}
            >
              <Disc3 size={13} />
              <span>カバーカードモード</span>
            </button>
            <button
              type="button"
              className="top-more-item"
              onClick={() => {
                setMoreMenuOpen(false);
                setPanel('none');
                onSwitchToMini();
              }}
            >
              <Minimize2 size={13} />
              <span>ミニモード</span>
            </button>
            <button
              type="button"
              className={`top-more-item ${clickThroughEnabled ? 'is-active' : ''}`}
              onClick={() => {
                setMoreMenuOpen(false);
                setPanel('none');
                onToggleClickThrough();
              }}
            >
              <Lock size={13} />
              <span>クリック透過ロック ({clickThroughShortcut})</span>
            </button>
          </div>
        </div>
      )}

      {activePanel !== 'none' && (
        <div className="panel-overlay no-drag" onClick={() => setPanel('none')}>
          <div className="panel-sheet" onClick={(e) => e.stopPropagation()}>
            {activePanel === 'devices' && (
              <>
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
                      onClick={() => setPanel('none')}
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
                        onClick={() => void handleChooseDevice(device.id)}
                      >
                        <DeviceTypeIcon type={device.type} />
                        <span className="device-item-name">{device.name}</span>
                        {device.isActive && <Check size={13} className="device-check" />}
                      </button>
                    ))
                  )}
                </div>
              </>
            )}

            {activePanel === 'lyrics' && (
              <>
                <div className="panel-header">
                  <span>同期歌詞（クリックでシーク）</span>
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => setPanel('none')}
                    title="閉じる"
                  >
                    <X size={12} />
                  </button>
                </div>
                <div ref={lyricsScrollRef} className="panel-scroll lyrics-scroll">
                  {lyricsLoading ? (
                    <div className="panel-empty">歌詞を読み込み中...</div>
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
                          : activeLyricIndex >= 0
                            ? 'is-far'
                            : '';
                      return (
                        <button
                          key={`${line.timeMs}-${index}`}
                          ref={isActive ? activeLyricRef : null}
                          type="button"
                          className={`lyric-line-btn ${focusClass}`}
                          onClick={() => handleJumpToLyric(line.timeMs)}
                        >
                          <span className="lyric-time">{formatTime(line.timeMs)}</span>
                          <span className="lyric-line-text">{line.text}</span>
                        </button>
                      );
                    })
                  )}
                </div>
              </>
            )}

            {activePanel === 'queue' && (
              <>
                <div className="panel-header">
                  <span>再生キュー</span>
                  <div className="panel-header-actions">
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => void onRefreshQueue()}
                      disabled={queueLoading}
                      title="更新"
                    >
                      <RefreshCw size={12} className={queueLoading ? 'spin' : ''} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => setPanel('none')}
                      title="閉じる"
                    >
                      <X size={12} />
                    </button>
                  </div>
                </div>
                <div className="panel-scroll">
                  {queueLoading && !queueData ? (
                    <div className="panel-empty">キューを読み込み中...</div>
                  ) : !queueData || (queueData.queue.length === 0 && !queueData.currentlyPlaying) ? (
                    <div className="panel-empty">再生キューがありません。</div>
                  ) : (
                    <>
                      {queueData.currentlyPlaying && (
                        <>
                          <div className="panel-section-label">再生中</div>
                          <div className="media-row is-current">
                            <div className="media-thumb">
                              {queueData.currentlyPlaying.albumArtUrl ? (
                                <img src={queueData.currentlyPlaying.albumArtUrl} alt="" />
                              ) : (
                                <Music2 size={14} />
                              )}
                            </div>
                            <div className="media-info">
                              <div className="media-title">{queueData.currentlyPlaying.name}</div>
                              <div className="media-sub">{queueData.currentlyPlaying.artists}</div>
                            </div>
                          </div>
                        </>
                      )}
                      {queueData.queue.length > 0 && (
                        <>
                          <div className="panel-section-label">次に再生</div>
                          {queueData.queue.map((item, idx) => (
                            <button
                              key={`${item.id}-${idx}`}
                              type="button"
                              className="media-row is-clickable"
                              onClick={() => {
                                void onPlayTrackUri(item.uri);
                                setPanel('none');
                              }}
                            >
                              <div className="media-thumb">
                                {item.albumArtUrl ? (
                                  <img src={item.albumArtUrl} alt="" />
                                ) : (
                                  <Music2 size={14} />
                                )}
                              </div>
                              <div className="media-info">
                                <div className="media-title">{item.name}</div>
                                <div className="media-sub">{item.artists}</div>
                              </div>
                            </button>
                          ))}
                        </>
                      )}
                    </>
                  )}
                </div>
              </>
            )}

            {activePanel === 'library' && (
              <>
                <div className="panel-header">
                  <div className="panel-tabs">
                    <button
                      type="button"
                      className={`panel-tab ${libraryTab === 'playlists' ? 'is-active' : ''}`}
                      onClick={() => setLibraryTab('playlists')}
                    >
                      プレイリスト
                    </button>
                    <button
                      type="button"
                      className={`panel-tab ${libraryTab === 'recent' ? 'is-active' : ''}`}
                      onClick={() => setLibraryTab('recent')}
                    >
                      最近の曲
                    </button>
                  </div>
                  <div className="panel-header-actions">
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => void onRefreshLibrary()}
                      disabled={libraryLoading}
                      title="更新"
                    >
                      <RefreshCw size={12} className={libraryLoading ? 'spin' : ''} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => setPanel('none')}
                      title="閉じる"
                    >
                      <X size={12} />
                    </button>
                  </div>
                </div>
                <div className="panel-scroll">
                  {libraryScopeError ? (
                    <div className="panel-empty">
                      <p>プレイリスト・履歴の取得には新しい権限が必要です。設定から一度ログアウトして再ログインしてください。</p>
                      <button
                        type="button"
                        className="relogin-hint-btn"
                        onClick={() => {
                          setPanel('none');
                          onOpenSettings();
                        }}
                      >
                        設定を開く
                      </button>
                    </div>
                  ) : libraryLoading && playlists.length === 0 && recentTracks.length === 0 ? (
                    <div className="panel-empty">読み込み中...</div>
                  ) : libraryTab === 'playlists' ? (
                    playlists.length === 0 ? (
                      <div className="panel-empty">プレイリストがありません。</div>
                    ) : (
                      playlists.map((pl) => (
                        <button
                          key={pl.id}
                          type="button"
                          className="media-row is-clickable"
                          onClick={() => {
                            void onPlayContextUri(pl.uri);
                            setPanel('none');
                          }}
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
                      ))
                    )
                  ) : recentTracks.length === 0 ? (
                    <div className="panel-empty">最近再生した曲がありません。</div>
                  ) : (
                    recentTracks.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        className="media-row is-clickable"
                        onClick={() => {
                          void onPlayTrackUri(item.uri);
                          setPanel('none');
                        }}
                      >
                        <div className="media-thumb">
                          {item.albumArtUrl ? (
                            <img src={item.albumArtUrl} alt="" />
                          ) : (
                            <Music2 size={14} />
                          )}
                        </div>
                        <div className="media-info">
                          <div className="media-title">{item.name}</div>
                          <div className="media-sub">{item.artists}</div>
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
