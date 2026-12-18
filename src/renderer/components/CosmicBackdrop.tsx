import { useEffect, useRef } from 'react';
import type { ThemeMode } from '../../shared/types';

export type CanvasBackdropEffect = 'cosmic' | 'rain' | 'wave' | 'nebula' | 'orbit';

interface CosmicBackdropProps {
  effect?: CanvasBackdropEffect;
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

interface RainDrop {
  x: number;
  y: number;
  len: number;
  speed: number;
  alpha: number;
  depth: number;
}

interface GlassBead {
  x: number;
  y: number;
  r: number;
  vy: number;
  alpha: number;
  phase: number;
}

interface NebulaCloud {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  radiusScale: number;
  speedX: number;
  speedY: number;
  phase: number;
  colorIndex: number;
}

interface OrbitRing {
  rxScale: number;
  ryScale: number;
  tilt: number;
  speed: number;
  satAngle: number;
  satSpeed: number;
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

function createRainDrops(count: number): RainDrop[] {
  const drops: RainDrop[] = [];
  for (let i = 0; i < count; i++) {
    const depth = 0.45 + Math.random() * 0.55;
    drops.push({
      x: Math.random(),
      y: Math.random(),
      len: 10 + depth * 18,
      speed: 0.00042 + depth * 0.00058,
      alpha: 0.14 + depth * 0.24,
      depth,
    });
  }
  return drops;
}

function createGlassBeads(count: number): GlassBead[] {
  const beads: GlassBead[] = [];
  for (let i = 0; i < count; i++) {
    beads.push({
      x: Math.random(),
      y: Math.random(),
      r: 1.6 + Math.random() * 3.4,
      vy: 0.000012 + Math.random() * 0.000026,
      alpha: 0.1 + Math.random() * 0.16,
      phase: Math.random() * Math.PI * 2,
    });
  }
  return beads;
}

function createNebulaClouds(): NebulaCloud[] {
  return [
    { cx: 0.24, cy: 0.28, rx: 0.14, ry: 0.12, radiusScale: 0.52, speedX: 0.00022, speedY: 0.00017, phase: 0.4, colorIndex: 4 },
    { cx: 0.76, cy: 0.32, rx: 0.16, ry: 0.14, radiusScale: 0.56, speedX: 0.00018, speedY: 0.00024, phase: 2.1, colorIndex: 1 },
    { cx: 0.52, cy: 0.74, rx: 0.18, ry: 0.12, radiusScale: 0.58, speedX: 0.0002, speedY: 0.00016, phase: 3.8, colorIndex: 3 },
    { cx: 0.82, cy: 0.78, rx: 0.12, ry: 0.14, radiusScale: 0.46, speedX: 0.00025, speedY: 0.00021, phase: 5.0, colorIndex: 2 },
    { cx: 0.18, cy: 0.72, rx: 0.12, ry: 0.1, radiusScale: 0.44, speedX: 0.00016, speedY: 0.00023, phase: 1.3, colorIndex: 4 },
  ];
}

function createOrbitRings(): OrbitRing[] {
  return [
    { rxScale: 0.44, ryScale: 0.22, tilt: -0.34, speed: 0.00006, satAngle: 0.5, satSpeed: 0.00042, colorIndex: 4 },
    { rxScale: 0.36, ryScale: 0.17, tilt: 0.28, speed: -0.00005, satAngle: 2.6, satSpeed: -0.00056, colorIndex: 1 },
    { rxScale: 0.52, ryScale: 0.27, tilt: -0.14, speed: 0.000035, satAngle: 4.4, satSpeed: 0.00029, colorIndex: 3 },
  ];
}

export function CosmicBackdrop({
  effect = 'cosmic',
  isPlaying,
  theme,
  accentColor,
}: CosmicBackdropProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const effectRef = useRef<CanvasBackdropEffect>(effect);
  const isPlayingRef = useRef(isPlaying);
  const themeRef = useRef(theme);
  const accentRgbRef = useRef<string | null>(parseColorToRgbTuple(accentColor));
  const renderStaticRef = useRef<(() => void) | null>(null);
  effectRef.current = effect;
  isPlayingRef.current = isPlaying;
  themeRef.current = theme;
  accentRgbRef.current = parseColorToRgbTuple(accentColor);

  useEffect(() => {
    renderStaticRef.current?.();
  }, [effect, theme, accentColor]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = 0;
    let height = 0;
    let rafId = 0;
    let lastTime = performance.now();
    let elapsedWave = 0;
    let elapsedNebula = 0;

    const stars = createStars(48);
    const nebulaStars = createStars(20);
    const rainDrops = createRainDrops(44);
    const glassBeads = createGlassBeads(14);
    const nebulaClouds = createNebulaClouds();
    const orbitRings = createOrbitRings();

    let shootingStar: ShootingStar | null = null;
    let nextMeteorInMs = 9000 + Math.random() * 12000;

    const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

    const pickColor = (colorIndex: number, basePalette: string[], accentRgb: string): string =>
      colorIndex === 4 ? accentRgb : basePalette[colorIndex];

    const renderFrame = (now: number, dt: number, isStatic: boolean) => {
      ctx.clearRect(0, 0, width, height);
      const isLight = themeRef.current === 'light';
      const basePalette = isLight ? LIGHT_PALETTE : DARK_PALETTE;
      const accentRgb = accentRgbRef.current || basePalette[2];
      const currentEffect = effectRef.current;
      const playing = isPlayingRef.current;

      if (currentEffect === 'cosmic') {
        const driftScale = isStatic ? 0 : playing ? 1 : 0.18;
        const alphaBase = isLight ? 0.34 : 0.68;

        for (const star of stars) {
          if (driftScale > 0) {
            star.x += star.vx * dt * driftScale;
            star.y += star.vy * dt * driftScale;
            if (star.x < -0.02) star.x = 1.02;
            if (star.x > 1.02) star.x = -0.02;
            if (star.y < -0.02) star.y = 1.02;
            if (star.y > 1.02) star.y = -0.02;
          }

          const twinkle = isStatic
            ? 0.78
            : 0.42 + 0.58 * (0.5 + 0.5 * Math.sin(now * star.speed + star.phase));
          const alpha = alphaBase * twinkle;
          const px = star.x * width;
          const py = star.y * height;
          const rgb = pickColor(star.colorIndex, basePalette, accentRgb);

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

        if (!isStatic && playing) {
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

        if (!isStatic && shootingStar) {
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
            const meteorAlpha = (isLight ? 0.38 : 0.72) * envelope;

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
        return;
      }

      if (currentEffect === 'rain') {
        const speedScale = isStatic ? 0 : playing ? 1 : 0.28;
        const slant = -0.18;
        const streakColor = isLight ? basePalette[1] : basePalette[0];

        // Soft bokeh raindrops on glass
        for (const bead of glassBeads) {
          if (speedScale > 0) {
            bead.y += bead.vy * dt * speedScale;
            bead.x += Math.sin(now * 0.0005 + bead.phase) * 0.000004 * dt * speedScale;
            if (bead.y > 1.05) {
              bead.y = -0.05;
              bead.x = Math.random();
            }
          }
          const bx = bead.x * width;
          const by = bead.y * height;
          const beadRgb = bead.phase > 3.1 ? accentRgb : basePalette[1];
          const beadAlpha = (isLight ? 0.14 : 0.24) * (bead.alpha / 0.26);
          const grad = ctx.createRadialGradient(bx, by, 0, bx, by, bead.r * 2.2);
          grad.addColorStop(0, `rgba(${beadRgb}, ${beadAlpha.toFixed(3)})`);
          grad.addColorStop(0.55, `rgba(${beadRgb}, ${(beadAlpha * 0.45).toFixed(3)})`);
          grad.addColorStop(1, `rgba(${beadRgb}, 0)`);
          ctx.beginPath();
          ctx.arc(bx, by, bead.r * 2.2, 0, Math.PI * 2);
          ctx.fillStyle = grad;
          ctx.fill();
        }

        // Falling diagonal rain streaks
        ctx.lineCap = 'round';
        for (const drop of rainDrops) {
          if (speedScale > 0) {
            drop.y += drop.speed * dt * speedScale;
            drop.x += drop.speed * slant * dt * speedScale;
            if (drop.y > 1.08) {
              drop.y = -0.08;
              drop.x = Math.random() * 1.15;
            }
            if (drop.x < -0.1) drop.x = 1.1;
          }
          const x1 = drop.x * width;
          const y1 = drop.y * height;
          const x2 = x1 - drop.len * slant;
          const y2 = y1 - drop.len;
          const rgb = drop.depth > 0.82 ? accentRgb : streakColor;
          const alpha = drop.alpha * (isLight ? 0.65 : 0.9);

          const grad = ctx.createLinearGradient(x1, y1, x2, y2);
          grad.addColorStop(0, `rgba(${rgb}, ${alpha.toFixed(3)})`);
          grad.addColorStop(1, `rgba(${rgb}, 0)`);

          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.strokeStyle = grad;
          ctx.lineWidth = 0.75 + drop.depth * 0.55;
          ctx.stroke();
        }
        return;
      }

      if (currentEffect === 'wave') {
        const waveSpeed = isStatic ? 0 : playing ? 1 : 0.22;
        elapsedWave += dt * 0.0011 * waveSpeed;
        const t = elapsedWave;
        const ampScale = isStatic ? 0.45 : playing ? 1 : 0.42;

        const ribbons = [
          { yRatio: 0.64, amp: 14, freq: 1.8, phase: 0, rgb: accentRgb, alpha: isLight ? 0.22 : 0.34, width: 1.6 },
          { yRatio: 0.71, amp: 11, freq: 2.3, phase: 1.7, rgb: basePalette[1], alpha: isLight ? 0.16 : 0.26, width: 1.35 },
          { yRatio: 0.78, amp: 15, freq: 1.4, phase: 3.1, rgb: basePalette[3], alpha: isLight ? 0.15 : 0.24, width: 1.2 },
          { yRatio: 0.85, amp: 9, freq: 2.8, phase: 4.5, rgb: accentRgb, alpha: isLight ? 0.12 : 0.18, width: 1.0 },
        ];

        const step = Math.max(6, Math.round(width / 48));
        for (const r of ribbons) {
          const baseY = height * r.yRatio;
          const amp = Math.min(r.amp, height * 0.12) * ampScale;

          // Subtle gradient fill beneath the wave ribbon
          ctx.beginPath();
          for (let x = 0; x <= width + step; x += step) {
            const nx = x / Math.max(1, width);
            const y =
              baseY +
              Math.sin(nx * Math.PI * 2 * r.freq + t + r.phase) * amp +
              Math.cos(nx * Math.PI * 3.1 - t * 0.7 + r.phase) * (amp * 0.35);
            if (x === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }

          const strokeGrad = ctx.createLinearGradient(0, baseY, width, baseY);
          strokeGrad.addColorStop(0, `rgba(${r.rgb}, 0)`);
          strokeGrad.addColorStop(0.2, `rgba(${r.rgb}, ${r.alpha.toFixed(3)})`);
          strokeGrad.addColorStop(0.8, `rgba(${r.rgb}, ${r.alpha.toFixed(3)})`);
          strokeGrad.addColorStop(1, `rgba(${r.rgb}, 0)`);

          ctx.strokeStyle = strokeGrad;
          ctx.lineWidth = r.width;
          ctx.stroke();

          ctx.lineTo(width, height);
          ctx.lineTo(0, height);
          ctx.closePath();
          const fillGrad = ctx.createLinearGradient(0, baseY - amp, 0, height);
          fillGrad.addColorStop(0, `rgba(${r.rgb}, ${(r.alpha * 0.24).toFixed(3)})`);
          fillGrad.addColorStop(1, `rgba(${r.rgb}, 0)`);
          ctx.fillStyle = fillGrad;
          ctx.fill();
        }
        return;
      }

      if (currentEffect === 'nebula') {
        const motion = isStatic ? 0 : playing ? 1 : 0.25;
        elapsedNebula += dt * motion;
        const maxDim = Math.max(width, height);

        for (const cloud of nebulaClouds) {
          const t = elapsedNebula;
          const x = (cloud.cx + Math.sin(t * cloud.speedX + cloud.phase) * cloud.rx) * width;
          const y = (cloud.cy + Math.cos(t * cloud.speedY + cloud.phase) * cloud.ry) * height;
          const breathe = isStatic ? 1 : 0.92 + 0.08 * Math.sin(t * 0.0006 + cloud.phase);
          const radius = maxDim * cloud.radiusScale * breathe;
          const rgb = pickColor(cloud.colorIndex, basePalette, accentRgb);
          const peakAlpha = isLight ? 0.14 : 0.22;

          const grad = ctx.createRadialGradient(x, y, 0, x, y, radius);
          grad.addColorStop(0, `rgba(${rgb}, ${peakAlpha.toFixed(3)})`);
          grad.addColorStop(0.5, `rgba(${rgb}, ${(peakAlpha * 0.38).toFixed(3)})`);
          grad.addColorStop(1, `rgba(${rgb}, 0)`);

          ctx.beginPath();
          ctx.arc(x, y, radius, 0, Math.PI * 2);
          ctx.fillStyle = grad;
          ctx.fill();
        }

        // Sparse twinkling starlight inside the nebula
        const starAlphaBase = isLight ? 0.22 : 0.48;
        for (const star of nebulaStars) {
          const twinkle = isStatic
            ? 0.7
            : 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(now * star.speed * 0.75 + star.phase));
          const px = star.x * width;
          const py = star.y * height;
          ctx.beginPath();
          ctx.arc(px, py, star.r * 0.75, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${basePalette[0]}, ${(starAlphaBase * twinkle).toFixed(3)})`;
          ctx.fill();
        }
        return;
      }

      if (currentEffect === 'orbit') {
        const speedScale = isStatic ? 0 : playing ? 1 : 0.2;
        const cx = width * 0.5;
        const cy = height * 0.52;
        const minDim = Math.min(width, height);
        const maxDim = Math.max(width, height);
        const baseRadiusX = maxDim * 0.52;
        const baseRadiusY = minDim * 0.52;

        // Subtle center orb glow
        const coreGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, minDim * 0.45);
        coreGrad.addColorStop(0, `rgba(${accentRgb}, ${(isLight ? 0.08 : 0.14).toFixed(3)})`);
        coreGrad.addColorStop(1, `rgba(${accentRgb}, 0)`);
        ctx.beginPath();
        ctx.arc(cx, cy, minDim * 0.45, 0, Math.PI * 2);
        ctx.fillStyle = coreGrad;
        ctx.fill();

        for (const ring of orbitRings) {
          if (speedScale > 0) {
            ring.tilt += ring.speed * dt * speedScale;
            ring.satAngle += ring.satSpeed * dt * speedScale;
          }

          const rx = baseRadiusX * ring.rxScale * 1.45;
          const ry = baseRadiusY * ring.ryScale * 1.65;
          const rgb = pickColor(ring.colorIndex, basePalette, accentRgb);
          const ringAlpha = isLight ? 0.16 : 0.24;

          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(ring.tilt);

          ctx.beginPath();
          ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(${rgb}, ${ringAlpha.toFixed(3)})`;
          ctx.lineWidth = 1;
          ctx.stroke();

          // Orbiting satellite trail & glowing dot
          const trailSteps = 10;
          const dir = ring.satSpeed >= 0 ? 1 : -1;
          for (let i = trailSteps; i >= 1; i--) {
            const a = ring.satAngle - dir * i * 0.045;
            const tx = Math.cos(a) * rx;
            const ty = Math.sin(a) * ry;
            const tailAlpha = (1 - i / (trailSteps + 1)) * (isLight ? 0.28 : 0.48);
            ctx.beginPath();
            ctx.arc(tx, ty, 1.3, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(${rgb}, ${tailAlpha.toFixed(3)})`;
            ctx.fill();
          }

          const sx = Math.cos(ring.satAngle) * rx;
          const sy = Math.sin(ring.satAngle) * ry;
          ctx.beginPath();
          ctx.arc(sx, sy, 4.4, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${rgb}, ${(isLight ? 0.18 : 0.28).toFixed(3)})`;
          ctx.fill();

          ctx.beginPath();
          ctx.arc(sx, sy, 1.9, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${isLight ? rgb : '255, 255, 255'}, ${(isLight ? 0.78 : 0.92).toFixed(3)})`;
          ctx.fill();

          ctx.restore();
        }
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
        renderFrame(performance.now(), 0, true);
      }
    };

    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);

    const draw = (now: number) => {
      rafId = 0;
      const dt = Math.min(64, Math.max(0, now - lastTime));
      lastTime = now;

      renderFrame(now, dt, false);

      if (!document.hidden && !reducedMotionQuery.matches) {
        rafId = window.requestAnimationFrame(draw);
      }
    };

    const startLoop = () => {
      if (reducedMotionQuery.matches) {
        if (rafId !== 0) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
        renderFrame(performance.now(), 0, true);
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

    renderStaticRef.current = () => {
      if (reducedMotionQuery.matches) {
        renderFrame(performance.now(), 0, true);
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    reducedMotionQuery.addEventListener('change', handleReducedMotionChange);
    startLoop();

    return () => {
      renderStaticRef.current = null;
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
