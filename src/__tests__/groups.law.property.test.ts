/**
 * Spike #1307, round 3: one property test per shared group builder, through the generic harness in
 * `testUtils/groupLaws.ts` (identity, associativity and action of `normalize` as a `last` contribution;
 * normalize idempotent and in the schema; schema/normalize agreement; `emit` owns exactly the declared variables).
 */
import { describe, it, expect } from 'vitest';
import { spacingGroup } from '../theme/groups/spacingGroup';
import { edgeGroup } from '../theme/groups/edgeGroup';
import { shadowGroup } from '../theme/groups/shadowGroup';
import { blurGroup } from '../theme/groups/blurGroup';
import { stepGroup } from '../theme/groups/stepGroup';
import { css } from '../theme/cssKinds';
import { edgeArb, spacingArb, step3Arb } from './testUtils/groupedSliceArbs';
import { checkGroup } from './testUtils/groupLaws';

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
  stepGroup({ var: '--x-step', kind: 'ratio', ladder: 'size3', none: false, defaultStep: 'md', render: (s) => css.ratio(`1${s}`) }),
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
