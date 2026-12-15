const fs = require('node:fs');
const path = require('node:path');

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function cleanOldReleases({ outDir, productName, currentVersion }) {
  if (!outDir || !productName || !currentVersion || !fs.existsSync(outDir)) {
    return [];
  }

  const pattern = new RegExp(
    `^${escapeRegExp(productName)}-(\\d+\\.\\d+\\.\\d+(?:-[0-9A-Za-z.-]+)?)-.+\\.(?:exe|blockmap|dmg|AppImage|deb|rpm|zip)$`,
    'i'
  );

  const entries = fs.readdirSync(outDir, { withFileTypes: true });
  const artifacts = [];
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const match = pattern.exec(entry.name);
    if (!match) continue;
    artifacts.push({ name: entry.name, version: match[1] });
  }

  const hasCurrentVersion = artifacts.some((item) => item.version === currentVersion);
  if (!hasCurrentVersion) {
    return [];
  }

  const removed = [];
  for (const item of artifacts) {
    if (item.version === currentVersion) continue;
    const targetPath = path.join(outDir, item.name);
    try {
      fs.unlinkSync(targetPath);
      removed.push(item.name);
    } catch (err) {
      console.warn(`[Clean] 旧ビルド成果物の削除に失敗しました (${item.name}):`, err.message);
    }
  }

  if (removed.length > 0) {
    console.log(`[Clean] 旧バージョンのビルド成果物を削除しました: ${removed.join(', ')}`);
  }
  return removed;
}

async function afterAllArtifactBuild(buildResult) {
  const rootDir = path.resolve(__dirname, '..');
  const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
  const outDir =
    (buildResult && buildResult.outDir) ||
    path.join(rootDir, (pkg.build && pkg.build.directories && pkg.build.directories.output) || 'release');
  const productName =
    (buildResult && buildResult.configuration && buildResult.configuration.productName) ||
    (pkg.build && pkg.build.productName) ||
    pkg.name;

  cleanOldReleases({
    outDir,
    productName,
    currentVersion: pkg.version,
  });

  return [];
}

exports.default = afterAllArtifactBuild;
exports.cleanOldReleases = cleanOldReleases;

if (require.main === module) {
  afterAllArtifactBuild().catch((err) => {
    console.error('[Clean] 旧ビルド成果物の削除中にエラーが発生しました:', err);
    process.exit(1);
  });
}
