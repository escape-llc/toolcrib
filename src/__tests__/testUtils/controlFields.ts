/**
 * Shared fixture for the #1210 (campaign #1202, phase 2B) control-size and
 * thickness tests.
 *
 * Oracles (nothing here is read from the new implementation):
 *  - the field list, ladders, `none` opt-ins, domains and default steps are the
 *    issue's ruling 1/2 table (#1210: control domain = Size3 fields; thickness
 *    domain = Size5+none for InputBorderWidth/SeparatorThickness, Size3 for
 *    SliderTrackHeight/ScrollbarWidth, Size3+none for UIGroupOverlap);
 *  - `old` is each output variable's pre-change `normal`/`md` value in rem,
 *    copied from the slice tables as they stood on main at 73eadfc (git history
 *    is the oracle for "md at scale 1 equals the old normal/md value exactly",
 *    ruling 1) and used for that and nothing else;
 *  - evaluation uses the independent CSS evaluator in cssCalc.ts.
 *
 * The per-field factor is unknown to the tests, so every law is factor-free.
 */
import { SCALE_DOMAINS, SIZE3_STEPS, SIZE5_STEPS, scaleVariables, fontSizeVariables, type ScaleDomain } from '../../theme/scale';
import { sliceOf, evalTokens as evalSpaceTokens, tokenize, REM_LITERAL, type SpacingField } from './spacingFields';

export { sliceOf, tokenize, REM_LITERAL };

export type ControlDomain = 'control' | 'thickness';

export interface ControlField extends SpacingField {
  /** Unique id of this table row (a field can appear twice, under a state patch). */
  name: string;
  /** The domain unit the field's values are authored on. `null`: font-size ramp (typography-owned). */
  domain: ControlDomain | null;
  /**
   * State patch applied under every value of this field (e.g. the slider's cap shape). For a grouped slice it is keyed by the row's
   * `group` and holds the other leaves of that group's value (`{ thumb: { shape: 'cap' } }`).
   */
  base?: Record<string, unknown>;
  /** Variables that are derived from other variables of the same slice (no direct unit citation required). */
  derived?: string[];
  /** Pre-change value of the field's OLD DEFAULT (when that differs from the md/normal value in `old`). */
  oldDefault?: Record<string, number[]>;
  /**
   * The default step reproduces the old default value exactly at scale 1 (arbiter ruling on #1210).
   * `false` is a documented drift: the old default is not representable on the ladder.
   */
  defaultExact: boolean;
}

const row = (
  name: string, typeName: string, slice: string, key: string, ladder: 'S5' | 'S3', none: boolean, def: string,
  domain: ControlDomain | null, old: Record<string, number[]>, extra: Partial<ControlField> = {},
): ControlField => ({ name, typeName, slice, key, ladder, none, def, domain, old, defaultExact: true, ...extra });

const SLIDER_SIZE = '--ai-slider-thumb-size';
/** The thumb sum owns these too; a size change never moves them (an override of the sum emits them all). */
const THUMB_FIXED = ['--ai-slider-thumb-radius', '--ai-slider-thumb-face', '--ai-slider-thumb-face-vertical'];

export const FIELDS: ControlField[] = [
  // control domain, Size3
  // #1308 step 7 batch 5: Carousel, DatePicker, ToggleControl and ScrollArea are grouped; each size is the `{ step }` of its group
  row('CarouselArrowSize', 'CarouselArrowSize', 'carousel', 'step', 'S3', false, 'md', 'control', { '--ai-carousel-arrow-size': [2.75] }, { group: 'arrow' }),
  row('CarouselDotSize', 'CarouselDotSize', 'carousel', 'step', 'S3', false, 'md', 'control', { '--ai-carousel-dot-size': [0.5] }, { group: 'dot' }),
  row('CarouselSlideGap', '', 'carousel', 'step', 'S3', false, 'md', 'control', { '--ai-carousel-slide-gap': [1] }, { group: 'gap' }),
  row('DatePickerCellSize', 'DatePickerCellSize', 'datepicker', 'step', 'S3', false, 'md', 'control', {
    '--ai-datepicker-cell-size': [2.25], '--ai-datepicker-popover-padding': [0.75],
  }, { group: 'cell' }),
  // #1308 step 7 batch 7: RadioGroup is grouped (the dot size is the `{ step }` of the group `dotSize`); Slider's thumb is the sum `thumb`
  // (`{ shape, size }`, the size a bare step of both shapes), the track height the `{ step }` of the group `trackHeight`
  row('RadioGroupDotSize', 'RadioGroupDotSize', 'radiogroup', 'step', 'S3', false, 'md', 'control', {
    '--ai-radiogroup-dot-size': [1.125], '--ai-radiogroup-dot-inner-size': [0.5],
  }, { group: 'dotSize' }),
  row('SliderThumbSize', 'SliderThumbSize', 'slider', 'size', 'S3', false, 'md', 'control', {
    [SLIDER_SIZE]: [1.125], '--ai-slider-thumb-width': [1.125], '--ai-slider-thumb-height': [1.125],
  }, { derived: ['--ai-slider-thumb-width', '--ai-slider-thumb-height'], group: 'thumb', groupVars: THUMB_FIXED }),
  // the flat fader cap derives width/height from the size (0.6x / 1.2x); `base` names the other leaves of the group `thumb`
  row('SliderThumbSize[cap]', 'SliderThumbSize', 'slider', 'size', 'S3', false, 'md', 'control', {
    [SLIDER_SIZE]: [1.125], '--ai-slider-thumb-width': [0.675], '--ai-slider-thumb-height': [1.35],
  }, { base: { thumb: { shape: 'cap' } }, derived: ['--ai-slider-thumb-width', '--ai-slider-thumb-height'], group: 'thumb' }),
  row('ToggleControlSize', 'ToggleControlSize', 'togglecontrol', 'step', 'S3', false, 'md', 'control', {
    '--ai-togglecontrol-checkbox-size': [1.125],
    '--ai-togglecontrol-switch-width': [2.375],
    '--ai-togglecontrol-switch-height': [1.25],
    '--ai-togglecontrol-switch-thumb-size': [1],
    '--ai-togglecontrol-switch-thumb-inset': [0.125],
    '--ai-togglecontrol-switch-thumb-travel': [1.125],
  }, { derived: ['--ai-togglecontrol-switch-thumb-travel'], group: 'size' }),
  // #1308 step 7 batch 4: Rating is grouped; the icon size is the `{ step }` of the group `iconSize` (control domain, step axis)
  row('RatingIconSize', 'RatingIconSize', 'rating', 'step', 'S3', false, 'md', 'control', { '--ai-rating-icon-size': [1.375] }, { group: 'iconSize' }),
  row('StepperSize', 'StepperSize', 'stepper', 'step', 'S3', false, 'md', 'control', { '--ai-stepper-indicator-size': [1.875] }, { group: 'size' }),
  row('TabSize', 'TabSize', 'tab', 'step', 'S3', false, 'md', 'control', { '--ai-tab-padding': [0.5, 0.875] }, { group: 'size' }),
  // #1308 step 7 batch 8: Viewer and Tooltip are grouped; each size is the `{ step }` of its group (`navButtonSize`, `size`)
  row('ViewerNavButtonSize', 'ViewerNavButtonSize', 'viewer', 'step', 'S3', false, 'md', 'control', { '--ai-viewer-nav-button-size': [2.75] }, { group: 'navButtonSize' }),
  row('TooltipSize', 'TooltipSize', 'tooltip', 'step', 'S3', false, 'md', 'control', { '--ai-tooltip-padding': [0.375, 0.625] }, { group: 'size' }),
  // TextScale: the font-size ramp, in px (#1238): default master 16 x ratio (0.75, 0.8125, 0.875, 1, 1.125) at scale md (factor 1)
  // #1308 step 7 batch 3: Text is grouped; the scale is the choice group `scale` holding `{ scale }` (no densityShift, no chain)
  row('TextScale', 'TextScale', 'text', 'scale', 'S3', false, 'md', null, {
    '--ai-text-size-xs': [12], '--ai-text-size-sm': [13], '--ai-text-size-md': [14], '--ai-text-size-lg': [16], '--ai-text-size-xl': [18],
  }, { group: 'scale' }),
  // thickness domain
  // old default `thin` = 0.0625rem = 0.5 x md(0.125rem) = the xs step, so the default is xs (exact)
  // #1308 step 7 batch 3: Input is grouped; the border width is the `{ step }` of the group `borderWidth`
  row('InputBorderWidth', 'InputBorderWidth', 'input', 'step', 'S5', true, 'xs', 'thickness', { '--ai-input-border-width': [0.125] }, {
    oldDefault: { '--ai-input-border-width': [0.0625] }, group: 'borderWidth',
  }),
  row('SeparatorThickness', 'SeparatorThickness', 'separator', 'step', 'S5', true, 'xs', 'thickness', { '--ai-separator-thickness': [0.125] }, {
    oldDefault: { '--ai-separator-thickness': [0.0625] }, group: 'thickness',
  }),
  row('SliderTrackHeight', 'SliderTrackHeight', 'slider', 'step', 'S3', false, 'md', 'thickness', { '--ai-slider-track-height': [0.375] }, { group: 'trackHeight' }),
  row('ScrollbarWidth', 'ScrollbarWidth', 'scrollArea', 'step', 'S3', false, 'md', 'thickness', { '--ai-scrollarea-thumb-size': [0.5] }, { group: 'thumb' }),
  // an overlap is a negative margin
  // KNOWN DRIFT: old default `thin` = -0.0625rem would be xs, which Size3 lacks; the mapped step sm (-0.09375rem) is the default
  row('UIGroupOverlap', 'UIGroupOverlap', 'uigroup', 'step', 'S3', true, 'sm', 'thickness', { '--ai-uigroup-overlap': [-0.125] }, {
    oldDefault: { '--ai-uigroup-overlap': [-0.0625] }, defaultExact: false, group: 'overlap',
  }),
];

/** TextScale sm/lg factors (the issue maps compact=sm, large=lg) applied to the md ramp. */
export const TEXT_OLD_FACTOR = { sm: 0.9, lg: 1.125 } as const;
/** The md Text ramp in px at the default 16px master (master x ratio, computed by hand). */
export const TEXT_RAMP_PX = { xs: 12, sm: 13, md: 14, lg: 16, xl: 18 } as const;

export function stepsOf(f: ControlField): string[] {
  return [...(f.ladder === 'S5' ? SIZE5_STEPS : SIZE3_STEPS)];
}
/** Every value the field accepts, `none` included when it opted in. */
export function validValues(f: ControlField): string[] {
  return f.none ? ['none', ...stepsOf(f)] : stepsOf(f);
}
/** Values that must be treated as unknown and resolve to the field's default step (ruling 2). */
export function unknownValues(f: ControlField): unknown[] {
  const out: unknown[] = [
    'compact', 'normal', 'spacious', 'detached', 'thin', 'thick', 'large', 'small', '', 'MD', ' md', 'md ', 'huge', 'auto', 'null', 'undefined',
    undefined, null, 0, 3, true, false, {}, [],
  ];
  if (!f.none) out.push('none');
  if (f.ladder === 'S3') out.push('xs', 'xl');
  return out;
}

/** The slice's CSS variables with exactly one field replaced (under the row's state patch). */
export function varsFor(f: ControlField, value: unknown): Record<string, string> {
  const s = sliceOf(f.slice);
  // a grouped slice nests the field in its group
  const d = s.defaultState as Record<string, unknown>;
  // `base` names a state patch; for a grouped slice it is keyed by group and holds the other leaves of that group's value
  const baseOfGroup = f.group ? ((f.base?.[f.group] ?? {}) as object) : {};
  const field = f.group ? { [f.group]: { ...(d[f.group] as object), ...baseOfGroup, [f.key]: value } } : { [f.key]: value };
  return s.getCSSVariables({ ...d, ...(f.group ? {} : f.base), ...field }) as Record<string, string>;
}

/**
 * Evaluates one declared value to its token numbers (rem) at a scale. Variables
 * of the same slice resolve too (a derived `var(--ai-slider-thumb-size)`), then
 * `extra` overrides (a changed unit).
 */
export function evalVar(_f: ControlField, vars: Record<string, string>, name: string, scale = 1, extra: Record<string, string> = {}): number[] {
  const sib = Object.fromEntries(Object.entries(vars).filter(([k]) => k !== name));
  // the Text ramp is the ladder variable x a factor (#1238): resolve it against the default master's ladder
  const ladder = _f.slice === 'text' ? fontSizeVariables(16) : {};
  return evalSpaceTokens(vars[name], scale, { ...ladder, ...sib, ...extra });
}

export const UNIT_VAR: Record<ControlDomain, string> = { control: '--ai-unit-control', thickness: '--ai-unit-thickness' };

/** `--ai-unit-<d>` doubled, as an override map, for every scale domain except `keep`. */
export function doubleUnits(domains: readonly ScaleDomain[]): Record<string, string> {
  const base = scaleVariables();
  return Object.fromEntries(domains.map((d) => [`--ai-unit-${d}`, `calc(${base[`--ai-unit-${d}`]} * 2)`]));
}
export const OTHER_DOMAINS = (d: ControlDomain): ScaleDomain[] => SCALE_DOMAINS.filter((x) => x !== d && x !== 'alpha');

/** Slice ids the fields live in, each once. */
export const SLICE_IDS = [...new Set(FIELDS.map((f) => f.slice))];
