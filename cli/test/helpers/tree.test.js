import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import * as tree from './tree.js';

const real = (p) => fs.realpathSync.native(p);
const rawGit = (cwd, args) =>
  execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] });

const seenDirs = [];
const startCwd = process.cwd();

describe('useTmpDir: dir lifecycle', () => {
  let earlyRead;
  let handle;
  try {
    handle = tree.useTmpDir('tree-test-a-');
    try {
      void handle.dir;
      earlyRead = 'no throw';
    } catch (e) {
      earlyRead = 'threw';
    }
  } catch (e) {
    earlyRead = `useTmpDir failed: ${e.message}`;
  }
  let first;

  it('hands out an existing directory with the prefix and a file can be written', () => {
    first = handle.dir;
    seenDirs.push(first);
    expect(fs.statSync(first).isDirectory()).toBe(true);
    expect(path.basename(first).startsWith('tree-test-a-')).toBe(true);
    fs.writeFileSync(path.join(first, 'marker.txt'), 'x');
  });

  it('gives each test a fresh directory', () => {
    seenDirs.push(handle.dir);
    expect(handle.dir).not.toBe(first);
    expect(fs.existsSync(path.join(handle.dir, 'marker.txt'))).toBe(false);
  });

  it('throws when dir is read before the first beforeEach', () => {
    expect(earlyRead).toBe('threw');
  });
});

describe('useTmpDir: after the describe finished', () => {
  it('removed every directory it handed out', () => {
    expect(seenDirs.length).toBeGreaterThanOrEqual(2);
    for (const d of seenDirs) expect(fs.existsSync(d)).toBe(false);
  });
});

describe('useTmpDir: dir outside a test', () => {
  const handle = tree.useTmpDir('tree-test-out-');
  it('works inside a test', () => {
    expect(fs.existsSync(handle.dir)).toBe(true);
  });
  it('(captured handle used after)', () => {
    globalThis.__treeTestHandle = handle;
  });
});

describe('useTmpDir: stale handle', () => {
  it('throws when dir is read after afterEach', () => {
    expect(() => globalThis.__treeTestHandle.dir).toThrow();
    delete globalThis.__treeTestHandle;
  });
});

describe('useTmpDir with chdir: true', () => {
  const handle = tree.useTmpDir('tree-test-cd-', { chdir: true });
  let before;
  it('makes the directory the cwd', () => {
    before = process.cwd();
    expect(real(process.cwd())).toBe(real(handle.dir));
  });
  it('restores the cwd afterwards', () => {
    expect(real(process.cwd())).toBe(real(handle.dir));
  });
  it('(sentinel)', () => {
    expect(before).toBeDefined();
  });
});

describe('useTmpDir with chdir: true, after', () => {
  it('restored the prior cwd', () => {
    expect(real(process.cwd())).toBe(real(startCwd));
  });
});

describe('useTmpDir without chdir', () => {
  const handle = tree.useTmpDir('tree-test-sub-');
  let dirUsed;
  let before;
  it('a test that chdirs into a subfolder', () => {
    before = process.cwd();
    dirUsed = handle.dir;
    const sub = path.join(handle.dir, 'sub');
    fs.mkdirSync(sub);
    process.chdir(sub);
    expect(real(process.cwd())).toBe(real(sub));
  });
  it('has the prior cwd restored and the dir removed', () => {
    expect(process.cwd()).toBe(before);
    expect(fs.existsSync(dirUsed)).toBe(false);
  });
});

describe('useTmpDir hook order', () => {
  const handle = tree.useTmpDir('tree-test-hook-');
  let seenInBefore;
  let existedInAfter;
  let dirInTest;
  beforeEach(() => {
    seenInBefore = handle.dir;
  });
  afterEach(() => {
    existedInAfter = fs.existsSync(dirInTest);
    afterEachRan = true;
  });
  let afterEachRan = false;

  it('caller beforeEach sees dir', () => {
    dirInTest = handle.dir;
    expect(seenInBefore).toBe(dirInTest);
  });
  it('caller afterEach saw the directory still on disk', () => {
    expect(afterEachRan).toBe(true);
    expect(existedInAfter).toBe(true);
  });
});

describe('git()', () => {
  const handle = tree.useTmpDir('tree-test-git-');
  it('returns stdout as a string', () => {
    rawGit(handle.dir, ['init', '-q']);
    const out = tree.git(handle.dir, ['rev-parse', '--git-dir']);
    expect(typeof out).toBe('string');
    expect(out.trim()).toBe('.git');
  });
  it('returns a Buffer with encoding: null', () => {
    rawGit(handle.dir, ['init', '-q']);
    const out = tree.git(handle.dir, ['rev-parse', '--git-dir'], { encoding: null });
    expect(Buffer.isBuffer(out)).toBe(true);
    expect(out.toString().trim()).toBe('.git');
  });
  it('passes input as stdin', () => {
    rawGit(handle.dir, ['init', '-q']);
    const out = tree.git(handle.dir, ['hash-object', '--stdin'], { input: 'hello\n' });
    expect(out.trim()).toBe('ce013625030ba8dba906f756967f9e9ca394464a');
  });
});

describe('initRepo()', () => {
  const handle = tree.useTmpDir('tree-test-init-');
  it('makes a repo with autocrlf false and the default identity', () => {
    tree.initRepo(handle.dir);
    expect(fs.statSync(path.join(handle.dir, '.git')).isDirectory()).toBe(true);
    expect(rawGit(handle.dir, ['config', 'core.autocrlf']).trim()).toBe('false');
    expect(rawGit(handle.dir, ['config', 'user.email']).trim()).toBe('t@example.com');
    expect(rawGit(handle.dir, ['config', 'user.name']).trim()).toBe('t');
  });
  it('identity: false sets autocrlf but no local identity', () => {
    tree.initRepo(handle.dir, { identity: false });
    expect(rawGit(handle.dir, ['config', 'core.autocrlf']).trim()).toBe('false');
    expect(() => rawGit(handle.dir, ['config', '--local', 'user.email'])).toThrow();
  });
});
