import * as electron from 'electron';
import {
  app,
  BrowserWindow,
  globalShortcut,
  ipcMain,
  nativeTheme,
  powerMonitor,
  screen,
  shell,
} from 'electron';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { SPOTIFY_REDIRECT_URI, WINDOW_SIZES } from '../shared/constants';
import type {
  AppSettings,
  AuthStatus,
  BackgroundEffect,
  ClickThroughState,
  StartupViewMode,
  ThemeMode,
  ThumbarCommand,
  ThumbarState,
  UiScale,
  UpdateInfo,
  ViewMode,
  WidevineStatus,
} from '../shared/types';
import {
  cancelSpotifyLogin,
  clearAuthError,
  getAuthHealthSnapshot,
  getValidAccessToken,
  isAuthenticated,
  logoutSpotify,
  startSpotifyLogin,
} from './spotifyAuth';
import { evaluateCredentialHealth, readVmpMeta } from './credentialHealth';
import { loadSettings, saveSettings } from './store';
import { applyThumbarButtons } from './thumbar';

const isDev = process.argv.includes('--dev');
const GITHUB_RELEASES_API = 'https://api.github.com/repos/son1do/SpotifyPlayer/releases/latest';
const GITHUB_RELEASES_PAGE = 'https://github.com/son1do/SpotifyPlayer/releases';
const CLICK_THROUGH_SHORTCUT = 'CommandOrControl+Shift+L';
const CLICK_THROUGH_SHORTCUT_LABEL = 'Ctrl+Shift+L';

let mainWindow: BrowserWindow | null = null;
let rendererServer: http.Server | null = null;
let rendererBaseUrl: string | null = null;
let widevineStatus: WidevineStatus = {
  available: false,
  ready: false,
  detail: '初期化前',
};
let settings: AppSettings = {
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
let isSettingsOpen = false;
let isOverlayOpen = false;
let isClickThrough = false;
let isProgrammaticMove = false;
let pendingResizeOnRestore = false;
let programmaticMoveTimer: NodeJS.Timeout | null = null;
let lastThumbarState: ThumbarState = { canControl: false, canSkip: false, isPlaying: false };
let moveSaveTimer: NodeJS.Timeout | null = null;
let dragAnchor: { cursorX: number; cursorY: number; winX: number; winY: number } | null = null;

function sendThumbarCommand(command: ThumbarCommand): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('thumbar:command', command);
  }
}

function compareSemver(a: string, b: string): number {
  const parse = (v: string) =>
    v
      .replace(/^v/i, '')
      .split('-')[0]
      .split('.')
      .map((n) => Number.parseInt(n, 10) || 0);
  const pa = parse(a);
  const pb = parse(b);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

async function fetchLatestReleaseInfo(): Promise<UpdateInfo> {
  const currentVersion = app.getVersion();
  const checkedAt = Date.now();
  try {
    const response = await fetch(GITHUB_RELEASES_API, {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': `SpotifyMiniPlayer/${currentVersion}`,
      },
      signal: AbortSignal.timeout(10_000),
    });

    if (response.status === 404) {
      return {
        currentVersion,
        latestVersion: null,
        hasUpdate: false,
        releaseUrl: GITHUB_RELEASES_PAGE,
        checkedAt,
      };
    }

    if (!response.ok) {
      return {
        currentVersion,
        latestVersion: null,
        hasUpdate: false,
        releaseUrl: GITHUB_RELEASES_PAGE,
        checkedAt,
        error: `確認に失敗しました (HTTP ${response.status})`,
      };
    }

    const data = (await response.json()) as { tag_name?: string; html_url?: string };
    const latestTag = data.tag_name?.trim() || null;
    const latestVersion = latestTag ? latestTag.replace(/^v/i, '') : null;
    const hasUpdate = Boolean(latestVersion && compareSemver(latestVersion, currentVersion) > 0);

    return {
      currentVersion,
      latestVersion,
      hasUpdate,
      releaseUrl: data.html_url || GITHUB_RELEASES_PAGE,
      checkedAt,
    };
  } catch {
    return {
      currentVersion,
      latestVersion: null,
      hasUpdate: false,
      releaseUrl: GITHUB_RELEASES_PAGE,
      checkedAt,
      error: 'ネットワークに接続できませんでした',
    };
  }
}

function getClickThroughState(): ClickThroughState {
  return {
    enabled: isClickThrough,
    shortcut: CLICK_THROUGH_SHORTCUT_LABEL,
  };
}

function applyClickThrough(enabled: boolean): ClickThroughState {
  isClickThrough = Boolean(enabled);
  if (isClickThrough && dragAnchor) {
    dragAnchor = null;
    isProgrammaticMove = false;
    if (programmaticMoveTimer) {
      clearTimeout(programmaticMoveTimer);
      programmaticMoveTimer = null;
    }
  }
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.setIgnoreMouseEvents(isClickThrough, { forward: true });
    if (isClickThrough && !settings.alwaysOnTop) {
      mainWindow.setAlwaysOnTop(true, 'floating');
    } else if (!isClickThrough) {
      mainWindow.setAlwaysOnTop(settings.alwaysOnTop, 'floating');
    }
    mainWindow.webContents.send('window:clickThroughChanged', getClickThroughState());
  }
  return getClickThroughState();
}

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
  if (mainWindow.isMinimized()) {
    pendingResizeOnRestore = true;
    return;
  }
  pendingResizeOnRestore = false;
  const { width, height } = getTargetWindowSize();
  const currentBounds = mainWindow.getBounds();
  const baseX = settings.windowPosition?.x ?? currentBounds.x;
  const baseY = settings.windowPosition?.y ?? currentBounds.y;
  const { workArea } = screen.getDisplayMatching({
    x: baseX,
    y: baseY,
    width: currentBounds.width,
    height: currentBounds.height,
  });
  const clampedX = Math.max(
    workArea.x,
    Math.min(baseX, workArea.x + workArea.width - width)
  );
  const clampedY = Math.max(
    workArea.y,
    Math.min(baseY, workArea.y + workArea.height - height)
  );
  isProgrammaticMove = true;
  if (programmaticMoveTimer) clearTimeout(programmaticMoveTimer);
  if (moveSaveTimer) {
    clearTimeout(moveSaveTimer);
    moveSaveTimer = null;
  }
  mainWindow.webContents.setZoomFactor(settings.uiScale || 1);
  mainWindow.setResizable(true);
  mainWindow.setMinimumSize(0, 0);
  mainWindow.setMaximumSize(9999, 9999);
  mainWindow.setBounds({ x: clampedX, y: clampedY, width, height }, false);
  mainWindow.setMinimumSize(width, height);
  mainWindow.setMaximumSize(width, height);
  mainWindow.setResizable(false);
  mainWindow.webContents.invalidate();
  programmaticMoveTimer = setTimeout(() => {
    isProgrammaticMove = false;
    programmaticMoveTimer = null;
  }, 150);
}

function isPositionVisible(x: number, y: number, width: number, height: number): boolean {
  const displays = screen.getAllDisplays();
  return displays.some(({ workArea }) => {
    const overlapX = Math.max(0, Math.min(x + width, workArea.x + workArea.width) - Math.max(x, workArea.x));
    const overlapY = Math.max(0, Math.min(y + height, workArea.y + workArea.height) - Math.max(y, workArea.y));
    return overlapX >= 60 && overlapY >= 40;
  });
}

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
};

interface CastlabsComponentsApi {
  whenReady: () => Promise<void>;
  status?: () => Record<string, unknown>;
}

async function initWidevine(): Promise<void> {
  const components = (electron as unknown as { components?: CastlabsComponentsApi }).components;
  if (!components || typeof components.whenReady !== 'function') {
    widevineStatus = {
      available: false,
      ready: false,
      detail: 'Castlabs Widevine コンポーネントが見つかりません',
    };
    return;
  }

  try {
    await components.whenReady();
    const rawStatus = typeof components.status === 'function' ? components.status() : null;
    const summary =
      rawStatus && typeof rawStatus === 'object'
        ? Object.entries(rawStatus)
            .map(([k, v]) => {
              const info = v as { status?: string; version?: string } | null;
              return info?.status ? `${k}:${info.status}${info.version ? `(${info.version})` : ''}` : k;
            })
            .join(', ')
        : 'ready';
    widevineStatus = {
      available: true,
      ready: true,
      detail: summary || 'ready',
    };
  } catch (err) {
    widevineStatus = {
      available: true,
      ready: false,
      detail: err instanceof Error ? err.message : 'Widevine の初期化に失敗しました',
    };
  }
}

async function startRendererServer(): Promise<string> {
  if (rendererBaseUrl) return rendererBaseUrl;
  const rendererDir = path.resolve(app.getAppPath(), 'dist', 'renderer');

  const server = http.createServer((req, res) => {
    try {
      const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
      let pathname = decodeURIComponent(reqUrl.pathname);
      if (pathname === '/' || pathname === '') {
        pathname = '/index.html';
      }

      const safePath = path.normalize(pathname).replace(/^(\.\.[/\\])+/, '');
      let filePath = path.resolve(rendererDir, `.${path.sep}${safePath}`);
      const rel = path.relative(rendererDir, filePath);

      if (rel.startsWith('..') || path.isAbsolute(rel)) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }

      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        if (path.extname(filePath)) {
          res.writeHead(404);
          res.end('Not Found');
          return;
        }
        filePath = path.join(rendererDir, 'index.html');
      }

      const ext = path.extname(filePath).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';
      const content = fs.readFileSync(filePath);
      res.writeHead(200, {
        'Content-Type': contentType,
        'Cache-Control': 'no-cache',
      });
      res.end(content);
    } catch {
      res.writeHead(500);
      res.end('Internal Server Error');
    }
  });

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      server.removeListener('error', reject);
      resolve();
    });
  });

  const address = server.address();
  if (!address || typeof address === 'string') {
    server.close();
    throw new Error('Failed to bind local renderer server');
  }

  rendererServer = server;
  rendererBaseUrl = `http://127.0.0.1:${address.port}`;
  return rendererBaseUrl;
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
  if (settings.startupViewMode !== 'last') {
    settings = { ...settings, viewMode: settings.startupViewMode };
  }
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
      applyThumbarButtons(mainWindow, lastThumbarState, sendThumbarCommand);
    }
  });

  mainWindow.on('show', () => {
    applyThumbarButtons(mainWindow, lastThumbarState, sendThumbarCommand);
  });

  mainWindow.on('restore', () => {
    if (pendingResizeOnRestore) {
      applyWindowSize();
    }
  });

  mainWindow.on('move', () => {
    if (!mainWindow || mainWindow.isDestroyed() || isProgrammaticMove || mainWindow.isMinimized()) {
      return;
    }
    if (moveSaveTimer) clearTimeout(moveSaveTimer);
    moveSaveTimer = setTimeout(() => {
      moveSaveTimer = null;
      if (!mainWindow || mainWindow.isDestroyed() || isProgrammaticMove || mainWindow.isMinimized()) {
        return;
      }
      const [x, y] = mainWindow.getPosition();
      settings = { ...settings, windowPosition: { x, y } };
      saveSettings(settings);
    }, 300);
  });

  mainWindow.on('close', () => {
    if (moveSaveTimer) {
      clearTimeout(moveSaveTimer);
      moveSaveTimer = null;
      if (
        mainWindow &&
        !mainWindow.isDestroyed() &&
        !isProgrammaticMove &&
        !mainWindow.isMinimized()
      ) {
        const [x, y] = mainWindow.getPosition();
        settings = { ...settings, windowPosition: { x, y } };
        saveSettings(settings);
      }
    }
  });

  mainWindow.on('closed', () => {
    if (programmaticMoveTimer) {
      clearTimeout(programmaticMoveTimer);
      programmaticMoveTimer = null;
    }
    if (moveSaveTimer) {
      clearTimeout(moveSaveTimer);
      moveSaveTimer = null;
    }
    dragAnchor = null;
    isProgrammaticMove = false;
    pendingResizeOnRestore = false;
    isClickThrough = false;
    mainWindow = null;
  });

  if (isDev) {
    void mainWindow.loadURL('http://127.0.0.1:5173');
  } else if (rendererBaseUrl) {
    void mainWindow.loadURL(rendererBaseUrl);
  } else {
    void mainWindow.loadFile(path.join(app.getAppPath(), 'dist', 'renderer', 'index.html'));
  }
}

function registerIpcHandlers(): void {
  ipcMain.handle('settings:get', () => settings);

  ipcMain.handle('settings:setClientId', (_event, clientId: string) => {
    const normalized = typeof clientId === 'string' ? clientId.trim() : '';
    settings = { ...settings, clientId: normalized };
    clearAuthError();
    saveSettings(settings);
    return settings;
  });

  ipcMain.handle('window:setAlwaysOnTop', (_event, value: boolean) => {
    settings = { ...settings, alwaysOnTop: Boolean(value) };
    saveSettings(settings);
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.setAlwaysOnTop(isClickThrough ? true : settings.alwaysOnTop, 'floating');
    }
    return settings.alwaysOnTop;
  });

  ipcMain.handle('window:setViewMode', (_event, mode: ViewMode) => {
    settings = {
      ...settings,
      viewMode:
        mode === 'mini' || mode === 'cover' || mode === 'expanded' ? mode : 'normal',
    };
    isOverlayOpen = false;
    saveSettings(settings);
    applyWindowSize();
    return settings.viewMode;
  });

  ipcMain.handle('settings:setStartupViewMode', (_event, mode: StartupViewMode) => {
    settings = {
      ...settings,
      startupViewMode:
        mode === 'normal' || mode === 'mini' || mode === 'cover' || mode === 'expanded'
          ? mode
          : 'last',
    };
    saveSettings(settings);
    return settings.startupViewMode;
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

  ipcMain.handle('settings:setBackgroundEffect', (_event, effect: BackgroundEffect) => {
    settings = {
      ...settings,
      backgroundEffect:
        effect === 'cosmic' ||
        effect === 'rain' ||
        effect === 'wave' ||
        effect === 'nebula' ||
        effect === 'orbit' ||
        effect === 'static'
          ? effect
          : 'aurora',
    };
    saveSettings(settings);
    return settings.backgroundEffect;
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

  ipcMain.handle('settings:setEnableWebPlayback', (_event, enabled: boolean) => {
    settings = { ...settings, enableWebPlayback: Boolean(enabled) };
    saveSettings(settings);
    return settings.enableWebPlayback;
  });

  ipcMain.handle('settings:setAutoSwitchWebPlayback', (_event, enabled: boolean) => {
    settings = { ...settings, autoSwitchWebPlayback: Boolean(enabled) };
    saveSettings(settings);
    return settings.autoSwitchWebPlayback;
  });

  ipcMain.handle('settings:setVolumePercent', (_event, volume: number) => {
    const clamped = Number.isFinite(volume)
      ? Math.max(0, Math.min(100, Math.round(volume)))
      : settings.volumePercent;
    settings = { ...settings, volumePercent: clamped };
    saveSettings(settings);
    return settings.volumePercent;
  });

  ipcMain.handle('player:getWidevineStatus', () => widevineStatus);

  ipcMain.handle('credentials:getHealth', () =>
    evaluateCredentialHealth({
      isPackaged: app.isPackaged,
      vmpMeta: app.isPackaged ? readVmpMeta(process.resourcesPath) : null,
      clientId: settings.clientId,
      auth: getAuthHealthSnapshot(),
    })
  );

  ipcMain.handle('window:setSettingsOpen', (_event, open: boolean) => {
    isSettingsOpen = Boolean(open);
    if (isSettingsOpen) {
      isOverlayOpen = false;
      if (isClickThrough) {
        applyClickThrough(false);
      }
    }
    applyWindowSize();
  });

  ipcMain.handle('window:setOverlayOpen', (_event, open: boolean) => {
    isOverlayOpen = Boolean(open);
    applyWindowSize();
  });

  ipcMain.handle('window:getClickThrough', () => getClickThroughState());

  ipcMain.handle('window:setClickThrough', (_event, enabled: boolean) => {
    return applyClickThrough(enabled);
  });

  ipcMain.handle('thumbar:updateState', (_event, state: ThumbarState) => {
    lastThumbarState = {
      canControl: Boolean(state?.canControl),
      canSkip: Boolean(state?.canSkip),
      isPlaying: Boolean(state?.isPlaying),
    };
    applyThumbarButtons(mainWindow, lastThumbarState, sendThumbarCommand);
  });

  ipcMain.handle('app:getVersion', () => app.getVersion());

  ipcMain.handle('app:checkForUpdates', () => fetchLatestReleaseInfo());

  ipcMain.handle('window:minimize', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.minimize();
    }
  });

  ipcMain.handle('window:close', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.close();
    }
  });

  ipcMain.on('window:dragStart', () => {
    if (!mainWindow || mainWindow.isDestroyed() || mainWindow.isMinimized()) return;
    if (programmaticMoveTimer) {
      clearTimeout(programmaticMoveTimer);
      programmaticMoveTimer = null;
    }
    if (moveSaveTimer) {
      clearTimeout(moveSaveTimer);
      moveSaveTimer = null;
    }
    const cursor = screen.getCursorScreenPoint();
    const [winX, winY] = mainWindow.getPosition();
    dragAnchor = { cursorX: cursor.x, cursorY: cursor.y, winX, winY };
    isProgrammaticMove = true;
  });

  ipcMain.on('window:dragMove', () => {
    if (!mainWindow || mainWindow.isDestroyed() || !dragAnchor) return;
    const cursor = screen.getCursorScreenPoint();
    const nextX = Math.round(dragAnchor.winX + (cursor.x - dragAnchor.cursorX));
    const nextY = Math.round(dragAnchor.winY + (cursor.y - dragAnchor.cursorY));
    mainWindow.setPosition(nextX, nextY, false);
  });

  ipcMain.on('window:dragEnd', () => {
    if (!dragAnchor) return;
    dragAnchor = null;
    isProgrammaticMove = false;
    if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.isMinimized()) {
      const [x, y] = mainWindow.getPosition();
      settings = { ...settings, windowPosition: { x, y } };
      saveSettings(settings);
    }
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
    if (typeof url !== 'string') return;
    try {
      const parsed = new URL(url);
      if (parsed.protocol === 'https:') {
        await shell.openExternal(parsed.toString());
      }
    } catch {
      // Ignore malformed URLs
    }
  });
}

if (process.platform === 'win32') {
  app.setAppUserModelId('com.spotifyminiplayer.app');
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app
    .whenReady()
    .then(async () => {
      await initWidevine();
      if (!isDev) {
        try {
          await startRendererServer();
        } catch {
          // Fallback to loadFile if local HTTP server fails
        }
      }

      registerIpcHandlers();
      createWindow();

      nativeTheme.on('updated', () => {
        applyThumbarButtons(mainWindow, lastThumbarState, sendThumbarCommand);
      });

      powerMonitor.on('resume', () => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('system:resumed');
        }
      });

      globalShortcut.register(CLICK_THROUGH_SHORTCUT, () => {
        applyClickThrough(!isClickThrough);
      });

      app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) {
          createWindow();
        }
      });
    })
    .catch((err) => {
      console.error('Failed to initialize Spotify Mini Player:', err);
      app.quit();
    });

  app.on('will-quit', () => {
    cancelSpotifyLogin();
    globalShortcut.unregisterAll();
    if (rendererServer) {
      rendererServer.close();
      rendererServer = null;
      rendererBaseUrl = null;
    }
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
