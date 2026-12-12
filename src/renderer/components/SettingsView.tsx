import { useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  ExternalLink,
  LogIn,
  LogOut,
  X,
} from 'lucide-react';
import type { AuthStatus } from '../../shared/types';

interface SettingsViewProps {
  clientId: string;
  authStatus: AuthStatus;
  canCloseToPlayer: boolean;
  authBusy: boolean;
  errorMessage: string | null;
  onSaveClientId: (clientId: string) => Promise<void>;
  onLogin: (clientId: string) => Promise<void>;
  onLogout: () => Promise<void>;
  onBack: () => void;
  onCloseApp: () => void;
}

export function SettingsView({
  clientId,
  authStatus,
  canCloseToPlayer,
  authBusy,
  errorMessage,
  onSaveClientId,
  onLogin,
  onLogout,
  onBack,
  onCloseApp,
}: SettingsViewProps) {
  const [draftClientId, setDraftClientId] = useState(clientId);
  const [copied, setCopied] = useState(false);

  const handleCopyRedirect = async () => {
    try {
      await navigator.clipboard.writeText(authStatus.redirectUri);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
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
          <span className="settings-title">Spotify 接続設定</span>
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
          <input
            id="client-id-input"
            type="text"
            className="text-input"
            value={draftClientId}
            onChange={(e) => setDraftClientId(e.target.value)}
            onBlur={() => void onSaveClientId(draftClientId.trim())}
            placeholder="Spotify Developer の Client ID を貼り付け"
            spellCheck={false}
          />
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

        {errorMessage && <div className="error-box">{errorMessage}</div>}

        <div className="settings-actions">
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
    </div>
  );
}
