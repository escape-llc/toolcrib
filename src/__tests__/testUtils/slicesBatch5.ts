/**
 * The contract table of #1308 step 7, batch 5 (Carousel, Chart, ScrollArea, DatePicker, ToggleControl): ONE place that names
 * each slice's grouped shape, so a ruling that renames a group is a one-line edit here.
 *
 * Oracles: the arbiter's ruling on the new group kind `scaleGroup` (one ladder step driving N length variables in any scale
 * domain, axis `step`, never `spacing`), the audit table of the step (which group kind each field becomes), and
 * `fixtures/slicesPre1308s7e.json`, the frozen emission of the five flat slices at 23b3b7d. Nothing here is read from the
 * grouped implementation.
 *
 * No slice of the batch uses the spacing scale (the sizes are control, thickness and blur domains), so nothing moves under
 * `densityShift`: no row carries a spacing flag, and the law says so.
 *
 * API choices made by the test author (the contract names no group): a slice has one group per old field, each a `{ step }`
 * group (a choice group for the two enum fields) named after what it styles:
 *  - Carousel: `arrow` (arrowSize), `dot` (dotSize), `gap` (slideGap), `dotActive` (dotActiveSubtheme: `{ subtheme }`);
 *  - Chart: `grid` (gridStyle: `{ style }`), `tooltip` (tooltipShadow), `hover` (hoverEmphasis: two variables, one step);
 *  - ScrollArea: `thumb` (thumbWidth), `fade` (edgeFade);
 *  - DatePicker: `cell` (cellSize: two variables, one step);
 *  - ToggleControl: `size` (size: six variables, one step).
 * The grouped slice object is exported as `<id>Grouped` (`carouselGrouped`, `chartGrouped`, `scrollAreaGrouped`,
 * `datePickerGrouped`, `toggleControlGrouped`), as `cardGrouped` is. The slice ids are the registered ones (`carousel`,
 * `chart`, `scrollArea`, `datepicker`, `togglecontrol`).
 *
 * Group kinds (the rule each group follows; the tests demand the values, domains, axes and strictness, not the builder):
 *  - Carousel `arrow`, `dot`, `gap`, DatePicker `cell`, ToggleControl `size`: `scaleGroup` (control domain). The test author
 *    used it for Carousel's three sizes too: three one-site groups of one kind read better than three `stepGroup`s beside a
 *    `scaleGroup`.
 *  - Chart `tooltip`: `shadowGroup` (one layer, Size3 + `none`). Chart `hover`: `stepGroup` (ratio) plus `mapStep` for the ring
 *    width (the audit's reading): one step drives the brightness and the ring width.
 *  - ScrollArea `thumb`: a thickness step (`stepGroup`, factor 4); `fade`: `blurGroup` (factor 3, Size3 + `none`).
 *  - Chart `grid`, Carousel `dotActive`: `choiceGroup`.
 */
import { sliceOf } from './spacingFields';
import { groupValue } from './slicesBatch1';

export { groupValue };

export type Batch5Id = 'carousel' | 'chart' | 'scrollArea' | 'datepicker' | 'togglecontrol';

/** One field of a slice: one group of the grouped shape, one or more variables. */
export interface FieldSpec {
  /** The group in the grouped state. */
  group: string;
  /** The old flat state key (the baseline fixture's key). */
  flatField: string;
  /** The group's leaf: `step` for a size, the field name for a choice. */
  leaf: string;
  kind: 'size' | 'choice';
  /** Every value the field accepts, in ladder order (`none` first when it opts in). */
  values: string[];
  /** The default value of the field. */
  def: string;
  /** Every variable the group owns. */
  variables: string[];
  /** Variables no component reads (declared by the slice, emitted, never consumed: the baseline's own fact). */
  unread?: string[];
  /** The scale unit each variable reads (`--ai-unit-<unit>`), for the variables whose unit the audit names. */
  units: Record<string, string>;
}

export interface SliceSpec {
  id: Batch5Id;
  /** Exported name of the grouped slice object. */
  groupedExport: string;
  /** Exported name of the ThemeSlice object literal (the docs generator reads it statically). */
  themeExport: string;
  /** The prefix of the exported helpers: `default<Name>State`, `get<Name>Variables`. */
  name: string;
  /** Slice file, relative to `src/components`, and the component files that read the slice's variables. */
  sliceFile: string;
  compFiles: string[];
  fields: FieldSpec[];
}

const S3 = ['sm', 'md', 'lg'];

const size = (group: string, flatField: string, values: string[], variables: string[], unit: string, def = 'md'): FieldSpec => ({
  group, flatField, leaf: 'step', kind: 'size', values, def, variables, units: Object.fromEntries(variables.map((v) => [v, unit])),
});
const choice = (group: string, flatField: string, leaf: string, values: string[], def: string, variables: string[]): FieldSpec => ({
  group, flatField, leaf, kind: 'choice', values, def, variables, units: {},
});

export const SLICES5: SliceSpec[] = [
  {
    id: 'carousel', groupedExport: 'carouselGrouped', themeExport: 'CarouselThemeSlice', name: 'Carousel',
    sliceFile: 'Carousel/CarouselSlice.tsx', compFiles: ['Carousel/Carousel.tsx'],
    fields: [
      size('arrow', 'arrowSize', S3, ['--ai-carousel-arrow-size'], 'control'),
      size('dot', 'dotSize', S3, ['--ai-carousel-dot-size'], 'control'),
      size('gap', 'slideGap', S3, ['--ai-carousel-slide-gap'], 'control'),
      choice('dotActive', 'dotActiveSubtheme', 'subtheme', ['primary', 'secondary', 'success', 'info'], 'primary', ['--ai-carousel-dot-active-color']),
    ],
  },
  {
    id: 'chart', groupedExport: 'chartGrouped', themeExport: 'ChartThemeSlice', name: 'Chart',
    sliceFile: 'Chart/ChartSlice.tsx', compFiles: ['Chart/BarChart.tsx', 'Chart/LineChart.tsx', 'Chart/ChartTooltip.tsx'],
    fields: [
      choice('grid', 'gridStyle', 'style', ['visible', 'hidden'], 'visible', ['--ai-chart-grid-opacity']),
      { ...size('tooltip', 'tooltipShadow', ['none', ...S3], ['--ai-chart-tooltip-shadow'], 'blur'), units: { '--ai-chart-tooltip-shadow': 'blur' } },
      // one step drives both: the brightness (alpha unit, unitless) and the ring width (blur unit)
      { ...size('hover', 'hoverEmphasis', S3, ['--ai-chart-hover-brightness', '--ai-chart-hover-ring-width'], 'blur'), units: { '--ai-chart-hover-ring-width': 'blur', '--ai-chart-hover-brightness': 'alpha' } },
    ],
  },
  {
    id: 'scrollArea', groupedExport: 'scrollAreaGrouped', themeExport: 'ScrollAreaThemeSlice', name: 'ScrollArea',
    sliceFile: 'ScrollArea/ScrollAreaSlice.tsx', compFiles: ['ScrollArea/ScrollArea.tsx'],
    fields: [
      size('thumb', 'thumbWidth', S3, ['--ai-scrollarea-thumb-size'], 'thickness'),
      size('fade', 'edgeFade', ['none', ...S3], ['--ai-scrollarea-fade-size'], 'blur'),
    ],
  },
  {
    id: 'datepicker', groupedExport: 'datePickerGrouped', themeExport: 'DatePickerThemeSlice', name: 'DatePicker',
    sliceFile: 'DatePicker/DatePickerSlice.tsx', compFiles: ['DatePicker/Calendar.tsx', 'DatePicker/RangeCalendar.tsx', 'DatePicker/calendarParts.tsx'],
    fields: [{ ...size('cell', 'cellSize', S3, ['--ai-datepicker-cell-size', '--ai-datepicker-popover-padding'], 'control'), unread: ['--ai-datepicker-popover-padding'] }],
  },
  {
    id: 'togglecontrol', groupedExport: 'toggleControlGrouped', themeExport: 'ToggleControlThemeSlice', name: 'ToggleControl',
    sliceFile: 'Form/ToggleControlSlice.tsx', compFiles: ['Form/FormComponents.tsx', 'Form/CheckboxGroup.tsx'],
    fields: [size('size', 'size', S3, [
      '--ai-togglecontrol-checkbox-size', '--ai-togglecontrol-switch-width', '--ai-togglecontrol-switch-height',
      '--ai-togglecontrol-switch-thumb-size', '--ai-togglecontrol-switch-thumb-inset', '--ai-togglecontrol-switch-thumb-travel',
    ], 'control')],
  },
];

/** A field with the slice it lives in: the unit of every per-field law. */
export interface FieldRow extends FieldSpec {
  slice: SliceSpec;
  /** `<slice id>.<group>`, for test titles. */
  title: string;
  /** The first variable (the one a single-variable group owns). */
  variable: string;
}
export const ROWS: FieldRow[] = SLICES5.flatMap((slice) =>
  slice.fields.map((f) => ({ ...f, slice, title: `${slice.id}.${f.group}`, variable: f.variables[0] })),
);
export const SIZE_ROWS: FieldRow[] = ROWS.filter((r) => r.kind === 'size');
export const CHOICE_ROWS: FieldRow[] = ROWS.filter((r) => r.kind === 'choice');

/** The shift chain of a size row, lowest first: every row is on the step axis, so `none` (where a row opts in) is the LOWEST position. */
export const chainOf = (row: FieldRow): string[] => row.values;

/** The grouped state of one field value, the other fields at their defaults. */
export function groupedState(row: FieldRow, value: string): Record<string, unknown> {
  const d = sliceOf(row.slice.id).defaultState as Record<string, unknown>;
  return { ...d, [row.group]: groupValue(row as never, value) };
}

/** True once the registered slice is grouped (its state holds the group record, not the old flat string). */
export function isGrouped(row: FieldRow): boolean {
  const d = sliceOf(row.slice.id).defaultState as Record<string, unknown>;
  return typeof d[row.group] === 'object' && d[row.group] !== null;
}

/**
 * The state of one field value in whichever shape the registered slice has now, the other fields at their defaults: the
 * frozen baseline is keyed by the old flat value, and it must hold in both shapes (it passes at 23b3b7d, flat, and after the
 * change, grouped).
 */
export function stateFor(row: FieldRow, value: string): Record<string, unknown> {
  if (isGrouped(row)) return groupedState(row, value);
  const d = sliceOf(row.slice.id).defaultState as Record<string, unknown>;
  return { ...d, [row.flatField]: value };
}

/** The slice's emitted variables for one field value, whichever shape the slice has. */
export function emittedFor(row: FieldRow, value: string): Record<string, string> {
  return sliceOf(row.slice.id).getCSSVariables(stateFor(row, value) as never) as Record<string, string>;
}

/** The slice's emitted variables at its default state. */
export function defaultEmitted(slice: SliceSpec): Record<string, string> {
  const s = sliceOf(slice.id);
  return s.getCSSVariables(s.defaultState as never) as Record<string, string>;
}
