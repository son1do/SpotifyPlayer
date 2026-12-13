// @vitest-environment node
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const rootDir = path.resolve(__dirname, '../..');
const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8')) as {
  build?: {
    afterPack?: string;
    afterSign?: string;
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
});
