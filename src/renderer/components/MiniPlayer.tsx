import {
  Heart,
  Maximize2,
  Music2,
  Pause,
  Pin,
  PinOff,
  Play,
  SkipBack,
  SkipForward,
  X,
} from 'lucide-react';
import type { SpotifyPlaybackState } from '../../shared/types';
import { MarqueeText } from './MarqueeText';

interface MiniPlayerProps {
  playback: SpotifyPlaybackState | null;
  displayProgressMs: number;
  isLiked: boolean;
  likeBusy: boolean;
  alwaysOnTop: boolean;
  onTogglePlay: () => void;
  onPrevious: () => void;
  onNext: () => void;
  onSeekCommit: (ms: number) => void;
  onVolumeWheel: (deltaY: number) => void;
  onToggleLike: () => void;
  onToggleAlwaysOnTop: () => void;
  onSwitchToNormal: () => void;
  onClose: () => void;
}

export function MiniPlayer({
  playback,
  displayProgressMs,
  isLiked,
  likeBusy,
  alwaysOnTop,
  onTogglePlay,
  onPrevious,
  onNext,
  onSeekCommit,
  onVolumeWheel,
  onToggleLike,
  onToggleAlwaysOnTop,
  onSwitchToNormal,
  onClose,
}: MiniPlayerProps) {
  const track = playback?.track ?? null;
  const durationMs = track?.durationMs ?? 0;
  const progressRatio = durationMs > 0 ? Math.min(100, (displayProgressMs / durationMs) * 100) : 0;

  const handleProgressClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!track || durationMs <= 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    onSeekCommit(Math.round(durationMs * ratio));
  };

  return (
    <div
      className="mini-player"
      onWheel={(e) => onVolumeWheel(e.deltaY)}
    >
      <div className="mini-main drag-region">
        <div className="mini-artwork">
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
              <Music2 size={18} />
            </div>
          )}
          {playback?.isPlaying && (
            <span className="mini-eq-badge" aria-hidden="true">
              <span className="eq-bars is-playing">
                <i />
                <i />
                <i />
              </span>
            </span>
          )}
        </div>

        <div className="mini-meta">
          <MarqueeText text={track ? track.name : '未再生'} className="mini-title" />
          <MarqueeText
            text={track ? track.artists : 'Spotify を再生'}
            className="mini-artist"
          />
        </div>

        <div className="mini-controls no-drag">
          <button
            type="button"
            className="icon-btn"
            onClick={onPrevious}
            disabled={!playback}
            title="前の曲"
            aria-label="前の曲"
          >
            <SkipBack size={13} fill="currentColor" />
          </button>
          <button
            type="button"
            className="play-btn mini-play-btn"
            onClick={onTogglePlay}
            disabled={!playback}
            title={playback?.isPlaying ? '一時停止' : '再生'}
            aria-label={playback?.isPlaying ? '一時停止' : '再生'}
          >
            {playback?.isPlaying ? (
              <Pause size={13} fill="currentColor" />
            ) : (
              <Play size={13} fill="currentColor" className="play-icon-offset" />
            )}
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={onNext}
            disabled={!playback}
            title="次の曲"
            aria-label="次の曲"
          >
            <SkipForward size={13} fill="currentColor" />
          </button>
          <button
            type="button"
            className={`icon-btn ${isLiked ? 'is-liked' : ''}`}
            onClick={onToggleLike}
            disabled={!track || likeBusy}
            title={isLiked ? 'お気に入り解除' : 'お気に入り'}
            aria-label="お気に入りを切り替え"
          >
            <Heart size={13} fill={isLiked ? 'currentColor' : 'none'} />
          </button>
        </div>

        <div className="mini-window-actions no-drag">
          <button
            type="button"
            className={`icon-btn ${alwaysOnTop ? 'is-active' : ''}`}
            onClick={onToggleAlwaysOnTop}
            title={alwaysOnTop ? '常に最前面: ON' : '常に最前面: OFF'}
            aria-label="常に最前面を切り替え"
          >
            {alwaysOnTop ? <Pin size={12} /> : <PinOff size={12} />}
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={onSwitchToNormal}
            title="通常モードに戻す"
            aria-label="通常モードに戻す"
          >
            <Maximize2 size={12} />
          </button>
          <button
            type="button"
            className="icon-btn close-btn"
            onClick={onClose}
            title="閉じる"
            aria-label="アプリを閉じる"
          >
            <X size={12} />
          </button>
        </div>
      </div>

      <div
        className={`mini-progress-track no-drag ${track && durationMs > 0 ? 'is-seekable' : ''}`}
        onClick={handleProgressClick}
        title={track ? 'クリックで再生位置をシーク' : undefined}
        role="slider"
        aria-label="再生位置"
        aria-valuemin={0}
        aria-valuemax={durationMs}
        aria-valuenow={displayProgressMs}
      >
        <div className="mini-progress-fill" style={{ width: `${progressRatio}%` }} />
      </div>
    </div>
  );
}
