const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const WARNING_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;
const rootDir = path.resolve(__dirname, '..');

function findPython() {
  for (const cmd of ['python', 'python3', 'py']) {
    const res = spawnSync(cmd, ['--version'], { stdio: 'ignore' });
    if (res.status === 0) return cmd;
  }
  return null;
}

function formatYmd(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function getAppUserDataDir() {
  if (process.platform === 'win32' && process.env.APPDATA) {
    return path.join(process.env.APPDATA, 'spotify-mini-player');
  }
  if (process.platform === 'darwin') {
    return path.join(os.homedir(), 'Library', 'Application Support', 'spotify-mini-player');
  }
  return path.join(os.homedir(), '.config', 'spotify-mini-player');
}

let hasIssue = false;

console.log('=== Spotify Mini Player: 署名・認証・環境ヘルスチェック ===\n');

// 1. Packaged Windows VMP Signature Metadata
const vmpMetaPath = path.join(rootDir, 'release', 'win-unpacked', 'resources', 'vmp-meta.json');
const unpackedExe = path.join(rootDir, 'release', 'win-unpacked', 'Spotify Mini Player.exe');
if (fs.existsSync(vmpMetaPath)) {
  try {
    const meta = JSON.parse(fs.readFileSync(vmpMetaPath, 'utf8'));
    if (!meta.signed) {
      console.log(`[WARN] VMP 署名 (release): 未署名 (${meta.reason || 'unknown'})`);
    } else if (meta.expiresAt) {
      const expMs = Date.parse(meta.expiresAt);
      if (Number.isNaN(expMs)) {
        console.log(`[WARN] VMP 署名 (release): 有効期限の形式が不正です (${meta.expiresAt})`);
        hasIssue = true;
      } else {
        const daysLeft = Math.ceil((expMs - Date.now()) / DAY_MS);
        const ymd = formatYmd(meta.expiresAt);
        if (daysLeft <= 0) {
          console.log(`[FAIL] VMP 署名 (release): 期限切れ (${ymd} に失効) → 再ビルドが必要です`);
          hasIssue = true;
        } else if (daysLeft <= WARNING_DAYS) {
          console.log(`[WARN] VMP 署名 (release): 残り ${daysLeft} 日 (${ymd} まで) → 早めの再ビルド推奨`);
          hasIssue = true;
        } else {
          console.log(`[ OK ] VMP 署名 (release): 有効（残り ${daysLeft} 日 / ${ymd} まで）`);
        }
      }
    } else {
      console.log('[ OK ] VMP 署名 (release): 署名済み（期限情報なし）');
    }
  } catch (err) {
    console.log(`[WARN] VMP 署名メタデータの読み込み失敗: ${err.message}`);
  }
} else if (fs.existsSync(unpackedExe)) {
  const sigExists = fs.existsSync(`${unpackedExe}.sig`);
  console.log(
    sigExists
      ? '[INFO] VMP 署名 (release): .sig 存在（次回再ビルドで期限メタデータが記録されます）'
      : '[WARN] VMP 署名 (release): .sig が見つかりません（未署名ビルド）'
  );
} else {
  console.log('[INFO] VMP 署名 (release): release/win-unpacked 未ビルド');
}

// 2. Local dev Electron VMP signature
const devElectronSig = path.join(rootDir, 'node_modules', 'electron', 'dist', 'electron.exe.sig');
if (fs.existsSync(devElectronSig)) {
  console.log('[ OK ] 開発用 Electron VMP 署名: electron.exe.sig あり');
} else {
  console.log('[INFO] 開発用 Electron VMP 署名: 未署名（単体再生デバッグ時は npm run evs:sign:dev）');
}

// 3. castLabs EVS CLI availability & verify-pkg
const pythonCmd = findPython();
if (!pythonCmd) {
  console.log('[WARN] Python / castlabs-evs: Python が見つかりません');
} else {
  const evsHelp = spawnSync(pythonCmd, ['-m', 'castlabs_evs.vmp', '--help'], { stdio: 'ignore' });
  if (evsHelp.status !== 0) {
    console.log('[WARN] castlabs-evs: 未インストール (python -m pip install --upgrade castlabs-evs)');
  } else {
    console.log('[ OK ] castlabs-evs CLI: 利用可能');
    if (fs.existsSync(unpackedExe)) {
      const verify = spawnSync(
        pythonCmd,
        ['-m', 'castlabs_evs.vmp', 'verify-pkg', path.join(rootDir, 'release', 'win-unpacked')],
        { encoding: 'utf8' }
      );
      if (verify.status === 0) {
        console.log('[ OK ] castlabs-evs verify-pkg: release/win-unpacked の署名検証に成功');
      } else {
        console.log('[WARN] castlabs-evs verify-pkg: release/win-unpacked の署名検証に失敗（未署名または破損）');
        hasIssue = true;
      }
    }
  }
}

// 4. Local App Settings & Tokens (existence and expiry only — never print secrets)
const userDataDir = getAppUserDataDir();
const settingsPath = path.join(userDataDir, 'settings.json');
const tokensPath = path.join(userDataDir, 'tokens.json');

if (fs.existsSync(settingsPath)) {
  try {
    const settings = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
    const hasClientId = Boolean(settings.clientId && String(settings.clientId).trim());
    console.log(
      hasClientId
        ? '[ OK ] Spotify Client ID: 設定済み'
        : '[WARN] Spotify Client ID: 未設定（設定画面または .env で設定してください）'
    );
  } catch {
    console.log('[WARN] settings.json: 読み込みエラー');
  }
} else {
  console.log('[INFO] settings.json: 未作成（アプリ未起動）');
}

if (fs.existsSync(tokensPath)) {
  console.log('[ OK ] Spotify 認証トークン: 保存済み（Refresh Token により自動更新）');
} else {
  console.log('[INFO] Spotify 認証トークン: 未ログイン');
}

console.log('');
if (hasIssue) {
  console.log('⚠️  期限切れ・要確認の項目があります。上記メッセージを確認してください。');
  process.exitCode = 1;
} else {
  console.log('✓ 期限切れや重大な問題は検出されませんでした。');
}
