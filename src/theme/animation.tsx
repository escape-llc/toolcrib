import type { Zod } from './patchAlgebra';
import { type ThemeSlice } from './slice';
import { defineKindedGroup, defineGroupedSlice, type SliceState, type SlicePatch } from './groupedSlice';
import { css } from './cssKinds';
import { constGroup } from './groups/constGroup';
import { FACTOR_DEFAULT, type Env } from './factors';

declare module './sliceStateMap' {
  interface ToolcribSliceStateMap {
    animation: Partial<AnimationSliceState>;
  }
  interface ToolcribSlicePatchMap {
    animation: AnimationSlicePatch;
  }
}

/** @barrelExport */
export type AnimationPreset = 'none' | 'subtle' | 'smooth' | 'snappy' | 'spring';
export type ReducedMotionOption = 'auto' | 'always' | 'never';

/**
 * The motion record. One record, because the reduced-motion and `none` zero forms couple every one of its
 * variables: splitting it would make one group's value drive another group's variables.
 */
export interface MotionValue {
  preset: AnimationPreset;
  /** 0.5 (fast) to 2.0 (slow); a value outside the range clamps to it. */
  speed: number;
  enableHoverEffects: boolean;
  reducedMotion: ReducedMotionOption;
  /** Run a theme swap as one root cross-fade (View Transitions) when motion is allowed. Off by default. */
  crossFade: boolean;
}

const PRESETS: [AnimationPreset, ...AnimationPreset[]] = ['none', 'subtle', 'smooth', 'snappy', 'spring'];
const REDUCED: [ReducedMotionOption, ...ReducedMotionOption[]] = ['auto', 'always', 'never'];
const SPEED_RANGE = { min: 0.5, max: 2.0 } as const;

export const defaultMotion: MotionValue = {
  preset: 'smooth',
  speed: 1.0,
  enableHoverEffects: true,
  reducedMotion: 'auto',
  crossFade: false,
};

const easingMap: Record<AnimationPreset, string> = {
  none: 'linear',
  subtle: 'cubic-bezier(0.4, 0, 0.6, 1)',
  smooth: 'cubic-bezier(0.4, 0, 0.2, 1)',
  snappy: 'cubic-bezier(0, 0, 0.2, 1)',
  spring: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
};

/** The easing of the enter/exit of an expanding region (Accordion, Collapsible); every preset but `none`. */
const EMPHASIZED_EASING = 'cubic-bezier(0.16, 1, 0.3, 1)';

/** The base duration table (ms, before speed and the perceptibility floor); livingColor derives its reference slow tier from it. */
export const baseDurations: Record<AnimationPreset, { fast: number; normal: number; slow: number }> = {
  none: { fast: 0, normal: 0, slow: 0 },
  subtle: { fast: 100, normal: 150, slow: 250 },
  smooth: { fast: 120, normal: 220, slow: 380 },
  snappy: { fast: 80, normal: 160, slow: 280 },
  spring: { fast: 150, normal: 300, slow: 500 },
};

/**
 * A transition that completes before a human can register it happening is
 * functionally identical to no transition at all -- confirmed for real
 * against the focus ring's own fade (interactionStyles.ts): 120ms
 * (`snappy`'s own fast tier, before this floor existed) genuinely
 * interpolated the right values, sampled and verified, and was still
 * reported as invisible. `speed` alone can push any preset's fastest tier
 * well below that regardless of which preset is chosen -- `snappy`/`subtle`
 * at `speed: 0.5` compute to 40-75ms, worse than the case that was already
 * too fast.
 *
 * Per-tier, not one shared floor: an earlier version used a single 150ms
 * floor for all three tiers, which meant the most extreme combination
 * (`snappy`, `speed: 0.5`) collapsed fast/normal/slow to the exact same
 * 150ms -- defeating the actual point of having three tiers at all, not
 * just a rare edge case to shrug off. These three values are chosen to
 * stay clearly, individually distinguishable from each other (70-80ms
 * apart) even when every one of them is the floor doing the work, not the
 * preset's own math -- confirmed this holds for every preset at `speed:
 * 0.5` (the actual worst case), not just asserted for the default.
 * Monotonically increasing floors applied to already-monotonically-
 * increasing raw values (every `baseDurations` entry has fast <= normal
 * <= slow, and multiplying by the same `speed` preserves that) can never
 * invert the ordering -- each tier's floored result is still >= the tier
 * before it.
 *
 * Only applies in the computed form -- the zero form (preset `none`,
 * reduced motion) is an explicit, deliberate request for no motion at
 * all, not a speed the floor should second-guess.
 */
const MIN_PERCEPTIBLE_DURATION_MS = { fast: 150, normal: 220, slow: 300 };

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

/** The documented range: a finite number clamps into it, anything else is the default speed. */
const normalizeSpeed = (x: unknown): number => (typeof x === 'number' && !Number.isNaN(x) ? Math.min(SPEED_RANGE.max, Math.max(SPEED_RANGE.min, x)) : defaultMotion.speed);

/** Is the zero form in force at `reduce`? `none` and `'always'` always; `'auto'` when the OS asks to reduce. */
const isZero = (m: MotionValue, reduce: boolean): boolean => m.preset === 'none' || m.reducedMotion === 'always' || (m.reducedMotion === 'auto' && reduce);

/** The zero form: every duration `0s`, easings `linear`, hover vars `none`, and the motion switch at 0. */
function zeroForm() {
  return {
    '--ai-duration-fast': css.time('0s'),
    '--ai-duration-normal': css.time('0s'),
    '--ai-duration-slow': css.time('0s'),
    '--ai-easing': css.easing('linear'),
    '--ai-easing-emphasized': css.easing('linear'),
    '--ai-transform-hover': css.other('none'),
    '--ai-transform-active': css.other('none'),
    '--ai-shadow-hover': css.other('none'),
    '--ai-motion-on': css.ratio('0'),
  };
}

function computedForm(m: MotionValue) {
  const base = baseDurations[m.preset];
  const ms = (tier: 'fast' | 'normal' | 'slow') => `${Math.max(Math.round(base[tier] * m.speed), MIN_PERCEPTIBLE_DURATION_MS[tier])}ms`;
  return {
    '--ai-duration-fast': css.time(ms('fast')),
    '--ai-duration-normal': css.time(ms('normal')),
    '--ai-duration-slow': css.time(ms('slow')),
    '--ai-easing': css.easing(easingMap[m.preset]),
    '--ai-easing-emphasized': css.easing(EMPHASIZED_EASING),
    '--ai-transform-hover': css.other(m.enableHoverEffects ? 'translateY(-0.125rem) scale(1.01)' : 'none'),
    '--ai-transform-active': css.other(m.enableHoverEffects ? 'scale(0.98)' : 'none'),
    '--ai-shadow-hover': css.other(m.enableHoverEffects ? '0 0.5rem 1rem -0.25rem rgba(0, 0, 0, 0.12)' : 'none'),
    '--ai-motion-on': css.ratio('1'),
  };
}

const emitMotionAt = (m: MotionValue, e: Pick<Env, 'R'>) => (isZero(m, e.R === 'reduce') ? zeroForm() : computedForm(m));

/**
 * Motion: durations, easings, hover vars and the switch `--ai-motion-on` (1 when motion is allowed, 0 in the zero
 * form). Its support is `{R}` (`factors.ts`): under `'auto'` the section is the computed form at `no-preference`
 * and the zero form at `reduce`, so the root sheet carries the zero form in one `prefers-reduced-motion` block.
 * Under `'always'` and for preset `none` the section is constant (zero), under `'never'` constant (computed): no block.
 */
const motion = /* @__PURE__ */ defineKindedGroup({
  vars: {
    '--ai-duration-fast': 'time',
    '--ai-duration-normal': 'time',
    '--ai-duration-slow': 'time',
    '--ai-easing': 'easing',
    '--ai-easing-emphasized': 'easing',
    '--ai-transform-hover': 'other',
    '--ai-transform-active': 'other',
    '--ai-shadow-hover': 'other',
    '--ai-motion-on': 'ratio',
  },
  defaultValue: defaultMotion,
  support: ['R'],
  emit: (m: MotionValue) => emitMotionAt(m, { R: FACTOR_DEFAULT.R }),
  emitAt: (m: MotionValue, e) => emitMotionAt(m, e),
  normalize: (input): MotionValue => {
    const r = isRecord(input) ? input : {};
    return {
      preset: PRESETS.includes(r.preset as AnimationPreset) ? (r.preset as AnimationPreset) : defaultMotion.preset,
      speed: normalizeSpeed(r.speed),
      enableHoverEffects: typeof r.enableHoverEffects === 'boolean' ? r.enableHoverEffects : defaultMotion.enableHoverEffects,
      reducedMotion: REDUCED.includes(r.reducedMotion as ReducedMotionOption) ? (r.reducedMotion as ReducedMotionOption) : defaultMotion.reducedMotion,
      crossFade: typeof r.crossFade === 'boolean' ? r.crossFade : defaultMotion.crossFade,
    };
  },
  schema: (z: Zod) =>
    z.strictObject({
      preset: z.enum(PRESETS),
      speed: z.number().min(SPEED_RANGE.min).max(SPEED_RANGE.max),
      enableHoverEffects: z.boolean(),
      reducedMotion: z.enum(REDUCED),
      crossFade: z.boolean(),
    }),
});

/**
 * The loop tokens: constants, not scaled by `speed`. A spinner's rotation is essential motion, so reduced motion
 * does not zero it; the shimmer reads the motion switch, so it is `1.5s` when motion is allowed and `0s` otherwise.
 */
const loop = /* @__PURE__ */ constGroup({
  '--ai-duration-loop-spin': /* @__PURE__ */ css.time('0.8s'),
  '--ai-duration-loop-shimmer': /* @__PURE__ */ css.time('calc(1.5s * var(--ai-motion-on))'),
}, 'time');

/** The properties the ambient transition animates on a theme swap or hover (never `all`, never layout). */
const transitionProperties = /* @__PURE__ */ constGroup({
  '--ai-theme-transition-properties': /* @__PURE__ */ css.other('background-color, color, border-color, box-shadow, fill, stroke, outline-color, text-decoration-color'),
});

export const animationGrouped = /* @__PURE__ */ defineGroupedSlice({
  id: 'animation',
  name: '✨ Motion, Transitions & Micro-Animations',
  category: 'Layout Primitives',
  groups: { motion, loop, transitionProperties },
});

export type AnimationSliceGroups = typeof animationGrouped.groups;
/** The animation slice state: `{ motion; loop; transitionProperties }`. */
export type AnimationSliceState = SliceState<AnimationSliceGroups>;
/** An animation override: any subset of the groups; a group replaces the theme's whole. */
export type AnimationSlicePatch = SlicePatch<AnimationSliceGroups>;

// The property read and the spread below sit in annotated calls: a bundler keeps either one at module scope,
// and with it the whole grouped slice and zod.
export const defaultAnimationState: AnimationSliceState = /* @__PURE__ */ (() => animationGrouped.defaultState)();

export function getAnimationVariables(state: AnimationSliceState = defaultAnimationState): Record<string, string> {
  return animationGrouped.theme.getCSSVariables(state);
}

// An object literal (with literal id and name) because the docs generator reads slice id/name statically.
export const AnimationThemeSlice: ThemeSlice<AnimationSliceState, Record<string, string>, AnimationSlicePatch> = /* @__PURE__ */ (() => ({
  ...animationGrouped.theme,
  id: 'animation',
  name: '✨ Motion, Transitions & Micro-Animations',
}))();
