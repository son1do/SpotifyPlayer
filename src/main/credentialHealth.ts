import fs from 'node:fs';
import path from 'node:path';
import type { CredentialHealth, CredentialHealthItem } from '../shared/types';
import type { AuthHealthSnapshot } from './spotifyAuth';

export interface VmpMetaFile {
  signed?: boolean;
  signedAt?: string;
  daysLeftAtSign?: number | null;
  expiresAt?: string | null;
  reason?: string;
}

const VMP_WARNING_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

function formatDateYmd(isoString: string): string {
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return isoString;
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function readVmpMeta(resourcesPath: string): VmpMetaFile | null {
  try {
    const filePath = path.join(resourcesPath, 'vmp-meta.json');
    if (!fs.existsSync(filePath)) return null;
    return JSON.parse(fs.readFileSync(filePath, 'utf8')) as VmpMetaFile;
  } catch {
    return null;
  }
}

export function evaluateCredentialHealth(options: {
  isPackaged: boolean;
  vmpMeta: VmpMetaFile | null;
  clientId: string;
  auth: AuthHealthSnapshot;
  nowMs?: number;
}): CredentialHealth {
  const nowMs = options.nowMs ?? Date.now();

  // 1. VMP Signature Health
  let vmp: CredentialHealthItem;
  if (!options.isPackaged) {
    vmp = {
      severity: 'muted',
      label: '開発モード',
      detail: 'ローカル Electron で実行中',
      daysLeft: null,
      expiresAt: null,
    };
  } else if (!options.vmpMeta || !options.vmpMeta.signed) {
    vmp = {
      severity: 'muted',
      label: '未署名',
      detail: '外部 Spotify デバイス操作用ビルド',
      daysLeft: null,
      expiresAt: null,
    };
  } else if (options.vmpMeta.expiresAt) {
    const expMs = Date.parse(options.vmpMeta.expiresAt);
    if (Number.isNaN(expMs)) {
      vmp = {
        severity: 'ok',
        label: '署名済み',
        detail: '有効期限の取得不可',
        daysLeft: null,
        expiresAt: null,
      };
    } else {
      const daysLeft = Math.ceil((expMs - nowMs) / DAY_MS);
      const ymd = formatDateYmd(options.vmpMeta.expiresAt);
      if (daysLeft <= 0) {
        vmp = {
          severity: 'error',
          label: '期限切れ',
          detail: `${ymd} に失効（再ビルドが必要）`,
          daysLeft: 0,
          expiresAt: options.vmpMeta.expiresAt,
        };
      } else if (daysLeft <= VMP_WARNING_DAYS) {
        vmp = {
          severity: 'warning',
          label: `残り ${daysLeft} 日`,
          detail: `${ymd} まで（早めの再ビルド推奨）`,
          daysLeft,
          expiresAt: options.vmpMeta.expiresAt,
        };
      } else {
        vmp = {
          severity: 'ok',
          label: `残り ${daysLeft} 日`,
          detail: `${ymd} まで有効`,
          daysLeft,
          expiresAt: options.vmpMeta.expiresAt,
        };
      }
    }
  } else {
    vmp = {
      severity: 'ok',
      label: '署名済み',
      detail: 'castLabs EVS 署名適用済み',
      daysLeft: null,
      expiresAt: null,
    };
  }

  // 2. Client ID Health
  let clientIdItem: CredentialHealthItem;
  if (!options.clientId.trim()) {
    clientIdItem = {
      severity: 'warning',
      label: '未設定',
      detail: 'Spotify Developer の Client ID を入力してください',
    };
  } else if (options.auth.lastErrorCode === 'invalid_client') {
    clientIdItem = {
      severity: 'error',
      label: '無効',
      detail: options.auth.lastErrorMessage || 'Client ID が無効または削除されています',
    };
  } else {
    clientIdItem = {
      severity: 'ok',
      label: '設定済み',
      detail: 'PKCE 認証で利用中',
    };
  }

  // 3. Spotify OAuth Health
  let authItem: CredentialHealthItem;
  if (options.auth.lastErrorCode === 'invalid_grant') {
    authItem = {
      severity: 'error',
      label: '失効',
      detail: '再ログインしてください',
    };
  } else if (options.auth.lastErrorCode === 'invalid_client') {
    authItem = {
      severity: 'error',
      label: '認証不可',
      detail: 'Client ID を確認して再ログインしてください',
    };
  } else if (!options.auth.authenticated) {
    authItem = {
      severity: 'muted',
      label: '未ログイン',
      detail: 'Spotify アカウントでログインしてください',
    };
  } else if (options.auth.lastErrorCode === 'network') {
    authItem = {
      severity: 'warning',
      label: '一時エラー',
      detail: options.auth.lastErrorMessage || '通信復帰時に自動更新されます',
    };
  } else {
    const remainingMin =
      options.auth.accessTokenExpiresAt !== null
        ? Math.max(0, Math.round((options.auth.accessTokenExpiresAt - nowMs) / 60_000))
        : null;
    authItem = {
      severity: 'ok',
      label: '接続中',
      detail:
        remainingMin !== null
          ? `トークン自動更新有効（次回更新まで約 ${remainingMin} 分）`
          : 'トークン自動更新有効',
    };
  }

  const severities = [vmp.severity, clientIdItem.severity, authItem.severity];
  const hasError = severities.includes('error');
  const hasWarning = hasError || severities.includes('warning');

  return {
    vmp,
    auth: authItem,
    clientId: clientIdItem,
    hasWarning,
    hasError,
  };
}
