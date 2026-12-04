import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';

import { buildPatch } from '../src/lib/patches.js';

// LAWS.md X02 (issue #1088): for buildPatch(rel, a, b), the patch applied with
// real `git apply` to a tree holding a yields exactly b (byte for byte);
// `git apply -R` of the same patch to a tree holding b yields exactly a.
// A deletion (b = '') and a new file (a = '') hold too; "absent" and '' are the
// same state (a new file starts absent, a deleted file ends absent).
//
// Oracle (outside the code): real git. Per the buildPatch JSDoc a pair that is
// equal after line-ending normalization yields null (no patch), so such pairs
// are excluded from the round-trip and instead checked to return null.
//
// Inputs: a seeded PRNG (mulberry32; cli/ has no fast-check). Cases are batched:
// one temp repo per direction, one file per case, all patches applied in one
// `git apply` (falling back to one-by-one only to name the failing case).

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SEED = 0x1088;
const CASES = 400;
const POOL = [
  'alpha', 'beta', 'gamma', '', ' ', 'trailing space ', '\ttab', 'héllo wörld', '日本語のテキスト',
  'snowman ☃', 'emoji 😀', '- - -', '@@ -1 +1 @@', '+plus', '-minus', ' leading', 'a\\b', '#!/usr/bin/env node',
  '--- a/x', '+++ b/x', 'dup', 'dup', 'dup',
];
const DIRS = ['', 'a/', 'src/lib/', 'deep/er/nest/ed/', 'x_y/z-w/'];

const normalizeEol = (s) => s.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

function generate() {
  const rnd = mulberry32(SEED);
  const int = (n) => Math.floor(rnd() * n);
  const pick = (arr) => arr[int(arr.length)];
  const lines = (n) => Array.from({ length: n }, () => pick(POOL));
  const join = (ls, eol, trail, bom) => (ls.length ? (bom ? '﻿' : '') + ls.join(eol) + (trail ? eol : '') : '');

  const out = [];
  for (let i = 0; i < CASES; i++) {
    const eol = pick(['\n', '\n', '\r\n']);
    const bom = rnd() < 0.15;
    const trailA = rnd() < 0.6;
    const trailB = rnd() < 0.6;
    const la = lines(rnd() < 0.1 ? 0 : 1 + int(12));
    let lb = la.slice();
    const kind = int(10);
    if (kind === 0) lb = [];
    else if (kind === 1) lb = lines(1 + int(6));
    else {
      const edits = 1 + int(4);
      for (let e = 0; e < edits; e++) {
        const op = int(3);
        const at = int(lb.length + 1);
        if (op === 0) lb.splice(at, 0, ...lines(1 + int(2)));
        else if (op === 1 && lb.length) lb.splice(at % lb.length, 1 + int(2));
        else if (lb.length) lb[at % lb.length] = pick(POOL) + 'X';
      }
    }
    const mixB = rnd() < 0.1; // b uses the other line ending for some content
    const a = join(la, eol, trailA, bom);
    const b = join(lb, mixB ? (eol === '\n' ? '\r\n' : '\n') : eol, trailB, bom);
    out.push({ i, rel: `${pick(DIRS)}f${i}.txt`, a, b });
  }
  // Fixed hand-picked edge cases on top of the random ones.
  const fixed = [
    ['', 'x'], ['', 'x\n'], ['x', ''], ['x\n', ''], ['x', 'x\n'], ['x\n', 'x'], ['x\r\n', 'y\r\n'],
    ['﻿x\n', '﻿y\n'], ['﻿x\n', 'y\n'], ['x\n', 'x\r\ny\n'], ['é', 'e'], ['\n', ''], ['\n', '\n\n'],
    ['a\nb\nc', 'a\nB\nc'], ['a\r\nb', 'a\r\nb\r\n'],
  ];
  fixed.forEach(([a, b], k) => out.push({ i: CASES + k, rel: `fixed/g${k}.txt`, a, b }));
  return out;
}

function git(cwd, args, input) {
  return execFileSync('git', args, { cwd, input, stdio: ['pipe', 'pipe', 'pipe'] });
}

function writeTree(root, cases, key) {
  for (const c of cases) {
    const full = path.join(root, c.rel);
    if (c[key] === '') continue; // '' means absent
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, Buffer.from(c[key], 'utf8'));
  }
}

function readState(root, rel) {
  const full = path.join(root, rel);
  return fs.existsSync(full) ? fs.readFileSync(full).toString('utf8') : '';
}

function newRepo(prefix) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  git(dir, ['init', '-q']);
  git(dir, ['config', 'core.autocrlf', 'false']);
  return dir;
}

/** Apply every case's patch; batched first, per-case only to localize a failure. */
function applyAll(root, items, reverse) {
  const flags = ['apply', '--whitespace=nowarn', ...(reverse ? ['-R'] : [])];
  try {
    git(root, flags, Buffer.from(items.map((x) => x.patch).join('\n'), 'utf8'));
    return;
  } catch {
    /* fall through to find the culprit */
  }
  for (const x of items) {
    try {
      git(root, flags, Buffer.from(x.patch, 'utf8'));
    } catch (err) {
      throw new Error(
        `git ${flags.join(' ')} rejected the patch for case ${x.c.i} (${x.c.rel})\n` +
          `a=${JSON.stringify(x.c.a)}\nb=${JSON.stringify(x.c.b)}\n${err.stderr}\npatch:\n${x.patch}`
      );
    }
  }
  throw new Error('batched git apply failed but every patch applied individually');
}

describe('buildPatch round-trips through real git (LAWS.md X02)', () => {
  const all = generate();
  const cases = all.filter((c) => normalizeEol(c.a) !== normalizeEol(c.b));
  const items = cases.map((c) => ({ c, patch: buildPatch(c.rel, c.a, c.b) }));
  const dirs = [];

  beforeAll(() => {
    expect(cases.length).toBeGreaterThan(300);
  });
  afterAll(() => {
    for (const d of dirs) fs.rmSync(d, { recursive: true, force: true });
  });

  it('returns a patch string for every pair that differs after line-ending normalization', () => {
    for (const x of items) expect(typeof x.patch, `case ${x.c.i}`).toBe('string');
  });

  it('returns null for pairs equal after line-ending normalization', () => {
    for (const c of all.filter((c) => normalizeEol(c.a) === normalizeEol(c.b))) {
      expect(buildPatch(c.rel, c.a, c.b), `case ${c.i}`).toBeNull();
    }
    expect(buildPatch('f.txt', 'x\r\n', 'x\n')).toBeNull();
  });

  it('git apply of patch(a->b) on a tree holding a yields exactly b', () => {
    const root = newRepo('toolcrib-x02-fwd-');
    dirs.push(root);
    writeTree(root, cases, 'a');
    applyAll(root, items, false);
    for (const c of cases) {
      expect(readState(root, c.rel), `case ${c.i} ${c.rel}\na=${JSON.stringify(c.a)}\nb=${JSON.stringify(c.b)}`).toBe(c.b);
    }
  });

  it('git apply -R of patch(a->b) on a tree holding b yields exactly a', () => {
    const root = newRepo('toolcrib-x02-rev-');
    dirs.push(root);
    writeTree(root, cases, 'b');
    applyAll(root, items, true);
    for (const c of cases) {
      expect(readState(root, c.rel), `case ${c.i} ${c.rel}\na=${JSON.stringify(c.a)}\nb=${JSON.stringify(c.b)}`).toBe(c.a);
    }
  });
});
