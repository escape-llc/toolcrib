/**
 * Shared fixture for the #1244 Avatar round + radius ladder tests.
 *
 * Oracles (nothing here is read from the implementation): the contract in
 * issue #1244 and its step-0b rulings: slice id `avatar`, state keys `radius`
 * and `round`, output variable `--ai-avatar-radius` (the variable the Avatar
 * component reads today in `var(--ai-avatar-radius, 50%)`), defaults
 * `{ radius: 'md', round: true }`, `round` wins with the exact string `50%`,
 * otherwise `resolveSize('radius', step, 1)` where `none` is `0`.
 */
import { SIZE5_STEPS } from '../../theme/scale';
import { sliceOf, REM_LITERAL } from './spacingFields';
import { cornerRaw } from './slicesBatch6';

export { sliceOf, REM_LITERAL };

/**
 * #1308 step 7, batch 6: the slice is grouped, one `corner` sum (`{ kind: 'round' }` | `{ kind: 'rounded', radius }`; see
 * `slicesBatch6.ts`). `radiusKey` and `roundKey` now name the keys of the OLD flat DESCRIPTION the helpers below still take
 * (`{ round, radius }`, junk allowed): each helper turns it into the corner value with `cornerRaw`, the old rule written as a tag
 * (`round: true` is `round`, `round: false` is `rounded`, any other `round` is an unknown tag, which is the default, round).
 */
export const AVATAR = { slice: 'avatar', group: 'corner', radiusKey: 'radius', roundKey: 'round', variable: '--ai-avatar-radius' } as const;
/** The Theme Editor's option order. */
export const AVATAR_VALUES: string[] = ['none', ...SIZE5_STEPS];
export const AVATAR_STEPS: string[] = [...SIZE5_STEPS];
export const ROUND_VALUE = '50%';

type Rec = Record<string, unknown>;

/** The avatar slice's variables for the flat description `over` (an absent `round` is the default, true). */
export function avatarVars(over: Rec): Record<string, string> {
  const s = sliceOf(AVATAR.slice);
  return s.getCSSVariables({ ...(s.defaultState as Rec), [AVATAR.group]: cornerRaw(over.round, over.radius) } as never) as Record<string, string>;
}
/** The avatar radius value for `over` merged onto the default state; throws when absent. */
export function avatarRadius(over: Rec): string {
  const v = avatarVars(over)[AVATAR.variable];
  if (typeof v !== 'string' || v === '') throw new Error(`${AVATAR.variable} missing from the avatar slice output`);
  return v;
}
/** The value for a flat description given WITHOUT the default merged in (a persisted state); the state itself holds no other group. */
export function avatarRadiusRaw(state: Rec): string {
  const v = (sliceOf(AVATAR.slice).getCSSVariables({ [AVATAR.group]: cornerRaw(state.round, state.radius) } as never) as Record<string, string>)[AVATAR.variable];
  if (typeof v !== 'string' || v === '') throw new Error(`${AVATAR.variable} missing from the avatar slice output`);
  return v;
}

/** Values that are neither a Size5 step nor `none`: they must fall back to the default radius. */
export function unknownRadius(): unknown[] {
  return ['circle', 'rounded-square', 'square', 'sharp', 'pill', '', 'MD', ' md', 'md ', 'huge', 'auto', 'null', 'undefined', undefined, null, 0, 3, true, false, {}, [], 'constructor', '__proto__', 'toString'];
}
/** Values for `round` that are not a boolean: they must become the default (true). */
export function nonBooleanRound(): unknown[] {
  return ['false', 'true', '', 'no', 0, 1, -1, NaN, null, undefined, {}, [], [false], 'md', 'none'];
}
