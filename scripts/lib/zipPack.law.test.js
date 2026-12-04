// LAWS.md X09 (issue #1089): every entry name zipPack.js stores in a zip
// contains no "\" and equals the file's path relative to the packed root,
// "/"-separated.
//
// Oracles (outside the code):
//  - ZIP APPNOTE.TXT section 4.4.17: "all slashes MUST be forward slashes '/'".
//  - AGENTS.md "Distribution & path handling" (owner ruling): verify entry
//    names at the byte level, never through a zip library's display.
//  - APPNOTE 4.3.7 local file header (signature 0x04034b50), 4.3.12 central
//    directory header (0x02014b50), 4.3.16 end of central directory (0x06054b50).
//
// Which code path runs: zipDirectoryContents() has two, chosen by platform.
// On win32 (a developer machine) it runs the PowerShell/.NET ZipArchive path;
// on Linux/macOS (CI on ubuntu-latest) it runs the external `zip -r` path.
// This test exercises whichever path the current platform takes; the other
// is exercised only on its own platform. If the `zip` binary is missing on
// a non-Windows machine the test FAILS (it does not skip).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { zipDirectoryContents } from './zipPack.js';

/** Parse raw zip bytes per APPNOTE; returns names from both header kinds. */
export function parseZipNames(buf) {
  // 4.3.16: EOCD is 22 bytes + comment; scan backwards for its signature.
  let eocd = -1;
  for (let i = buf.length - 22; i >= 0; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('no end-of-central-directory record');
  const count = buf.readUInt16LE(eocd + 10);
  let pos = buf.readUInt32LE(eocd + 16);
  const central = [];
  const local = [];
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(pos) !== 0x02014b50) throw new Error(`bad central header at ${pos}`);
    const nameLen = buf.readUInt16LE(pos + 28);
    const extraLen = buf.readUInt16LE(pos + 30);
    const commentLen = buf.readUInt16LE(pos + 32);
    const localOff = buf.readUInt32LE(pos + 42);
    central.push(buf.subarray(pos + 46, pos + 46 + nameLen).toString('latin1'));
    if (buf.readUInt32LE(localOff) !== 0x04034b50) throw new Error(`bad local header at ${localOff}`);
    const lNameLen = buf.readUInt16LE(localOff + 26);
    local.push(buf.subarray(localOff + 30, localOff + 30 + lNameLen).toString('latin1'));
    pos += 46 + nameLen + extraLen + commentLen;
  }
  return { central, local };
}

/** The law, as a predicate on one stored name. */
function violatesLaw(name) {
  return name.includes('\\');
}

const FILES = [
  'top.txt',
  'my docs/readme.v1.md',
  'my docs/sub dir.d/deep file.name.json',
  'a/b/c/d/leaf.txt',
  'a/b/c/other.file.ts',
  'ai-docs/templates/examples/one two.hbs',
];

let tmp;
let names;

beforeAll(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'x09-zip-'));
  const root = path.join(tmp, 'root');
  for (const rel of FILES) {
    const abs = path.join(root, ...rel.split('/'));
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, `content of ${rel}\n`);
  }
  const zipPath = path.join(tmp, 'out.zip');
  zipDirectoryContents(root, zipPath);
  names = parseZipNames(fs.readFileSync(zipPath));
});

afterAll(() => {
  fs.rmSync(tmp, { recursive: true, force: true });
});

describe('LAWS.md X09: zip entry names', () => {
  it('no stored name, in local or central headers, contains a backslash (APPNOTE 4.4.17)', () => {
    expect(names.central.length).toBeGreaterThan(0);
    expect(names.central.filter(violatesLaw)).toEqual([]);
    expect(names.local.filter(violatesLaw)).toEqual([]);
  });

  it('file entries equal the fixture files, relative and "/"-joined, in both header kinds', () => {
    // Directory entries (trailing "/") are permitted by APPNOTE 4.3.7 and not
    // files; the law is about file names, so compare the non-directory set.
    const files = (list) => list.filter((n) => !n.endsWith('/')).sort();
    expect(files(names.central)).toEqual([...FILES].sort());
    expect(files(names.local)).toEqual([...FILES].sort());
  });

  it('directory entries, if any, are "/"-terminated fixture directories', () => {
    const dirs = new Set();
    for (const f of FILES) {
      const parts = f.split('/');
      for (let i = 1; i < parts.length; i++) dirs.add(parts.slice(0, i).join('/') + '/');
    }
    for (const n of names.central.filter((x) => x.endsWith('/'))) {
      expect(dirs.has(n)).toBe(true);
    }
  });

  it('local and central headers agree on every name, in order', () => {
    expect(names.local).toEqual(names.central);
  });
});

describe('X09 parser self-test (the assertion can fail for the right reason)', () => {
  function handBuiltZip(name) {
    const nameBuf = Buffer.from(name, 'latin1');
    const local = Buffer.alloc(30 + nameBuf.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(nameBuf.length, 26);
    nameBuf.copy(local, 30);
    const cen = Buffer.alloc(46 + nameBuf.length);
    cen.writeUInt32LE(0x02014b50, 0);
    cen.writeUInt16LE(nameBuf.length, 28);
    cen.writeUInt32LE(0, 42);
    nameBuf.copy(cen, 46);
    const eocd = Buffer.alloc(22);
    eocd.writeUInt32LE(0x06054b50, 0);
    eocd.writeUInt16LE(1, 8);
    eocd.writeUInt16LE(1, 10);
    eocd.writeUInt32LE(cen.length, 12);
    eocd.writeUInt32LE(local.length, 16);
    return Buffer.concat([local, cen, eocd]);
  }

  it('detects a backslash name in both header kinds', () => {
    const parsed = parseZipNames(handBuiltZip('ai-docs\\CORE.md'));
    expect(parsed.central).toEqual(['ai-docs\\CORE.md']);
    expect(parsed.local).toEqual(['ai-docs\\CORE.md']);
    expect(parsed.central.filter(violatesLaw)).toHaveLength(1);
    expect(parsed.local.filter(violatesLaw)).toHaveLength(1);
  });

  it('passes a forward-slash name', () => {
    const parsed = parseZipNames(handBuiltZip('ai-docs/CORE.md'));
    expect(parsed.central.filter(violatesLaw)).toEqual([]);
  });
});
