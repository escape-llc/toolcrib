import { describe, it, expect } from 'vitest';
import path from 'node:path';

import { assertSafeZipEntries } from '../src/lib/zip.js';

// LAWS.md X10 (issue #1090): assertSafeZipEntries rejects an entry if and
// only if its name is absolute (leading / or \), drive-lettered (X:),
// contains a NUL, has a `..` segment when split on either / or \, or the
// entry is a symlink; every other entry is accepted.
//
// Sources outside the code:
//  - ZIP APPNOTE.TXT 4.3.12 (central directory header layout),
//    4.4.15 (external file attributes: Unix mode in the high 16 bits;
//    S_IFLNK = 0o120000), 4.4.17 (file name field).
//  - POSIX / Win32 path semantics (a name that resolves outside the
//    extraction root is a zip-slip).
//
// No fast-check in cli/package.json (and none may be added here), so this
// uses a small seeded PRNG (mulberry32) for reproducible generation.

/** Build a one-entry zip central directory by hand, per APPNOTE 4.3.12. */
function makeZip(entries) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const { name, symlink } of entries) {
    const nameBuf = Buffer.from(name, 'utf8');
    const local = Buffer.alloc(30 + nameBuf.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(nameBuf.length, 26);
    nameBuf.copy(local, 30);
    const central = Buffer.alloc(46 + nameBuf.length);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(symlink ? (3 << 8) | 20 : 20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(nameBuf.length, 28);
    if (symlink) central.writeUInt32LE((0o120777 << 16) >>> 0, 38); // 4.4.15
    central.writeUInt32LE(offset, 42);
    nameBuf.copy(central, 46);
    locals.push(local);
    centrals.push(central);
    offset += local.length;
  }
  const dir = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(dir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, dir, eocd]);
}

function rejects(name, symlink = false) {
  try {
    assertSafeZipEntries(makeZip([{ name, symlink }]));
    return false;
  } catch (e) {
    if (/Not a readable zip/.test(String(e.message))) throw e; // harness bug, not a verdict
    return true;
  }
}

/** The law, written from the rule text alone. */
function oracleRejects(name, symlink) {
  if (symlink) return true;
  if (name.startsWith('/') || name.startsWith('\\')) return true;
  if (/^[A-Za-z]:/.test(name)) return true;
  if (name.includes('\0')) return true;
  return name.split(/[\\/]/).includes('..');
}

/**
 * Independent cross-check: does resolving under a root escape it? Judged by
 * the resolved string's prefix, NOT path.*.relative(): relative() misreads a
 * mid-path `C:` segment ("a/C:/x") as a new drive root, which is a Node path
 * quirk (on NTFS a colon there is an invalid name / alternate-data-stream
 * marker, not directory traversal). Reported as an oracle ambiguity.
 */
function escapesRoot(name) {
  const posixRoot = '/srv/root';
  const winRoot = 'C:\\srv\\root';
  const px = path.posix.resolve(posixRoot, name);
  const wx = path.win32.resolve(winRoot, name);
  const posixEsc = !(px === posixRoot || px.startsWith(posixRoot + '/'));
  const winEsc = !(wx.toLowerCase() === winRoot.toLowerCase() || wx.toLowerCase().startsWith(winRoot.toLowerCase() + '\\'));
  return { posixEsc, winEsc };
}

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

const ALPHABET = ['/', '/', '\\', '\\', '.', '.', '.', ':', '\0', 'a', 'b', 'C', 'z', ' ', '1'];
const SEGMENTS = ['..', '.', '...', 'a', 'b c', '..a', 'a..', 'C:', ''];

function genName(rnd) {
  if (rnd() < 0.5) {
    // segment-structured, so `..` segments occur often
    const n = Math.floor(rnd() * 5);
    const seps = ['/', '\\'];
    let s = rnd() < 0.2 ? seps[Math.floor(rnd() * 2)] : '';
    for (let i = 0; i < n; i++) {
      s += SEGMENTS[Math.floor(rnd() * SEGMENTS.length)];
      if (i < n - 1 || rnd() < 0.3) s += seps[Math.floor(rnd() * 2)];
    }
    return s;
  }
  const len = Math.floor(rnd() * 9);
  let s = '';
  for (let i = 0; i < len; i++) s += ALPHABET[Math.floor(rnd() * ALPHABET.length)];
  return s;
}

describe('LAWS.md X10: assertSafeZipEntries rejects iff the rule says so', () => {
  it('matches the rule oracle on 20000 seeded generated entries (name x symlink)', () => {
    const rnd = mulberry32(0x10a5eed);
    const failures = [];
    for (let i = 0; i < 20000; i++) {
      const name = genName(rnd);
      const symlink = rnd() < 0.15;
      if (rejects(name, symlink) !== oracleRejects(name, symlink)) {
        failures.push({ name: JSON.stringify(name), symlink, expectedReject: oracleRejects(name, symlink) });
      }
    }
    const minimal = failures.sort((a, b) => a.name.length - b.name.length).slice(0, 10);
    expect(minimal).toEqual([]);
  });

  it('is exhaustive over every name of length <= 4 on a 6-char alphabet', () => {
    const alpha = ['/', '\\', '.', ':', '\0', 'a'];
    const failures = [];
    const walk = (prefix, depth) => {
      for (const symlink of [false, true]) {
        if (rejects(prefix, symlink) !== oracleRejects(prefix, symlink)) {
          failures.push({ name: JSON.stringify(prefix), symlink });
        }
      }
      if (depth === 4) return;
      for (const c of alpha) walk(prefix + c, depth + 1);
    };
    walk('', 0);
    expect(failures.slice(0, 10)).toEqual([]);
  });

  it('a symlink is rejected even when its name is benign', () => {
    expect(rejects('ok/file.txt', true)).toBe(true);
    expect(rejects('ok/file.txt', false)).toBe(false);
  });

  it('safety direction: any name that resolves outside a root under path.posix or path.win32 is rejected', () => {
    const rnd = mulberry32(0x5afe);
    const unsafeAccepted = [];
    for (let i = 0; i < 20000; i++) {
      const name = genName(rnd);
      if (name.includes('\0')) continue; // path.* does not model NUL
      const { posixEsc, winEsc } = escapesRoot(name);
      if ((posixEsc || winEsc) && !rejects(name, false)) unsafeAccepted.push(JSON.stringify(name));
    }
    expect(unsafeAccepted.slice(0, 10)).toEqual([]);
  });

  it('documents where the path-resolution oracles are stricter/looser than the rule (informational)', () => {
    const rnd = mulberry32(0xd15a);
    const overReject = new Set(); // rule rejects, both resolvers say inside
    for (let i = 0; i < 5000; i++) {
      const name = genName(rnd);
      if (name.includes('\0')) continue;
      const { posixEsc, winEsc } = escapesRoot(name);
      if (oracleRejects(name, false) && !posixEsc && !winEsc) overReject.add(name);
    }
    // e.g. `a/../b` stays inside the root but the rule (any `..` segment) refuses it.
    console.info('X10 rule rejects but resolvers keep inside (sample):', [...overReject].slice(0, 8).map((s) => JSON.stringify(s)));
    expect(overReject.size).toBeGreaterThan(0);
  });
});
