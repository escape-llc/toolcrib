/**
 * LAWS.md T90 (patch monoid and action: associativity, identity, `then(p, q)` is `p` then `q`) and T91 (a clamped shift
 * composes in closed form).
 * Spike #1307: the patch algebra of one group. A patch is an endomorphism of the group's value: the identity, a
 * constant, or (a chain group only) a clamped shift `x -> min(hi, max(lo, x + by))` on the chain positions.
 * `last` is `{ id } U { const }`; the shift is the new element, and the family is closed under composition:
 *
 *   clamp(clamp(x + a1, l1, u1) + a2, l2, u2) = clamp(x + a1 + a2, clamp(l1 + a2, l2, u2), clamp(u1 + a2, l2, u2))
 *
 * Laws, on canonical forms (`canon` gives one representation per function):
 *  - `then` is associative, `id` is its identity, a constant on the right absorbs;
 *  - the action law `act(act(g, p), q) = act(g, then(p, q))`;
 *  - `canon` is idempotent and preserves the function;
 *  - the schema of a slice accepts x if and only if `normalizePatch(x) = x`.
 */
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { composeShift, deepEqual, evalShift, keep, patchOps, setTo, shift, stepChain, type ChainPatch, type ShiftPatch } from '../theme/patchAlgebra';
import { defineKindedGroup, type GroupDefs, type GroupedSlice, type SlicePatch } from '../theme/groupedSlice';
import { cardGrouped, type CardSlicePatch } from '../components/Card/CardSlice';
import { tableGrouped } from '../components/DataTable/DataTableSlice';
import { modalGrouped } from '../components/Overlay/ModalSlice';
import { drawerGrouped } from '../components/Overlay/DrawerSlice';
import { GROUP_ARBS } from './testUtils/groupedSliceArbs';
import { rawSlicePatchArb } from './testUtils/patchArbs';
import { z } from 'zod';

const cfg = { seed: 20261214, numRuns: 400 } as const;

// ---- the closed form on unbounded integers ----------------------------------------------------------------------
const small = fc.integer({ min: -12, max: 12 });
const rawShift: fc.Arbitrary<ShiftPatch> = fc
  .tuple(small, small, small)
  .map(([by, a, b]) => ({ kind: 'shift', by, lo: Math.min(a, b), hi: Math.max(a, b) }));

describe('clamped shifts are closed under composition (closed form)', () => {
  it('composeShift(f, g) is the pointwise composition g . f, for every integer x', async () => {
    await fc.assert(fc.property(rawShift, rawShift, small, (f, g, x) => {
      const h = composeShift(f, g);
      expect(evalShift(h, x)).toBe(evalShift(g, evalShift(f, x)));
    }), cfg);
  });

  it('the result is again a clamped shift with lo <= hi, and its shift is the sum', async () => {
    await fc.assert(fc.property(rawShift, rawShift, (f, g) => {
      const h = composeShift(f, g);
      expect(h.kind).toBe('shift');
      expect(h.lo).toBeLessThanOrEqual(h.hi);
      expect(h.by).toBe(f.by + g.by);
    }), cfg);
  });

  it('composeShift is associative', async () => {
    await fc.assert(fc.property(rawShift, rawShift, rawShift, (f, g, h) => {
      expect(composeShift(composeShift(f, g), h)).toEqual(composeShift(f, composeShift(g, h)));
    }), cfg);
  });
});

// ---- the patch algebra of a chain group, over chains of several sizes -------------------------------------------
interface Step { step: string }
const letters = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
function chainGroup(n: number) {
  const order = letters.slice(0, n);
  const chain = stepChain(order, 'step');
  const group = defineKindedGroup(
    {
      vars: { '--x': 'other' },
      defaultValue: { step: order[0] } as Step,
      emit: (v: Step) => ({ '--x': v.step as never }),
      normalize: (input): Step => ({ step: typeof input === 'object' && input !== null && order.includes((input as Step).step) ? (input as Step).step : order[0] }),
      schema: () => z.strictObject({ step: z.enum(order as [string, ...string[]]) }) as unknown as z.ZodType<Step>,
    },
    chain,
  );
  return { order, group, ops: patchOps<Step>(group), values: order.map((step) => ({ step })) };
}

describe.each([2, 3, 4, 6, 8])('patch algebra of a chain group of %i positions', (n) => {
  const { group, ops, values } = chainGroup(n);
  const valueArb = fc.constantFrom(...values);
  const rawPatch: fc.Arbitrary<ChainPatch<Step>> = fc.oneof(
    fc.constant(keep),
    valueArb.map((v) => setTo(v)),
    fc.tuple(fc.integer({ min: -10, max: 10 }), fc.oneof(fc.integer({ min: -10, max: 10 }), fc.constantFrom(-Infinity, Infinity)), fc.oneof(fc.integer({ min: -10, max: 10 }), fc.constantFrom(-Infinity, Infinity)))
      .map(([by, lo, hi]) => shift(by, lo, hi)),
  );
  // Canonical patches: the elements of the monoid.
  const patch = rawPatch.map((p) => ops.canon(p));
  const act = (g: Step, p: ChainPatch<Step>) => ops.act(g, p);

  it('identity: then(id, p) = p = then(p, id)', async () => {
    await fc.assert(fc.property(patch, (p) => {
      expect(ops.then(keep, p)).toEqual(p);
      expect(ops.then(p, keep)).toEqual(p);
    }), cfg);
  });

  it('associativity: then(then(p, q), r) = then(p, then(q, r)), structurally (one canonical form per function)', async () => {
    await fc.assert(fc.property(patch, patch, patch, (p, q, r) => {
      expect(ops.then(ops.then(p, q), r)).toEqual(ops.then(p, ops.then(q, r)));
    }), cfg);
  });

  it('action law: act(act(g, p), q) = act(g, then(p, q)), and act(g, id) = g', async () => {
    await fc.assert(fc.property(valueArb, patch, patch, (g, p, q) => {
      expect(act(act(g, p), q)).toEqual(act(g, ops.then(p, q)));
      expect(act(g, keep)).toEqual(g);
    }), cfg);
  });

  it('a constant on the right absorbs; a constant on the left is evaluated through a shift', async () => {
    await fc.assert(fc.property(patch, valueArb, (p, c) => {
      expect(ops.then(p, setTo(c))).toEqual(setTo(c));
    }), cfg);
    await fc.assert(fc.property(valueArb, rawPatch, (c, s) => {
      expect(ops.then(setTo(c), s)).toEqual(setTo(act(c, s)));
    }), cfg);
  });

  it('canon is idempotent and preserves the function it denotes, on every chain value', async () => {
    await fc.assert(fc.property(rawPatch, (p) => {
      const c = ops.canon(p);
      expect(ops.canon(c)).toEqual(c);
      for (const g of values) expect(act(g, c)).toEqual(act(g, p));
    }), cfg);
  });

  it('canon normal forms: a shift of 0 over the full range is id, a flat shift is a constant', () => {
    expect(ops.canon(shift(0))).toEqual(keep);
    expect(ops.canon(shift(0, 0, n - 1))).toEqual(keep);
    expect(ops.canon(shift(0, -50, 50))).toEqual(keep);
    expect(ops.canon(shift(n + 3))).toEqual(setTo(values[n - 1]));
    expect(ops.canon(shift(-n - 3))).toEqual(setTo(values[0]));
    expect(ops.canon(shift(1, 2, 2))).toEqual(setTo(values[Math.min(2, n - 1)]));
    // reversed bounds mean the upper bound
    expect(ops.canon(shift(0, 5, 0))).toEqual(setTo(values[0]));
  });

  it('a shift is clamped to the chain: shifting the top up or the bottom down is a no-op', () => {
    expect(act(values[n - 1], shift(1))).toEqual(values[n - 1]);
    expect(act(values[0], shift(-1))).toEqual(values[0]);
    expect(act(values[0], shift(1))).toEqual(values[1]);
  });

  it('clamping happens at every step, not only at the end: up by many then down by one lands one below the top', () => {
    const p = ops.then(shift(n + 5), shift(-1));
    expect(act(values[0], p)).toEqual(values[n - 2]);
    expect(act(values[0], shift(n + 5))).toEqual(values[n - 1]);
  });

  it('parse: never throws, is the identity on canonical forms, and yields canonical forms for anything', async () => {
    await fc.assert(fc.property(patch, (p) => { expect(ops.parse(p)).toEqual(p); }), cfg);
    await fc.assert(fc.property(fc.anything(), (x) => {
      const p = ops.parse(x);
      expect(ops.canon(p)).toEqual(p);
    }), cfg);
  });

  it('schema accepts exactly the canonical non-identity forms', async () => {
    const schema = ops.schema(z);
    await fc.assert(fc.property(rawPatch, (p) => {
      const accepted = schema.safeParse(p).success;
      const canonical = p.kind !== 'id' && deepEqual(ops.canon(p), p) && !(p.kind === 'shift' && (!Number.isFinite(p.lo) || !Number.isFinite(p.hi)));
      expect(accepted, JSON.stringify(p)).toBe(canonical);
    }), cfg);
    expect(group.chain?.size).toBe(n);
  });
});

// ---- a chain with an adjoined fixed point: the value is 1 + C, shifts act on C and fix the point ---------------------
describe.each([3, 4, 6])('patch algebra of 1 + C, the point `a` plus a chain C of %i positions', (n) => {
  const order = letters.slice(0, n);
  const chain = stepChain(order, 'step', true);
  const group = defineKindedGroup(
    {
      vars: { '--x': 'other' },
      defaultValue: { step: order[0] } as Step,
      emit: (v: Step) => ({ '--x': v.step as never }),
      normalize: (input): Step => ({ step: typeof input === 'object' && input !== null && order.includes((input as Step).step) ? (input as Step).step : order[0] }),
      schema: () => z.strictObject({ step: z.enum(order as [string, ...string[]]) }) as unknown as z.ZodType<Step>,
    },
    chain,
  );
  const ops = patchOps<Step>(group);
  const values = order.map((step) => ({ step }));
  const point = values[0];
  const inC = values.slice(1);
  const valueArb = fc.constantFrom(...values);
  const bnd = fc.oneof(fc.integer({ min: -10, max: 10 }), fc.constantFrom(-Infinity, Infinity));
  const rawPatch: fc.Arbitrary<ChainPatch<Step>> = fc.oneof(
    fc.constant(keep),
    valueArb.map((v) => setTo(v)),
    fc.tuple(fc.integer({ min: -10, max: 10 }), bnd, bnd).map(([by, lo, hi]) => shift(by, lo, hi)),
  );
  const patch = rawPatch.map((p) => ops.canon(p));
  const shiftOnly = fc.tuple(fc.integer({ min: -10, max: 10 }), bnd, bnd).map(([by, lo, hi]) => shift(by, lo, hi));

  it('the point is fixed by every shift, and C is closed under shifts (a shift never lands on the point)', async () => {
    await fc.assert(fc.property(shiftOnly, (s) => {
      expect(ops.act(point, s)).toEqual(point);
      expect(ops.act(point, ops.canon(s))).toEqual(point);
      for (const v of inC) expect(ops.act(v, s)).not.toEqual(point);
    }), cfg);
  });

  it('a shift is clamped inside C: down from the bottom of C stops there, never at the point', () => {
    expect(ops.act(inC[0], shift(-1))).toEqual(inC[0]);
    expect(ops.act(inC[0], shift(-99))).toEqual(inC[0]);
    expect(ops.act(inC[0], shift(1))).toEqual(values[2]);
    expect(ops.act(values[n - 1], shift(99))).toEqual(values[n - 1]);
  });

  it('set-to-point stays a valid constant, and a constant is not undone by a shift only on C', () => {
    expect(ops.act(values[n - 1], setTo(point))).toEqual(point);
    expect(ops.then(setTo(point), shift(3))).toEqual(setTo(point));
    expect(ops.then(setTo(inC[0]), shift(1))).toEqual(setTo(values[2]));
    expect(ops.schema(z).safeParse(setTo(point)).success).toBe(true);
  });

  it('composition matches the closed form on C: then(p, q) acts as q . p on every value of 1 + C', async () => {
    await fc.assert(fc.property(shiftOnly, shiftOnly, (p, q) => {
      for (const v of values) expect(ops.act(v, ops.then(p, q))).toEqual(ops.act(ops.act(v, p), q));
    }), cfg);
  });

  it('identity, associativity, the action law and canon (idempotent, function-preserving) hold over 1 + C', async () => {
    await fc.assert(fc.property(patch, patch, patch, valueArb, rawPatch, (p, q, r, g, raw) => {
      expect(ops.then(keep, p)).toEqual(p);
      expect(ops.then(p, keep)).toEqual(p);
      expect(ops.then(ops.then(p, q), r)).toEqual(ops.then(p, ops.then(q, r)));
      expect(ops.act(ops.act(g, p), q)).toEqual(ops.act(g, ops.then(p, q)));
      const c = ops.canon(raw);
      expect(ops.canon(c)).toEqual(c);
      expect(ops.act(g, c)).toEqual(ops.act(g, raw));
    }), cfg);
  });

  it('the schema accepts exactly the canonical non-identity patches', async () => {
    const schema = ops.schema(z);
    await fc.assert(fc.property(rawPatch, (p) => {
      const canonical = p.kind !== 'id' && deepEqual(ops.canon(p), p) && !(p.kind === 'shift' && (!Number.isFinite(p.lo) || !Number.isFinite(p.hi)));
      expect(schema.safeParse(p).success, JSON.stringify(p)).toBe(canonical);
    }), cfg);
  });
});

describe('a group with no order has only the identity and constants', () => {
  const g = cardGrouped.groups.headerPaint;
  const ops = patchOps(g as never);
  it('a shift on it is refused (parse throws; the type forbids it, untrusted input is refused, never obeyed or repaired)', () => {
    expect(() => ops.parse({ kind: 'shift', by: 1, lo: 0, hi: 3 })).toThrow();
    expect(ops.parse({ kind: 'const', value: { paint: 'tone' } })).toEqual(setTo({ paint: 'tone' }));
  });
});

describe('type level: only chain groups may carry a shift', () => {
  it('a shift is accepted on spacing (a chain group) and refused on a group with no order', () => {
    const ok: CardSlicePatch = { spacing: shift(1) };
    // @ts-expect-error headerPaint is not a chain group: it takes the identity or a constant only
    const bad: CardSlicePatch = { headerPaint: shift(1) };
    // @ts-expect-error headerEdge is not a chain group either
    const bad2: CardSlicePatch = { headerEdge: shift(-1) };
    void [ok, bad, bad2];
    expect(cardGrouped.groups.spacing.chain).toBeDefined();
    expect(cardGrouped.groups.headerPaint.chain).toBeUndefined();
  });

  it('the shift move exists for chain groups only', () => {
    cardGrouped.moves.shift('spacing', 1);
    // @ts-expect-error headerPaint is not a chain group
    cardGrouped.moves.shift('headerPaint', 1);
    expect(true).toBe(true);
  });
});

// ---- the strict schema accepts x iff normalize(x) = x -----------------------------------------------------------
const SLICES = [
  { name: 'card', slice: cardGrouped, arb: GROUP_ARBS.card },
  { name: 'table', slice: tableGrouped, arb: GROUP_ARBS.table },
  { name: 'modal', slice: modalGrouped, arb: GROUP_ARBS.modal },
  { name: 'drawer', slice: drawerGrouped, arb: GROUP_ARBS.drawer },
] as const;

describe.each(SLICES)('persistence schema of $name: accepts x if and only if normalize(x) = x', ({ slice, arb }) => {
  const schema = () => slice.theme.patchSchema!(z);
  // Raw patches (identity groups, non-canonical shifts, infinite bounds), canonical ones, and junk.
  const raw = rawSlicePatchArb(slice as unknown as GroupedSlice<GroupDefs>, arb as Record<string, fc.Arbitrary<unknown>>);
  const canonical = raw.map((p) => (slice as unknown as GroupedSlice<GroupDefs>).compose(p));
  const junkValues = fc.record(Object.fromEntries(Object.keys(slice.groups).map((k) => [k, fc.oneof(arb[k].map((value) => ({ kind: 'const', value })), fc.anything())])), { requiredKeys: [] });
  const any = fc.oneof(raw, canonical, junkValues, fc.anything());

  it('the property, over raw, canonical and junk inputs', async () => {
    await fc.assert(fc.property(any, (x) => {
      const accepted = schema().safeParse(x).success;
      const normal = deepEqual(slice.normalizePatch(x), x);
      expect(accepted, JSON.stringify(x)).toBe(normal);
    }), { ...cfg, numRuns: 600 });
  });

  it('every canonical patch is accepted (a persisted relative override is representable) and survives JSON', async () => {
    await fc.assert(fc.property(canonical, (p) => {
      expect(schema().safeParse(p).success).toBe(true);
      const back = JSON.parse(JSON.stringify(p));
      expect(back).toEqual(p);
      expect(schema().safeParse(back).success).toBe(true);
    }), cfg);
  });

  it('a relative patch stays relative: persisted, it applies to whatever state it lands on', () => {
    const spacingKey = slice.theme.spacingGroups?.[0];
    if (spacingKey === undefined) return;
    const persisted = JSON.parse(JSON.stringify(slice.normalizePatch({ [spacingKey]: shift(1) })));
    expect(schema().safeParse(persisted).success).toBe(true);
    expect(persisted[spacingKey].kind).toBe('shift');
  });

  it('the old flat shape is rejected', () => {
    expect(schema().safeParse({ padding: 'md' }).success).toBe(false);
    const first = Object.keys(slice.groups)[0];
    expect(schema().safeParse({ [first]: slice.defaultState[first as keyof typeof slice.defaultState] }).success).toBe(false);
  });
});

// A slice patch accepts raw input exactly as the schema accepts its normal form.
describe('slice patches', () => {
  it('compose returns canonical patches, and normalizePatch is idempotent', async () => {
    await fc.assert(fc.property(rawSlicePatchArb(cardGrouped, GROUP_ARBS.card), rawSlicePatchArb(cardGrouped, GROUP_ARBS.card), (p, q) => {
      const c: SlicePatch<typeof cardGrouped.groups> = cardGrouped.compose(p, q);
      expect(cardGrouped.compose(c)).toEqual(c);
      expect(cardGrouped.normalizePatch(c)).toEqual(c);
      expect(Object.values(c).every((g) => (g as { kind: string }).kind !== 'id')).toBe(true);
    }), cfg);
  });
});
