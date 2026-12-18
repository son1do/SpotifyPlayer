// @vitest-environment node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { cleanOldReleases } from '../../build/clean-old-releases.js';

const rootDir = path.resolve(__dirname, '../..');
const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8')) as {
  build?: {
    afterPack?: string;
    afterSign?: string;
    afterAllArtifactBuild?: string;
    win?: {
      icon?: string;
      signExecutable?: boolean;
      signAndEditExecutable?: boolean;
    };
  };
};

describe('electron-builder VMP & icon config regression tests', () => {
  it('runs EVS VMP signing in afterSign (not afterPack) so rcedit icon embedding does not break VMP signature', () => {
    expect(pkg.build?.afterSign).toBe('./build/evs-sign.js');
    expect(pkg.build?.afterPack).toBeUndefined();
  });

  it('uses signExecutable: false instead of signAndEditExecutable: false so icon embedding and afterSign both run', () => {
    expect(pkg.build?.win?.signExecutable).toBe(false);
    expect(pkg.build?.win?.signAndEditExecutable).not.toBe(false);
  });

  it('keeps required Windows and Electron icon assets on disk', () => {
    expect(fs.existsSync(path.join(rootDir, 'build', 'icon.ico'))).toBe(true);
    expect(fs.existsSync(path.join(rootDir, 'build', 'icon.png'))).toBe(true);
  });

  it('registers afterAllArtifactBuild hook and removes older release artifacts only when current version exists', () => {
    expect(pkg.build?.afterAllArtifactBuild).toBe('./build/clean-old-releases.js');

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'smp-clean-release-'));
    try {
      const oldPortable = 'Spotify Mini Player-0.1.0-portable.exe';
      const oldSetup = 'Spotify Mini Player-0.1.0-setup.exe';
      const oldBlockmap = 'Spotify Mini Player-0.1.0-setup.exe.blockmap';
      const newPortable = 'Spotify Mini Player-0.1.1-portable.exe';
      const latestYml = 'latest.yml';

      for (const name of [oldPortable, oldSetup, oldBlockmap, latestYml]) {
        fs.writeFileSync(path.join(tmpDir, name), 'dummy');
      }

      // 現在バージョンの成果物がまだ無い場合は旧バージョンを削除しない
      expect(
        cleanOldReleases({
          outDir: tmpDir,
          productName: 'Spotify Mini Player',
          currentVersion: '0.1.1',
        })
      ).toEqual([]);
      expect(fs.existsSync(path.join(tmpDir, oldPortable))).toBe(true);

      // 現在バージョンの成果物が存在すれば旧バージョンのみ削除される（ハイフン複数含む現行名も誤削除しない）
      const newArchPortable = 'Spotify Mini Player-0.1.1-win-x64-portable.exe';
      fs.writeFileSync(path.join(tmpDir, newPortable), 'dummy');
      fs.writeFileSync(path.join(tmpDir, newArchPortable), 'dummy');
      const removed = cleanOldReleases({
        outDir: tmpDir,
        productName: 'Spotify Mini Player',
        currentVersion: '0.1.1',
      });
      expect(removed.sort()).toEqual([oldPortable, oldSetup, oldBlockmap].sort());
      expect(fs.existsSync(path.join(tmpDir, newPortable))).toBe(true);
      expect(fs.existsSync(path.join(tmpDir, newArchPortable))).toBe(true);
      expect(fs.existsSync(path.join(tmpDir, latestYml))).toBe(true);
      expect(fs.existsSync(path.join(tmpDir, oldPortable))).toBe(false);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
