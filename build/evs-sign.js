const { spawnSync } = require('node:child_process');

function findPythonCommand() {
  for (const candidate of ['python', 'python3', 'py']) {
    const res = spawnSync(candidate, ['--version'], { stdio: 'ignore' });
    if (res.status === 0) {
      return candidate;
    }
  }
  return null;
}

exports.default = async function afterSign(context) {
  if (context.electronPlatformName !== 'win32') {
    return;
  }

  if (
    process.env.SKIP_EVS_SIGN === '1' ||
    process.env.GITHUB_ACTIONS === 'true' ||
    process.env.CI === 'true'
  ) {
    console.log('[EVS] CI / SKIP_EVS_SIGN 環境のため VMP 署名をスキップします。');
    return;
  }

  const requireSign = process.env.REQUIRE_EVS_SIGN === '1';
  const pythonCmd = findPythonCommand();
  if (!pythonCmd) {
    const msg = '[EVS] Python が見つからないため VMP 署名をスキップしました。';
    if (requireSign) throw new Error(msg);
    console.warn(msg);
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
    return;
  }

  const appOutDir = context.appOutDir;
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
    stdio: 'inherit',
    env: process.env,
  });

  if (result.status !== 0) {
    const msg =
      '[EVS] VMP 署名に失敗または未認証のためスキップされました（初回は `npm run evs:signup` で castLabs EVS アカウント登録が必要です）。';
    if (requireSign) {
      throw new Error(msg);
    }
    console.warn(`${msg} 未署名のままビルドを継続します。`);
    return;
  }

  console.log('[EVS] Windows アプリの VMP 署名が完了しました。');
};
