import {
  Heart,
  Minimize2,
  Minus,
  Music2,
  Pause,
  Pin,
  PinOff,
  Play,
  Settings,
  SkipBack,
  SkipForward,
  Volume1,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { SpotifyPlaybackState } from '../../shared/types';

interface FullPlayerProps {
  playback: SpotifyPlaybackState | null;
  displayProgressMs: number;
  isLiked: boolean;
  likeBusy: boolean;
  alwaysOnTop: boolean;
  volumePercent: number;
  statusMessage: string | null;
  onTogglePlay: () => void;
  onPrevious: () => void;
  onNext: () => void;
  onSeekStart: () => void;
  onSeekChange: (ms: number) => void;
  onSeekCommit: (ms: number) => void;
  onVolumeChange: (volume: number) => void;
  onToggleMute: () => void;
  onToggleLike: () => void;
  onToggleAlwaysOnTop: () => void;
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

export function FullPlayer({
  playback,
  displayProgressMs,
  isLiked,
  likeBusy,
  alwaysOnTop,
  volumePercent,
  statusMessage,
  onTogglePlay,
  onPrevious,
  onNext,
  onSeekStart,
  onSeekChange,
  onSeekCommit,
  onVolumeChange,
  onToggleMute,
  onToggleLike,
  onToggleAlwaysOnTop,
  onSwitchToMini,
  onOpenSettings,
  onMinimize,
  onClose,
}: FullPlayerProps) {
  const track = playback?.track ?? null;
  const durationMs = track?.durationMs ?? 0;
  const progressRatio = durationMs > 0 ? Math.min(100, (displayProgressMs / durationMs) * 100) : 0;
  const supportsVolume = playback?.supportsVolume ?? true;

  const VolumeIcon =
    volumePercent === 0 ? VolumeX : volumePercent < 50 ? Volume1 : Volume2;

  return (
    <div className="full-player">
      <div className="top-bar drag-region">
        <div className="device-pill" title={playback?.deviceName || 'Spotify Mini Player'}>
          <span className={`status-dot ${playback?.isPlaying ? 'active' : ''}`} />
          <span className="device-name">
            {playback?.deviceName || 'Spotify 未再生'}
          </span>
        </div>

        <div className="window-actions no-drag">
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
            <img src={track.albumArtUrl} alt={track.albumName} className="artwork-img" draggable={false} />
          ) : (
            <div className="artwork-placeholder">
              <Music2 size={24} />
            </div>
          )}
        </div>

        <div className="track-meta">
          <div className="track-title" title={track?.name || ''}>
            {track ? track.name : '再生中の曲はありません'}
          </div>
          <div className="track-artist" title={track?.artists || ''}>
            {track ? track.artists : 'Spotifyアプリで再生を開始してください'}
          </div>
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
            className="control-btn"
            onClick={onPrevious}
            disabled={!playback}
            title="前の曲"
            aria-label="前の曲"
          >
            <SkipBack size={16} fill="currentColor" />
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
              <Pause size={16} fill="currentColor" />
            ) : (
              <Play size={16} fill="currentColor" className="play-icon-offset" />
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
            <SkipForward size={16} fill="currentColor" />
          </button>
        </div>

        <div className="volume-controls" title={supportsVolume ? `音量 ${volumePercent}%` : 'このデバイスでは音量調整不可'}>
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
    </div>
  );
}
