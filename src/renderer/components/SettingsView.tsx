import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  Eye,
  EyeOff,
  ExternalLink,
  LogIn,
  LogOut,
  RefreshCw,
  X,
} from 'lucide-react';
import type {
  AuthStatus,
  BackgroundEffect,
  CredentialHealth,
  StartupViewMode,
  ThemeMode,
  UiScale,
  UpdateInfo,
  WidevineStatus,
} from '../../shared/types';
import type { WebPlaybackStatus } from '../api/webPlaybackSdk';

interface SettingsViewProps {
  clientId: string;
  theme: ThemeMode;
  backgroundEffect: BackgroundEffect;
  startupViewMode: StartupViewMode;
  uiScale: UiScale;
  showLyrics: boolean;
  enableWebPlayback: boolean;
  autoSwitchWebPlayback: boolean;
  widevineStatus: WidevineStatus;
  credentialHealth?: CredentialHealth | null;
  webPlaybackStatus: WebPlaybackStatus;
  authStatus: AuthStatus;
  appVersion: string;
  updateInfo: UpdateInfo | null;
  updateChecking: boolean;
  canCloseToPlayer: boolean;
  authBusy: boolean;
  errorMessage: string | null;
  onSaveClientId: (clientId: string) => Promise<void>;
  onChangeTheme: (theme: ThemeMode) => Promise<void>;
  onChangeBackgroundEffect: (effect: BackgroundEffect) => Promise<void>;
  onChangeStartupViewMode: (mode: StartupViewMode) => Promise<void>;
  onChangeUiScale: (scale: UiScale) => Promise<void>;
  onToggleShowLyrics: () => Promise<void>;
  onToggleWebPlayback: () => Promise<void>;
  onToggleAutoSwitchWebPlayback: () => Promise<void>;
  onActivateWebPlayback: () => Promise<void>;
  onCheckUpdates: () => Promise<void>;
  onLogin: (clientId: string) => Promise<void>;
  onLogout: () => Promise<void>;
  onBack: () => void;
  onCloseApp: () => void;
}

const THEME_OPTIONS: Array<{ value: ThemeMode; label: string }> = [
  { value: 'dark', label: 'ダーク' },
  { value: 'light', label: 'ライト' },
  { value: 'amoled', label: 'AMOLED' },
  { value: 'vibrant', label: 'Vibrant' },
];

const BACKGROUND_OPTIONS: Array<{ value: BackgroundEffect; label: string }> = [
  { value: 'aurora', label: 'オーロラ' },
  { value: 'cosmic', label: '宇宙' },
  { value: 'rain', label: 'レイン' },
  { value: 'wave', label: 'ウェーブ' },
  { value: 'nebula', label: 'ネビュラ' },
  { value: 'orbit', label: '軌道' },
  { value: 'static', label: '静止' },
];

const STARTUP_MODE_OPTIONS: Array<{ value: StartupViewMode; label: string }> = [
  { value: 'last', label: '前回' },
  { value: 'normal', label: '通常' },
  { value: 'expanded', label: '大画面' },
  { value: 'cover', label: 'カバー' },
  { value: 'mini', label: 'ミニ' },
];

const SCALE_OPTIONS: Array<{ value: UiScale; label: string }> = [
  { value: 0.9, label: '小 (90%)' },
  { value: 1, label: '標準 (100%)' },
  { value: 1.15, label: '大 (115%)' },
];

export function SettingsView({
  clientId,
  theme,
  backgroundEffect,
  startupViewMode,
  uiScale,
  showLyrics,
  enableWebPlayback,
  autoSwitchWebPlayback,
  widevineStatus,
  credentialHealth,
  webPlaybackStatus,
  authStatus,
  appVersion,
  updateInfo,
  updateChecking,
  canCloseToPlayer,
  authBusy,
  errorMessage,
  onSaveClientId,
  onChangeTheme,
  onChangeBackgroundEffect,
  onChangeStartupViewMode,
  onChangeUiScale,
  onToggleShowLyrics,
  onToggleWebPlayback,
  onToggleAutoSwitchWebPlayback,
  onActivateWebPlayback,
  onCheckUpdates,
  onLogin,
  onLogout,
  onBack,
  onCloseApp,
}: SettingsViewProps) {
  const [draftClientId, setDraftClientId] = useState(clientId);
  const [showClientId, setShowClientId] = useState(false);
  const [copied, setCopied] = useState(false);
  const copiedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setDraftClientId(clientId);
  }, [clientId]);

  useEffect(() => {
    return () => {
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
      }
    };
  }, []);

  const handleCopyRedirect = async () => {
    try {
      await navigator.clipboard.writeText(authStatus.redirectUri);
      setCopied(true);
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
      }
      copiedTimerRef.current = window.setTimeout(() => {
        copiedTimerRef.current = null;
        setCopied(false);
      }, 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleLoginClick = async () => {
    const trimmed = draftClientId.trim();
    if (trimmed !== clientId) {
      await onSaveClientId(trimmed);
    }
    await onLogin(trimmed);
  };

  return (
    <div className="settings-view">
      <div className="top-bar drag-region">
        <div className="settings-header-left no-drag">
          {canCloseToPlayer && (
            <button
              type="button"
              className="icon-btn"
              onClick={onBack}
              title="プレイヤーに戻る"
              aria-label="プレイヤーに戻る"
            >
              <ArrowLeft size={14} />
            </button>
          )}
          <span className="settings-title">設定</span>
        </div>

        <div className="window-actions no-drag">
          <button
            type="button"
            className="icon-btn close-btn"
            onClick={onCloseApp}
            title="閉じる"
            aria-label="アプリを閉じる"
          >
            <X size={13} />
          </button>
        </div>
      </div>

      <div className="settings-body no-drag">
        <div className="field-group">
          <span className="field-label">カラーテーマ</span>
          <div className="segmented-control">
            {THEME_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                className={`segment-btn ${theme === option.value ? 'is-selected' : ''}`}
                onClick={() => void onChangeTheme(option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        <div className="field-group">
          <span className="field-label">背景演出</span>
          <div className="segmented-control">
            {BACKGROUND_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                className={`segment-btn ${backgroundEffect === option.value ? 'is-selected' : ''}`}
                onClick={() => void onChangeBackgroundEffect(option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        <div className="field-group">
          <span className="field-label">起動時の表示モード</span>
          <div className="segmented-control cols-5">
            {STARTUP_MODE_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                className={`segment-btn ${startupViewMode === option.value ? 'is-selected' : ''}`}
                onClick={() => void onChangeStartupViewMode(option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        <div className="field-group">
          <span className="field-label">UI スケール</span>
          <div className="segmented-control cols-3">
            {SCALE_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                className={`segment-btn ${uiScale === option.value ? 'is-selected' : ''}`}
                onClick={() => void onChangeUiScale(option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        <div className="toggle-row">
          <div className="toggle-info">
            <span className="field-label">1行同期歌詞（LRCLIB）</span>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={showLyrics}
            className={`switch-btn ${showLyrics ? 'is-on' : ''}`}
            onClick={() => void onToggleShowLyrics()}
          >
            <span className="switch-thumb" />
          </button>
        </div>

        <div className="web-playback-card">
          <div className="web-playback-header">
            <span className="field-label">内蔵プレイヤー（単体再生・実験的）</span>
            <button
              type="button"
              role="switch"
              aria-checked={enableWebPlayback}
              className={`switch-btn ${enableWebPlayback ? 'is-on' : ''}`}
              onClick={() => void onToggleWebPlayback()}
            >
              <span className="switch-thumb" />
            </button>
          </div>
          <div className="web-playback-meta">
            <span className={`web-playback-status is-${webPlaybackStatus.state}`}>
              {!enableWebPlayback
                ? '無効（外部Spotifyデバイスを操作）'
                : webPlaybackStatus.state === 'ready'
                  ? `接続済み: ${webPlaybackStatus.deviceName}`
                  : webPlaybackStatus.message || '接続準備中...'}
            </span>
            {webPlaybackStatus.deviceId && (
              <button
                type="button"
                className="text-link-btn"
                onClick={() => void onActivateWebPlayback()}
              >
                再生先に切替
              </button>
            )}
          </div>
          <div className="web-playback-sub">
            Widevine: {widevineStatus.ready ? '準備完了' : '未準備'} ({widevineStatus.detail})
          </div>
          {enableWebPlayback && (
            <div className="web-playback-sub-toggle">
              <span className="web-playback-sub-label">接続時に自動で再生先へ切替</span>
              <button
                type="button"
                role="switch"
                aria-checked={autoSwitchWebPlayback}
                className={`switch-btn is-compact ${autoSwitchWebPlayback ? 'is-on' : ''}`}
                onClick={() => void onToggleAutoSwitchWebPlayback()}
              >
                <span className="switch-thumb" />
              </button>
            </div>
          )}
        </div>

        <div className="field-group">
          <div className="field-label-row">
            <label htmlFor="client-id-input" className="field-label">
              Spotify Client ID
            </label>
            <button
              type="button"
              className="text-link-btn"
              onClick={() =>
                void window.electronAPI.openExternal('https://developer.spotify.com/dashboard')
              }
            >
              Dashboardを開く <ExternalLink size={11} />
            </button>
          </div>
          <div className="copy-row">
            <input
              id="client-id-input"
              type={showClientId ? 'text' : 'password'}
              className="text-input"
              value={draftClientId}
              onChange={(e) => setDraftClientId(e.target.value)}
              onBlur={() => {
                const trimmed = draftClientId.trim();
                if (trimmed !== clientId) {
                  void onSaveClientId(trimmed);
                }
              }}
              placeholder="Spotify Developer の Client ID を貼り付け"
              autoComplete="off"
              spellCheck={false}
            />
            <button
              type="button"
              className="icon-btn"
              onClick={() => setShowClientId((prev) => !prev)}
              title={showClientId ? 'Client ID を隠す' : 'Client ID を表示'}
              aria-label={showClientId ? 'Client ID を隠す' : 'Client ID を表示'}
            >
              {showClientId ? <EyeOff size={13} /> : <Eye size={13} />}
            </button>
          </div>
        </div>

        <div className="field-group">
          <span className="field-label">Redirect URI（Dashboardに登録）</span>
          <div className="copy-row">
            <code className="code-pill">{authStatus.redirectUri}</code>
            <button
              type="button"
              className="icon-btn"
              onClick={handleCopyRedirect}
              title="Redirect URIをコピー"
              aria-label="Redirect URIをコピー"
            >
              {copied ? <Check size={13} /> : <Copy size={13} />}
            </button>
          </div>
        </div>

        {credentialHealth && (
          <div className="health-card" aria-label="署名・認証ステータス">
            <span className="field-label">署名・認証の有効期限</span>
            <div className="health-row">
              <span className="health-name">VMP 署名</span>
              <span className={`health-badge is-${credentialHealth.vmp.severity}`}>
                {credentialHealth.vmp.label}
              </span>
              <span className="health-detail">{credentialHealth.vmp.detail}</span>
            </div>
            <div className="health-row">
              <span className="health-name">Spotify 認証</span>
              <span className={`health-badge is-${credentialHealth.auth.severity}`}>
                {credentialHealth.auth.label}
              </span>
              <span className="health-detail">{credentialHealth.auth.detail}</span>
            </div>
            <div className="health-row">
              <span className="health-name">Client ID</span>
              <span className={`health-badge is-${credentialHealth.clientId.severity}`}>
                {credentialHealth.clientId.label}
              </span>
              <span className="health-detail">{credentialHealth.clientId.detail}</span>
            </div>
          </div>
        )}

        <div className="update-card">
          <div className="update-info">
            <span className="update-version">
              バージョン{' '}
              {updateInfo?.currentVersion
                ? `v${updateInfo.currentVersion}`
                : appVersion
                  ? `v${appVersion}`
                  : '...'}
            </span>
            <span className={`update-status ${updateInfo?.hasUpdate ? 'has-update' : ''}`}>
              {updateChecking
                ? '確認中...'
                : updateInfo?.error
                  ? updateInfo.error
                  : updateInfo?.hasUpdate && updateInfo.latestVersion
                    ? `新バージョン v${updateInfo.latestVersion} が利用可能`
                    : updateInfo
                      ? '最新バージョンです'
                      : 'GitHub Releases を確認'}
            </span>
          </div>
          <div className="update-actions">
            {updateInfo?.hasUpdate && (
              <button
                type="button"
                className="update-download-btn"
                onClick={() => void window.electronAPI.openExternal(updateInfo.releaseUrl)}
                title="GitHub Releases を開く"
              >
                <Download size={12} />
                入手
              </button>
            )}
            <button
              type="button"
              className="icon-btn"
              onClick={() => void onCheckUpdates()}
              disabled={updateChecking}
              title="アップデートを確認"
              aria-label="アップデートを確認"
            >
              <RefreshCw size={13} className={updateChecking ? 'spin' : ''} />
            </button>
          </div>
        </div>

        {errorMessage && <div className="error-box">{errorMessage}</div>}
      </div>

      <div className="settings-actions no-drag">
        {authStatus.authenticated ? (
          <>
            <div className="connected-badge">
              <span className="status-dot active" />
              Spotify 接続済み
            </div>
            <button
              type="button"
              className="secondary-btn"
              onClick={() => void onLogout()}
              disabled={authBusy}
            >
              <LogOut size={14} />
              ログアウト
            </button>
          </>
        ) : (
          <button
            type="button"
            className="primary-btn"
            onClick={() => void handleLoginClick()}
            disabled={authBusy || !draftClientId.trim()}
          >
            <LogIn size={14} />
            {authBusy ? 'ブラウザで認証中...' : 'Spotify でログイン'}
          </button>
        )}
      </div>
    </div>
  );
}
