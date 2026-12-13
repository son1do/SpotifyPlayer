import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { SpotifyPlaybackState } from '../../shared/types';
import { MiniPlayer } from './MiniPlayer';

function makePlayback(): SpotifyPlaybackState {
  return {
    isPlaying: false,
    progressMs: 10_000,
    volumePercent: 50,
    deviceId: 'dev-1',
    deviceName: 'Spotify Mini Player',
    supportsVolume: true,
    shuffleState: false,
    repeatState: 'off',
    track: {
      id: 'trk-1',
      name: 'Track A',
      artists: 'Artist A',
      primaryArtist: 'Artist A',
      artistId: null,
      albumId: null,
      albumName: 'Album A',
      albumArtUrl: null,
      durationMs: 100_000,
      uri: 'spotify:track:trk-1',
    },
    fetchedAt: Date.now(),
  };
}

function createProps(overrides: Partial<React.ComponentProps<typeof MiniPlayer>> = {}) {
  return {
    playback: null,
    canPlay: true,
    displayProgressMs: 0,
    isLiked: false,
    likeBusy: false,
    alwaysOnTop: true,
    onTogglePlay: vi.fn(),
    onPrevious: vi.fn(),
    onNext: vi.fn(),
    onSeekCommit: vi.fn(),
    onVolumeWheel: vi.fn(),
    onToggleLike: vi.fn(),
    onToggleAlwaysOnTop: vi.fn(),
    onChangeViewMode: vi.fn(),
    onClose: vi.fn(),
    ...overrides,
  };
}

describe('MiniPlayer regression tests', () => {
  it('allows play when built-in player is ready (canPlay=true) even when playback is null', () => {
    const props = createProps({ playback: null, canPlay: true });
    render(<MiniPlayer {...props} />);

    const playBtn = screen.getByRole('button', { name: '再生' });
    expect(playBtn).not.toBeDisabled();
    fireEvent.click(playBtn);
    expect(props.onTogglePlay).toHaveBeenCalledTimes(1);
  });

  it('ignores seek click when progress bar width is zero', () => {
    const props = createProps({ playback: makePlayback() });
    render(<MiniPlayer {...props} />);

    const slider = screen.getByRole('slider', { name: '再生位置' });
    vi.spyOn(slider, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      width: 0,
      top: 0,
      right: 0,
      bottom: 4,
      height: 4,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });
    fireEvent.click(slider, { clientX: 20 });
    expect(props.onSeekCommit).not.toHaveBeenCalled();
  });

  it('opens inline horizontal mode selector and switches to expanded mode', () => {
    const props = createProps({ playback: makePlayback() });
    render(<MiniPlayer {...props} />);

    fireEvent.click(screen.getByRole('button', { name: '表示モードを切り替え' }));
    fireEvent.click(screen.getByRole('menuitemradio', { name: '大画面' }));
    expect(props.onChangeViewMode).toHaveBeenCalledWith('expanded');
  });
});
