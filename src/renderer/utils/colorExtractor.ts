export interface AccentPalette {
  accent: string;
  accentHover: string;
  accentLight: string;
  accentGlow: string;
}

const DEFAULT_PALETTE: AccentPalette = {
  accent: '#1db954',
  accentHover: '#1ed760',
  accentLight: '#159944',
  accentGlow: 'rgba(29, 185, 84, 0.55)',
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
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let rn = 0;
  let gn = 0;
  let bn = 0;
  if (h < 60) [rn, gn, bn] = [c, x, 0];
  else if (h < 120) [rn, gn, bn] = [x, c, 0];
  else if (h < 180) [rn, gn, bn] = [0, c, x];
  else if (h < 240) [rn, gn, bn] = [0, x, c];
  else if (h < 300) [rn, gn, bn] = [x, 0, c];
  else [rn, gn, bn] = [c, 0, x];

  const toHex = (v: number) =>
    Math.round((v + m) * 255)
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(rn)}${toHex(gn)}${toHex(bn)}`;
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

    const size = 24;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return DEFAULT_PALETTE;

    ctx.drawImage(img, 0, 0, size, size);
    const { data } = ctx.getImageData(0, 0, size, size);

    let bestScore = -1;
    let bestH = 141;
    let bestS = 0.73;

    for (let i = 0; i < data.length; i += 4) {
      const a = data[i + 3];
      if (a < 180) continue;
      const [h, s, l] = rgbToHsl(data[i], data[i + 1], data[i + 2]);
      if (l < 0.16 || l > 0.86 || s < 0.22) continue;

      const lightnessWeight = 1 - Math.abs(l - 0.52) * 1.4;
      const score = s * 1.6 + lightnessWeight;
      if (score > bestScore) {
        bestScore = score;
        bestH = h;
        bestS = s;
      }
    }

    if (bestScore < 0) {
      paletteCache.set(imageUrl, DEFAULT_PALETTE);
      return DEFAULT_PALETTE;
    }

    const clampedS = Math.min(0.82, Math.max(0.48, bestS));
    const palette: AccentPalette = {
      accent: hslToHex(bestH, clampedS, 0.56),
      accentHover: hslToHex(bestH, clampedS, 0.64),
      accentLight: hslToHex(bestH, clampedS, 0.42),
      accentGlow: `hsla(${Math.round(bestH)}, ${Math.round(clampedS * 100)}%, 56%, 0.55)`,
    };

    paletteCache.set(imageUrl, palette);
    return palette;
  } catch {
    return DEFAULT_PALETTE;
  }
}
