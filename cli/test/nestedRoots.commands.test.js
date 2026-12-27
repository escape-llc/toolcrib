import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

// #1344: merge, doctor, export-patches and apply find their roots from any
// cwd inside the project. Per R5 the three commands that run on an existing
// install anchor on toolcrib/.toolcrib-lock.json (no react search); per R6
// apply needs only the instructions root, found by `toolcrib-patches/`
// upward, stopping at the git root. Expected values come from the contract
// and rulings, each named in the test title.
vi.mock('../src/lib/release.js', () => ({
  fetchRelease: vi.fn(),
  fetchTestsRelease: vi.fn(),
}));
vi.mock('../src/lib/github.js', () => ({
  resolveVersion: vi.fn(),
  fetchLatestVersion: vi.fn(),
  fetchSecurityAdvisories: vi.fn(),
}));

import { fetchRelease } from '../src/lib/release.js';
import { fetchLatestVersion, fetchSecurityAdvisories, resolveVersion } from '../src/lib/github.js';
import { mergeCommand } from '../src/commands/merge.js';
import { doctorCommand } from '../src/commands/doctor.js';
import { exportPatchesCommand } from '../src/commands/exportPatches.js';
import { applyCommand } from '../src/commands/apply.js';
import { buildManagedBlock } from '../src/lib/managedDocs.js';
import { makeTree, removeTree, readStagedPatches, stagedTargets, makeTmpDir, writeTree, gitInit } from './helpers/tree.js';
import { fakeRelease, baseReleaseFiles, CORE_BLOCK } from './helpers/fakeRelease.js';
import { runCapturing } from './helpers/capture.js';
import { releaseFixture, localFixture } from './helpers/exportFixture.js';

const REACT = { react: '^19.0.0' };

/** A project with toolkit v1.0.0 installed in `pkg/` under a react-less repo root. */
const installedTree = (pkg, { react = true, extra = {} } = {}) => ({
  'package.json': { name: 'root' },
  'AGENTS.md': `# Repo instructions\n\n${buildManagedBlock('core', '1.0.0', CORE_BLOCK)}\n`,
  [`${pkg}/package.json`]: { name: pkg, dependencies: react ? REACT : {}, imports: { '#toolcrib': './toolcrib/index.ts' } },
  [`${pkg}/src/main.ts`]: 'export {};\n',
  [`${pkg}/toolcrib/index.ts`]: 'export {};\n',
  [`${pkg}/toolcrib/.toolcrib-lock.json`]: { version: '1.0.0' },
  ...extra,
});

const twoInstalled = () => ({
  'package.json': { name: 'root' },
  'docs/keep.txt': 'x\n',
  ...Object.fromEntries(
    ['beta', 'alpha'].flatMap((n) => [
      [`apps/${n}/package.json`, { name: n, dependencies: REACT }],
      [`apps/${n}/toolcrib/index.ts`, 'export {};\n'],
      [`apps/${n}/toolcrib/.toolcrib-lock.json`, { version: '1.0.0' }],
    ])
  ),
});

describe('commands on an existing install, nested roots (#1344)', () => {
  let sandbox;
  let extraDirs;
  let originalCwd;

  beforeEach(() => {
    vi.resetAllMocks();
    originalCwd = process.cwd();
    extraDirs = [];
    resolveVersion.mockImplementation((v) => Promise.resolve(v === 'latest' ? '2.0.0' : v));
    fetchRelease.mockImplementation((v) =>
      Promise.resolve(
        v === '2.0.0'
          ? fakeRelease('2.0.0', baseReleaseFiles({ 'index.ts': 'export {};\nexport const x = 1;\n' }))
          : fakeRelease('1.0.0', baseReleaseFiles())
      )
    );
    fetchLatestVersion.mockResolvedValue('1.0.0');
    fetchSecurityAdvisories.mockResolvedValue([]);
  });

  afterEach(() => {
    process.chdir(originalCwd);
    if (sandbox) removeTree(sandbox);
    for (const d of extraDirs) removeTree(d);
    sandbox = undefined;
  });

  const build = (tree, opts = {}) => {
    sandbox = makeTree(tree, { git: true, ...opts });
    return sandbox;
  };
  const cd = (rel = '') => process.chdir(path.join(sandbox, ...rel.split('/').filter(Boolean)));
  const runMerge = (cwd = '', options = {}) => {
    cd(cwd);
    return runCapturing(() => mergeCommand({ version: '2.0.0', ...options }));
  };
  const runDoctor = (cwd = '', options = {}) => {
    cd(cwd);
    return runCapturing(() => doctorCommand(options));
  };
  const norm = (s) => s.replace(/\\/g, '/');

  describe('merge (R5)', () => {
    const CWDS = ['', 'app', 'app/src'];

    it.each(CWDS)('anchors on the lock under app/ and stages app/-prefixed patches, from cwd "%s" (R3, R5)', async (cwd) => {
      build(installedTree('app'));
      const result = await runMerge(cwd);
      expect(result.failed, result.output).toBe(false);
      const targets = stagedTargets(sandbox);
      expect(targets).toContain('app/toolcrib/index.ts');
      expect(targets).toContain('app/toolcrib/.toolcrib-lock.json');
      const rootFiles = new Set(['AGENTS.md', 'CLAUDE.md', '.gitignore']);
      for (const t of targets) expect(rootFiles.has(t) || t.startsWith('app/'), `target ${t}`).toBe(true);
      expect(fs.existsSync(path.join(sandbox, 'app', 'toolcrib-patches'))).toBe(false);
    });

    it('stages the same patches from every cwd inside the instructions root (law: same root from any cwd)', async () => {
      const seen = [];
      for (const cwd of CWDS) {
        if (sandbox) removeTree(sandbox);
        build(installedTree('app'));
        const result = await runMerge(cwd);
        expect(result.failed, result.output).toBe(false);
        seen.push(readStagedPatches(sandbox));
        process.chdir(originalCwd);
      }
      expect(Object.keys(seen[0]).length).toBeGreaterThan(1);
      expect(seen[1]).toEqual(seen[0]);
      expect(seen[2]).toEqual(seen[0]);
    });

    it('needs no react: a react-less package that holds the lock is found (R5, not R2)', async () => {
      build(installedTree('app', { react: false }));
      const result = await runMerge('');
      expect(result.failed, result.output).toBe(false);
      expect(stagedTargets(sandbox)).toContain('app/toolcrib/index.ts');
    });

    it('two installs: stops, lists both sorted, stages nothing (R5 = R2 candidate rules, R10)', async () => {
      build(twoInstalled());
      const result = await runMerge('');
      expect(result.failed).toBe(true);
      const out = norm(result.output);
      expect(out.indexOf('apps/alpha')).toBeGreaterThanOrEqual(0);
      expect(out.indexOf('apps/beta')).toBeGreaterThan(out.indexOf('apps/alpha'));
      expect(fs.existsSync(path.join(sandbox, 'toolcrib-patches'))).toBe(false);
    });

    it('--package-dir picks one of two installs (R5, R9)', async () => {
      build(twoInstalled());
      const result = await runMerge('', { packageDir: 'apps/beta' });
      expect(result.failed, result.output).toBe(false);
      const targets = stagedTargets(sandbox);
      expect(targets).toContain('apps/beta/toolcrib/index.ts');
      expect(targets.some((t) => t.startsWith('apps/alpha/'))).toBe(false);
    });

    it('a missing --package-dir is an error, not a fallback (clause 2, R9)', async () => {
      build(installedTree('app'));
      // from app/, where today's cwd-only code would succeed, so only the override can make this fail
      const result = await runMerge('app', { packageDir: '../nope' });
      expect(result.failed).toBe(true);
      expect(fs.existsSync(path.join(sandbox, 'toolcrib-patches'))).toBe(false);
    });

    it('--docs-file names the file that holds the managed blocks (R6, R9)', async () => {
      build(
        installedTree('app', {
          extra: { 'AGENTS.md': undefined, 'docs/RULES.md': `# Rules\n\n${buildManagedBlock('core', '1.0.0', CORE_BLOCK)}\n` },
        })
      );
      const result = await runMerge('app', { docsFile: '../docs/RULES.md' });
      expect(result.failed, result.output).toBe(false);
      expect(stagedTargets(sandbox)).toContain('docs/RULES.md');
    });

    it('prints paths relative to cwd, never a bare ./toolcrib-patches from a nested cwd (R8)', async () => {
      build(installedTree('app'));
      const result = await runMerge('app/src');
      const out = norm(result.output);
      expect(out).toContain('../../toolcrib-patches');
      expect(out).not.toMatch(/(?<![.\w])\.\/toolcrib-patches/);
    });

    it('refuses while patches are staged at the instructions root, even from the app folder (R7)', async () => {
      build(installedTree('app', { extra: { 'toolcrib-patches/0001-old.patch': '--- /dev/null\n+++ b/old.txt\n@@ -0,0 +1 @@\n+old\n' } }));
      const result = await runMerge('app');
      expect(result.failed).toBe(true);
      expect(Object.keys(readStagedPatches(sandbox))).toEqual(['0001-old.patch']);
    });
  });

  describe('doctor (R5, R7)', () => {
    it.each(['', 'app', 'app/src'])('finds the install under app/ and reads the root AGENTS.md with zero drift, from cwd "%s"', async (cwd) => {
      build(installedTree('app'));
      const result = await runDoctor(cwd);
      expect(result.output).not.toContain('No toolcrib install found');
      expect(result.output).not.toContain('edited by hand');
      expect(result.failed, result.output).toBe(false);
    });

    it('control: a drifted block in the root AGENTS.md is reported from a nested cwd', async () => {
      build(installedTree('app'));
      const agents = path.join(sandbox, 'AGENTS.md');
      fs.writeFileSync(agents, fs.readFileSync(agents, 'utf-8').replace(CORE_BLOCK.trim(), 'Core block, hand edited.'));
      const result = await runDoctor('app/src');
      expect(result.output).toContain('edited by hand');
    });

    it('two installs: stops with the sorted list (R5)', async () => {
      build(twoInstalled());
      const result = await runDoctor('');
      expect(result.failed).toBe(true);
      const out = norm(result.output);
      expect(out.indexOf('apps/alpha')).toBeGreaterThanOrEqual(0);
      expect(out.indexOf('apps/beta')).toBeGreaterThan(out.indexOf('apps/alpha'));
    });

    it('--package-dir picks one of two installs (R5, R9)', async () => {
      build(twoInstalled());
      const result = await runDoctor('', { packageDir: 'apps/alpha' });
      expect(result.output).not.toContain('No toolcrib install found');
      expect(result.failed, result.output).toBe(false);
    });

    it('--reprint-managed-block resolves only the instructions root, from a nested cwd, with no lock needed (R7)', async () => {
      build({
        'AGENTS.md': `# Repo\n\n${buildManagedBlock('core', '1.0.0', CORE_BLOCK)}\n`,
        'app/package.json': { name: 'app', dependencies: REACT },
        'app/src/main.ts': 'export {};\n',
      });
      const result = await runDoctor('app/src', { reprintManagedBlock: true });
      expect(result.failed, result.output).toBe(false);
      expect(result.output).toContain(CORE_BLOCK.trim());
    });

    it('--docs-file redirects the reprint to the named file (R6, R9)', async () => {
      build({
        'docs/RULES.md': `# Rules\n\n${buildManagedBlock('core', '1.0.0', CORE_BLOCK)}\n`,
        'app/package.json': { name: 'app', dependencies: REACT },
      });
      const result = await runDoctor('app', { reprintManagedBlock: true, docsFile: '../docs/RULES.md' });
      expect(result.failed, result.output).toBe(false);
      expect(result.output).toContain(CORE_BLOCK.trim());
    });
  });

  describe('export-patches (R5)', () => {
    const exportTree = (pkg = 'app') => {
      const tree = {
        'package.json': { name: 'root' },
        [`${pkg}/package.json`]: { name: pkg, dependencies: REACT },
        [`${pkg}/src/main.ts`]: 'export {};\n',
      };
      for (const [rel, content] of Object.entries(localFixture())) tree[`${pkg}/toolcrib/${rel}`] = content;
      tree[`${pkg}/toolcrib/.toolcrib-lock.json`] = { version: '1.0.0' };
      return tree;
    };
    const stubRelease = () =>
      fetchRelease.mockResolvedValue({
        version: '1.0.0',
        config: {},
        readFile: (relPath) => releaseFixture()[relPath],
        allFiles: () => Object.keys(releaseFixture()),
        cleanup: async () => {},
      });
    const outDir = () => {
      const d = makeTmpDir('toolcrib-export-out-');
      extraDirs.push(d);
      return path.join(d, 'out');
    };

    it.each(['', 'app', 'app/src'])('finds toolcrib/ under app/ from cwd "%s" and writes the contributions', async (cwd) => {
      build(exportTree());
      stubRelease();
      const out = outDir();
      cd(cwd);
      const result = await runCapturing(() => exportPatchesCommand({ out }));
      expect(result.failed, result.output).toBe(false);
      expect(fs.readdirSync(out).filter((f) => /^\d\d-/.test(f)).sort()).toEqual(['01-Card', '02-Gauge', '03-useRetry']);
    });

    it('two installs: stops with the sorted list and writes nothing (R5)', async () => {
      build({ ...exportTree('beta'), ...Object.fromEntries(Object.entries(exportTree('alpha')).filter(([k]) => k.startsWith('alpha/'))) });
      stubRelease();
      const out = outDir();
      cd('');
      const result = await runCapturing(() => exportPatchesCommand({ out }));
      expect(result.failed).toBe(true);
      const o = norm(result.output);
      expect(o.indexOf('alpha')).toBeGreaterThanOrEqual(0);
      expect(o.indexOf('beta')).toBeGreaterThan(o.indexOf('alpha'));
      expect(fs.existsSync(out)).toBe(false);
    });

    it('--package-dir picks the install (R5, R9)', async () => {
      build({ ...exportTree('beta'), ...Object.fromEntries(Object.entries(exportTree('alpha')).filter(([k]) => k.startsWith('alpha/'))) });
      stubRelease();
      const out = outDir();
      cd('');
      const result = await runCapturing(() => exportPatchesCommand({ out, packageDir: 'beta' }));
      expect(result.failed, result.output).toBe(false);
      expect(fs.existsSync(path.join(out, '01-Card'))).toBe(true);
    });
  });

  describe('apply (R6, R8)', () => {
    const NEW_FILE_PATCH = '--- /dev/null\n+++ b/app/new.txt\n@@ -0,0 +1 @@\n+hello\n';
    // git apply honours core.autocrlf, so a Windows runner writes CRLF; compare line content only.
    const readLf = (...p) => fs.readFileSync(path.join(sandbox, ...p), 'utf-8').replace(/\r\n/g, '\n');
    const patchTree = () => ({ 'package.json': { name: 'root' }, 'app/src/main.ts': 'export {};\n', 'toolcrib-patches/0001-app-new.txt.patch': NEW_FILE_PATCH });

    it.each(['', 'app', 'app/src'])('finds toolcrib-patches/ upward from cwd "%s" and applies relative to it (R6)', async (cwd) => {
      build(patchTree());
      cd(cwd);
      const result = await runCapturing(() => applyCommand());
      expect(result.failed, result.output).toBe(false);
      expect(readLf('app', 'new.txt')).toBe('hello\n');
      expect(fs.existsSync(path.join(sandbox, 'toolcrib-patches'))).toBe(false);
      expect(fs.existsSync(path.join(sandbox, 'app', 'src', 'app'))).toBe(false);
    });

    it('needs no package.json at all: no package-root search (R6)', async () => {
      build({ 'src/readme.txt': 'x\n', 'toolcrib-patches/0001-app-new.txt.patch': NEW_FILE_PATCH });
      cd('src');
      const result = await runCapturing(() => applyCommand());
      expect(result.failed, result.output).toBe(false);
      expect(readLf('app', 'new.txt')).toBe('hello\n');
    });

    it('does not look above the git root for toolcrib-patches/ (R6)', async () => {
      const outer = makeTmpDir('toolcrib-apply-outer-');
      extraDirs.push(outer);
      writeTree(outer, { 'toolcrib-patches/0001-app-new.txt.patch': NEW_FILE_PATCH, 'repo/keep.txt': 'x\n' });
      gitInit(path.join(outer, 'repo'));
      process.chdir(path.join(outer, 'repo'));
      await runCapturing(() => applyCommand());
      expect(fs.existsSync(path.join(outer, 'toolcrib-patches', '0001-app-new.txt.patch'))).toBe(true);
      expect(fs.existsSync(path.join(outer, 'app', 'new.txt'))).toBe(false);
      expect(fs.existsSync(path.join(outer, 'repo', 'app', 'new.txt'))).toBe(false);
    });

    it('prints no bare ./toolcrib-patches from a nested cwd, once it has applied the patches (R8)', async () => {
      build(patchTree());
      cd('app/src');
      const result = await runCapturing(() => applyCommand());
      expect(fs.existsSync(path.join(sandbox, 'app', 'new.txt'))).toBe(true);
      expect(norm(result.output)).not.toMatch(/(?<![.\w])\.\/toolcrib-patches/);
    });
  });
});
