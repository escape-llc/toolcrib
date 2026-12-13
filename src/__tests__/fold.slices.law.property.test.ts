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
import { modalGrouped, type ModalSliceGroups } from '../components/Overlay/ModalSlice';
import { drawerGrouped, type DrawerSliceGroups } from '../components/Overlay/DrawerSlice';
import { globalThemeSliceRegistry } from '../theme/slice';
import { ensureThemeSlicesRegistered } from '../theme/registerThemeSlices';
import { GROUP_ARBS } from './testUtils/groupedSliceArbs';
import type { GroupDefs, GroupedSlice, SlicePatch, SliceState } from '../theme/groupedSlice';
import { last, product, type Domain, type Monoid } from '../theme/fold';
import { checkFoldLaws } from './testUtils/foldLaws';

const cfg = { seed: 20261214, numRuns: 200 } as const;

const maybe = <T>(a: fc.Arbitrary<T>): fc.Arbitrary<T | undefined> => fc.option(a, { nil: undefined });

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

checkSlice<typeof cardGrouped.groups>({ name: 'card', slice: cardGrouped, arb: GROUP_ARBS.card as never });
checkSlice<TableSliceGroups>({ name: 'datatable', slice: tableGrouped, arb: GROUP_ARBS.table as never });
checkSlice<ModalSliceGroups>({ name: 'modal', slice: modalGrouped, arb: GROUP_ARBS.modal as never });
checkSlice<DrawerSliceGroups>({ name: 'drawer', slice: drawerGrouped, arb: GROUP_ARBS.drawer as never });

describe('fold.slices: type level', () => {
  it('a patch is a partial state, and a state is a full product', () => {
    const state: CardSliceState = cardGrouped.defaultState;
    const patch: CardSlicePatch = { headerEdge: { line: 'none' } };
    expect(cardGrouped.apply(state, patch).headerEdge).toEqual({ line: 'none' });
    expect(cardGrouped.apply(state, patch).spacing).toEqual(state.spacing);
  });
});

// Generic over the registry, no per-slice code: every slice that registers as grouped has a state that is a
// product of `last` monoids, one factor per group, and the action the app uses (`setSliceState`: parse the
// patch, then replace the named groups) is that product's action on the state.
describe('fold.slices (registry): every grouped slice is a product of last monoids', () => {
  ensureThemeSlicesRegistered();
  const groupedSlices = globalThemeSliceRegistry.getAll().filter((s) => s.normalizePatch !== undefined);

  it('there is at least one, and each has a valid-value arbitrary for every group', () => {
    expect(groupedSlices.length).toBeGreaterThanOrEqual(4);
    for (const s of groupedSlices) expect(Object.keys(GROUP_ARBS[s.id] ?? {}).sort(), s.id).toEqual(Object.keys(s.defaultState as object).sort());
  });

  describe.each(groupedSlices.map((s) => [s.id, s] as const))('%s', (_id, s) => {
    type S = Record<string, unknown>;
    const keys = Object.keys(s.defaultState as object);
    const arb = GROUP_ARBS[s.id];
    const arbState = fc.record(Object.fromEntries(keys.map((k) => [k, arb[k]]))) as fc.Arbitrary<S>;
    const arbPatch = fc.record(Object.fromEntries(keys.map((k) => [k, maybe(arb[k])]))) as fc.Arbitrary<S>;
    const patchMonoid = product<S>(Object.fromEntries(keys.map((k) => [k, last<unknown>()])) as never);
    const domain: Domain<S, S> = {
      monoid: patchMonoid,
      root: s.defaultState as S,
      act: (st, p) => ({ ...st, ...(s.normalizePatch!(p as never) as S) }),
    };
    checkFoldLaws(domain, arbState, arbPatch);

    it('the product has one factor per group, and the identity patch is the empty product', () => {
      expect(Object.keys(patchMonoid.empty).sort()).toEqual([...keys].sort());
      expect(Object.values(patchMonoid.empty).every((v) => v === undefined)).toBe(true);
    });
  });
});
