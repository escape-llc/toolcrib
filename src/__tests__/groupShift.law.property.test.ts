/**
 * Step 1b of #1308 (issue body, "The model", Patches; step 1 ruling "a shift anywhere else is not an element of that
 * group's patch monoid"). A shift is defined only on chains, on `1 + C`, and fiberwise on a sum's chain fields. On any
 * other group (`edgeGroup`, `constGroup`, `roleFillGroup`, and a sum with no chain field) it is:
 *  (a) a type error, in a slice patch and as a move;
 *  (b) rejected by the strict patch schema, and never silently the identity by the patch algebra or the slice;
 *  (c) on a chain, accepted, and it obeys the clamped closed form from the issue body:
 *        clamp(clamp(x + a1, l1, u1) + a2, l2, u2) = clamp(x + a1 + a2, c(l1 + a2), c(u1 + a2)),  c = clamp to [l2, u2].
 * Laws: LAWS.md T91 (a shift exists only on chains, on `1 + C` and on a sum's chain field; any other group refuses it);
 * the law is also the issue body's "Patches" list. Existing coverage of the chain algebra: `patchAlgebra.law.property.test.ts`.
 *
 * Where each expected value comes from: (a) the issue body's list of where a shift is defined; (b) the same list,
 * plus the rule "the strict schema accepts x iff normalize(x) = x" (Values, Normal form); (c) the closed form above,
 * written out here from the issue body (not read from `composeShift`).
 *
 * API choices (the contract says "not the identity" and "type error", not how the runtime refuses):
 *  - `ops.act`, `ops.then`, `ops.canon` of a shift on a non-chain group THROW;
 *  - `slice.compose` and `slice.apply` with a shift on a non-chain group THROW;
 *  - the parse boundary (`ops.parse`, `slice.normalizePatch`) THROWS on a shift on such a group (arbiter ruling 2 of the
 *    step 1b review: refusal is a failure or a throw, never `id` and never a silent drop); junk that is not a shift is
 *    still repaired. A shift on a sum's chain field still parses.
 */
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { z } from 'zod';
import { defineGroupedSlice, defineKindedGroup, type SlicePatch } from '../theme/groupedSlice';
import { constGroup } from '../theme/groups/constGroup';
import { edgeGroup } from '../theme/groups/edgeGroup';
import { roleFillGroup } from '../theme/groups/surfaceRoleGroup';
import { sumGroup, leafGroup } from '../theme/groups/sumGroup';
import { css } from '../theme/cssKinds';
import { keep, patchOps, setTo, shift, stepChain, type PatchedGroup } from '../theme/patchAlgebra';

const cfg = { seed: 20261215, numRuns: 300 } as const;

// ---- fixtures: one chain group and one of each group that has no chain ----------------------------------------------
interface Step { step: string }
const letters = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
function chainGroup(n: number) {
  const order = letters.slice(0, n);
  return defineKindedGroup(
    {
      vars: { '--s-chain': 'other' },
      defaultValue: { step: order[0] } as Step,
      emit: (v: Step) => ({ '--s-chain': css.other(v.step) }),
      normalize: (input): Step => ({ step: typeof input === 'object' && input !== null && order.includes((input as Step).step) ? (input as Step).step : order[0] }),
      schema: () => z.strictObject({ step: z.enum(order as [string, ...string[]]) }) as unknown as z.ZodType<Step>,
    },
    stepChain(order, 'step'),
  );
}

const edge = edgeGroup({ var: '--s-edge', defaultValue: { line: 'none' } });
const konst = constGroup({ '--s-const': css.length('1px') });
const fill = roleFillGroup({ var: '--s-fill', field: 'paint', options: { none: 'none', tone: 'container' }, defaultOption: 'none' });
// A sum with no chain field in any fiber: a bare shift is not defined on a sum either.
const sum = sumGroup({ tag: 't', cases: [{ tag: 'a', fields: { x: constGroup({ '--s-sum': css.length('1px') }) } }], defaultTag: 'a' });

const slice = defineGroupedSlice({ id: 'shift-law', name: 'shift law', category: 'Containers', groups: { chain: chainGroup(4), edge, konst, fill, sum } });
type Groups = typeof slice.groups;
type P = SlicePatch<Groups>;

// ---- (a) type level -----------------------------------------------------------------------------------------------
describe('(a) type level: a shift exists on chain groups only', () => {
  it('compiles on the chain, and is a type error on edge, constant, role-fill and a chain-less sum', () => {
    const ok: P = { chain: shift(1) };
    // @ts-expect-error an edge is not a chain: identity or constant only
    const onEdge: P = { edge: shift(1) };
    // @ts-expect-error a constant group is not a chain
    const onConst: P = { konst: shift(1) };
    // @ts-expect-error a role fill is not a chain
    const onFill: P = { fill: shift(1) };
    // @ts-expect-error a sum is never shifted bare
    const onSum: P = { sum: shift(1) };
    void [ok, onEdge, onConst, onFill, onSum];
    expect(slice.groups.chain.chain).toBeDefined();
  });

  it('the shift move exists for chain groups only', () => {
    slice.moves.shift('chain', 1);
    // @ts-expect-error an edge is not a chain
    slice.moves.shift('edge', 1);
    // @ts-expect-error a constant group is not a chain
    slice.moves.shift('konst', 1);
    // @ts-expect-error a role fill is not a chain
    slice.moves.shift('fill', 1);
    // @ts-expect-error a sum with no chain field has nothing to shift
    slice.moves.shift('sum', 1);
    expect(true).toBe(true);
  });
});

// ---- (b) runtime --------------------------------------------------------------------------------------------------
/** A shift as persisted JSON, in canonical-looking form (finite bounds, lo <= hi): the strongest candidate for slipping through. */
const jsonShift = fc.tuple(fc.integer({ min: -8, max: 8 }), fc.integer({ min: 0, max: 5 }), fc.integer({ min: 0, max: 5 })).map(([by, a, b]) => ({ kind: 'shift', by, lo: Math.min(a, b), hi: Math.max(a, b) }));

const NON_CHAIN = ['edge', 'konst', 'fill', 'sum'] as const;

describe.each(NON_CHAIN)('(b) %s: a shift is not in its patch monoid', (key) => {
  const schema = () => slice.theme.patchSchema!(z);

  it('the strict slice schema rejects a shift on it', async () => {
    await fc.assert(
      fc.property(jsonShift, (s) => {
        const x = { [key]: s };
        expect(schema().safeParse(x).success, JSON.stringify(x)).toBe(false);
      }),
      cfg,
    );
  });

  it('the slice parse boundary refuses a shift: normalizePatch throws, it neither drops it nor returns the identity', async () => {
    await fc.assert(
      fc.property(jsonShift, (s) => {
        expect(() => slice.normalizePatch({ [key]: s })).toThrow();
      }),
      cfg,
    );
    // control: junk that is not a shift is still repaired, never thrown on
    expect(() => slice.normalizePatch({ [key]: 'junk' })).not.toThrow();
  });

  it('the slice does not turn a shift into the identity: composing or applying it throws', async () => {
    await fc.assert(
      fc.property(jsonShift, (s) => {
        const p = { [key]: s } as unknown as P;
        expect(() => slice.compose(p)).toThrow();
        expect(() => slice.apply(slice.defaultState, p)).toThrow();
      }),
      cfg,
    );
  });

  it('control: the same key still takes the identity, and (unless it is a unit) a constant of its own value: the rejection is about the shift', () => {
    expect(slice.compose({ [key]: keep } as unknown as P)).toEqual({});
    // A constant group is the unit type: every patch of it is the identity, so it has no constant to accept.
    if (key === 'konst') return;
    const g = slice.groups[key];
    expect(schema().safeParse({ [key]: setTo(g.defaultValue) }).success).toBe(true);
    expect(slice.compose({ [key]: setTo(g.defaultValue) } as unknown as P)).toEqual({ [key]: setTo(g.defaultValue) });
  });
});

describe.each([
  ['edge', edge],
  ['constant', konst],
  ['role fill', fill],
] as const)('(b) the patch algebra of %s', (_name, group) => {
  const ops = patchOps(group as unknown as PatchedGroup<unknown>);

  it('its patch schema rejects a shift', async () => {
    await fc.assert(fc.property(jsonShift, (s) => { expect(ops.schema(z).safeParse(s).success).toBe(false); }), cfg);
  });

  it('the parse boundary refuses a shift: parse throws, it neither returns the identity nor drops it (step 1b ruling 2)', async () => {
    await fc.assert(fc.property(jsonShift, (s) => { expect(() => ops.parse(s)).toThrow(); }), cfg);
    // control: the identity and a malformed non-shift still parse (total on junk that is not a shift)
    expect(ops.parse({ kind: 'id' })).toEqual(keep);
    expect(() => ops.parse(undefined)).not.toThrow();
  });

  it('act, then and canon do not turn a shift into the identity: they throw', async () => {
    await fc.assert(
      fc.property(jsonShift, (s) => {
        const sh = s as never;
        expect(() => ops.act(group.defaultValue, sh)).toThrow();
        expect(() => ops.then(keep as never, sh)).toThrow();
        expect(() => ops.then(sh, keep as never)).toThrow();
        expect(() => ops.canon(sh)).toThrow();
      }),
      cfg,
    );
  });
});

// ---- a shift on a sum's chain field still parses (fiberwise) --------------------------------------------------------------
describe('(b) a shift on a sum chain field still parses', () => {
  const field = leafGroup(chainGroup(4), 'step');
  const sumSlice = defineGroupedSlice({
    id: 'shift-sum-chain',
    name: 'sum chain',
    category: 'Containers',
    groups: { s: sumGroup({ tag: 't', cases: [{ tag: 'a', fields: { x: field } }, { tag: 'b', fields: { x: field } }], defaultTag: 'a' }) },
  });

  it('the fiberwise shift move compiles to a patch the strict schema accepts and normalizePatch keeps', () => {
    const compiled = sumSlice.compile([sumSlice.moves.shift('s', 1, 'x')]);
    const persisted = JSON.parse(JSON.stringify(compiled));
    expect(Object.keys(persisted)).toEqual(['s']);
    expect(sumSlice.theme.patchSchema!(z).safeParse(persisted).success).toBe(true);
    expect(sumSlice.normalizePatch(persisted)).toEqual(persisted);
  });
});

// ---- (c) a shift on a chain: accepted, and the clamped closed form -------------------------------------------------
describe.each([2, 3, 4, 6, 8])('(c) a shift on a chain of %i positions obeys the clamped closed form', (n) => {
  const group = chainGroup(n);
  const ops = patchOps<Step>(group);
  const chainSlice = defineGroupedSlice({ id: `shift-chain-${n}`, name: 'chain', category: 'Containers', groups: { chain: group, edge } });
  const positions = letters.slice(0, n).map((step) => ({ step }));
  const idx = (v: Step) => letters.indexOf(v.step);
  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
  /** A shift whose bounds already lie inside the chain, so the closed form needs no extra clamp to `0 .. n-1`. */
  const inChain = fc.tuple(fc.integer({ min: -10, max: 10 }), fc.integer({ min: 0, max: n - 1 }), fc.integer({ min: 0, max: n - 1 })).map(([by, a, b]) => ({ by, lo: Math.min(a, b), hi: Math.max(a, b) }));

  it('one shift: the position goes to clamp(x + a, l, u), through the group algebra and through the slice', async () => {
    await fc.assert(
      fc.property(inChain, fc.integer({ min: 0, max: n - 1 }), (s, x) => {
        const p = shift(s.by, s.lo, s.hi);
        const expected = clamp(x + s.by, s.lo, s.hi);
        expect(idx(ops.act(positions[x], p))).toBe(expected);
        expect(idx(chainSlice.apply({ chain: positions[x], edge: { line: 'none' } }, { chain: p }).chain)).toBe(expected);
      }),
      cfg,
    );
  });

  it('two shifts: the composite is clamp(x + a1 + a2, c(l1 + a2), c(u1 + a2)), and `then` acts as that composite', async () => {
    await fc.assert(
      fc.property(inChain, inChain, fc.integer({ min: 0, max: n - 1 }), (f, g, x) => {
        const c = (v: number) => clamp(v, g.lo, g.hi);
        const closed = clamp(x + f.by + g.by, c(f.lo + g.by), c(f.hi + g.by));
        const p = shift(f.by, f.lo, f.hi);
        const q = shift(g.by, g.lo, g.hi);
        expect(idx(ops.act(ops.act(positions[x], p), q))).toBe(closed);
        expect(idx(ops.act(positions[x], ops.then(p, q)))).toBe(closed);
      }),
      cfg,
    );
  });

  it('the persisted form of a shift is accepted by the strict slice schema and is its own normal form', async () => {
    await fc.assert(
      fc.property(inChain, (s) => {
        const canonical = chainSlice.compose({ chain: shift(s.by, s.lo, s.hi) });
        const roundTrip = JSON.parse(JSON.stringify(canonical));
        expect(chainSlice.theme.patchSchema!(z).safeParse(roundTrip).success, JSON.stringify(roundTrip)).toBe(true);
        expect(chainSlice.normalizePatch(roundTrip)).toEqual(roundTrip);
      }),
      cfg,
    );
  });

  it('the non-chain neighbour of the chain in the same slice still refuses a shift', () => {
    expect(() => chainSlice.compose({ edge: shift(1, 0, 3) } as unknown as SlicePatch<typeof chainSlice.groups>)).toThrow();
  });
});
