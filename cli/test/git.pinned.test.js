import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { gitMergeFile, gitApplyStreaming, isInsideGitRepo } from '../src/lib/git.js';
import { useTmpDir } from './helpers/tree.js';

const PIN = 'pinned behaviour: confirm the change was intended';
const labels = { ours: 'ours', base: 'base', theirs: 'theirs' };

describe('git.js (pinned)', () => {
  const tmp = useTmpDir('toolcrib-git-pinned-');

  it('gitMergeFile rejects when git errors out (binary input)', async () => {
    const dir = tmp.dir;
    fs.writeFileSync(path.join(dir, 'ours'), Buffer.from([0, 1, 2, 3]));
    fs.writeFileSync(path.join(dir, 'base'), Buffer.from([0, 1, 2, 4]));
    fs.writeFileSync(path.join(dir, 'theirs'), Buffer.from([0, 1, 2, 5]));
    await expect(gitMergeFile(dir, labels), PIN).rejects.toBeTruthy();
  });

  it('gitMergeFile reports the conflict count and a clean merge as zero', async () => {
    const dir = tmp.dir;
    fs.writeFileSync(path.join(dir, 'base'), 'a\nb\nc\n');
    fs.writeFileSync(path.join(dir, 'ours'), 'a\nb\nc\nd\n');
    fs.writeFileSync(path.join(dir, 'theirs'), 'a\nb\nc\n');
    const clean = await gitMergeFile(dir, labels);
    expect(clean.conflicts, PIN).toBe(0);
    fs.writeFileSync(path.join(dir, 'ours'), 'a\nX\nc\n');
    fs.writeFileSync(path.join(dir, 'theirs'), 'a\nY\nc\n');
    const conflicted = await gitMergeFile(dir, labels);
    expect(conflicted.conflicts, PIN).toBe(1);
  });

  it('gitApplyStreaming reports failure for a missing patch file', async () => {
    const r = await gitApplyStreaming(path.join(tmp.dir, 'missing.patch'), tmp.dir);
    expect(r.success, PIN).toBe(false);
  });

  it('isInsideGitRepo is false for a directory that does not exist', async () => {
    expect(await isInsideGitRepo(path.join(tmp.dir, 'nope')), PIN).toBe(false);
  });
});
