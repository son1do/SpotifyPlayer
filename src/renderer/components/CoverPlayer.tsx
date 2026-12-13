import { useEffect, useRef, useState } from 'react';
import {
  Heart,
  LayoutList,
  Lock,
  Minimize2,
  Music2,
  PanelRightOpen,
  Pause,
  Pin,
  PinOff,
  Play,
  Settings,
  SkipBack,
  SkipForward,
  X,
} from 'lucide-react';
import type { SpotifyPlaybackState } from '../../shared/types';
import { MarqueeText } from './MarqueeText';

interface CoverPlayerProps {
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
  onTogglePlay: () => void;
  onPrevious: () => void;
  onNext: () => void;
  onSeekCommit: (ms: number) => void;
  onVolumeWheel: (deltaY: number) => void;
  onToggleLike: () => void;
  onToggleAlwaysOnTop: () => void;
  onToggleClickThrough: () => void;
  onSwitchToExpanded: () => void;
  onSwitchToNormal: () => void;
  onSwitchToMini: () => void;
  onOpenSettings: () => void;
  onClose: () => void;
}

export function CoverPlayer({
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
  onTogglePlay,
  onPrevious,
  onNext,
  onSeekCommit,
  onVolumeWheel,
  onToggleLike,
  onToggleAlwaysOnTop,
  onToggleClickThrough,
  onSwitchToExpanded,
  onSwitchToNormal,
  onSwitchToMini,
  onOpenSettings,
  onClose,
}: CoverPlayerProps) {
  const [heartBurst, setHeartBurst] = useState(false);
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

  const track = playback?.track ?? null;
  const durationMs = track?.durationMs ?? 0;
  const isPlaying = Boolean(playback?.isPlaying);
  const progressRatio = durationMs > 0 ? Math.min(100, (displayProgressMs / durationMs) * 100) : 0;

  const handleProgressClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!track || durationMs <= 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    onSeekCommit(Math.round(durationMs * ratio));
  };

  return (
    <div
      className={`cover-player ${isPlaying ? 'is-playing' : 'is-paused'}`}
      onWheel={(e) => {
        e.preventDefault();
        onVolumeWheel(e.deltaY);
      }}
    >
      <div className="cover-bg-layer" aria-hidden="true">
        {track?.albumArtUrl ? (
          <img
            key={track.id}
            src={track.albumArtUrl}
            alt=""
            className="cover-bg-img artwork-fade"
            draggable={false}
          />
        ) : (
          <div className="cover-bg-empty">
            <Music2 size={44} />
          </div>
        )}
        <div className="cover-scrim" />
      </div>

      <div className="cover-top-bar drag-region">
        <div className="cover-status">
          {isPlaying ? (
            <span className="eq-bars is-playing" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
          ) : (
            <span className="status-dot" />
          )}
        </div>

        <div className="cover-actions no-drag">
          <button
            type="button"
            className={`icon-btn cover-icon-btn ${clickThroughEnabled ? 'is-active' : ''}`}
            onClick={onToggleClickThrough}
            title={`クリック透過ロック (${clickThroughShortcut} で切替)`}
            aria-label="クリック透過ロックを切り替え"
          >
            <Lock size={11} />
          </button>
          <button
            type="button"
            className={`icon-btn cover-icon-btn ${alwaysOnTop ? 'is-active' : ''}`}
            onClick={onToggleAlwaysOnTop}
            title={alwaysOnTop ? '常に最前面: ON' : '常に最前面: OFF'}
            aria-label="常に最前面を切り替え"
          >
            {alwaysOnTop ? <Pin size={12} /> : <PinOff size={12} />}
          </button>
          <button
            type="button"
            className="icon-btn cover-icon-btn"
            onClick={onSwitchToExpanded}
            title="大画面モード（検索・選曲）に切り替え"
            aria-label="大画面モードに切り替え"
          >
            <PanelRightOpen size={12} />
          </button>
          <button
            type="button"
            className="icon-btn cover-icon-btn"
            onClick={onSwitchToNormal}
            title="通常モードに戻す"
            aria-label="通常モードに戻す"
          >
            <LayoutList size={12} />
          </button>
          <button
            type="button"
            className="icon-btn cover-icon-btn"
            onClick={onSwitchToMini}
            title="ミニモードに切り替え"
            aria-label="ミニモードに切り替え"
          >
            <Minimize2 size={12} />
          </button>
          <button
            type="button"
            className="icon-btn cover-icon-btn settings-icon-btn"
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
            <Settings size={12} />
            {(hasHealthWarning || hasUpdate) && (
              <span
                className={`update-dot ${hasHealthWarning ? 'is-warning' : ''}`}
                aria-hidden="true"
              />
            )}
          </button>
          <button
            type="button"
            className="icon-btn cover-icon-btn close-btn"
            onClick={onClose}
            title="閉じる"
            aria-label="アプリを閉じる"
          >
            <X size={12} />
          </button>
        </div>
      </div>

      <div className="cover-drag-spacer drag-region" />

      <div className="cover-bottom">
        <div className="cover-meta-row drag-region">
          <div className="cover-meta" key={track?.id || 'empty'}>
            <MarqueeText
              text={track ? track.name : '未再生'}
              className="cover-title track-fade"
            />
            <MarqueeText
              text={track ? track.artists : 'Spotify を再生'}
              className="cover-artist track-fade"
            />
          </div>

          <button
            type="button"
            className={`like-btn cover-like-btn no-drag ${isLiked ? 'is-liked' : ''} ${heartBurst ? 'is-bursting' : ''}`}
            onClick={onToggleLike}
            disabled={!track || likeBusy}
            title={isLiked ? 'お気に入りから削除' : 'お気に入りに追加'}
            aria-label="お気に入りを切り替え"
          >
            <Heart size={15} fill={isLiked ? 'currentColor' : 'none'} className="heart-icon" />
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

        <div
          className={`cover-progress-track no-drag ${track && durationMs > 0 ? 'is-seekable' : ''}`}
          onClick={handleProgressClick}
          title={track ? 'クリックで再生位置をシーク' : undefined}
          role="slider"
          aria-label="再生位置"
          aria-valuemin={0}
          aria-valuemax={durationMs}
          aria-valuenow={displayProgressMs}
        >
          <div className="cover-progress-fill" style={{ width: `${progressRatio}%` }} />
        </div>

        <div className="cover-controls no-drag">
          <button
            type="button"
            className="control-btn cover-control-btn"
            onClick={onPrevious}
            disabled={!playback}
            title="前の曲"
            aria-label="前の曲"
          >
            <SkipBack size={15} fill="currentColor" />
          </button>

          <button
            type="button"
            className="play-btn cover-play-btn"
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
            className="control-btn cover-control-btn"
            onClick={onNext}
            disabled={!playback}
            title="次の曲"
            aria-label="次の曲"
          >
            <SkipForward size={15} fill="currentColor" />
          </button>
        </div>
      </div>
    </div>
  );
}
