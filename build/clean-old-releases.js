const fs = require('node:fs');
const path = require('node:path');

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function cleanOldReleases({ outDir, productName, currentVersion }) {
  if (!outDir || !productName || !currentVersion || !fs.existsSync(outDir)) {
    return [];
  }

  const extGroup = '(?:exe|blockmap|dmg|AppImage|deb|rpm|zip)';
  const currentPattern = new RegExp(
    `^${escapeRegExp(productName)}-${escapeRegExp(currentVersion)}-.+\\.${extGroup}$`,
    'i'
  );
  const anyVersionPattern = new RegExp(
    `^${escapeRegExp(productName)}-\\d+\\.\\d+\\.\\d+[^/\\\\]*-.+\\.${extGroup}$`,
    'i'
  );

  const entries = fs.readdirSync(outDir, { withFileTypes: true });
  const currentArtifacts = [];
  const oldArtifacts = [];
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    if (currentPattern.test(entry.name)) {
      currentArtifacts.push(entry.name);
    } else if (anyVersionPattern.test(entry.name)) {
      oldArtifacts.push(entry.name);
    }
  }

  if (currentArtifacts.length === 0) {
    return [];
  }

  const removed = [];
  for (const name of oldArtifacts) {
    const targetPath = path.join(outDir, name);
    try {
      fs.unlinkSync(targetPath);
      removed.push(name);
    } catch (err) {
      console.warn(`[Clean] 旧ビルド成果物の削除に失敗しました (${name}):`, err.message);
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
