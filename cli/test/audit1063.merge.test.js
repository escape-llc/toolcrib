import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

// Audit #1063 (issue #1156): merge summary and managed-block version laws.
vi.mock('../src/lib/release.js', () => ({
  fetchRelease: vi.fn(),
  fetchTestsRelease: vi.fn(),
}));

import { fetchRelease } from '../src/lib/release.js';
import { mergeCommand } from '../src/commands/merge.js';
import { buildManagedBlock } from '../src/lib/managedDocs.js';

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

// #1001: managed blocks are sourced from ai-docs/blocks/<id>.md in a release.
function withBlocks(files, coreBlock) {
  return {
    ...files,
    'ai-docs/blocks/core.md': coreBlock,
    'ai-docs/blocks/new-app.md': 'New app block.\n',
    'ai-docs/blocks/refactor-app.md': 'Refactor block.\n',
  };
}

describe('mergeCommand — audit #1063 laws', () => {
  let tmpDir;
  let originalCwd;
  let out;
  let writeSpy;
  const patchDir = () => path.join(tmpDir, 'toolcrib-patches');
  const patchNames = () => (fs.existsSync(patchDir()) ? fs.readdirSync(patchDir()) : []);
  const kitWrite = (rel, content) => {
    const p = path.join(tmpDir, 'toolcrib', ...rel.split('/'));
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, content);
  };

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'toolcrib-audit-merge-'));
    originalCwd = process.cwd();
    process.chdir(tmpDir);
    fs.writeFileSync(path.join(tmpDir, 'package.json'), JSON.stringify({ name: 'x', dependencies: {}, imports: { '#toolcrib': './toolcrib/index.ts' } }, null, 2) + '\n');
    kitWrite('.toolcrib-lock.json', JSON.stringify({ version: '1.0.0' }, null, 2) + '\n');
    vi.resetAllMocks();
    out = [];
    writeSpy = vi.spyOn(process.stdout, 'write').mockImplementation((chunk) => {
      out.push(String(chunk));
      return true;
    });
  });

  afterEach(() => {
    writeSpy.mockRestore();
    process.chdir(originalCwd);
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  async function run(oldFiles, newFiles) {
    fetchRelease.mockImplementation((v) => Promise.resolve(fakeRelease(v, v === '1.0.0' ? oldFiles : newFiles)));
    await mergeCommand({ version: '2.0.0' });
    return out.join('');
  }

  // Law 1 (stated behavior): only files that actually change count as updated.
  it('does not count or patch a file identical between releases (local matches)', async () => {
    kitWrite('same.ts', 'same\n');
    kitWrite('changed.ts', 'old\n');
    const summary = await run(
      { 'same.ts': 'same\n', 'changed.ts': 'old\n' },
      { 'same.ts': 'same\n', 'changed.ts': 'new\n' }
    );

    expect(summary).toMatch(/\b1 updated,/); // only changed.ts
    expect(patchNames().some((f) => f.endsWith('toolcrib-same.ts.patch'))).toBe(false);
  });

  it('does not count or patch a file identical between releases that the project lacks locally', async () => {
    const summary = await run({ 'same.ts': 'same\n' }, { 'same.ts': 'same\n' });
    expect(summary).toMatch(/\b0 updated,/);
    expect(patchNames().some((f) => f.endsWith('toolcrib-same.ts.patch'))).toBe(false);
  });

  it('does not count or patch a file identical between releases that the project edited', async () => {
    kitWrite('same.ts', 'my edit\n');
    const summary = await run({ 'same.ts': 'same\n' }, { 'same.ts': 'same\n' });
    expect(summary).toMatch(/\b0 updated,/);
    expect(patchNames().some((f) => f.endsWith('toolcrib-same.ts.patch'))).toBe(false);
  });

  // Law 2: unchanged content, new release version -> fence header advances; not counted as updated.
  it('advances the managed fence version when the block content is unchanged, without counting it as updated', async () => {
    const core = '# Core\nSame rules.\n';
    fs.writeFileSync(path.join(tmpDir, 'AGENTS.md'), `# My Project\n\n${buildManagedBlock('core', '1.0.0', core)}\n`);
    kitWrite('index.ts', 'export {};\n');
    kitWrite('ai-docs/CORE.md', core);
    // #1001: the block body comes from ai-docs/blocks/core.md in the new release.
    const files = withBlocks({ 'index.ts': 'export {};\n', 'ai-docs/CORE.md': core }, core);
    for (const rel of Object.keys(files)) kitWrite(rel, files[rel]);
    const summary = await run(files, files);

    const patch = patchNames().find((f) => f.endsWith('AGENTS.md.patch'));
    expect(patch).toBeDefined();
    const content = fs.readFileSync(path.join(patchDir(), patch), 'utf-8');
    expect(content).toContain('-<!-- toolcrib:managed:core:start version=1.0.0 -->');
    expect(content).toContain('+<!-- toolcrib:managed:core:start version=2.0.0 -->');
    expect(summary).toMatch(/\b0 updated,/); // the unchanged block is not counted
  });

  it('counts a managed block as updated when its content changed', async () => {
    const oldCore = '# Core\nOld rules.\n';
    const newCore = '# Core\nNew rules.\n';
    fs.writeFileSync(path.join(tmpDir, 'AGENTS.md'), `# My Project\n\n${buildManagedBlock('core', '1.0.0', oldCore)}\n`);
    kitWrite('index.ts', 'export {};\n');
    kitWrite('ai-docs/CORE.md', oldCore);
    const oldFiles = withBlocks({ 'index.ts': 'export {};\n', 'ai-docs/CORE.md': oldCore }, oldCore);
    for (const rel of Object.keys(oldFiles)) kitWrite(rel, oldFiles[rel]);
    const summary = await run(
      oldFiles,
      withBlocks({ 'index.ts': 'export {};\n', 'ai-docs/CORE.md': newCore }, newCore)
    );
    // CORE.md + blocks/core.md vendored files (both changed) + AGENTS.md block
    expect(summary).toMatch(/\b3 updated,/);
  });
});
