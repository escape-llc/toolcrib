/**
 * Arbitraries of group and slice patches (spike #1307): the identity, constants over a group's valid values, and,
 * for a chain group, clamped shifts with wild bounds (reversed, infinite, far outside the chain) so the tests
 * exercise normalizing, not only the happy shapes.
 */
import fc from 'fast-check';
import type { GroupDefs, GroupedSlice, SlicePatch } from '../../theme/groupedSlice';

const bound = fc.oneof(fc.integer({ min: -8, max: 8 }), fc.constantFrom(-Infinity, Infinity));
export const shiftArb: fc.Arbitrary<unknown> = fc.record({ kind: fc.constant('shift'), by: fc.integer({ min: -8, max: 8 }), lo: bound, hi: bound });
export const idArb: fc.Arbitrary<unknown> = fc.constant({ kind: 'id' });

/** A raw (not yet canonical) patch of one group. */
export const groupPatchArb = (valueArb: fc.Arbitrary<unknown>, isChain: boolean): fc.Arbitrary<unknown> =>
  fc.oneof(idArb, valueArb.map((value) => ({ kind: 'const', value })), ...(isChain ? [shiftArb] : []));

/** A raw patch of a slice: any subset of the groups, each a raw group patch. */
export function rawSlicePatchArb<D extends GroupDefs>(slice: GroupedSlice<D>, arbs: Record<string, fc.Arbitrary<unknown>>): fc.Arbitrary<SlicePatch<D>> {
  const shape = Object.fromEntries(Object.keys(slice.groups).map((k) => [k, groupPatchArb(arbs[k], slice.groups[k].chain !== undefined)]));
  return fc.record(shape, { requiredKeys: [] }) as unknown as fc.Arbitrary<SlicePatch<D>>;
}

/** A canonical patch of a slice (what `compose` and `normalizePatch` return). */
export function slicePatchArb<D extends GroupDefs>(slice: GroupedSlice<D>, arbs: Record<string, fc.Arbitrary<unknown>>): fc.Arbitrary<SlicePatch<D>> {
  return rawSlicePatchArb(slice, arbs).map((p) => slice.compose(p));
}
