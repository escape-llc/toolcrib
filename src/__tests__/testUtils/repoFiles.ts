/**
 * The repo root and the recursive file lister every scan law shares. No import from `scripts/`, so the tests that
 * only need to read the repo's files stay in the vendored test release (`ladderScan.ts` is not vendored).
 */
import fs from 'node:fs';
import path from 'node:path';

export const REPO_ROOT = path.resolve(__dirname, '..', '..', '..');

export interface ListFilesOptions {
  /** Matched against the file name; omitted, every file qualifies. */
  ext?: RegExp;
  /** True to drop a file; receives its path relative to `root`, with `/` separators. */
  skipFile?: (rel: string) => boolean;
  /** True to skip a directory, by name. `node_modules` and `.git` are always skipped. */
  pruneDir?: (name: string) => boolean;
  /** False lists only the files directly in `root`. Default true. */
  recursive?: boolean;
}

/**
 * Every file under `root`, as absolute paths, depth-first in `readdirSync` order (no sort, so a test
 * registers in the order its own walker did). A file `root` lists as itself; a missing `root` lists nothing.
 */
export function listFiles(root: string, opts: ListFilesOptions = {}): string[] {
  const { ext, skipFile, pruneDir, recursive = true } = opts;
  const out: string[] = [];
  if (!fs.existsSync(root)) return out;
  if (fs.statSync(root).isFile()) return [root];
  const visit = (dir: string, relDir: string) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      const r = relDir ? `${relDir}/${e.name}` : e.name;
      if (e.isDirectory()) {
        if (recursive && e.name !== 'node_modules' && e.name !== '.git' && !pruneDir?.(e.name)) visit(p, r);
      } else if ((!ext || ext.test(e.name)) && !skipFile?.(r)) out.push(p);
    }
  };
  visit(root, '');
  return out;
}

/** The non-test toolkit source filter: `.ts`/`.tsx` except `.d.ts` and `*.test.*`, with `__tests__` pruned. */
export const SOURCE_FILES: ListFilesOptions = {
  ext: /\.tsx?$/,
  skipFile: (r) => /\.d\.ts$|\.test\.tsx?$/.test(r),
  pruneDir: (name) => name === '__tests__',
};
