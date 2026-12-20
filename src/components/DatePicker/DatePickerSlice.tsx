import { type ThemeSlice } from '../../theme/slice';
import { defineGroupedSlice, type SliceState, type SlicePatch } from '../../theme/groupedSlice';
import { type Size3 } from '../../theme/scale';
import { scaleGroup } from '../../theme/groups/scaleGroup';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    datepicker: Partial<DatePickerSliceState>;
  }
  interface ToolcribSlicePatchMap {
    datepicker: DatePickerSlicePatch;
  }
}

/** @barrelExport */
export type DatePickerCellSize = Size3;

/** The calendar cell and the popover padding: one control-domain step drives both, so they cannot disagree. */
const cell = /* @__PURE__ */ scaleGroup({
  sites: {
    '--ai-datepicker-cell-size': { domain: 'control', factors: [1.125] },
    '--ai-datepicker-popover-padding': { domain: 'control', factors: [0.375] },
  },
  none: false,
  ladder: 'size3',
  defaultStep: 'md',
});

export const datePickerGrouped = /* @__PURE__ */ defineGroupedSlice({
  id: 'datepicker',
  name: '📅 Date Picker Grid Cell Size',
  category: 'Form Controls',
  groups: { cell },
});

export type DatePickerSliceGroups = typeof datePickerGrouped.groups;
/** The date picker slice state: `{ cell }`, a `{ step }`. */
export type DatePickerSliceState = SliceState<DatePickerSliceGroups>;
/** A date picker override: any subset of the groups; a group replaces the theme's whole. */
export type DatePickerSlicePatch = SlicePatch<DatePickerSliceGroups>;

export const defaultDatePickerState: DatePickerSliceState = /* @__PURE__ */ (() => datePickerGrouped.defaultState)();

export function getDatePickerVariables(state: DatePickerSliceState = defaultDatePickerState): Record<string, string> {
  return datePickerGrouped.theme.getCSSVariables(state);
}

// An object literal (with literal id and name) because the docs generator reads slice id/name statically.
export const DatePickerThemeSlice: ThemeSlice<DatePickerSliceState, Record<string, string>, DatePickerSlicePatch> = /* @__PURE__ */ (() => ({
  ...datePickerGrouped.theme,
  id: 'datepicker',
  name: '📅 Date Picker Grid Cell Size',
}))();
