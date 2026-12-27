import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

// #1344: `init` finds the package root (nearest package.json that declares
// react, then a downward search) and the instructions root (docs / git root),
// instead of treating cwd as both. Expected values come from the issue's
// contract and rulings (R1-R13), not from the implementation; each test names
// the ruling or law it pins.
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
import { initCommand } from '../src/commands/init.js';
import { applyCommand } from '../src/commands/apply.js';
import { doctorCommand } from '../src/commands/doctor.js';
import { makeTree, removeTree, readTree, readStagedPatches, stagedTargets, stagedPatchFor, relFrom, makeTmpDir, writeTree, gitInit } from './helpers/tree.js';
import { fakeRelease, baseReleaseFiles } from './helpers/fakeRelease.js';
import { runCapturing } from './helpers/capture.js';
import { expectAliasResolves } from './helpers/aliasGate.js';

const REACT = { react: '^19.0.0' };
const NOTE = (pkg) => `toolcrib is installed in ./${pkg}/; paths below are relative to it.`;

// The reporter's layout (R11): a node-only root project, a react app nested under it.
const reporterTree = (extra = {}) => ({
  'package.json': { name: 'root', devDependencies: { typescript: '^7.1.2' } },
  'AGENTS.md': '# Repo instructions\n',
  'app/package.json': { name: 'app', dependencies: REACT },
  'app/src/main.ts': 'export {};\n',
  ...extra,
});

const twoAppsTree = (extra = {}) => ({
  'package.json': { name: 'root' },
  'docs/readme.txt': 'not a package\n',
  'apps/beta/package.json': { name: 'beta', dependencies: REACT },
  'apps/alpha/package.json': { name: 'alpha', dependencies: REACT },
  ...extra,
});

describe('initCommand nested roots (#1344)', () => {
  let sandbox;
  let originalCwd;

  beforeEach(() => {
    vi.resetAllMocks();
    originalCwd = process.cwd();
    resolveVersion.mockImplementation((v) => Promise.resolve(v === 'latest' ? '1.0.0' : v));
    fetchRelease.mockImplementation((v) => Promise.resolve(fakeRelease(v === 'latest' ? '1.0.0' : v, baseReleaseFiles())));
    fetchLatestVersion.mockResolvedValue('1.0.0');
    fetchSecurityAdvisories.mockResolvedValue([]);
  });

  afterEach(() => {
    process.chdir(originalCwd);
    if (sandbox) removeTree(sandbox);
    sandbox = undefined;
  });

  const build = (tree, opts = {}) => {
    sandbox = makeTree(tree, { git: true, ...opts });
    return sandbox;
  };
  const cd = (rel = '') => process.chdir(path.join(sandbox, ...rel.split('/').filter(Boolean)));
  const runInit = (cwdRel = '', options = {}) => {
    cd(cwdRel);
    return runCapturing(() => initCommand({ version: 'latest', situation: 'new', ...options }));
  };
  const norm = (s) => s.replace(/[│┃■▲◆●◇○└┌├─]/g, ' ').replace(/\s+/g, ' ');

  describe('reporter layout: react-less root package.json + app/ with react (R2, R11)', () => {
    const CWDS = ['', 'app', 'app/src'];

    it.each(CWDS)('lands the alias and toolcrib/ in app/, from cwd "%s" (R2, R3, R11)', async (cwd) => {
      build(reporterTree());
      const result = await runInit(cwd);
      expect(result.failed, result.output).toBe(false);

      const targets = stagedTargets(sandbox);
      expect(targets).toContain('app/package.json');
      expect(targets).toContain('app/toolcrib/index.ts');
      expect(targets).toContain('app/toolcrib/.toolcrib-lock.json');
      expect(targets).not.toContain('package.json');
      expect(targets).not.toContain('toolcrib/index.ts');
      expect(stagedPatchFor(sandbox, 'app/package.json')).toContain('#toolcrib');
      expect(fs.existsSync(path.join(sandbox, 'app', 'toolcrib-patches'))).toBe(false);
    });

    it('every staged target is an instructions-root file or carries the app/ prefix, and stays inside the root (R3, X01, X23)', async () => {
      build(reporterTree());
      await runInit('app/src');
      const rootFiles = new Set(['AGENTS.md', 'CLAUDE.md', '.gitignore']);
      for (const t of stagedTargets(sandbox)) {
        expect(rootFiles.has(t) || t.startsWith('app/'), `target ${t}`).toBe(true);
        expect(t.startsWith('./'), `target ${t} has no leading ./ (X01)`).toBe(false);
        expect(t.split('/').includes('..'), `target ${t} has no .. segment (X23)`).toBe(false);
      }
      expect(stagedTargets(sandbox)).toContain('app/.oxlintrc.json'); // R3: .oxlintrc.json goes with the package
    });

    it('stages the same patches from every cwd inside the instructions root (law: same root from any cwd)', async () => {
      const seen = [];
      for (const cwd of CWDS) {
        if (sandbox) removeTree(sandbox);
        build(reporterTree());
        const result = await runInit(cwd);
        expect(result.failed, result.output).toBe(false);
        seen.push(readStagedPatches(sandbox));
        process.chdir(originalCwd);
      }
      expect(Object.keys(seen[0]).length).toBeGreaterThan(5);
      expect(seen[1]).toEqual(seen[0]);
      expect(seen[2]).toEqual(seen[0]);
    });

    it('writes .gitignore at the instructions root with the anchored /toolcrib-patches/ entry, never in the package (R3)', async () => {
      build(reporterTree({ '.gitignore': 'node_modules/\n' }));
      await runInit('app');
      const targets = stagedTargets(sandbox);
      expect(targets).toContain('.gitignore');
      expect(targets).not.toContain('app/.gitignore');
      expect(stagedPatchFor(sandbox, '.gitignore')).toContain('/toolcrib-patches/');
    });

    it('stages toolcrib-patches/ at the instructions root, not the package folder (clause 3)', async () => {
      build(reporterTree());
      await runInit('app/src');
      expect(fs.existsSync(path.join(sandbox, 'toolcrib-patches'))).toBe(true);
      expect(fs.existsSync(path.join(sandbox, 'app', 'toolcrib-patches'))).toBe(false);
      expect(fs.existsSync(path.join(sandbox, 'app', 'src', 'toolcrib-patches'))).toBe(false);
    });

    it('writes the one-line note inside the fence, naming the package folder (R1)', async () => {
      build(reporterTree());
      await runInit('');
      const agents = stagedPatchFor(sandbox, 'AGENTS.md');
      expect(agents).toContain(NOTE('app'));
      expect(agents.split(NOTE('app')).length - 1, 'the note appears once per block').toBeGreaterThanOrEqual(1);
    });

    it('puts no note in the flat layout, so its blocks match main (R1, clause 3)', async () => {
      build({ 'package.json': { name: 'flat', dependencies: REACT } });
      await runInit('');
      expect(stagedPatchFor(sandbox, 'AGENTS.md')).not.toContain('toolcrib is installed in');
    });

    it('applied patches leave doctor with zero managed-block drift, note line included (R1, X04)', async () => {
      build(reporterTree());
      expect((await runInit('')).failed).toBe(false);
      cd('');
      expect((await runCapturing(() => applyCommand())).failed).toBe(false);
      expect(fs.readFileSync(path.join(sandbox, 'AGENTS.md'), 'utf-8')).toContain(NOTE('app'));

      cd('app/src');
      const clean = await runCapturing(() => doctorCommand());
      expect(clean.output).not.toContain('No toolcrib install found');
      expect(clean.output).not.toContain('edited by hand');

      // control: the same check does fire when the block content really drifts
      const agentsPath = path.join(sandbox, 'AGENTS.md');
      fs.writeFileSync(agentsPath, fs.readFileSync(agentsPath, 'utf-8').replace('Core block for using toolcrib.', 'Core block, hand edited.'));
      const drifted = await runCapturing(() => doctorCommand());
      expect(drifted.output).toContain('edited by hand');
    });

    it('prints paths relative to cwd, never a bare ./toolcrib-patches or ./toolcrib from a nested cwd (R8)', async () => {
      build(reporterTree());
      const result = await runInit('app/src');
      const out = result.output.replace(/\\/g, '/');
      expect(out).toContain('../../toolcrib-patches');
      expect(out).not.toMatch(/(?<![.\w])\.\/toolcrib-patches/);
      expect(out).not.toMatch(/(?<![.\w])\.\/toolcrib\//);
    });

    it('refuses while patches are already staged at the instructions root, even from the app folder (R7)', async () => {
      build(reporterTree({ 'toolcrib-patches/0001-old.patch': '--- /dev/null\n+++ b/old.txt\n@@ -0,0 +1 @@\n+old\n' }));
      const result = await runInit('app');
      expect(result.failed).toBe(true);
      expect(Object.keys(readStagedPatches(sandbox))).toEqual(['0001-old.patch']);
      expect(fs.existsSync(path.join(sandbox, 'app', 'toolcrib-patches'))).toBe(false);
    });
  });

  describe('instructions root (clause 1)', () => {
    it('with no AGENTS.md/CLAUDE.md anywhere, stages new docs at the git root, not in the package (clause 1)', async () => {
      build(reporterTree({ 'AGENTS.md': undefined }));
      const result = await runInit('app');
      expect(result.failed, result.output).toBe(false);
      const targets = stagedTargets(sandbox);
      expect(targets).toContain('AGENTS.md');
      expect(targets).toContain('CLAUDE.md');
      expect(targets).not.toContain('app/AGENTS.md');
    });

    it('an AGENTS.md in the package folder itself is the nearest docs, so the instructions root is the package (clause 1: "at or above the package root")', async () => {
      build(reporterTree({ 'app/AGENTS.md': '# App instructions\n' }));
      const result = await runInit('app/src');
      expect(result.failed, result.output).toBe(false);
      const appStaged = stagedTargets(path.join(sandbox, 'app'));
      expect(appStaged).toContain('package.json');
      expect(appStaged).toContain('toolcrib/index.ts');
      expect(appStaged).toContain('AGENTS.md');
      expect(fs.existsSync(path.join(sandbox, 'toolcrib-patches'))).toBe(false);
    });

    it('with no git and no docs, the package root is the instructions root (clause 1)', async () => {
      build({ 'package.json': { name: 'flat', dependencies: REACT }, 'src/main.ts': 'export {};\n' }, { git: false });
      const result = await runInit('src');
      expect(result.failed, result.output).toBe(false);
      const targets = stagedTargets(sandbox);
      expect(targets).toContain('toolcrib/index.ts');
      expect(targets).toContain('package.json');
      expect(targets).toContain('AGENTS.md');
    });

    it('does not search above the git root for docs (clause 1: never above the git root)', async () => {
      const outer = makeTmpDir('toolcrib-outer-');
      try {
        writeTree(outer, { 'AGENTS.md': '# outer docs, above the repo\n' });
        const repo = path.join(outer, 'repo');
        writeTree(repo, { 'package.json': { name: 'flat', dependencies: REACT } });
        gitInit(repo);
        sandbox = repo;
        const result = await runInit('');
        expect(result.failed, result.output).toBe(false);
        expect(stagedTargets(repo)).toContain('AGENTS.md'); // staged inside the repo as a new file
        expect(fs.existsSync(path.join(outer, 'toolcrib-patches'))).toBe(false);
      } finally {
        sandbox = undefined;
        process.chdir(originalCwd);
        removeTree(outer);
      }
    });
  });

  describe('package-root search (R2, R10, R13)', () => {
    it('a workspace root that declares react is the package root when run from the root (R11)', async () => {
      build({
        'package.json': { name: 'ws', workspaces: ['packages/*'], dependencies: REACT },
        'packages/a/package.json': { name: 'a', dependencies: REACT },
      });
      const result = await runInit('');
      expect(result.failed, result.output).toBe(false);
      const targets = stagedTargets(sandbox);
      expect(targets).toContain('toolcrib/index.ts');
      expect(targets).toContain('package.json');
      expect(targets).not.toContain('packages/a/package.json');
    });

    it('a react package in peerDependencies or devDependencies counts as declaring react (R2 step 1)', async () => {
      build({
        'package.json': { name: 'root' },
        'lib/package.json': { name: 'lib', peerDependencies: REACT },
      });
      expect((await runInit('')).failed).toBe(false);
      expect(stagedTargets(sandbox)).toContain('lib/toolcrib/index.ts');
      removeTree(sandbox);
      build({
        'package.json': { name: 'root' },
        'lib/package.json': { name: 'lib', devDependencies: REACT },
      });
      expect((await runInit('')).failed).toBe(false);
      expect(stagedTargets(sandbox)).toContain('lib/toolcrib/index.ts');
    });

    it('two nested react apps: stops, lists both sorted and asks for --package-dir, stages nothing (R2 step 2, R10)', async () => {
      build(twoAppsTree());
      const result = await runInit('');
      expect(result.failed).toBe(true);
      expect(fs.existsSync(path.join(sandbox, 'toolcrib-patches'))).toBe(false);
      const out = result.output.replace(/\\/g, '/');
      const a = out.indexOf('apps/alpha');
      const b = out.indexOf('apps/beta');
      expect(a, 'lists apps/alpha').toBeGreaterThanOrEqual(0);
      expect(b, 'lists apps/beta').toBeGreaterThan(a);
      expect(out).toContain('--package-dir');
    });

    it.each(['', 'apps', 'docs'])('two nested react apps: the same sorted list, relative to cwd "%s", from every cwd (R2 law, R10)', async (cwd) => {
      build(twoAppsTree());
      const result = await runInit(cwd);
      expect(result.failed).toBe(true);
      const out = result.output.replace(/\\/g, '/');
      const here = path.join(sandbox, ...cwd.split('/').filter(Boolean));
      const alpha = relFrom(here, path.join(sandbox, 'apps', 'alpha'));
      const beta = relFrom(here, path.join(sandbox, 'apps', 'beta'));
      expect(out.indexOf(alpha), `lists ${alpha}`).toBeGreaterThanOrEqual(0);
      expect(out.indexOf(beta), `lists ${beta}`).toBeGreaterThan(out.indexOf(alpha));
      expect(fs.existsSync(path.join(sandbox, 'toolcrib-patches'))).toBe(false);
    });

    it('a workspace root without react and two react packages: stops with the list (R11)', async () => {
      build({
        'package.json': { name: 'ws', workspaces: ['packages/*'] },
        'packages/web/package.json': { name: 'web', dependencies: REACT },
        'packages/ui/package.json': { name: 'ui', dependencies: REACT },
      });
      const result = await runInit('');
      expect(result.failed).toBe(true);
      const out = result.output.replace(/\\/g, '/');
      expect(out.indexOf('packages/ui')).toBeGreaterThanOrEqual(0);
      expect(out.indexOf('packages/web')).toBeGreaterThan(out.indexOf('packages/ui'));
      expect(fs.existsSync(path.join(sandbox, 'toolcrib-patches'))).toBe(false);
    });

    it('the downward search skips node_modules, toolcrib, dot-folders, dist, build and .next (R10)', async () => {
      const pkg = { name: 'ignored', dependencies: REACT };
      build({
        'package.json': { name: 'root' },
        'app/package.json': { name: 'app', dependencies: REACT },
        'node_modules/x/package.json': pkg,
        'toolcrib/nested/package.json': pkg,
        '.hidden/package.json': pkg,
        'dist/package.json': pkg,
        'build/package.json': pkg,
        '.next/package.json': pkg,
      });
      const result = await runInit('');
      expect(result.failed, result.output).toBe(false);
      expect(stagedTargets(sandbox)).toContain('app/toolcrib/index.ts');
    });

    it('the downward search stops at depth 6 (R10)', async () => {
      build({ 'package.json': { name: 'root' }, 'a/b/c/d/e/f/package.json': { name: 'ok', dependencies: REACT } });
      expect((await runInit('')).failed, 'depth 6 is found').toBe(false);
      expect(stagedTargets(sandbox)).toContain('a/b/c/d/e/f/toolcrib/index.ts');
      removeTree(sandbox);
      build({ 'package.json': { name: 'root' }, 'a/b/c/d/e/f/g/package.json': { name: 'deep', dependencies: REACT } });
      const result = await runInit('');
      expect(result.failed, 'depth 7 is not searched').toBe(true);
      expect(fs.existsSync(path.join(sandbox, 'toolcrib-patches'))).toBe(false);
    });

    it('does not follow symlinked folders (R10)', async () => {
      build({ 'package.json': { name: 'root' }, 'real/package.json': { name: 'real', dependencies: REACT } });
      const linkParent = makeTmpDir('toolcrib-linktarget-');
      try {
        writeTree(linkParent, { 'package.json': { name: 'linked', dependencies: REACT } });
        try {
          fs.symlinkSync(linkParent, path.join(sandbox, 'link'), 'junction');
        } catch {
          return; // cannot create links here; nothing to prove
        }
        const result = await runInit('');
        expect(result.failed, result.output).toBe(false);
        expect(stagedTargets(sandbox)).toContain('real/toolcrib/index.ts');
      } finally {
        removeTree(linkParent);
      }
    });

    it('no package.json declares react: refuses with the pinned R13 message and stages nothing', async () => {
      build({ 'package.json': { name: 'flat', dependencies: {} }, 'src/main.ts': 'export {};\n' });
      cd('src');
      const cwd = process.cwd();
      const result = await runCapturing(() => initCommand({ version: 'latest', situation: 'new' }));
      expect(result.failed).toBe(true);
      expect(result.exitCode).toBe(1);
      const out = norm(result.output);
      expect(out).toContain(`No package.json declaring react was found at or above ${cwd}, or below ${sandbox}.`);
      expect(out).toContain('Create the front-end app first, then run init from it or pass --package-dir.');
      expect(fs.existsSync(path.join(sandbox, 'toolcrib-patches'))).toBe(false);
    });

    it('a react-less flat project gets the R13 error, with the root as the searched folder (R13)', async () => {
      build({ 'package.json': { name: 'flat', dependencies: {} } });
      const result = await runInit('');
      expect(result.failed).toBe(true);
      expect(norm(result.output)).toContain('No package.json declaring react was found');
    });
  });

  describe('--package-dir (R2 step 4, R9, R13)', () => {
    it('wins over detection: picks the named app out of two candidates', async () => {
      build(twoAppsTree());
      const result = await runInit('', { packageDir: 'apps/beta' });
      expect(result.failed, result.output).toBe(false);
      const targets = stagedTargets(sandbox);
      expect(targets).toContain('apps/beta/toolcrib/index.ts');
      expect(targets).toContain('apps/beta/package.json');
      expect(targets).not.toContain('apps/alpha/package.json');
    });

    it('skips the react check: a react-less package.json is accepted (R13)', async () => {
      build({ 'package.json': { name: 'root' }, 'tool/package.json': { name: 'tool' } });
      const result = await runInit('', { packageDir: 'tool' });
      expect(result.failed, result.output).toBe(false);
      expect(stagedTargets(sandbox)).toContain('tool/toolcrib/index.ts');
    });

    it('accepts an absolute path (R9)', async () => {
      build(twoAppsTree());
      const result = await runInit('docs', { packageDir: path.join(sandbox, 'apps', 'alpha') });
      expect(result.failed, result.output).toBe(false);
      expect(stagedTargets(sandbox)).toContain('apps/alpha/toolcrib/index.ts');
    });

    it('a relative path is relative to cwd, not to the instructions root (R9)', async () => {
      build(twoAppsTree());
      const result = await runInit('apps', { packageDir: 'alpha' });
      expect(result.failed, result.output).toBe(false);
      expect(stagedTargets(sandbox)).toContain('apps/alpha/toolcrib/index.ts');
    });

    it('a missing path is an error, not a fallback to detection (clause 2, R9)', async () => {
      build(reporterTree());
      const result = await runInit('', { packageDir: 'nope' });
      expect(result.failed).toBe(true);
      expect(fs.existsSync(path.join(sandbox, 'toolcrib-patches'))).toBe(false);
    });

    it('a folder without package.json is an error (R2 step 4, R9)', async () => {
      build(reporterTree({ 'empty/keep.txt': 'x\n' }));
      const result = await runInit('', { packageDir: 'empty' });
      expect(result.failed).toBe(true);
      expect(fs.existsSync(path.join(sandbox, 'toolcrib-patches'))).toBe(false);
    });
  });

  describe('--docs-file (clause 2, R9)', () => {
    it('writes the managed blocks into the named file, which may not exist yet', async () => {
      build(reporterTree({ 'AGENTS.md': undefined, 'docs/keep.txt': 'x\n' }));
      const result = await runInit('app', { docsFile: '../docs/AGENT_RULES.md' });
      expect(result.failed, result.output).toBe(false);
      const targets = stagedTargets(sandbox);
      expect(targets).toContain('docs/AGENT_RULES.md');
      expect(targets).not.toContain('AGENTS.md');
      expect(stagedPatchFor(sandbox, 'docs/AGENT_RULES.md')).toContain('toolcrib:managed:core:start');
    });

    it('accepts an absolute path (R9)', async () => {
      build(reporterTree({ 'docs/keep.txt': 'x\n' }));
      const result = await runInit('', { docsFile: path.join(sandbox, 'docs', 'AGENT_RULES.md') });
      expect(result.failed, result.output).toBe(false);
      expect(stagedTargets(sandbox)).toContain('docs/AGENT_RULES.md');
    });

    it('a file in a folder that does not exist is an error (R9)', async () => {
      build(reporterTree());
      const result = await runInit('', { docsFile: 'no-such-folder/AGENTS.md' });
      expect(result.failed).toBe(true);
      expect(fs.existsSync(path.join(sandbox, 'toolcrib-patches'))).toBe(false);
    });
  });

  describe('gap closures (arbiter rulings on #1344)', () => {
    it('from a react-less sibling folder (other/), the downward search from the instructions root still finds app/ (R10 law)', async () => {
      build(reporterTree({ 'other/keep.txt': 'x\n' }));
      const result = await runInit('other');
      expect(result.failed, result.output).toBe(false);
      const targets = stagedTargets(sandbox);
      expect(targets).toContain('app/package.json');
      expect(targets).toContain('app/toolcrib/index.ts');
      expect(targets).not.toContain('package.json');
    });

    it('no git, no docs, nested: the package found downward from cwd is also the instructions root (clause 1 fallback)', async () => {
      build({ 'package.json': { name: 'root' }, 'app/package.json': { name: 'app', dependencies: REACT }, 'app/src/main.ts': 'export {};\n' }, { git: false });
      const result = await runInit('');
      expect(result.failed, result.output).toBe(false);
      const appTargets = stagedTargets(path.join(sandbox, 'app'));
      expect(appTargets).toContain('toolcrib/index.ts');
      expect(appTargets).toContain('package.json');
      expect(appTargets).toContain('AGENTS.md');
      expect(fs.existsSync(path.join(sandbox, 'toolcrib-patches'))).toBe(false);
    });

    it('no git, no docs, flat, run from the root: the package root is the instructions root (clause 1 fallback)', async () => {
      build({ 'package.json': { name: 'flat', dependencies: REACT } }, { git: false });
      const result = await runInit('');
      expect(result.failed, result.output).toBe(false);
      expect(stagedTargets(sandbox)).toContain('toolcrib/index.ts');
    });

    it('an override outside the git root prints a warning containing "outside the git repository" (R9)', async () => {
      build(reporterTree());
      const outside = makeTmpDir('toolcrib-outside-');
      try {
        writeTree(outside, { 'package.json': { name: 'out', dependencies: REACT } });
        const result = await runInit('', { packageDir: outside });
        expect(norm(result.output)).toContain('outside the git repository');
      } finally {
        process.chdir(originalCwd);
        removeTree(outside);
      }
    });
  });

  describe('alias gate (R2, R12): #toolcrib resolves to the vendored index.ts after apply', () => {
    const cases = [
      { name: 'flat layout', tree: { 'package.json': { name: 'flat', dependencies: REACT }, 'src/main.ts': 'export {};\n' }, cwd: '', pkg: '' },
      { name: 'flat layout, run from src/', tree: { 'package.json': { name: 'flat', dependencies: REACT }, 'src/main.ts': 'export {};\n' }, cwd: 'src', pkg: '' },
      { name: 'reporter layout from the root', tree: reporterTree(), cwd: '', pkg: 'app' },
      { name: 'reporter layout from app/', tree: reporterTree(), cwd: 'app', pkg: 'app' },
      { name: 'reporter layout from app/src', tree: reporterTree(), cwd: 'app/src', pkg: 'app' },
      {
        name: 'workspace root declaring react',
        tree: { 'package.json': { name: 'ws', workspaces: ['packages/*'], dependencies: REACT }, 'src/main.ts': 'export {};\n' },
        cwd: '',
        pkg: '',
      },
      { name: '--package-dir override among two apps', tree: twoAppsTree({ 'apps/beta/src/main.ts': 'export {};\n' }), cwd: '', pkg: 'apps/beta', options: { packageDir: 'apps/beta' } },
      {
        name: 'no AGENTS.md at all, git root above the app',
        tree: { 'package.json': { name: 'root' }, 'app/package.json': { name: 'app', dependencies: REACT }, 'app/src/main.ts': 'export {};\n' },
        cwd: 'app/src',
        pkg: 'app',
      },
    ];

    it.each(cases)('$name', async ({ tree, cwd, pkg, options }) => {
      build(tree);
      const result = await runInit(cwd, options);
      expect(result.failed, result.output).toBe(false);

      cd('');
      const applied = await runCapturing(() => applyCommand());
      expect(applied.failed, applied.output).toBe(false);

      const appDir = path.join(sandbox, ...pkg.split('/').filter(Boolean));
      const pkgJson = JSON.parse(fs.readFileSync(path.join(appDir, 'package.json'), 'utf-8'));
      expect(pkgJson.imports['#toolcrib']).toBe('./toolcrib/index.ts');
      expectAliasResolves(appDir);
      // the repo-root package.json of a nested layout never receives the alias
      if (pkg) {
        const rootPkg = JSON.parse(fs.readFileSync(path.join(sandbox, 'package.json'), 'utf-8'));
        expect(rootPkg.imports).toBeUndefined();
        expect(readTree(sandbox)['toolcrib/index.ts']).toBeUndefined();
      }
    });
  });
});
