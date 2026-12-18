import { app, safeStorage } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import type { AppSettings } from '../shared/types';

export interface StoredTokens {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
}

const DEFAULT_SETTINGS: AppSettings = {
  clientId: '',
  alwaysOnTop: true,
  viewMode: 'normal',
  startupViewMode: 'last',
  theme: 'dark',
  backgroundEffect: 'aurora',
  uiScale: 1,
  showLyrics: true,
  enableWebPlayback: false,
  autoSwitchWebPlayback: true,
  volumePercent: 50,
};

function getSettingsPath(): string {
  return path.join(app.getPath('userData'), 'settings.json');
}

function getTokensPath(): string {
  return path.join(app.getPath('userData'), 'tokens.json');
}

function readEnvClientId(): string {
  if (process.env.SPOTIFY_CLIENT_ID?.trim()) {
    return process.env.SPOTIFY_CLIENT_ID.trim();
  }
  try {
    const envPath = path.join(app.getAppPath(), '.env');
    if (!fs.existsSync(envPath)) return '';
    const content = fs.readFileSync(envPath, 'utf8');
    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eqIndex = line.indexOf('=');
      if (eqIndex <= 0) continue;
      const key = line.slice(0, eqIndex).trim();
      if (key === 'SPOTIFY_CLIENT_ID') {
        return line.slice(eqIndex + 1).trim().replace(/^["']|["']$/g, '');
      }
    }
  } catch {
    // Ignore unreadable .env
  }
  return '';
}

export function loadSettings(): AppSettings {
  try {
    const filePath = getSettingsPath();
    if (fs.existsSync(filePath)) {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8')) as Partial<AppSettings>;
      const envClientId = readEnvClientId();
      const savedClientId = typeof parsed.clientId === 'string' ? parsed.clientId.trim() : '';
      return {
        clientId: savedClientId || envClientId,
        alwaysOnTop: typeof parsed.alwaysOnTop === 'boolean' ? parsed.alwaysOnTop : DEFAULT_SETTINGS.alwaysOnTop,
        viewMode:
          parsed.viewMode === 'mini' ||
          parsed.viewMode === 'cover' ||
          parsed.viewMode === 'expanded'
            ? parsed.viewMode
            : 'normal',
        startupViewMode:
          parsed.startupViewMode === 'normal' ||
          parsed.startupViewMode === 'mini' ||
          parsed.startupViewMode === 'cover' ||
          parsed.startupViewMode === 'expanded'
            ? parsed.startupViewMode
            : 'last',
        theme:
          parsed.theme === 'light' || parsed.theme === 'amoled' || parsed.theme === 'vibrant'
            ? parsed.theme
            : DEFAULT_SETTINGS.theme,
        backgroundEffect:
          parsed.backgroundEffect === 'cosmic' ||
          parsed.backgroundEffect === 'rain' ||
          parsed.backgroundEffect === 'wave' ||
          parsed.backgroundEffect === 'nebula' ||
          parsed.backgroundEffect === 'orbit' ||
          parsed.backgroundEffect === 'static'
            ? parsed.backgroundEffect
            : DEFAULT_SETTINGS.backgroundEffect,
        uiScale:
          parsed.uiScale === 0.9 || parsed.uiScale === 1.15 ? parsed.uiScale : DEFAULT_SETTINGS.uiScale,
        showLyrics:
          typeof parsed.showLyrics === 'boolean'
            ? parsed.showLyrics
            : DEFAULT_SETTINGS.showLyrics,
        enableWebPlayback:
          typeof parsed.enableWebPlayback === 'boolean'
            ? parsed.enableWebPlayback
            : DEFAULT_SETTINGS.enableWebPlayback,
        autoSwitchWebPlayback:
          typeof parsed.autoSwitchWebPlayback === 'boolean'
            ? parsed.autoSwitchWebPlayback
            : DEFAULT_SETTINGS.autoSwitchWebPlayback,
        volumePercent:
          typeof parsed.volumePercent === 'number' && Number.isFinite(parsed.volumePercent)
            ? Math.max(0, Math.min(100, Math.round(parsed.volumePercent)))
            : DEFAULT_SETTINGS.volumePercent,
        windowPosition:
          parsed.windowPosition &&
          typeof parsed.windowPosition.x === 'number' &&
          Number.isFinite(parsed.windowPosition.x) &&
          typeof parsed.windowPosition.y === 'number' &&
          Number.isFinite(parsed.windowPosition.y)
            ? { x: Math.round(parsed.windowPosition.x), y: Math.round(parsed.windowPosition.y) }
            : undefined,
      };
    }
  } catch {
    // Fallback to defaults
  }

  return {
    ...DEFAULT_SETTINGS,
    clientId: readEnvClientId(),
  };
}

function writeFileAtomic(filePath: string, content: string): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tempPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tempPath, content, 'utf8');
  fs.renameSync(tempPath, filePath);
}

function isValidStoredTokens(candidate: unknown): candidate is StoredTokens {
  if (!candidate || typeof candidate !== 'object') return false;
  const record = candidate as Partial<StoredTokens>;
  return (
    typeof record.accessToken === 'string' &&
    record.accessToken.length > 0 &&
    typeof record.refreshToken === 'string' &&
    record.refreshToken.length > 0 &&
    typeof record.expiresAt === 'number' &&
    Number.isFinite(record.expiresAt)
  );
}

export function saveSettings(settings: AppSettings): void {
  const filePath = getSettingsPath();
  writeFileAtomic(filePath, JSON.stringify(settings, null, 2));
}

export function loadTokens(): StoredTokens | null {
  try {
    const filePath = getTokensPath();
    if (!fs.existsSync(filePath)) return null;
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf8')) as {
      encrypted?: boolean;
      data?: string;
      tokens?: StoredTokens;
    };

    if (raw.encrypted && typeof raw.data === 'string') {
      if (!safeStorage.isEncryptionAvailable()) return null;
      const decrypted = safeStorage.decryptString(Buffer.from(raw.data, 'base64'));
      const parsed = JSON.parse(decrypted) as unknown;
      return isValidStoredTokens(parsed) ? parsed : null;
    }

    if (raw.tokens && isValidStoredTokens(raw.tokens)) {
      return raw.tokens;
    }
  } catch {
    // Ignore corrupted token store
  }
  return null;
}

export function saveTokens(tokens: StoredTokens): void {
  const filePath = getTokensPath();

  if (safeStorage.isEncryptionAvailable()) {
    const encrypted = safeStorage.encryptString(JSON.stringify(tokens)).toString('base64');
    writeFileAtomic(filePath, JSON.stringify({ encrypted: true, data: encrypted }));
  } else {
    writeFileAtomic(filePath, JSON.stringify({ encrypted: false, tokens }));
  }
}

export function clearTokens(): void {
  try {
    const filePath = getTokensPath();
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch {
    // Ignore missing file
  }
}
