import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

vi.mock('../src/lib/release.js', () => ({
  fetchRelease: vi.fn(),
  fetchTestsRelease: vi.fn(),
}));
vi.mock('../src/lib/github.js', () => ({
  resolveVersion: vi.fn(),
}));

import { fetchRelease } from '../src/lib/release.js';
import { resolveVersion } from '../src/lib/github.js';
import { initCommand } from '../src/commands/init.js';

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

// Law 7: an existing-but-empty instruction file still exists.
describe('initCommand — empty instruction files count as existing (audit #1063)', () => {
  let tmpDir;
  let originalCwd;
  const patchDir = () => path.join(tmpDir, 'toolcrib-patches');
  const patchFor = (name) => {
    const f = fs.readdirSync(patchDir()).find((x) => x.endsWith(`${name}.patch`));
    return f ? fs.readFileSync(path.join(patchDir(), f), 'utf-8') : undefined;
  };

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'toolcrib-audit-init-'));
    originalCwd = process.cwd();
    process.chdir(tmpDir);
    fs.writeFileSync(path.join(tmpDir, 'package.json'), JSON.stringify({ name: 'x', dependencies: { react: '^19.0.0' } }, null, 2) + '\n');
    vi.resetAllMocks();
    resolveVersion.mockImplementation((v) => Promise.resolve(v === 'latest' ? '1.0.0' : v));
    fetchRelease.mockImplementation((v) =>
      Promise.resolve(
        fakeRelease(v === 'latest' ? '1.0.0' : v, {
          'index.ts': 'export {};\n',
          'ai-docs/CORE.md': 'Core rules.',
          'ai-docs/NEW_APP.md': 'New.',
          'ai-docs/REFACTOR_APP.md': 'Refactor.',
          'ai-docs/blocks/core.md': 'Core block.\n',
          'ai-docs/blocks/new-app.md': 'New block.\n',
          'ai-docs/blocks/refactor-app.md': 'Refactor block.\n',
        })
      )
    );
  });

  afterEach(() => {
    process.chdir(originalCwd);
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('targets an existing empty CLAUDE.md and does not create AGENTS.md', async () => {
    fs.writeFileSync(path.join(tmpDir, 'CLAUDE.md'), '');
    await initCommand({ version: 'latest', situation: 'new' });

    expect(patchFor('CLAUDE.md')).toBeDefined();
    expect(patchFor('CLAUDE.md')).toContain('toolcrib:managed:');
    expect(patchFor('AGENTS.md')).toBeUndefined();
  });

  it('targets an existing empty AGENTS.md as an edit (not a new file) and proposes no CLAUDE.md stub', async () => {
    fs.writeFileSync(path.join(tmpDir, 'AGENTS.md'), '');
    await initCommand({ version: 'latest', situation: 'new' });

    const agents = patchFor('AGENTS.md');
    expect(agents).toBeDefined();
    expect(agents).toContain('toolcrib:managed:');
    expect(patchFor('CLAUDE.md')).toBeUndefined();
  });
});
