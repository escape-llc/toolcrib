import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

// initCommand imports fetchRelease/fetchTestsRelease directly from
// lib/release.js — mock the whole module, same approach as merge.test.js,
// so no real network call happens. resolveVersion (from lib/github.js) is
// mocked separately for the identical reason: initCommand now resolves
// 'latest' itself (once, up front — see init.js's own comment on why),
// and this repo's release.js mock below replaces the module that would
// otherwise re-export the real resolveVersion, so nothing here would
// short-circuit an unmocked real network call without this.
vi.mock('../src/lib/release.js', () => ({
  fetchRelease: vi.fn(),
  fetchTestsRelease: vi.fn(),
}));
vi.mock('../src/lib/github.js', () => ({
  resolveVersion: vi.fn(),
}));

import { fetchRelease, fetchTestsRelease } from '../src/lib/release.js';
import { resolveVersion } from '../src/lib/github.js';
import { initCommand } from '../src/commands/init.js';
import { proposeLockUpdate, proposeGitignore } from '../src/lib/project.js';
import { buildManagedBlock } from '../src/lib/managedDocs.js';
import { newOxlintConfig } from '../src/lib/lintConfig.js';

/** Matches the real shape returned by lib/release.js's fetchRelease. */
function fakeRelease(version, files, peerDependencies = {}) {
  return {
    version,
    config: { peerDependencies },
    readFile: (relPath) => {
      if (files[relPath] === undefined) throw new Error(`no such file in fake release: ${relPath}`);
      return files[relPath];
    },
    allFiles: () => Object.keys(files).filter((f) => f !== 'toolcrib.config.json'),
    cleanup: async () => {},
  };
}

const CORE_MD = 'Core rules for using toolcrib.';
// #1001: the managed block is sourced from ai-docs/blocks/<id>.md, not the full docs.
const CORE_BLOCK = 'Core block for using toolcrib.\n';

function baseFiles() {
  return {
    'index.ts': 'export {};\n',
    'ai-docs/CORE.md': CORE_MD,
    'ai-docs/NEW_APP.md': 'New app guide.',
    'ai-docs/REFACTOR_APP.md': 'Refactor guide.',
    'ai-docs/blocks/core.md': CORE_BLOCK,
    'ai-docs/blocks/new-app.md': 'New app block.\n',
    'ai-docs/blocks/refactor-app.md': 'Refactor block.\n',
  };
}

describe('initCommand — instruction file targeting', () => {
  let tmpDir;
  let originalCwd;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'toolcrib-init-test-'));
    originalCwd = process.cwd();
    process.chdir(tmpDir);
    fs.writeFileSync(path.join(tmpDir, 'package.json'), JSON.stringify({ name: 'x', dependencies: { react: '^19.0.0' } }, null, 2) + '\n');
    vi.resetAllMocks();
    resolveVersion.mockImplementation((v) => Promise.resolve(v === 'latest' ? '1.0.0' : v));
    fetchRelease.mockImplementation((v) => Promise.resolve(fakeRelease(v === 'latest' ? '1.0.0' : v, baseFiles())));
  });

  afterEach(() => {
    process.chdir(originalCwd);
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('writes the managed block into an existing CLAUDE.md instead of creating a new AGENTS.md', async () => {
    fs.writeFileSync(path.join(tmpDir, 'CLAUDE.md'), '# My existing Claude Code instructions\n');

    await initCommand({ version: 'latest', situation: 'new' });

    const patchDir = path.join(tmpDir, 'toolcrib-patches');
    const patchFiles = fs.readdirSync(patchDir);

    expect(patchFiles.some((f) => f.includes('CLAUDE.md'))).toBe(true);
    expect(patchFiles.some((f) => f.includes('AGENTS.md'))).toBe(false);
  });

  it('writes into an existing AGENTS.md when present and no CLAUDE.md exists', async () => {
    fs.writeFileSync(path.join(tmpDir, 'AGENTS.md'), '# My existing instructions\n');

    await initCommand({ version: 'latest', situation: 'new' });

    const patchDir = path.join(tmpDir, 'toolcrib-patches');
    const patchFiles = fs.readdirSync(patchDir);

    expect(patchFiles.some((f) => f.includes('AGENTS.md'))).toBe(true);
    expect(patchFiles.some((f) => f.includes('CLAUDE.md'))).toBe(false);
  });

  it('prefers AGENTS.md when both AGENTS.md and CLAUDE.md already exist', async () => {
    fs.writeFileSync(path.join(tmpDir, 'AGENTS.md'), '# Existing AGENTS.md\n');
    fs.writeFileSync(path.join(tmpDir, 'CLAUDE.md'), '# Existing CLAUDE.md\n');

    await initCommand({ version: 'latest', situation: 'new' });

    const patchDir = path.join(tmpDir, 'toolcrib-patches');
    const patchFiles = fs.readdirSync(patchDir);

    expect(patchFiles.some((f) => f.includes('AGENTS.md'))).toBe(true);
    expect(patchFiles.some((f) => f.includes('CLAUDE.md'))).toBe(false);
  });

  it('falls back to creating a new AGENTS.md when neither file exists', async () => {
    await initCommand({ version: 'latest', situation: 'new' });

    const patchDir = path.join(tmpDir, 'toolcrib-patches');
    const patchFiles = fs.readdirSync(patchDir);

    expect(patchFiles.some((f) => f.includes('AGENTS.md'))).toBe(true);
  });

  it('also proposes a CLAUDE.md stub pointing at AGENTS.md when neither file existed yet, so Claude Code can discover it', async () => {
    await initCommand({ version: 'latest', situation: 'new' });

    const patchDir = path.join(tmpDir, 'toolcrib-patches');
    const patchFiles = fs.readdirSync(patchDir);
    const claudePatchFile = patchFiles.find((f) => f.includes('CLAUDE.md'));

    expect(claudePatchFile).toBeDefined();
    const claudePatchContent = fs.readFileSync(path.join(patchDir, claudePatchFile), 'utf-8');
    expect(claudePatchContent).toContain('@AGENTS.md');
  });
});

describe('initCommand — dependency conflict exit code', () => {
  let tmpDir;
  let originalCwd;
  let originalExitCode;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'toolcrib-init-conflict-test-'));
    originalCwd = process.cwd();
    process.chdir(tmpDir);
    vi.resetAllMocks();
    resolveVersion.mockImplementation((v) => Promise.resolve(v === 'latest' ? '1.0.0' : v));
    fetchRelease.mockImplementation((v) =>
      Promise.resolve(fakeRelease(v === 'latest' ? '1.0.0' : v, baseFiles(), { react: '^18.3.1 || ^19.0.0' }))
    );
    // process.exitCode is process-global state, not reset between tests by
    // vitest itself — save/restore it explicitly so a conflict asserted in
    // one test can't leak into the next test's assertion.
    originalExitCode = process.exitCode;
  });

  afterEach(() => {
    process.chdir(originalCwd);
    fs.rmSync(tmpDir, { recursive: true, force: true });
    process.exitCode = originalExitCode;
  });

  it('sets a non-zero exit code when a real dependency conflict is found — otherwise a caller checking $? cannot tell a conflicted init from a clean one', async () => {
    fs.writeFileSync(
      path.join(tmpDir, 'package.json'),
      JSON.stringify({ name: 'x', dependencies: { react: '^17.0.0' } }, null, 2) + '\n'
    );
    process.exitCode = 0;

    await initCommand({ version: 'latest', situation: 'new' });

    expect(process.exitCode).toBe(1);
  });

  it('leaves the exit code untouched when the consumer\'s declared range is compatible (e.g. React 19)', async () => {
    fs.writeFileSync(
      path.join(tmpDir, 'package.json'),
      JSON.stringify({ name: 'x', dependencies: { react: '^19.0.0' } }, null, 2) + '\n'
    );
    process.exitCode = 0;

    await initCommand({ version: 'latest', situation: 'new' });

    expect(process.exitCode).toBe(0);
  });
});

describe('initCommand — other early-exit and no-op paths', () => {
  let tmpDir;
  let originalCwd;
  let originalExitCode;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'toolcrib-init-edge-test-'));
    originalCwd = process.cwd();
    process.chdir(tmpDir);
    vi.resetAllMocks();
    originalExitCode = process.exitCode;
  });

  afterEach(() => {
    process.chdir(originalCwd);
    fs.rmSync(tmpDir, { recursive: true, force: true });
    process.exitCode = originalExitCode;
  });

  it('stops the spinner and rethrows when resolving/downloading the release fails', async () => {
    fs.writeFileSync(path.join(tmpDir, 'package.json'), JSON.stringify({ name: 'x', dependencies: { react: '^19.0.0' } }, null, 2) + '\n');
    fetchRelease.mockRejectedValue(new Error('network unreachable'));

    await expect(initCommand({ version: 'latest', situation: 'new' })).rejects.toThrow('network unreachable');
  });

  it('errors, sets exitCode, and cleans up the release when there is no package.json in the current directory', async () => {
    // Deliberately no package.json written -- readJsonIfExists returns null.
    // Vendored files ARE still proposed before this check runs (step 1
    // precedes step 2 in initCommand's own order), so readFile needs real
    // content, not a throw.
    let cleanedUp = false;
    fetchRelease.mockResolvedValue({
      version: '1.0.0',
      config: { peerDependencies: {} },
      readFile: () => 'export {};\n',
      allFiles: () => ['index.ts'],
      cleanup: async () => {
        cleanedUp = true;
      },
    });
    process.exitCode = 0;

    await initCommand({ version: 'latest', situation: 'new' });

    expect(process.exitCode).toBe(1);
    expect(cleanedUp).toBe(true);
    expect(fs.existsSync(path.join(tmpDir, 'toolcrib-patches'))).toBe(false);
  });

  it('reports nothing to do when every proposed change already matches what is on disk', async () => {
    // Construct the "already fully installed" end state directly, using
    // the same lib/ helpers initCommand itself proposes with (rather than
    // duplicating their output format by hand), so this exercises the
    // real changes.isEmpty() early-return path rather than a hand-guessed
    // approximation of it.
    const files = {
      'index.ts': 'export {};\n',
      'ai-docs/CORE.md': 'Core rules.\n',
      'ai-docs/blocks/core.md': 'Core block.\n',
      'ai-docs/blocks/new-app.md': 'New block.\n',
      'ai-docs/blocks/refactor-app.md': 'Refactor block.\n',
    };
    fetchRelease.mockImplementation(() =>
      Promise.resolve({
        version: '1.0.0',
        config: { peerDependencies: {} },
        readFile: (relPath) => files[relPath],
        allFiles: () => Object.keys(files).filter((f) => f !== 'toolcrib.config.json'),
        cleanup: async () => {},
      })
    );

    fs.writeFileSync(
      path.join(tmpDir, 'package.json'),
      JSON.stringify(
        { name: 'x', dependencies: { react: '^19.0.0' }, imports: { '#toolcrib': './toolcrib/index.ts' }, devDependencies: { oxlint: '^1.95.0' }, scripts: { lint: 'oxlint' } },
        null,
        2
      ) + '\n'
    );
    // The lint wiring init stages when there is no lint config, already applied.
    fs.writeFileSync(path.join(tmpDir, '.oxlintrc.json'), newOxlintConfig());
    // allFiles() includes ai-docs/CORE.md too (a real release's vendored
    // payload does ship ai-docs/ as part of it -- see AGENTS.md's own "ships
    // as-is" note), so it needs a matching on-disk copy same as index.ts.
    fs.mkdirSync(path.join(tmpDir, 'toolcrib', 'ai-docs', 'blocks'), { recursive: true });
    fs.writeFileSync(path.join(tmpDir, 'toolcrib', 'index.ts'), files['index.ts']);
    for (const rel of ['ai-docs/CORE.md', 'ai-docs/blocks/core.md', 'ai-docs/blocks/new-app.md', 'ai-docs/blocks/refactor-app.md']) {
      fs.writeFileSync(path.join(tmpDir, 'toolcrib', rel), files[rel]);
    }

    const lockChange = proposeLockUpdate(tmpDir, '1.0.0');
    fs.mkdirSync(path.dirname(path.join(tmpDir, lockChange.relPath)), { recursive: true });
    fs.writeFileSync(path.join(tmpDir, lockChange.relPath), lockChange.proposed);

    const gitignoreChange = proposeGitignore(tmpDir, '1.0.0');
    fs.writeFileSync(path.join(tmpDir, '.gitignore'), gitignoreChange.proposed);

    fs.writeFileSync(path.join(tmpDir, 'AGENTS.md'), buildManagedBlock('core', '1.0.0', files['ai-docs/blocks/core.md']) + '\n');

    await initCommand({ version: 'latest', situation: undefined });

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
    allFiles: () => Object.keys(files).filter((f) => f !== 'toolcrib-tests.config.json'),
    cleanup: async () => {},
  };
}

describe('initCommand — --with-tests', () => {
  let tmpDir;
  let originalCwd;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'toolcrib-init-tests-flag-test-'));
    originalCwd = process.cwd();
    process.chdir(tmpDir);
    fs.writeFileSync(path.join(tmpDir, 'package.json'), JSON.stringify({ name: 'x', dependencies: { react: '^19.0.0' } }, null, 2) + '\n');
    vi.resetAllMocks();
    resolveVersion.mockImplementation((v) => Promise.resolve(v === 'latest' ? '1.0.0' : v));
    fetchRelease.mockImplementation((v) => Promise.resolve(fakeRelease(v === 'latest' ? '1.0.0' : v, baseFiles())));
    fetchTestsRelease.mockImplementation((v) =>
      Promise.resolve(
        fakeTestsRelease(v, { '__tests__/Button.test.tsx': 'export {};\n' }, { vitest: '^4.0.0' })
      )
    );
  });

  afterEach(() => {
    process.chdir(originalCwd);
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('never calls fetchTestsRelease when the flag is omitted', async () => {
    await initCommand({ version: 'latest', situation: 'new' });
    expect(fetchTestsRelease).not.toHaveBeenCalled();
  });

  it('stages the vendored test files under ./toolcrib/__tests__/ when the flag is passed', async () => {
    await initCommand({ version: 'latest', situation: 'new', withTests: true });

    expect(fetchTestsRelease).toHaveBeenCalledWith('1.0.0');
    const patchDir = path.join(tmpDir, 'toolcrib-patches');
    const patchFiles = fs.readdirSync(patchDir);
    expect(patchFiles.some((f) => f.includes('Button.test.tsx'))).toBe(true);
  });

  it('adds the test suite\'s peerDependencies to devDependencies, not dependencies', async () => {
    await initCommand({ version: 'latest', situation: 'new', withTests: true });

    const patchDir = path.join(tmpDir, 'toolcrib-patches');
    const pkgPatch = findPatchFor(patchDir, 'package.json');
    expect(pkgPatch).toBeDefined();
    const patchContent = fs.readFileSync(path.join(patchDir, pkgPatch), 'utf-8');
    expect(patchContent).toContain('devDependencies');
    expect(patchContent).toContain('vitest');
  });

  it('records testsVersion alongside version in the lock file', async () => {
    await initCommand({ version: 'latest', situation: 'new', withTests: true });

    const patchDir = path.join(tmpDir, 'toolcrib-patches');
    const lockPatch = findPatchFor(patchDir, 'toolcrib/.toolcrib-lock.json');
    expect(lockPatch).toBeDefined();
    const patchContent = fs.readFileSync(path.join(patchDir, lockPatch), 'utf-8');
    expect(patchContent).toContain('"testsVersion": "1.0.0"');
  });

  it("records the core zip's provenance in the lock file, keeping testsVersion", async () => {
    fetchRelease.mockImplementation((v) => Promise.resolve({ ...fakeRelease(v, baseFiles()), provenance: 'sigstore' }));

    await initCommand({ version: 'latest', situation: 'new', withTests: true });

    const patchDir = path.join(tmpDir, 'toolcrib-patches');
    const patchContent = fs.readFileSync(path.join(patchDir, findPatchFor(patchDir, 'toolcrib/.toolcrib-lock.json')), 'utf-8');
    expect(patchContent).toContain('"provenance": "sigstore"');
    expect(patchContent).toContain('"testsVersion": "1.0.0"');
  });

  it('resolves "latest" exactly once and reuses the concrete version for both the core and tests fetch — no independent second resolution', async () => {
    await initCommand({ version: 'latest', situation: 'new', withTests: true });

    expect(resolveVersion).toHaveBeenCalledTimes(1);
    expect(fetchRelease).toHaveBeenCalledWith('1.0.0');
    expect(fetchTestsRelease).toHaveBeenCalledWith('1.0.0');
  });

  it('vendors .toolcrib-tests-config.json itself, not just the test files, so a local reader (e.g. toolcrib-mcp) can see the declared peerDependencies later', async () => {
    await initCommand({ version: 'latest', situation: 'new', withTests: true });

    const patchDir = path.join(tmpDir, 'toolcrib-patches');
    const configPatch = findPatchFor(patchDir, 'toolcrib/.toolcrib-tests-config.json');
    expect(configPatch).toBeDefined();
    const patchContent = fs.readFileSync(path.join(patchDir, configPatch), 'utf-8');
    expect(patchContent).toContain('"vitest": "^4.0.0"');
  });

  it('cleans up the already-fetched core release if fetchTestsRelease then fails (regression: this previously leaked it)', async () => {
    let cleanedUp = false;
    fetchRelease.mockImplementation((v) =>
      Promise.resolve({
        ...fakeRelease(v, baseFiles()),
        cleanup: async () => {
          cleanedUp = true;
        },
      })
    );
    fetchTestsRelease.mockRejectedValue(new Error('tests download failed'));

    await expect(initCommand({ version: 'latest', situation: 'new', withTests: true })).rejects.toThrow(
      'tests download failed'
    );
    expect(cleanedUp).toBe(true);
  });
});

/** Find the written patch for a given relPath among writeAll()'s numbered filenames. */
function findPatchFor(patchDir, relPath) {
  const safeName = relPath.replace(/[/\\]/g, '-');
  const files = fs.readdirSync(patchDir);
  return files.find((f) => f.endsWith(`${safeName}.patch`));
}

describe('initCommand — staging safety', () => {
  let tmpDir;
  let originalCwd;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'toolcrib-init-staged-test-'));
    originalCwd = process.cwd();
    process.chdir(tmpDir);
    fs.writeFileSync(path.join(tmpDir, 'package.json'), JSON.stringify({ name: 'x', dependencies: { react: '^19.0.0' } }, null, 2) + '\n');
    vi.resetAllMocks();
    process.exitCode = undefined;
    resolveVersion.mockImplementation((v) => Promise.resolve(v === 'latest' ? '1.0.0' : v));
    fetchRelease.mockImplementation((v) => Promise.resolve(fakeRelease(v === 'latest' ? '1.0.0' : v, baseFiles())));
  });

  afterEach(() => {
    process.chdir(originalCwd);
    process.exitCode = undefined;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('refuses to start over a non-empty ./toolcrib-patches/ and leaves it untouched', async () => {
    const dir = path.join(tmpDir, 'toolcrib-patches');
    fs.mkdirSync(dir);
    fs.writeFileSync(path.join(dir, '0001-keep.patch'), 'unapplied work');

    await initCommand({ version: 'latest', situation: 'new' });

    expect(process.exitCode).toBe(1);
    expect(fetchRelease).not.toHaveBeenCalled();
    expect(fs.readdirSync(dir)).toEqual(['0001-keep.patch']);
  });

  it('proceeds over an existing but empty ./toolcrib-patches/', async () => {
    fs.mkdirSync(path.join(tmpDir, 'toolcrib-patches'));

    await initCommand({ version: 'latest', situation: 'new' });

    expect(process.exitCode).toBeUndefined();
    expect(fs.readdirSync(path.join(tmpDir, 'toolcrib-patches')).length).toBeGreaterThan(0);
  });
});

describe('initCommand — lint wiring', () => {
  let tmpDir;
  let originalCwd;
  let originalExitCode;

  const readPatch = (relPath) => {
    const patchDir = path.join(tmpDir, 'toolcrib-patches');
    const safeName = relPath.replace(/[/\\]/g, '-');
    const file = fs.readdirSync(patchDir).find((f) => f.endsWith(`${safeName}.patch`));
    return file ? fs.readFileSync(path.join(patchDir, file), 'utf-8') : undefined;
  };
  const setPkg = (pkg) => fs.writeFileSync(path.join(tmpDir, 'package.json'), JSON.stringify(pkg, null, 2) + '\n');

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'toolcrib-init-lint-test-'));
    originalCwd = process.cwd();
    process.chdir(tmpDir);
    originalExitCode = process.exitCode;
    vi.resetAllMocks();
    resolveVersion.mockImplementation((v) => Promise.resolve(v === 'latest' ? '1.0.0' : v));
    fetchRelease.mockImplementation((v) => Promise.resolve(fakeRelease(v === 'latest' ? '1.0.0' : v, baseFiles())));
  });

  afterEach(() => {
    process.chdir(originalCwd);
    fs.rmSync(tmpDir, { recursive: true, force: true });
    process.exitCode = originalExitCode;
  });

  it('with no lint config: stages a new .oxlintrc.json and folds oxlint + the lint script into the one package.json patch', async () => {
    setPkg({ name: 'x', dependencies: { react: '^19.0.0' } });
    await initCommand({ version: 'latest', situation: 'new' });

    const oxlintPatch = readPatch('.oxlintrc.json');
    expect(oxlintPatch).toContain('toolcrib/eslint-rules/index.js');
    expect(oxlintPatch).toContain('toolcrib/no-unexplained-zindex');

    const pkgPatch = readPatch('package.json');
    expect(pkgPatch).toContain('"oxlint": "^1.95.0"');
    expect(pkgPatch).toContain('"lint": "oxlint"');
    const patchDir = path.join(tmpDir, 'toolcrib-patches');
    expect(fs.readdirSync(patchDir).filter((f) => f.endsWith('package.json.patch'))).toHaveLength(1);
  });

  it('with an existing .oxlintrc.json: stages an edit, keeping the consumer\'s own rules', async () => {
    setPkg({ name: 'x', dependencies: { react: '^19.0.0' } });
    fs.writeFileSync(path.join(tmpDir, '.oxlintrc.json'), '{\n  "rules": { "react/rules-of-hooks": "error" }\n}\n');
    await initCommand({ version: 'latest', situation: 'new' });

    const oxlintPatch = readPatch('.oxlintrc.json');
    expect(oxlintPatch).toContain('react/rules-of-hooks');
    expect(oxlintPatch).toContain('+    "toolcrib/no-missing-use-client": "error"');
    expect(readPatch('package.json')).not.toContain('oxlint');
  });

  it('with an existing .oxlintrc.json carrying a BOM: the patch still names the file (before-side kept raw)', async () => {
    setPkg({ name: 'x', dependencies: { react: '^19.0.0' } });
    fs.writeFileSync(path.join(tmpDir, '.oxlintrc.json'), '﻿{}\n');
    await initCommand({ version: 'latest', situation: 'new' });
    expect(readPatch('.oxlintrc.json')).toBeDefined();
  });

  it('with an ESLint flat config: changes nothing lint-related', async () => {
    setPkg({ name: 'x', dependencies: { react: '^19.0.0' } });
    fs.writeFileSync(path.join(tmpDir, 'eslint.config.js'), 'export default [];');
    await initCommand({ version: 'latest', situation: 'new' });

    expect(readPatch('.oxlintrc.json')).toBeUndefined();
    expect(readPatch('package.json')).not.toContain('oxlint');
  });

  it('reports an incompatible existing oxlint as a dependency conflict', async () => {
    setPkg({ name: 'x', devDependencies: { oxlint: '^0.9.0' } });
    process.exitCode = 0;
    await initCommand({ version: 'latest', situation: 'new' });
    expect(process.exitCode).toBe(1);
  });
});
