/**
 * The contract table of #1308 step 7, batch 6 (Avatar, Progress, VuMeter): ONE place that names each slice's grouped
 * shape, so a ruling that renames a group is a one-line edit here.
 *
 * Oracles: the arbiter's rulings (Avatar and Progress use `sumGroup`: a tag `round | rounded`, `rounded` carrying the radius
 * step chain `none`..Size5, `round` replacing today's `round: true`; VuMeter needs the new kind `numberGroup`: a clamped
 * number with `min`, `max` and a default), the audit table of the step, and `fixtures/slicesPre1308s7f.json`, the frozen
 * emission of the three flat slices at 66b2c11. Nothing here is read from the grouped implementation.
 *
 * API choices made by the test author (the contract names no group, tag key or leaf):
 *  - Avatar and Progress have ONE group, `corner`, a `sumGroup` whose tag key is `kind`:
 *      `{ kind: 'round' }`                              (the old `round: true`; no other field)
 *      `{ kind: 'rounded', radius: <none | xs..xl> }`   (the old `round: false` plus the radius; `radius` is a bare step,
 *                                                         as a drawer header's `margin` is)
 *    The group is NOT called `shape`: the legacy `shape` key (#1244) must stay a stray key a state drops.
 *    The default is `{ kind: 'round' }` (today `round: true`); the default radius of the `rounded` fiber is `md`.
 *  - VuMeter has ONE group, `thickness`, a `numberGroup` whose value is `{ value: number }`, clamped to `[1, 3]`, default 1.75.
 *  - The grouped slice objects are exported as `avatarGrouped`, `progressGrouped`, `vuMeterGrouped` (as `datePickerGrouped` is).
 *    The registered ids are `avatar`, `progress`, `vumeter`.
 *  - `numberGroup({ var, kind, min, max, default, render })` (`src/theme/groups/numberGroup.ts`): see `numberGroup.law.property.test.ts`.
 *
 * Neither slice uses the spacing scale (the radius and a unitless number), so nothing moves under `densityShift`.
 */
import { SIZE5_STEPS } from '../../theme/scale';
import { sliceOf } from './spacingFields';

export type Batch6Id = 'avatar' | 'progress' | 'vumeter';

/** What the three slices share. */
interface Base {
  id: Batch6Id;
  /** Exported name of the grouped slice object. */
  groupedExport: string;
  /** Exported name of the ThemeSlice object literal (the docs generator reads it statically). */
  themeExport: string;
  /** The prefix of the exported helpers: `default<Name>State`, `get<Name>Variables`. */
  name: string;
  /** Slice file, relative to `src/components`, and the component files that read the slice's variable. */
  sliceFile: string;
  compFiles: string[];
  /** The one group, and the one variable it owns. */
  group: string;
  variable: string;
}

/** Avatar and Progress: a `round | rounded` sum over the radius ladder. */
export interface CornerSpec extends Base {
  id: 'avatar' | 'progress';
  type: 'corner';
  /** The old flat key of the radius step (the baseline fixture's key). */
  flatRadiusKey: 'radius' | 'trackRadius';
}
/** VuMeter: a clamped number. */
export interface NumberSpec extends Base {
  id: 'vumeter';
  type: 'number';
  min: number;
  max: number;
  def: number;
}
export type SliceSpec6 = CornerSpec | NumberSpec;

export const TAG = 'kind';
export const RADII: string[] = ['none', ...SIZE5_STEPS];

export const AVATAR_SPEC: CornerSpec = {
  id: 'avatar', type: 'corner', groupedExport: 'avatarGrouped', themeExport: 'AvatarThemeSlice', name: 'Avatar',
  sliceFile: 'Avatar/AvatarSlice.tsx', compFiles: ['Avatar/Avatar.tsx'], group: 'corner', variable: '--ai-avatar-radius', flatRadiusKey: 'radius',
};
export const PROGRESS_SPEC: CornerSpec = {
  id: 'progress', type: 'corner', groupedExport: 'progressGrouped', themeExport: 'ProgressThemeSlice', name: 'Progress',
  sliceFile: 'Progress/ProgressSlice.tsx', compFiles: ['Progress/Progress.tsx', 'Meter/Meter.tsx'], group: 'corner', variable: '--ai-progress-radius', flatRadiusKey: 'trackRadius',
};
export const VUMETER_SPEC: NumberSpec = {
  id: 'vumeter', type: 'number', groupedExport: 'vuMeterGrouped', themeExport: 'VuMeterThemeSlice', name: 'VuMeter',
  sliceFile: 'VuMeter/VuMeterSlice.tsx', compFiles: ['VuMeter/VuMeter.tsx'], group: 'thickness', variable: '--ai-vumeter-thickness', min: 1, max: 3, def: 1.75,
};
export const CORNERS: CornerSpec[] = [AVATAR_SPEC, PROGRESS_SPEC];
export const SLICES6: SliceSpec6[] = [AVATAR_SPEC, PROGRESS_SPEC, VUMETER_SPEC];

// ------------------------------------------------------------------------------------------------ corner states
/** The states of a corner slice the baseline pins: the round one, and the rounded one at each radius. */
export const CORNER_STATES: string[] = ['round', ...RADII.map((r) => `rounded:${r}`)];
/** The radius a state key names (`round` has none). */
export const radiusOfKey = (key: string): string | undefined => (key === 'round' ? undefined : key.slice('rounded:'.length));

/** The grouped value of a corner state key. */
export function cornerValue(key: string): Record<string, unknown> {
  return key === 'round' ? { [TAG]: 'round' } : { [TAG]: 'rounded', radius: radiusOfKey(key) };
}
/** The grouped value of the OLD flat description `{ round, radius }`, junk kept: a non-boolean `round` is an unknown tag. */
export function cornerRaw(round: unknown, radius: unknown): Record<string, unknown> {
  return { [TAG]: round === true ? 'round' : round === false ? 'rounded' : round, radius };
}

const defaultState = (spec: SliceSpec6): Record<string, unknown> => sliceOf(spec.id).defaultState as Record<string, unknown>;
/** True once the registered slice is grouped (its state holds the group record, not the old flat keys). */
export function isGrouped(spec: SliceSpec6): boolean {
  const d = defaultState(spec);
  return typeof d[spec.group] === 'object' && d[spec.group] !== null;
}

/** The state of a corner key in whichever shape the registered slice has now (the frozen baseline holds in both). */
export function cornerStateFor(spec: CornerSpec, key: string): Record<string, unknown> {
  if (isGrouped(spec)) return { ...defaultState(spec), [spec.group]: cornerValue(key) };
  return key === 'round' ? { ...defaultState(spec), round: true } : { ...defaultState(spec), round: false, [spec.flatRadiusKey]: radiusOfKey(key) };
}

// ------------------------------------------------------------------------------------------------ number states
/**
 * The inputs of the VuMeter baseline: every in-range quarter step, and the inputs a flat state could hold that are clamped or
 * fall back (labels, because NaN and Infinity do not survive JSON).
 */
export const VU_INPUTS: Array<{ key: string; value: unknown }> = [
  ...[1, 1.25, 1.5, 1.75, 2, 2.25, 2.5, 2.75, 3].map((value) => ({ key: String(value), value })),
  { key: '0.999999', value: 0.999999 }, { key: '3.000001', value: 3.000001 }, { key: '0', value: 0 }, { key: '0.5', value: 0.5 },
  { key: '-1', value: -1 }, { key: '4', value: 4 }, { key: '99', value: 99 }, { key: '1e9', value: 1e9 },
  { key: 'NaN', value: NaN }, { key: 'Infinity', value: Infinity }, { key: '-Infinity', value: -Infinity },
  { key: 'string "2"', value: '2' }, { key: 'null', value: null }, { key: 'undefined', value: undefined }, { key: 'true', value: true },
];
/** The in-range inputs (a valid group value). */
export const VU_VALID = VU_INPUTS.slice(0, 9);
/** The baseline's expected number for an input, written from the old rule (clamp a finite number to [1, 3], else 1.75). */
export const vuExpected = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) ? Math.min(3, Math.max(1, value)) : 1.75);

/** The state of a VuMeter input in whichever shape the registered slice has now. */
export function vuStateFor(spec: NumberSpec, value: unknown): Record<string, unknown> {
  return { ...defaultState(spec), [spec.group]: isGrouped(spec) ? { value } : value };
}

// ------------------------------------------------------------------------------------------------ emission
/** The slice's emitted variables for a state, whichever shape the slice has. */
export function emit(spec: SliceSpec6, state: Record<string, unknown>): Record<string, string> {
  return sliceOf(spec.id).getCSSVariables(state as never) as Record<string, string>;
}
/** The emitted variables of a corner state key. */
export const cornerEmitted = (spec: CornerSpec, key: string): Record<string, string> => emit(spec, cornerStateFor(spec, key));
/** The emitted variables of a VuMeter input. */
export const vuEmitted = (spec: NumberSpec, value: unknown): Record<string, string> => emit(spec, vuStateFor(spec, value));
/** The slice's emitted variables at its default state. */
export function defaultEmitted(spec: SliceSpec6): Record<string, string> {
  const s = sliceOf(spec.id);
  return s.getCSSVariables(s.defaultState as never) as Record<string, string>;
}
