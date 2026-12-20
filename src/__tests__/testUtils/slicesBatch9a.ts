/**
 * The contract table of #1308 step 7, batch 9a (typography, viewport, livingColor): ONE place that names each slice's grouped
 * shape, so a ruling that renames a group or moves a bound is a one-line edit here.
 *
 * Oracles: the arbiter's brief (the three hand-written global slices become `defineGroupedSlice`: typography = two
 * `choiceGroup`s and two `numberGroup`s, `masterFontSize` also driving the eight font-size ladder variables; viewport = a
 * `sumGroup` with tag `mode` over auto | manual | none whose `auto` and `manual` fibers carry the four insets as `numberGroup`;
 * livingColor = a `sumGroup` with tag `enabled` over on | off whose `on` fiber carries the duration as a `numberGroup`),
 * `fixtures/slicesPre1308s7i.json` (the frozen emission of the three flat slices at 83b2e19) and LAWS T29 (viewport insets are
 * finite, non-negative lengths). Nothing here is read from the grouped implementation.
 *
 * API choices made by the test author (the brief names the kinds and the variables, not the groups):
 *  - typography: groups, in this order,
 *      `fontFamily`      a `choiceGroup`, field `family`: `{ family: 'system' | 'serif' | 'monospace' }`, default `system`; owns `--ai-font-sans`;
 *      `monoFamily`      a `choiceGroup`, field `family`: `{ family: 'system' | 'cascadia' | 'fira' | 'courier' }`, default `system`; owns `--ai-font-mono`;
 *      `masterFontSize`  a `numberGroup`, value `{ value }`, default `defaultParameters.masterFontSize` (16); owns NINE variables:
 *                        `--ai-font-size-base` (`<n>px`), `--ai-font-size-control-sm|md|lg` and the five ladder variables
 *                        `--ai-font-size-xs|sm|md|lg|xl` (`fontSizeVariables(n)`, control sm|md|lg = ladder xs|md|lg);
 *      `baseLineHeight`  a `numberGroup`, value `{ value }`, default 1.5; owns `--ai-line-height` (`<n>`).
 *    Exported as `typographyGrouped`; the registered id is `typography`.
 *  - viewport: ONE group, `inset`, a `sumGroup` with tag `mode`:
 *      `{ mode: 'auto',   top, right, bottom, left }`   four bare numbers (rem): the minimum under the platform's `env()` value;
 *      `{ mode: 'manual', top, right, bottom, left }`   four bare numbers (rem): the value itself;
 *      `{ mode: 'none' }`                               no field; the four insets are `0rem`.
 *    The four numbers are `numberGroup`s seen through `leafGroup(g, 'value')` (a bare number in the sum's value, as Avatar's
 *    radius is a bare step); the sum holds them as it holds any shared group, so NO change to `sumGroup` is needed. Default
 *    `{ mode: 'auto', top: 0, right: 0, bottom: 0, left: 0 }`. Owns the four `--ai-viewport-inset-*` variables in every case.
 *    Exported as `viewportGrouped`; the registered id is `viewport`.
 *  - livingColor: ONE group, `loop`, a `sumGroup` with tag `enabled`:
 *      `{ enabled: 'on', duration }`   the duration (seconds) is a bare number (`numberGroup` through `leafGroup`);
 *      `{ enabled: 'off' }`            no field.
 *    Default `{ enabled: 'on', duration: 6 }`. Owns `--ai-living-color-duration` and `--ai-living-color-easing` in both cases.
 *    Exported as `livingColorGrouped`; the registered id is `livingColor`.
 *  - THE ONE CHANGE to an existing kind: `numberGroup` gains a MULTI-VARIABLE form,
 *      `numberGroup({ vars: { '--a': 'length', '--b': 'ratio' }, min, max, default, render: (n) => ({ '--a': css.length(..), '--b': css.ratio(..) }) })`
 *    (the `vars` record maps each owned variable to its kind, `render` returns the whole record), because `masterFontSize` drives
 *    nine variables and today's `numberGroup` owns exactly one. The single-variable form (`var`, `kind`, `render` returning one
 *    value) is unchanged: VuMeter keeps it. Everything else about the kind (value `{ value }`, clamp to `[min, max]`, a
 *    non-finite or non-number input is the DEFAULT, `-0` is `0`, no chain) is the same for both forms.
 *  - the numeric bounds are not in the contract: they are the test author's choice, marked unsourced (tier U), and are the
 *    constants below, so a ruling is a one-line edit. `MASTER` 6..72 is the widest master the font ladder tests exercise
 *    (`scaleFontSize.law`: a sweep of every whole master 6..72), `INSET` min 0 is LAWS T29, the rest are widened editor ranges.
 */
import { SIZE5_STEPS } from '../../theme/scale';
import { sliceOf } from './spacingFields';

export { sliceOf };

export type Batch9aId = 'typography' | 'viewport' | 'livingColor';

export interface Bounds { min: number; max: number; def: number }
/** Unsourced bounds (see the header). `def` is the flat slice's default. */
export const MASTER: Bounds = { min: 6, max: 72, def: 16 };
export const LINE_HEIGHT: Bounds = { min: 1, max: 3, def: 1.5 };
export const INSET: Bounds = { min: 0, max: 24, def: 0 };
export const DURATION: Bounds = { min: 1, max: 60, def: 6 };

export interface SliceSpec9a {
  id: Batch9aId;
  /** Exported name of the grouped slice object. */
  groupedExport: string;
  /** Exported name of the ThemeSlice object literal (the docs generator reads it statically). */
  themeExport: string;
  /** The prefix of the exported helpers: `default<Name>State`, `get<Name>Variables`. */
  name: string;
  /** Slice file, relative to `src`. */
  sliceFile: string;
  /** Groups in order, and every variable the slice owns. */
  groups: string[];
  variables: string[];
}

export const MASTER_VARS: string[] = [
  '--ai-font-size-base', '--ai-font-size-control-sm', '--ai-font-size-control-md', '--ai-font-size-control-lg',
  ...SIZE5_STEPS.map((s) => `--ai-font-size-${s}`),
];
export const INSET_VARS: string[] = ['--ai-viewport-inset-top', '--ai-viewport-inset-right', '--ai-viewport-inset-bottom', '--ai-viewport-inset-left'];
export const LIVING_VARS: string[] = ['--ai-living-color-duration', '--ai-living-color-easing'];

export const TYPOGRAPHY_SPEC: SliceSpec9a = {
  id: 'typography', groupedExport: 'typographyGrouped', themeExport: 'TypographyThemeSlice', name: 'Typography',
  sliceFile: 'theme/typography.tsx', groups: ['fontFamily', 'monoFamily', 'masterFontSize', 'baseLineHeight'],
  variables: ['--ai-font-sans', '--ai-font-mono', ...MASTER_VARS, '--ai-line-height'],
};
export const VIEWPORT_SPEC: SliceSpec9a = {
  id: 'viewport', groupedExport: 'viewportGrouped', themeExport: 'ViewportThemeSlice', name: 'Viewport',
  sliceFile: 'theme/viewport.ts', groups: ['inset'], variables: INSET_VARS,
};
export const LIVING_SPEC: SliceSpec9a = {
  id: 'livingColor', groupedExport: 'livingColorGrouped', themeExport: 'LivingColorThemeSlice', name: 'LivingColor',
  sliceFile: 'theme/livingColor.tsx', groups: ['loop'], variables: LIVING_VARS,
};
export const SLICES9A: SliceSpec9a[] = [TYPOGRAPHY_SPEC, VIEWPORT_SPEC, LIVING_SPEC];

export const DEFAULTS: Record<Batch9aId, Record<string, unknown>> = {
  typography: { fontFamily: { family: 'system' }, monoFamily: { family: 'system' }, masterFontSize: { value: 16 }, baseLineHeight: { value: 1.5 } },
  viewport: { inset: { mode: 'auto', top: 0, right: 0, bottom: 0, left: 0 } },
  livingColor: { loop: { enabled: 'on', duration: 6 } },
};

// ------------------------------------------------------------------------------------------------ typography states
export const FONT_FAMILIES = ['system', 'serif', 'monospace'] as const;
export const MONO_FAMILIES = ['system', 'cascadia', 'fira', 'courier'] as const;
export const MASTER_GRID: number[] = [12, 13, 14.6, 16, 18, 20, 24];
export const LINE_HEIGHT_GRID: number[] = [1.2, 1.3, 1.5, 1.8, 2];

export interface TypoState { key: string; font: unknown; mono: unknown; master: unknown; lh: unknown; omitMono?: boolean }
/** Every typography state the baseline pins. */
export const TYPOGRAPHY_STATES: TypoState[] = [
  ...FONT_FAMILIES.flatMap((font) => MONO_FAMILIES.map((mono) => ({ key: `fam:${font}:${mono}`, font, mono, master: 16, lh: 1.5 }))),
  ...MASTER_GRID.map((master) => ({ key: `master:${master}`, font: 'system', mono: 'system', master, lh: 1.5 })),
  ...LINE_HEIGHT_GRID.map((lh) => ({ key: `lh:${lh}`, font: 'system', mono: 'system', master: 16, lh })),
  { key: 'custom', font: 'serif', mono: 'courier', master: 20, lh: 1.8 },
  { key: 'mono', font: 'monospace', mono: 'fira', master: 12, lh: 1.2 },
  // the flat slice fell back to the default stack for a font of no preset, and for a saved state that predates `monoFamily`
  { key: 'bad-font', font: 'comic-sans', mono: 'system', master: 16, lh: 1.5 },
  { key: 'bad-mono', font: 'system', mono: 'comic-mono', master: 16, lh: 1.5 },
  { key: 'no-mono', font: 'system', mono: undefined, master: 16, lh: 1.5, omitMono: true },
];
export const TYPOGRAPHY_BAD = ['bad-font', 'bad-mono', 'no-mono'] as const;
export const TYPOGRAPHY_DEFAULT_KEY = 'fam:system:system';

// ------------------------------------------------------------------------------------------------ viewport states
export const MODES = ['auto', 'manual', 'none'] as const;
/** The inset tuples (top, right, bottom, left) the baseline pins; `none` ignores them. */
export const TUPLES: Array<[number, number, number, number]> = [
  [0, 0, 0, 0], [2.5, 0, 0, 0], [2.5, 0.25, 1, 0], [0, 0, 0, 1], [6, 6, 6, 6], [0.25, 0.5, 0.75, 1], [3, 3, 3, 3],
  // one quarter rem on one side (what one press of an editor slider writes)
  [0.25, 0, 0, 0], [0, 0.25, 0, 0], [0, 0, 0.25, 0], [0, 0, 0, 0.25],
];
export const viewportKey = (mode: string, t: readonly number[]): string => `${mode}|${t.join(',')}`;
export interface ViewportState { key: string; mode: unknown; top?: unknown; right?: unknown; bottom?: unknown; left?: unknown }
/** The junk a stored state could hold in an inset: a negative, a NaN, an Infinity, a missing number. */
export const BAD_INSETS = { top: -3, right: NaN, bottom: Infinity, left: undefined } as const;
export const VIEWPORT_STATES: ViewportState[] = [
  ...MODES.flatMap((mode) => TUPLES.map((t) => ({ key: viewportKey(mode, t), mode, top: t[0], right: t[1], bottom: t[2], left: t[3] }))),
  { key: 'bad-auto', mode: 'auto', ...BAD_INSETS },
  { key: 'bad-manual', mode: 'manual', ...BAD_INSETS },
  // a persisted state without a mode is auto, and a mode of no kind is auto (zero insets, so the same in either reading)
  { key: 'no-mode', mode: undefined, top: 0 },
  { key: 'bad-mode', mode: 'bogus', top: 0, right: 0, bottom: 0, left: 0 },
];
export const VIEWPORT_BAD = ['bad-auto', 'bad-manual', 'no-mode', 'bad-mode'] as const;
export const VIEWPORT_DEFAULT_KEY = viewportKey('auto', [0, 0, 0, 0]);

// ------------------------------------------------------------------------------------------------ living color states
export const DURATION_GRID: number[] = [2, 4, 6, 7, 8, 12, 20];
export const livingKey = (enabled: string, duration: number): string => `${enabled}|${duration}`;
export interface LivingState { key: string; enabled: unknown; duration: unknown }
export const LIVING_STATES: LivingState[] = [
  ...DURATION_GRID.map((duration) => ({ key: livingKey('on', duration), enabled: 'on', duration })),
  { key: livingKey('off', 6), enabled: 'off', duration: 6 },
  { key: livingKey('off', 8), enabled: 'off', duration: 8 },
  // the flat slice read anything but `off` as on
  { key: 'bad-enabled', enabled: 'maybe', duration: 6 },
];
export const LIVING_BAD = ['bad-enabled'] as const;
export const LIVING_DEFAULT_KEY = livingKey('on', 6);

// ------------------------------------------------------------------------------------------------ the two shapes
const defaultState = (id: Batch9aId): Record<string, unknown> => sliceOf(id).defaultState as Record<string, unknown>;
/** True once the registered slice is grouped (its state holds the group records, not the old flat keys). */
export function isGrouped(spec: SliceSpec9a): boolean {
  const d = defaultState(spec.id);
  return typeof d[spec.groups[0]] === 'object' && d[spec.groups[0]] !== null;
}

/** The typography state in whichever shape the registered slice has now. */
export function typographyState(s: TypoState): Record<string, unknown> {
  if (isGrouped(TYPOGRAPHY_SPEC)) {
    return {
      fontFamily: { family: s.font },
      ...(s.omitMono ? {} : { monoFamily: { family: s.mono } }),
      masterFontSize: { value: s.master },
      baseLineHeight: { value: s.lh },
    };
  }
  return { fontFamily: s.font, ...(s.omitMono ? {} : { monoFamily: s.mono }), masterFontSize: s.master, baseLineHeight: s.lh };
}
/** The viewport state in whichever shape the registered slice has now. */
export function viewportState(s: ViewportState): Record<string, unknown> {
  const { key: _key, ...fields } = s;
  return isGrouped(VIEWPORT_SPEC) ? { inset: fields } : fields;
}
/** The living color state in whichever shape the registered slice has now. */
export function livingState(s: LivingState): Record<string, unknown> {
  return isGrouped(LIVING_SPEC) ? { loop: { enabled: s.enabled, duration: s.duration } } : { enabled: s.enabled, duration: s.duration };
}

export const STATES: Record<Batch9aId, Array<{ key: string }>> = { typography: TYPOGRAPHY_STATES, viewport: VIEWPORT_STATES, livingColor: LIVING_STATES };
export const DEFAULT_KEY: Record<Batch9aId, string> = { typography: TYPOGRAPHY_DEFAULT_KEY, viewport: VIEWPORT_DEFAULT_KEY, livingColor: LIVING_DEFAULT_KEY };
export const BAD_KEYS: Record<Batch9aId, readonly string[]> = { typography: TYPOGRAPHY_BAD, viewport: VIEWPORT_BAD, livingColor: LIVING_BAD };

/** The state of a baseline key, in the current shape. */
export function stateOfKey(spec: SliceSpec9a, key: string): Record<string, unknown> {
  if (spec.id === 'typography') return typographyState(TYPOGRAPHY_STATES.find((s) => s.key === key)!);
  if (spec.id === 'viewport') return viewportState(VIEWPORT_STATES.find((s) => s.key === key)!);
  return livingState(LIVING_STATES.find((s) => s.key === key)!);
}

/** The slice's emitted variables for a state, whichever shape the slice has. */
export function emit(spec: SliceSpec9a, state: Record<string, unknown>): Record<string, string> {
  return sliceOf(spec.id).getCSSVariables(state as never) as Record<string, string>;
}
export const emitKey = (spec: SliceSpec9a, key: string): Record<string, string> => emit(spec, stateOfKey(spec, key));
/** The slice's emitted variables at its default state. */
export function defaultEmitted(spec: SliceSpec9a): Record<string, string> {
  const s = sliceOf(spec.id);
  return s.getCSSVariables(s.defaultState as never) as Record<string, string>;
}
