/**
 * The contract table of #1308 step 7, batch 7 (RadioGroup, Slider): ONE place that names each slice's grouped shape, so a
 * ruling that renames a group is a one-line edit here.
 *
 * Oracles: the arbiter's brief (RadioGroup: `gap` is a `spacingGroup` of two sites, so it moves with `densityShift` (D1);
 * `dotSize` is a `scaleGroup` of the control domain, two sites, axis `step`, no density move. Slider: `trackHeight` is a
 * thickness-domain step group; `thumbShape x thumbSize` is ONE coupled `sumGroup` tagged by the shape, each case carrying the
 * thumbSize ladder; `detents` is a `choiceGroup` off | on; no density move for Slider), the audit table of the step, and
 * `fixtures/slicesPre1308s7g.json`, the frozen emission of the two flat slices at 6660b33. Nothing here is read from the
 * grouped implementation.
 *
 * API choices made by the test author (the brief names no group, tag key or leaf):
 *  - RadioGroup: groups `gap` (`{ step }`, Size5, default `md`) and `dotSize` (`{ step }`, Size3, default `md`). Exported as
 *    `radioGroupGrouped`; the registered id is `radiogroup`.
 *  - Slider: groups, in this order,
 *      `trackHeight`  `{ step }`, Size3, default `md`, thickness domain, axis `step`;
 *      `thumb`        a `sumGroup` whose tag key is `shape`:
 *                       `{ shape: 'round', size: <sm|md|lg> }`   `{ shape: 'cap', size: <sm|md|lg> }`
 *                     `size` is a bare step (a `leafGroup` of a control-domain `scaleGroup`, as a drawer header's `margin` is),
 *                     present in BOTH cases; the default is `{ shape: 'round', size: 'md' }`. The group owns all six thumb
 *                     variables in both cases; a flip is a whole-value `set` (the editor carries the size across);
 *      `detents`      a `choiceGroup` whose one field is `mode`: `{ mode: 'off' | 'on' }`, default `off`.
 *    The tag key is `shape` (the old `thumbShape`), the group `thumb`, because the brief says only "tag thumbShape" and "each
 *    branch carries the thumbSize ladder". Exported as `sliderGrouped`; the registered id is `slider`.
 *
 * The two slices are checked as groups of single-step rows (`STEP_ROWS`: RadioGroup.gap, RadioGroup.dotSize,
 * Slider.trackHeight), the coupled `thumb` sum and the `detents` choice.
 */
import { SIZE3_STEPS, SIZE5_STEPS } from '../../theme/scale';
import { sliceOf } from './spacingFields';

export { sliceOf };

export type Batch7Id = 'radiogroup' | 'slider';

export const S5: string[] = [...SIZE5_STEPS];
export const S3: string[] = [...SIZE3_STEPS];

export interface SliceSpec7 {
  id: Batch7Id;
  /** Exported name of the grouped slice object. */
  groupedExport: string;
  /** Exported name of the ThemeSlice object literal (the docs generator reads it statically). */
  themeExport: string;
  /** The prefix of the exported helpers: `default<Name>State`, `get<Name>Variables`. */
  name: string;
  /** Slice file and the component files that read the slice's variables, relative to `src/components`. */
  sliceFile: string;
  compFiles: string[];
  /** Groups in order, and every variable the slice owns. */
  groups: string[];
  variables: string[];
}

export const RADIOGROUP_SPEC: SliceSpec7 = {
  id: 'radiogroup', groupedExport: 'radioGroupGrouped', themeExport: 'RadioGroupThemeSlice', name: 'RadioGroup',
  sliceFile: 'Form/RadioGroupSlice.tsx', compFiles: ['Form/RadioGroup.tsx'], groups: ['gap', 'dotSize'],
  variables: ['--ai-radiogroup-gap-horizontal', '--ai-radiogroup-gap-vertical', '--ai-radiogroup-dot-size', '--ai-radiogroup-dot-inner-size'],
};

export const THUMB_VARS: string[] = [
  '--ai-slider-thumb-size', '--ai-slider-thumb-width', '--ai-slider-thumb-height',
  '--ai-slider-thumb-radius', '--ai-slider-thumb-face', '--ai-slider-thumb-face-vertical',
];
export const SLIDER_SPEC: SliceSpec7 = {
  id: 'slider', groupedExport: 'sliderGrouped', themeExport: 'SliderThemeSlice', name: 'Slider',
  sliceFile: 'Form/SliderSlice.tsx', compFiles: ['Form/Slider.tsx', 'Form/RangeSlider.tsx', 'Form/sliderStyles.ts'], groups: ['trackHeight', 'thumb', 'detents'],
  variables: ['--ai-slider-track-height', ...THUMB_VARS, '--ai-slider-detents'],
};
export const SLICES7: SliceSpec7[] = [RADIOGROUP_SPEC, SLIDER_SPEC];

/** The slice's registered ids that move under `densityShift` (D1): RadioGroup's `gap` only. */
export const SPACING_IDS: Batch7Id[] = ['radiogroup'];

// ------------------------------------------------------------------------------------------------ single-step rows
export interface StepRow {
  slice: SliceSpec7;
  /** The group in the grouped state; its value is `{ step }`. */
  group: string;
  /** The old flat state key (the baseline's key). */
  flatField: string;
  values: string[];
  def: string;
  /** The variables the group owns. */
  variables: string[];
  /** The unit every site reads. */
  unit: 'space' | 'control' | 'thickness';
  /** On the spacing scale and axis: moves with `densityShift` (D1). */
  spacing: boolean;
  title: string;
  /** The key of the baseline state that holds this row's `value` with every other field at its default. */
  frozenKey: (value: string) => string;
}

export const STEP_ROWS: StepRow[] = [
  {
    slice: RADIOGROUP_SPEC, group: 'gap', flatField: 'gap', values: S5, def: 'md',
    variables: ['--ai-radiogroup-gap-horizontal', '--ai-radiogroup-gap-vertical'], unit: 'space', spacing: true,
    title: 'radiogroup.gap', frozenKey: (v) => `${v}|md`,
  },
  {
    slice: RADIOGROUP_SPEC, group: 'dotSize', flatField: 'dotSize', values: S3, def: 'md',
    variables: ['--ai-radiogroup-dot-size', '--ai-radiogroup-dot-inner-size'], unit: 'control', spacing: false,
    title: 'radiogroup.dotSize', frozenKey: (v) => `md|${v}`,
  },
  {
    slice: SLIDER_SPEC, group: 'trackHeight', flatField: 'trackHeight', values: S3, def: 'md',
    variables: ['--ai-slider-track-height'], unit: 'thickness', spacing: false,
    title: 'slider.trackHeight', frozenKey: (v) => `${v}|round|md|off`,
  },
];
export const rowOf = (id: Batch7Id, group: string): StepRow => STEP_ROWS.find((r) => r.slice.id === id && r.group === group)!;
export const stepValue = (value: string): { step: string } => ({ step: value });

// ------------------------------------------------------------------------------------------------ the slider's thumb and detents
export const SHAPES = ['round', 'cap'] as const;
export const THUMB_TAG = 'shape';
export const DETENT_MODES = ['off', 'on'] as const;

export const thumbValue = (shape: string, size: string): { shape: string; size: string } => ({ [THUMB_TAG]: shape, size }) as { shape: string; size: string };
/** The baseline key of one slider state: `<trackHeight>|<shape>|<size>|<detents>`. */
export const sliderKey = (track: string, shape: string, size: string, detents: string): string => `${track}|${shape}|${size}|${detents}`;
export const radioKey = (gap: string, dot: string): string => `${gap}|${dot}`;

// ------------------------------------------------------------------------------------------------ the states of the baseline
/** The RadioGroup states the baseline pins: every gap against every dot size. */
export const RADIO_STATES: Array<{ key: string; gap: string; dot: string }> = S5.flatMap((gap) => S3.map((dot) => ({ key: radioKey(gap, dot), gap, dot })));
/** The Slider states the baseline pins: every track height, thumb shape, thumb size and detents setting. */
export const SLIDER_STATES: Array<{ key: string; track: string; shape: string; size: string; detents: string }> = S3.flatMap((track) =>
  SHAPES.flatMap((shape) => S3.flatMap((size) => DETENT_MODES.map((detents) => ({ key: sliderKey(track, shape, size, detents), track, shape, size, detents })))),
);

/** Stranger values a stored state could hold (a flat slice fell back to the default for each). */
export const BAD = '__not-a-value__';
/** Probes of a corrupted field; the other fields are at defaults, except the slider's shape which is `cap` for the size probe. */
export const RADIO_BAD = ['bad-gap', 'bad-dot'] as const;
export const SLIDER_BAD = ['bad-track', 'bad-size-under-cap', 'bad-shape'] as const;

const defaultState = (id: Batch7Id): Record<string, unknown> => sliceOf(id).defaultState as Record<string, unknown>;
/** True once the registered slice is grouped (its state holds the group records, not the old flat keys). */
export function isGrouped(spec: SliceSpec7): boolean {
  const d = defaultState(spec.id);
  return typeof d[spec.groups[0]] === 'object' && d[spec.groups[0]] !== null;
}

/** The RadioGroup state in whichever shape the registered slice has now. */
export function radioState(gap: unknown, dot: unknown): Record<string, unknown> {
  return isGrouped(RADIOGROUP_SPEC)
    ? { ...defaultState('radiogroup'), gap: { step: gap }, dotSize: { step: dot } }
    : { ...defaultState('radiogroup'), gap, dotSize: dot };
}
/** The Slider state in whichever shape the registered slice has now. */
export function sliderState(track: unknown, shape: unknown, size: unknown, detents: 'off' | 'on'): Record<string, unknown> {
  return isGrouped(SLIDER_SPEC)
    ? { ...defaultState('slider'), trackHeight: { step: track }, thumb: { [THUMB_TAG]: shape, size }, detents: { mode: detents } }
    : { ...defaultState('slider'), trackHeight: track, thumbShape: shape, thumbSize: size, detents: detents === 'on' };
}

/** The state of a baseline key, in the current shape. The bad probes name a corrupted field. */
export function stateOfKey(spec: SliceSpec7, key: string): Record<string, unknown> {
  if (spec.id === 'radiogroup') {
    if (key === 'bad-gap') return radioState(BAD, 'md');
    if (key === 'bad-dot') return radioState('md', BAD);
    const [gap, dot] = key.split('|');
    return radioState(gap, dot);
  }
  if (key === 'bad-track') return sliderState({}, 'round', 'md', 'off');
  if (key === 'bad-size-under-cap') return sliderState('md', 'cap', 'huge', 'off');
  if (key === 'bad-shape') return sliderState('md', 'square', 'md', 'off');
  const [track, shape, size, detents] = key.split('|');
  return sliderState(track, shape, size, detents as 'off' | 'on');
}

/** The slice's emitted variables for a state, whichever shape the slice has. */
export function emit(spec: SliceSpec7, state: Record<string, unknown>): Record<string, string> {
  return sliceOf(spec.id).getCSSVariables(state as never) as Record<string, string>;
}
export const emitKey = (spec: SliceSpec7, key: string): Record<string, string> => emit(spec, stateOfKey(spec, key));
/** The slice's emitted variables at its default state. */
export function defaultEmitted(spec: SliceSpec7): Record<string, string> {
  const s = sliceOf(spec.id);
  return s.getCSSVariables(s.defaultState as never) as Record<string, string>;
}

/** The grouped state of one single-step value, the other groups at their defaults. */
export function groupedState(row: StepRow, value: string): Record<string, unknown> {
  return { ...defaultState(row.slice.id), [row.group]: stepValue(value) };
}
