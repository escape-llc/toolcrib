/**
 * The generic law harness for one group (spike #1307), shared by every group-builder property test.
 *
 * A group value is a state `G`; an override of it is a `last` contribution (a value, or `undefined` for none),
 * and a contribution acts by `normalize` (the registry's parse step). The harness laws (identity, associativity,
 * action) then hold exactly when `normalize` is idempotent and the identity on valid values, which is what
 * the extra laws below state directly:
 *  - normalize is idempotent and lands in the schema, for any input at all;
 *  - schema/normalize agreement: a value the schema accepts is a fixed point of `normalize`, and a value that
 *    is a fixed point of `normalize` is accepted by the schema.
 * Also: `emit` owns exactly the declared variables, for every valid value.
 */
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { z } from 'zod';
import { checkFoldLaws } from './foldLaws';
import { last, type Domain } from '../../theme/fold';
import type { Group } from '../../theme/groupedSlice';

export const groupCfg = { seed: 20261214, numRuns: 300 } as const;
const maybe = <T>(a: fc.Arbitrary<T>): fc.Arbitrary<T | undefined> => fc.option(a, { nil: undefined });

/** Junk that is sometimes nearly valid: random records over the leaf names and tags the groups use. */
export const junk: fc.Arbitrary<unknown> = fc.oneof(
  fc.anything(),
  fc.record({ step: fc.oneof(fc.string(), fc.constantFrom('xs', 'sm', 'md', 'lg', 'xl', 'none', 'hairline', 7, null)) }, { requiredKeys: [] }),
  fc.record({ line: fc.oneof(fc.string(), fc.constantFrom('none', 'solid')), width: fc.oneof(fc.string(), fc.constantFrom('xs', 'md', 'hairline', 'none')) }, { requiredKeys: [] }),
);

export function checkGroup<G>(name: string, group: Group<G, string, boolean>, arbValid: fc.Arbitrary<unknown>, extraJunk: fc.Arbitrary<unknown> = junk) {
  describe(`group builder: ${name}`, () => {
    const arbG = arbValid as fc.Arbitrary<G>;
    const anyJunk = fc.oneof(junk, extraJunk);
    const domain: Domain<G, G | undefined> = {
      monoid: last<G>(),
      root: group.defaultValue,
      act: (s, m) => (m === undefined ? s : group.normalize(m)),
    };
    checkFoldLaws(domain, arbG, maybe(arbG));

    it('normalize is idempotent and lands in the schema, for any input', async () => {
      await fc.assert(
        fc.property(anyJunk, (x) => {
          const once = group.normalize(x);
          expect(group.normalize(once)).toEqual(once);
          expect(group.schema(z).safeParse(once).success).toBe(true);
        }),
        groupCfg,
      );
    });

    it('schema/normalize agreement: accepted values are fixed points, and fixed points are accepted', async () => {
      await fc.assert(
        fc.property(fc.oneof(arbG, anyJunk), (x) => {
          const accepted = group.schema(z).safeParse(x).success;
          const fixed = JSON.stringify(group.normalize(x)) === JSON.stringify(x);
          expect(accepted, JSON.stringify(x)).toBe(fixed);
        }),
        groupCfg,
      );
    });

    it('every valid value is accepted by the schema, and the default is valid', async () => {
      await fc.assert(fc.property(arbG, (v) => { expect(group.schema(z).safeParse(v).success).toBe(true); }), groupCfg);
      expect(group.schema(z).safeParse(group.defaultValue).success).toBe(true);
    });

    it('emit writes exactly the declared variables, for every valid value', async () => {
      await fc.assert(
        fc.property(arbG, (v) => {
          expect(Object.keys(group.emit(v)).sort()).toEqual([...group.vars].sort());
        }),
        groupCfg,
      );
    });
  });
}
