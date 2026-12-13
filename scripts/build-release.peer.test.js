import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { describe, it, expect } from 'vitest';

// Issue #1303, contract C1 with amendment 1: the published react and react-dom
// peer range is exactly ^19.0.0 (owner ruling R1: React 18 is dropped), not
// unioned with the range build-release.js scans from package.json. Runs the
// real release build (it writes the git-ignored dist-release/) and reads the
// config a consumer receives. process.cwd() is the repository root, as for
// every vitest run here.
describe('release peer dependencies (#1303)', () => {
  it('declares react and react-dom as exactly ^19.0.0', () => {
    const root = process.cwd();
    execFileSync(process.execPath, [path.join(root, 'scripts', 'build-release.js')], { cwd: root, stdio: 'pipe' });
    const config = JSON.parse(fs.readFileSync(path.join(root, 'dist-release', 'toolcrib.config.json'), 'utf-8'));
    expect(config.peerDependencies.react).toBe('^19.0.0');
    expect(config.peerDependencies['react-dom']).toBe('^19.0.0');
  }, 60_000);
});
