/**
 * Step 2b of #1308 (A10, R1b): typed-loosely access to the groups that have a non-empty support, and the pinned
 * support of every group of the animation slice.
 *
 * API choices (test-author, step 2b), all proposals the implementer may rename only through the arbiter:
 *  - a `Group` gains `support: readonly Factor[]` and `emitAt(value, e, ctx?) -> the same record shape as emit` (R1b);
 *    an empty support means `emitAt(v, e) = emit(v)` for every `e`;
 *  - the responsive spacing groups are exported as `paddingGroup` (src/theme/padding.ts), `marginGroup` (margin.ts) and
 *    `radiusGroup` (radius.ts); their value is `ResponsiveModeConfig<Mode>` (`{ base, sm?, md?, lg?, xl? }`, base
 *    required), stored per tier; `emitAt` reads the tier `e.W`;
 *  - the extent units are the group `extentGroup` (src/theme/scale.ts), value `{}`, `emitAt` reads `e.W`;
 *  - the motion group is `animationGrouped.groups.motion`, support `['R']`, and emits `--ai-motion-on` (R1).
 *
 * Read through namespace imports, so these tests compile before the exports exist and fail at run time with a clear
 * message instead of a dead file.
 */
import * as paddingModule from '../../theme/padding';
import * as marginModule from '../../theme/margin';
import * as radiusModule from '../../theme/radius';
import * as scaleModule from '../../theme/scale';
import { motionSlice } from './motionSlice';
import type { Env, Factor } from './factors';

export interface SupportedGroup {
  readonly vars: readonly string[];
  readonly defaultValue: unknown;
  readonly support: readonly Factor[];
  emit(value: unknown): Record<string, string | null>;
  emitAt(value: unknown, e: Env): Record<string, string | null>;
  normalize(input: unknown): unknown;
  schema(z: unknown): { safeParse(x: unknown): { success: boolean } };
}

function need(mod: object, name: string, file: string): SupportedGroup {
  const g = (mod as Record<string, unknown>)[name] as SupportedGroup | undefined;
  if (!g) throw new Error(`${file} does not export \`${name}\` (A10: the group with support {W})`);
  return g;
}

export const paddingGroup = () => need(paddingModule, 'paddingGroup', 'src/theme/padding.ts');
export const marginGroup = () => need(marginModule, 'marginGroup', 'src/theme/margin.ts');
export const radiusGroup = () => need(radiusModule, 'radiusGroup', 'src/theme/radius.ts');
export const extentGroup = () => need(scaleModule, 'extentGroup', 'src/theme/scale.ts');
export const motionGroupWithSupport = () => motionSlice().groups.motion as unknown as SupportedGroup;

/** The group names, and the support each must declare (A10 migration list, R1: loop is constant). */
export const PINNED_SUPPORT: ReadonlyArray<{ name: string; get: () => SupportedGroup; support: readonly Factor[] }> = [
  { name: 'padding', get: paddingGroup, support: ['W'] },
  { name: 'margin', get: marginGroup, support: ['W'] },
  { name: 'radius', get: radiusGroup, support: ['W'] },
  { name: 'extent', get: extentGroup, support: ['W'] },
  { name: 'animation.motion', get: motionGroupWithSupport, support: ['R'] },
  { name: 'animation.loop', get: () => motionSlice().groups.loop as unknown as SupportedGroup, support: [] },
  { name: 'animation.transitionProperties', get: () => motionSlice().groups.transitionProperties as unknown as SupportedGroup, support: [] },
];
