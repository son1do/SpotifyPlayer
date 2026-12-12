export interface AccentPalette {
  accent: string;
  accentHover: string;
  accentLight: string;
  accentGlow: string;
  mesh1: string;
  mesh2: string;
  mesh3: string;
  vibrantBg: string;
  vibrantBg2: string;
}

const DEFAULT_PALETTE: AccentPalette = {
  accent: '#1db954',
  accentHover: '#1ed760',
  accentLight: '#159944',
  accentGlow: 'rgba(29, 185, 84, 0.55)',
  mesh1: 'rgba(29, 185, 84, 0.42)',
  mesh2: 'rgba(16, 185, 129, 0.3)',
  mesh3: 'rgba(59, 130, 246, 0.24)',
  vibrantBg: '#123824',
  vibrantBg2: '#091b14',
};

const paletteCache = new Map<string, AccentPalette>();

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return [h * 60, s, l];
}

function hslToHex(h: number, s: number, l: number): string {
  const nh = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((nh / 60) % 2) - 1));
  const m = l - c / 2;
  let rn = 0;
  let gn = 0;
  let bn = 0;
  if (nh < 60) [rn, gn, bn] = [c, x, 0];
  else if (nh < 120) [rn, gn, bn] = [x, c, 0];
  else if (nh < 180) [rn, gn, bn] = [0, c, x];
  else if (nh < 240) [rn, gn, bn] = [0, x, c];
  else if (nh < 300) [rn, gn, bn] = [x, 0, c];
  else [rn, gn, bn] = [c, 0, x];

  const toHex = (v: number) =>
    Math.round((v + m) * 255)
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(rn)}${toHex(gn)}${toHex(bn)}`;
}

interface HueBucket {
  score: number;
  hSum: number;
  sSum: number;
  count: number;
}

export async function extractAccentPalette(imageUrl: string | null): Promise<AccentPalette> {
  if (!imageUrl) return DEFAULT_PALETTE;
  const cached = paletteCache.get(imageUrl);
  if (cached) return cached;

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.crossOrigin = 'anonymous';
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image load failed'));
      el.src = imageUrl;
    });

    const size = 28;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return DEFAULT_PALETTE;

    ctx.drawImage(img, 0, 0, size, size);
    const { data } = ctx.getImageData(0, 0, size, size);

    const buckets: HueBucket[] = Array.from({ length: 12 }, () => ({
      score: 0,
      hSum: 0,
      sSum: 0,
      count: 0,
    }));

    for (let i = 0; i < data.length; i += 4) {
      const a = data[i + 3];
      if (a < 180) continue;
      const [h, s, l] = rgbToHsl(data[i], data[i + 1], data[i + 2]);
      if (l < 0.14 || l > 0.88 || s < 0.2) continue;

      const idx = Math.floor((((h % 360) + 360) % 360) / 30) % 12;
      const lightnessWeight = 1 - Math.abs(l - 0.5) * 1.3;
      const weight = s * 1.7 + Math.max(0.1, lightnessWeight);
      buckets[idx].score += weight;
      buckets[idx].hSum += h * weight;
      buckets[idx].sSum += s * weight;
      buckets[idx].count += 1;
    }

    const ranked = buckets
      .filter((b) => b.count > 0 && b.score > 0)
      .map((b) => ({
        h: b.hSum / b.score,
        s: b.sSum / b.score,
        score: b.score,
      }))
      .sort((a, b) => b.score - a.score);

    if (ranked.length === 0) {
      paletteCache.set(imageUrl, DEFAULT_PALETTE);
      return DEFAULT_PALETTE;
    }

    const primary = ranked[0];
    const secondary =
      ranked.find((c) => {
        const diff = Math.abs(c.h - primary.h);
        return Math.min(diff, 360 - diff) >= 35;
      }) || { h: (primary.h + 45) % 360, s: Math.max(0.45, primary.s * 0.85) };

    const tertiary =
      ranked.find((c) => {
        const d1 = Math.abs(c.h - primary.h);
        const d2 = Math.abs(c.h - secondary.h);
        return Math.min(d1, 360 - d1) >= 35 && Math.min(d2, 360 - d2) >= 35;
      }) || { h: (primary.h + 150) % 360, s: Math.max(0.4, primary.s * 0.75) };

    const s1 = Math.min(0.84, Math.max(0.48, primary.s));
    const s2 = Math.min(0.8, Math.max(0.42, secondary.s));
    const s3 = Math.min(0.75, Math.max(0.38, tertiary.s));

    const palette: AccentPalette = {
      accent: hslToHex(primary.h, s1, 0.57),
      accentHover: hslToHex(primary.h, s1, 0.65),
      accentLight: hslToHex(primary.h, s1, 0.42),
      accentGlow: `hsla(${Math.round(primary.h)}, ${Math.round(s1 * 100)}%, 57%, 0.58)`,
      mesh1: `hsla(${Math.round(primary.h)}, ${Math.round(s1 * 100)}%, 52%, 0.48)`,
      mesh2: `hsla(${Math.round(secondary.h)}, ${Math.round(s2 * 100)}%, 50%, 0.36)`,
      mesh3: `hsla(${Math.round(tertiary.h)}, ${Math.round(s3 * 100)}%, 48%, 0.28)`,
      vibrantBg: hslToHex(primary.h, Math.min(0.66, s1 * 0.82), 0.24),
      vibrantBg2: hslToHex(secondary.h, Math.min(0.62, s2 * 0.75), 0.14),
    };

    paletteCache.set(imageUrl, palette);
    return palette;
  } catch {
    return DEFAULT_PALETTE;
  }
}
