import type { Zod } from '../../theme/patchAlgebra';
import { type ThemeSlice, type ThemeSliceContext } from '../../theme/slice';
import { defineKindedGroup, defineGroupedSlice, type SliceState, type SlicePatch } from '../../theme/groupedSlice';
import { css } from '../../theme/cssKinds';
import { resolveSize, SIZE5_STEPS, STEP_KITS, normalizeStepFactors, type Size5 } from '../../theme/scale';
import { spacingGroup } from '../../theme/groups/spacingGroup';
import { mapStep } from '../../theme/groups/mapStep';
import { surfaceFill } from '../../theme/groups/surfaceRoleGroup';
import { edgeGroup, type EdgeWidth } from '../../theme/groups/edgeGroup';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    table: Partial<TableSliceState>;
  }
  interface ToolcribSlicePatchMap {
    table: TableSlicePatch;
  }
}

/** @barrelExport */
export type TableDensity = Size5;
export type TableBorderWidth = EdgeWidth;

/**
 * Cell and header padding are `--ai-unit-space` multiples like every other
 * spacing field, so the one `--ai-scale` knob and the density step resize them.
 * The row height is NOT a pure ladder multiple: a row can never be shorter than
 * its text line plus padding, so it is `unit * (ROW_BASE + ROW_SLOPE * step)`,
 * which keeps `md` at 2.75rem, stays monotonic, and does not collapse below the
 * content floor at `xs` the way `unit * step * 5.5` would.
 */
const CELL_PADDING_FACTORS = [0.75, 1.5];
const HEADER_PADDING_FACTORS = [1, 2];
const SELECTION_HEADER_PADDING_FACTOR = 1.5;
const ROW_BASE = 2.5;
const ROW_SLOPE = 3;

/**
 * The same metrics in px at scale 1 (`--ai-unit-space` is 0.5rem = 8px at this
 * codebase's assumed 16px root, the assumption `<DataTable>`'s `itemHeight`
 * default already makes, issue #339). The virtualization math needs real
 * numbers, so every map below derives from these constants and can never drift
 * from the CSS the slice emits.
 */
const UNIT_PX = 8;

/**
 * DataTable cell text renders at a fixed `0.875rem` (14px) at the default
 * `--ai-line-height` of 1.5: a 21px line box, plus a few px of slack so a
 * sub-pixel rounding difference never clips it.
 */
const TEXT_LINE_HEIGHT_PX = 21;
const CONTENT_VERTICAL_SAFETY_PX = 2;

/**
 * `rowCommands`' action buttons target 28px but never exceed what the density's
 * own per-row content budget allows (row height minus its vertical cell
 * padding), or rows run taller than their declared `itemHeight` and
 * `defaultPageSize="auto"` overshoots into a scrollbar. The `- 2` is a small
 * deliberate safety margin.
 */
const ROW_COMMAND_BUTTON_TARGET_PX = 28;

/**
 * The selection checkbox column's vertical padding flexes (the checkbox's own
 * size is a shared cross-component theme constant that must not change per
 * density), derived from each density's real budget so it can never drift from
 * the row and header heights. `SELECTION_CHECKBOX_SIZE_PX` mirrors
 * `--ai-togglecontrol-checkbox-size`'s default (1.125rem); the trailing `- 1`
 * is a safety margin and `Math.max(2, ...)` keeps it positive.
 */
const SELECTION_CHECKBOX_SIZE_PX = 18;
const SELECTION_PADDING_SAFETY_PX = 1;

/** The JS px layout numbers the virtualization math needs, per density. */
export interface DensityMetrics {
  /** Each density's real row height in px at scale 1: what `--ai-table-row-height` evaluates to (issue #339). */
  rowHeightPx: Record<TableDensity, number>;
  /** The `<thead>`'s real height in px, computed algebraically (a live measurement once caused a render loop). */
  headerHeightPx: Record<TableDensity, number>;
  /** The selection checkbox column's vertical cell padding in px. */
  selectionCellPaddingVPx: Record<TableDensity, number>;
  /** The selection column's header vertical padding in px. */
  selectionHeaderPaddingVPx: Record<TableDensity, number>;
  /** The row command button size in px. */
  rowCommandButtonPx: Record<TableDensity, number>;
}

/**
 * Every JS px layout number as a pure function of the step factors (any input is
 * normalized, so the default kit stands in for a missing or bad one). The row
 * height is never below text line + safety + 2x the density's own vertical cell
 * padding, enforced by `Math.max` so a retuned constant cannot reintroduce the
 * content-clipping bug a shared multiplier once caused.
 */
export function densityMetrics(input: unknown): DensityMetrics {
  const factors = normalizeStepFactors(input);
  const byStep = (fn: (m: number, s: TableDensity) => number): Record<TableDensity, number> => {
    const out = {} as Record<TableDensity, number>;
    for (const s of SIZE5_STEPS) out[s] = fn(factors[s], s);
    return out;
  };
  const cellPaddingV = byStep((m) => Math.round(UNIT_PX * CELL_PADDING_FACTORS[0] * m));
  const rowHeightPx = byStep((m, s) =>
    Math.max(Math.round(UNIT_PX * (ROW_BASE + ROW_SLOPE * m)), TEXT_LINE_HEIGHT_PX + CONTENT_VERTICAL_SAFETY_PX + 2 * cellPaddingV[s]),
  );
  const headerHeightPx = byStep((m) => TEXT_LINE_HEIGHT_PX + 2 * Math.round(UNIT_PX * SELECTION_HEADER_PADDING_FACTOR * m));
  return {
    rowHeightPx,
    headerHeightPx,
    selectionCellPaddingVPx: byStep((_m, s) =>
      Math.max(2, Math.floor((rowHeightPx[s] - SELECTION_CHECKBOX_SIZE_PX) / 2) - SELECTION_PADDING_SAFETY_PX),
    ),
    selectionHeaderPaddingVPx: byStep((_m, s) =>
      Math.max(2, Math.floor((headerHeightPx[s] - SELECTION_CHECKBOX_SIZE_PX) / 2) - SELECTION_PADDING_SAFETY_PX),
    ),
    rowCommandButtonPx: byStep((_m, s) => Math.min(ROW_COMMAND_BUTTON_TARGET_PX, rowHeightPx[s] - 2 * cellPaddingV[s] - 2)),
  };
}

// One annotated call per export, not a shared const read by property: a property read on a
// retained const is not droppable, so it kept the whole table in an unused barrel.
const defaultMetric = <K extends keyof DensityMetrics>(key: K): DensityMetrics[K] => densityMetrics(STEP_KITS.default)[key];

/** The default kit's row heights (see `densityMetrics`); never a live value. */
export const DENSITY_ROW_HEIGHT_PX: Record<TableDensity, number> = /* @__PURE__ */ defaultMetric('rowHeightPx');
/** The default kit's header heights (see `densityMetrics`); never a live value. */
export const DENSITY_HEADER_HEIGHT_PX: Record<TableDensity, number> = /* @__PURE__ */ defaultMetric('headerHeightPx');
/** The default kit's row command button sizes (see `densityMetrics`); never a live value. */
export const DENSITY_ROW_COMMAND_BUTTON_PX: Record<TableDensity, number> = /* @__PURE__ */ defaultMetric('rowCommandButtonPx');
/** The default kit's selection cell padding (see `densityMetrics`); never a live value. */
export const DENSITY_SELECTION_CELL_PADDING_V_PX: Record<TableDensity, number> = /* @__PURE__ */ defaultMetric('selectionCellPaddingVPx');
/** The default kit's selection header padding (see `densityMetrics`); never a live value. */
export const DENSITY_SELECTION_HEADER_PADDING_V_PX: Record<TableDensity, number> = /* @__PURE__ */ defaultMetric('selectionHeaderPaddingVPx');

/** The selection column's header vertical padding as a scale expression, per density. */
export const DENSITY_SELECTION_HEADER_PADDING_V: Record<TableDensity, string> = (() => {
  const out = {} as Record<TableDensity, string>;
  for (const s of SIZE5_STEPS) out[s] = resolveSize('space', s, SELECTION_HEADER_PADDING_FACTOR);
  return out;
})();

/** The stripes group: owns `--ai-table-stripe-bg`. */
export interface TableStripes {
  on: boolean;
}

const DEFAULT_STRIPES: TableStripes = { on: true };
const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

/** The row height at a density step: `unit * scale * (ROW_BASE + ROW_SLOPE * step multiplier)`, increasing along the chain (the slope is positive). */
export const rowHeightAt = (step: Size5) =>
  css.length(`calc(var(--ai-unit-space) * var(--ai-scale) * (${ROW_BASE} + ${ROW_SLOPE} * var(--ai-scale-${step})))`);

/** Cell and header padding are ladder multiples; the row height is the one site that is not, so it is a monotone map of the same step (`mapStep`; see the comment on `ROW_BASE`). */
const density = /* @__PURE__ */ mapStep(
  /* @__PURE__ */ spacingGroup({
    sites: { '--ai-table-cell-padding': CELL_PADDING_FACTORS, '--ai-table-header-padding': HEADER_PADDING_FACTORS },
    none: false,
    defaultStep: 'md',
  }),
  { var: '--ai-table-row-height', kind: 'length', f: rowHeightAt },
);

/** Row lines (between rows): a horizontal line under each row. Independent of the column lines. */
const rowLines = /* @__PURE__ */ edgeGroup({ var: '--ai-table-row-border', defaultValue: { line: 'solid', width: 'hairline' } });
/** Column lines (between cells): off by default; a grid is both on. */
const columnLines = /* @__PURE__ */ edgeGroup({ var: '--ai-table-column-border', defaultValue: { line: 'none' } });

const stripes = /* @__PURE__ */ defineKindedGroup({
  vars: { '--ai-table-stripe-bg': 'color' },
  defaultValue: DEFAULT_STRIPES,
  // Surface mode paints a stripe from the frame's level, so the variable is only written to switch the stripes off (T70).
  emit: (s: TableStripes, ctx) => ({
    '--ai-table-stripe-bg': !s.on ? surfaceFill('none') : ctx?.separation === 'surface' ? null : surfaceFill('container'),
  }),
  normalize: (input): TableStripes => ({ on: isRecord(input) && typeof input.on === 'boolean' ? input.on : DEFAULT_STRIPES.on }),
  schema: (z: Zod) => z.strictObject({ on: z.boolean() }),
});

export const tableGrouped = /* @__PURE__ */ defineGroupedSlice({
  id: 'table',
  name: 'Data Table Layout & Cell Density',
  category: 'Data Display',
  groups: { density, rowLines, columnLines, stripes },
});

export type TableSliceGroups = typeof tableGrouped.groups;
/** The table slice state: `{ density; rowLines; columnLines; stripes }`. */
export type TableSliceState = SliceState<TableSliceGroups>;
/** A table override: any subset of the groups; a group replaces the theme's whole. */
export type TableSlicePatch = SlicePatch<TableSliceGroups>;

export function getTableVariables(state: TableSliceState, globalContext?: ThemeSliceContext): Record<string, string> {
  return tableGrouped.theme.getCSSVariables(state, globalContext);
}

// An object literal (with literal id and name) because the docs generator reads slice id/name statically.
export const DataTableThemeSlice: ThemeSlice<TableSliceState, Record<string, string>, TableSlicePatch> = /* @__PURE__ */ (() => ({
  ...tableGrouped.theme,
  id: 'table',
  name: 'Data Table Layout & Cell Density',
}))();

