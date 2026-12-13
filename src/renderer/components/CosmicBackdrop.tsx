import { useEffect, useRef } from 'react';
import type { ThemeMode } from '../../shared/types';

interface CosmicBackdropProps {
  isPlaying: boolean;
  theme: ThemeMode;
}

interface Star {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  phase: number;
  speed: number;
  colorIndex: number;
}

const DARK_PALETTE = [
  '255, 255, 255',
  '125, 249, 255',
  '52, 211, 153',
  '196, 181, 253',
];

const LIGHT_PALETTE = [
  '15, 23, 42',
  '14, 116, 144',
  '5, 150, 105',
  '109, 40, 217',
];

function createStars(count: number): Star[] {
  const stars: Star[] = [];
  for (let i = 0; i < count; i++) {
    const r = 0.65 + Math.random() * 1.45;
    stars.push({
      x: Math.random(),
      y: Math.random(),
      r,
      vx: (Math.random() - 0.35) * 0.000045 * (0.6 + r * 0.5),
      vy: -(0.00002 + Math.random() * 0.00005) * (0.6 + r * 0.5),
      phase: Math.random() * Math.PI * 2,
      speed: 0.0012 + Math.random() * 0.0022,
      colorIndex: Math.random() < 0.55 ? 0 : 1 + Math.floor(Math.random() * 3),
    });
  }
  return stars;
}

export function CosmicBackdrop({ isPlaying, theme }: CosmicBackdropProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isPlayingRef = useRef(isPlaying);
  const themeRef = useRef(theme);
  isPlayingRef.current = isPlaying;
  themeRef.current = theme;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = 0;
    let height = 0;
    let rafId = 0;
    let lastTime = performance.now();
    const stars = createStars(48);

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);

    const draw = (now: number) => {
      const dt = Math.min(64, Math.max(0, now - lastTime));
      lastTime = now;

      if (!document.hidden) {
        ctx.clearRect(0, 0, width, height);
        const palette = themeRef.current === 'light' ? LIGHT_PALETTE : DARK_PALETTE;
        const driftScale = isPlayingRef.current ? 1 : 0.18;
        const alphaBase = themeRef.current === 'light' ? 0.34 : 0.68;

        for (const star of stars) {
          star.x += star.vx * dt * driftScale;
          star.y += star.vy * dt * driftScale;
          if (star.x < -0.02) star.x = 1.02;
          if (star.x > 1.02) star.x = -0.02;
          if (star.y < -0.02) star.y = 1.02;
          if (star.y > 1.02) star.y = -0.02;

          const twinkle = 0.42 + 0.58 * (0.5 + 0.5 * Math.sin(now * star.speed + star.phase));
          const alpha = alphaBase * twinkle;
          const px = star.x * width;
          const py = star.y * height;
          const rgb = palette[star.colorIndex];

          if (star.r > 1.45) {
            ctx.beginPath();
            ctx.arc(px, py, star.r * 2.4, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(${rgb}, ${(alpha * 0.16).toFixed(3)})`;
            ctx.fill();
          }

          ctx.beginPath();
          ctx.arc(px, py, star.r, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${rgb}, ${alpha.toFixed(3)})`;
          ctx.fill();
        }
      }

      rafId = window.requestAnimationFrame(draw);
    };

    rafId = window.requestAnimationFrame(draw);

    return () => {
      window.cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, []);

  return <canvas ref={canvasRef} className="cosmic-canvas" aria-hidden="true" />;
}
