import { type ThemeSlice } from '../../theme/slice';
import { defineGroupedSlice, type SliceState, type SlicePatch } from '../../theme/groupedSlice';
import { type Size3, type Size5 } from '../../theme/scale';
import { spacingGroup } from '../../theme/groups/spacingGroup';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    select: Partial<SelectSliceState>;
  }
  interface ToolcribSlicePatchMap {
    select: SelectSlicePatch;
  }
}

/** @barrelExport */
export type SelectPadding = Size5;
export type SelectItemDensity = Size3;

/** The trigger padding: one step of the spacing scale, so it moves with `densityShift`. */
const padding = /* @__PURE__ */ spacingGroup({
  sites: { '--ai-select-trigger-padding': [1, 1.5] },
  none: false,
  defaultStep: 'md',
});

/** The item padding: three steps of the spacing scale, so it moves with `densityShift`. */
const item = /* @__PURE__ */ spacingGroup({
  sites: { '--ai-select-item-padding': [0.875, 1.5] },
  none: false,
  ladder: 'size3',
  defaultStep: 'md',
});

export const selectGrouped = /* @__PURE__ */ defineGroupedSlice({
  id: 'select',
  name: '🔽 Select Padding & Item Density',
  category: 'Form Controls',
  groups: { padding, item },
});

export type SelectSliceGroups = typeof selectGrouped.groups;
/** The select slice state: `{ padding; item }`, each a `{ step }`. */
export type SelectSliceState = SliceState<SelectSliceGroups>;
/** A select override: any subset of the groups; a group replaces the theme's whole. */
export type SelectSlicePatch = SlicePatch<SelectSliceGroups>;

export const defaultSelectState: SelectSliceState = /* @__PURE__ */ (() => selectGrouped.defaultState)();

export function getSelectVariables(state: SelectSliceState = defaultSelectState): Record<string, string> {
  return selectGrouped.theme.getCSSVariables(state);
}

// An object literal (with literal id and name) because the docs generator reads slice id/name statically.
export const SelectThemeSlice: ThemeSlice<SelectSliceState, Record<string, string>, SelectSlicePatch> = /* @__PURE__ */ (() => ({
  ...selectGrouped.theme,
  id: 'select',
  name: '🔽 Select Padding & Item Density',
}))();
