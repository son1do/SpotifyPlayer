import { contextBridge, ipcRenderer } from 'electron';
import type { AppSettings, AuthStatus, ElectronAPI, ViewMode } from '../shared/types';

const electronAPI: ElectronAPI = {
  getSettings: () => ipcRenderer.invoke('settings:get') as Promise<AppSettings>,
  setClientId: (clientId: string) =>
    ipcRenderer.invoke('settings:setClientId', clientId) as Promise<AppSettings>,
  setAlwaysOnTop: (value: boolean) =>
    ipcRenderer.invoke('window:setAlwaysOnTop', value) as Promise<boolean>,
  setViewMode: (mode: ViewMode) =>
    ipcRenderer.invoke('window:setViewMode', mode) as Promise<ViewMode>,
  setSettingsOpen: (open: boolean) =>
    ipcRenderer.invoke('window:setSettingsOpen', open) as Promise<void>,
  minimizeWindow: () => ipcRenderer.invoke('window:minimize') as Promise<void>,
  closeWindow: () => ipcRenderer.invoke('window:close') as Promise<void>,
  getAuthStatus: () => ipcRenderer.invoke('auth:status') as Promise<AuthStatus>,
  login: () => ipcRenderer.invoke('auth:login') as Promise<AuthStatus>,
  logout: () => ipcRenderer.invoke('auth:logout') as Promise<AuthStatus>,
  getAccessToken: () => ipcRenderer.invoke('auth:getAccessToken') as Promise<string | null>,
  openExternal: (url: string) => ipcRenderer.invoke('shell:openExternal', url) as Promise<void>,
};

contextBridge.exposeInMainWorld('electronAPI', electronAPI);
