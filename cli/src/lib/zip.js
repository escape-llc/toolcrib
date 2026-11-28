import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

/**
 * Extract a zip buffer into a target directory.
 *
 * Node has no built-in zip reader, and adding a full unzip *library*
 * pulls in native bindings or a nontrivial pure-JS implementation for
 * something the OS/toolchain almost always already provides. Since this
 * is CLI-only code (never vendored to the consumer's project — see the
 * CLI-vs-vendored dependency boundary discussed in design), shelling out
 * to a platform unzip tool is a reasonable, low-dependency choice here.
 * If you'd rather have zero external-binary reliance, swap this for the
 * `unzipper` or `yauzl` npm package — either is fine for CLI-only code.
 */
/**
 * Escape a value for embedding inside a PowerShell single-quoted string
 * literal. PowerShell's escape rule for a single quote inside a
 * single-quoted string is to double it (`''`), not backslash-escape it —
 * this is PowerShell's own rule, unrelated to Node/shell escaping.
 */
export function powerShellQuote(value) {
  return `'${value.replace(/'/g, "''")}'`;
}

/**
 * Read every entry name out of a zip's central directory, in plain Node.
 * Throws if the buffer isn't a readable zip. Zip64 archives (the 0xFFFF /
 * 0xFFFFFFFF sentinels) are rejected rather than guessed at: a toolcrib
 * release is a few hundred small files.
 */
export function listZipEntryNames(zipBuffer) {
  return readZipCentralDirectory(zipBuffer).map((e) => e.name);
}

/**
 * Read every central-directory entry: its name, and whether its Unix mode
 * (the external attributes' high 16 bits) says it is a symlink. The "version
 * made by" host isn't consulted: Info-ZIP's unzip applies those mode bits for
 * several hosts besides 3/Unix, so a host check would let an attacker pick
 * another one. DOS/Windows-made zips leave the bits at 0, so nothing real
 * is rejected.
 */
function readZipCentralDirectory(zipBuffer) {
  const EOCD_SIG = 0x06054b50;
  const CEN_SIG = 0x02014b50;
  // The end-of-central-directory record is 22 bytes plus an optional comment
  // of up to 65535 bytes, so it starts somewhere in the last ~64 KiB.
  const searchFrom = Math.max(0, zipBuffer.length - 22 - 0xffff);
  let eocd = -1;
  for (let i = zipBuffer.length - 22; i >= searchFrom; i--) {
    if (zipBuffer.readUInt32LE(i) === EOCD_SIG) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error('Not a readable zip archive (no end-of-central-directory record).');

  const entryCount = zipBuffer.readUInt16LE(eocd + 10);
  const centralOffset = zipBuffer.readUInt32LE(eocd + 16);
  if (entryCount === 0xffff || centralOffset === 0xffffffff) {
    throw new Error('Zip64 archives are not supported.');
  }

  const entries = [];
  let pos = centralOffset;
  for (let n = 0; n < entryCount; n++) {
    if (pos + 46 > zipBuffer.length || zipBuffer.readUInt32LE(pos) !== CEN_SIG) {
      throw new Error('Corrupt zip central directory.');
    }
    const nameLen = zipBuffer.readUInt16LE(pos + 28);
    const extraLen = zipBuffer.readUInt16LE(pos + 30);
    const commentLen = zipBuffer.readUInt16LE(pos + 32);
    const externalAttrs = zipBuffer.readUInt32LE(pos + 38);
    entries.push({
      name: zipBuffer.toString('utf8', pos + 46, pos + 46 + nameLen),
      isSymlink: ((externalAttrs >>> 16) & 0o170000) === 0o120000,
    });
    pos += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

/**
 * Refuse an archive with an entry that would extract outside the target
 * directory (zip-slip): an absolute path, a drive letter, or a `..` segment,
 * with either separator (a backslash is a path separator to Windows'
 * Expand-Archive but a filename character to unzip, so both are checked).
 * Done before extraction rather than trusting the platform tool, because
 * Windows PowerShell 5.1's Expand-Archive has historically been weaker here
 * than modern unzip (#831).
 */
export function assertSafeZipEntries(zipBuffer) {
  for (const { name, isSymlink } of readZipCentralDirectory(zipBuffer)) {
    // A symlink entry is recreated by unzip on Linux/macOS and then followed
    // by every later read; a toolcrib release never contains one (#1031).
    if (isSymlink) {
      throw new Error(`Refusing to extract an archive with a symlink entry: ${name}`);
    }
    const segments = name.split(/[\\/]/);
    if (name.startsWith('/') || name.startsWith('\\') || /^[A-Za-z]:/.test(name) || name.includes('\0') || segments.includes('..')) {
      throw new Error(`Refusing to extract an archive with an unsafe entry path: ${name}`);
    }
  }
}

export async function extractZip(zipBuffer, targetDir) {
  assertSafeZipEntries(zipBuffer);
  await fsp.mkdir(targetDir, { recursive: true });

  // A bare `Date.now()`-keyed filename collides under real concurrent use:
  // commands/merge.js (old + new release) and `init --with-tests` (core +
  // tests release) both fetch two releases via Promise.allSettled, and each
  // independently calls extractZip() — two calls landing in the same
  // millisecond used to share one tmpZipPath, so one call's write/unlink
  // could clobber or delete the file out from under the other's still-
  // running Expand-Archive/unzip, silently corrupting one extraction (both
  // ending up with identical content) or crashing outright. Found for real
  // running a v0.14.0->v0.15.0 `merge` simulation before the v0.15.0 release
  // (see issue #488). fsp.mkdtemp gives each call its own directory, the
  // same pattern lib/release.js's fetchRelease/fetchTestsRelease already
  // use for their own tempDirs — no shared path between concurrent calls.
  const tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'toolcrib-zip-'));
  const tmpZipPath = path.join(tmpDir, 'archive.zip');

  try {
    // Inside the try, not before it — caught in review (Gemini, PR #489):
    // a write failure here (disk full, permissions) used to abort before
    // the try/finally even started, leaking tmpDir the same way the
    // pre-fix code leaked on every concurrent collision.
    await fsp.writeFile(tmpZipPath, zipBuffer);

    if (process.platform === 'win32') {
      // PowerShell's Expand-Archive ships on all modern Windows installs.
      //
      // The script text is passed via -EncodedCommand (a base64-encoded
      // UTF-16LE string) rather than as a plain -Command string built by
      // interpolating paths directly into single-quoted PowerShell literals.
      // execFile doesn't invoke a shell, so Node itself never reinterprets
      // these arguments — but powershell.exe's own argument handling for a
      // multi-token -Command re-joins everything after it into one script
      // line, which put the actual escaping burden on this string being
      // built correctly to begin with. -EncodedCommand takes exactly one
      // argument (the encoded blob) with nothing left for powershell.exe's
      // own parser to re-split or reinterpret, and powerShellQuote() above
      // still applies PowerShell's real single-quote escaping rule to each
      // value, so a path containing a literal `'` (however unlikely from
      // os.tmpdir()/mkdtemp() in practice) is handled correctly rather than
      // relying on that never happening.
      const script = `Expand-Archive -Path ${powerShellQuote(tmpZipPath)} -DestinationPath ${powerShellQuote(targetDir)} -Force`;
      const encodedScript = Buffer.from(script, 'utf16le').toString('base64');
      await execFileAsync('powershell', ['-NoProfile', '-EncodedCommand', encodedScript]);
    } else {
      await execFileAsync('unzip', ['-o', '-q', tmpZipPath, '-d', targetDir]);
    }
  } finally {
    await fsp.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
}

/**
 * Recursively list files under a directory, returning paths relative to it.
 * Always forward-slash, regardless of host OS: these relPaths become git
 * patch header paths downstream (see commands/init.js, merge.js), and git
 * apply rejects backslash-separated paths outright. path.relative() returns
 * backslash-separated paths on win32 — confirmed via a real end-to-end run
 * on Windows that every nested vendored file failed to apply until this
 * was normalized here, at the source, rather than at each call site.
 */
export function listFilesRecursive(dir, base = dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  let results = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isSymbolicLink()) {
      continue; // defence in depth: never follow or list a link (#1031)
    } else if (entry.isDirectory()) {
      results = results.concat(listFilesRecursive(full, base));
    } else {
      results.push(path.relative(base, full).split(path.sep).join('/'));
    }
  }
  return results;
}
