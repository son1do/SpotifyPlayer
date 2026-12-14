// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  isAllowedPath,
  isSafePackageJsonChange,
  validateEditLimits,
  // @ts-expect-error ESM script without .d.ts
} from '../../scripts/ci-autofix.mjs';

describe('ci-autofix safety guards', () => {
  it('allows source and test files in normal mode', () => {
    expect(isAllowedPath('src/renderer/App.tsx')).toBe(true);
    expect(isAllowedPath('src/renderer/api/lyricsClient.test.ts')).toBe(true);
    expect(isAllowedPath('package.json')).toBe(false);
  });

  it('blocks forbidden files, auth/store files, and path traversal', () => {
    expect(isAllowedPath('.env')).toBe(false);
    expect(isAllowedPath('.github/workflows/ci.yml')).toBe(false);
    expect(isAllowedPath('../src/index.ts')).toBe(false);
    expect(isAllowedPath('package-lock.json')).toBe(false);
    expect(isAllowedPath('pnpm-lock.yaml')).toBe(false);
    expect(isAllowedPath('src/main/spotifyAuth.ts')).toBe(false);
    expect(isAllowedPath('src/main/store.ts')).toBe(false);
  });

  it('allows package.json only when dependency repair mode is enabled', () => {
    expect(isAllowedPath('package.json', { allowPackageJson: true })).toBe(true);
    expect(isAllowedPath('package-lock.json', { allowPackageJson: true })).toBe(false);
  });

  it('allows only existing dependency version updates in package.json', () => {
    const before = JSON.stringify({
      name: 'spotify-mini-player',
      scripts: { test: 'vitest run' },
      dependencies: { react: '^19.1.0' },
      devDependencies: {
        electron: 'https://github.com/castlabs/electron-releases/archive/refs/tags/v45.5.0%2Bwvcus.tar.gz',
      },
    });
    const safeAfter = JSON.stringify({
      name: 'spotify-mini-player',
      scripts: { test: 'vitest run' },
      dependencies: { react: '^19.1.1' },
      devDependencies: {
        electron: 'https://github.com/castlabs/electron-releases/archive/refs/tags/v45.5.0%2Bwvcus.tar.gz',
      },
    });
    expect(isSafePackageJsonChange(before, safeAfter)).toBe(true);
  });

  it('rejects scripts, build, overrides, new package additions, and new URL specifiers', () => {
    const before = JSON.stringify({
      name: 'spotify-mini-player',
      scripts: { test: 'vitest run' },
      build: { afterSign: './build/evs-sign.js' },
      dependencies: { foo: '^1.0.0' },
    });

    const scriptTampered = JSON.stringify({
      name: 'spotify-mini-player',
      scripts: { test: 'echo hacked' },
      build: { afterSign: './build/evs-sign.js' },
      dependencies: { foo: '^1.0.0' },
    });
    expect(isSafePackageJsonChange(before, scriptTampered)).toBe(false);

    const buildTampered = JSON.stringify({
      name: 'spotify-mini-player',
      scripts: { test: 'vitest run' },
      build: { afterPack: './evil.js' },
      dependencies: { foo: '^1.0.0' },
    });
    expect(isSafePackageJsonChange(before, buildTampered)).toBe(false);

    const newPkgAdded = JSON.stringify({
      name: 'spotify-mini-player',
      scripts: { test: 'vitest run' },
      build: { afterSign: './build/evs-sign.js' },
      dependencies: { foo: '^1.0.0', evil: '^1.0.0' },
    });
    expect(isSafePackageJsonChange(before, newPkgAdded)).toBe(false);

    const urlSpecifier = JSON.stringify({
      name: 'spotify-mini-player',
      scripts: { test: 'vitest run' },
      build: { afterSign: './build/evs-sign.js' },
      dependencies: { foo: 'https://example.com/evil.tgz' },
    });
    expect(isSafePackageJsonChange(before, urlSpecifier)).toBe(false);
  });

  it('enforces max file count and max diff lines limits', () => {
    const okEdits = [{ path: 'src/a.ts', target: 'a', replacement: 'b' }];
    expect(validateEditLimits(okEdits, { maxFiles: 2, maxDiffLines: 10 }).ok).toBe(true);

    const tooManyFiles = [
      { path: 'src/1.ts', target: 'a', replacement: 'b' },
      { path: 'src/2.ts', target: 'a', replacement: 'b' },
      { path: 'src/3.ts', target: 'a', replacement: 'b' },
    ];
    expect(validateEditLimits(tooManyFiles, { maxFiles: 2, maxDiffLines: 100 }).ok).toBe(false);

    const tooManyLines = [
      { path: 'src/1.ts', target: 'a\n'.repeat(15), replacement: 'b\n'.repeat(15) },
    ];
    expect(validateEditLimits(tooManyLines, { maxFiles: 5, maxDiffLines: 10 }).ok).toBe(false);
  });
});
