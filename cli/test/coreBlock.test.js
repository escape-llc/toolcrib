import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

// Issue #1001: MANAGED_DOCS points at the small generated blocks under
// ai-docs/blocks/, not the full CORE.md/NEW_APP.md/REFACTOR_APP.md. Fixtures
// below give CORE.md a large sentinel body and the block a small one, so any
// code still reading the old path is distinguishable from code reading the new.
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
import { resolveVersion } from '../src/lib/github.js';
import { initCommand } from '../src/commands/init.js';
import { mergeCommand } from '../src/commands/merge.js';
import { checkManagedBlocks } from '../src/commands/doctor.js';
import { MANAGED_DOCS, buildManagedBlock } from '../src/lib/managedDocs.js';

const FULL_CORE = 'FULL-CORE-SENTINEL\n' + 'a long line of the full manual\n'.repeat(3000); // ~90KB
const BLOCK_CORE = '# toolcrib core block\nImport from #toolcrib. Read ./toolcrib/ai-docs/core/ topics.\n';
const BLOCK_NEW = 'Starting a new app: read `./toolcrib/ai-docs/NEW_APP.md` first.\n';
const BLOCK_REFACTOR = 'Refactoring an app: read `./toolcrib/ai-docs/REFACTOR_APP.md` first.\n';

function files(extra = {}) {
  return {
    'index.ts': 'export {};\n',
    'ai-docs/CORE.md': FULL_CORE,
    'ai-docs/NEW_APP.md': 'FULL-NEW-APP-SENTINEL\n'.repeat(500),
    'ai-docs/REFACTOR_APP.md': 'FULL-REFACTOR-SENTINEL\n'.repeat(500),
    'ai-docs/blocks/core.md': BLOCK_CORE,
    'ai-docs/blocks/new-app.md': BLOCK_NEW,
    'ai-docs/blocks/refactor-app.md': BLOCK_REFACTOR,
    ...extra,
  };
}

function fakeRelease(version, fileMap) {
  return {
    version,
    config: { peerDependencies: {} },
    readFile: (relPath) => {
      if (fileMap[relPath] === undefined) throw new Error(`no such file in fake release: ${relPath}`);
      return fileMap[relPath];
    },
    allFiles: () => Object.keys(fileMap).filter((f) => f !== 'toolcrib.config.json'),
    cleanup: async () => {},
  };
}

function findPatchFor(patchDir, relPath) {
  const safeName = relPath.replace(/[/\\]/g, '-');
  return fs.readdirSync(patchDir).find((f) => f.endsWith(`${safeName}.patch`));
}

describe('MANAGED_DOCS (#1001)', () => {
  it('maps each doc id to its generated block under blocks/', () => {
    expect(MANAGED_DOCS).toEqual({
      core: 'blocks/core.md',
      'new-app': 'blocks/new-app.md',
      'refactor-app': 'blocks/refactor-app.md',
    });
  });
});

describe('initCommand writes the small block (#1001)', () => {
  let tmpDir;
  let originalCwd;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'toolcrib-coreblock-init-'));
    originalCwd = process.cwd();
    process.chdir(tmpDir);
    fs.writeFileSync(path.join(tmpDir, 'package.json'), JSON.stringify({ name: 'x', dependencies: { react: '^19.0.0' } }, null, 2) + '\n');
    vi.resetAllMocks();
    resolveVersion.mockImplementation((v) => Promise.resolve(v === 'latest' ? '1.0.0' : v));
    fetchRelease.mockImplementation((v) => Promise.resolve(fakeRelease(v === 'latest' ? '1.0.0' : v, files())));
  });

  afterEach(() => {
    process.chdir(originalCwd);
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  function agentsPatch() {
    const patchDir = path.join(tmpDir, 'toolcrib-patches');
    const patch = findPatchFor(patchDir, 'AGENTS.md');
    expect(patch).toBeDefined();
    return fs.readFileSync(path.join(patchDir, patch), 'utf-8');
  }

  it('proposes blocks/core.md content, not the full CORE.md, and stays under 6KB', async () => {
    await initCommand({ version: 'latest', situation: undefined });

    const content = agentsPatch();
    expect(content).toContain('Import from #toolcrib');
    expect(content).not.toContain('FULL-CORE-SENTINEL');
    expect(Buffer.byteLength(content, 'utf-8')).toBeLessThan(6144);
  });

  it('adds one situational pointer line for --situation new, from blocks/new-app.md', async () => {
    await initCommand({ version: 'latest', situation: 'new' });

    const content = agentsPatch();
    expect(content).toContain('Starting a new app: read');
    expect(content).not.toContain('FULL-NEW-APP-SENTINEL');
    expect(content).not.toContain('FULL-CORE-SENTINEL');
    expect(Buffer.byteLength(content, 'utf-8')).toBeLessThan(6144);
  });

  it('adds the refactor pointer for --situation refactor, from blocks/refactor-app.md', async () => {
    await initCommand({ version: 'latest', situation: 'refactor' });

    const content = agentsPatch();
    expect(content).toContain('Refactoring an app: read');
    expect(content).not.toContain('FULL-REFACTOR-SENTINEL');
  });
});

describe('mergeCommand replaces an old full-CORE block with the new block (#1001)', () => {
  let tmpDir;
  let originalCwd;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'toolcrib-coreblock-merge-'));
    originalCwd = process.cwd();
    process.chdir(tmpDir);
    fs.writeFileSync(path.join(tmpDir, 'package.json'), JSON.stringify({ name: 'x', dependencies: {} }, null, 2) + '\n');
    fs.mkdirSync(path.join(tmpDir, 'toolcrib'), { recursive: true });
    fs.writeFileSync(path.join(tmpDir, 'toolcrib', '.toolcrib-lock.json'), JSON.stringify({ version: '1.0.0' }, null, 2) + '\n');
    vi.resetAllMocks();
  });

  afterEach(() => {
    process.chdir(originalCwd);
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('proposes swapping the same-id block (older version, full CORE.md) for blocks/core.md, with no shim', async () => {
    // The installed v1.0.0 predates blocks/: it has only the full CORE.md,
    // which is exactly what its managed block holds, unedited.
    const oldFiles = { 'index.ts': 'export {};\n', 'ai-docs/CORE.md': FULL_CORE };
    const newFiles = files();
    fs.writeFileSync(
      path.join(tmpDir, 'AGENTS.md'),
      `# My Project\n\n${buildManagedBlock('core', '1.0.0', FULL_CORE)}\n`
    );
    fetchRelease.mockImplementation((v) =>
      Promise.resolve(v === '1.0.0' ? fakeRelease('1.0.0', oldFiles) : fakeRelease('2.0.0', newFiles))
    );

    await mergeCommand({ version: '2.0.0' });

    const patchDir = path.join(tmpDir, 'toolcrib-patches');
    const patch = findPatchFor(patchDir, 'AGENTS.md');
    expect(patch, 'an AGENTS.md patch').toBeDefined();
    const lines = fs.readFileSync(path.join(patchDir, patch), 'utf-8').split('\n');
    const added = lines.filter((l) => l.startsWith('+') && !l.startsWith('+++')).join('\n');
    const removed = lines.filter((l) => l.startsWith('-') && !l.startsWith('---')).join('\n');
    expect(added).toContain('toolcrib:managed:core:start version=2.0.0');
    expect(added).toContain('Import from #toolcrib');
    expect(added).not.toContain('FULL-CORE-SENTINEL');
    expect(removed).toContain('FULL-CORE-SENTINEL');
    // The user's own content is untouched.
    expect(fs.readFileSync(path.join(tmpDir, 'AGENTS.md'), 'utf-8')).toContain('# My Project');
  });
});

/**
 * Run a command capturing everything it says (thrown error, console, stdout,
 * stderr) and whether it signalled failure (rejection or non-zero exitCode).
 */
async function runCapturing(fn) {
  const chunks = [];
  const push = (...a) => chunks.push(a.map(String).join(' '));
  const spies = [
    vi.spyOn(console, 'log').mockImplementation(push),
    vi.spyOn(console, 'error').mockImplementation(push),
    vi.spyOn(console, 'warn').mockImplementation(push),
    vi.spyOn(process.stdout, 'write').mockImplementation((c) => (chunks.push(String(c)), true)),
    vi.spyOn(process.stderr, 'write').mockImplementation((c) => (chunks.push(String(c)), true)),
  ];
  const priorExit = process.exitCode;
  process.exitCode = undefined;
  let threw = false;
  try {
    await fn();
  } catch (e) {
    threw = true;
    chunks.push(String(e && e.message));
  } finally {
    spies.forEach((s) => s.mockRestore());
  }
  const failed = threw || (process.exitCode !== undefined && process.exitCode !== 0);
  process.exitCode = priorExit;
  return { failed, text: chunks.join('\n') };
}

function expectClearMissingBlockError({ failed, text }) {
  expect(failed, 'command must signal failure').toBe(true);
  expect(text).toContain('ai-docs/blocks/core.md');
  expect(text).toMatch(/predates|older|newer release|managed block/i);
  expect(text).toMatch(/newer release|newer version|upgrade|use a newer/i);
  expect(text).not.toMatch(/no such file in fake release/);
}

// Pre-#1001 release shape: full docs only, no ai-docs/blocks/.
function filesWithoutBlocks() {
  const f = files();
  delete f['ai-docs/blocks/core.md'];
  delete f['ai-docs/blocks/new-app.md'];
  delete f['ai-docs/blocks/refactor-app.md'];
  return f;
}

describe('a release lacking ai-docs/blocks/ fails clearly (#1001)', () => {
  let tmpDir;
  let originalCwd;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'toolcrib-coreblock-missing-'));
    originalCwd = process.cwd();
    process.chdir(tmpDir);
    fs.writeFileSync(path.join(tmpDir, 'package.json'), JSON.stringify({ name: 'x', dependencies: { react: '^19.0.0' } }, null, 2) + '\n');
    vi.resetAllMocks();
    resolveVersion.mockImplementation((v) => Promise.resolve(v === 'latest' ? '1.0.0' : v));
  });

  afterEach(() => {
    process.chdir(originalCwd);
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('init names ai-docs/blocks/core.md and says the release predates managed blocks', async () => {
    fetchRelease.mockImplementation((v) =>
      Promise.resolve(fakeRelease(v === 'latest' ? '1.0.0' : v, filesWithoutBlocks()))
    );

    const result = await runCapturing(() => initCommand({ version: 'latest', situation: undefined }));

    expectClearMissingBlockError(result);
  });

  it('merge against a new release lacking blocks fails the same way, not silently', async () => {
    fs.mkdirSync(path.join(tmpDir, 'toolcrib'), { recursive: true });
    fs.writeFileSync(path.join(tmpDir, 'toolcrib', '.toolcrib-lock.json'), JSON.stringify({ version: '1.0.0' }, null, 2) + '\n');
    const agents = `# My Project\n\n${buildManagedBlock('core', '1.0.0', FULL_CORE)}\n`;
    fs.writeFileSync(path.join(tmpDir, 'AGENTS.md'), agents);
    fetchRelease.mockImplementation((v) => Promise.resolve(fakeRelease(v, filesWithoutBlocks())));

    const result = await runCapturing(() => mergeCommand({ version: '2.0.0' }));

    expectClearMissingBlockError(result);
    // Nothing proposed for the managed block, and the file is untouched.
    expect(fs.readFileSync(path.join(tmpDir, 'AGENTS.md'), 'utf-8')).toBe(agents);
  });
});

describe('doctor compares against blocks/core.md (#1001)', () => {
  let tmpDir;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'toolcrib-coreblock-doctor-'));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('reports no drift for a block written from the release\'s blocks/core.md', async () => {
    const release = fakeRelease('2.0.0', files());
    fs.writeFileSync(path.join(tmpDir, 'AGENTS.md'), buildManagedBlock('core', '2.0.0', BLOCK_CORE));

    expect(await checkManagedBlocks(tmpDir, release)).toEqual([]);
  });

  it('flags a block that still holds the old full CORE.md as edited/drifted', async () => {
    const release = fakeRelease('2.0.0', files());
    fs.writeFileSync(path.join(tmpDir, 'AGENTS.md'), buildManagedBlock('core', '2.0.0', FULL_CORE));

    const messages = await checkManagedBlocks(tmpDir, release);
    expect(messages.length).toBeGreaterThan(0);
  });
});
