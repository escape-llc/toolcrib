import fs from 'node:fs';
import path from 'node:path';
import { LOCK_PATH } from './project.js';
import { KNOWN_TARGET_FILES } from './managedDocs.js';
import { PATCH_DIR } from './patches.js';

/**
 * Root resolution for every command (#1344). A project has two roots that are
 * the same folder in the flat layout and different folders in a nested one
 * (a scaffolder run inside an existing repo):
 *
 *  - the PACKAGE root: where `toolcrib/`, `package.json` and `.oxlintrc.json`
 *    live, and what `#toolcrib` resolves against;
 *  - the INSTRUCTIONS root: where AGENTS.md / CLAUDE.md, `.gitignore` and the
 *    `toolcrib-patches/` staging folder live. Every patch path is relative to it.
 *
 * Rulings: R2/R13 (react search, `init`), R5 (lock anchor, the other commands),
 * R6 (`apply`), R9 (overrides), R10 (downward search), R15 (no git, no docs).
 */

/** A resolution failure whose message is meant for the user, verbatim. */
export class RootsError extends Error {}

// R10: never searched downward, as rootProvider.js's EXCLUDED_DIR_NAMES does,
// plus the vendored toolkit itself. Every dot-folder is skipped as well.
const SKIPPED_DIR_NAMES = new Set(['node_modules', 'toolcrib', 'dist', 'build', '.next']);
const MAX_DEPTH = 6;

const isFile = (p) => {
  try {
    return fs.statSync(p).isFile();
  } catch {
    return false;
  }
};
const isDir = (p) => {
  try {
    return fs.statSync(p).isDirectory();
  } catch {
    return false;
  }
};

/** True when `child` is `parent` or inside it. */
export function isWithin(parent, child) {
  const rel = path.relative(parent, child);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

/** The nearest folder at or above `start` that holds `.git` (a folder or, for worktrees, a file). */
export function findGitRoot(start) {
  return walkUp(start, null, (dir) => fs.existsSync(path.join(dir, '.git')));
}

/** First folder from `start` upward (inclusive) satisfying `test`, stopping after `bound`. */
function walkUp(start, bound, test) {
  let dir = path.resolve(start);
  for (;;) {
    if (test(dir)) return dir;
    if (bound && path.relative(bound, dir) === '') return null;
    const parent = path.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

const hasDocs = (dir, files) => files.some((f) => isFile(path.join(dir, f)));

/** Forward-slash path of `target` as seen from `cwd`, "./"-prefixed when it is at or below cwd. For printed hints (R8). */
export function displayPath(cwd, target) {
  const rel = path.relative(cwd, target).split(path.sep).join('/');
  if (rel === '') return '.';
  return rel.startsWith('..') || path.isAbsolute(rel) ? rel : `./${rel}`;
}

/** Forward-slash path of `target` relative to `from`, no "./" prefix ('' when equal). */
export function relativePosix(from, target) {
  return path.relative(from, target).split(path.sep).join('/');
}

function declaresReact(dir) {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf-8').replace(/^\uFEFF/, ''));
    return ['dependencies', 'devDependencies', 'peerDependencies'].some((key) => pkg?.[key] && typeof pkg[key] === 'object' && 'react' in pkg[key]);
  } catch {
    return false;
  }
}

const hasLock = (dir) => isFile(path.join(dir, ...LOCK_PATH.split('/')));

/** Folders below `start` (never `start` itself) satisfying `test`; depth-limited, no symlinks, unreadable folders skipped. Does not descend into a match. */
function walkDown(start, test) {
  const found = [];
  const visit = (dir, depth) => {
    if (depth > MAX_DEPTH) return;
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    for (const entry of entries) {
      if (!entry.isDirectory()) continue; // a symlink's Dirent is never a directory, so links are not followed
      if (SKIPPED_DIR_NAMES.has(entry.name) || entry.name.startsWith('.')) continue;
      const child = path.join(dir, entry.name);
      if (test(child)) found.push(child);
      else visit(child, depth + 1);
    }
  };
  visit(start, 1);
  return found;
}

function commonAncestor(a, b) {
  let dir = path.resolve(a);
  while (!isWithin(dir, b)) {
    const parent = path.dirname(dir);
    if (parent === dir) return dir;
    dir = parent;
  }
  return dir;
}

function requireExistingDir(cwd, flag, value) {
  const abs = path.resolve(cwd, value);
  if (!isDir(abs)) throw new RootsError(`${flag} ${value}: no such folder (${abs}).`);
  return abs;
}

/**
 * The instructions root as far as it can be known from cwd alone (R7: resolved
 * first, so a staged-work check can run before the package search): the nearest
 * folder at or above cwd with AGENTS.md or CLAUDE.md, else the git root, else
 * null (no git, no docs). The search never goes above the git root.
 *
 * `docsFile` (R9) is validated here: its folder must exist; the file need not.
 */
export function resolveInstructionsRoot(cwd, { docsFile } = {}) {
  const gitRoot = findGitRoot(cwd);
  const dir = walkUp(cwd, gitRoot, (d) => hasDocs(d, KNOWN_TARGET_FILES)) ?? gitRoot;
  let docsAbs = null;
  if (docsFile !== undefined) {
    docsAbs = path.resolve(cwd, docsFile);
    if (!isDir(path.dirname(docsAbs))) throw new RootsError(`--docs-file ${docsFile}: its folder does not exist (${path.dirname(docsAbs)}).`);
    if (isDir(docsAbs)) throw new RootsError(`--docs-file ${docsFile}: that is a folder, not a file.`);
  }
  // Where to look for already-staged work before the package root is known: the
  // instructions root, or (no git, no docs) wherever a staging folder already sits above cwd.
  const stagingRoot = dir ?? findStagingRoot(cwd);
  return { dir, gitRoot, docsAbs, cwd, stagingRoot };
}

/**
 * The package root, and the final instructions root that goes with it.
 *
 * `mode: 'react'` (init, R2/R13): the nearest package.json at or above cwd that
 * declares react, else a downward search. `mode: 'lock'` (merge, doctor,
 * export-patches, R5): the nearest `toolcrib/.toolcrib-lock.json` upward, else
 * downward. The downward search starts at the instructions root (R10), or at
 * cwd when there is none yet (R15), and stops with a list when it finds more
 * than one candidate. `--package-dir` always wins (R9) and skips the react check.
 *
 * Returns `{ dir, instructionsRoot, docsFiles, warnings, searchedFrom }`; `dir`
 * is null when nothing was found, for the command to word. Throws RootsError
 * for a bad override or several candidates.
 */
export function resolvePackageRoot(cwd, instr, { packageDir, mode }) {
  const warnings = [];
  const upBound = instr.gitRoot;
  const matches = mode === 'lock' ? hasLock : declaresReact;
  const searchedFrom = instr.dir ?? cwd;

  let dir = null;
  if (packageDir !== undefined) {
    dir = requireExistingDir(cwd, '--package-dir', packageDir);
    if (!isFile(path.join(dir, 'package.json'))) throw new RootsError(`--package-dir ${packageDir}: no package.json in ${dir}.`);
    if (instr.gitRoot && !isWithin(instr.gitRoot, dir)) {
      warnings.push(`--package-dir ${dir} is outside the git repository (${instr.gitRoot}).`);
    }
  } else {
    dir = walkUp(cwd, upBound, matches);
    if (!dir) {
      const candidates = walkDown(searchedFrom, matches);
      if (candidates.length > 1) {
        const listed = candidates.map((c) => relativePosix(cwd, c)).sort();
        throw new RootsError(
          `Found ${candidates.length} ${mode === 'lock' ? 'toolcrib installs' : 'packages declaring react'}; not choosing between them:\n` +
            listed.map((c) => `  ${c}`).join('\n') +
            `\nRe-run with --package-dir <path> to pick one.`
        );
      }
      dir = candidates[0] ?? null;
    }
  }
  if (!dir) return { dir: null, instructionsRoot: instr.dir, docsFiles: [...KNOWN_TARGET_FILES], warnings, searchedFrom };

  // The instructions root for this package: docs at or above it, else the git
  // root, else the package itself. (A package found by an upward search can be
  // above where the cwd-only guess landed.)
  const gitForPkg = findGitRoot(dir);
  let instructionsRoot = walkUp(dir, gitForPkg, (d) => hasDocs(d, KNOWN_TARGET_FILES)) ?? gitForPkg ?? dir;

  let docsFiles = [...KNOWN_TARGET_FILES];
  if (instr.docsAbs) {
    const docsDir = path.dirname(instr.docsAbs);
    if (!isWithin(instructionsRoot, docsDir)) {
      if (instr.gitRoot && !isWithin(instr.gitRoot, docsDir)) {
        warnings.push(`--docs-file ${instr.docsAbs} is outside the git repository (${instr.gitRoot}).`);
      }
      instructionsRoot = commonAncestor(instructionsRoot, docsDir);
    }
    docsFiles = [relativePosix(instructionsRoot, instr.docsAbs)];
  }
  if (!isWithin(instructionsRoot, dir)) instructionsRoot = commonAncestor(instructionsRoot, dir);
  return { dir, instructionsRoot, docsFiles, warnings, searchedFrom };
}

/**
 * Doc files for a command that needs no package root (`doctor --reprint-managed-block`).
 */
export function docsFilesFor(instr, root) {
  return instr.docsAbs ? [path.relative(root, instr.docsAbs).split(path.sep).join('/')] : [...KNOWN_TARGET_FILES];
}

/**
 * `apply` (R6): the nearest folder at or above cwd that holds `toolcrib-patches/`,
 * never above the git root. Null when there is none.
 */
export function findStagingRoot(cwd) {
  const gitRoot = findGitRoot(cwd);
  return walkUp(cwd, gitRoot, (d) => isDir(path.join(d, PATCH_DIR)));
}

/** The note `init`/`merge` write inside a managed block when the package is not at the instructions root (R1), or undefined. */
export function installNote(instructionsRoot, packageRoot) {
  const rel = relativePosix(instructionsRoot, packageRoot);
  return rel === '' ? undefined : `toolcrib is installed in ./${rel}/; paths below are relative to it.`;
}
