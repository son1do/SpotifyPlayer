import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { SpotifyPlaybackState } from '../../shared/types';
import { CoverPlayer } from './CoverPlayer';

function makePlayback(overrides: Partial<SpotifyPlaybackState> = {}): SpotifyPlaybackState {
  return {
    isPlaying: true,
    progressMs: 30_000,
    volumePercent: 60,
    deviceId: 'dev-1',
    deviceName: 'Spotify Mini Player',
    supportsVolume: true,
    shuffleState: false,
    repeatState: 'off',
    track: {
      id: 'trk-1',
      name: 'Shin Takarajima',
      artists: 'Sakanaction',
      primaryArtist: 'Sakanaction',
      artistId: 'art-1',
      albumId: 'alb-1',
      albumName: '834.194',
      albumArtUrl: null,
      durationMs: 200_000,
      uri: 'spotify:track:trk-1',
    },
    fetchedAt: Date.now(),
    ...overrides,
  };
}

function createProps(overrides: Partial<React.ComponentProps<typeof CoverPlayer>> = {}) {
  return {
    playback: null,
    canPlay: true,
    displayProgressMs: 0,
    isLiked: false,
    likeBusy: false,
    alwaysOnTop: true,
    clickThroughEnabled: false,
    clickThroughShortcut: 'Ctrl+Shift+L',
    hasUpdate: false,
    hasHealthWarning: false,
    onTogglePlay: vi.fn(),
    onPrevious: vi.fn(),
    onNext: vi.fn(),
    onSeekCommit: vi.fn(),
    onVolumeWheel: vi.fn(),
    onToggleLike: vi.fn(),
    onToggleAlwaysOnTop: vi.fn(),
    onToggleClickThrough: vi.fn(),
    onChangeViewMode: vi.fn(),
    onOpenSettings: vi.fn(),
    onClose: vi.fn(),
    ...overrides,
  };
}

describe('CoverPlayer regression tests', () => {
  it('enables play button when canPlay is true even if playback is null, while keeping skip buttons disabled', () => {
    const props = createProps({ playback: null, canPlay: true });
    render(<CoverPlayer {...props} />);

    const playBtn = screen.getByRole('button', { name: '再生' });
    expect(playBtn).not.toBeDisabled();
    expect(screen.getByRole('button', { name: '前の曲' })).toBeDisabled();
    expect(screen.getByRole('button', { name: '次の曲' })).toBeDisabled();

    fireEvent.click(playBtn);
    expect(props.onTogglePlay).toHaveBeenCalledTimes(1);
  });

  it('guards against zero-width progress bar clicks (prevents NaN seek) and seeks accurately when width > 0', () => {
    const props = createProps({ playback: makePlayback(), displayProgressMs: 30_000 });
    render(<CoverPlayer {...props} />);

    const slider = screen.getByRole('slider', { name: '再生位置' });

    vi.spyOn(slider, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      width: 0,
      top: 0,
      right: 0,
      bottom: 10,
      height: 10,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });
    fireEvent.click(slider, { clientX: 50 });
    expect(props.onSeekCommit).not.toHaveBeenCalled();

    vi.spyOn(slider, 'getBoundingClientRect').mockReturnValue({
      left: 10,
      width: 200,
      top: 0,
      right: 210,
      bottom: 10,
      height: 10,
      x: 10,
      y: 0,
      toJSON: () => ({}),
    });
    fireEvent.click(slider, { clientX: 110 });
    expect(props.onSeekCommit).toHaveBeenCalledWith(100_000);
  });

  it('portals view mode dropdown to document.body with no-drag classes so cover drag-spacer cannot hijack clicks', () => {
    const props = createProps({ playback: makePlayback() });
    const { container } = render(<CoverPlayer {...props} />);

    fireEvent.click(screen.getByRole('button', { name: '表示モードを切り替え' }));

    const menu = screen.getByRole('menu', { name: '表示モード選択' });
    // Portaled outside .cover-player so sibling .drag-region cannot override hit testing
    expect(container.contains(menu)).toBe(false);
    expect(document.body.contains(menu)).toBe(true);
    expect(menu).toHaveClass('no-drag');
    expect(menu).toHaveClass('is-cover');

    const backdrop = document.body.querySelector('.view-mode-backdrop');
    expect(backdrop).not.toBeNull();
    expect(backdrop).toHaveClass('no-drag');

    fireEvent.click(screen.getByRole('menuitemradio', { name: '通常モード' }));
    expect(props.onChangeViewMode).toHaveBeenCalledWith('normal');
  });
});
