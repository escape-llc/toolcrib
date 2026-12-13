/**
 * Valid-value arbitraries for the groups of every grouped slice (#1307).
 *
 * A group is a sum or a record whose string leaves are closed enums, so an arbitrary derived from the
 * default state (a random string per string leaf) is not a valid group value. The snapshot property
 * tests use these for the slices that have them and derive the rest from `defaultState`. The schema
 * law test asserts every registered grouped slice has an entry, so a new grouped slice cannot be
 * skipped silently.
 */
import fc from 'fast-check';

const SIZE5 = ['xs', 'sm', 'md', 'lg', 'xl'] as const;
const border = fc.constantFrom(...SIZE5, 'none', 'hairline');

export const GROUP_ARBS: Record<string, Record<string, fc.Arbitrary<unknown>>> = {
  card: {
    spacing: fc.record({ padding: fc.constantFrom(...SIZE5, 'none') }),
    header: fc.oneof(fc.constant({ style: 'flush' }), fc.record({ style: fc.constantFrom('bordered', 'subtle-bg'), width: border })),
  },
  table: {
    density: fc.record({ step: fc.constantFrom(...SIZE5) }),
    lines: fc.oneof(fc.constant({ style: 'none' }), fc.record({ style: fc.constantFrom('horizontal', 'grid'), width: border })),
    stripes: fc.record({ on: fc.boolean() }),
  },
};
