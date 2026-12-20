/**
 * Helpers of #1308 step 7, batch 9c (see `slicesBatch9c.law.test.tsx`), also used by the older suites that must not
 * depend on a colour fallback or hand-write a slice.
 */
import fs from 'node:fs';
import path from 'node:path';
import { defineGroup, defineGroupedSlice } from '../../theme/groupedSlice';
import type { ThemeSliceCategory } from '../../theme/slice';

export const REPO = path.join(__dirname, '..', '..', '..');

/** `var(--ai-color-x, <fallback>)` -> `var(--ai-color-x)`: an assertion on a painted colour names the variable, not the literal. */
export const stripColorFallbacks = (v: string): string =>
  v.replace(/var\(\s*(--ai-color-[\w-]+)\s*,\s*(?:#[0-9a-fA-F]+|(?:rgba?|hsla?)\([^()]*\)|white|black)\s*\)/g, 'var($1)');

/** A literal colour as the fallback of a colour variable (a template name such as `--ai-color-${type}-bg` included). */
export const LITERAL_COLOR_FALLBACK = /var\(\s*--ai-color-(?:[\w-]|\$\{[^}]*\})+\s*,\s*(?:#[0-9a-fA-F]{3,8}\b|(?:rgba?|hsla?|oklch)\(|(?:white|black)\b)/g;

/** Every file under `dir` (relative to the repository) with one of the extensions; `__tests__` and `node_modules` are skipped. */
export function walk(dir: string, extensions: RegExp = /\.(tsx?|jsx?|mjs|md|hbs|txt|json)$/): string[] {
  const full = path.join(REPO, dir);
  if (!fs.existsSync(full)) return [];
  if (fs.statSync(full).isFile()) return [dir];
  return fs.readdirSync(full, { withFileTypes: true }).flatMap((e) => {
    const rel = `${dir}/${e.name}`;
    if (e.isDirectory()) return e.name === '__tests__' || e.name === 'node_modules' ? [] : walk(rel, extensions);
    return extensions.test(e.name) ? [rel] : [];
  });
}

export const readRepo = (rel: string): string => fs.readFileSync(path.join(REPO, rel), 'utf8');

/**
 * A grouped slice over one constant group that writes exactly `vars`, whatever they are: a consumer slice for the
 * suites that need hostile or arbitrary names and values.
 */
export function emittingSlice(id: string, vars: Record<string, unknown>, name: string = id, category: ThemeSliceCategory = 'Layout Primitives') {
  return defineGroupedSlice({
    id,
    name,
    category,
    groups: {
      all: defineGroup({
        vars: Object.keys(vars),
        defaultValue: null,
        emit: () => vars as Record<string, string>,
        normalize: () => null,
        schema: (z) => z.null(),
      }),
    },
  }).theme;
}
