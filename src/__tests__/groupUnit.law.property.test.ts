/**
 * Spike #1307, trouble spot 1: constants and variable-less groups are the terminal object. A `constGroup`
 * has the unit as its value type, so: `normalize` is the constant map to the one value, `emit` is a constant, the
 * patch monoid on it is trivial, and there is no editor control. Drawer's motion tokens are one.
 */
import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import * as fc from 'fast-check';
import { constGroup, unitGroup, isUnitGroup, editableGroupNames, UNIT } from '../theme/groups/constGroup';
import { defineGroupedSlice } from '../theme/groupedSlice';
import { stepGroup } from '../theme/groups/stepGroup';
import { css } from '../theme/cssKinds';
import { setTo } from '../theme/patchAlgebra';
import { drawerGrouped } from '../components/Overlay/DrawerSlice';
import { checkGroup, groupCfg } from './testUtils/groupLaws';
import { step3Arb } from './testUtils/groupedSliceArbs';

const values = { '--x-duration': css.other('var(--ai-duration-normal, 250ms)'), '--x-easing': css.other('ease') };
const motion = constGroup(values);

checkGroup('constGroup', motion, fc.constant({}));
checkGroup('unitGroup (no variable)', unitGroup(), fc.constant({}));

describe('the unit group is terminal', () => {
  it('normalize is the one map from anything: every input goes to the same single value', async () => {
    await fc.assert(
      fc.property(fc.anything(), fc.anything(), (x, y) => {
        expect(motion.normalize(x)).toBe(UNIT);
        expect(motion.normalize(x)).toBe(motion.normalize(y));
      }),
      groupCfg,
    );
  });

  it('emit is constant, and writes exactly the declared values', async () => {
    await fc.assert(
      fc.property(fc.anything(), (x) => {
        expect(motion.emit(x as never)).toEqual(values);
      }),
      groupCfg,
    );
    expect(motion.vars).toEqual(['--x-duration', '--x-easing']);
    expect(unitGroup().vars).toEqual([]);
    expect(unitGroup().emit(UNIT)).toEqual({});
  });

  it('its schema has exactly one inhabitant: the empty record', () => {
    expect(motion.schema(z).safeParse({}).success).toBe(true);
    for (const bad of [{ a: 1 }, [], null, 0, 'x', undefined]) expect(motion.schema(z).safeParse(bad).success).toBe(false);
  });

  it('the patch monoid is trivial: any patch of the unit group is the identity on state and on emission', async () => {
    const slice = defineGroupedSlice({
      id: 'unit-test',
      name: 'unit test',
      category: 'Containers',
      groups: { motion, depth: stepGroup({ var: '--x-depth', kind: 'ratio', ladder: 'size3', none: false, defaultStep: 'md', render: (s) => css.ratio(`1${s}`) }) },
    });
    await fc.assert(
      fc.property(step3Arb(false), fc.anything(), fc.anything(), (depth, a, b) => {
        const s = slice.normalizeState({ depth });
        const pa = slice.normalizePatch({ motion: a ?? {} });
        const pb = slice.normalizePatch({ motion: b ?? {} });
        // every patch of the unit group equals every other, and acting by one changes nothing
        expect(pa).toEqual(pb);
        expect(slice.compose(pa, pb)).toEqual(pa);
        expect(slice.apply(s, pa)).toEqual(s);
        expect(slice.emit(slice.apply(s, pa))).toEqual(slice.emit(s));
      }),
      groupCfg,
    );
  });
});

describe('the patches of a unit group are trivial: only the identity, an absent key', () => {
  it('a constant of the unit normalizes to the identity, a statePatch leaves the group out, and the patch schema rejects the key', () => {
    const g = drawerGrouped;
    expect(g.normalizePatch({ motion: setTo({}) })).toEqual({});
    expect(g.compose({ motion: setTo({}) } as never)).toEqual({});
    expect(g.statePatch(g.defaultState)).not.toHaveProperty('motion');
    expect(g.theme.patchSchema!(z).safeParse({ motion: { kind: 'const', value: {} } }).success).toBe(false);
    expect(g.theme.patchSchema!(z).safeParse({}).success).toBe(true);
  });
});

describe('Drawer motion is a unit group', () => {
  it('it is the only unit group of the slice, and the only one an editor skips', () => {
    expect(isUnitGroup(drawerGrouped.groups.motion)).toBe(true);
    expect(Object.keys(drawerGrouped.groups).filter((k) => isUnitGroup(drawerGrouped.groups[k as keyof typeof drawerGrouped.groups]))).toEqual(['motion']);
    expect(editableGroupNames(drawerGrouped.groups)).toEqual(['size', 'placement', 'backdrop', 'header']);
  });

  it('it writes the same two tokens in every state', () => {
    const e = drawerGrouped.emit(drawerGrouped.defaultState);
    // #1308 A6: closed timing terms, no literal fallback inside the var().
    expect(e['--ai-drawer-duration']).toBe('var(--ai-duration-normal)');
    expect(e['--ai-drawer-easing']).toBe('var(--ai-easing)');
  });
});
