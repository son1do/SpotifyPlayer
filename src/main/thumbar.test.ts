// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BrowserWindow, ThumbarButton } from 'electron';

vi.mock('electron', () => ({
  nativeImage: {
    createFromBuffer: vi.fn((buf: Buffer) => ({ size: buf.length })),
  },
  nativeTheme: {
    shouldUseDarkColors: true,
  },
}));

import { applyThumbarButtons } from './thumbar';

describe('main/thumbar regression tests', () => {
  const originalPlatform = process.platform;

  beforeEach(() => {
    Object.defineProperty(process, 'platform', {
      value: 'win32',
      configurable: true,
    });
  });

  afterEach(() => {
    Object.defineProperty(process, 'platform', {
      value: originalPlatform,
      configurable: true,
    });
  });

  function createMockWindow() {
    let lastButtons: ThumbarButton[] = [];
    const win = {
      isDestroyed: vi.fn(() => false),
      setThumbarButtons: vi.fn((buttons: ThumbarButton[]) => {
        lastButtons = buttons;
      }),
    } as unknown as BrowserWindow;
    return { win, getButtons: () => lastButtons };
  }

  it('disables previous/next skip buttons when built-in player is ready but playback is null (prevents 404)', () => {
    const { win, getButtons } = createMockWindow();
    const onCommand = vi.fn();

    applyThumbarButtons(
      win,
      { canControl: true, canSkip: false, isPlaying: false },
      onCommand
    );

    const [prev, play, next] = getButtons();
    expect(prev.flags).toContain('disabled');
    expect(play.flags).toEqual([]);
    expect(play.tooltip).toBe('再生');
    expect(next.flags).toContain('disabled');
  });

  it('disables all buttons when neither playback nor built-in device is available', () => {
    const { win, getButtons } = createMockWindow();
    applyThumbarButtons(
      win,
      { canControl: false, canSkip: false, isPlaying: false },
      vi.fn()
    );

    const [prev, play, next] = getButtons();
    expect(prev.flags).toContain('disabled');
    expect(play.flags).toContain('disabled');
    expect(next.flags).toContain('disabled');
  });

  it('enables all buttons and invokes matching commands while playing', () => {
    const { win, getButtons } = createMockWindow();
    const onCommand = vi.fn();

    applyThumbarButtons(
      win,
      { canControl: true, canSkip: true, isPlaying: true },
      onCommand
    );

    const [prev, play, next] = getButtons();
    expect(prev.flags).toEqual([]);
    expect(play.flags).toEqual([]);
    expect(play.tooltip).toBe('一時停止');
    expect(next.flags).toEqual([]);

    prev.click();
    play.click();
    next.click();
    expect(onCommand).toHaveBeenNthCalledWith(1, 'previous');
    expect(onCommand).toHaveBeenNthCalledWith(2, 'togglePlay');
    expect(onCommand).toHaveBeenNthCalledWith(3, 'next');
  });
});
