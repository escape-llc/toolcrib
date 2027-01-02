/**
 * LAWS.md T33 (issue #1081): no declaration in `computeServerThemeCSS`'s
 * output has a property name outside `^--[\w-]+$` or a value containing
 * `<`, `>`, `{`, `}` or `;`, whatever theme input it is given.
 *
 * Sources outside the code:
 *  - CSS Syntax Module Level 3: a declaration ends at `;`, a block at `}`.
 *  - HTML Standard, `<style>` is a raw-text element: the first `</style`
 *    (ASCII case-insensitive) ends it, so output containing one can break out.
 *
 * Positions reached with hostile strings (found from the exported types:
 * `ThemeParameters`, `ResponsiveModeConfig`, `ToolcribSliceStateMap` and the
 * `ThemeSlice` registry contract; every string-able field is fed, including
 * numeric ones via a cast, since a consumer's JSON need not honour the types):
 *  - every `ThemeParameters` field (+ `shadowMode`), incl. `baseColor.{h,s,v}`
 *    and every `ResponsiveModeConfig` tier of the three mode fields;
 *  - every leaf of every registered slice's state (`initialSliceStates`),
 *    enumerated from `globalThemeSliceRegistry` after slices are registered;
 *  - the names and values a (consumer-registered) slice's `getCSSVariables` returns.
 *
 * The checker below is an independent mini-parser, not the code's own.
 */
import { describe, it, expect, afterEach } from 'vitest';
import * as fc from 'fast-check';
import { emittingSlice } from './testUtils/slicesBatch9c';
import { computeServerThemeCSS } from '../theme/serverThemeCSS';
import { globalThemeSliceRegistry } from '../theme/slice';
import { ensureThemeSlicesRegistered } from '../theme/registerThemeSlices';

const NAME_RE = /^--[\w-]+$/;
const BAD_VALUE_RE = /[<>{};]/;
const INJECTED = '--zz-inject';

/** Returns every law violation found in one output string (empty = lawful). */
function violations(css: string, opts: { declarations: boolean }): string[] {
  const out: string[] = [];
  if (css.includes('<')) out.push('contains <');
  if (/<\/style/i.test(css)) out.push('contains </style');
  // CSS Syntax 3: braces must balance and never close an unopened block.
  let depth = 0;
  for (const ch of css) {
    if (ch === '{') depth++;
    if (ch === '}' && --depth < 0) { out.push('unbalanced }'); break; }
  }
  if (depth > 0) out.push('unclosed {');
  if (opts.declarations) {
    // rootVariablesCSS holds flat `:root { decl; ... }` rules, and (#1308 A10) `@media`
    // blocks of one such rule with a factor's query. Those wrappers are unwrapped here;
    // any other nesting means a `{` came from a value (CSS Syntax 3), so depth must
    // never exceed 1.
    const flat = css.replace(/@media \((?:min-width: \d+px|prefers-reduced-motion: reduce)\) \{\s*(:where\(:root\) \{[^{}]*\})\s*\}/g, '$1');
    let d2 = 0;
    for (const ch of flat) {
      if (ch === '{' && ++d2 > 1) { out.push('nested block'); break; }
      if (ch === '}') d2--;
    }
    // Split each block body on `;` per CSS Syntax 3.
    for (const m of flat.matchAll(/\{([^{}]*)\}/g)) {
      for (const decl of m[1].split(';')) {
        const d = decl.trim();
        if (!d) continue;
        const i = d.indexOf(':');
        if (i < 0) { out.push(`declaration without colon: ${d}`); continue; }
        const name = d.slice(0, i).trim();
        const value = d.slice(i + 1);
        if (!NAME_RE.test(name)) out.push(`bad property name: ${name}`);
        if (BAD_VALUE_RE.test(value)) out.push(`bad value for ${name}: ${value}`);
        // A smuggled `; --zz-inject: ..` shows up as a declaration NAME.
        if (name === INJECTED) out.push(`injected declaration ${INJECTED}`);
      }
    }
  }
  return out;
}

const hostileTemplates = [
  'red</style><script>alert(1)</script>',
  'x</STYLE ><b>',
  `red; ${INJECTED}: 1`,
  `red;${INJECTED}:1;`,
  'a } body { display: none',
  'a}',
  '{',
  'color: red; --x',
  '</sty' + 'le',
  '<',
  '>',
  ';',
];
const hostileString: fc.Arbitrary<string> = fc.oneof(
  fc.constantFrom(...hostileTemplates),
  fc.string({ unit: fc.constantFrom('<', '>', '{', '}', ';', ':', '/', 's', 't', 'y', 'l', 'e', 'S', 'T', ' ', '-', '\n', '\\', '*', '"', "'", '(', ')', '0') }),
  fc.tuple(fc.string(), fc.constantFrom(...hostileTemplates), fc.string()).map(([a, b, c]) => a + b + c),
  fc.string({ unit: 'binary' })
);

/** Replaces every leaf of a (possibly nested) default state with a hostile string. */
function hostileLike(template: unknown, next: () => string): unknown {
  if (template && typeof template === 'object' && !Array.isArray(template)) {
    return Object.fromEntries(Object.entries(template).map(([k, v]) => [k, hostileLike(v, next)]));
  }
  return next();
}

/**
 * One input per call, so a position that rejects a bad value by throwing
 * (e.g. an unknown harmonyMode) cannot mask the other positions.
 */
function inputs(hostile: string[]): Array<{ label: string; run: () => ReturnType<typeof computeServerThemeCSS> }> {
  let i = 0;
  const next = () => hostile[i++ % hostile.length];
  const resp = () => ({ base: next(), sm: next(), md: next(), lg: next(), xl: next() });
  ensureThemeSlicesRegistered();
  const list: Array<{ label: string; run: () => ReturnType<typeof computeServerThemeCSS> }> = [];
  const param = (label: string, make: () => unknown) =>
    list.push({ label, run: () => computeServerThemeCSS({ [label.split('.')[0]]: make() } as never) });
  param('baseColor.hsv', () => ({ h: next(), s: next(), v: next() }));
  param('baseColor.h', () => ({ h: next(), s: 50, v: 50 }));
  param('baseColor.s', () => ({ h: 200, s: next(), v: 50 }));
  param('baseColor.v', () => ({ h: 200, s: 50, v: next() }));
  for (const f of ['harmonyMode', 'hueSpread', 'darkenLightenFactor', 'saturationFactor', 'isDarkMode', 'shadowMode', 'surfaceContrast']) {
    param(f, next);
  }
  for (const f of ['paddingMode', 'marginMode', 'cornerRadiusMode']) {
    param(f, next);
    param(`${f}.responsive`, resp);
    // a hostile tier alongside a valid base, so only the tier is the hostile position
    for (const tier of ['sm', 'md', 'lg', 'xl']) {
      const base = f === 'cornerRadiusMode' ? 'subtle' : 'normal';
      list.push({ label: `${f}.${tier}`, run: () => computeServerThemeCSS({ [f]: { base, [tier]: next() } } as never) });
    }
  }
  const states: Record<string, unknown> = {};
  for (const slice of globalThemeSliceRegistry.getAll()) {
    states[slice.id] = hostileLike(slice.defaultState, next);
  }
  list.push({ label: 'all slice states', run: () => computeServerThemeCSS(undefined, states as never) });
  for (const slice of globalThemeSliceRegistry.getAll()) {
    const one = { [slice.id]: hostileLike(slice.defaultState, next) };
    list.push({ label: `slice ${slice.id}`, run: () => computeServerThemeCSS(undefined, one as never) });
  }
  return list;
}

describe('LAWS.md T33 -- computeServerThemeCSS output is inert inside a <style> element', () => {
  afterEach(() => {
    (globalThemeSliceRegistry as unknown as { slices: Map<string, unknown> }).slices.delete('hostile-law-t33');
  });

  it('self-test: the checker flags unsanitized output (it can fail)', () => {
    const bad = [
      ':root {\n  --a: red</style><script>;\n}',
      ':root {\n  --a: red; color: blue;\n}',
      ':root {\n  --a: 1; --zz-inject: 1;\n}',
      ':root {\n  --a: x } b { y;\n}',
      ':root {\n  --a: 1>2;\n}',
      ':root {\n  --a: x\n  ; --b: {y};\n}',
      ':root {\n  --a: { --b: 1 };\n}',
    ];
    for (const css of bad) {
      expect(violations(css, { declarations: true }).length, css).toBeGreaterThan(0);
    }
    // a factor's `@media` block is lawful, but a hostile declaration inside one is still seen, and so is any other at-rule
    expect(violations('@media (min-width: 640px) {\n  :where(:root) {\n  --a: 1;\n  }\n}', { declarations: true })).toEqual([]);
    expect(violations('@media (min-width: 640px) {\n  :where(:root) {\n  --a: 1; color: blue;\n  }\n}', { declarations: true })).not.toEqual([]);
    expect(violations('@media screen {\n  :where(:root) {\n  --a: 1;\n  }\n}', { declarations: true })).not.toEqual([]);
    // inert marker text inside a value (no `;`/`:` smuggled) obeys the law
    expect(violations(':root {\n  --a: red --zz-inject 1;\n}', { declarations: true })).toEqual([]);
    expect(violations(':root {\n  --ai-ok: 0.5rem;\n  --b: var(--a, 1px);\n}', { declarations: true })).toEqual([]);
  });

  it('holds with hostile strings in every theme parameter and every slice state leaf', async () => {
    await fc.assert(
      fc.property(fc.array(hostileString, { minLength: 1, maxLength: 12 }), (hostile) => {
        for (const { label, run } of inputs(hostile)) {
          let result;
          try {
            result = run();
          } catch {
            continue; // refusing to produce output cannot violate the law
          }
          for (const [field, css] of Object.entries(result)) {
            if (typeof css !== 'string') continue;
            const v = violations(css, { declarations: field === 'rootVariablesCSS' });
            expect(v, `${field} for ${label} input ${JSON.stringify(hostile)}`).toEqual([]);
          }
        }
        return true;
      }),
      { seed: 33, numRuns: 150 }
    );
    // Measured (#1332): 17 s plain, 52 s with coverage on a 16-core dev box; a 4 vCPU runner is about
    // 2.5x slower again, so about 130 s there. 180 s is that with headroom.
  }, 180_000);

  it('holds when a registered slice returns hostile variable names and values', async () => {
    await fc.assert(
      fc.property(fc.array(fc.tuple(hostileString, hostileString), { minLength: 1, maxLength: 6 }), (pairs) => {
        globalThemeSliceRegistry.register(emittingSlice('hostile-law-t33', Object.fromEntries(pairs), 'Hostile'));
        const { rootVariablesCSS } = computeServerThemeCSS();
        expect(violations(rootVariablesCSS, { declarations: true }), JSON.stringify(pairs)).toEqual([]);
        return true;
      }),
      { seed: 33, numRuns: 300 }
    );
  });
});
