/**
 * Step 2 of #1308 (motion domain): typed-loosely access to the grouped `animation` slice.
 *
 * API choice (test-author, step 2): the grouped slice is the named export `animationGrouped` of
 * `src/theme/animation.tsx` (same convention as `cardGrouped`, `tableGrouped`), with groups
 * `motion`, `loop` and `transitionProperties` (contract A1). `loop` and `transitionProperties` are
 * unit groups (`constGroup`, value `{}`), like drawer's `motion`.
 *
 * It is read through a namespace import and a structural type, so these tests compile before the
 * export exists and fail at run time with a clear message instead.
 */
import * as animationModule from '../../theme/animation';
import type { Group } from '../../theme/groupedSlice';

export interface MotionState {
  preset: 'none' | 'subtle' | 'smooth' | 'snappy' | 'spring';
  speed: number;
  enableHoverEffects: boolean;
  reducedMotion: 'auto' | 'always' | 'never';
  crossFade: boolean;
}

export interface GroupLike {
  readonly vars: readonly string[];
  readonly defaultValue: unknown;
  emit(value: unknown): Record<string, string | null>;
  normalize(input: unknown): unknown;
  schema(z: unknown): { safeParse(x: unknown): { success: boolean } };
}

export interface MotionSliceLike {
  readonly id: string;
  readonly groups: { motion: GroupLike; loop: GroupLike; transitionProperties: GroupLike } & Record<string, GroupLike>;
  readonly defaultState: { motion: MotionState; loop: unknown; transitionProperties: unknown };
  emit(state: unknown): Record<string, string | null>;
  normalizeState(input: unknown): unknown;
}

export function motionSlice(): MotionSliceLike {
  const s = (animationModule as unknown as { animationGrouped?: MotionSliceLike }).animationGrouped;
  if (!s) throw new Error('src/theme/animation.tsx does not export `animationGrouped` (contract A1: a grouped slice)');
  return s;
}

export const motionGroup = () => motionSlice().groups.motion as unknown as Group<MotionState, string, boolean>;

export const PRESETS = ['none', 'subtle', 'smooth', 'snappy', 'spring'] as const;
export const SPEEDS = [0.5, 0.6, 0.75, 1, 1.25, 1.5, 1.9, 2] as const;

export function motionState(over: Partial<MotionState> = {}): MotionState {
  return { preset: 'smooth', speed: 1, enableHoverEffects: true, reducedMotion: 'never', crossFade: false, ...over };
}

/** `220ms` -> 220, `0s` -> 0; throws on anything else (never a silent NaN). */
export function ms(value: string | null | undefined): number {
  const m = /^(\d+(?:\.\d+)?)(ms|s)$/.exec((value ?? '').trim());
  if (!m) throw new Error(`not a duration: ${JSON.stringify(value)}`);
  return m[2] === 's' ? Number(m[1]) * 1000 : Number(m[1]);
}

/** Parses `cubic-bezier(a, b, c, d)` into its four numbers; throws when it is not one. */
export function bezier(value: string): [number, number, number, number] {
  const m = /^cubic-bezier\(\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*\)$/.exec(value.trim());
  if (!m) throw new Error(`not a cubic-bezier: ${JSON.stringify(value)}`);
  return [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])];
}
