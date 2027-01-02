/**
 * LAWS.md T97 (a mapped step is a monotone map of its chain).
 * Spike #1307, trouble spot 4: an off-ladder value (DataTable's row height) is a monotone map from the step chain,
 * `mapStep(stepGroup, f)`. Laws: `f` is order-preserving along `xs < sm < md < lg < xl` (evaluated, at any scale);
 * `normalize` commutes with the map (the emitted value is `f` of the NORMALIZED step, for any input); the map is a
 * conservative extension of the group it maps (its own variables are emitted unchanged, the carrier is the same).
 */
import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import * as fc from 'fast-check';
import { mapStep } from '../theme/groups/mapStep';
import { spacingGroup } from '../theme/groups/spacingGroup';
import { css } from '../theme/cssKinds';
import { setTo } from '../theme/patchAlgebra';
import { SIZE5_STEPS, scaleVariables, type Size5 } from '../theme/scale';
import { tableGrouped, rowHeightAt } from '../components/DataTable/DataTableSlice';
import { evalCss } from './testUtils/cssCalc';
import { spacingArb } from './testUtils/groupedSliceArbs';
import { checkGroup, groupCfg } from './testUtils/groupLaws';

const density = tableGrouped.groups.density;
const base = spacingGroup({
  sites: { '--ai-table-cell-padding': [0.75, 1.5], '--ai-table-header-padding': [1, 2] },
  none: false,
  defaultStep: 'md',
});
const scaleArb = fc.double({ min: 0.25, max: 4, noNaN: true });
const eval1 = (css: string, scale: number) => evalCss(css, scaleVariables(scale));

/** `f` is order-preserving: it never decreases along the chain (`strict`: it increases). */
function orderPreserving(f: (s: Size5) => string, scale: number, strict: boolean): boolean {
  const ys = SIZE5_STEPS.map((s) => eval1(f(s), scale));
  return ys.every((y, i) => i === 0 || (strict ? y > ys[i - 1] : y >= ys[i - 1]));
}

checkGroup('mapStep (DataTable density)', density, spacingArb(false));

describe('mapStep: f is order-preserving', () => {
  it('the DataTable row height strictly increases along the chain, at any scale', async () => {
    await fc.assert(fc.property(scaleArb, (scale) => { expect(orderPreserving(rowHeightAt, scale, true)).toBe(true); }), groupCfg);
  });

  it('md at scale 1 is the 2.75rem it always was', () => {
    expect(eval1(rowHeightAt('md'), 1)).toBeCloseTo(2.75, 12);
  });

  it('an affine map with a non-negative slope is order-preserving, one with a negative slope is not (the property discriminates)', async () => {
    const affine = (b: number, s: number) => (step: Size5) => css.length(`calc(${b} + ${s} * var(--ai-scale-${step}))`);
    await fc.assert(
      fc.property(fc.double({ min: 0, max: 10, noNaN: true }), fc.double({ min: 0, max: 10, noNaN: true }), scaleArb, (b, s, scale) => {
        expect(orderPreserving(affine(b, s), scale, false)).toBe(true);
      }),
      groupCfg,
    );
    expect(orderPreserving(affine(5, -1), 1, false)).toBe(false);
  });
});

describe('mapStep: normalize commutes with the map', () => {
  const f = (step: Size5) => css.length(`calc(2 * var(--ai-scale-${step}))`);
  const mapped = mapStep(base, { var: '--x-row', kind: 'length', f });
  const junk = fc.oneof(fc.anything(), fc.record({ step: fc.oneof(fc.string(), fc.constantFrom('xs', 'md', 'xl', 'none', 'hairline', 3, null)) }, { requiredKeys: [] }));

  it('emitting a normalized value writes f of the normalized step, for any input', async () => {
    await fc.assert(
      fc.property(junk, (x) => {
        const n = mapped.normalize(x);
        expect(n).toEqual(base.normalize(x));
        expect(mapped.emit(n)['--x-row']).toBe(f(base.normalize(x).step));
      }),
      groupCfg,
    );
  });

  it('the row height follows the normalized step in DataTable too: a bad step is the default density', async () => {
    await fc.assert(
      fc.property(junk, (x) => {
        const n = density.normalize(x);
        expect(density.emit(n)['--ai-table-row-height']).toBe(rowHeightAt(n.step));
      }),
      groupCfg,
    );
  });

  it('the map is a conservative extension: the group\'s own variables are emitted unchanged, the carrier and schema are shared', async () => {
    await fc.assert(
      fc.property(spacingArb(false), (v) => {
        const { ['--x-row']: _row, ...rest } = mapped.emit(v as { step: Size5 });
        expect(rest).toEqual(base.emit(v as { step: Size5 }));
      }),
      groupCfg,
    );
    expect(mapped.vars).toEqual([...base.vars, '--x-row']);
    expect(mapped.defaultValue).toEqual(base.defaultValue);
    expect(mapped.schema(z).safeParse({ step: 'lg' }).success).toBe(base.schema(z).safeParse({ step: 'lg' }).success);
  });
});

describe('the row height is one step with its siblings', () => {
  it('a density override moves cell padding, header padding and row height together, never the row height alone', async () => {
    await fc.assert(
      fc.property(spacingArb(false), spacingArb(false), (a, b) => {
        const ea = tableGrouped.emit(tableGrouped.apply(tableGrouped.defaultState, { density: setTo(a as { step: Size5 }) }));
        const eb = tableGrouped.emit(tableGrouped.apply(tableGrouped.defaultState, { density: setTo(b as { step: Size5 }) }));
        const same = (a as { step: string }).step === (b as { step: string }).step;
        for (const v of ['--ai-table-cell-padding', '--ai-table-header-padding', '--ai-table-row-height'] as const) {
          expect(ea[v] === eb[v], v).toBe(same);
        }
      }),
      groupCfg,
    );
  });
});
