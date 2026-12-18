const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

function findPythonCommand() {
  for (const candidate of ['python', 'python3', 'py']) {
    const res = spawnSync(candidate, ['--version'], { stdio: 'ignore' });
    if (res.status === 0) {
      return candidate;
    }
  }
  return null;
}

function writeVmpMeta(appOutDir, meta) {
  try {
    const resourcesDir = path.join(appOutDir, 'resources');
    if (fs.existsSync(resourcesDir)) {
      fs.writeFileSync(
        path.join(resourcesDir, 'vmp-meta.json'),
        JSON.stringify(meta, null, 2),
        'utf8'
      );
    }
  } catch (err) {
    console.warn('[EVS] vmp-meta.json の書き出しに失敗しました:', err.message);
  }
}

function parseDaysLeft(output) {
  const match = /(\d+)\s+days?\s+left/i.exec(output || '');
  if (!match) return null;
  const parsed = Number.parseInt(match[1], 10);
  return Number.isFinite(parsed) ? parsed : null;
}

exports.default = async function afterSign(context) {
  if (context.electronPlatformName !== 'win32') {
    return;
  }

  const appOutDir = context.appOutDir;
  const requireSign = process.env.REQUIRE_EVS_SIGN === '1';

  if (
    process.env.SKIP_EVS_SIGN === '1' ||
    (!requireSign && (process.env.GITHUB_ACTIONS === 'true' || process.env.CI === 'true'))
  ) {
    console.log('[EVS] CI / SKIP_EVS_SIGN 環境のため VMP 署名をスキップします。');
    writeVmpMeta(appOutDir, { signed: false, reason: 'skipped-ci' });
    return;
  }

  const pythonCmd = findPythonCommand();
  if (!pythonCmd) {
    const msg = '[EVS] Python が見つからないため VMP 署名をスキップしました。';
    if (requireSign) throw new Error(msg);
    console.warn(msg);
    writeVmpMeta(appOutDir, { signed: false, reason: 'no-python' });
    return;
  }

  const checkPkg = spawnSync(pythonCmd, ['-m', 'castlabs_evs.vmp', '--help'], {
    stdio: 'ignore',
  });
  if (checkPkg.status !== 0) {
    const msg =
      '[EVS] castlabs-evs がインストールされていないため VMP 署名をスキップしました (python -m pip install --upgrade castlabs-evs)。';
    if (requireSign) throw new Error(msg);
    console.warn(msg);
    writeVmpMeta(appOutDir, { signed: false, reason: 'no-evs-pkg' });
    return;
  }

  const accountName = process.env.EVS_ACCOUNT_NAME?.trim();
  const passwd = process.env.EVS_PASSWD;

  const args = ['-m', 'castlabs_evs.vmp', '--no-ask', 'sign-pkg'];
  if (accountName) {
    args.push('-A', accountName);
  }
  if (passwd) {
    args.push('-P', passwd);
  }
  args.push(appOutDir);

  console.log(`[EVS] Windows アプリの VMP 署名を実行します: ${appOutDir}`);
  const result = spawnSync(pythonCmd, args, {
    encoding: 'utf8',
    env: process.env,
  });

  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);

  if (result.status !== 0) {
    const msg =
      '[EVS] VMP 署名に失敗または未認証のためスキップされました（初回は `npm run evs:signup` で castLabs EVS アカウント登録が必要です）。';
    if (requireSign) {
      throw new Error(msg);
    }
    console.warn(`${msg} 未署名のままビルドを継続します。`);
    writeVmpMeta(appOutDir, { signed: false, reason: 'sign-failed' });
    return;
  }

  const combinedOutput = `${result.stdout || ''}\n${result.stderr || ''}`;
  const daysLeft = parseDaysLeft(combinedOutput);
  const now = new Date();
  const expiresAt =
    daysLeft !== null
      ? new Date(now.getTime() + daysLeft * 24 * 60 * 60 * 1000).toISOString()
      : null;

  writeVmpMeta(appOutDir, {
    signed: true,
    signedAt: now.toISOString(),
    daysLeftAtSign: daysLeft,
    expiresAt,
  });

  console.log('[EVS] Windows アプリの VMP 署名が完了しました。');
};
