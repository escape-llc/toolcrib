import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { useTmpDir } from './helpers/tree.js';

// mergeCommand imports fetchRelease/fetchTestsRelease directly from
// lib/release.js — mock it at the module level (before importing
// mergeCommand) so both calls it makes (one for the currently-installed
// version, one for the target) resolve to fakes instead of hitting the
// network. github.js's resolveVersion is deliberately left unmocked here
// (unlike init.test.js) — every test in this file passes a concrete
// version string, and resolveVersion's real implementation is a pure,
// network-free pass-through for anything other than the literal string
// 'latest', so there's nothing to mock for these tests to stay offline.
vi.mock('../src/lib/release.js', () => ({
  fetchRelease: vi.fn(),
  fetchTestsRelease: vi.fn(),
}));

import { fetchRelease, fetchTestsRelease } from '../src/lib/release.js';
import { mergeCommand } from '../src/commands/merge.js';
import { buildManagedBlock } from '../src/lib/managedDocs.js';
import { newOxlintConfig, OXLINT_RANGE } from '../src/lib/lintConfig.js';
import * as p from '@clack/prompts';

/**
 * Matches the real shape returned by lib/release.js's fetchRelease — see
 * that file's own return statement. `config` only needs enough shape for
 * merge.js's own reads (it doesn't touch peerDependencies itself, but
 * keeping the field present avoids any accidental `undefined` access).
 */
function fakeRelease(version, files) {
  return {
    version,
    config: { peerDependencies: {} },
    readFile: (relPath) => {
      if (files[relPath] === undefined) throw new Error(`no such file in fake release: ${relPath}`);
      return files[relPath];
    },
    allFiles: () => Object.keys(files),
    cleanup: async () => {},
  };
}

/**
 * A NEW-shape release (#1001): the managed blocks are sourced from
 * ai-docs/blocks/<id>.md. The core block body is `coreBlock`; the other two
 * blocks are small distinct bodies. (An OLD-shape release has only CORE.md.)
 */
function newShapeFiles(coreBlock) {
  return {
    'index.ts': 'export {};\n',
    'ai-docs/CORE.md': coreBlock,
    'ai-docs/blocks/core.md': coreBlock,
    'ai-docs/blocks/new-app.md': 'New app block.\n',
    'ai-docs/blocks/refactor-app.md': 'Refactor block.\n',
  };
}

/** Find the written patch for a given relPath among writeAll()'s numbered filenames. */
function findPatchFor(patchDir, relPath) {
  const safeName = relPath.replace(/[/\\]/g, '-');
  const files = fs.readdirSync(patchDir);
  return files.find((f) => f.endsWith(`${safeName}.patch`));
}

describe('mergeCommand — lock file update (regression)', () => {
  let tmpDir;
  const tmp = useTmpDir('toolcrib-merge-test-', { chdir: true });

  beforeEach(() => {
    tmpDir = tmp.dir;

    // A minimal, already-installed v1.0.0 project — just enough for
    // mergeCommand's own reads (readLock, package.json for the imports
    // patch) to succeed.
    fs.writeFileSync(path.join(tmpDir, 'package.json'), JSON.stringify({ name: 'x', dependencies: {} }, null, 2) + '\n');
    fs.mkdirSync(path.join(tmpDir, 'toolcrib'), { recursive: true });
    fs.writeFileSync(path.join(tmpDir, 'toolcrib', 'index.ts'), 'export {};\n');
    fs.writeFileSync(
      path.join(tmpDir, 'toolcrib', '.toolcrib-lock.json'),
      JSON.stringify({ version: '1.0.0' }, null, 2) + '\n'
    );

    vi.resetAllMocks();
  });

  it('stages a .toolcrib-lock.json patch advancing to the target version', async () => {
    const oldRelease = fakeRelease('1.0.0', { 'index.ts': 'export {};\n' });
    const newRelease = fakeRelease('2.0.0', { 'index.ts': 'export {};\nexport const x = 1;\n' });
    fetchRelease.mockImplementation((v) => Promise.resolve(v === '1.0.0' ? oldRelease : newRelease));

    await mergeCommand({ version: '2.0.0' });

    const patchDir = path.join(tmpDir, 'toolcrib-patches');
    expect(fs.existsSync(patchDir)).toBe(true);

    const lockPatch = findPatchFor(patchDir, 'toolcrib/.toolcrib-lock.json');
    expect(lockPatch).toBeDefined();

    const patchContent = fs.readFileSync(path.join(patchDir, lockPatch), 'utf-8');
    expect(patchContent).toContain('-  "version": "1.0.0"');
    expect(patchContent).toContain('+  "version": "2.0.0"');
  });

  it("records the target release's provenance in the lock file", async () => {
    const oldRelease = fakeRelease('1.0.0', { 'index.ts': 'export {};\n' });
    const newRelease = { ...fakeRelease('2.0.0', { 'index.ts': 'export {};\nexport const x = 1;\n' }), provenance: 'sigstore' };
    fetchRelease.mockImplementation((v) => Promise.resolve(v === '1.0.0' ? oldRelease : newRelease));

    await mergeCommand({ version: '2.0.0' });

    const patchDir = path.join(tmpDir, 'toolcrib-patches');
    const patchContent = fs.readFileSync(path.join(patchDir, findPatchFor(patchDir, 'toolcrib/.toolcrib-lock.json')), 'utf-8');
    expect(patchContent).toContain('+  "provenance": "sigstore"');
  });

  it('does not stage a lock update when already on the target version', async () => {
    const sameRelease = fakeRelease('1.0.0', { 'index.ts': 'export {};\n' });
    fetchRelease.mockImplementation(() => Promise.resolve(sameRelease));

    await mergeCommand({ version: '1.0.0' });

    // Already-on-this-version is an early return in mergeCommand before any
    // patches are computed at all — no patches directory should appear.
    expect(fs.existsSync(path.join(tmpDir, 'toolcrib-patches'))).toBe(false);
  });
});

/** Matches the real shape returned by lib/release.js's fetchTestsRelease. */
function fakeTestsRelease(version, files, peerDependencies = {}) {
  return {
    version,
    config: { version, peerDependencies },
    readFile: (relPath) => {
      if (files[relPath] === undefined) throw new Error(`no such file in fake tests release: ${relPath}`);
      return files[relPath];
    },
    allFiles: () => Object.keys(files),
    cleanup: async () => {},
  };
}

describe('mergeCommand — --with-tests auto-continue', () => {
  let tmpDir;
  const tmp = useTmpDir('toolcrib-merge-tests-flag-test-', { chdir: true });

  beforeEach(() => {
    tmpDir = tmp.dir;

    fs.writeFileSync(path.join(tmpDir, 'package.json'), JSON.stringify({ name: 'x', dependencies: {} }, null, 2) + '\n');
    fs.mkdirSync(path.join(tmpDir, 'toolcrib', '__tests__'), { recursive: true });
    fs.writeFileSync(path.join(tmpDir, 'toolcrib', 'index.ts'), 'export {};\n');

    vi.resetAllMocks();
  });

  it('never calls fetchTestsRelease when the lock has no testsVersion (tests were never opted into)', async () => {
    fs.writeFileSync(
      path.join(tmpDir, 'toolcrib', '.toolcrib-lock.json'),
      JSON.stringify({ version: '1.0.0' }, null, 2) + '\n'
    );
    fetchRelease.mockImplementation((v) =>
      Promise.resolve(fakeRelease(v, { 'index.ts': 'export {};\n' }))
    );

    await mergeCommand({ version: '2.0.0' });

    expect(fetchTestsRelease).not.toHaveBeenCalled();
  });

  it('auto-fetches and diffs the test suite (no --with-tests-equivalent flag on merge itself) when testsVersion is set', async () => {
    fs.writeFileSync(
      path.join(tmpDir, 'toolcrib', '.toolcrib-lock.json'),
      JSON.stringify({ version: '1.0.0', testsVersion: '1.0.0' }, null, 2) + '\n'
    );
    fs.writeFileSync(path.join(tmpDir, 'toolcrib', '__tests__', 'Button.test.tsx'), 'expect(1).toBe(1);\n');

    fetchRelease.mockImplementation((v) => Promise.resolve(fakeRelease(v, { 'index.ts': 'export {};\n' })));
    fetchTestsRelease.mockImplementation((v) =>
      Promise.resolve(
        fakeTestsRelease(v, {
          '__tests__/Button.test.tsx': v === '1.0.0' ? 'expect(1).toBe(1);\n' : 'expect(1).toBe(1);\nexpect(2).toBe(2);\n',
        })
      )
    );

    await mergeCommand({ version: '2.0.0' });

    expect(fetchTestsRelease).toHaveBeenCalledWith('1.0.0'); // old side
    expect(fetchTestsRelease).toHaveBeenCalledWith('2.0.0'); // new side

    const patchDir = path.join(tmpDir, 'toolcrib-patches');
    const patch = findPatchFor(patchDir, 'toolcrib/__tests__/Button.test.tsx');
    expect(patch).toBeDefined();
    const patchContent = fs.readFileSync(path.join(patchDir, patch), 'utf-8');
    expect(patchContent).toContain('+expect(2).toBe(2);');
  });

  it('keeps a hand-edited vendored test file untouched (keep-local) the same as any other vendored file', async () => {
    fs.writeFileSync(
      path.join(tmpDir, 'toolcrib', '.toolcrib-lock.json'),
      JSON.stringify({ version: '1.0.0', testsVersion: '1.0.0' }, null, 2) + '\n'
    );
    fs.writeFileSync(
      path.join(tmpDir, 'toolcrib', '__tests__', 'Button.test.tsx'),
      'expect(1).toBe(1); // my own tweak\n'
    );

    fetchRelease.mockImplementation((v) => Promise.resolve(fakeRelease(v, { 'index.ts': 'export {};\n' })));
    fetchTestsRelease.mockImplementation((v) =>
      Promise.resolve(fakeTestsRelease(v, { '__tests__/Button.test.tsx': 'expect(1).toBe(1);\n' }))
    );

    await mergeCommand({ version: '2.0.0' });

    const patchDir = path.join(tmpDir, 'toolcrib-patches');
    expect(findPatchFor(patchDir, 'toolcrib/__tests__/Button.test.tsx')).toBeUndefined();
    expect(fs.readFileSync(path.join(tmpDir, 'toolcrib', '__tests__', 'Button.test.tsx'), 'utf-8')).toContain('my own tweak');
  });

  it('advances testsVersion in the lock file alongside version', async () => {
    fs.writeFileSync(
      path.join(tmpDir, 'toolcrib', '.toolcrib-lock.json'),
      JSON.stringify({ version: '1.0.0', testsVersion: '1.0.0' }, null, 2) + '\n'
    );
    fetchRelease.mockImplementation((v) => Promise.resolve(fakeRelease(v, { 'index.ts': 'export {};\n' })));
    fetchTestsRelease.mockImplementation((v) =>
      Promise.resolve(fakeTestsRelease(v, { '__tests__/Button.test.tsx': 'expect(1).toBe(1);\n' }))
    );

    await mergeCommand({ version: '2.0.0' });

    const patchDir = path.join(tmpDir, 'toolcrib-patches');
    const lockPatch = findPatchFor(patchDir, 'toolcrib/.toolcrib-lock.json');
    const patchContent = fs.readFileSync(path.join(patchDir, lockPatch), 'utf-8');
    expect(patchContent).toContain('+  "testsVersion": "2.0.0"');
  });

  it('keeps .toolcrib-tests-config.json in sync alongside the test files themselves', async () => {
    fs.writeFileSync(
      path.join(tmpDir, 'toolcrib', '.toolcrib-lock.json'),
      JSON.stringify({ version: '1.0.0', testsVersion: '1.0.0' }, null, 2) + '\n'
    );
    fetchRelease.mockImplementation((v) => Promise.resolve(fakeRelease(v, { 'index.ts': 'export {};\n' })));
    fetchTestsRelease.mockImplementation((v) =>
      Promise.resolve(
        fakeTestsRelease(v, { '__tests__/Button.test.tsx': 'expect(1).toBe(1);\n' }, { vitest: '^5.0.0' })
      )
    );

    await mergeCommand({ version: '2.0.0' });

    const patchDir = path.join(tmpDir, 'toolcrib-patches');
    const configPatch = findPatchFor(patchDir, 'toolcrib/.toolcrib-tests-config.json');
    expect(configPatch).toBeDefined();
    const patchContent = fs.readFileSync(path.join(patchDir, configPatch), 'utf-8');
    expect(patchContent).toContain('"vitest": "^5.0.0"');
  });

  it('cleans up every already-fulfilled release if a sibling fetch rejects (regression: Promise.all previously leaked them)', async () => {
    fs.writeFileSync(
      path.join(tmpDir, 'toolcrib', '.toolcrib-lock.json'),
      JSON.stringify({ version: '1.0.0', testsVersion: '1.0.0' }, null, 2) + '\n'
    );

    const cleanedUp = [];
    fetchRelease.mockImplementation((v) =>
      Promise.resolve({
        ...fakeRelease(v, { 'index.ts': 'export {};\n' }),
        cleanup: async () => {
          cleanedUp.push(`release:${v}`);
        },
      })
    );
    fetchTestsRelease.mockImplementation((v) => {
      // The old-side tests fetch succeeds; the new-side one rejects --
      // exercises the real "some settled, one didn't" shape Promise.all
      // can't recover from.
      if (v === '2.0.0') return Promise.reject(new Error('tests fetch failed'));
      return Promise.resolve({
        ...fakeTestsRelease(v, { '__tests__/Button.test.tsx': 'expect(1).toBe(1);\n' }),
        cleanup: async () => {
          cleanedUp.push(`tests:${v}`);
        },
      });
    });

    await expect(mergeCommand({ version: '2.0.0' })).rejects.toThrow('tests fetch failed');

    // Both real fetchRelease calls (old + new core) and the one fulfilled
    // fetchTestsRelease call must all have been cleaned up, even though
    // the whole operation ultimately failed.
    expect(cleanedUp.sort()).toEqual(['release:1.0.0', 'release:2.0.0', 'tests:1.0.0'].sort());
  });
});

// classify() itself isn't exported (only mergeCommand is) — these exercise
// its full four-way outcome matrix (unchanged / safe-update / keep-local /
// conflict) indirectly, the only way it's reachable, for a normal file that
// still exists in the target release. The "removed upstream" describe block
// above covers the two outcomes reachable through that separate code path
// (safe-update -> delete, conflict); this covers the other loop.
describe('mergeCommand — classify() outcomes for a normal file update', () => {
  let tmpDir;
  const tmp = useTmpDir('toolcrib-merge-classify-test-', { chdir: true });

  beforeEach(() => {
    tmpDir = tmp.dir;

    fs.writeFileSync(path.join(tmpDir, 'package.json'), JSON.stringify({ name: 'x', dependencies: {} }, null, 2) + '\n');
    fs.mkdirSync(path.join(tmpDir, 'toolcrib'), { recursive: true });
    fs.writeFileSync(
      path.join(tmpDir, 'toolcrib', '.toolcrib-lock.json'),
      JSON.stringify({ version: '1.0.0' }, null, 2) + '\n'
    );

    vi.resetAllMocks();
  });

  it('unchanged: proposes nothing when local matches the original and upstream did not change it', async () => {
    fs.writeFileSync(path.join(tmpDir, 'toolcrib', 'widget.ts'), 'export const widget = 1;\n');
    const oldRelease = fakeRelease('1.0.0', { 'widget.ts': 'export const widget = 1;\n' });
    const newRelease = fakeRelease('2.0.0', { 'widget.ts': 'export const widget = 1;\n' });
    fetchRelease.mockImplementation((v) => Promise.resolve(v === '1.0.0' ? oldRelease : newRelease));

    await mergeCommand({ version: '2.0.0' });

    const patchDir = path.join(tmpDir, 'toolcrib-patches');
    // Only the lock file bump should be staged — nothing for widget.ts.
    expect(findPatchFor(patchDir, 'toolcrib/widget.ts')).toBeUndefined();
    expect(findPatchFor(patchDir, 'toolcrib/widget.ts.upstream-diff')).toBeUndefined();
    expect(fs.readFileSync(path.join(tmpDir, 'toolcrib', 'widget.ts'), 'utf-8')).toBe('export const widget = 1;\n');
  });

  it('safe-update: proposes a clean update patch when local is untouched but upstream changed the file', async () => {
    fs.writeFileSync(path.join(tmpDir, 'toolcrib', 'widget.ts'), 'export const widget = 1;\n');
    const oldRelease = fakeRelease('1.0.0', { 'widget.ts': 'export const widget = 1;\n' });
    const newRelease = fakeRelease('2.0.0', { 'widget.ts': 'export const widget = 2;\n' });
    fetchRelease.mockImplementation((v) => Promise.resolve(v === '1.0.0' ? oldRelease : newRelease));

    await mergeCommand({ version: '2.0.0' });

    const patchDir = path.join(tmpDir, 'toolcrib-patches');
    const patch = findPatchFor(patchDir, 'toolcrib/widget.ts');
    expect(patch).toBeDefined();
    expect(findPatchFor(patchDir, 'toolcrib/widget.ts.upstream-diff')).toBeUndefined();

    const patchContent = fs.readFileSync(path.join(patchDir, patch), 'utf-8');
    expect(patchContent).toContain('-export const widget = 1;');
    expect(patchContent).toContain('+export const widget = 2;');
    // Not applied to disk by merge itself — only staged as a patch for `apply`.
    expect(fs.readFileSync(path.join(tmpDir, 'toolcrib', 'widget.ts'), 'utf-8')).toBe('export const widget = 1;\n');
  });

  it('keep-local: proposes nothing when local was customized but upstream left the file alone', async () => {
    fs.writeFileSync(path.join(tmpDir, 'toolcrib', 'widget.ts'), 'export const widget = 1; // my own tweak\n');
    const oldRelease = fakeRelease('1.0.0', { 'widget.ts': 'export const widget = 1;\n' });
    const newRelease = fakeRelease('2.0.0', { 'widget.ts': 'export const widget = 1;\n' });
    fetchRelease.mockImplementation((v) => Promise.resolve(v === '1.0.0' ? oldRelease : newRelease));

    await mergeCommand({ version: '2.0.0' });

    const patchDir = path.join(tmpDir, 'toolcrib-patches');
    expect(findPatchFor(patchDir, 'toolcrib/widget.ts')).toBeUndefined();
    expect(findPatchFor(patchDir, 'toolcrib/widget.ts.upstream-diff')).toBeUndefined();
    // The local customization is left completely untouched.
    expect(fs.readFileSync(path.join(tmpDir, 'toolcrib', 'widget.ts'), 'utf-8')).toBe('export const widget = 1; // my own tweak\n');
  });

  it('conflict: overlapping edits stage the file with markers plus a note in the staging folder, never in the kit', async () => {
    fs.writeFileSync(path.join(tmpDir, 'toolcrib', 'widget.ts'), 'export const widget = 1; // my own tweak\n');
    const oldRelease = fakeRelease('1.0.0', { 'widget.ts': 'export const widget = 1;\n' });
    const newRelease = fakeRelease('2.0.0', { 'widget.ts': 'export const widget = 2;\n' });
    fetchRelease.mockImplementation((v) => Promise.resolve(v === '1.0.0' ? oldRelease : newRelease));

    await mergeCommand({ version: '2.0.0' });

    const patchDir = path.join(tmpDir, 'toolcrib-patches');
    const patch = findPatchFor(patchDir, 'toolcrib/widget.ts');
    expect(patch).toBeDefined();
    const patchContent = fs.readFileSync(path.join(patchDir, patch), 'utf-8');
    expect(patchContent).toContain('<<<<<<< local');
    expect(patchContent).toContain('>>>>>>> v2.0.0');
    const note = fs.readFileSync(path.join(patchDir, 'conflicts', 'widget.ts.md'), 'utf-8');
    expect(note).toContain('Both your project and upstream changed this file');
    expect(findPatchFor(patchDir, 'toolcrib/widget.ts.upstream-diff')).toBeUndefined();
    // merge itself never touches the working tree
    expect(fs.readFileSync(path.join(tmpDir, 'toolcrib', 'widget.ts'), 'utf-8')).toBe('export const widget = 1; // my own tweak\n');
  });

  it('converged: proposes nothing and reports no conflict when local already matches the updated upstream file', async () => {
    fs.writeFileSync(path.join(tmpDir, 'toolcrib', 'widget.ts'), 'export const widget = 2;\n');
    const oldRelease = fakeRelease('1.0.0', { 'widget.ts': 'export const widget = 1;\n' });
    const newRelease = fakeRelease('2.0.0', { 'widget.ts': 'export const widget = 2;\n' });
    fetchRelease.mockImplementation((v) => Promise.resolve(v === '1.0.0' ? oldRelease : newRelease));

    await mergeCommand({ version: '2.0.0' });

    const patchDir = path.join(tmpDir, 'toolcrib-patches');
    expect(findPatchFor(patchDir, 'toolcrib/widget.ts')).toBeUndefined();
    expect(findPatchFor(patchDir, 'toolcrib/widget.ts.upstream-diff')).toBeUndefined();
    expect(fs.readFileSync(path.join(tmpDir, 'toolcrib', 'widget.ts'), 'utf-8')).toBe('export const widget = 2;\n');
  });

  it('converged: still treats a CRLF-only difference from the updated upstream file as converged, not a conflict', async () => {
    fs.writeFileSync(path.join(tmpDir, 'toolcrib', 'widget.ts'), 'export const widget = 2;\r\n');
    const oldRelease = fakeRelease('1.0.0', { 'widget.ts': 'export const widget = 1;\n' });
    const newRelease = fakeRelease('2.0.0', { 'widget.ts': 'export const widget = 2;\n' });
    fetchRelease.mockImplementation((v) => Promise.resolve(v === '1.0.0' ? oldRelease : newRelease));

    await mergeCommand({ version: '2.0.0' });

    const patchDir = path.join(tmpDir, 'toolcrib-patches');
    expect(findPatchFor(patchDir, 'toolcrib/widget.ts')).toBeUndefined();
    expect(findPatchFor(patchDir, 'toolcrib/widget.ts.upstream-diff')).toBeUndefined();
  });
});

describe('mergeCommand — files removed upstream', () => {
  let tmpDir;
  const tmp = useTmpDir('toolcrib-merge-removed-test-', { chdir: true });

  beforeEach(() => {
    tmpDir = tmp.dir;

    fs.writeFileSync(path.join(tmpDir, 'package.json'), JSON.stringify({ name: 'x', dependencies: {} }, null, 2) + '\n');
    fs.mkdirSync(path.join(tmpDir, 'toolcrib', 'theme'), { recursive: true });
    fs.writeFileSync(path.join(tmpDir, 'toolcrib', 'index.ts'), 'export {};\n');
    fs.writeFileSync(
      path.join(tmpDir, 'toolcrib', '.toolcrib-lock.json'),
      JSON.stringify({ version: '1.0.0' }, null, 2) + '\n'
    );

    vi.resetAllMocks();
  });

  it('proposes deleting a file that is unmodified locally and removed upstream', async () => {
    fs.writeFileSync(path.join(tmpDir, 'toolcrib', 'theme', 'useAnimatedMount.ts'), 'export function useAnimatedMount() {}\n');

    const oldRelease = fakeRelease('1.0.0', {
      'index.ts': 'export {};\n',
      'theme/useAnimatedMount.ts': 'export function useAnimatedMount() {}\n',
    });
    const newRelease = fakeRelease('2.0.0', { 'index.ts': 'export {};\n' });
    fetchRelease.mockImplementation((v) => Promise.resolve(v === '1.0.0' ? oldRelease : newRelease));

    await mergeCommand({ version: '2.0.0' });

    const patchDir = path.join(tmpDir, 'toolcrib-patches');
    const deletionPatch = findPatchFor(patchDir, 'toolcrib/theme/useAnimatedMount.ts');
    expect(deletionPatch).toBeDefined();

    const patchContent = fs.readFileSync(path.join(patchDir, deletionPatch), 'utf-8');
    expect(patchContent).toContain('/dev/null');
    expect(patchContent).toContain('-export function useAnimatedMount() {}');
  });

  it('flags a conflict instead of silently deleting a file that was modified locally and removed upstream', async () => {
    fs.writeFileSync(
      path.join(tmpDir, 'toolcrib', 'theme', 'useAnimatedMount.ts'),
      'export function useAnimatedMount() { /* my own tweak */ }\n'
    );

    const oldRelease = fakeRelease('1.0.0', {
      'index.ts': 'export {};\n',
      'theme/useAnimatedMount.ts': 'export function useAnimatedMount() {}\n',
    });
    const newRelease = fakeRelease('2.0.0', { 'index.ts': 'export {};\n' });
    fetchRelease.mockImplementation((v) => Promise.resolve(v === '1.0.0' ? oldRelease : newRelease));

    await mergeCommand({ version: '2.0.0' });

    const patchDir = path.join(tmpDir, 'toolcrib-patches');
    // No deletion patch — the modified file is left untouched, and a
    // conflict note is staged instead (same shape as any other conflict).
    expect(findPatchFor(patchDir, 'toolcrib/theme/useAnimatedMount.ts')).toBeUndefined();
    expect(findPatchFor(patchDir, 'toolcrib/theme/useAnimatedMount.ts.upstream-diff')).toBeUndefined();
    const notePath = path.join(patchDir, 'conflicts', 'theme', 'useAnimatedMount.ts.md');
    expect(fs.existsSync(notePath)).toBe(true);

    const patchContent = fs.readFileSync(notePath, 'utf-8');
    expect(patchContent).toContain('removed upstream');
    expect(fs.readFileSync(path.join(tmpDir, 'toolcrib', 'theme', 'useAnimatedMount.ts'), 'utf-8')).toContain('my own tweak');
  });

  it('proposes nothing for a file removed upstream that is already absent locally', async () => {
    // No useAnimatedMount.ts written to disk this time.
    const oldRelease = fakeRelease('1.0.0', {
      'index.ts': 'export {};\n',
      'theme/useAnimatedMount.ts': 'export function useAnimatedMount() {}\n',
    });
    const newRelease = fakeRelease('2.0.0', { 'index.ts': 'export {};\n' });
    fetchRelease.mockImplementation((v) => Promise.resolve(v === '1.0.0' ? oldRelease : newRelease));

    await mergeCommand({ version: '2.0.0' });

    const patchDir = path.join(tmpDir, 'toolcrib-patches');
    expect(findPatchFor(patchDir, 'toolcrib/theme/useAnimatedMount.ts')).toBeUndefined();
    expect(findPatchFor(patchDir, 'toolcrib/theme/useAnimatedMount.ts.upstream-diff')).toBeUndefined();
  });
});

// mergeManagedBlocks() runs the same classify() logic as the vendored-file
// loop above, but against <!-- toolcrib:managed:... --> blocks inside the
// user's own AGENTS.md/CLAUDE.md instead of whole files under ./toolcrib/
// — a separate code path (also not exported; only reachable through
// mergeCommand) with its own four-way outcome matrix worth the same direct
// coverage as the vendored-file one.
describe('mergeCommand — managed block (AGENTS.md) outcomes', () => {
  let tmpDir;
  const tmp = useTmpDir('toolcrib-merge-managed-test-', { chdir: true });

  beforeEach(() => {
    tmpDir = tmp.dir;

    fs.writeFileSync(path.join(tmpDir, 'package.json'), JSON.stringify({ name: 'x', dependencies: {} }, null, 2) + '\n');
    fs.mkdirSync(path.join(tmpDir, 'toolcrib'), { recursive: true });
    fs.writeFileSync(
      path.join(tmpDir, 'toolcrib', '.toolcrib-lock.json'),
      JSON.stringify({ version: '1.0.0' }, null, 2) + '\n'
    );

    vi.resetAllMocks();
  });

  it('unchanged: when content is identical, the only proposed change is the fence version header', async () => {
    const original = '# Core\nOriginal rules.\n';
    fs.writeFileSync(
      path.join(tmpDir, 'AGENTS.md'),
      `# My Project\n\n${buildManagedBlock('core', '1.0.0', original)}\n`
    );
    const oldRelease = fakeRelease('1.0.0', { 'index.ts': 'export {};\n', 'ai-docs/CORE.md': original });
    const newRelease = fakeRelease('2.0.0', newShapeFiles(original));
    fetchRelease.mockImplementation((v) => Promise.resolve(v === '1.0.0' ? oldRelease : newRelease));

    await mergeCommand({ version: '2.0.0' });

    const patchDir = path.join(tmpDir, 'toolcrib-patches');
    const patch = findPatchFor(patchDir, 'AGENTS.md');
    expect(patch).toBeDefined();
    const changed = fs
      .readFileSync(path.join(patchDir, patch), 'utf-8')
      .split('\n')
      .filter((l) => /^[+-][^+-]/.test(l));
    expect(changed).toHaveLength(2);
    expect(changed[0]).toContain('version=1.0.0');
    expect(changed[1]).toContain('version=2.0.0');
  });

  it('safe-update: updates the block to the new version/content when it was never hand-edited', async () => {
    const original = '# Core\nOriginal rules.\n';
    const updated = '# Core\nUpdated rules.\n';
    fs.writeFileSync(
      path.join(tmpDir, 'AGENTS.md'),
      `# My Project\n\n${buildManagedBlock('core', '1.0.0', original)}\n`
    );
    const oldRelease = fakeRelease('1.0.0', { 'index.ts': 'export {};\n', 'ai-docs/CORE.md': original });
    const newRelease = fakeRelease('2.0.0', newShapeFiles(updated));
    fetchRelease.mockImplementation((v) => Promise.resolve(v === '1.0.0' ? oldRelease : newRelease));

    await mergeCommand({ version: '2.0.0' });

    const patchDir = path.join(tmpDir, 'toolcrib-patches');
    const patch = findPatchFor(patchDir, 'AGENTS.md');
    expect(patch).toBeDefined();
    const patchContent = fs.readFileSync(path.join(patchDir, patch), 'utf-8');
    expect(patchContent).toContain('Updated rules.');
    expect(patchContent).toContain('version=2.0.0');
  });

  it('keep-local: proposes nothing when the block was hand-edited but upstream left the doc alone', async () => {
    const original = '# Core\nOriginal rules.\n';
    const handEdited = '# Core\nOriginal rules, plus my own note.\n';
    fs.writeFileSync(
      path.join(tmpDir, 'AGENTS.md'),
      `# My Project\n\n${buildManagedBlock('core', '1.0.0', handEdited)}\n`
    );
    const oldRelease = fakeRelease('1.0.0', { 'index.ts': 'export {};\n', 'ai-docs/CORE.md': original });
    const newRelease = fakeRelease('2.0.0', newShapeFiles(original));
    fetchRelease.mockImplementation((v) => Promise.resolve(v === '1.0.0' ? oldRelease : newRelease));

    await mergeCommand({ version: '2.0.0' });

    const patchDir = path.join(tmpDir, 'toolcrib-patches');
    expect(findPatchFor(patchDir, 'AGENTS.md')).toBeUndefined();
    expect(fs.readFileSync(path.join(tmpDir, 'AGENTS.md'), 'utf-8')).toContain('plus my own note');
  });

  it('conflict: stages a managed-block upstream-diff note when both the block and upstream changed', async () => {
    const original = '# Core\nOriginal rules.\n';
    const handEdited = '# Core\nOriginal rules, plus my own note.\n';
    const updated = '# Core\nUpdated rules.\n';
    fs.writeFileSync(
      path.join(tmpDir, 'AGENTS.md'),
      `# My Project\n\n${buildManagedBlock('core', '1.0.0', handEdited)}\n`
    );
    const oldRelease = fakeRelease('1.0.0', { 'index.ts': 'export {};\n', 'ai-docs/CORE.md': original });
    const newRelease = fakeRelease('2.0.0', newShapeFiles(updated));
    fetchRelease.mockImplementation((v) => Promise.resolve(v === '1.0.0' ? oldRelease : newRelease));

    await mergeCommand({ version: '2.0.0' });

    const patchDir = path.join(tmpDir, 'toolcrib-patches');
    expect(findPatchFor(patchDir, 'AGENTS.md')).toBeUndefined();
    const notePath = path.join(patchDir, 'conflicts', 'AGENTS.md.managed-core.md');
    expect(fs.existsSync(notePath)).toBe(true);
    const patchContent = fs.readFileSync(notePath, 'utf-8');
    expect(patchContent).toContain('edited locally AND changed upstream');
    // The file on disk is untouched — the hand-edited block stays exactly as-is.
    expect(fs.readFileSync(path.join(tmpDir, 'AGENTS.md'), 'utf-8')).toContain('plus my own note');
  });

  it('converged: advances the block version without a conflict when the hand-edited block already matches the new upstream doc', async () => {
    const original = '# Core\nOriginal rules.\n';
    const updated = '# Core\nUpdated rules.\n';
    fs.writeFileSync(
      path.join(tmpDir, 'AGENTS.md'),
      `# My Project\n\n${buildManagedBlock('core', '1.0.0', updated)}\n`
    );
    const oldRelease = fakeRelease('1.0.0', { 'index.ts': 'export {};\n', 'ai-docs/CORE.md': original });
    const newRelease = fakeRelease('2.0.0', newShapeFiles(updated));
    fetchRelease.mockImplementation((v) => Promise.resolve(v === '1.0.0' ? oldRelease : newRelease));

    await mergeCommand({ version: '2.0.0' });

    const patchDir = path.join(tmpDir, 'toolcrib-patches');
    expect(findPatchFor(patchDir, 'AGENTS.md.managed-core.upstream-diff')).toBeUndefined();
    const patch = findPatchFor(patchDir, 'AGENTS.md');
    expect(patch).toBeDefined();
    const patchContent = fs.readFileSync(path.join(patchDir, patch), 'utf-8');
    expect(patchContent).toContain('+<!-- toolcrib:managed:core:start version=2.0.0 -->');
    expect(patchContent).toContain('-<!-- toolcrib:managed:core:start version=1.0.0 -->');
  });
});

describe('mergeCommand — peerDependencies (#835)', () => {
  const tmp = useTmpDir('toolcrib-merge-peers-test-', { chdir: true });
  let tmpDir;

  const releaseWithPeers = (version, peerDependencies) => ({
    ...fakeRelease(version, { 'index.ts': 'export {};\n' }),
    config: { peerDependencies },
  });

  const setup = (pkg) => {
    fs.writeFileSync(path.join(tmpDir, 'package.json'), JSON.stringify(pkg, null, 2) + '\n');
  };

  const run = async (oldPeers, newPeers) => {
    const oldRelease = releaseWithPeers('1.0.0', oldPeers);
    const newRelease = releaseWithPeers('2.0.0', newPeers);
    fetchRelease.mockImplementation((v) => Promise.resolve(v === '1.0.0' ? oldRelease : newRelease));
    await mergeCommand({ version: '2.0.0' });
    const patchDir = path.join(tmpDir, 'toolcrib-patches');
    const pkgPatch = findPatchFor(patchDir, 'package.json');
    return pkgPatch ? fs.readFileSync(path.join(patchDir, pkgPatch), 'utf-8') : undefined;
  };

  beforeEach(() => {
    tmpDir = tmp.dir;
    fs.mkdirSync(path.join(tmpDir, 'toolcrib'), { recursive: true });
    fs.writeFileSync(path.join(tmpDir, 'toolcrib', 'index.ts'), 'export {};\n');
    fs.writeFileSync(path.join(tmpDir, 'toolcrib', '.toolcrib-lock.json'), JSON.stringify({ version: '1.0.0' }, null, 2) + '\n');
    // Lint rules already wired, so these tests stay about peer dependencies.
    fs.writeFileSync(path.join(tmpDir, '.oxlintrc.json'), newOxlintConfig());
    vi.resetAllMocks();
    process.exitCode = undefined;
  });

  afterEach(() => {
    process.exitCode = undefined;
  });

  it('stages a peer dependency the new release introduced, in the same single package.json patch as the imports entry', async () => {
    setup({ name: 'x', dependencies: { react: '^19.0.0' } });
    const patch = await run({ react: '^19.0.0' }, { react: '^19.0.0', '@base-ui/react': '^1.0.0' });
    expect(patch).toContain('+    "@base-ui/react": "^1.0.0"');
    expect(patch).toContain('#toolcrib');
  });

  it('proposes nothing for a peer the project already satisfies', async () => {
    setup({ name: 'x', dependencies: { react: '^19.2.0' }, imports: { '#toolcrib': './toolcrib/index.ts' } });
    const patch = await run({ react: '^19.0.0' }, { react: '^19.0.0' });
    expect(patch).toBeUndefined();
  });

  it('reports a peer whose version range conflicts, without staging it, and sets a failing exit code', async () => {
    setup({ name: 'x', dependencies: { react: '^17.0.0' }, imports: { '#toolcrib': './toolcrib/index.ts' } });
    const patch = await run({ react: '^19.0.0' }, { react: '^19.0.0' });
    expect(patch).toBeUndefined();
    expect(process.exitCode).toBe(1);
  });

  it('never removes a dependency the new release no longer lists', async () => {
    setup({ name: 'x', dependencies: { 'radix-ui': '^1.0.0' }, imports: { '#toolcrib': './toolcrib/index.ts' } });
    const patch = await run({ 'radix-ui': '^1.0.0' }, {});
    expect(patch).toBeUndefined();
  });
});

describe('mergeCommand — raising overlapping dependency ranges (#1412)', () => {
  const tmp = useTmpDir('toolcrib-merge-raise-test-', { chdir: true });
  let tmpDir;

  const setup = (pkg) => {
    fs.writeFileSync(
      path.join(tmpDir, 'package.json'),
      JSON.stringify({ name: 'x', imports: { '#toolcrib': './toolcrib/index.ts' }, ...pkg }, null, 2) + '\n'
    );
  };

  const readPkgPatch = () => {
    const patchDir = path.join(tmpDir, 'toolcrib-patches');
    if (!fs.existsSync(patchDir)) return undefined;
    const file = findPatchFor(patchDir, 'package.json');
    return file ? fs.readFileSync(path.join(patchDir, file), 'utf-8') : undefined;
  };

  const run = async (peers, { testsPeers } = {}) => {
    const withPeers = (version) => ({
      ...fakeRelease(version, { 'index.ts': 'export {};\n' }),
      config: { peerDependencies: peers },
    });
    fetchRelease.mockImplementation((v) => Promise.resolve(withPeers(v)));
    if (testsPeers) {
      fetchTestsRelease.mockImplementation((v) =>
        Promise.resolve(fakeTestsRelease(v, { '__tests__/Button.test.tsx': 'export {};\n' }, testsPeers))
      );
    }
    await mergeCommand({ version: '2.0.0' });
  };

  beforeEach(() => {
    tmpDir = tmp.dir;
    fs.mkdirSync(path.join(tmpDir, 'toolcrib', '__tests__'), { recursive: true });
    fs.writeFileSync(path.join(tmpDir, 'toolcrib', 'index.ts'), 'export {};\n');
    fs.writeFileSync(path.join(tmpDir, 'toolcrib', '__tests__', 'Button.test.tsx'), 'export {};\n');
    // Lint rules already wired, so a raise is the only possible package.json change.
    fs.writeFileSync(path.join(tmpDir, '.oxlintrc.json'), newOxlintConfig());
    vi.resetAllMocks();
    process.exitCode = undefined;
  });

  afterEach(() => {
    process.exitCode = undefined;
  });

  const writeLock = (lock) =>
    fs.writeFileSync(path.join(tmpDir, 'toolcrib', '.toolcrib-lock.json'), JSON.stringify(lock, null, 2) + '\n');

  it('a raise alone is enough to stage a package.json patch holding the raised range', async () => {
    writeLock({ version: '1.0.0' });
    setup({ dependencies: { 'react-aria-components': '^1.20.0' } });
    await run({ 'react-aria-components': '^1.23.0' });

    const patch = readPkgPatch();
    expect(patch).toBeDefined();
    expect(patch).toContain('+    "react-aria-components": "^1.23.0"');
    expect(patch).toContain('-    "react-aria-components": "^1.20.0"');
  });

  it('lists an oxlint raise staged by lint wiring (no lint config, oxlint ^1.0.0 declared)', async () => {
    writeLock({ version: '1.0.0' });
    fs.rmSync(path.join(tmpDir, '.oxlintrc.json')); // no lint config: detection returns none
    setup({ devDependencies: { oxlint: '^1.0.0' } });
    const info = vi.spyOn(p.log, 'info').mockImplementation(() => {});
    try {
      await run({});
      expect(readPkgPatch()).toContain(`+    "oxlint": "${OXLINT_RANGE}"`);
      const listed = info.mock.calls.map((c) => String(c[0])).join('\n');
      expect(listed).toContain(`oxlint: ^1.0.0 -> ${OXLINT_RANGE}`);
    } finally {
      info.mockRestore();
    }
  });

  it('proposes nothing when the declared range is already a subset', async () => {
    writeLock({ version: '1.0.0' });
    setup({ dependencies: { 'react-aria-components': '^1.24.0' } });
    await run({ 'react-aria-components': '^1.23.0' });
    expect(readPkgPatch()).toBeUndefined();
  });

  it('--with-tests: raises a test-suite peer declared in devDependencies', async () => {
    writeLock({ version: '1.0.0', testsVersion: '1.0.0' });
    setup({ devDependencies: { vitest: '>=3.0.0' } });
    await run({}, { testsPeers: { vitest: '^4.0.0' } });

    const patch = readPkgPatch();
    expect(patch).toBeDefined();
    expect(patch).toContain('+    "vitest": "^4.0.0"');
  });
});

describe('mergeCommand — lint wiring', () => {
  const tmp = useTmpDir('toolcrib-merge-lint-test-', { chdir: true });
  let tmpDir;

  const readPatch = (relPath) => {
    const patchDir = path.join(tmpDir, 'toolcrib-patches');
    const file = findPatchFor(patchDir, relPath);
    return file ? fs.readFileSync(path.join(patchDir, file), 'utf-8') : undefined;
  };
  const run = async () => {
    const oldRelease = fakeRelease('1.0.0', { 'index.ts': 'export {};\n' });
    const newRelease = fakeRelease('2.0.0', { 'index.ts': 'export {};\n' });
    fetchRelease.mockImplementation((v) => Promise.resolve(v === '1.0.0' ? oldRelease : newRelease));
    await mergeCommand({ version: '2.0.0' });
  };
  const setPkg = (pkg) =>
    fs.writeFileSync(
      path.join(tmpDir, 'package.json'),
      JSON.stringify({ imports: { '#toolcrib': './toolcrib/index.ts' }, ...pkg }, null, 2) + '\n'
    );

  beforeEach(() => {
    tmpDir = tmp.dir;
    fs.mkdirSync(path.join(tmpDir, 'toolcrib'), { recursive: true });
    fs.writeFileSync(path.join(tmpDir, 'toolcrib', 'index.ts'), 'export {};\n');
    fs.writeFileSync(path.join(tmpDir, 'toolcrib', '.toolcrib-lock.json'), JSON.stringify({ version: '1.0.0' }, null, 2) + '\n');
    vi.resetAllMocks();
    process.exitCode = undefined;
  });

  afterEach(() => {
    process.exitCode = undefined;
  });

  it('with no lint config: stages .oxlintrc.json and the oxlint devDependency + lint script in one package.json patch', async () => {
    setPkg({ name: 'x' });
    await run();
    expect(readPatch('.oxlintrc.json')).toContain('toolcrib/eslint-rules/index.js');
    const pkgPatch = readPatch('package.json');
    expect(pkgPatch).toContain('"oxlint": "^1.95.0"');
    expect(pkgPatch).toContain('"lint": "oxlint"');
  });

  it('with an existing .oxlintrc.json: edits it and leaves package.json alone', async () => {
    setPkg({ name: 'x' });
    fs.writeFileSync(path.join(tmpDir, '.oxlintrc.json'), '{}\n');
    await run();
    expect(readPatch('.oxlintrc.json')).toContain('toolcrib/no-literal-style-values');
    expect(readPatch('package.json')).toBeUndefined();
  });

  it('with an ESLint flat config: stages nothing lint-related', async () => {
    setPkg({ name: 'x' });
    fs.writeFileSync(path.join(tmpDir, 'eslint.config.js'), 'export default [];');
    await run();
    expect(readPatch('.oxlintrc.json')).toBeUndefined();
    expect(readPatch('package.json')).toBeUndefined();
  });

  it('with the rules already wired: stages nothing for lint', async () => {
    setPkg({ name: 'x' });
    fs.writeFileSync(path.join(tmpDir, '.oxlintrc.json'), newOxlintConfig());
    await run();
    expect(readPatch('.oxlintrc.json')).toBeUndefined();
  });
});
