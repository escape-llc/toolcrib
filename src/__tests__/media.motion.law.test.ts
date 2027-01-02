/**
 * Step 2b of #1308: the motion facts of contract A3 (restated by A10 and R1) as NAMED instances of L-media at
 * `R = reduce`, plus the reduced-motion equivalence law (A9).
 *
 * Oracles: the contract text (A3, A10 "Motion", owner Q1, R1) and WCAG 2.3.3 / Media Queries 5 `prefers-reduced-motion`.
 *  - `'auto'`: the zero form at `R = reduce` (with `--ai-motion-on: 0`), the computed form at `no-preference`;
 *  - `'always'` and preset `none`: the zero form at every point, so no block;
 *  - `'never'`: the computed form at every point, so no block;
 *  - `--ai-duration-loop-spin` is `0.8s` at every point of every state (owner Q1: the Spinner keeps moving);
 *  - the loop group is constant; shimmer is `calc(1.5s * var(--ai-motion-on))`, so it is `1.5s` or `0s` by the switch;
 *  - reduced-motion equivalence (A9): under `'auto'`, the cascade at `reduce` equals the `'always'` emission, and the
 *    cascade at `no-preference` equals the `'never'` emission (same preset, speed, hover).
 * The cascade is the evaluator of `testUtils/factors.ts`. Fixed seed 20261214.
 */
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { computeServerThemeCSS } from '../theme/serverThemeCSS';
import { setTo } from '../theme/patchAlgebra';
import { environment, envLabel, rootRules, resolve, contextOf, pick, factorsNamed, type Env } from './testUtils/factors';
import { motionState, motionSlice, PRESETS, SPEEDS, type MotionState } from './testUtils/motionSlice';
import { ZERO_FORM, LOOP, computedForm } from './testUtils/motionAt';

const E = environment();
const CFG = { seed: 20261214, numRuns: 80 } as const;
const MOTION_VARS = Object.keys(ZERO_FORM);
const LOOP_VARS = Object.keys(LOOP);

const sheet = (s: MotionState) => computeServerThemeCSS({} as never, { animation: { motion: setTo(s) } } as never).rootVariablesCSS;
function cascadeOf(s: MotionState): (e: Env) => Record<string, string> {
  const rules = rootRules(sheet(s));
  return (e) => resolve(rules, contextOf(e));
}
const reduceBlocks = (s: MotionState) => rootRules(sheet(s)).filter((r) => r.queries.some((q) => factorsNamed(q).has('R')));

const motionArb: fc.Arbitrary<MotionState> = fc.record({
  preset: fc.constantFrom(...PRESETS),
  speed: fc.constantFrom(...SPEEDS),
  enableHoverEffects: fc.boolean(),
  reducedMotion: fc.constantFrom('auto', 'always', 'never') as fc.Arbitrary<MotionState['reducedMotion']>,
  crossFade: fc.boolean(),
});

describe("A3/A10: reducedMotion 'auto' is the zero form at R = reduce and the computed form otherwise", () => {
  it('at every point with R = reduce the motion variables are the zero form, with --ai-motion-on 0', () => {
    for (const preset of PRESETS.filter((p) => p !== 'none')) {
      for (const speed of SPEEDS) {
        const s = motionState({ preset, speed, reducedMotion: 'auto' });
        const at = cascadeOf(s);
        for (const e of E.filter((x) => x.R === 'reduce')) expect(pick(at(e), MOTION_VARS), `${preset} x${speed} ${envLabel(e)}`).toEqual(ZERO_FORM);
      }
    }
  });

  it('at every point with R = no-preference they are the computed values, with --ai-motion-on 1', () => {
    for (const preset of PRESETS.filter((p) => p !== 'none')) {
      const s = motionState({ preset, reducedMotion: 'auto' });
      const at = cascadeOf(s);
      for (const e of E.filter((x) => x.R === 'no-preference')) {
        const got = pick(at(e), MOTION_VARS);
        expect(got, `${preset} ${envLabel(e)}`).toEqual(computedForm(s));
        expect(got['--ai-motion-on']).toBe('1');
        expect(got['--ai-duration-normal']).not.toBe('0s');
      }
    }
  });

  it('is exactly ONE block, and it names only R', () => {
    const blocks = reduceBlocks(motionState({ reducedMotion: 'auto' }));
    expect(blocks).toHaveLength(1);
    expect(blocks[0].queries.map((q) => [...factorsNamed(q)])).toEqual([['R']]);
  });
});

describe("A3/A10: 'always' and preset none are the zero form at every point, so there is no block", () => {
  const states: Array<[string, MotionState]> = [
    ['always', motionState({ reducedMotion: 'always' })],
    ['always, fast', motionState({ reducedMotion: 'always', preset: 'snappy', speed: 2 })],
    ['none + auto', motionState({ preset: 'none', reducedMotion: 'auto' })],
    ['none + always', motionState({ preset: 'none', reducedMotion: 'always' })],
    ['none + never', motionState({ preset: 'none', reducedMotion: 'never' })],
  ];
  for (const [name, s] of states) {
    it(`${name}: the zero form at all 20 points; no block names R`, () => {
      const at = cascadeOf(s);
      for (const e of E) expect(pick(at(e), MOTION_VARS), envLabel(e)).toEqual(ZERO_FORM);
      expect(reduceBlocks(s)).toEqual([]);
    });
  }
});

describe("A3/A10: 'never' is not zero at any point, so there is no block", () => {
  for (const preset of PRESETS.filter((p) => p !== 'none')) {
    it(`${preset}: the computed form at all 20 points; no block names R`, () => {
      const s = motionState({ preset, reducedMotion: 'never' });
      const at = cascadeOf(s);
      for (const e of E) expect(pick(at(e), MOTION_VARS), envLabel(e)).toEqual(computedForm(s));
      expect(reduceBlocks(s)).toEqual([]);
      expect(computedForm(s)['--ai-duration-normal']).not.toBe('0s');
    });
  }
});

describe('owner Q1 + R1: the loop group is constant, and the switch decides the shimmer', () => {
  it('--ai-duration-loop-spin is 0.8s at every point of every state (the Spinner keeps moving)', async () => {
    await fc.assert(
      fc.property(motionArb, (s) => {
        const at = cascadeOf(s);
        for (const e of E) expect(at(e)['--ai-duration-loop-spin'], `${JSON.stringify(s)} ${envLabel(e)}`).toBe('0.8s');
      }),
      CFG,
    );
  });

  it('the loop group emits exactly the two constants, and has no support', () => {
    const g = motionSlice().groups.loop;
    expect(g.emit(g.defaultValue)).toEqual(LOOP);
    expect([...g.vars].sort()).toEqual([...LOOP_VARS].sort());
  });

  it('shimmer is calc(1.5s * var(--ai-motion-on)) at every point; its effective length is 1.5s with the switch at 1 and 0s at 0', async () => {
    await fc.assert(
      fc.property(motionArb, (s) => {
        const at = cascadeOf(s);
        for (const e of E) {
          const v = at(e);
          expect(v['--ai-duration-loop-shimmer']).toBe('calc(1.5s * var(--ai-motion-on))');
          const on = Number(v['--ai-motion-on']);
          expect([0, 1], `${JSON.stringify(s)} ${envLabel(e)}`).toContain(on);
          const effective = 1.5 * on;
          const zero = s.preset === 'none' || s.reducedMotion === 'always' || (s.reducedMotion === 'auto' && e.R === 'reduce');
          expect(effective).toBe(zero ? 0 : 1.5);
        }
      }),
      CFG,
    );
  });
});

describe('A9: reduced-motion equivalence', () => {
  it("under 'auto', the cascade at R = reduce is the 'always' cascade, and at R = no-preference the 'never' cascade (motion and loop variables)", async () => {
    await fc.assert(
      fc.property(motionArb, (base) => {
        const auto = cascadeOf({ ...base, reducedMotion: 'auto' });
        const always = cascadeOf({ ...base, reducedMotion: 'always' });
        const never = cascadeOf({ ...base, reducedMotion: 'never' });
        const keys = [...MOTION_VARS, ...LOOP_VARS];
        // Non-vacuity: the two sides really differ (a sheet that ignored the state would make them trivially equal).
        if (base.preset !== 'none') {
          expect(always(E[0])['--ai-duration-normal'], 'always is zero').toBe('0s');
          expect(never(E[0])['--ai-duration-normal'], 'never is not zero').not.toBe('0s');
        }
        for (const e of E) {
          const want = e.R === 'reduce' ? always(e) : never(e);
          expect(pick(auto(e), keys), `${JSON.stringify(base)} ${envLabel(e)}`).toEqual(pick(want, keys));
        }
      }),
      CFG,
    );
  });

  it('the reduce block of an auto sheet is the only difference from the never sheet\'s cascade', () => {
    const base = motionState({ preset: 'spring', speed: 1.25 });
    const auto = cascadeOf({ ...base, reducedMotion: 'auto' });
    const never = cascadeOf({ ...base, reducedMotion: 'never' });
    expect(auto({ W: 'base', R: 'reduce', F: 'none' })['--ai-duration-normal'], 'the reduce block exists').toBe('0s');
    for (const e of E) {
      const a = auto(e);
      const n = never(e);
      const differing = Object.keys(a).filter((k) => a[k] !== n[k]);
      if (e.R === 'no-preference') expect(differing, envLabel(e)).toEqual([]);
      else expect(differing.every((k) => MOTION_VARS.includes(k)), `${envLabel(e)}: ${differing.join(', ')}`).toBe(true);
    }
  });
});
