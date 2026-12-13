import { contextBridge, ipcRenderer } from 'electron';
import type {
  AppSettings,
  AuthStatus,
  BackgroundEffect,
  ClickThroughState,
  CredentialHealth,
  ElectronAPI,
  StartupViewMode,
  ThemeMode,
  ThumbarCommand,
  ThumbarState,
  UiScale,
  UpdateInfo,
  ViewMode,
  WidevineStatus,
} from '../shared/types';

const electronAPI: ElectronAPI = {
  getSettings: () => ipcRenderer.invoke('settings:get') as Promise<AppSettings>,
  setClientId: (clientId: string) =>
    ipcRenderer.invoke('settings:setClientId', clientId) as Promise<AppSettings>,
  setAlwaysOnTop: (value: boolean) =>
    ipcRenderer.invoke('window:setAlwaysOnTop', value) as Promise<boolean>,
  setViewMode: (mode: ViewMode) =>
    ipcRenderer.invoke('window:setViewMode', mode) as Promise<ViewMode>,
  setStartupViewMode: (mode: StartupViewMode) =>
    ipcRenderer.invoke('settings:setStartupViewMode', mode) as Promise<StartupViewMode>,
  setTheme: (theme: ThemeMode) =>
    ipcRenderer.invoke('settings:setTheme', theme) as Promise<ThemeMode>,
  setBackgroundEffect: (effect: BackgroundEffect) =>
    ipcRenderer.invoke('settings:setBackgroundEffect', effect) as Promise<BackgroundEffect>,
  setUiScale: (scale: UiScale) =>
    ipcRenderer.invoke('settings:setUiScale', scale) as Promise<UiScale>,
  setShowLyrics: (show: boolean) =>
    ipcRenderer.invoke('settings:setShowLyrics', show) as Promise<boolean>,
  setEnableWebPlayback: (enabled: boolean) =>
    ipcRenderer.invoke('settings:setEnableWebPlayback', enabled) as Promise<boolean>,
  setAutoSwitchWebPlayback: (enabled: boolean) =>
    ipcRenderer.invoke('settings:setAutoSwitchWebPlayback', enabled) as Promise<boolean>,
  setVolumePercent: (volume: number) =>
    ipcRenderer.invoke('settings:setVolumePercent', volume) as Promise<number>,
  getWidevineStatus: () =>
    ipcRenderer.invoke('player:getWidevineStatus') as Promise<WidevineStatus>,
  getCredentialHealth: () =>
    ipcRenderer.invoke('credentials:getHealth') as Promise<CredentialHealth>,
  setSettingsOpen: (open: boolean) =>
    ipcRenderer.invoke('window:setSettingsOpen', open) as Promise<void>,
  setOverlayOpen: (open: boolean) =>
    ipcRenderer.invoke('window:setOverlayOpen', open) as Promise<void>,
  getClickThrough: () =>
    ipcRenderer.invoke('window:getClickThrough') as Promise<ClickThroughState>,
  setClickThrough: (enabled: boolean) =>
    ipcRenderer.invoke('window:setClickThrough', enabled) as Promise<ClickThroughState>,
  onClickThroughChanged: (callback: (state: ClickThroughState) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, state: ClickThroughState) => {
      callback(state);
    };
    ipcRenderer.on('window:clickThroughChanged', listener);
    return () => {
      ipcRenderer.removeListener('window:clickThroughChanged', listener);
    };
  },
  updateThumbarState: (state: ThumbarState) =>
    ipcRenderer.invoke('thumbar:updateState', state) as Promise<void>,
  onThumbarCommand: (callback: (command: ThumbarCommand) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, command: ThumbarCommand) => {
      callback(command);
    };
    ipcRenderer.on('thumbar:command', listener);
    return () => {
      ipcRenderer.removeListener('thumbar:command', listener);
    };
  },
  onSystemResumed: (callback: () => void) => {
    const listener = () => {
      callback();
    };
    ipcRenderer.on('system:resumed', listener);
    return () => {
      ipcRenderer.removeListener('system:resumed', listener);
    };
  },
  getAppVersion: () => ipcRenderer.invoke('app:getVersion') as Promise<string>,
  checkForUpdates: () =>
    ipcRenderer.invoke('app:checkForUpdates') as Promise<UpdateInfo>,
  minimizeWindow: () => ipcRenderer.invoke('window:minimize') as Promise<void>,
  closeWindow: () => ipcRenderer.invoke('window:close') as Promise<void>,
  startWindowDrag: () => ipcRenderer.send('window:dragStart'),
  moveWindowDrag: () => ipcRenderer.send('window:dragMove'),
  endWindowDrag: () => ipcRenderer.send('window:dragEnd'),
  getAuthStatus: () => ipcRenderer.invoke('auth:status') as Promise<AuthStatus>,
  login: () => ipcRenderer.invoke('auth:login') as Promise<AuthStatus>,
  logout: () => ipcRenderer.invoke('auth:logout') as Promise<AuthStatus>,
  getAccessToken: () => ipcRenderer.invoke('auth:getAccessToken') as Promise<string | null>,
  openExternal: (url: string) => ipcRenderer.invoke('shell:openExternal', url) as Promise<void>,
};

contextBridge.exposeInMainWorld('electronAPI', electronAPI);
