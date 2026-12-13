import { render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CosmicBackdrop } from './CosmicBackdrop';

function mockCanvasAndObservers(reducedMotion: boolean) {
  const ctxMock = {
    setTransform: vi.fn(),
    clearRect: vi.fn(),
    beginPath: vi.fn(),
    arc: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    closePath: vi.fn(),
    ellipse: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    createLinearGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
    createRadialGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'round',
  };

  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    ctxMock as unknown as CanvasRenderingContext2D
  );

  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe = vi.fn();
      disconnect = vi.fn();
    }
  );

  vi.stubGlobal(
    'matchMedia',
    vi.fn().mockReturnValue({
      matches: reducedMotion,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })
  );

  return ctxMock;
}

describe('CosmicBackdrop regression tests', () => {
  beforeEach(() => {
    Object.defineProperty(document, 'hidden', {
      value: false,
      configurable: true,
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('draws a single static frame and does not schedule rAF when prefers-reduced-motion is enabled', () => {
    const ctxMock = mockCanvasAndObservers(true);
    const rafSpy = vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 1);

    render(<CosmicBackdrop effect="cosmic" isPlaying theme="dark" accentColor="#1db954" />);

    expect(rafSpy).not.toHaveBeenCalled();
    expect(ctxMock.clearRect).toHaveBeenCalled();
  });

  it('cancels animation frame loop when document becomes hidden', () => {
    mockCanvasAndObservers(false);
    const rafSpy = vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 42);
    const cancelSpy = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => undefined);

    render(<CosmicBackdrop effect="rain" isPlaying theme="dark" />);
    expect(rafSpy).toHaveBeenCalledTimes(1);

    Object.defineProperty(document, 'hidden', {
      value: true,
      configurable: true,
    });
    document.dispatchEvent(new Event('visibilitychange'));

    expect(cancelSpy).toHaveBeenCalledWith(42);
  });
});
