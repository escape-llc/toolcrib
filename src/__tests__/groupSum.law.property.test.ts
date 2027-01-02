/**
 * LAWS.md T92 (every case of a sum owns the same variables).
 * Spike #1307, trouble spot 2: coupled fields are a coproduct of products, `Sigma(tag) prod(fields of the case)`.
 * `sumGroup` builds one from cases that are records of shared groups. Laws, over a synthetic sum (a spacing, an
 * edge and a constant per case, strings as tags) and over the real Drawer header (a boolean tag):
 *  - normalize is per fiber (the tag picks the case; each field of that case is normalized by its own group);
 *  - the schema is a discriminated union on the tag;
 *  - the variable set is the union over the fibers, and every case emits the same set, so switching cases never
 *    leaves a stale variable (a type error and a build error when a case disagrees).
 */
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { z } from 'zod';
import { sumGroup, leafGroup, type SumValue } from '../theme/groups/sumGroup';
import { constGroup } from '../theme/groups/constGroup';
import { spacingGroup } from '../theme/groups/spacingGroup';
import { edgeGroup } from '../theme/groups/edgeGroup';
import { css } from '../theme/cssKinds';
import type { Group } from '../theme/groupedSlice';
import { drawerGrouped, type DrawerHeader } from '../components/Overlay/DrawerSlice';
import { GROUP_ARBS, edgeArb, spacingArb } from './testUtils/groupedSliceArbs';
import { checkGroup, groupCfg } from './testUtils/groupLaws';

// A sum of two fibers that own the same three variables.
const gapA = spacingGroup({ sites: { '--s-gap': [1, 2] }, none: true, defaultStep: 'none' });
const gapB = spacingGroup({ sites: { '--s-gap': [3] }, none: false, defaultStep: 'lg' });
const line = edgeGroup({ var: '--s-line', defaultValue: { line: 'solid', width: 'hairline' } });
const mode = sumGroup({
  tag: 'mode',
  defaultTag: 'a',
  cases: [
    { tag: 'a', fields: { gap: gapA, line, k: constGroup({ '--s-k': css.length('0') }) } },
    { tag: 'b', fields: { gap: gapB, line, k: constGroup({ '--s-k': css.length('9px') }) } },
  ],
});

type Mode = SumValue<'mode', typeof mode.cases>;
export const modeA: Mode = { mode: 'a', gap: { step: 'none' }, line: { line: 'none' } };
export const modeB: Mode = { mode: 'b', gap: { step: 'xl' }, line: { line: 'none' } };
// @ts-expect-error `none` is not a legal gap in case b
export const badB: Mode = { mode: 'b', gap: { step: 'none' }, line: { line: 'none' } };
// @ts-expect-error a unit field (the constant) is not part of the value
export const withUnit: Mode = { mode: 'a', gap: { step: 'md' }, line: { line: 'none' }, k: {} };

// The agreement law, as a type error: case b forgets '--s-line'.
// (Wrapped, never called: the builder also throws at runtime, which the last describe checks.)
export const disagreeing = () =>
  sumGroup({
    tag: 'mode',
    defaultTag: 'a',
    // @ts-expect-error a case omits variables the sum owns
    cases: [
      { tag: 'a', fields: { gap: gapA, line } },
      { tag: 'b', fields: { gap: gapB } },
    ],
  });

const modeArb = fc.oneof(
  fc.record({ mode: fc.constant('a'), gap: spacingArb(true), line: edgeArb }),
  fc.record({ mode: fc.constant('b'), gap: spacingArb(false), line: edgeArb }),
);
const modeJunk = fc.oneof(
  fc.record({ mode: fc.constantFrom('a', 'b', 'c', 1, null), gap: fc.anything(), line: fc.anything() }, { requiredKeys: [] }),
  fc.record({ mode: fc.constantFrom('a', 'b'), gap: spacingArb(true), line: edgeArb, extra: fc.anything() }),
);

const header = drawerGrouped.groups.header;
const headerArb = GROUP_ARBS.drawer.header;
const headerJunk = fc.record({ detached: fc.constantFrom(true, false, 'true', 0, null), margin: fc.oneof(fc.string(), fc.constantFrom('none', 'md', 'xl'), fc.anything()), radius: fc.anything() }, { requiredKeys: [] });

checkGroup('sumGroup (spacing, edge, constant per case)', mode as Group<Mode, string>, modeArb, modeJunk);
checkGroup('sumGroup: the Drawer header', header as Group<DrawerHeader, string>, headerArb, headerJunk);
checkGroup('leafGroup (spacing as a bare step)', leafGroup(gapA, 'step'), fc.constantFrom('xs', 'sm', 'md', 'lg', 'xl', 'none'));

describe('sumGroup: normalize is per fiber', () => {
  it('a valid tag keeps the tag and normalizes each field of that case by its own group; extra and foreign fields are dropped', async () => {
    await fc.assert(
      fc.property(fc.constantFrom('a', 'b'), fc.anything(), fc.anything(), (t, gap, lineInput) => {
        const c = mode.cases.find((x) => x.tag === t)!;
        const got = mode.normalize({ mode: t, gap, line: lineInput, k: 'foreign' }) as Record<string, unknown>;
        expect(got).toEqual({ mode: t, gap: c.fields.gap.normalize(gap), line: c.fields.line.normalize(lineInput) });
      }),
      groupCfg,
    );
  });

  it('the same field means a different thing in each fiber: `none` is a gap in a, and is the default in b', () => {
    expect(mode.normalize({ mode: 'a', gap: { step: 'none' } })).toMatchObject({ gap: { step: 'none' } });
    expect(mode.normalize({ mode: 'b', gap: { step: 'none' } })).toMatchObject({ gap: { step: 'lg' } });
  });

  it('an unknown or missing tag is the default value, whole', async () => {
    await fc.assert(
      fc.property(fc.oneof(fc.string().filter((s) => s !== 'a' && s !== 'b'), fc.integer(), fc.constant(null), fc.constant(undefined)), fc.anything(), (t, rest) => {
        expect(mode.normalize({ mode: t, gap: rest })).toEqual(mode.defaultValue);
      }),
      groupCfg,
    );
    expect(mode.normalize(7)).toEqual(mode.defaultValue);
    expect(header.normalize({ detached: 'yes' })).toEqual({ detached: false, margin: 'none' });
  });
});

describe('sumGroup: the schema is a discriminated union', () => {
  it('it is a zod discriminatedUnion on the tag, one strict object per case', () => {
    const def = (mode.schema(z) as unknown as { _zod: { def: { type: string; discriminator: string; options: unknown[] } } })._zod.def;
    expect(def.type).toBe('union');
    expect(def.discriminator).toBe('mode');
    expect(def.options).toHaveLength(2);
    const h = (header.schema(z) as unknown as { _zod: { def: { discriminator: string } } })._zod.def;
    expect(h.discriminator).toBe('detached');
  });

  it('a field of one fiber is rejected in the other; a unit field is not accepted', () => {
    expect(mode.schema(z).safeParse({ mode: 'b', gap: { step: 'none' }, line: { line: 'none' } }).success).toBe(false);
    expect(mode.schema(z).safeParse({ mode: 'a', gap: { step: 'none' }, line: { line: 'none' } }).success).toBe(true);
    expect(mode.schema(z).safeParse({ mode: 'a', gap: { step: 'md' }, line: { line: 'none' }, k: {} }).success).toBe(false);
    expect(header.schema(z).safeParse({ detached: true, margin: 'none' }).success).toBe(false);
    expect(header.schema(z).safeParse({ detached: false, margin: 'none' }).success).toBe(true);
  });
});

describe('sumGroup: the variable set is the union over the fibers, the same in every case', () => {
  const sets = (g: { cases: readonly { fields: Record<string, Group<any, string, boolean>> }[] }) => g.cases.map((c) => Object.values(c.fields).flatMap((f) => [...f.vars]).sort());

  it('every case owns the same variables as the sum', () => {
    for (const s of sets(mode)) expect(s).toEqual([...mode.vars].sort());
    for (const s of sets(header)) expect(s).toEqual([...header.vars].sort());
    expect([...mode.vars].sort()).toEqual(['--s-gap', '--s-k', '--s-line']);
  });

  it('switching cases never leaves a stale variable: emit(a) and emit(b) have the same keys, for any two values', async () => {
    await fc.assert(
      fc.property(modeArb, modeArb, (a, b) => {
        const ea = mode.emit(a as Mode);
        const eb = mode.emit(b as Mode);
        expect(Object.keys(ea).sort()).toEqual(Object.keys(eb).sort());
        // overriding a with b leaves nothing of a behind: b's emission covers a's every variable
        expect(Object.keys({ ...ea, ...eb }).sort()).toEqual(Object.keys(eb).sort());
      }),
      groupCfg,
    );
    await fc.assert(
      fc.property(headerArb, headerArb, (a, b) => {
        expect(Object.keys(header.emit(a as DrawerHeader)).sort()).toEqual(Object.keys(header.emit(b as DrawerHeader)).sort());
      }),
      groupCfg,
    );
  });

  it('the constant of a case is what the case writes (the fibers differ in value, not in variable)', () => {
    expect(mode.emit({ mode: 'a', gap: { step: 'md' }, line: { line: 'none' } })['--s-k']).toBe('0');
    expect(mode.emit({ mode: 'b', gap: { step: 'md' }, line: { line: 'none' } })['--s-k']).toBe('9px');
  });

  it('a builder given cases that disagree throws (a caller that cast past the types)', () => {
    expect(() =>
      sumGroup({
        tag: 'mode',
        defaultTag: 'a' as never,
        cases: [
          { tag: 'a', fields: { gap: gapA, line } },
          { tag: 'b', fields: { gap: gapB } },
        ] as never,
      }),
    ).toThrow(/different variables/);
    expect(() => sumGroup({ tag: 'mode', defaultTag: 'zzz' as never, cases: [{ tag: 'a', fields: { gap: gapA } }] })).toThrow(/default tag/);
  });
});

describe('the Drawer header is a sum over `detached`', () => {
  const vars = (h: DrawerHeader) => header.emit(h) as Record<string, string>;

  it('the radius follows the case and the margin factors follow the case', () => {
    expect(vars({ detached: true, margin: 'md' })['--ai-drawer-header-border-radius']).toBe('var(--ai-radius-md)');
    expect(vars({ detached: false, margin: 'md' })['--ai-drawer-header-border-radius']).toBe('0');
    expect(vars({ detached: false, margin: 'none' })['--ai-drawer-header-margin'].split(' ')).toEqual(['0', '0', '0', '0']);
  });

  it('the default is the non-detached header with no margin, and a detached header never carries none', () => {
    expect(header.defaultValue).toEqual({ detached: false, margin: 'none' });
    expect(header.normalize({ detached: true, margin: 'none' })).toEqual({ detached: true, margin: 'md' });
  });

  it('a value is exactly the tag and the margin (the constant radius is not in it)', async () => {
    await fc.assert(
      fc.property(headerArb, (h) => {
        expect(Object.keys(header.normalize(h)).sort()).toEqual(['detached', 'margin']);
      }),
      groupCfg,
    );
  });
});

describe('leafGroup is an isomorphism', () => {
  it('it agrees with the wrapped group through the field, in normalize and emit', async () => {
    const leaf = leafGroup(gapA, 'step');
    await fc.assert(
      fc.property(fc.anything(), (x) => {
        expect(leaf.normalize(x)).toBe(gapA.normalize({ step: x }).step);
        expect(leaf.emit(leaf.normalize(x))).toEqual(gapA.emit({ step: leaf.normalize(x) }));
      }),
      groupCfg,
    );
    expect(leaf.defaultValue).toBe('none');
    expect(leaf.vars).toEqual(gapA.vars);
  });
});
