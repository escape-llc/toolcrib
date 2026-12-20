/**
 * #1308 step 7, batch 9b (padding, margin, radius, shadow): the frozen baseline.
 *
 * Contract (the #1308 step 7 comment, "Contract for every batch", item 1, and the batch 9b brief): the emitted variable NAMES and
 * VALUES of each family are unchanged when the group becomes the source and `get<Name>Variables` is derived from it, for every
 * mode, proven against `fixtures/slicesPre1308s7j.json` (captured at ce5ab0f, the four slices hand-written, `tierGroup` built
 * from the getter; see its generator for provenance). Padding, margin and radius are also covered through the whole theme by the
 * untouched `rootTokensPre1262.json`; shadow, not covered by it, is pinned here, and so are the tier sections and the `@media`
 * blocks of the three spacing families.
 *
 * This file passes before AND after the conversion: the slice state is built in whichever shape the registered slice has
 * (`sliceState`), the oracle is the fixture. Values compare with `var(--x, fallback)` fallbacks ignored.
 *
 * Out of the baseline on purpose: nothing; every mode and every bad mode the flat code accepted is pinned. A mode of no kind is
 * `md` (the families' own rule, `normalizeSize`), and the group keeps it.
 */
import { describe, it, expect } from 'vitest';
import baseline from './fixtures/slicesPre1308s7j.json';
import { densityShift } from '../theme/densityShift';
import {
  BAD_MODES, FAMILIES, TIER_CASES, badKey, defaultEmitted, getterOf, sliceEmit, themeFamilyBlocks, themeFamilyVars, type FamilySpec,
} from './testUtils/slicesBatch9b';

interface FrozenFamily {
  getter: Record<string, Record<string, string>>;
  slice: Record<string, Record<string, string>>;
  theme: Record<string, Record<string, string>>;
  tiers?: Record<string, { vars: Record<string, string>; blocks: Array<{ factor: string; point: string; query: string; vars: Record<string, string> }> }>;
  themeUndefined?: Record<string, string>;
}
interface Frozen { densityShiftNames: string[]; families: Record<string, FrozenFamily> }
const FROZEN = baseline as unknown as Frozen;

/** `var(--x, fallback)` -> `var(--x)`: names and values, not the fallbacks. */
const canon = (v: string): string => v.replace(/var\((--[\w-]+),[^()]*\)/g, 'var($1)');

/** The emission of a state compared with the frozen one: every variable by whole name, then by value. */
function expectSame(now: Record<string, string>, frozen: Record<string, string>, label: string): void {
  expect(Object.keys(now).sort(), label).toEqual(Object.keys(frozen).sort());
  for (const [name, raw] of Object.entries(frozen)) expect(canon(now[name]), `${label} ${name}`).toBe(canon(raw));
}
const key = (spec: FamilySpec, m: unknown): string => (typeof m === 'string' && spec.modes.includes(m) ? m : badKey(m));
const allModes = (spec: FamilySpec): unknown[] => [...spec.modes, ...BAD_MODES[spec.id]];
const frozen = (spec: FamilySpec): FrozenFamily => FROZEN.families[spec.id];

describe('the baseline fixture is not vacuous', () => {
  it('holds the four families, every mode and every bad mode of each, each emitting exactly the family\'s variables', () => {
    expect(Object.keys(FROZEN.families).sort()).toEqual(['margin', 'padding', 'radius', 'shadow']);
    for (const spec of FAMILIES) {
      const f = frozen(spec);
      const keys = ['default', ...allModes(spec).map((m) => key(spec, m))].sort();
      expect(Object.keys(f.getter).sort(), `${spec.id} getter`).toEqual(keys);
      expect(Object.keys(f.slice).sort(), `${spec.id} slice`).toEqual(keys);
      expect(Object.keys(f.theme).sort(), `${spec.id} theme`).toEqual(allModes(spec).map((m) => key(spec, m)).sort());
      for (const [k, vars] of Object.entries(f.getter)) expect(Object.keys(vars).sort(), `${spec.id} getter ${k}`).toEqual([...spec.variables].sort());
      for (const [k, vars] of Object.entries(f.slice)) expect(Object.keys(vars).sort(), `${spec.id} slice ${k}`).toEqual([...spec.variables].sort());
      for (const [k, vars] of Object.entries(f.theme)) expect(Object.keys(vars).sort(), `${spec.id} theme ${k}`).toEqual([...spec.variables].sort());
      if (spec.tiered) expect(Object.keys(f.tiers!).sort(), `${spec.id} tiers`).toEqual(TIER_CASES.map((t) => t.key).sort());
      else expect(Object.keys(f.themeUndefined!).sort()).toEqual([...spec.variables].sort());
    }
    expect(FAMILIES.map((f) => f.modes.length)).toEqual([6, 6, 6, 4]);
  });

  it('pins the facts the families state: none is zero, md is the default for anything off the ladder, the full radius is a constant, the margin gap is the md margin', () => {
    const p = frozen(FAMILIES[0]).getter;
    expect(p.none['--ai-padding-xs']).toBe('0');
    expect(p.none['--ai-padding-md']).toBe('0 0');
    expect(canon(p.md['--ai-padding-md'])).toContain('var(--ai-space-x-ratio)');
    const m = frozen(FAMILIES[1]).getter;
    expect(Object.values(m.none).every((v) => v === '0')).toBe(true);
    expect(m.md['--ai-margin-gap']).toBe(m.md['--ai-margin-md']);
    const r = frozen(FAMILIES[2]).getter;
    for (const mode of FAMILIES[2].modes) expect(r[mode]['--ai-radius-full'], mode).toBe('999rem');
    const s = frozen(FAMILIES[3]).getter;
    expect(Object.values(s.none)).toEqual(['none', 'none', 'none']);
    expect(Object.values(s.md).every((v) => v.startsWith('0 calc('))).toBe(true);
    for (const spec of FAMILIES) {
      expect(frozen(spec).getter.default, spec.id).toEqual(frozen(spec).getter.md);
      for (const bad of BAD_MODES[spec.id]) expect(frozen(spec).getter[badKey(bad)], `${spec.id} ${String(bad)}`).toEqual(frozen(spec).getter.md);
    }
  });

  it('records none of the four under densityShift before the change (they are parameter-driven)', () => {
    expect(FROZEN.densityShiftNames).toEqual([]);
  });
});

describe.each(FAMILIES)('$id: the emission of every mode is the frozen one', (spec) => {
  it.each(allModes(spec).map((m) => [key(spec, m), m] as const))('the getter for %s: the same variable names and values', (k, mode) => {
    expectSame(getterOf(spec)(mode), frozen(spec).getter[k], `${spec.id} getter ${k}`);
  });

  it('the getter with no argument is the frozen md', () => {
    expectSame(getterOf(spec)(), frozen(spec).getter.default, `${spec.id} getter()`);
  });

  it.each(allModes(spec).map((m) => [key(spec, m), m] as const))('the registered slice for %s: the same variable names and values', (k, mode) => {
    expectSame(sliceEmit(spec, mode), frozen(spec).slice[k], `${spec.id} slice ${k}`);
  });

  it('the registered slice at its default state is the frozen md', () => {
    expectSame(defaultEmitted(spec), frozen(spec).slice.default, `${spec.id} default`);
  });

  it.each(allModes(spec).map((m) => [key(spec, m), m] as const))('the theme (:root rule) with the parameter %s writes the frozen values', (k, mode) => {
    expectSame(themeFamilyVars(spec, mode), frozen(spec).theme[k], `${spec.id} theme ${k}`);
  });

  it('a valid mode emits the same through the getter, the slice and the theme (the three paths agree)', () => {
    for (const mode of spec.modes) {
      expectSame(sliceEmit(spec, mode), frozen(spec).getter[mode], `${spec.id} slice vs getter ${mode}`);
      expectSame(themeFamilyVars(spec, mode), frozen(spec).getter[mode], `${spec.id} theme vs getter ${mode}`);
    }
  });
});

describe.each(FAMILIES.filter((f) => f.tiered))('$id: a section over the viewport: the base rule and the @media blocks are the frozen ones', (spec) => {
  it.each(TIER_CASES.map((t) => [t.key, t.value] as const))('%s', (k, value) => {
    const f = frozen(spec).tiers![k];
    expectSame(themeFamilyVars(spec, value), f.vars, `${spec.id} ${k} base`);
    const blocks = themeFamilyBlocks(spec, value);
    expect(blocks.map((b) => [b.factor, b.point, b.query]), `${spec.id} ${k} blocks`).toEqual(f.blocks.map((b) => [b.factor, b.point, b.query]));
    blocks.forEach((b, i) => expectSame(b.vars, f.blocks[i].vars, `${spec.id} ${k} block ${b.point}`));
  });

  it('the base rule of a section is the base tier alone, the blocks ascend, and no block repeats the tier below it', () => {
    for (const t of TIER_CASES) {
      const f = frozen(spec).tiers![t.key];
      const points = f.blocks.map((b) => b.point);
      expect(points, `${spec.id} ${t.key}`).toEqual(['sm', 'md', 'lg', 'xl'].filter((p) => points.includes(p)));
      let below = f.vars;
      for (const b of f.blocks) {
        expect(Object.entries(b.vars).some(([name, v]) => v !== below[name]), `${spec.id} ${t.key} ${b.point} changes something`).toBe(true);
        below = { ...below, ...b.vars };
      }
    }
  });
});

describe('shadow: a bare depth, no tiers', () => {
  it('a shadowMode left undefined writes the frozen md shadow (the registry default)', () => {
    const shadow = FAMILIES[3];
    expectSame(themeFamilyVars(shadow, undefined), frozen(shadow).themeUndefined!, 'shadow undefined');
    expectSame(themeFamilyVars(shadow, undefined), frozen(shadow).getter.md, 'shadow undefined is md');
  });

  it('the shadow ladder is the three steps: xs and xl are off it, so md', () => {
    const shadow = FAMILIES[3];
    for (const off of ['xs', 'xl']) expectSame(getterOf(shadow)(off), frozen(shadow).getter.md, `shadow ${off}`);
  });
});

describe('density: none of the four uses the spacing axis, so a density shift never names them', () => {
  it('densityShift(0) and densityShift(1) name none of the four (they are driven by the parameters)', () => {
    for (const by of [0, 1, -1]) {
      const d = densityShift(by) as Record<string, unknown>;
      for (const spec of FAMILIES) expect(d[spec.id], `${spec.id} at ${by}`).toBeUndefined();
    }
  });
});
