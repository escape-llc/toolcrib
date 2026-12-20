/**
 * Step 2b of #1308: the motion section as an oracle, `e -> variables`, written from the contract (A3 as restated by A10
 * and R1), never from the code under test. The computed values are the step 2 group's own `emit` of the same state with
 * reducedMotion `never` (T25/T35 and the previous defaults are tested elsewhere); what this file adds is WHEN they apply.
 */
import { motionGroup, type MotionState } from './motionSlice';
import type { Env } from './factors';

/** The zero form (A3, R1): durations `0s`, easings `linear`, hover vars `none`, and the switch `--ai-motion-on` at 0. */
export const ZERO_FORM: Readonly<Record<string, string>> = {
  '--ai-duration-fast': '0s', '--ai-duration-normal': '0s', '--ai-duration-slow': '0s',
  '--ai-easing': 'linear', '--ai-easing-emphasized': 'linear',
  '--ai-transform-hover': 'none', '--ai-transform-active': 'none', '--ai-shadow-hover': 'none',
  '--ai-motion-on': '0',
};

/** The loop group (R1): constants, with empty support. Spin is never zeroed (owner Q1); shimmer reads the switch. */
export const LOOP: Readonly<Record<string, string>> = {
  '--ai-duration-loop-spin': '0.8s',
  '--ai-duration-loop-shimmer': 'calc(1.5s * var(--ai-motion-on))',
};

/** Is the zero form in force at `e` for this state? (`none`, `always`, or `auto` with the OS asking to reduce.) */
export const isZero = (s: MotionState, e: Pick<Env, 'R'>): boolean =>
  s.preset === 'none' || s.reducedMotion === 'always' || (s.reducedMotion === 'auto' && e.R === 'reduce');

export const computedForm = (s: MotionState): Record<string, string> => ({
  ...(motionGroup().emit({ ...s, reducedMotion: 'never' }) as Record<string, string>),
  '--ai-motion-on': '1',
});

export const motionAt = (s: MotionState, e: Pick<Env, 'R'>): Record<string, string> => (isZero(s, e) ? { ...ZERO_FORM } : computedForm(s));
