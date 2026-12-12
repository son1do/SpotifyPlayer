import { app, BrowserWindow, ipcMain, screen, shell } from 'electron';
import path from 'node:path';
import { SPOTIFY_REDIRECT_URI, WINDOW_SIZES } from '../shared/constants';
import type { AppSettings, AuthStatus, ThemeMode, UiScale, ViewMode } from '../shared/types';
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
  theme: 'dark',
  uiScale: 1,
  showLyrics: true,
};
let isSettingsOpen = false;
let isOverlayOpen = false;
let moveSaveTimer: NodeJS.Timeout | null = null;

function getTargetWindowSize(): { width: number; height: number } {
  const base = isSettingsOpen
    ? WINDOW_SIZES.settings
    : settings.viewMode === 'normal' && isOverlayOpen
      ? WINDOW_SIZES.overlay
      : settings.viewMode === 'normal' && settings.showLyrics
        ? WINDOW_SIZES.normalLyrics
        : WINDOW_SIZES[settings.viewMode];

  const scale = settings.uiScale || 1;
  return {
    width: Math.round(base.width * scale),
    height: Math.round(base.height * scale),
  };
}

function applyWindowSize(): void {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const { width, height } = getTargetWindowSize();
  const [x, y] = mainWindow.getPosition();
  mainWindow.webContents.setZoomFactor(settings.uiScale || 1);
  mainWindow.setMinimumSize(0, 0);
  mainWindow.setMaximumSize(9999, 9999);
  mainWindow.setBounds({ x, y, width, height }, false);
  mainWindow.setMinimumSize(width, height);
  mainWindow.setMaximumSize(width, height);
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
    icon: path.join(app.getAppPath(), 'build', 'icon.png'),
    frame: false,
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

  if (settings.alwaysOnTop) {
    mainWindow.setAlwaysOnTop(true, 'floating');
  }

  mainWindow.webContents.on('did-finish-load', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.setZoomFactor(settings.uiScale || 1);
    }
  });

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
    settings = {
      ...settings,
      viewMode: mode === 'mini' || mode === 'cover' ? mode : 'normal',
    };
    isOverlayOpen = false;
    saveSettings(settings);
    applyWindowSize();
    return settings.viewMode;
  });

  ipcMain.handle('settings:setTheme', (_event, theme: ThemeMode) => {
    settings = {
      ...settings,
      theme:
        theme === 'light' || theme === 'amoled' || theme === 'vibrant' ? theme : 'dark',
    };
    saveSettings(settings);
    return settings.theme;
  });

  ipcMain.handle('settings:setUiScale', (_event, scale: UiScale) => {
    settings = {
      ...settings,
      uiScale: scale === 0.9 || scale === 1.15 ? scale : 1,
    };
    saveSettings(settings);
    applyWindowSize();
    return settings.uiScale;
  });

  ipcMain.handle('settings:setShowLyrics', (_event, show: boolean) => {
    settings = { ...settings, showLyrics: Boolean(show) };
    saveSettings(settings);
    applyWindowSize();
    return settings.showLyrics;
  });

  ipcMain.handle('window:setSettingsOpen', (_event, open: boolean) => {
    isSettingsOpen = Boolean(open);
    if (isSettingsOpen) {
      isOverlayOpen = false;
    }
    applyWindowSize();
  });

  ipcMain.handle('window:setOverlayOpen', (_event, open: boolean) => {
    isOverlayOpen = Boolean(open);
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
