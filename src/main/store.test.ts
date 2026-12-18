// @vitest-environment node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AppSettings } from '../shared/types';

let tempUserDataDir = '';

vi.mock('electron', () => ({
  app: {
    getPath: vi.fn(() => tempUserDataDir),
    getAppPath: vi.fn(() => tempUserDataDir),
  },
  safeStorage: {
    isEncryptionAvailable: vi.fn(() => false),
    encryptString: vi.fn((val: string) => Buffer.from(val, 'utf8')),
    decryptString: vi.fn((buf: Buffer) => buf.toString('utf8')),
  },
}));

import { loadSettings, saveSettings } from './store';

describe('main/store settings persistence', () => {
  beforeEach(() => {
    tempUserDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'spotify-mini-player-test-'));
  });

  afterEach(() => {
    if (tempUserDataDir && fs.existsSync(tempUserDataDir)) {
      fs.rmSync(tempUserDataDir, { recursive: true, force: true });
    }
  });

  it('returns default settings when settings.json does not exist', () => {
    const loaded = loadSettings();
    expect(loaded).toEqual({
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
    });
  });

  it('round-trips saved settings including new background effects and startup mode', () => {
    const custom: AppSettings = {
      clientId: 'abc123',
      alwaysOnTop: false,
      viewMode: 'expanded',
      startupViewMode: 'mini',
      theme: 'vibrant',
      backgroundEffect: 'rain',
      uiScale: 1.15,
      showLyrics: false,
      enableWebPlayback: true,
      autoSwitchWebPlayback: false,
      volumePercent: 72,
      windowPosition: { x: 120, y: 240 },
    };

    saveSettings(custom);
    expect(loadSettings()).toEqual(custom);
  });

  it('clamps out-of-range volume and sanitizes invalid enum values', () => {
    const settingsFile = path.join(tempUserDataDir, 'settings.json');
    fs.writeFileSync(
      settingsFile,
      JSON.stringify({
        clientId: '  trimmed-id  ',
        viewMode: 'invalid-mode',
        startupViewMode: 'unknown',
        theme: 'neon',
        backgroundEffect: 'matrix',
        uiScale: 2,
        volumePercent: 180.7,
      }),
      'utf8'
    );

    const loaded = loadSettings();
    expect(loaded.clientId).toBe('trimmed-id');
    expect(loaded.viewMode).toBe('normal');
    expect(loaded.startupViewMode).toBe('last');
    expect(loaded.theme).toBe('dark');
    expect(loaded.backgroundEffect).toBe('aurora');
    expect(loaded.uiScale).toBe(1);
    expect(loaded.volumePercent).toBe(100);
  });

  it('falls back to defaults when settings.json contains malformed JSON', () => {
    fs.writeFileSync(path.join(tempUserDataDir, 'settings.json'), '{not-valid-json', 'utf8');
    const loaded = loadSettings();
    expect(loaded.theme).toBe('dark');
    expect(loaded.volumePercent).toBe(50);
  });

  it('handles non-string clientId without discarding other valid settings', () => {
    const settingsFile = path.join(tempUserDataDir, 'settings.json');
    fs.writeFileSync(
      settingsFile,
      JSON.stringify({
        clientId: 12345,
        theme: 'light',
        volumePercent: 64,
        windowPosition: { x: 100.4, y: 200.6 },
      }),
      'utf8'
    );
    const loaded = loadSettings();
    expect(loaded.clientId).toBe('');
    expect(loaded.theme).toBe('light');
    expect(loaded.volumePercent).toBe(64);
    expect(loaded.windowPosition).toEqual({ x: 100, y: 201 });
  });
});
