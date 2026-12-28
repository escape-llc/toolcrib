import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { useTmpDir } from './helpers/tree.js';

vi.mock('../src/lib/git.js', () => ({
  isGitInstalled: vi.fn(),
  ensureGitRepo: vi.fn(),
  gitApplyStreaming: vi.fn(),
}));
vi.mock('../src/lib/patchFallback.js', () => ({
  applyPatchFallback: vi.fn(),
}));

import { isGitInstalled, ensureGitRepo, gitApplyStreaming } from '../src/lib/git.js';
import { applyCommand } from '../src/commands/apply.js';

// Law 5: a failed patch makes the process exit non-zero.
describe('applyCommand exit code (audit #1063)', () => {
  const tmp = useTmpDir('toolcrib-audit-apply-', { chdir: true });
  let tmpDir;
  let originalExitCode;

  beforeEach(() => {
    tmpDir = tmp.dir;
    originalExitCode = process.exitCode;
    process.exitCode = undefined;
    vi.resetAllMocks();
    isGitInstalled.mockResolvedValue(true);
    ensureGitRepo.mockResolvedValue(true);
    fs.mkdirSync(path.join(tmpDir, 'toolcrib-patches'), { recursive: true });
    fs.writeFileSync(path.join(tmpDir, 'toolcrib-patches', '0001-a.patch'), 'p\n');
    fs.writeFileSync(path.join(tmpDir, 'toolcrib-patches', '0002-b.patch'), 'p\n');
  });

  afterEach(() => {
    process.exitCode = originalExitCode;
  });

  it('sets process.exitCode to 1 when any patch fails', async () => {
    gitApplyStreaming
      .mockResolvedValueOnce({ success: true })
      .mockResolvedValueOnce({ success: false, error: 'hunk failed' });
    await applyCommand();
    expect(process.exitCode).toBe(1);
  });

  it('leaves process.exitCode unset/0 when every patch applies', async () => {
    gitApplyStreaming.mockResolvedValue({ success: true });
    await applyCommand();
    expect([undefined, 0]).toContain(process.exitCode);
  });
});
