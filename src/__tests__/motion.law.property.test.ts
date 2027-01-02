/**
 * Step 2 of #1308, motion domain: laws T25, T35 and the grouped motion slice (contract A1).
 * Reduced-motion emission (T26, A3, A9) is NOT here: it is `media.motion.law.test.ts` and `media.law.property.test.ts` (A10, step 2b).
 *
 * Sources outside the code:
 *  - T25 (LAWS.md; monotonicity): fast <= normal <= slow, each >= its floor. Floors 150/220/300 ms and the
 *    preset values are the PREVIOUS defaults (contract A1: "copied as the previous defaults"): smooth at speed 1
 *    is 150/220/380 ms (A6 mapping text), snappy at speed 0.5 is 150/220/300 (the old animation.test.ts floor case),
 *    spring normal at speed 1 is 300 ms (old animation.test.ts).
 *  - `speed` clamps to [0.5, 2.0] (A1, source: the documented range).
 *  - T35 (CSS Easing Functions 1, section 2.2.1... cubic-bezier): x1 and x2 must lie in [0,1] or the function is invalid.
 *  - `--ai-easing-emphasized` is `cubic-bezier(0.16, 1, 0.3, 1)` except preset `none` where it is `linear` (A1).
 *  - Groups (A1, R1): motion owns durations, easings, three hover vars and the switch `--ai-motion-on`; loop owns
 *    `--ai-duration-loop-spin` (0.8s) and `--ai-duration-loop-shimmer` (`calc(1.5s * var(--ai-motion-on))`), unscaled; transitionProperties owns `--ai-theme-transition-properties`
 *    (the previous default list of `TOOLCRIB_THEME_TRANSITIONS_CSS`, never containing `all`).
 *  - Persisted state is grouped; the flat old shape is rejected (A1, step 1 ruling 5).
 * Fixed seed 20261214 (groupCfg).
 */
import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import * as fc from 'fast-check';
import { checkGroup, groupCfg } from './testUtils/groupLaws';
import { isThemeSnapshotLike } from '../theme/themePersistence';
import {
  motionSlice, motionGroup, motionState, ms, bezier, PRESETS, SPEEDS,
  type MotionState,
} from './testUtils/motionSlice';

const FLOORS = { fast: 150, normal: 220, slow: 300 } as const;
const DUR = ['--ai-duration-fast', '--ai-duration-normal', '--ai-duration-slow'] as const;
const EASINGS = ['--ai-easing', '--ai-easing-emphasized'] as const;
const HOVER = ['--ai-transform-hover', '--ai-transform-active', '--ai-shadow-hover'] as const;

const motionArb: fc.Arbitrary<unknown> = fc.record({
  preset: fc.constantFrom(...PRESETS),
  speed: fc.double({ min: 0.5, max: 2, noNaN: true, noDefaultInfinity: true }).map((x) => (x === 0 ? 0.5 : x)),
  enableHoverEffects: fc.boolean(),
  reducedMotion: fc.constantFrom('auto', 'always', 'never'),
  crossFade: fc.boolean(),
});
/** Records that are nearly valid: out-of-range or non-finite speeds, unknown enum values, a missing crossFade. */
const nearMotion: fc.Arbitrary<unknown> = fc.record(
  {
    preset: fc.oneof(fc.constantFrom(...PRESETS), fc.string()),
    speed: fc.oneof(fc.double(), fc.constantFrom(0, -1, 0.49, 2.01, 1e9, NaN, Infinity), fc.string()),
    enableHoverEffects: fc.oneof(fc.boolean(), fc.constant('yes')),
    reducedMotion: fc.oneof(fc.constantFrom('auto', 'always', 'never'), fc.string()),
    crossFade: fc.oneof(fc.boolean(), fc.constant(1)),
  },
  { requiredKeys: [] },
);

const emitMotion = (s: Partial<MotionState>) => motionGroup().emit(motionState(s)) as Record<string, string>;

// ---------------------------------------------------------------------------------------------------------------
// A1: the slice is grouped, with the named groups and var ownership.
// ---------------------------------------------------------------------------------------------------------------
describe('A1: the animation slice is a grouped slice with the motion, loop and transitionProperties groups', () => {
  it('has id animation and exactly the three groups', () => {
    const s = motionSlice();
    expect(s.id).toBe('animation');
    expect(Object.keys(s.groups).sort()).toEqual(['loop', 'motion', 'transitionProperties']);
  });

  it('each group owns exactly the variables the contract names', () => {
    const g = motionSlice().groups;
    // R1 (arbiter ruling on 4b90109): the motion group also owns the switch `--ai-motion-on`, a ratio that is 1 when motion is allowed and 0 in the zero form.
    expect([...g.motion.vars].sort()).toEqual([...DUR, ...EASINGS, ...HOVER, '--ai-motion-on'].sort());
    expect([...g.loop.vars].sort()).toEqual(['--ai-duration-loop-shimmer', '--ai-duration-loop-spin']);
    expect([...g.transitionProperties.vars]).toEqual(['--ai-theme-transition-properties']);
  });

  it('the loop group is constants: 0.8s spin, shimmer 1.5s times the motion switch (R1), whatever the (unit) value', () => {
    const g = motionSlice().groups.loop;
    expect(g.emit(g.defaultValue)).toEqual({ '--ai-duration-loop-spin': '0.8s', '--ai-duration-loop-shimmer': 'calc(1.5s * var(--ai-motion-on))' });
  });

  it('transitionProperties emits the previous default list, and never `all`', () => {
    const g = motionSlice().groups.transitionProperties;
    const raw = g.emit(g.defaultValue)['--ai-theme-transition-properties'];
    expect(raw).toBeTruthy();
    const list = raw!.split(',').map((t) => t.trim());
    expect(list).toEqual(['background-color', 'color', 'border-color', 'box-shadow', 'fill', 'stroke', 'outline-color', 'text-decoration-color']);
    expect(list).not.toContain('all');
  });

  it('crossFade defaults to false (owner ruling Q2), in the default state and when a record omits it', () => {
    const s = motionSlice();
    expect(s.defaultState.motion.crossFade).toBe(false);
    const old = { preset: 'snappy', speed: 1.5, enableHoverEffects: false, reducedMotion: 'never' };
    expect(motionSlice().groups.motion.normalize(old)).toEqual({ ...old, crossFade: false });
  });
});

// ---------------------------------------------------------------------------------------------------------------
// Step 1 group laws for the three groups (A1: "the step 1 group laws hold for motion, loop and transitionProperties").
// ---------------------------------------------------------------------------------------------------------------
/** `checkGroup` needs the group at collection time; a missing slice becomes one failing test, not a dead file. */
function checkNamed(name: string, get: () => Parameters<typeof checkGroup>[1], arb: fc.Arbitrary<unknown>, extraJunk?: fc.Arbitrary<unknown>) {
  let group: Parameters<typeof checkGroup>[1];
  try {
    group = get();
  } catch (e) {
    describe(`group builder: ${name}`, () => it('the group exists', () => { throw e; }));
    return;
  }
  checkGroup(name, group, arb, extraJunk);
}
checkNamed('animation.motion', () => motionGroup() as never, motionArb, nearMotion);
checkNamed('animation.loop', () => motionSlice().groups.loop as never, fc.constant({}));
checkNamed('animation.transitionProperties', () => motionSlice().groups.transitionProperties as never, fc.constant({}));

describe('A1: persisted state is grouped, the flat old shape is rejected (strict schema)', () => {
  const flatOld = { preset: 'smooth', speed: 1, enableHoverEffects: true, reducedMotion: 'auto' };

  it('the motion group schema accepts normal values iff normalize leaves them unchanged', async () => {
    await fc.assert(
      fc.property(fc.oneof(motionArb, nearMotion), (x) => {
        const accepted = motionGroup().schema(z).safeParse(x).success;
        const fixed = JSON.stringify(motionGroup().normalize(x)) === JSON.stringify(x);
        expect(accepted, JSON.stringify(x)).toBe(fixed);
      }),
      groupCfg,
    );
  });

  it('a record without crossFade (the old four fields) is not a valid motion value', () => {
    expect(motionGroup().schema(z).safeParse(flatOld).success).toBe(false);
  });

  it('a snapshot naming the old flat animation shape is rejected; a grouped one is accepted', () => {
    expect(isThemeSnapshotLike({ schemaVersion: 1, sliceStates: { animation: flatOld } })).toBe(false);
    expect(isThemeSnapshotLike({ schemaVersion: 1, sliceStates: { animation: { preset: 'snappy' } } })).toBe(false);
    expect(isThemeSnapshotLike({ schemaVersion: 1, sliceStates: { animation: { motion: { kind: 'const', value: { ...flatOld, crossFade: false } } } } })).toBe(true);
  });
});

// ---------------------------------------------------------------------------------------------------------------
// T25
// ---------------------------------------------------------------------------------------------------------------
describe('T25: fast <= normal <= slow, each >= its floor, for every preset x speed in [0.5, 2.0]', () => {
  const durations = (s: Partial<MotionState>) => DUR.map((v) => ms(emitMotion(s)[v])) as [number, number, number];

  it('exhaustive over presets x speeds x hover (reducedMotion never)', () => {
    let checked = 0;
    for (const preset of PRESETS.filter((p) => p !== 'none')) {
      for (const speed of SPEEDS) {
        for (const enableHoverEffects of [true, false]) {
          const [fast, normal, slow] = durations({ preset, speed, enableHoverEffects });
          const label = `${preset} x${speed}`;
          expect(fast, label).toBeGreaterThanOrEqual(FLOORS.fast);
          expect(normal, label).toBeGreaterThanOrEqual(FLOORS.normal);
          expect(slow, label).toBeGreaterThanOrEqual(FLOORS.slow);
          expect(fast, label).toBeLessThanOrEqual(normal);
          expect(normal, label).toBeLessThanOrEqual(slow);
          for (const v of DUR) expect(emitMotion({ preset, speed })[v], label).toMatch(/^\d+ms$/);
          checked++;
        }
      }
    }
    expect(checked).toBe(4 * SPEEDS.length * 2);
  });

  it('property: any speed in [0.5, 2.0], any non-none preset', async () => {
    await fc.assert(
      fc.property(fc.constantFrom(...PRESETS.filter((p) => p !== 'none')), fc.double({ min: 0.5, max: 2, noNaN: true }), (preset, speed) => {
        const [fast, normal, slow] = durations({ preset, speed });
        expect(fast).toBeGreaterThanOrEqual(FLOORS.fast);
        expect(normal).toBeGreaterThanOrEqual(FLOORS.normal);
        expect(slow).toBeGreaterThanOrEqual(FLOORS.slow);
        expect(fast <= normal && normal <= slow).toBe(true);
      }),
      groupCfg,
    );
  });

  it('the previous defaults are kept: smooth x1 = 150/220/380, snappy x0.5 = 150/220/300, spring x1 normal = 300', () => {
    expect(durations({ preset: 'smooth', speed: 1 })).toEqual([150, 220, 380]);
    expect(durations({ preset: 'snappy', speed: 0.5 })).toEqual([150, 220, 300]);
    expect(durations({ preset: 'spring', speed: 1 })[1]).toBe(300);
  });

  it('preset none is the zero form in the base rule (no floor applies)', () => {
    for (const speed of SPEEDS) for (const v of DUR) expect(emitMotion({ preset: 'none', speed })[v]).toBe('0s');
  });

  it('speed outside [0.5, 2.0] clamps: normalize lands on the bound, and emission equals the bound\'s', () => {
    for (const preset of PRESETS) {
      for (const [raw, bound] of [[0.01, 0.5], [0, 0.5], [-3, 0.5], [2.5, 2], [1e6, 2]] as const) {
        const norm = motionGroup().normalize({ ...motionState({ preset }), speed: raw }) as MotionState;
        expect(norm.speed, `${preset} ${raw}`).toBe(bound);
        expect(motionGroup().emit(norm), `${preset} ${raw}`).toEqual(motionGroup().emit(motionState({ preset, speed: bound })));
      }
    }
  });
});

// ---------------------------------------------------------------------------------------------------------------
// T35
// ---------------------------------------------------------------------------------------------------------------
describe('T35: every emitted easing is `linear` or a cubic-bezier with x1 and x2 in [0,1]', () => {
  it('over every preset x reducedMotion x speed (base emission)', () => {
    let seen = 0;
    for (const preset of PRESETS) {
      for (const reducedMotion of ['auto', 'always', 'never'] as const) {
        for (const speed of [0.5, 1, 2]) {
          const out = emitMotion({ preset, reducedMotion, speed });
          for (const v of EASINGS) {
            const e = out[v];
            seen++;
            if (e === 'linear') continue;
            const [x1, , x2] = bezier(e);
            expect(x1, `${preset} ${v}`).toBeGreaterThanOrEqual(0);
            expect(x1, `${preset} ${v}`).toBeLessThanOrEqual(1);
            expect(x2, `${preset} ${v}`).toBeGreaterThanOrEqual(0);
            expect(x2, `${preset} ${v}`).toBeLessThanOrEqual(1);
          }
        }
      }
    }
    expect(seen).toBe(PRESETS.length * 3 * 3 * EASINGS.length);
  });

  it('property: the same over arbitrary valid motion values', async () => {
    await fc.assert(
      fc.property(motionArb, (m) => {
        const out = motionGroup().emit(m as MotionState) as Record<string, string>;
        for (const v of EASINGS) {
          if (out[v] === 'linear') continue;
          const [x1, , x2] = bezier(out[v]);
          expect(x1 >= 0 && x1 <= 1 && x2 >= 0 && x2 <= 1, out[v]).toBe(true);
        }
      }),
      groupCfg,
    );
  });

  it('emphasized is cubic-bezier(0.16, 1, 0.3, 1) for every preset but none, where it is linear (A1)', () => {
    for (const preset of PRESETS) {
      expect(emitMotion({ preset })['--ai-easing-emphasized']).toBe(preset === 'none' ? 'linear' : 'cubic-bezier(0.16, 1, 0.3, 1)');
    }
  });

  it('the previous default curves are kept: smooth and spring', () => {
    expect(emitMotion({ preset: 'smooth' })['--ai-easing']).toBe('cubic-bezier(0.4, 0, 0.2, 1)');
    expect(emitMotion({ preset: 'spring' })['--ai-easing']).toBe('cubic-bezier(0.34, 1.56, 0.64, 1)');
  });
});
