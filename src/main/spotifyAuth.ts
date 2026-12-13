import { shell } from 'electron';
import crypto from 'node:crypto';
import http from 'node:http';
import {
  SPOTIFY_REDIRECT_HOST,
  SPOTIFY_REDIRECT_PATH,
  SPOTIFY_REDIRECT_PORT,
  SPOTIFY_REDIRECT_URI,
  SPOTIFY_SCOPES,
} from '../shared/constants';
import { clearTokens, loadTokens, saveTokens, type StoredTokens } from './store';

const SPOTIFY_AUTH_URL = 'https://accounts.spotify.com/authorize';
const SPOTIFY_TOKEN_URL = 'https://accounts.spotify.com/api/token';
const AUTH_TIMEOUT_MS = 180_000;

let activeAuthServer: http.Server | null = null;
let activeAuthAbort: (() => void) | null = null;
let refreshPromise: Promise<string | null> | null = null;

export type AuthErrorCode = 'invalid_grant' | 'invalid_client' | 'network' | 'unknown';

export interface AuthHealthSnapshot {
  authenticated: boolean;
  accessTokenExpiresAt: number | null;
  lastErrorCode: AuthErrorCode | null;
  lastErrorMessage: string | null;
}

let lastAuthError: { code: AuthErrorCode; message: string } | null = null;

export function clearAuthError(): void {
  lastAuthError = null;
}

export function getAuthHealthSnapshot(): AuthHealthSnapshot {
  const tokens = loadTokens();
  return {
    authenticated: Boolean(tokens?.refreshToken),
    accessTokenExpiresAt: tokens?.expiresAt ?? null,
    lastErrorCode: lastAuthError?.code ?? null,
    lastErrorMessage: lastAuthError?.message ?? null,
  };
}

function parseOAuthErrorCode(detail: string): AuthErrorCode {
  try {
    const parsed = JSON.parse(detail) as { error?: string };
    if (parsed.error === 'invalid_client') return 'invalid_client';
    if (parsed.error === 'invalid_grant') return 'invalid_grant';
  } catch {
    // Non-JSON error body
  }
  return 'unknown';
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function base64UrlEncode(buffer: Buffer): string {
  return buffer
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function generateCodeVerifier(): string {
  return base64UrlEncode(crypto.randomBytes(64));
}

function generateCodeChallenge(verifier: string): string {
  return base64UrlEncode(crypto.createHash('sha256').update(verifier).digest());
}

function renderCallbackPage(title: string, message: string, isError = false): string {
  const accent = isError ? '#f87171' : '#1db954';
  const safeTitle = escapeHtml(title);
  const safeMessage = escapeHtml(message);
  return `<!doctype html>
<html lang="ja">
<head>
  <meta charset="utf-8" />
  <title>${safeTitle}</title>
  <style>
    body {
      margin: 0;
      min-height: 100vh;
      display: grid;
      place-items: center;
      background: #121212;
      color: #f4f4f5;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    }
    .card {
      background: #1c1c20;
      border: 1px solid rgba(255, 255, 255, 0.1);
      border-radius: 16px;
      padding: 28px 32px;
      max-width: 400px;
      text-align: center;
      box-shadow: 0 20px 50px rgba(0, 0, 0, 0.45);
    }
    .dot {
      width: 12px;
      height: 12px;
      border-radius: 999px;
      background: ${accent};
      display: inline-block;
      margin-bottom: 12px;
    }
    h1 { font-size: 18px; margin: 0 0 8px; }
    p { font-size: 13px; color: #a1a1aa; margin: 0; line-height: 1.6; }
  </style>
</head>
<body>
  <div class="card">
    <span class="dot"></span>
    <h1>${safeTitle}</h1>
    <p>${safeMessage}</p>
  </div>
</body>
</html>`;
}

interface TokenResponse {
  access_token: string;
  refresh_token?: string;
  expires_in: number;
}

async function exchangeCodeForTokens(
  clientId: string,
  code: string,
  codeVerifier: string
): Promise<StoredTokens> {
  const body = new URLSearchParams({
    client_id: clientId,
    grant_type: 'authorization_code',
    code,
    redirect_uri: SPOTIFY_REDIRECT_URI,
    code_verifier: codeVerifier,
  });

  const response = await fetch(SPOTIFY_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });

  if (!response.ok) {
    const detail = await response.text();
    const code = parseOAuthErrorCode(detail);
    lastAuthError = {
      code,
      message:
        code === 'invalid_client'
          ? 'Client ID が無効または削除されています'
          : `認証に失敗しました (${response.status})`,
    };
    throw new Error(`Spotify token exchange failed (${response.status}): ${detail}`);
  }

  const data = (await response.json()) as TokenResponse;
  if (!data.access_token || !data.refresh_token) {
    throw new Error('Spotify token response did not include access/refresh tokens');
  }

  lastAuthError = null;
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresAt: Date.now() + data.expires_in * 1000,
  };
}

async function refreshAccessToken(clientId: string, refreshToken: string): Promise<StoredTokens> {
  const body = new URLSearchParams({
    client_id: clientId,
    grant_type: 'refresh_token',
    refresh_token: refreshToken,
  });

  let response: Response;
  try {
    response = await fetch(SPOTIFY_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    });
  } catch (err) {
    lastAuthError = { code: 'network', message: '一時的な通信エラーでトークン更新に失敗しました' };
    throw err;
  }

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    const code = parseOAuthErrorCode(detail);
    if (response.status === 400 || response.status === 401) {
      clearTokens();
      lastAuthError = {
        code: code === 'unknown' ? 'invalid_grant' : code,
        message:
          code === 'invalid_client'
            ? 'Client ID が無効または削除されています'
            : '認証トークンが失効しました（再ログインが必要）',
      };
    } else {
      lastAuthError = { code: 'network', message: `トークン更新エラー (${response.status})` };
    }
    throw new Error(`Spotify token refresh failed (${response.status})`);
  }

  lastAuthError = null;
  const data = (await response.json()) as TokenResponse;
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token || refreshToken,
    expiresAt: Date.now() + data.expires_in * 1000,
  };
}

export function isAuthenticated(): boolean {
  const tokens = loadTokens();
  return Boolean(tokens?.refreshToken);
}

export function logoutSpotify(): void {
  lastAuthError = null;
  clearTokens();
}

export async function getValidAccessToken(clientId: string): Promise<string | null> {
  if (!clientId.trim()) return null;

  const tokens = loadTokens();
  if (!tokens) return null;

  if (Date.now() < tokens.expiresAt - 60_000) {
    return tokens.accessToken;
  }

  if (refreshPromise) {
    return refreshPromise;
  }

  refreshPromise = (async () => {
    try {
      const updated = await refreshAccessToken(clientId.trim(), tokens.refreshToken);
      saveTokens(updated);
      return updated.accessToken;
    } catch {
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

export async function startSpotifyLogin(clientId: string): Promise<void> {
  const trimmedClientId = clientId.trim();
  if (!trimmedClientId) {
    throw new Error('Spotify Client ID を先に設定してください。');
  }

  if (activeAuthAbort) {
    activeAuthAbort();
    activeAuthAbort = null;
  } else if (activeAuthServer) {
    activeAuthServer.close();
    activeAuthServer = null;
  }

  const codeVerifier = generateCodeVerifier();
  const codeChallenge = generateCodeChallenge(codeVerifier);
  const state = base64UrlEncode(crypto.randomBytes(16));

  const authParams = new URLSearchParams({
    client_id: trimmedClientId,
    response_type: 'code',
    redirect_uri: SPOTIFY_REDIRECT_URI,
    code_challenge_method: 'S256',
    code_challenge: codeChallenge,
    state,
    scope: SPOTIFY_SCOPES.join(' '),
  });

  const authUrl = `${SPOTIFY_AUTH_URL}?${authParams.toString()}`;

  await new Promise<void>((resolve, reject) => {
    let settled = false;
    let timeoutId: NodeJS.Timeout | null = null;

    const cleanup = () => {
      if (timeoutId) {
        clearTimeout(timeoutId);
        timeoutId = null;
      }
      if (activeAuthServer === server) {
        activeAuthServer = null;
      }
      if (activeAuthAbort === abort) {
        activeAuthAbort = null;
      }
      server.close();
    };

    const finish = (err?: Error) => {
      if (settled) return;
      settled = true;
      cleanup();
      if (err) reject(err);
      else resolve();
    };

    const abort = () => {
      finish(new Error('新しいログイン処理が開始されたためキャンセルされました。'));
    };
    activeAuthAbort = abort;

    const server = http.createServer(async (req, res) => {
      try {
        const requestUrl = new URL(req.url || '/', `http://${SPOTIFY_REDIRECT_HOST}:${SPOTIFY_REDIRECT_PORT}`);
        if (requestUrl.pathname !== SPOTIFY_REDIRECT_PATH) {
          res.writeHead(404);
          res.end('Not Found');
          return;
        }

        const error = requestUrl.searchParams.get('error');
        const code = requestUrl.searchParams.get('code');
        const returnedState = requestUrl.searchParams.get('state');

        if (error) {
          res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end(renderCallbackPage('ログインがキャンセルされました', `エラー: ${error}`, true));
          finish(new Error(`Spotify認証エラー: ${error}`));
          return;
        }

        if (!code || returnedState !== state) {
          res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end(renderCallbackPage('認証に失敗しました', '不正なコールバックです。もう一度お試しください。', true));
          finish(new Error('Spotify認証のstate検証に失敗しました。'));
          return;
        }

        const tokens = await exchangeCodeForTokens(trimmedClientId, code, codeVerifier);
        saveTokens(tokens);

        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(
          renderCallbackPage(
            'Spotify と接続しました',
            'このタブを閉じて Spotify Mini Player に戻ってください。'
          )
        );
        finish();
      } catch (err) {
        const message = err instanceof Error ? err.message : '認証処理に失敗しました';
        res.writeHead(500, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(renderCallbackPage('認証エラー', message, true));
        finish(err instanceof Error ? err : new Error(message));
      }
    });

    server.on('error', (err) => {
      finish(new Error(`コールバックサーバーの起動に失敗しました (${SPOTIFY_REDIRECT_PORT}): ${err.message}`));
    });

    server.listen(SPOTIFY_REDIRECT_PORT, SPOTIFY_REDIRECT_HOST, () => {
      activeAuthServer = server;
      timeoutId = setTimeout(() => {
        finish(new Error('ログインがタイムアウトしました。再度お試しください。'));
      }, AUTH_TIMEOUT_MS);

      void shell.openExternal(authUrl);
    });
  });
}
