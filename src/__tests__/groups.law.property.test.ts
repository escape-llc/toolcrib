/**
 * Spike #1307, round 3: one property test per shared group builder, through the generic `checkFoldLaws` harness.
 *
 * A group value is a state `G`; an override of it is a `last` contribution (a value, or `undefined` for none),
 * and a contribution acts by `normalize` (the registry's parse step). The harness laws (identity, associativity,
 * action) then hold exactly when `normalize` is idempotent and the identity on valid values, which is what
 * the two extra laws below state directly:
 *  - normalize is idempotent and lands in the schema, for any input at all;
 *  - schema/normalize agreement: a value the schema accepts is a fixed point of `normalize`, and a value that
 *    is a fixed point of `normalize` is accepted by the schema.
 * Also: `emit` owns exactly the declared variables, for every valid value.
 */
import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { checkFoldLaws } from './testUtils/foldLaws';
import { last, type Domain } from '../theme/fold';
import type { Group } from '../theme/groupedSlice';
import { spacingGroup } from '../theme/groups/spacingGroup';
import { edgeGroup } from '../theme/groups/edgeGroup';
import { shadowGroup } from '../theme/groups/shadowGroup';
import { blurGroup } from '../theme/groups/blurGroup';
import { stepGroup } from '../theme/groups/stepGroup';
import { css } from '../theme/cssKinds';
import { edgeArb, spacingArb, step3Arb } from './testUtils/groupedSliceArbs';

const cfg = { seed: 20261214, numRuns: 300 } as const;
const maybe = <T>(a: fc.Arbitrary<T>): fc.Arbitrary<T | undefined> => fc.option(a, { nil: undefined });
/** Junk that is sometimes nearly valid: random records over the leaf names and tags the groups use. */
const junk = fc.oneof(
  fc.anything(),
  fc.record({ step: fc.oneof(fc.string(), fc.constantFrom('xs', 'sm', 'md', 'lg', 'xl', 'none', 'hairline', 7, null)) }, { requiredKeys: [] }),
  fc.record({ line: fc.oneof(fc.string(), fc.constantFrom('none', 'solid')), width: fc.oneof(fc.string(), fc.constantFrom('xs', 'md', 'hairline', 'none')) }, { requiredKeys: [] }),
);

function checkGroup<G>(name: string, group: Group<G, string, boolean>, arbValid: fc.Arbitrary<unknown>) {
  describe(`group builder: ${name}`, () => {
    const arbG = arbValid as fc.Arbitrary<G>;
    const domain: Domain<G, G | undefined> = {
      monoid: last<G>(),
      root: group.defaultValue,
      act: (s, m) => (m === undefined ? s : group.normalize(m)),
    };
    checkFoldLaws(domain, arbG, maybe(arbG));

    it('normalize is idempotent and lands in the schema, for any input', () => {
      fc.assert(
        fc.property(junk, (x) => {
          const once = group.normalize(x);
          expect(group.normalize(once)).toEqual(once);
          expect(group.schema().safeParse(once).success).toBe(true);
        }),
        cfg,
      );
    });

    it('schema/normalize agreement: accepted values are fixed points, and fixed points are accepted', () => {
      fc.assert(
        fc.property(fc.oneof(arbG, junk), (x) => {
          const accepted = group.schema().safeParse(x).success;
          const fixed = JSON.stringify(group.normalize(x)) === JSON.stringify(x);
          expect(accepted, JSON.stringify(x)).toBe(fixed);
        }),
        cfg,
      );
    });

    it('every valid value is accepted by the schema, and the default is valid', () => {
      fc.assert(fc.property(arbG, (v) => { expect(group.schema().safeParse(v).success).toBe(true); }), cfg);
      expect(group.schema().safeParse(group.defaultValue).success).toBe(true);
    });

    it('emit writes exactly the declared variables, for every valid value', () => {
      fc.assert(
        fc.property(arbG, (v) => {
          expect(Object.keys(group.emit(v)).sort()).toEqual([...group.vars].sort());
        }),
        cfg,
      );
    });
  });
}

checkGroup('spacingGroup (none)', spacingGroup({ sites: { '--x-a': [2.5, 3], '--x-b': [1] }, none: true, defaultStep: 'md' }), spacingArb(true));
checkGroup(
  'spacingGroup (no none, with a function site)',
  spacingGroup({ sites: { '--x-a': [1], '--x-h': (step) => css.length(`calc(2 * var(--ai-scale-${step}))`) }, none: false, defaultStep: 'sm' }),
  spacingArb(false),
);
checkGroup('edgeGroup', edgeGroup({ var: '--x-edge', defaultValue: { line: 'solid', width: 'hairline' } }), edgeArb);
checkGroup('edgeGroup (default no line)', edgeGroup({ var: '--x-edge', defaultValue: { line: 'none' } }), edgeArb);
checkGroup('shadowGroup', shadowGroup({ var: '--x-shadow', layers: [[1.25, 3.125, -0.625, 0.3]] }), step3Arb(true));
checkGroup('blurGroup', blurGroup({ var: '--x-blur', factor: 0.375 }), step3Arb(true));
checkGroup(
  'stepGroup (no none)',
  stepGroup({ var: '--x-step', kind: 'number', ladder: 'size3', none: false, defaultStep: 'md', render: (s) => css.number(`1${s}`) }),
  step3Arb(false),
);

describe('group builders: the shapes the slices rely on', () => {
  it('spacing: none is a bare zero per token, a function site is a bare 0 under none', () => {
    const g = spacingGroup({ sites: { '--x-a': [2.5, 3], '--x-f': () => css.length('9') }, none: true, defaultStep: 'md' });
    expect(g.emit({ step: 'none' })).toEqual({ '--x-a': '0 0', '--x-f': '0' });
  });
  it('edge: a zero-width line is the no-line edge; a width of `none` is not a width', () => {
    const g = edgeGroup({ var: '--x-edge', defaultValue: { line: 'none' } });
    expect(g.emit({ line: 'none' })).toEqual({ '--x-edge': 'none' });
    expect(g.schema().safeParse({ line: 'solid', width: 'none' }).success).toBe(false);
    expect(g.normalize({ line: 'solid', width: 'none' })).toEqual({ line: 'solid', width: 'hairline' });
  });
  it('shadow: none is the bare word none', () => {
    expect(shadowGroup({ var: '--x-s', layers: [[1, 1, 1, 0.3]] }).emit({ step: 'none' })).toEqual({ '--x-s': 'none' });
  });
});
