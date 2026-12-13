import { useEffect, useRef } from 'react';
import type { ThemeMode } from '../../shared/types';

interface CosmicBackdropProps {
  isPlaying: boolean;
  theme: ThemeMode;
  accentColor?: string | null;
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

interface ShootingStar {
  x: number;
  y: number;
  vx: number;
  vy: number;
  length: number;
  age: number;
  duration: number;
  rgb: string;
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

function parseColorToRgbTuple(color?: string | null): string | null {
  if (!color) return null;
  const trimmed = color.trim();
  const hexMatch = /^#([0-9a-f]{6})$/i.exec(trimmed);
  if (hexMatch) {
    const hex = hexMatch[1];
    const r = Number.parseInt(hex.slice(0, 2), 16);
    const g = Number.parseInt(hex.slice(2, 4), 16);
    const b = Number.parseInt(hex.slice(4, 6), 16);
    return `${r}, ${g}, ${b}`;
  }
  const rgbMatch = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(trimmed);
  if (rgbMatch) {
    return `${rgbMatch[1]}, ${rgbMatch[2]}, ${rgbMatch[3]}`;
  }
  return null;
}

function createStars(count: number): Star[] {
  const stars: Star[] = [];
  for (let i = 0; i < count; i++) {
    const r = 0.65 + Math.random() * 1.45;
    const roll = Math.random();
    const colorIndex = roll < 0.48 ? 0 : roll < 0.74 ? 4 : 1 + Math.floor(Math.random() * 3);
    stars.push({
      x: Math.random(),
      y: Math.random(),
      r,
      vx: (Math.random() - 0.35) * 0.000045 * (0.6 + r * 0.5),
      vy: -(0.00002 + Math.random() * 0.00005) * (0.6 + r * 0.5),
      phase: Math.random() * Math.PI * 2,
      speed: 0.0012 + Math.random() * 0.0022,
      colorIndex,
    });
  }
  return stars;
}

export function CosmicBackdrop({ isPlaying, theme, accentColor }: CosmicBackdropProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isPlayingRef = useRef(isPlaying);
  const themeRef = useRef(theme);
  const accentRgbRef = useRef<string | null>(parseColorToRgbTuple(accentColor));
  isPlayingRef.current = isPlaying;
  themeRef.current = theme;
  accentRgbRef.current = parseColorToRgbTuple(accentColor);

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
    let shootingStar: ShootingStar | null = null;
    let nextMeteorInMs = 9000 + Math.random() * 12000;

    const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

    const drawStaticFrame = () => {
      ctx.clearRect(0, 0, width, height);
      const basePalette = themeRef.current === 'light' ? LIGHT_PALETTE : DARK_PALETTE;
      const accentRgb = accentRgbRef.current || basePalette[2];
      const alphaBase = themeRef.current === 'light' ? 0.3 : 0.6;
      for (const star of stars) {
        const px = star.x * width;
        const py = star.y * height;
        const rgb = star.colorIndex === 4 ? accentRgb : basePalette[star.colorIndex];
        ctx.beginPath();
        ctx.arc(px, py, star.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${rgb}, ${alphaBase.toFixed(3)})`;
        ctx.fill();
      }
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (reducedMotionQuery.matches) {
        drawStaticFrame();
      }
    };

    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);

    const draw = (now: number) => {
      rafId = 0;
      const dt = Math.min(64, Math.max(0, now - lastTime));
      lastTime = now;

      ctx.clearRect(0, 0, width, height);
      const basePalette = themeRef.current === 'light' ? LIGHT_PALETTE : DARK_PALETTE;
      const accentRgb = accentRgbRef.current || basePalette[2];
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
        const rgb = star.colorIndex === 4 ? accentRgb : basePalette[star.colorIndex];

        if (star.r > 1.45) {
          ctx.beginPath();
          ctx.arc(px, py, star.r * 2.4, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${rgb}, ${(alpha * 0.18).toFixed(3)})`;
          ctx.fill();
        }

        ctx.beginPath();
        ctx.arc(px, py, star.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${rgb}, ${alpha.toFixed(3)})`;
        ctx.fill();
      }

      // Occasional subtle shooting star while playing
      if (isPlayingRef.current) {
        if (!shootingStar) {
          nextMeteorInMs -= dt;
          if (nextMeteorInMs <= 0) {
            const startX = width * (0.35 + Math.random() * 0.6);
            const startY = height * (0.04 + Math.random() * 0.28);
            const angle = Math.PI * (0.72 + Math.random() * 0.14);
            const speed = 0.32 + Math.random() * 0.16;
            shootingStar = {
              x: startX,
              y: startY,
              vx: Math.cos(angle) * speed,
              vy: Math.sin(angle) * speed,
              length: 44 + Math.random() * 34,
              age: 0,
              duration: 560 + Math.random() * 220,
              rgb: Math.random() < 0.65 ? accentRgb : basePalette[0],
            };
            nextMeteorInMs = 15000 + Math.random() * 14000;
          }
        }
      }

      if (shootingStar) {
        shootingStar.age += dt;
        const progress = shootingStar.age / shootingStar.duration;
        if (progress >= 1) {
          shootingStar = null;
        } else {
          shootingStar.x += shootingStar.vx * dt;
          shootingStar.y += shootingStar.vy * dt;
          const speedMag = Math.hypot(shootingStar.vx, shootingStar.vy) || 1;
          const tailX = shootingStar.x - (shootingStar.vx / speedMag) * shootingStar.length;
          const tailY = shootingStar.y - (shootingStar.vy / speedMag) * shootingStar.length;
          const envelope = Math.sin(progress * Math.PI);
          const meteorAlpha = (themeRef.current === 'light' ? 0.38 : 0.72) * envelope;

          const grad = ctx.createLinearGradient(shootingStar.x, shootingStar.y, tailX, tailY);
          grad.addColorStop(0, `rgba(${shootingStar.rgb}, ${meteorAlpha.toFixed(3)})`);
          grad.addColorStop(1, `rgba(${shootingStar.rgb}, 0)`);

          ctx.beginPath();
          ctx.moveTo(shootingStar.x, shootingStar.y);
          ctx.lineTo(tailX, tailY);
          ctx.strokeStyle = grad;
          ctx.lineWidth = 1.35;
          ctx.lineCap = 'round';
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(shootingStar.x, shootingStar.y, 1.5, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(255, 255, 255, ${(meteorAlpha * 0.95).toFixed(3)})`;
          ctx.fill();
        }
      }

      if (!document.hidden) {
        rafId = window.requestAnimationFrame(draw);
      }
    };

    const startLoop = () => {
      if (reducedMotionQuery.matches) {
        if (rafId !== 0) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
        drawStaticFrame();
        return;
      }
      if (rafId === 0 && !document.hidden) {
        lastTime = performance.now();
        rafId = window.requestAnimationFrame(draw);
      }
    };

    const handleVisibility = () => {
      if (document.hidden) {
        if (rafId !== 0) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else {
        startLoop();
      }
    };

    const handleReducedMotionChange = () => {
      startLoop();
    };

    document.addEventListener('visibilitychange', handleVisibility);
    reducedMotionQuery.addEventListener('change', handleReducedMotionChange);
    startLoop();

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      reducedMotionQuery.removeEventListener('change', handleReducedMotionChange);
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
      }
      observer.disconnect();
    };
  }, []);

  return <canvas ref={canvasRef} className="cosmic-canvas" aria-hidden="true" />;
}
