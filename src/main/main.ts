import { app, BrowserWindow, ipcMain, screen, shell, type Rectangle } from 'electron';
import path from 'node:path';
import { SPOTIFY_REDIRECT_URI, WINDOW_SIZES } from '../shared/constants';
import type { AppSettings, AuthStatus, ViewMode } from '../shared/types';
import {
  getValidAccessToken,
  isAuthenticated,
  logoutSpotify,
  startSpotifyLogin,
} from './spotifyAuth';
import { loadSettings, saveSettings } from './store';

const isDev = process.argv.includes('--dev');

let mainWindow: BrowserWindow | null = null;
let settings: AppSettings = {
  clientId: '',
  alwaysOnTop: true,
  viewMode: 'normal',
};
let isSettingsOpen = false;
let moveSaveTimer: NodeJS.Timeout | null = null;

function getTargetWindowSize(): { width: number; height: number } {
  if (isSettingsOpen) {
    return WINDOW_SIZES.settings;
  }
  return WINDOW_SIZES[settings.viewMode];
}

function getTargetCornerRadius(): number {
  if (isSettingsOpen) {
    return 16;
  }
  return settings.viewMode === 'mini' ? 14 : 16;
}

function buildRoundedShape(width: number, height: number, radius: number): Rectangle[] {
  const r = Math.min(radius, Math.floor(width / 2), Math.floor(height / 2));
  const rects: Rectangle[] = [];

  for (let i = 0; i < r; i++) {
    const dy = r - (i + 0.5);
    const dx = Math.floor(r - Math.sqrt(Math.max(0, r * r - dy * dy)));
    const rowWidth = width - dx * 2;
    if (rowWidth > 0) {
      rects.push({ x: dx, y: i, width: rowWidth, height: 1 });
      rects.push({ x: dx, y: height - 1 - i, width: rowWidth, height: 1 });
    }
  }

  const middleHeight = height - r * 2;
  if (middleHeight > 0) {
    rects.push({ x: 0, y: r, width, height: middleHeight });
  }

  return rects;
}

function applyWindowShape(width: number, height: number): void {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (process.platform === 'win32' || process.platform === 'linux') {
    mainWindow.setShape(buildRoundedShape(width, height, getTargetCornerRadius()));
  }
}

function applyWindowSize(): void {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const { width, height } = getTargetWindowSize();
  const [x, y] = mainWindow.getPosition();
  mainWindow.setMinimumSize(width, height);
  mainWindow.setMaximumSize(width, height);
  mainWindow.setBounds({ x, y, width, height }, false);
  applyWindowShape(width, height);
}

function isPositionVisible(x: number, y: number, width: number, height: number): boolean {
  const displays = screen.getAllDisplays();
  return displays.some(({ workArea }) => {
    const overlapX = Math.max(0, Math.min(x + width, workArea.x + workArea.width) - Math.max(x, workArea.x));
    const overlapY = Math.max(0, Math.min(y + height, workArea.y + workArea.height) - Math.max(y, workArea.y));
    return overlapX >= 60 && overlapY >= 40;
  });
}

function getAuthStatus(): AuthStatus {
  return {
    authenticated: isAuthenticated(),
    hasClientId: Boolean(settings.clientId.trim()),
    redirectUri: SPOTIFY_REDIRECT_URI,
  };
}

function createWindow(): void {
  settings = loadSettings();
  isSettingsOpen = !isAuthenticated();
  const initialSize = getTargetWindowSize();

  const validPosition =
    settings.windowPosition &&
    isPositionVisible(
      settings.windowPosition.x,
      settings.windowPosition.y,
      initialSize.width,
      initialSize.height
    )
      ? settings.windowPosition
      : undefined;

  mainWindow = new BrowserWindow({
    width: initialSize.width,
    height: initialSize.height,
    minWidth: initialSize.width,
    minHeight: initialSize.height,
    maxWidth: initialSize.width,
    maxHeight: initialSize.height,
    x: validPosition?.x,
    y: validPosition?.y,
    frame: false,
    thickFrame: false,
    roundedCorners: false,
    transparent: true,
    resizable: false,
    maximizable: false,
    fullscreenable: false,
    alwaysOnTop: settings.alwaysOnTop,
    hasShadow: false,
    skipTaskbar: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  applyWindowShape(initialSize.width, initialSize.height);

  if (settings.alwaysOnTop) {
    mainWindow.setAlwaysOnTop(true, 'floating');
  }

  mainWindow.on('move', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (moveSaveTimer) clearTimeout(moveSaveTimer);
    moveSaveTimer = setTimeout(() => {
      if (!mainWindow || mainWindow.isDestroyed()) return;
      const [x, y] = mainWindow.getPosition();
      settings = { ...settings, windowPosition: { x, y } };
      saveSettings(settings);
    }, 300);
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  if (isDev) {
    void mainWindow.loadURL('http://127.0.0.1:5173');
  } else {
    void mainWindow.loadFile(path.join(app.getAppPath(), 'dist', 'renderer', 'index.html'));
  }
}

function registerIpcHandlers(): void {
  ipcMain.handle('settings:get', () => settings);

  ipcMain.handle('settings:setClientId', (_event, clientId: string) => {
    settings = { ...settings, clientId: clientId.trim() };
    saveSettings(settings);
    return settings;
  });

  ipcMain.handle('window:setAlwaysOnTop', (_event, value: boolean) => {
    settings = { ...settings, alwaysOnTop: Boolean(value) };
    saveSettings(settings);
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.setAlwaysOnTop(settings.alwaysOnTop, 'floating');
    }
    return settings.alwaysOnTop;
  });

  ipcMain.handle('window:setViewMode', (_event, mode: ViewMode) => {
    settings = { ...settings, viewMode: mode === 'mini' ? 'mini' : 'normal' };
    saveSettings(settings);
    applyWindowSize();
    return settings.viewMode;
  });

  ipcMain.handle('window:setSettingsOpen', (_event, open: boolean) => {
    isSettingsOpen = Boolean(open);
    applyWindowSize();
  });

  ipcMain.handle('window:minimize', () => {
    mainWindow?.minimize();
  });

  ipcMain.handle('window:close', () => {
    mainWindow?.close();
  });

  ipcMain.handle('auth:status', () => getAuthStatus());

  ipcMain.handle('auth:login', async () => {
    await startSpotifyLogin(settings.clientId);
    return getAuthStatus();
  });

  ipcMain.handle('auth:logout', () => {
    logoutSpotify();
    return getAuthStatus();
  });

  ipcMain.handle('auth:getAccessToken', async () => {
    return getValidAccessToken(settings.clientId);
  });

  ipcMain.handle('shell:openExternal', async (_event, url: string) => {
    if (url.startsWith('https://')) {
      await shell.openExternal(url);
    }
  });
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    registerIpcHandlers();
    createWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
      }
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
