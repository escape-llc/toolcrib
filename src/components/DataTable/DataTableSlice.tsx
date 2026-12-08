import { type ThemeSlice } from '../../theme/slice';
import { fieldStep, spaceTokens, resolveSize, sizeTokens, SIZE5_STEPS, STEP_MULTIPLIERS, type Size5, type SizeHairline, type SizeNone } from '../../theme/scale';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    table: Partial<TableSliceState>;
  }
}

/** @barrelExport */
export type TableDensity = Size5;
export type TableBorderStyle = 'grid' | 'horizontal' | 'none';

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

function byStep(fn: (multiplier: number) => number): Record<TableDensity, number> {
  const out = {} as Record<TableDensity, number>;
  for (const s of SIZE5_STEPS) out[s] = fn(STEP_MULTIPLIERS[s]);
  return out;
}

const CELL_PADDING_V_PX = byStep((m) => Math.round(UNIT_PX * CELL_PADDING_FACTORS[0] * m));

/**
 * Each density's real row height in pixels at scale 1: the number
 * `--ai-table-row-height` evaluates to, and `<DataTable>`'s default
 * `itemHeight` (issue #339). Never below text line + safety + 2x the density's
 * own vertical cell padding, enforced by `Math.max` so a retuned constant cannot
 * reintroduce the content-clipping bug a shared multiplier once caused.
 */
export const DENSITY_ROW_HEIGHT_PX: Record<TableDensity, number> = byStep((m) =>
  Math.max(
    Math.round(UNIT_PX * (ROW_BASE + ROW_SLOPE * m)),
    TEXT_LINE_HEIGHT_PX + CONTENT_VERTICAL_SAFETY_PX + 2 * Math.round(UNIT_PX * CELL_PADDING_FACTORS[0] * m),
  ),
);

/**
 * The `<thead>`'s real height in px, computed algebraically (text line plus the
 * density's header padding) instead of measured live: a live `ResizeObserver`
 * measurement once caused an infinite render loop through
 * `computeAutoPageSize`'s `resetKey`.
 */
export const DENSITY_HEADER_HEIGHT_PX: Record<TableDensity, number> = byStep(
  (m) => TEXT_LINE_HEIGHT_PX + 2 * Math.round(UNIT_PX * SELECTION_HEADER_PADDING_FACTOR * m),
);

/**
 * The header row is as tall as its tallest cell, and that is the selection
 * checkbox column's: a 12px (1.5 units) vertical padding at `md`, which is what
 * the default header rendered before the scale. It scales with the ladder.
 */
/** The selection column's header vertical padding as a scale expression, per density. */
export const DENSITY_SELECTION_HEADER_PADDING_V: Record<TableDensity, string> = (() => {
  const out = {} as Record<TableDensity, string>;
  for (const s of SIZE5_STEPS) out[s] = resolveSize('space', s, SELECTION_HEADER_PADDING_FACTOR);
  return out;
})();

/**
 * `rowCommands`' action buttons target 28px but never exceed what the density's
 * own per-row content budget allows (row height minus its vertical cell
 * padding), or rows run taller than their declared `itemHeight` and
 * `defaultPageSize="auto"` overshoots into a scrollbar. The `- 2` is a small
 * deliberate safety margin.
 */
const ROW_COMMAND_BUTTON_TARGET_PX = 28;
export const DENSITY_ROW_COMMAND_BUTTON_PX: Record<TableDensity, number> = (() => {
  const out = {} as Record<TableDensity, number>;
  for (const s of SIZE5_STEPS) {
    out[s] = Math.min(ROW_COMMAND_BUTTON_TARGET_PX, DENSITY_ROW_HEIGHT_PX[s] - 2 * CELL_PADDING_V_PX[s] - 2);
  }
  return out;
})();

/**
 * The selection checkbox column's vertical padding flexes (the checkbox's own
 * size is a shared cross-component theme constant that must not change per
 * density), derived from each density's real budget so it can never drift from
 * the row and header heights above. `SELECTION_CHECKBOX_SIZE_PX` mirrors
 * `--ai-togglecontrol-checkbox-size`'s default (1.125rem); the trailing `- 1`
 * is a safety margin and `Math.max(2, ...)` keeps it positive.
 */
const SELECTION_CHECKBOX_SIZE_PX = 18;
const SELECTION_PADDING_SAFETY_PX = 1;
export const DENSITY_SELECTION_CELL_PADDING_V_PX: Record<TableDensity, number> = (() => {
  const out = {} as Record<TableDensity, number>;
  for (const s of SIZE5_STEPS) {
    out[s] = Math.max(2, Math.floor((DENSITY_ROW_HEIGHT_PX[s] - SELECTION_CHECKBOX_SIZE_PX) / 2) - SELECTION_PADDING_SAFETY_PX);
  }
  return out;
})();
export const DENSITY_SELECTION_HEADER_PADDING_V_PX: Record<TableDensity, number> = (() => {
  const out = {} as Record<TableDensity, number>;
  for (const s of SIZE5_STEPS) {
    out[s] = Math.max(2, Math.floor((DENSITY_HEADER_HEIGHT_PX[s] - SELECTION_CHECKBOX_SIZE_PX) / 2) - SELECTION_PADDING_SAFETY_PX);
  }
  return out;
})();

export type TableBorderWidth = Size5 | SizeNone | SizeHairline;

export interface TableSliceState {
  density: TableDensity;
  borderStyle: TableBorderStyle;
  borderWidth?: TableBorderWidth;
  striped: boolean;
}

export function getTableVariables(state: TableSliceState): Record<string, string> {
  const step = fieldStep(state.density, SIZE5_STEPS, 'md') as Size5;
  const rowHeight = `calc(var(--ai-unit-space) * var(--ai-scale) * (${ROW_BASE} + ${ROW_SLOPE} * var(--ai-scale-${step})))`;

  const width = sizeTokens('thickness', fieldStep(state.borderWidth, SIZE5_STEPS, 'hairline', { none: true, hairline: true }), [1]);
  let borderCss: string;
  switch (state.borderStyle) {
    case 'grid':
      borderCss = `${width} solid var(--ai-border, #e5e7eb)`;
      break;
    case 'none':
      borderCss = 'none';
      break;
    case 'horizontal':
    default:
      borderCss = `${width} solid var(--ai-border, #e5e7eb)`;
      break;
  }

  return {
    '--ai-table-cell-padding': spaceTokens(step, CELL_PADDING_FACTORS),
    '--ai-table-header-padding': spaceTokens(step, HEADER_PADDING_FACTORS),
    '--ai-table-row-height': rowHeight,
    '--ai-table-border': borderCss,
    '--ai-table-stripe-bg': state.striped ? 'var(--ai-bg-container, #f9fafb)' : 'transparent',
  };
}

export const DataTableThemeSlice: ThemeSlice<TableSliceState> = {
  id: 'table',
  name: 'Data Table Layout & Cell Density',
  category: 'Data Display',
  defaultState: {
    density: 'md',
    borderStyle: 'horizontal',
    borderWidth: 'hairline',
    striped: true,
  },
  getCSSVariables: (state) => getTableVariables(state),
  fieldVars: {
    density: ['--ai-table-cell-padding', '--ai-table-header-padding', '--ai-table-row-height'],
    borderStyle: ['--ai-table-border'],
    borderWidth: ['--ai-table-border'],
    striped: ['--ai-table-stripe-bg'],
  },
};
