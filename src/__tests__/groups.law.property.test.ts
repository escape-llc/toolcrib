/**
 * LAWS.md T88 (each variable has one owner; `emit` owns exactly the declared variables) and T89 (normalize is total and
 * idempotent, schema/normalize agree).
 * Spike #1307, round 3: one property test per shared group builder, through the generic harness in
 * `testUtils/groupLaws.ts` (identity, associativity and action of `normalize` as a `last` contribution;
 * normalize idempotent and in the schema; schema/normalize agreement; `emit` owns exactly the declared variables).
 */
import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import * as fc from 'fast-check';
import { spacingGroup } from '../theme/groups/spacingGroup';
import { choiceGroup } from '../theme/groups/choiceGroup';
import { defineGroupedSlice } from '../theme/groupedSlice';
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

// #1308 step 5: the Size3 ladder of `spacingGroup`, its `{ factors, noneAs }` site, and `choiceGroup`.
const size3 = <N extends boolean>(none: N) => spacingGroup({ sites: { '--x-a': [1, 2] }, none, ladder: 'size3', defaultStep: 'md' });
checkGroup('spacingGroup (size3, none)', size3(true), step3Arb(true));
checkGroup('spacingGroup (size3, no none)', size3(false), step3Arb(false));
checkGroup(
  'spacingGroup (size3, a noneAs site)',
  spacingGroup({ sites: { '--x-a': [1], '--x-w': { factors: [32], noneAs: 'md' } }, none: true, ladder: 'size3', defaultStep: 'sm' }),
  step3Arb(true),
);

const CHOICES = ['a', 'b', 'c'] as const;
const choice = choiceGroup({
  field: 'mode',
  vars: { '--x-one': 'length', '--x-two': 'length' },
  options: CHOICES,
  defaultOption: 'b',
  emit: (o) => ({ '--x-one': css.length(`one-${o}`), '--x-two': css.length(`two-${o}`) }),
});
checkGroup(
  'choiceGroup',
  choice,
  fc.record({ mode: fc.constantFrom(...CHOICES) }),
  fc.record({ mode: fc.oneof(fc.string(), fc.constantFrom(...CHOICES, 'B', '')), extra: fc.boolean() }, { requiredKeys: [] }),
);

describe('spacingGroup: a size3 ladder never reaches xs or xl (V1)', () => {
  it.each([true, false])('none=%s: every chain position, and every shift from every value, stays on the ladder', (none) => {
    const g = size3(none);
    const ladder = none ? ['none', 'sm', 'md', 'lg'] : ['sm', 'md', 'lg'];
    expect(g.chain.axis).toBe('spacing');
    expect(g.chain.size).toBe(ladder.length);
    expect(Array.from({ length: g.chain.size }, (_, i) => g.chain.at(i).step)).toEqual(ladder);
    ladder.forEach((step, i) => expect(g.chain.index({ step } as never)).toBe(i));

    const slice = defineGroupedSlice({ id: 'x', name: 'x', category: 'Containers', groups: { g } });
    for (const step of ladder) {
      for (let by = -7; by <= 7; by++) {
        const state = { g: { step } } as never;
        const got = (slice.apply(state, slice.compile([slice.moves.shift('g', by)])) as { g: { step: string } }).g.step;
        const at = step === 'none' ? 'none' : ['sm', 'md', 'lg'][Math.min(2, Math.max(0, ['sm', 'md', 'lg'].indexOf(step) + by))];
        expect(got, `${step} shifted by ${by}`).toBe(at);
      }
    }
  });

  it.each(['xs', 'xl'])('%s is not a value: the schema rejects it and normalize returns the default', (step) => {
    expect(size3(true).schema(z).safeParse({ step }).success).toBe(false);
    expect(size3(true).normalize({ step })).toEqual({ step: 'md' });
  });
});

describe('spacingGroup: a `{ factors, noneAs }` site is never zero (the sidebar-width rule)', () => {
  const width = (step: string) => `calc(var(--ai-unit-space) * var(--ai-scale) * var(--ai-scale-${step}) * 32)`;
  it.each(['md', 'lg'] as const)('noneAs %s: at none it renders that step, while the other sites are a bare zero', (noneAs) => {
    const g = spacingGroup({ sites: { '--x-p': [1, 2], '--x-w': { factors: [32], noneAs } }, none: true, defaultStep: 'sm' });
    expect(g.emit({ step: 'none' })).toEqual({ '--x-p': '0 0', '--x-w': width(noneAs) });
    for (const step of ['xs', 'sm', 'md', 'lg', 'xl'] as const) expect(g.emit({ step })['--x-w'], step).toBe(width(step));
  });
});

describe('choiceGroup: one named option in one field', () => {
  it('each option writes its own value to every owned variable', () => {
    for (const o of CHOICES) expect(choice.emit({ mode: o })).toEqual({ '--x-one': `one-${o}`, '--x-two': `two-${o}` });
  });
  it('anything that is not a listed option normalizes to the default', () => {
    expect(choice.defaultValue).toEqual({ mode: 'b' });
    for (const bad of [undefined, null, 'a', {}, { mode: 'B' }, { mode: 7 }, { other: 'a' }]) {
      expect(choice.normalize(bad), JSON.stringify(bad)).toEqual({ mode: 'b' });
    }
  });
  it('has no order, so it is not a chain group', () => {
    expect(choice.chain).toBeUndefined();
  });
});

describe('group builders: the shapes the slices rely on', () => {
  it('spacing: none is a bare zero per token, a function site is a bare 0 under none', () => {
    const g = spacingGroup({ sites: { '--x-a': [2.5, 3], '--x-f': () => css.length('9') }, none: true, defaultStep: 'md' });
    expect(g.emit({ step: 'none' })).toEqual({ '--x-a': '0 0', '--x-f': '0' });
  });
  it('edge: a zero-width line is the no-line edge; a width of `none` is not a width', () => {
    const g = edgeGroup({ var: '--x-edge', defaultValue: { line: 'none' } });
    expect(g.emit({ line: 'none' })).toEqual({ '--x-edge': 'none' });
    expect(g.schema(z).safeParse({ line: 'solid', width: 'none' }).success).toBe(false);
    expect(g.normalize({ line: 'solid', width: 'none' })).toEqual({ line: 'solid', width: 'hairline' });
  });
  it('shadow: none is the bare word none', () => {
    expect(shadowGroup({ var: '--x-s', layers: [[1, 1, 1, 0.3]] }).emit({ step: 'none' })).toEqual({ '--x-s': 'none' });
  });
});
