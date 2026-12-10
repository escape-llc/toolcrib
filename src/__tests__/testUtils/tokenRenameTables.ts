// Issue #1255: the rename tables, encoded as data exactly as the issue states them
// (https://github.com/escape-llc/toolcrib/issues/1255, "Colors" and "Other
// families"), and the `rename` function law R1 is defined with. Nothing here is
// derived from the implementation. A table row is a pattern with `{role}`,
// `{s}`, `{N}` or `{step}` placeholders; `expandRows` fills each placeholder
// from its stated range.

import { SIZE3_STEPS } from '../../theme/scale';

export const ROLES = ['primary', 'secondary', 'accent', 'quaternary'] as const;
/** Subtheme names (the issue's `{s}`): error, success, warning, info. */
export const SUBTHEMES = ['error', 'success', 'warning', 'info'] as const;
/** The issue's `N` = 0..3. */
export const SURFACE_LEVELS = [0, 1, 2, 3] as const;
/** The control font-size steps (`{step}`) are the exported Size3 union: sm, md, lg. */
export const CONTROL_STEPS = SIZE3_STEPS;
export const DURATION_STEPS = ['fast', 'normal', 'slow'] as const;

type Row = readonly [old: string, next: string];

/** Colors table, in the issue's order. */
const COLOR_ROWS: readonly Row[] = [
  ['--ai-bg-primary', '--ai-color-bg'],
  ['--ai-bg-surface', '--ai-color-surface'],
  ['--ai-bg-container', '--ai-color-surface-container'],
  ['--ai-text-primary', '--ai-color-text'],
  ['--ai-text-secondary', '--ai-color-text-muted'],
  ['--ai-border', '--ai-color-border'],
  ['--ai-focus-ring', '--ai-color-focus-ring'],
  ['--ai-scrollbar-thumb', '--ai-color-scrollbar-thumb'],
  ['--ai-scrollbar-track', '--ai-color-scrollbar-track'],
  ['--ai-link-color', '--ai-color-link'],
  ['--ai-link-visited-color', '--ai-color-link-visited'],
  ['--ai-lum-bg-container', '--ai-lum-surface-container'],
];

const OTHER_ROWS: readonly Row[] = [
  ['--ai-hover-shadow', '--ai-shadow-hover'],
  ['--ai-hover-transform', '--ai-transform-hover'],
  ['--ai-active-transform', '--ai-transform-active'],
  ['--ai-transition-easing', '--ai-easing'],
  ['--ai-font-family', '--ai-font-sans'],
  ['--ai-font-family-mono', '--ai-font-mono'],
  ['--ai-master-font-size', '--ai-font-size-base'],
];

export function expandRows(): Row[] {
  const rows: Row[] = [...COLOR_ROWS, ...OTHER_ROWS];
  for (const role of ROLES) rows.push([`--ai-color-${role}-text`, `--ai-color-on-${role}`]);
  for (const n of SURFACE_LEVELS) {
    rows.push([`--ai-surface-${n}`, `--ai-color-surface-${n}`]);
    rows.push([`--ai-surface-${n}-text`, `--ai-color-on-surface-${n}`]);
    rows.push([`--ai-surface-${n}-text-muted`, `--ai-color-on-surface-${n}-muted`]);
  }
  for (const s of SUBTHEMES) {
    rows.push([`--ai-subtheme-${s}`, `--ai-color-${s}`]);
    rows.push([`--ai-subtheme-${s}-bg`, `--ai-color-${s}-bg`]);
    rows.push([`--ai-subtheme-${s}-border`, `--ai-color-${s}-border`]);
    rows.push([`--ai-subtheme-${s}-text`, `--ai-color-${s}-text`]);
    rows.push([`--ai-subtheme-${s}-on-main`, `--ai-color-on-${s}`]);
    rows.push([`--ai-lum-subtheme-${s}-bg`, `--ai-lum-${s}-bg`]);
  }
  for (const d of DURATION_STEPS) rows.push([`--ai-transition-duration-${d}`, `--ai-duration-${d}`]);
  for (const step of CONTROL_STEPS) rows.push([`--ai-control-font-size-${step}`, `--ai-font-size-control-${step}`]);
  if (rows.length === 0) throw new Error('rename tables are empty');
  const olds = new Set(rows.map((r) => r[0]));
  if (olds.size !== rows.length) throw new Error('rename tables: duplicate old name');
  return rows;
}

export const RENAME_ROWS = expandRows();
export const RENAME_MAP: ReadonlyMap<string, string> = new Map(RENAME_ROWS);
export const OLD_NAMES: ReadonlySet<string> = new Set(RENAME_ROWS.map((r) => r[0]));
export const NEW_NAMES: ReadonlySet<string> = new Set(RENAME_ROWS.map((r) => r[1]));

/**
 * Old names that the code only ever *references* (a `var()` in a stylesheet or a
 * per-instance inline override), never declares. Their new names are therefore
 * not expected as declarations: `<Link>` sets these inline on its own element.
 */
export const REFERENCE_ONLY_OLD = ['--ai-link-color', '--ai-link-visited-color'] as const;

/** A whole custom-property name used as a declaration key or map key. */
export function renameName(name: string): string {
  return RENAME_MAP.get(name) ?? name;
}

// A name is renamed only where it is a declaration name, an `@property` name, or
// the first argument of `var(`. The greedy `[\w-]*` means a name is only ever
// matched whole (`--ai-border` is never matched inside `--ai-border-width`).
const NAME_IN_TEXT =
  /(var\(\s*|@property\s+)(--[\w-]+)|(^|[;{\s])(--[\w-]+)(\s*:)/g;

/**
 * Renames every old name in CSS text (a value, a fallback chain, a whole
 * stylesheet): declaration names, `@property` names and `var(--name` references.
 * Every other character is left unchanged. One pass, so a new name is never
 * renamed again.
 */
export function renameText(text: string): string {
  return text.replace(NAME_IN_TEXT, (_m, pre1, n1, pre2, n2, post2) =>
    n1 !== undefined ? `${pre1}${renameName(n1)}` : `${pre2}${renameName(n2)}${post2}`
  );
}

/** Renames the keys and the values of a name->value map. */
export function renameMap(map: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(map)) {
    const nk = renameName(k);
    if (nk in out) throw new Error(`rename collision on ${nk}`);
    out[nk] = renameText(v);
  }
  return out;
}

/** Every custom-property token in a text, split into declaration names and `var()` references. */
export function scanNames(text: string): { declared: string[]; referenced: string[] } {
  const declared: string[] = [];
  const referenced: string[] = [];
  for (const m of text.matchAll(NAME_IN_TEXT)) {
    if (m[2] !== undefined) {
      (m[1].startsWith('@property') ? declared : referenced).push(m[2]);
    } else {
      declared.push(m[4]);
    }
  }
  return { declared, referenced };
}
