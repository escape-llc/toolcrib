import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { beforeEach, afterEach } from 'vitest';

/**
 * Shared fixture-tree helpers for the cli tests (#1344). Reach for these
 * instead of hand-rolling mkdtemp + writeFileSync per test file.
 */

/**
 * Write a tree under `root` from a plain object: key = forward-slash relative
 * path, value = string (written as-is), Buffer, or any other value (written as
 * pretty JSON with a trailing newline, for package.json and friends). A key
 * ending in `/` makes an empty directory; an `undefined` value is skipped.
 */
export function writeTree(root, tree) {
  for (const [relPath, value] of Object.entries(tree)) {
    if (value === undefined) continue; // lets an override drop a file from a base tree
    const target = path.join(root, ...relPath.split('/'));
    if (relPath.endsWith('/')) {
      fs.mkdirSync(target, { recursive: true });
      continue;
    }
    fs.mkdirSync(path.dirname(target), { recursive: true });
    if (typeof value === 'string' || Buffer.isBuffer(value)) fs.writeFileSync(target, value);
    else fs.writeFileSync(target, JSON.stringify(value, null, 2) + '\n');
  }
}

/** A fresh realpath'd temp directory. Caller removes it with `removeTree`. */
export function makeTmpDir(prefix = 'toolcrib-tree-') {
  return fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), prefix)));
}

export function removeTree(root) {
  // Windows cannot delete a directory that is the process cwd (EPERM).
  const rel = path.relative(root, process.cwd());
  if (!rel.startsWith('..') && !path.isAbsolute(rel)) process.chdir(os.tmpdir());
  fs.rmSync(root, { recursive: true, force: true });
}

/**
 * Per-test temp dir. Call at describe or file scope. beforeEach makes the dir
 * (and chdirs into it with `chdir`), afterEach restores the cwd and removes it.
 * `handle.dir` throws outside a test so a stale path never passes silently.
 */
export function useTmpDir(prefix, { chdir = false } = {}) {
  let current;
  let originalCwd;
  beforeEach(() => {
    originalCwd = process.cwd();
    current = makeTmpDir(prefix);
    if (chdir) process.chdir(current);
  });
  afterEach(() => {
    const dir = current;
    current = undefined;
    process.chdir(originalCwd);
    if (dir) removeTree(dir);
  });
  return {
    get dir() {
      if (current === undefined) throw new Error('useTmpDir: dir read outside a test');
      return current;
    },
  };
}

/** Run git in `cwd` and return stdout (a Buffer when `encoding: null`). */
export function git(cwd, args, { input, encoding = 'utf8' } = {}) {
  return execFileSync('git', args, { cwd, input, encoding, stdio: ['pipe', 'pipe', 'pipe'] });
}

/** `git init` at `dir` with autocrlf off and, by default, a throwaway identity. */
export function initRepo(dir, { identity = true } = {}) {
  git(dir, ['init', '-q']);
  git(dir, ['config', 'core.autocrlf', 'false']);
  if (identity) {
    git(dir, ['config', 'user.email', 't@example.com']);
    git(dir, ['config', 'user.name', 't']);
  }
}

/** `git init` a real repository at `dir` (so `.git` is a directory). */
export function gitInit(dir) {
  execFileSync('git', ['init', '-q'], { cwd: dir, stdio: ['ignore', 'pipe', 'pipe'] });
}

/** Make a temp dir, write `tree` into it, optionally `git init` it. */
export function makeTree(tree, { git = false, prefix } = {}) {
  const root = makeTmpDir(prefix);
  writeTree(root, tree);
  if (git) gitInit(root);
  return root;
}

/** Read every file under `root` into `{ 'forward/slash/path': content }`, skipping `.git`. */
export function readTree(root) {
  const out = {};
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === '.git') continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else out[path.relative(root, full).split(path.sep).join('/')] = fs.readFileSync(full, 'utf-8');
    }
  };
  if (fs.existsSync(root)) walk(root);
  return out;
}

/** The staged patches of `<root>/toolcrib-patches` as `{ 'NNNN-name.patch': content }`, sorted by name. */
export function readStagedPatches(root) {
  const dir = path.join(root, 'toolcrib-patches');
  if (!fs.existsSync(dir)) return {};
  const out = {};
  for (const name of fs.readdirSync(dir).sort()) {
    if (name.endsWith('.patch')) out[name] = fs.readFileSync(path.join(dir, name), 'utf-8');
  }
  return out;
}

/**
 * The target path of every staged patch (the `+++ b/<path>` header), sorted.
 * Throws on an empty parse so a changed header format cannot make a test pass
 * vacuously.
 */
export function stagedTargets(root) {
  const patches = readStagedPatches(root);
  const targets = [];
  for (const [name, content] of Object.entries(patches)) {
    const m = /^\+\+\+ (?:b\/)?([^\t\r\n]+)/m.exec(content);
    if (!m) throw new Error(`no +++ header in staged patch ${name}`);
    targets.push(m[1]);
  }
  if (targets.length === 0) throw new Error(`no staged patches under ${root}`);
  return targets.sort();
}

/** The staged patch whose target is exactly `target`, or undefined. */
export function stagedPatchFor(root, target) {
  for (const content of Object.values(readStagedPatches(root))) {
    const m = /^\+\+\+ (?:b\/)?([^\t\r\n]+)/m.exec(content);
    if (m && m[1] === target) return content;
  }
  return undefined;
}

/** `to` as seen from `from`, forward slashes (how the CLI prints paths, R8). */
export function relFrom(from, to) {
  return path.relative(from, to).split(path.sep).join('/');
}
