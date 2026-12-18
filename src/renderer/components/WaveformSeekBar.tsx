import { useMemo, useRef, useState } from 'react';

interface WaveformSeekBarProps {
  trackId: string | null;
  progressMs: number;
  durationMs: number;
  disabled: boolean;
  onSeekStart: () => void;
  onSeekChange: (ms: number) => void;
  onSeekCommit: (ms: number) => void;
}

const BAR_COUNT = 44;

function formatTime(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

function generateWaveform(seed: string): number[] {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  const bars: number[] = [];
  for (let i = 0; i < BAR_COUNT; i++) {
    hash ^= hash << 13;
    hash ^= hash >>> 17;
    hash ^= hash << 5;
    const rand = ((hash >>> 0) % 1000) / 1000;
    const pos = i / (BAR_COUNT - 1);
    const envelope = 0.55 + 0.45 * Math.sin(pos * Math.PI);
    const wave = 0.5 + 0.5 * Math.sin(pos * Math.PI * 5 + rand * 1.4);
    const height = Math.max(0.2, Math.min(1, (0.28 + rand * 0.48 + wave * 0.24) * envelope));
    bars.push(height);
  }
  return bars;
}

export function WaveformSeekBar({
  trackId,
  progressMs,
  durationMs,
  disabled,
  onSeekStart,
  onSeekChange,
  onSeekCommit,
}: WaveformSeekBarProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [hoverRatio, setHoverRatio] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);

  const bars = useMemo(() => generateWaveform(trackId || 'default-wave'), [trackId]);
  const progressRatio = durationMs > 0 ? Math.max(0, Math.min(1, progressMs / durationMs)) : 0;

  const getRatioFromClientX = (clientX: number): number => {
    const el = trackRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return 0;
    return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || durationMs <= 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    onSeekStart();
    const ratio = getRatioFromClientX(e.clientX);
    setHoverRatio(ratio);
    onSeekChange(Math.round(durationMs * ratio));
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || durationMs <= 0) return;
    const ratio = getRatioFromClientX(e.clientX);
    setHoverRatio(ratio);
    if (dragging) {
      onSeekChange(Math.round(durationMs * ratio));
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    setDragging(false);
    if (!disabled && durationMs > 0) {
      const ratio = getRatioFromClientX(e.clientX);
      onSeekCommit(Math.round(durationMs * ratio));
    }
    const el = trackRef.current;
    if (el) {
      const rect = el.getBoundingClientRect();
      const inside =
        e.clientX >= rect.left &&
        e.clientX <= rect.right &&
        e.clientY >= rect.top &&
        e.clientY <= rect.bottom;
      if (!inside) {
        setHoverRatio(null);
      }
    }
  };

  const handlePointerCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    setDragging(false);
    setHoverRatio(null);
    if (!disabled && durationMs > 0) {
      const ratio = getRatioFromClientX(e.clientX);
      onSeekCommit(Math.round(durationMs * ratio));
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (disabled || durationMs <= 0) return;
    const stepMs = 5_000;
    let nextMs: number | null = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      nextMs = Math.min(durationMs, progressMs + stepMs);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      nextMs = Math.max(0, progressMs - stepMs);
    } else if (e.key === 'Home') {
      nextMs = 0;
    } else if (e.key === 'End') {
      nextMs = durationMs;
    }
    if (nextMs !== null) {
      e.preventDefault();
      onSeekCommit(nextMs);
    }
  };

  const handlePointerLeave = () => {
    if (!dragging) {
      setHoverRatio(null);
    }
  };

  const tooltipRatio = hoverRatio !== null ? Math.max(0.06, Math.min(0.94, hoverRatio)) : 0;

  return (
    <div className="seek-section">
      <span className="time-label">{formatTime(progressMs)}</span>
      <div
        ref={trackRef}
        className={`waveform-seek no-drag ${disabled ? 'is-disabled' : ''} ${dragging ? 'is-dragging' : ''}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        onPointerLeave={handlePointerLeave}
        onKeyDown={handleKeyDown}
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label="再生位置"
        aria-valuemin={0}
        aria-valuemax={durationMs}
        aria-valuenow={progressMs}
      >
        {hoverRatio !== null && !disabled && durationMs > 0 && (
          <div
            className="seek-tooltip"
            style={{ left: `${tooltipRatio * 100}%` }}
          >
            {formatTime(Math.round(durationMs * hoverRatio))}
          </div>
        )}

        <div className="waveform-bars">
          {bars.map((height, index) => {
            const barPos = (index + 0.5) / BAR_COUNT;
            const isPlayed = barPos <= progressRatio;
            const isHovered = hoverRatio !== null && barPos <= hoverRatio && !isPlayed;
            let boost = 1;
            if (hoverRatio !== null && !disabled) {
              const dist = Math.abs(barPos - hoverRatio);
              if (dist < 0.09) {
                boost = 1 + 0.32 * Math.cos((dist / 0.09) * (Math.PI / 2));
              }
            }
            const visualHeight = Math.min(100, Math.round(height * 100 * boost));
            return (
              <span
                key={index}
                className={`wave-bar ${isPlayed ? 'is-played' : ''} ${isHovered ? 'is-hovered' : ''} ${boost > 1.05 ? 'is-magnified' : ''}`}
                style={{ height: `${visualHeight}%` }}
              />
            );
          })}
        </div>
      </div>
      <span className="time-label">{formatTime(durationMs)}</span>
    </div>
  );
}
