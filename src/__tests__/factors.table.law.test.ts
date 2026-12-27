/**
 * LAWS.md T104 (one spelling of a factor: no other source spells a factor's media query).
 * Step 2b of #1308 (A10): the factor table, and the scan that makes it the ONLY place a media query is spelled.
 *
 * API choice (test-author, step 2b): a new toolkit module `src/theme/factors.ts` is the factor table. It exports
 *   - `type Factor = 'W' | 'R' | 'F'` and `type Env = { W: WPoint; R: RPoint; F: FPoint }`;
 *   - `FACTOR_POINTS: { W: readonly ['base','sm','md','lg','xl']; R: readonly ['no-preference','reduce']; F: readonly ['none','active'] }`,
 *     each in the factor's order;
 *   - `FACTOR_DEFAULT: { W: 'base'; R: 'no-preference'; F: 'none' }`;
 *   - `factorQuery(factor, point): string | null`, the media query that holds exactly at that point: `null` only for
 *     `W` `base` (the default W point is "no query", the base rule); for `W` a `min-width` query (up-set semantics,
 *     the tier and every wider one); for `R` and `F` the point's own value, so `not (...)`-free and also available for
 *     the non-default points (the contrast fold's region `F = none`).
 *   It is the one module whose text may contain `prefers-reduced-motion`, `forced-colors` and `(min-width:`; a JS
 *   reader of a factor (Carousel) gets its query from it and never spells one (A10, "JS readers").
 * The tests read the module through a namespace import, so they fail with a clear message while it does not exist.
 *
 * Oracles: the contract's table (A10): W is a chain base < sm < md < lg < xl on `min-width` (sm 640 ... xl 1280);
 * R and F have two unordered points each, default `no-preference` and `none`. The query's MEANING is checked with the
 * evaluator of `testUtils/factors.ts` (proven in `factors.evaluator.test.ts`), not its text.
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import * as factorsModule from '../theme/factors';
import { environment, envLabel, contextOf, matchesQuery, W_POINTS, R_POINTS, F_POINTS, type Env, type Factor } from './testUtils/factors';
import { SRC, toolkitFiles, rel, readCode, stringLiterals } from './testUtils/motionScan';
import { stripComments } from './testUtils/cssCalc';

interface FactorTable {
  FACTOR_POINTS: Record<Factor, readonly string[]>;
  FACTOR_DEFAULT: Record<Factor, string>;
  factorQuery(factor: Factor, point: string): string | null;
}
const table = (): FactorTable => {
  const t = factorsModule as unknown as Partial<FactorTable>;
  if (!t.FACTOR_POINTS || !t.FACTOR_DEFAULT || !t.factorQuery) {
    throw new Error('src/theme/factors.ts must export FACTOR_POINTS, FACTOR_DEFAULT and factorQuery (A10: the factor table)');
  }
  return t as FactorTable;
};

const E = environment();
const pointIndex: Record<Factor, readonly string[]> = { W: W_POINTS, R: R_POINTS, F: F_POINTS };
const envPoint = (e: Env, f: Factor): string => e[f];

describe('A10: the factor table', () => {
  it('lists the points of each factor in order, and the default point of each', () => {
    expect(table().FACTOR_POINTS.W).toEqual(['base', 'sm', 'md', 'lg', 'xl']);
    expect(table().FACTOR_POINTS.R).toEqual(['no-preference', 'reduce']);
    expect(table().FACTOR_POINTS.F).toEqual(['none', 'active']);
    expect(table().FACTOR_DEFAULT).toEqual({ W: 'base', R: 'no-preference', F: 'none' });
  });

  it('factorQuery is null exactly for the W default point, and a query for every other point', () => {
    for (const f of ['W', 'R', 'F'] as const) {
      for (const p of pointIndex[f]) {
        const q = table().factorQuery(f, p);
        if (f === 'W' && p === 'base') expect(q).toBeNull();
        else expect(typeof q, `${f} ${p}`).toBe('string');
      }
    }
  });

  it('a W query holds at e iff e.W is that tier or a wider one (min-width, a chain); at the default point nothing is asked', () => {
    for (const p of pointIndex.W.slice(1)) {
      const q = table().factorQuery('W', p)!;
      for (const e of E) {
        expect(matchesQuery(q, contextOf(e)), `${p} at ${envLabel(e)}`).toBe(W_POINTS.indexOf(e.W) >= W_POINTS.indexOf(p as never));
      }
    }
  });

  it('an R or F query holds at e iff e has exactly that point of the factor (no order)', () => {
    for (const f of ['R', 'F'] as const) {
      for (const p of pointIndex[f]) {
        const q = table().factorQuery(f, p)!;
        for (const e of E) expect(matchesQuery(q, contextOf(e)), `${f}=${p} at ${envLabel(e)}`).toBe(envPoint(e, f) === p);
      }
    }
  });

  it('a W query is inclusive at the breakpoint and holds one pixel above, not one below (640/768/1024/1280)', () => {
    const widths = { sm: 640, md: 768, lg: 1024, xl: 1280 } as const;
    for (const [p, w] of Object.entries(widths)) {
      const q = table().factorQuery('W', p)!;
      expect(matchesQuery(q, { width: w - 1, reduce: false, forced: false }), `${p} at ${w - 1}`).toBe(false);
      expect(matchesQuery(q, { width: w, reduce: false, forced: false }), `${p} at ${w}`).toBe(true);
      expect(matchesQuery(q, { width: w + 1, reduce: false, forced: false }), `${p} at ${w + 1}`).toBe(true);
    }
  });
});

// ---------------------------------------------------------------------------------------------------------------
// The scan: no toolkit source outside the factor table spells a factor's media query.
// ---------------------------------------------------------------------------------------------------------------
/** The three query spellings (A10): the two media features by name, and a `min-width` MEDIA condition (not the CSS property). */
const QUERY_SPELLINGS: Array<[string, RegExp]> = [
  ['prefers-reduced-motion', /prefers-reduced-motion/],
  ['forced-colors', /forced-colors/],
  ['(min-width:', /\(\s*min-width\s*:/],
];

/** Every spelling found in the string and template literals of `code` (comments already stripped). */
function spellings(code: string): string[] {
  const hits: string[] = [];
  for (const l of stringLiterals(code)) for (const [name, re] of QUERY_SPELLINGS) if (re.test(l.text)) hits.push(`${name} in ${JSON.stringify(l.text.slice(0, 80))}`);
  return hits;
}

const FACTOR_TABLE_FILE = 'theme/factors.ts';
const files = toolkitFiles(['components', 'theme', 'eventBus', 'observer']);

describe('A10 scan: the factor table is the only place that spells a media query for a factor', () => {
  it('scanner self-test: catches each spelling, in a plain string, a template and a matchMedia call', () => {
    for (const code of [
      "const q = '(prefers-reduced-motion: reduce)';",
      'const css = `@media (prefers-reduced-motion: reduce) { .a { b: c } }`;',
      "const m = window.matchMedia('(forced-colors: active)');",
      "const css = '@media not (forced-colors: active) { a { b: c } }';",
      'const css = `@media (min-width: ${bp}px) { a { b: c } }`;',
      "const q = '(min-width:640px)';",
      "const q = '(  min-width : 640px)';",
    ]) expect(spellings(code).length, code).toBeGreaterThan(0);
  });

  it('scanner self-test: allows the CSS property min-width and unrelated text, and ignores comments', () => {
    for (const code of [
      "const a = { minWidth: 0 };",
      "const b = 'min-width: 0; max-width: 100%';",
      'const c = `.x { min-width: 0 }`;',
      "const d = 'prefers-color-scheme';",
      "const e = 'var(--ai-motion-on)';",
    ]) expect(spellings(code), code).toEqual([]);
    expect(spellings(stripComments("// '(prefers-reduced-motion: reduce)'\n/* '(forced-colors: active)' */ const a = 1;"))).toEqual([]);
  });

  it('scans a real number of files, and the factor table is among them (no vacuous pass)', () => {
    expect(files.length).toBeGreaterThan(150);
    expect(files.map(rel)).toContain(FACTOR_TABLE_FILE);
  });

  it('the factor table itself spells all three (so the scan below has something to exclude)', () => {
    const text = readCode(path.join(SRC, FACTOR_TABLE_FILE));
    for (const [name, re] of QUERY_SPELLINGS) expect(re.test(text), name).toBe(true);
  });

  it('no other toolkit file spells prefers-reduced-motion, forced-colors or a min-width media condition', () => {
    const found = files.filter((f) => rel(f) !== FACTOR_TABLE_FILE).flatMap((f) => spellings(readCode(f)).map((h) => `${rel(f)}: ${h}`));
    expect(found).toEqual([]);
  });

  it('nothing else under src/ outside tests (the barrel and root files) spells one either', () => {
    const roots = fs.readdirSync(SRC, { withFileTypes: true }).filter((e) => e.isFile() && /\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name)).map((e) => path.join(SRC, e.name));
    expect(roots.length).toBeGreaterThan(0);
    expect(roots.flatMap((f) => spellings(readCode(f)).map((h) => `${rel(f)}: ${h}`))).toEqual([]);
  });
});
