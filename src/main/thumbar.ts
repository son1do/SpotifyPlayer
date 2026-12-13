import { BrowserWindow, nativeImage, nativeTheme, type NativeImage, type ThumbarButton } from 'electron';
import zlib from 'node:zlib';
import type { ThumbarCommand, ThumbarState } from '../shared/types';

type IconKind = 'previous' | 'play' | 'pause' | 'next';

const ICON_SIZE = 32;
const SUPERSAMPLE = 2;

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makePngChunk(type: string, data: Buffer): Buffer {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodeRgbaPng(width: number, height: number, rgba: Uint8Array): Buffer {
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter type 0 (None)
    raw.set(rgba.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    signature,
    makePngChunk('IHDR', ihdr),
    makePngChunk('IDAT', zlib.deflateSync(raw)),
    makePngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function inTriangle(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  x3: number,
  y3: number
): boolean {
  const d1 = (px - x2) * (y1 - y2) - (x1 - x2) * (py - y2);
  const d2 = (px - x3) * (y2 - y3) - (x2 - x3) * (py - y3);
  const d3 = (px - x1) * (y3 - y1) - (x3 - x1) * (py - y1);
  const hasNeg = d1 < 0 || d2 < 0 || d3 < 0;
  const hasPos = d1 > 0 || d2 > 0 || d3 > 0;
  return !(hasNeg && hasPos);
}

function inRect(px: number, py: number, x: number, y: number, w: number, h: number): boolean {
  return px >= x && px <= x + w && py >= y && py <= y + h;
}

function isPixelFilled(kind: IconKind, nx: number, ny: number): boolean {
  // Normalized coordinates in [0, 1]
  switch (kind) {
    case 'play':
      return inTriangle(nx, ny, 0.28, 0.16, 0.28, 0.84, 0.84, 0.5);
    case 'pause':
      return inRect(nx, ny, 0.24, 0.18, 0.18, 0.64) || inRect(nx, ny, 0.58, 0.18, 0.18, 0.64);
    case 'previous':
      return (
        inRect(nx, ny, 0.18, 0.2, 0.12, 0.6) ||
        inTriangle(nx, ny, 0.8, 0.2, 0.8, 0.8, 0.34, 0.5)
      );
    case 'next':
      return (
        inTriangle(nx, ny, 0.2, 0.2, 0.2, 0.8, 0.66, 0.5) ||
        inRect(nx, ny, 0.7, 0.2, 0.12, 0.6)
      );
  }
}

function renderIcon(kind: IconKind, isDark: boolean): NativeImage {
  const rgba = new Uint8Array(ICON_SIZE * ICON_SIZE * 4);
  const samples = SUPERSAMPLE * SUPERSAMPLE;
  const r = isDark ? 248 : 28;
  const g = isDark ? 248 : 30;
  const b = isDark ? 250 : 36;

  for (let y = 0; y < ICON_SIZE; y++) {
    for (let x = 0; x < ICON_SIZE; x++) {
      let hits = 0;
      for (let sy = 0; sy < SUPERSAMPLE; sy++) {
        for (let sx = 0; sx < SUPERSAMPLE; sx++) {
          const nx = (x + (sx + 0.5) / SUPERSAMPLE) / ICON_SIZE;
          const ny = (y + (sy + 0.5) / SUPERSAMPLE) / ICON_SIZE;
          if (isPixelFilled(kind, nx, ny)) {
            hits += 1;
          }
        }
      }

      if (hits > 0) {
        const idx = (y * ICON_SIZE + x) * 4;
        rgba[idx] = r;
        rgba[idx + 1] = g;
        rgba[idx + 2] = b;
        rgba[idx + 3] = Math.round((hits / samples) * 255);
      }
    }
  }

  return nativeImage.createFromBuffer(encodeRgbaPng(ICON_SIZE, ICON_SIZE, rgba));
}

const cachedIcons: Partial<Record<'dark' | 'light', Record<IconKind, NativeImage>>> = {};

function getIcons(isDark: boolean): Record<IconKind, NativeImage> {
  const key = isDark ? 'dark' : 'light';
  if (!cachedIcons[key]) {
    cachedIcons[key] = {
      previous: renderIcon('previous', isDark),
      play: renderIcon('play', isDark),
      pause: renderIcon('pause', isDark),
      next: renderIcon('next', isDark),
    };
  }
  return cachedIcons[key]!;
}

export function applyThumbarButtons(
  win: BrowserWindow | null,
  state: ThumbarState,
  onCommand: (command: ThumbarCommand) => void
): void {
  if (process.platform !== 'win32' || !win || win.isDestroyed()) {
    return;
  }

  const icons = getIcons(nativeTheme.shouldUseDarkColors);
  const controlFlags: ThumbarButton['flags'] = state.canControl ? [] : ['disabled'];
  const skipFlags: ThumbarButton['flags'] = state.canSkip ? [] : ['disabled'];

  const buttons: ThumbarButton[] = [
    {
      tooltip: '前の曲',
      icon: icons.previous,
      flags: skipFlags,
      click: () => onCommand('previous'),
    },
    {
      tooltip: state.isPlaying ? '一時停止' : '再生',
      icon: state.isPlaying ? icons.pause : icons.play,
      flags: controlFlags,
      click: () => onCommand('togglePlay'),
    },
    {
      tooltip: '次の曲',
      icon: icons.next,
      flags: skipFlags,
      click: () => onCommand('next'),
    },
  ];

  win.setThumbarButtons(buttons);
}
