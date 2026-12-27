/**
 * LAWS.md T95 (a variable accepts only values of its kind, checked by `tsc`) for the `time` and `easing` kinds.
 * Step 2 of #1308 (contract A1, Kinds): two new phantom kinds, `time` (`<n>ms`, `<n>s`, or a var()/calc() of these) and
 * `easing` (`linear` or a cubic-bezier), type-level only, as in step 1b (see groupKinds.law.test.ts).
 *
 * API choice (test-author): `css.time(s)` and `css.easing(s)` constructors in `cssKinds.ts`, `VarKind` gains
 * `'time' | 'easing'`. The slice's variables keep those kinds through `emit`'s return type:
 *   motion: --ai-duration-{fast,normal,slow} are `Css<'time'>`, --ai-easing and --ai-easing-emphasized are `Css<'easing'>`;
 *   loop:   --ai-duration-loop-{spin,shimmer} are `Css<'time'>`.
 *
 * The type errors are the test: these lines FAIL `tsc` until the kinds exist (deliberate, listed in the step report):
 * `css.time`/`css.easing` do not exist, and the `Is<>` lines mismatch while the kinds are erased.
 */
import { describe, it, expect } from 'vitest';
import { css, type Css } from '../theme/cssKinds';
import { constGroup } from '../theme/groups/constGroup';
import { animationGrouped } from '../theme/animation';
import { motionSlice } from './testUtils/motionSlice';

type Is<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
type EmitOf<G> = G extends { emit: (...a: never[]) => infer R } ? R : never;

const time = constGroup({ '--k-t': css.time('220ms') });
const easing = constGroup({ '--k-e': css.easing('linear') });

export const timeKept: Is<Exclude<EmitOf<typeof time>['--k-t'], null>, Css<'time'>> = true;
export const easingKept: Is<Exclude<EmitOf<typeof easing>['--k-e'], null>, Css<'easing'>> = true;

// A kind is not interchangeable with another: a length is not a time, a time is not an easing.
// @ts-expect-error a length is not a time
export const lengthAsTime: Css<'time'> = css.length('1px');
// @ts-expect-error a time is not an easing
export const timeAsEasing: Css<'easing'> = css.time('1s');
// @ts-expect-error an easing is not a time
export const easingAsTime: Css<'time'> = css.easing('linear');

describe('motion kinds: a kind is a cast, so emission is the string given', () => {
  it('css.time and css.easing are identity casts', () => {
    expect(css.time('0.8s')).toBe('0.8s');
    expect(css.easing('cubic-bezier(0.4, 0, 0.2, 1)')).toBe('cubic-bezier(0.4, 0, 0.2, 1)');
  });
  it('the slice exists (its var kinds are the Is<> lines on the real groups below)', () => {
    expect(motionSlice().groups.loop.vars.length).toBe(2);
  });
});

// The real groups, through their own emit types (compile-time only). These fail `tsc` until `animationGrouped` exists with the kinds.
type Real = typeof animationGrouped.groups;
type Out<G extends keyof Real, V extends string> = Exclude<EmitOf<Real[G]>[V & keyof EmitOf<Real[G]>], null>;
export const durationIsTime: Is<Out<'motion', '--ai-duration-fast' | '--ai-duration-normal' | '--ai-duration-slow'>, Css<'time'>> = true;
export const easingIsEasing: Is<Out<'motion', '--ai-easing' | '--ai-easing-emphasized'>, Css<'easing'>> = true;
export const loopIsTime: Is<Out<'loop', '--ai-duration-loop-spin' | '--ai-duration-loop-shimmer'>, Css<'time'>> = true;
