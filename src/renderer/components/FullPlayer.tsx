import { useState } from 'react';
import {
  Captions,
  Check,
  ChevronDown,
  Heart,
  Laptop,
  Minimize2,
  Minus,
  Music2,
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
import type { SpotifyDevice, SpotifyPlaybackState } from '../../shared/types';
import { MarqueeText } from './MarqueeText';

interface FullPlayerProps {
  playback: SpotifyPlaybackState | null;
  displayProgressMs: number;
  isLiked: boolean;
  likeBusy: boolean;
  alwaysOnTop: boolean;
  showLyrics: boolean;
  currentLyric: string | null;
  lyricsLoading: boolean;
  volumePercent: number;
  statusMessage: string | null;
  devices: SpotifyDevice[];
  devicesLoading: boolean;
  onRefreshDevices: () => Promise<void>;
  onSelectDevice: (deviceId: string) => Promise<void>;
  onTogglePlay: () => void;
  onPrevious: () => void;
  onNext: () => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onSeekStart: () => void;
  onSeekChange: (ms: number) => void;
  onSeekCommit: (ms: number) => void;
  onVolumeChange: (volume: number) => void;
  onVolumeWheel: (deltaY: number) => void;
  onToggleMute: () => void;
  onToggleLike: () => void;
  onToggleAlwaysOnTop: () => void;
  onToggleShowLyrics: () => void;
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
  displayProgressMs,
  isLiked,
  likeBusy,
  alwaysOnTop,
  showLyrics,
  currentLyric,
  lyricsLoading,
  volumePercent,
  statusMessage,
  devices,
  devicesLoading,
  onRefreshDevices,
  onSelectDevice,
  onTogglePlay,
  onPrevious,
  onNext,
  onToggleShuffle,
  onCycleRepeat,
  onSeekStart,
  onSeekChange,
  onSeekCommit,
  onVolumeChange,
  onVolumeWheel,
  onToggleMute,
  onToggleLike,
  onToggleAlwaysOnTop,
  onToggleShowLyrics,
  onSwitchToMini,
  onOpenSettings,
  onMinimize,
  onClose,
}: FullPlayerProps) {
  const [devicesOpen, setDevicesOpen] = useState(false);

  const track = playback?.track ?? null;
  const durationMs = track?.durationMs ?? 0;
  const progressRatio = durationMs > 0 ? Math.min(100, (displayProgressMs / durationMs) * 100) : 0;
  const supportsVolume = playback?.supportsVolume ?? true;
  const repeatState = playback?.repeatState ?? 'off';

  const VolumeIcon =
    volumePercent === 0 ? VolumeX : volumePercent < 50 ? Volume1 : Volume2;

  const handleToggleDevices = () => {
    const next = !devicesOpen;
    setDevicesOpen(next);
    if (next) {
      void onRefreshDevices();
    }
  };

  const handleChooseDevice = async (deviceId: string) => {
    await onSelectDevice(deviceId);
    setDevicesOpen(false);
  };

  return (
    <div
      className="full-player"
      onWheel={(e) => {
        if (!devicesOpen) {
          onVolumeWheel(e.deltaY);
        }
      }}
    >
      <div className="top-bar drag-region">
        <button
          type="button"
          className={`device-pill no-drag ${devicesOpen ? 'is-open' : ''}`}
          onClick={handleToggleDevices}
          title="再生デバイスを切り替え"
        >
          <span className={`status-dot ${playback?.isPlaying ? 'active' : ''}`} />
          <span className="device-name">
            {playback?.deviceName || 'Spotify 未再生'}
          </span>
          <ChevronDown size={11} className="device-chevron" />
        </button>

        <div className="window-actions no-drag">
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
            onClick={onSwitchToMini}
            title="ミニモードに切り替え"
            aria-label="ミニモードに切り替え"
          >
            <Minimize2 size={13} />
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={onOpenSettings}
            title="設定"
            aria-label="設定を開く"
          >
            <Settings size={13} />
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
        <div className="artwork-box">
          {track?.albumArtUrl ? (
            <img
              src={track.albumArtUrl}
              alt={track.albumName}
              className="artwork-img"
              draggable={false}
            />
          ) : (
            <div className="artwork-placeholder">
              <Music2 size={24} />
            </div>
          )}
        </div>

        <div className="track-meta">
          <MarqueeText
            text={track ? track.name : '再生中の曲はありません'}
            className="track-title"
          />
          <MarqueeText
            text={track ? track.artists : 'Spotifyアプリで再生を開始してください'}
            className="track-artist"
          />
          {statusMessage && <div className="status-banner">{statusMessage}</div>}
        </div>

        <button
          type="button"
          className={`like-btn no-drag ${isLiked ? 'is-liked' : ''}`}
          onClick={onToggleLike}
          disabled={!track || likeBusy}
          title={isLiked ? 'お気に入りから削除' : 'お気に入りに追加'}
          aria-label="お気に入りを切り替え"
        >
          <Heart size={16} fill={isLiked ? 'currentColor' : 'none'} />
        </button>
      </div>

      <div className="seek-section no-drag">
        <span className="time-label">{formatTime(displayProgressMs)}</span>
        <input
          type="range"
          className="range-slider seek-slider"
          min={0}
          max={Math.max(1, durationMs)}
          value={Math.min(displayProgressMs, Math.max(1, durationMs))}
          disabled={!track || durationMs <= 0}
          style={{ '--range-progress': `${progressRatio}%` } as React.CSSProperties}
          onPointerDown={onSeekStart}
          onChange={(e) => onSeekChange(Number(e.target.value))}
          onPointerUp={(e) => onSeekCommit(Number((e.target as HTMLInputElement).value))}
          onKeyUp={(e) => onSeekCommit(Number((e.target as HTMLInputElement).value))}
          aria-label="再生位置"
        />
        <span className="time-label">{formatTime(durationMs)}</span>
      </div>

      <div className="controls-row no-drag">
        <div className="transport-controls">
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
            disabled={!playback}
            title={playback?.isPlaying ? '一時停止' : '再生'}
            aria-label={playback?.isPlaying ? '一時停止' : '再生'}
          >
            {playback?.isPlaying ? (
              <Pause size={15} fill="currentColor" />
            ) : (
              <Play size={15} fill="currentColor" className="play-icon-offset" />
            )}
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
          className="volume-controls"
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
            onChange={(e) => onVolumeChange(Number(e.target.value))}
            aria-label="音量"
          />
        </div>
      </div>

      {showLyrics && (
        <div className="lyrics-bar drag-region">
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
      )}

      {devicesOpen && (
        <div className="device-overlay no-drag" onClick={() => setDevicesOpen(false)}>
          <div className="device-popover" onClick={(e) => e.stopPropagation()}>
            <div className="device-popover-header">
              <span>再生デバイス</span>
              <div className="device-popover-actions">
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => void onRefreshDevices()}
                  disabled={devicesLoading}
                  title="デバイス一覧を更新"
                  aria-label="デバイス一覧を更新"
                >
                  <RefreshCw size={12} className={devicesLoading ? 'spin' : ''} />
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => setDevicesOpen(false)}
                  title="閉じる"
                  aria-label="デバイス一覧を閉じる"
                >
                  <X size={12} />
                </button>
              </div>
            </div>

            <div className="device-list">
              {devicesLoading && devices.length === 0 ? (
                <div className="device-empty">デバイスを取得中...</div>
              ) : devices.length === 0 ? (
                <div className="device-empty">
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
          </div>
        </div>
      )}
    </div>
  );
}
