/**
 * LAWS.md T89 (normalize total and idempotent) for `scaleGroup`.
 * #1308 step 7, batch 5: the new group kind `scaleGroup` (arbiter ruling). It is `spacingGroup` generalised: ONE ladder step
 * drives N length variables, each site in any scale domain (`space`, `control`, `thickness`), emitted through that domain's
 * token helper. Its axis is `step`, NOT `spacing`, so `densityShift` never moves a control or thickness size.
 *
 *   scaleGroup({
 *     sites: { '<var>': { domain, factors } | ((step) => Css<'length'>) },
 *     ladder: 'size3' | 'size4' | 'size5',
 *     none: boolean,
 *     defaultStep,
 *   })
 *
 * Oracles (nothing is read from the implementation; every expected string is written out from the scale contract):
 *  - a site `{ domain, factors }` at a step is one token per factor, `calc(var(--ai-unit-<domain>) * var(--ai-scale) *
 *    var(--ai-scale-<step>) * <factor>)`, joined by a space; at `none` it is a bare `0` per token (the token count never
 *    changes); a function site is `fn(step)`, and a bare `0` at `none`;
 *  - the value is `{ step }`; the ladder is the Size3, Size4 or Size5 steps, plus `none` when the group opts in; the default
 *    is `defaultStep`; anything else normalizes to it (never throws); the strict schema (it takes `z`, as every builder does)
 *    accepts exactly the members and nothing else;
 *  - the chain: axis `step`; the positions are the ladder, with `none` the LOWEST position when it opted in (as `stepGroup`
 *    has it: this is the step axis, `none` is a size, not the spacing fixed point of `densityShift`); a shift clamps at both
 *    ends;
 *  - `emit` owns exactly the declared sites, and the group has no `spacing` axis.
 *
 * Doubt, ruling assumed: the contract says `ladder` and `none` are options; this file passes both always, so a default for
 * either is untested (a default would be the implementer's choice, not a contract). The chain's `none` position is assumed
 * to be the lowest, like `stepGroup`, because the one reason `spacingGroup` makes it a fixed point is `densityShift`.
 *
 * MUTATION PROOFS (planted against the implementation once it exists):
 *  S1 a site emitted through the wrong domain unit (control on the space unit) -> "emits each site through its domain".
 *  S2 `none` not a bare zero per token (one `0` for a two-token site) -> "none is a bare 0 per token".
 *  S3 the axis `spacing` (the group moves with `densityShift`) -> "the axis is step, never spacing".
 *  S4 `none` a fixed point or the highest position of the chain -> "none is the lowest position".
 *  S5 the ladder leaks a step (a size3 group accepts `xs`) -> "the schema accepts exactly the members of the ladder".
 *  S6 a function site called at `none` -> "a function site is a bare 0 at none".
 *  S7 a site's factors applied twice or dropped -> "emits each site through its domain".
 *  S8 a rem literal in the group file -> "the group file holds no rem literal (Law B)".
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import * as fc from 'fast-check';
import { z } from 'zod';
import { scaleGroup } from '../theme/groups/scaleGroup';
import { defineGroupedSlice } from '../theme/groupedSlice';
import { css } from '../theme/cssKinds';
import { setTo } from '../theme/patchAlgebra';
import { checkGroup, groupCfg } from './testUtils/groupLaws';
import { loadTs, scanRemLiterals } from './testUtils/ladderScan';

type Domain = 'space' | 'control' | 'thickness';
const SIZE5 = ['xs', 'sm', 'md', 'lg', 'xl'] as const;
const SIZE4 = ['sm', 'md', 'lg', 'xl'] as const;
const SIZE3 = ['sm', 'md', 'lg'] as const;
const LADDERS = { size3: SIZE3, size4: SIZE4, size5: SIZE5 } as const;

/** The token the contract names for one factor of one domain at one step (written out, not imported). */
const token = (domain: Domain, step: string, factor: number): string =>
  `calc(var(--ai-unit-${domain}) * var(--ai-scale) * var(--ai-scale-${step}) * ${factor})`;
const site = (domain: Domain, step: string, factors: number[]): string =>
  step === 'none' ? factors.map(() => '0').join(' ') : factors.map((f) => token(domain, step, f)).join(' ');

const stepArb = (ladder: keyof typeof LADDERS, none: boolean): fc.Arbitrary<unknown> =>
  fc.record({ step: fc.constantFrom(...(none ? [...LADDERS[ladder], 'none'] : LADDERS[ladder])) });

// ---- the fixtures: one group per ladder and per domain, with a multi-factor site and a function site ----------------
const control3 = scaleGroup({ sites: { '--x-a': { domain: 'control', factors: [1.375] } }, ladder: 'size3', none: false, defaultStep: 'md' });
const multi3 = scaleGroup({
  sites: { '--x-w': { domain: 'control', factors: [1.1875] }, '--x-h': { domain: 'control', factors: [0.625] }, '--x-pad': { domain: 'control', factors: [0.5, 0.875] } },
  ladder: 'size3', none: false, defaultStep: 'md',
});
const thick3None = scaleGroup({ sites: { '--x-t': { domain: 'thickness', factors: [4] } }, ladder: 'size3', none: true, defaultStep: 'sm' });
const space5None = scaleGroup({ sites: { '--x-s': { domain: 'space', factors: [2.5, 3] }, '--x-u': { domain: 'control', factors: [1] } }, ladder: 'size5', none: true, defaultStep: 'md' });
const size4 = scaleGroup({ sites: { '--x-l': { domain: 'space', factors: [1] } }, ladder: 'size4', none: false, defaultStep: 'lg' });
const fnSite = scaleGroup({
  sites: { '--x-a': { domain: 'control', factors: [1] }, '--x-f': (step) => css.length(`calc(2 * var(--ai-scale-${step}))`) },
  ladder: 'size3', none: true, defaultStep: 'md',
});

checkGroup('scaleGroup (control, size3)', control3, stepArb('size3', false));
checkGroup('scaleGroup (control x3 sites, size3)', multi3, stepArb('size3', false));
checkGroup('scaleGroup (thickness, size3, none)', thick3None, stepArb('size3', true));
checkGroup('scaleGroup (space + control, size5, none)', space5None, stepArb('size5', true));
checkGroup('scaleGroup (space, size4)', size4, stepArb('size4', false));
checkGroup('scaleGroup (a function site)', fnSite, stepArb('size3', true));

describe('scaleGroup: every site is emitted through its own domain, factors and step', () => {
  it.each(SIZE3)('control, size3 at %s: one token over the control unit', (step) => {
    expect(control3.emit({ step })).toEqual({ '--x-a': site('control', step, [1.375]) });
  });

  it.each(SIZE3)('three control sites share the one step (%s): each its own factors', (step) => {
    expect(multi3.emit({ step })).toEqual({
      '--x-w': site('control', step, [1.1875]),
      '--x-h': site('control', step, [0.625]),
      '--x-pad': site('control', step, [0.5, 0.875]),
    });
  });

  it.each(SIZE5)('sites of different domains in one group (%s): each reads its own unit, never the other\'s', (step) => {
    const e = space5None.emit({ step });
    expect(e['--x-s']).toBe(site('space', step, [2.5, 3]));
    expect(e['--x-u']).toBe(site('control', step, [1]));
    expect(e['--x-s']).not.toContain('--ai-unit-control');
    expect(e['--x-u']).not.toContain('--ai-unit-space');
  });

  it('the thickness domain reads the thickness unit', () => {
    expect(thick3None.emit({ step: 'lg' })['--x-t']).toBe(site('thickness', 'lg', [4]));
  });

  it.each(SIZE4)('the size4 ladder emits its four steps (%s)', (step) => {
    expect(size4.emit({ step })['--x-l']).toBe(site('space', step, [1]));
  });

  it('the multiplier of a step is the ladder\'s own: the same factor on two steps differs only by the step variable', () => {
    const a = control3.emit({ step: 'sm' })['--x-a'];
    const b = control3.emit({ step: 'lg' })['--x-a'];
    expect(a?.replace('--ai-scale-sm', '--ai-scale-lg')).toBe(b);
  });

  it('none is a bare 0 per token: the token count never changes (S2)', () => {
    const e = space5None.emit({ step: 'none' });
    expect(e['--x-s']).toBe('0 0');
    expect(e['--x-u']).toBe('0');
    expect(thick3None.emit({ step: 'none' })['--x-t']).toBe('0');
  });

  it('a function site is fn(step), and a bare 0 at none (S6)', () => {
    for (const step of SIZE3) expect(fnSite.emit({ step })['--x-f']).toBe(`calc(2 * var(--ai-scale-${step}))`);
    expect(fnSite.emit({ step: 'none' })).toEqual({ '--x-a': '0', '--x-f': '0' });
  });

  it('emit writes exactly the declared sites, for every valid value (closed term)', async () => {
    for (const [g, none, ladder] of [[control3, false, 'size3'], [multi3, false, 'size3'], [thick3None, true, 'size3'], [space5None, true, 'size5'], [size4, false, 'size4'], [fnSite, true, 'size3']] as const) {
      await fc.assert(fc.property(stepArb(ladder, none), (v) => { expect(Object.keys(g.emit(v as never)).sort()).toEqual([...g.vars].sort()); }), groupCfg);
    }
    expect([...multi3.vars].sort()).toEqual(['--x-h', '--x-pad', '--x-w']);
  });
});

describe('scaleGroup: the value, the default and the strict schema', () => {
  it('the default is the defaultStep', () => {
    expect(control3.defaultValue).toEqual({ step: 'md' });
    expect(thick3None.defaultValue).toEqual({ step: 'sm' });
    expect(size4.defaultValue).toEqual({ step: 'lg' });
  });

  it.each([
    ['size3', control3, [...SIZE3]],
    ['size3 + none', thick3None, ['none', ...SIZE3]],
    ['size4', size4, [...SIZE4]],
    ['size5 + none', space5None, ['none', ...SIZE5]],
  ] as const)('%s: the schema accepts exactly the members of the ladder, takes z, and is strict (S5)', (_n, g, members) => {
    const schema = g.schema(z);
    for (const step of members) expect(schema.safeParse({ step }).success, step).toBe(true);
    const outside = ['xs', 'sm', 'md', 'lg', 'xl', 'none', 'hairline', '', 'MD'].filter((s) => !(members as readonly string[]).includes(s));
    for (const step of outside) expect(schema.safeParse({ step }).success, step).toBe(false);
    expect(schema.safeParse({ step: members[0], extra: 1 }).success).toBe(false);
    expect(schema.safeParse({}).success).toBe(false);
    expect(schema.safeParse(members[0]).success).toBe(false);
  });

  it('a value outside the ladder, a stranger or a wrong type normalizes to the default and never throws', () => {
    for (const bad of [undefined, null, 7, 'md', [], { step: 'xs' }, { step: 'xl' }, { step: 'none' }, { step: 3 }, { step: null }, {}]) {
      expect(() => control3.normalize(bad), JSON.stringify(bad)).not.toThrow();
      expect(control3.normalize(bad)).toEqual({ step: 'md' });
    }
    // `none` is a member only where the group opts in
    expect(thick3None.normalize({ step: 'none' })).toEqual({ step: 'none' });
    expect(control3.normalize({ step: 'none' })).toEqual({ step: 'md' });
    // the size4 ladder has no `xs`, and the size3 ladders have no `xl`
    expect(size4.normalize({ step: 'xs' })).toEqual({ step: 'lg' });
    expect(control3.normalize({ step: 'xl' })).toEqual({ step: 'md' });
  });

  it('a stored value that is not a step never reaches an emitted variable', () => {
    for (const bad of ['30rem', '1px; color: red', 'url(x)', '</style><script>']) {
      expect(JSON.stringify(control3.emit(control3.normalize({ step: bad })))).not.toContain(bad);
    }
  });
});

describe('scaleGroup: the axis is step, and a shift walks the chain, with none the lowest position', () => {
  it('the axis is step, never spacing: densityShift does not move it (S3)', () => {
    for (const g of [control3, multi3, thick3None, space5None, size4, fnSite]) expect(g.chain?.axis).toBe('step');
  });

  it.each([
    ['size3', control3, ['sm', 'md', 'lg']],
    ['size3 + none', thick3None, ['none', 'sm', 'md', 'lg']],
    ['size4', size4, ['sm', 'md', 'lg', 'xl']],
    ['size5 + none', space5None, ['none', 'xs', 'sm', 'md', 'lg', 'xl']],
  ] as const)('%s: the chain is the ladder with none the LOWEST position (S4)', (_n, g, order) => {
    expect(g.chain!.size).toBe(order.length);
    expect(Array.from({ length: g.chain!.size }, (_, i) => g.chain!.at(i).step)).toEqual([...order]);
    order.forEach((step, i) => expect(g.chain!.index({ step } as never), step).toBe(i));
  });

  it.each([
    ['size3', control3, ['sm', 'md', 'lg']],
    ['size3 + none', thick3None, ['none', 'sm', 'md', 'lg']],
    ['size5 + none', space5None, ['none', 'xs', 'sm', 'md', 'lg', 'xl']],
  ] as const)('%s: a shift from every position, by every amount, lands clamped on the chain', (_n, g, order) => {
    const slice = defineGroupedSlice({ id: 'scale-group-law', name: 'scale group law', category: 'Containers', groups: { g } });
    for (let i = 0; i < order.length; i++) {
      for (let by = -9; by <= 9; by++) {
        const got = (slice.apply({ g: { step: order[i] } } as never, slice.compile([slice.moves.shift('g', by)])) as { g: { step: string } }).g.step;
        expect(got, `${order[i]} by ${by}`).toBe(order[Math.min(order.length - 1, Math.max(0, i + by))]);
      }
    }
  });

  it('a constant patch replaces the value, and the empty patch writes nothing', () => {
    const slice = defineGroupedSlice({ id: 'scale-group-law', name: 'scale group law', category: 'Containers', groups: { g: control3 } });
    expect(slice.compile([slice.moves.set('g', { step: 'lg' })])).toEqual({ g: setTo({ step: 'lg' }) });
    expect(slice.compile([])).toEqual({});
  });
});

describe('scaleGroup: registration in the scans (Law B, zod injection)', () => {
  const file = path.join(__dirname, '..', 'theme', 'groups', 'scaleGroup.ts');

  it('the group file holds no rem literal: every length is read from the scale (Law B scans theme/**) (S8)', () => {
    const text = fs.readFileSync(file, 'utf8');
    expect(scanRemLiterals(loadTs(), text, 'scaleGroup.ts')).toEqual({});
  });

  it('the group file imports zod only as a type (the runtime slice path takes z by injection)', () => {
    const text = fs.readFileSync(file, 'utf8');
    expect(text).not.toMatch(/^import\s+(?!type\b)[^;]*from\s+['"]zod['"]/m);
  });

  it('the file exists as the module the slices import', () => {
    expect(fs.existsSync(file)).toBe(true);
  });
});
