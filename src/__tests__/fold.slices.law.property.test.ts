/**
 * Spike #1307: a grouped slice's patch monoid IS `product(last per group)`, built here with `fold.ts` and run
 * through the generic harness. The commutation law `emit(apply(s, p)) = emit(s) (+) sparse(p)` is stated as a
 * second action: patches also act on the EMITTED variables (`v -> v (+) sparse(p)`); that action satisfies the
 * same harness laws, and `emit` is the equivariant map between the two actions.
 * Domains: the real Card and DataTable grouped slices.
 */
import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { cardGrouped, type CardSliceState, type CardSlicePatch } from '../components/Card/CardSlice';
import { tableGrouped, type TableSliceGroups } from '../components/DataTable/DataTableSlice';
import type { GroupDefs, GroupedSlice, SlicePatch, SliceState } from '../theme/groupedSlice';
import { last, product, type Domain, type Monoid } from '../theme/fold';
import { checkFoldLaws } from './testUtils/foldLaws';

const cfg = { seed: 20261214, numRuns: 200 } as const;

const size5 = fc.constantFrom('xs' as const, 'sm' as const, 'md' as const, 'lg' as const, 'xl' as const);
const width = fc.constantFrom('none' as const, 'hairline' as const, 'xs' as const, 'sm' as const, 'md' as const, 'lg' as const, 'xl' as const);
const maybe = <T>(a: fc.Arbitrary<T>): fc.Arbitrary<T | undefined> => fc.option(a, { nil: undefined });

const cardArb = {
  spacing: fc.record({ padding: fc.constantFrom('none' as const, 'xs' as const, 'sm' as const, 'md' as const, 'lg' as const, 'xl' as const) }),
  header: fc.oneof(
    fc.constant({ style: 'flush' as const }),
    fc.record({ style: fc.constantFrom('bordered' as const, 'subtle-bg' as const), width }),
  ),
};
const tableArb = {
  density: fc.record({ step: size5 }),
  lines: fc.oneof(
    fc.constant({ style: 'none' as const }),
    fc.record({ style: fc.constantFrom('horizontal' as const, 'grid' as const), width }),
  ),
  stripes: fc.record({ on: fc.boolean() }),
};

interface Case<D extends GroupDefs> {
  name: string;
  slice: GroupedSlice<D>;
  arb: { [K in keyof D]: fc.Arbitrary<unknown> };
}

/** Builds the slice's two domains from the generic pieces and runs everything. */
function checkSlice<D extends GroupDefs>({ name, slice, arb }: Case<D>) {
  type S = SliceState<D>;
  type P = SlicePatch<D>;
  const keys = Object.keys(slice.groups) as (keyof D & string)[];

  const arbState = fc.record(Object.fromEntries(keys.map((k) => [k, arb[k]]))) as unknown as fc.Arbitrary<S>;
  // Every key present, `undefined` meaning "this group is not overridden": the shape `product` produces.
  const arbPatch = fc.record(Object.fromEntries(keys.map((k) => [k, maybe(arb[k])]))) as unknown as fc.Arbitrary<P>;

  // The patch monoid: a product of `Last` monoids, one per group.
  const patchMonoid = product<Record<string, unknown>>(
    Object.fromEntries(keys.map((k) => [k, last<unknown>()])),
  ) as unknown as Monoid<P>;

  /** Patches act on the theme's state. */
  const stateDomain: Domain<S, P> = { monoid: patchMonoid, root: slice.defaultState, act: (s, p) => slice.apply(s, p) };
  /** Patches act on the emitted variables: `v -> v (+) sparse(p)`. */
  type V = ReturnType<typeof slice.emit>;
  const emitDomain: Domain<V, P> = {
    monoid: patchMonoid,
    root: slice.emit(slice.defaultState),
    act: (v, p) => ({ ...v, ...slice.sparse(p) }) as V,
  };
  const arbVars = arbState.map((s) => slice.emit(s));

  describe(`fold.slices (${name}): patch monoid = product(last per group)`, () => {
    describe('acting on state', () => checkFoldLaws(stateDomain, arbState, arbPatch));
    describe('acting on emitted variables', () => checkFoldLaws(emitDomain, arbVars, arbPatch));

    it('the product-of-last monoid agrees with the slice`s own `compose` (modulo absent keys)', () => {
      const strip = (p: P) => Object.fromEntries(Object.entries(p).filter(([, v]) => v !== undefined));
      fc.assert(
        fc.property(arbPatch, arbPatch, (a, b) => {
          expect(strip(patchMonoid.concat(a, b))).toEqual(slice.compose(strip(a) as P, strip(b) as P));
        }),
        cfg,
      );
    });

    it('commutation: emit(apply(s, p)) = emit(s) (+) sparse(p)', () => {
      fc.assert(
        fc.property(arbState, arbPatch, (s, p) => {
          expect(slice.emit(stateDomain.act(s, p))).toEqual(emitDomain.act(slice.emit(s), p));
        }),
        cfg,
      );
    });

    it('commutation holds along a whole path: emit(foldl(act, s, ps)) = foldl(act`, emit(s), ps)', () => {
      fc.assert(
        fc.property(arbState, fc.array(arbPatch, { maxLength: 6 }), (s, ps) => {
          const left = slice.emit(ps.reduce(stateDomain.act, s));
          const right = ps.reduce(emitDomain.act, slice.emit(s));
          expect(left).toEqual(right);
        }),
        cfg,
      );
    });
  });
}

checkSlice<typeof cardGrouped.groups>({ name: 'card', slice: cardGrouped, arb: cardArb });
checkSlice<TableSliceGroups>({ name: 'datatable', slice: tableGrouped, arb: tableArb });

describe('fold.slices: type level', () => {
  it('a patch is a partial state, and a state is a full product', () => {
    const state: CardSliceState = cardGrouped.defaultState;
    const patch: CardSlicePatch = { header: { style: 'flush' } };
    expect(cardGrouped.apply(state, patch).header).toEqual({ style: 'flush' });
    expect(cardGrouped.apply(state, patch).spacing).toEqual(state.spacing);
  });
});
