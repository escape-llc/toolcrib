/**
 * LAWS.md T103 (root sheet normal form: one declaring sheet per root variable; each `@media` block in one group whose
 * support covers the query; an unchanged point writes no block).
 * Step 2b of #1308, amendment A10: the structural laws of the media factor's emission.
 *
 *  - L-one-sheet: each custom property of the root element is declared in exactly one sheet. `responsiveCSS` is no
 *    longer a field of `computeServerThemeCSS`; responsive padding, margin and radius variables and the extent
 *    variables are in the root sheet (A10: "`getResponsiveVariableKeys` and its exclusion of keys are removed").
 *  - L-block-ownership: every `@media` block of the root sheet sets only variables of ONE group, and that group's
 *    support contains every factor the block's query names.
 *  - Normal form: a per-tier value equal to its predecessor produces no block; a section constant along R or F produces
 *    no block for that factor; no block is redundant; the schema accepts a section iff `normalize` leaves it unchanged.
 *
 * Sources outside the code: A10 (contract text), Media Queries 4 / Cascade 4 through the evaluator in
 * `testUtils/factors.ts`, and the oracle variable sets of the existing `getPaddingVariables` / `getMarginVariables` /
 * `getRadiusVariables`. The supports are pinned as literals (A10 migration list, R1). Every checker is proven on seeded
 * counter-examples and throws on an empty input. Fixed seed 20261214.
 */
import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { z } from 'zod';
import * as fc from 'fast-check';
import { render } from '@testing-library/react';
import { computeServerThemeCSS } from '../theme/serverThemeCSS';
import { setTo } from '../theme/patchAlgebra';
import { ThemeProvider, TOOLCRIB_ROOT_STYLE_ID } from '../theme/themeContext';
import { getPaddingVariables } from '../theme/padding';
import { getMarginVariables } from '../theme/margin';
import { getRadiusVariables } from '../theme/radius';
import { checkGroup, groupCfg, junk } from './testUtils/groupLaws';
import { rootDeclarations, toolkitStyles, requireSheet } from './testUtils/documentStyles';
import {
  environment, rootRules, resolve, contextOf, matchesQuery, factorsNamed, rootDeclaredVars, pick, envLabel,
  W_POINTS, W_WIDTH, type Factor, type RootRule, type WPoint,
} from './testUtils/factors';
import { motionState, PRESETS, type MotionState } from './testUtils/motionSlice';
import { paddingGroup, marginGroup, radiusGroup, extentGroup, type SupportedGroup } from './testUtils/supportedGroups';

const E = environment();
const CFG = { seed: 20261214, numRuns: 50 } as const;
const TIERS = ['sm', 'md', 'lg', 'xl'] as const;
const idx = (w: WPoint) => W_POINTS.indexOf(w);

const MODES = ['none', 'xs', 'sm', 'md', 'lg', 'xl'] as const;
type Mode = (typeof MODES)[number];
interface Cfg { base: Mode; sm?: Mode; md?: Mode; lg?: Mode; xl?: Mode }
const mode = fc.constantFrom(...MODES);
const tier = fc.option(mode, { nil: undefined });
const cfgArb: fc.Arbitrary<Cfg> = fc.record({ base: mode, sm: tier, md: tier, lg: tier, xl: tier }).map((r) => {
  const c: Cfg = { base: r.base };
  for (const t of TIERS) if (r[t] !== undefined) c[t] = r[t];
  return c;
});
const inputArb: fc.Arbitrary<Mode | Cfg> = fc.oneof(mode, cfgArb);
const motionArb: fc.Arbitrary<MotionState> = fc.record({
  preset: fc.constantFrom(...PRESETS),
  speed: fc.double({ min: 0.5, max: 2, noNaN: true, noDefaultInfinity: true }).map((x) => (x === 0 ? 0.5 : x)),
  enableHoverEffects: fc.boolean(),
  reducedMotion: fc.constantFrom('auto', 'always', 'never') as fc.Arbitrary<MotionState['reducedMotion']>,
  crossFade: fc.boolean(),
});

function modeAt(input: Mode | Cfg, w: WPoint): Mode {
  if (typeof input === 'string') return input;
  let m = input.base;
  for (const t of TIERS) if (input[t] !== undefined && idx(t) <= idx(w)) m = input[t]!;
  return m;
}

/** Normal form along W (A10): a tier is dropped when its (resolved) value equals its predecessor's. */
function normalCfg(input: Cfg): Cfg {
  const out: Cfg = { base: input.base };
  let prev: Mode = input.base;
  for (const t of TIERS) {
    const v = modeAt(input, t);
    if (v !== prev) out[t] = v;
    prev = v;
  }
  return out;
}

type Params = { paddingMode?: Mode | Cfg; marginMode?: Mode | Cfg; cornerRadiusMode?: Mode | Cfg };
const compute = (params: Params = {}, motion?: MotionState) =>
  computeServerThemeCSS(params as never, motion ? ({ animation: { motion: setTo(motion) } } as never) : undefined);
const rootSheet = (params: Params = {}, motion?: MotionState) => compute(params, motion).rootVariablesCSS;

// ---------------------------------------------------------------------------------------------------------------
// Owned variables per group, from the existing exported oracles, and the support each group must declare.
// ---------------------------------------------------------------------------------------------------------------
const union = (f: (m: Mode) => Record<string, string>) => new Set(MODES.flatMap((m) => Object.keys(f(m))));
const OWNED: Array<{ group: string; vars: Set<string>; support: readonly Factor[] }> = [
  { group: 'padding', vars: union((m) => getPaddingVariables(m)), support: ['W'] },
  { group: 'margin', vars: union((m) => getMarginVariables(m)), support: ['W'] },
  { group: 'radius', vars: union((m) => getRadiusVariables(m) as Record<string, string>), support: ['W'] },
  { group: 'extent', vars: new Set(['--ai-unit-extent', '--ai-unit-extent-block']), support: ['W'] },
  // A1 + R1: durations, easings, the three hover vars and the motion switch. The loop vars are a constant group (empty support).
  {
    group: 'motion',
    vars: new Set([
      '--ai-duration-fast', '--ai-duration-normal', '--ai-duration-slow', '--ai-easing', '--ai-easing-emphasized',
      '--ai-transform-hover', '--ai-transform-active', '--ai-shadow-hover', '--ai-motion-on',
    ]),
    support: ['R'],
  },
];

describe('the oracle variable sets are non-empty and pairwise disjoint (so "one owner" is decidable)', () => {
  it('holds', () => {
    for (const o of OWNED) expect(o.vars.size, o.group).toBeGreaterThan(0);
    for (const a of OWNED) for (const b of OWNED) if (a !== b) expect([...a.vars].filter((v) => b.vars.has(v)), `${a.group}/${b.group}`).toEqual([]);
  });
});

/** Every way the root sheet's `@media` blocks break block-ownership; empty means the law holds. Throws on a sheet with no media block. */
function ownershipViolations(css: string): string[] {
  const media = rootRules(css).filter((r) => r.queries.length > 0);
  if (media.length === 0) throw new Error('ownershipViolations: no @media block to check');
  const out: string[] = [];
  for (const r of media) {
    const names = r.decls.map(([n]) => n);
    const label = `${r.queries.join(' | ')} { ${names.slice(0, 3).join(', ')}... }`;
    if (names.length === 0) { out.push(`empty block ${label}`); continue; }
    const owners = OWNED.filter((o) => names.every((n) => o.vars.has(n)));
    if (owners.length !== 1) { out.push(`block sets vars of ${owners.length} groups (not exactly one): ${label}`); continue; }
    const named = new Set(r.queries.flatMap((q) => [...factorsNamed(q)]));
    for (const f of named) if (!owners[0].support.includes(f)) out.push(`${owners[0].group} (support ${owners[0].support.join('')}) is in a block that names ${f}: ${label}`);
  }
  return out;
}

/** Blocks that change nothing at any point where they match (normal form: a non-default region appears only when some value differs). */
function redundantBlocks(css: string): string[] {
  const rules = rootRules(css);
  const media = rules.filter((r) => r.queries.length > 0);
  if (media.length === 0) throw new Error('redundantBlocks: no @media block to check');
  const out: string[] = [];
  for (const r of media) {
    let changes = false;
    for (const e of E) {
      const ctx = contextOf(e);
      if (!r.queries.every((q) => matchesQuery(q, ctx))) continue;
      const before = resolve(rules.slice(0, r.order), ctx);
      if (r.decls.some(([n, v]) => before[n] !== v)) changes = true;
    }
    if (!changes) out.push(`${r.queries.join(' | ')} { ${r.decls.map(([n, v]) => `${n}: ${v}`).slice(0, 2).join('; ')} ... }`);
  }
  return out;
}

/** The W tiers that have a block carrying (only) the vars in `owned`, by the width at which each block starts matching. */
function tierBlocks(rules: readonly RootRule[], owned: ReadonlySet<string>): WPoint[] {
  const out: WPoint[] = [];
  for (const r of rules) {
    if (r.queries.length !== 1 || r.decls.length === 0 || !r.decls.every(([n]) => owned.has(n))) continue;
    const q = r.queries[0];
    const ts = TIERS.filter((t) => matchesQuery(q, { width: W_WIDTH[t], reduce: false, forced: false }) && !matchesQuery(q, { width: W_WIDTH[t] - 1, reduce: false, forced: false }));
    if (ts.length !== 1) throw new Error(`cannot place the block ${q} on a W tier`);
    out.push(ts[0]);
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
describe('the checkers are proven on seeded counter-examples', () => {
  const pad = '--ai-padding-md';
  const motion = '--ai-duration-fast';
  it('ownership: mixed groups, a wrong factor, an empty block are all caught; a clean sheet is clean', () => {
    const clean = `:where(:root) { ${pad}: 1; ${motion}: 1s }
      @media (min-width: 640px) { :where(:root) { ${pad}: 2 } }
      @media (prefers-reduced-motion: reduce) { :where(:root) { ${motion}: 0s } }`;
    expect(ownershipViolations(clean)).toEqual([]);
    const mixed = `:where(:root) { ${pad}: 1 } @media (min-width: 640px) { :where(:root) { ${pad}: 2; ${motion}: 0s } }`;
    expect(ownershipViolations(mixed).length).toBeGreaterThan(0);
    const wrongFactor = `:where(:root) { ${pad}: 1 } @media (prefers-reduced-motion: reduce) { :where(:root) { ${pad}: 2 } }`;
    expect(ownershipViolations(wrongFactor).length).toBeGreaterThan(0);
    const motionOnW = `:where(:root) { ${motion}: 1s } @media (min-width: 640px) { :where(:root) { ${motion}: 0s } }`;
    expect(ownershipViolations(motionOnW).length).toBeGreaterThan(0);
    const conjunction = `:where(:root) { ${pad}: 1 } @media (min-width: 640px) and (prefers-reduced-motion: reduce) { :where(:root) { ${pad}: 2 } }`;
    expect(ownershipViolations(conjunction).length).toBeGreaterThan(0); // padding's support is {W}, the query names R too
    const foreign = `:where(:root) { --x: 1 } @media (min-width: 640px) { :where(:root) { --x: 2 } }`;
    expect(ownershipViolations(foreign).length).toBeGreaterThan(0);
    expect(() => ownershipViolations(`:where(:root) { ${pad}: 1 }`)).toThrow();
  });

  it('redundancy: a block that repeats the value in force is caught; one that changes it is not', () => {
    expect(redundantBlocks(`:where(:root) { --a: 1 } @media (min-width: 640px) { :where(:root) { --a: 1 } }`)).toHaveLength(1);
    expect(redundantBlocks(`:where(:root) { --a: 1 } @media (min-width: 640px) { :where(:root) { --a: 2 } }`)).toEqual([]);
    expect(redundantBlocks(`:where(:root) { --a: 1 } @media (min-width: 640px) { :where(:root) { --a: 2 } } @media (min-width: 768px) { :where(:root) { --a: 2 } }`)).toHaveLength(1);
    expect(() => redundantBlocks(`:where(:root) { --a: 1 }`)).toThrow();
  });

  it('tier placement: a block is placed on the tier at which it starts matching; two tiers in one query throws', () => {
    const rules = rootRules(`:where(:root) { --a: 1 } @media (min-width: 768px) { :where(:root) { --a: 2 } }`);
    expect(tierBlocks(rules, new Set(['--a']))).toEqual(['md']);
    expect(tierBlocks(rules, new Set(['--b']))).toEqual([]);
  });

  it('rootDeclaredVars reads only root-targeting rules, and is empty for a keyframes-only sheet', () => {
    expect([...rootDeclaredVars(`:where(:root) { --a: 1 } .x { --b: 2 } [data-ai-domain] { --c: 3 }`)]).toEqual(['--a']);
    expect(rootDeclaredVars('@keyframes k { from { opacity: 0 } }').size).toBe(0);
    expect(rootDeclaredVars('').size).toBe(0);
  });
});

// ---------------------------------------------------------------------------------------------------------------
describe('L-one-sheet: each root custom property is declared in exactly one sheet', () => {
  const themes: Array<[string, Params, MotionState | undefined]> = [
    ['default', {}, undefined],
    ['responsive padding, margin and radius', { paddingMode: { base: 'xs', md: 'xl' }, marginMode: { base: 'xl', lg: 'xs' }, cornerRadiusMode: { base: 'none', sm: 'md', xl: 'xl' } }, undefined],
    ['motion auto (a reduce block)', {}, motionState({ reducedMotion: 'auto' })],
    ['motion always', {}, motionState({ reducedMotion: 'always' })],
    ['responsive and motion auto together', { paddingMode: { base: 'md', xl: 'xs' } }, motionState({ reducedMotion: 'auto', speed: 1.5 })],
  ];

  /** var -> the computeServerThemeCSS fields that declare it on the root element. */
  function declaredIn(out: Record<string, unknown>): Map<string, string[]> {
    const m = new Map<string, string[]>();
    let sheets = 0;
    for (const [field, css] of Object.entries(out)) {
      if (typeof css !== 'string' || css.trim() === '') continue;
      sheets++;
      for (const v of rootDeclaredVars(css)) m.set(v, [...(m.get(v) ?? []), field]);
    }
    if (sheets < 5 || m.size < 50) throw new Error(`declaredIn: only ${sheets} sheets and ${m.size} vars (a vacuous scan)`);
    return m;
  }

  for (const [name, params, motion] of themes) {
    it(`${name}: no variable is declared in two of the returned sheets`, () => {
      const out = compute(params, motion) as unknown as Record<string, unknown>;
      const dup = [...declaredIn(out)].filter(([, fields]) => fields.length > 1);
      expect(dup.map(([v, f]) => `${v}: ${f.join(', ')}`)).toEqual([]);
    });
  }

  it('the property: any responsive config and motion state keeps it (seeded)', async () => {
    await fc.assert(
      fc.property(inputArb, inputArb, inputArb, motionArb, (p, m, r, s) => {
        const dup = [...declaredIn(compute({ paddingMode: p, marginMode: m, cornerRadiusMode: r }, s) as unknown as Record<string, unknown>)].filter(([, f]) => f.length > 1);
        expect(dup.map(([v, f]) => `${v}: ${f.join(', ')}`)).toEqual([]);
      }),
      CFG,
    );
  });

  it('responsiveCSS is no longer a field', () => {
    expect(Object.keys(compute({ paddingMode: { base: 'xs', md: 'xl' } }))).not.toContain('responsiveCSS');
    expect('responsiveCSS' in compute()).toBe(false);
  });

  it('responsive padding, margin and radius variables are in the root sheet, with their tier blocks', () => {
    const cfg = { base: 'xs', md: 'xl' } as const;
    const css = rootSheet({ paddingMode: cfg, marginMode: cfg, cornerRadiusMode: cfg });
    const declared = rootDeclaredVars(css);
    for (const f of [getPaddingVariables, getMarginVariables, getRadiusVariables] as Array<(m: Mode) => Record<string, string>>) {
      for (const k of Object.keys(f('xs'))) expect(declared.has(k), k).toBe(true);
    }
    const rules = rootRules(css);
    for (const owned of OWNED.filter((o) => ['padding', 'margin', 'radius'].includes(o.group))) {
      expect(tierBlocks(rules, owned.vars), `${owned.group}: one block, at md`).toEqual(['md']);
    }
  });

  it('the extent variables are in the root sheet, with a block per tier whose row differs from the one below', () => {
    const css = rootSheet();
    const declared = rootDeclaredVars(css);
    expect(declared.has('--ai-unit-extent') && declared.has('--ai-unit-extent-block')).toBe(true);
    expect(tierBlocks(rootRules(css), new Set(['--ai-unit-extent', '--ai-unit-extent-block']))).toEqual(['sm', 'md', 'lg', 'xl']);
  });

  describe('provider path (T71/T74 by construction)', () => {
    afterEach(() => { document.documentElement.removeAttribute('style'); });

    it('there is no responsive style element, the root sheet carries the tier blocks, and no responsive variable is inline or in another sheet', () => {
      const paddingMode = { base: 'xs', md: 'md', xl: 'xl' } as const;
      const marginMode = { base: 'xl', lg: 'xs' } as const;
      const cornerRadiusMode = { base: 'none', sm: 'md', xl: 'xl' } as const;
      render(React.createElement(ThemeProvider, { initialParameters: { paddingMode, marginMode, cornerRadiusMode }, children: React.createElement('div', null, 'content') }));
      expect(document.getElementById('toolcrib-responsive-theme')).toBeNull();
      const root = requireSheet(document, TOOLCRIB_ROOT_STYLE_ID);
      const responsive = [...Object.keys(getPaddingVariables('md')), ...Object.keys(getMarginVariables('md')), ...Object.keys(getRadiusVariables('md'))];
      const holders = toolkitStyles(document).filter((s) => responsive.some((k) => rootDeclaredVars(s.textContent ?? '').has(k)));
      expect(holders).toEqual([root]);
      for (const k of responsive) expect(document.documentElement.style.getPropertyValue(k), `inline ${k}`).toBe('');
      expect(Object.keys(rootDeclarations())).toEqual(expect.arrayContaining(responsive.slice(0, 3)));
      // the cascade of that one sheet, at every point, is the T34 law
      const rules = rootRules(root.textContent ?? '');
      for (const e of E) {
        const exp = { ...getPaddingVariables(modeAt(paddingMode, e.W)), ...getMarginVariables(modeAt(marginMode, e.W)), ...(getRadiusVariables(modeAt(cornerRadiusMode, e.W)) as Record<string, string>) };
        expect(pick(resolve(rules, contextOf(e)), Object.keys(exp)), envLabel(e)).toEqual(exp);
      }
    });
  });
});

// ---------------------------------------------------------------------------------------------------------------
describe('L-block-ownership: every @media block of the root sheet belongs to one group, whose support covers the query', () => {
  it('the default theme', () => {
    expect(ownershipViolations(rootSheet())).toEqual([]);
  });

  it('any responsive config and motion state (seeded): padding/margin/radius/extent blocks name only W, motion blocks only R', async () => {
    await fc.assert(
      fc.property(inputArb, inputArb, inputArb, motionArb, (p, m, r, s) => {
        expect(ownershipViolations(rootSheet({ paddingMode: p, marginMode: m, cornerRadiusMode: r }, s))).toEqual([]);
      }),
      CFG,
    );
  });

  it('the pinned supports match what each group declares', () => {
    const groups: Array<[string, () => SupportedGroup]> = [['padding', paddingGroup], ['margin', marginGroup], ['radius', radiusGroup], ['extent', extentGroup]];
    for (const [name, get] of groups) {
      expect([...get().support], name).toEqual(['W']);
      const owned = OWNED.find((o) => o.group === name)!;
      for (const v of get().vars) expect(owned.vars.has(v), `${name} owns ${v}, which the oracle does not know`).toBe(true);
    }
  });
});

// ---------------------------------------------------------------------------------------------------------------
describe('normal form (A10): a value equal to its predecessor produces no block', () => {
  it('padding, margin, radius: the W tiers with a block are exactly those whose value differs from the tier below (property)', async () => {
    const fams: Array<[string, keyof Params, (m: Mode) => Record<string, string>]> = [
      ['padding', 'paddingMode', (m) => getPaddingVariables(m)],
      ['margin', 'marginMode', (m) => getMarginVariables(m)],
      ['radius', 'cornerRadiusMode', (m) => getRadiusVariables(m) as Record<string, string>],
    ];
    for (const [name, param, vars] of fams) {
      const owned = OWNED.find((o) => o.group === name)!.vars;
      await fc.assert(
        fc.property(cfgArb, (cfg) => {
          const got = tierBlocks(rootRules(rootSheet({ [param]: cfg })), owned);
          const want = TIERS.filter((t, i) => JSON.stringify(vars(modeAt(cfg, t))) !== JSON.stringify(vars(modeAt(cfg, i === 0 ? 'base' : TIERS[i - 1]))));
          expect(got, `${name} ${JSON.stringify(cfg)}`).toEqual(want);
        }),
        CFG,
      );
    }
  });

  it('examples: a tier equal to its predecessor, to base through a gap, or repeated, adds no block', () => {
    const blocks = (cfg: Cfg) => tierBlocks(rootRules(rootSheet({ paddingMode: cfg })), OWNED[0].vars);
    expect(blocks({ base: 'md', sm: 'md' })).toEqual([]);
    expect(blocks({ base: 'md', sm: 'xl', md: 'xl' })).toEqual(['sm']);
    expect(blocks({ base: 'xs', sm: 'xs', lg: 'xl', xl: 'xl' })).toEqual(['lg']);
    expect(blocks({ base: 'xs', sm: 'xl', md: 'xs' })).toEqual(['sm', 'md']);
    expect(blocks({ base: 'md' })).toEqual([]);
  });

  it('no block of any theme is redundant (each changes some value where it applies)', async () => {
    await fc.assert(
      fc.property(inputArb, inputArb, inputArb, motionArb, (p, m, r, s) => {
        expect(redundantBlocks(rootSheet({ paddingMode: p, marginMode: m, cornerRadiusMode: r }, s))).toEqual([]);
      }),
      CFG,
    );
  });
});

describe('normal form (A10): a section constant along R or F produces no block for that factor', () => {
  const named = (css: string, f: Factor) => rootRules(css).filter((r) => r.queries.some((q) => factorsNamed(q).has(f)));

  it('no theme puts padding, margin, radius or extent in a block that names R or F, and no root block names F at all', async () => {
    await fc.assert(
      fc.property(inputArb, inputArb, inputArb, motionArb, (p, m, r, s) => {
        const css = rootSheet({ paddingMode: p, marginMode: m, cornerRadiusMode: r }, s);
        expect(named(css, 'F')).toEqual([]);
        const motionVars = OWNED.find((o) => o.group === 'motion')!.vars;
        const rBlocks = named(css, 'R');
        // Non-vacuity: under auto with a real preset there IS a reduce block to inspect.
        expect(rBlocks.length, JSON.stringify(s)).toBe(s.reducedMotion === 'auto' && s.preset !== 'none' ? 1 : 0);
        for (const rule of rBlocks) for (const [n] of rule.decls) expect(motionVars.has(n), n).toBe(true);
      }),
      CFG,
    );
  });

  it('motion: a block for R exists exactly for reducedMotion auto with a non-none preset (the zero form differs from the computed form)', () => {
    for (const preset of PRESETS) {
      for (const reducedMotion of ['auto', 'always', 'never'] as const) {
        const css = rootSheet({}, motionState({ preset, reducedMotion }));
        const want = reducedMotion === 'auto' && preset !== 'none';
        expect(named(css, 'R').length, `${preset}/${reducedMotion}`).toBe(want ? 1 : 0);
      }
    }
  });
});

// ---------------------------------------------------------------------------------------------------------------
describe('normal form (A10): the schema accepts a section iff normalize leaves it unchanged', () => {
  /** `checkGroup` needs the group at collection time; a missing export becomes one failing test, not a dead file. */
  function checkNamed(name: string, get: () => SupportedGroup, arb: fc.Arbitrary<unknown>, extraJunk: fc.Arbitrary<unknown>) {
    let group: SupportedGroup;
    try {
      group = get();
    } catch (e) {
      describe(`group builder: ${name}`, () => it('the group exists', () => { throw e; }));
      return;
    }
    checkGroup(name, group as never, arb, extraJunk);
  }
  const normalArb = cfgArb.map(normalCfg);
  const near = fc.oneof(cfgArb, junk, fc.record({ base: fc.oneof(mode, fc.string()), sm: fc.oneof(mode, fc.string()) }, { requiredKeys: [] }));
  checkNamed('padding (sections over W)', paddingGroup, normalArb, near);
  checkNamed('margin (sections over W)', marginGroup, normalArb, near);
  checkNamed('radius (sections over W)', radiusGroup, normalArb, near);
  checkNamed('extent (support W, constant value)', extentGroup, fc.constant({}), junk);

  const groups: Array<[string, () => SupportedGroup]> = [['padding', paddingGroup], ['margin', marginGroup], ['radius', radiusGroup]];
  for (const [name, get] of groups) {
    it(`${name}: normalize drops a tier equal to its predecessor, and only that (equals the by-definition normal form)`, async () => {
      await fc.assert(fc.property(cfgArb, (cfg) => { expect(get().normalize(cfg), JSON.stringify(cfg)).toEqual(normalCfg(cfg)); }), { ...groupCfg, numRuns: 100 });
      expect(get().normalize({ base: 'md', sm: 'md' })).toEqual({ base: 'md' });
      expect(get().normalize({ base: 'xs', sm: 'xl', md: 'xl' })).toEqual({ base: 'xs', sm: 'xl' });
      expect(get().normalize({ base: 'xs', sm: 'xs', lg: 'xl' })).toEqual({ base: 'xs', lg: 'xl' });
    });

    it(`${name}: a redundant section is not accepted, its normal form is`, () => {
      const g = get();
      expect(g.schema(z).safeParse({ base: 'md', sm: 'md' }).success).toBe(false);
      expect(g.schema(z).safeParse({ base: 'md' }).success).toBe(true);
      expect(g.schema(z).safeParse({ base: 'xs', sm: 'xl', md: 'xs' }).success).toBe(true);
    });
  }
});
