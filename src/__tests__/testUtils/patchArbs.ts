/**
 * Arbitraries of group and slice patches (spike #1307): the identity, constants over a group's valid values, and,
 * for a chain group, clamped shifts with wild bounds (reversed, infinite, far outside the chain) so the tests
 * exercise normalizing, not only the happy shapes.
 */
import * as fc from 'fast-check';
import type { Group, GroupDefs, GroupedSlice, SlicePatch } from '../../theme/groupedSlice';
import { isUnitGroup } from '../../theme/groups/constGroup';

const bound = fc.oneof(fc.integer({ min: -8, max: 8 }), fc.constantFrom(-Infinity, Infinity));
export const shiftArb: fc.Arbitrary<unknown> = fc.record({ kind: fc.constant('shift'), by: fc.integer({ min: -8, max: 8 }), lo: bound, hi: bound });
export const idArb: fc.Arbitrary<unknown> = fc.constant({ kind: 'id' });

/** A raw (not yet canonical) patch of one group. */
export const groupPatchArb = (valueArb: fc.Arbitrary<unknown>, isChain: boolean): fc.Arbitrary<unknown> =>
  fc.oneof(idArb, valueArb.map((value) => ({ kind: 'const', value })), ...(isChain ? [shiftArb] : []));

/** A raw fiberwise patch of a sum group: any subset of the fibers, each any subset of its valued fields, each a raw field patch. */
export function rawFiberPatchArb(group: Group<any, string, boolean>): fc.Arbitrary<unknown> {
  const cases = (group as unknown as { cases: readonly { tag: string | boolean; fields: Record<string, Group<any, string, boolean>> }[] }).cases;
  const fibers = Object.fromEntries(
    cases.map((c) => {
      const valued = Object.entries(c.fields).filter(([, g]) => !isUnitGroup(g));
      const fieldValue = (g: Group<any, string, boolean>): fc.Arbitrary<unknown> =>
        g.chain ? fc.integer({ min: 0, max: g.chain.size - 1 }).map((i) => g.chain!.at(i)) : fc.constant(g.defaultValue);
      return [String(c.tag), fc.record(Object.fromEntries(valued.map(([name, g]) => [name, groupPatchArb(fieldValue(g), g.chain !== undefined)])), { requiredKeys: [] })];
    }),
  );
  return fc.record({ kind: fc.constant('fiber'), fibers: fc.record(fibers, { requiredKeys: [] }) });
}

/** A raw patch of a slice: any subset of the groups, each a raw group patch. */
export function rawSlicePatchArb<D extends GroupDefs>(slice: GroupedSlice<D>, arbs: Record<string, fc.Arbitrary<unknown>>): fc.Arbitrary<SlicePatch<D>> {
  const shape = Object.fromEntries(
    Object.keys(slice.groups).map((k) => {
      const g = slice.groups[k];
      return [k, g.patches ? fc.oneof(groupPatchArb(arbs[k], false), rawFiberPatchArb(g)) : groupPatchArb(arbs[k], g.chain !== undefined)];
    }),
  );
  return fc.record(shape, { requiredKeys: [] }) as unknown as fc.Arbitrary<SlicePatch<D>>;
}

/** A canonical patch of a slice (what `compose` and `normalizePatch` return). */
export function slicePatchArb<D extends GroupDefs>(slice: GroupedSlice<D>, arbs: Record<string, fc.Arbitrary<unknown>>): fc.Arbitrary<SlicePatch<D>> {
  return rawSlicePatchArb(slice, arbs).map((p) => slice.compose(p));
}
