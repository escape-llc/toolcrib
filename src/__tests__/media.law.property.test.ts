/**
 * LAWS.md T102 (at each environment point the cascade of the emitted blocks equals `emitAt` of that point).
 * Step 2b of #1308, amendment A10 and rulings R1/R1b: L-media, the one law of the media factor.
 *
 *   L-media: for every point e of E = W x R x F (20 points, enumerated exhaustively), the emitted root-sheet cascade
 *   evaluated at e equals `emitAt(value, e)`, for every group with a non-empty support: padding, margin, radius and
 *   extent (support {W}) and motion (support {R}); the constant groups (loop, transitionProperties, and all of step 1)
 *   are the same at every point.
 *
 * Sources outside the code:
 *  - the cascade evaluator (`testUtils/factors.ts`, proven in `factors.evaluator.test.ts`): Media Queries 4 + Cascade 4;
 *  - W points and widths: the design contract (sm 640, md 768, lg 1024, xl 1280), pinned as literals;
 *  - padding/margin/radius at e: the exported `getPaddingVariables` / `getMarginVariables` / `getRadiusVariables` of the
 *    mode the law selects (the law: the widest configured tier whose breakpoint is at most e.W, else base; T34);
 *  - extent at e: the ruled tables vw 85/60/45/35/30 and vh 50/45/40/35/30 (`extent.law.test.ts`, issue #1240);
 *  - motion at e (A3 as restated by A10 + R1): the zero form (durations `0s`, easings `linear`, hover vars `none`,
 *    `--ai-motion-on: 0`) holds when preset is `none`, or reducedMotion is `always`, or reducedMotion is `auto` and
 *    e.R is `reduce`; otherwise the computed values (`emit` of the same state with reducedMotion `never`) with
 *    `--ai-motion-on: 1`; `--ai-duration-loop-spin` is `0.8s` always (owner Q1) and shimmer is
 *    `calc(1.5s * var(--ai-motion-on))` (R1).
 * Fixed seed 20261214.
 */
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { computeServerThemeCSS } from '../theme/serverThemeCSS';
import { setTo } from '../theme/patchAlgebra';
import { getPaddingVariables } from '../theme/padding';
import { getMarginVariables } from '../theme/margin';
import { getRadiusVariables } from '../theme/radius';
import { environment, envLabel, rootRules, resolve, contextOf, pick, W_POINTS, type Env, type WPoint } from './testUtils/factors';
import { motionGroup, motionState, motionSlice, PRESETS, type MotionState } from './testUtils/motionSlice';
import { paddingGroup, marginGroup, radiusGroup, extentGroup, PINNED_SUPPORT } from './testUtils/supportedGroups';
import { LOOP, motionAt } from './testUtils/motionAt';

const CFG = { seed: 20261214, numRuns: 60 } as const;
const E = environment();
const TIERS = ['sm', 'md', 'lg', 'xl'] as const;
const idx = (w: WPoint) => W_POINTS.indexOf(w);

// ---- generators --------------------------------------------------------------------------------------------------
const MODES = ['none', 'xs', 'sm', 'md', 'lg', 'xl'] as const;
type Mode = (typeof MODES)[number];
interface Cfg { base: Mode; sm?: Mode; md?: Mode; lg?: Mode; xl?: Mode }
const mode = fc.constantFrom(...MODES);
const tier = fc.option(mode, { nil: undefined });
const cfgArb: fc.Arbitrary<Cfg> = fc.record({ base: mode, sm: tier, md: tier, lg: tier, xl: tier }).map((r) => {
  const c: Cfg = { base: r.base };
  for (const t of TIERS) if (r[t] !== undefined) c[t] = r[t];
  return c;
});
/** A themed mode input: a plain mode, or a (possibly redundant) per-tier config. */
const inputArb: fc.Arbitrary<Mode | Cfg> = fc.oneof(mode, cfgArb);

/** The mode that applies at `w`: the widest configured tier at or below it, else base (T34). */
function modeAt(input: Mode | Cfg, w: WPoint): Mode {
  if (typeof input === 'string') return input;
  let m = input.base;
  for (const t of TIERS) if (input[t] !== undefined && idx(t) <= idx(w)) m = input[t]!;
  return m;
}

const motionArb: fc.Arbitrary<MotionState> = fc.record({
  preset: fc.constantFrom(...PRESETS),
  speed: fc.double({ min: 0.5, max: 2, noNaN: true, noDefaultInfinity: true }).map((x) => (x === 0 ? 0.5 : x)),
  enableHoverEffects: fc.boolean(),
  reducedMotion: fc.constantFrom('auto', 'always', 'never') as fc.Arbitrary<MotionState['reducedMotion']>,
  crossFade: fc.boolean(),
});

// ---- the system under test through its public surface -----------------------------------------------------------
type Params = { paddingMode?: Mode | Cfg; marginMode?: Mode | Cfg; cornerRadiusMode?: Mode | Cfg };
const rootSheet = (params: Params = {}, motion?: MotionState): string =>
  computeServerThemeCSS(params as never, motion ? ({ animation: { motion: setTo(motion) } } as never) : undefined).rootVariablesCSS;

// ---- oracles -----------------------------------------------------------------------------------------------------

const EXTENT_VW = { base: 85, sm: 60, md: 45, lg: 35, xl: 30 } as const;
const EXTENT_VH = { base: 50, sm: 45, md: 40, lg: 35, xl: 30 } as const;
const extentAt = (w: WPoint): Record<string, string> => ({ '--ai-unit-extent': `${EXTENT_VW[w]}vw`, '--ai-unit-extent-block': `${EXTENT_VH[w]}vh` });

const keysOf = (r: Record<string, unknown>) => Object.keys(r);
/** Resolves a sheet's cascade at every point; the rules are parsed once. */
function atAll(css: string): (e: Env) => Record<string, string> {
  const rules = rootRules(css);
  return (e) => resolve(rules, contextOf(e));
}

// ---------------------------------------------------------------------------------------------------------------
describe('A10: every group declares its support, and the groups with a support expose emitAt (R1b)', () => {
  for (const g of PINNED_SUPPORT) {
    it(`${g.name}: support is ${JSON.stringify(g.support)}`, () => {
      expect([...g.get().support].sort()).toEqual([...g.support].sort());
      expect(typeof g.get().emitAt).toBe('function');
    });
  }

  it('an empty support means emitAt(v, e) = emit(v) at every point (constant groups)', () => {
    for (const name of ['animation.loop', 'animation.transitionProperties']) {
      const g = PINNED_SUPPORT.find((p) => p.name === name)!.get();
      for (const e of E) expect(g.emitAt(g.defaultValue, e), `${name} ${envLabel(e)}`).toEqual(g.emit(g.defaultValue));
    }
  });
});

describe('L-media: padding, margin, radius (support {W}); the root-sheet cascade at e equals the tier of e.W', () => {
  const families: Array<[string, keyof Params, (m: Mode) => Record<string, string>, () => ReturnType<typeof paddingGroup>]> = [
    ['padding', 'paddingMode', (m) => getPaddingVariables(m), paddingGroup],
    ['margin', 'marginMode', (m) => getMarginVariables(m), marginGroup],
    ['radius', 'cornerRadiusMode', (m) => getRadiusVariables(m) as Record<string, string>, radiusGroup],
  ];

  for (const [name, param, vars, group] of families) {
    it(`${name}: the sheet's cascade at every one of the 20 points is the variables of the mode that applies at e.W`, async () => {
      await fc.assert(
        fc.property(inputArb, (input) => {
          const cascade = atAll(rootSheet({ [param]: input }));
          for (const e of E) {
            const expected = vars(modeAt(input, e.W));
            expect(pick(cascade(e), keysOf(expected)), `${name} ${JSON.stringify(input)} at ${envLabel(e)}`).toEqual(expected);
          }
        }),
        CFG,
      );
    });

    it(`${name}: emitAt(value, e) is the same variables, and a section constant along R and F does not change with them`, async () => {
      await fc.assert(
        fc.property(cfgArb, (cfg) => {
          const g = group();
          const value = g.normalize(cfg);
          for (const e of E) {
            const got = g.emitAt(value, e);
            expect(pick(got as Record<string, string>, keysOf(vars(modeAt(cfg, e.W)))), `${name} ${JSON.stringify(cfg)} ${envLabel(e)}`).toEqual(vars(modeAt(cfg, e.W)));
            expect(got, `${name} at ${envLabel(e)} equals the same W with R and F at their defaults`).toEqual(g.emitAt(value, { W: e.W, R: 'no-preference', F: 'none' }));
          }
          expect(keysOf(g.emitAt(value, E[0])).sort()).toEqual([...g.vars].sort());
        }),
        CFG,
      );
    });
  }

  it('the three families are independent: a tier set on one leaves the others on their own value (one sheet, three groups)', async () => {
    await fc.assert(
      fc.property(inputArb, inputArb, inputArb, (p, m, r) => {
        const cascade = atAll(rootSheet({ paddingMode: p, marginMode: m, cornerRadiusMode: r }));
        for (const e of E) {
          const expected = { ...getPaddingVariables(modeAt(p, e.W)), ...getMarginVariables(modeAt(m, e.W)), ...(getRadiusVariables(modeAt(r, e.W)) as Record<string, string>) };
          expect(pick(cascade(e), keysOf(expected)), envLabel(e)).toEqual(expected);
        }
      }),
      CFG,
    );
  });
});

describe('L-media: extent (support {W})', () => {
  it('the cascade at every point is the ruled vw/vh row of e.W, with the default theme and with responsive modes alongside', () => {
    for (const css of [rootSheet(), rootSheet({ paddingMode: { base: 'xs', md: 'xl' }, marginMode: { base: 'xl', lg: 'xs' } })]) {
      const cascade = atAll(css);
      for (const e of E) expect(pick(cascade(e), Object.keys(extentAt('base'))), envLabel(e)).toEqual(extentAt(e.W));
    }
  });

  it('emitAt reads e.W and is constant along R and F', () => {
    const g = extentGroup();
    for (const e of E) {
      expect(pick(g.emitAt(g.defaultValue, e) as Record<string, string>, Object.keys(extentAt('base'))), envLabel(e)).toEqual(extentAt(e.W));
    }
    expect([...g.vars].sort()).toEqual(['--ai-unit-extent', '--ai-unit-extent-block']);
  });
});

describe('L-media: motion (support {R}), R1/R1b', () => {
  it('the cascade at every one of the 20 points is the zero form or the computed form, per the state and e.R (property over states)', async () => {
    await fc.assert(
      fc.property(motionArb, (state) => {
        const cascade = atAll(rootSheet({}, state));
        for (const e of E) {
          const expected = { ...motionAt(state, e), ...LOOP };
          expect(pick(cascade(e), keysOf(expected)), `${JSON.stringify(state)} at ${envLabel(e)}`).toEqual(expected);
        }
      }),
      CFG,
    );
  });

  it('emitAt(value, e) is the same section (it reads e.R together with reducedMotion), and ignores e.W and e.F', async () => {
    await fc.assert(
      fc.property(motionArb, (state) => {
        const g = motionGroup() as unknown as ReturnType<typeof extentGroup>;
        for (const e of E) {
          expect(g.emitAt(state, e), `${JSON.stringify(state)} at ${envLabel(e)}`).toEqual(motionAt(state, e));
          expect(g.emitAt(state, e)).toEqual(g.emitAt(state, { W: 'base', R: e.R, F: 'none' }));
        }
      }),
      CFG,
    );
  });

  it('exhaustive: every preset x reducedMotion x the 20 points (speed 1, hover on)', () => {
    let checked = 0;
    for (const preset of PRESETS) {
      for (const reducedMotion of ['auto', 'always', 'never'] as const) {
        const state = motionState({ preset, reducedMotion });
        const cascade = atAll(rootSheet({}, state));
        for (const e of E) {
          const expected = { ...motionAt(state, e), ...LOOP };
          expect(pick(cascade(e), keysOf(expected)), `${preset}/${reducedMotion} at ${envLabel(e)}`).toEqual(expected);
          checked++;
        }
      }
    }
    expect(checked).toBe(PRESETS.length * 3 * 20);
  });

  it('the motion group owns --ai-motion-on, of value 1 in the computed form and 0 in the zero form (R1)', () => {
    expect(motionGroup().emit(motionState({ reducedMotion: 'never' }))).toMatchObject({ '--ai-motion-on': '1' });
    expect(motionGroup().emit(motionState({ reducedMotion: 'always' }))).toMatchObject({ '--ai-motion-on': '0' });
    expect(motionGroup().emit(motionState({ preset: 'none', reducedMotion: 'never' }))).toMatchObject({ '--ai-motion-on': '0' });
    expect(motionSlice().groups.motion.vars).toContain('--ai-motion-on');
  });

  it('the constant groups are the same at every point of E, in the cascade (loop and the transition properties)', () => {
    const slice = motionSlice();
    const props = slice.groups.transitionProperties.emit(slice.groups.transitionProperties.defaultValue)['--ai-theme-transition-properties'];
    expect(props).toBeTruthy();
    for (const state of [motionState({ reducedMotion: 'auto' }), motionState({ reducedMotion: 'always' }), motionState({ preset: 'none' })]) {
      const cascade = atAll(rootSheet({}, state));
      for (const e of E) {
        expect(pick(cascade(e), ['--ai-theme-transition-properties']), envLabel(e)).toEqual({ '--ai-theme-transition-properties': props });
        expect(pick(cascade(e), keysOf(LOOP)), envLabel(e)).toEqual(LOOP);
      }
    }
  });
});

describe('L-media: the whole theme at once (padding, margin, radius, extent, motion in one sheet)', () => {
  it('at every point the cascade carries every group\'s emitAt, none disturbing another (property)', async () => {
    await fc.assert(
      fc.property(inputArb, inputArb, inputArb, motionArb, (p, m, r, state) => {
        const cascade = atAll(rootSheet({ paddingMode: p, marginMode: m, cornerRadiusMode: r }, state));
        for (const e of E) {
          const expected = {
            ...getPaddingVariables(modeAt(p, e.W)), ...getMarginVariables(modeAt(m, e.W)), ...(getRadiusVariables(modeAt(r, e.W)) as Record<string, string>),
            ...extentAt(e.W), ...motionAt(state, e), ...LOOP,
          };
          expect(pick(cascade(e), keysOf(expected)), envLabel(e)).toEqual(expected);
        }
      }),
      CFG,
    );
  });
});
