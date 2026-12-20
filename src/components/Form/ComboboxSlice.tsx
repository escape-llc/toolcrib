import { type ThemeSlice } from '../../theme/slice';
import { defineGroupedSlice, type SliceState, type SlicePatch } from '../../theme/groupedSlice';
import { type Size3, type Size5 } from '../../theme/scale';
import { spacingGroup } from '../../theme/groups/spacingGroup';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    combobox: Partial<ComboboxSliceState>;
  }
  interface ToolcribSlicePatchMap {
    combobox: ComboboxSlicePatch;
  }
}

/** @barrelExport */
export type ComboboxPadding = Size5;
export type ComboboxItemDensity = Size3;

/** The input padding: one step of the spacing scale, so it moves with `densityShift`. */
const padding = /* @__PURE__ */ spacingGroup({
  sites: { '--ai-combobox-input-padding': [1, 1.5] },
  none: false,
  defaultStep: 'md',
});

/** The item padding: three steps of the spacing scale, so it moves with `densityShift`. */
const item = /* @__PURE__ */ spacingGroup({
  sites: { '--ai-combobox-item-padding': [0.875, 1.5] },
  none: false,
  ladder: 'size3',
  defaultStep: 'md',
});

export const comboboxGrouped = /* @__PURE__ */ defineGroupedSlice({
  id: 'combobox',
  name: '🔍 Combobox Padding & Item Density',
  category: 'Form Controls',
  groups: { padding, item },
});

export type ComboboxSliceGroups = typeof comboboxGrouped.groups;
/** The combobox slice state: `{ padding; item }`, each a `{ step }`. */
export type ComboboxSliceState = SliceState<ComboboxSliceGroups>;
/** A combobox override: any subset of the groups; a group replaces the theme's whole. */
export type ComboboxSlicePatch = SlicePatch<ComboboxSliceGroups>;

export const defaultComboboxState: ComboboxSliceState = /* @__PURE__ */ (() => comboboxGrouped.defaultState)();

export function getComboboxVariables(state: ComboboxSliceState = defaultComboboxState): Record<string, string> {
  return comboboxGrouped.theme.getCSSVariables(state);
}

// An object literal (with literal id and name) because the docs generator reads slice id/name statically.
export const ComboboxThemeSlice: ThemeSlice<ComboboxSliceState, Record<string, string>, ComboboxSlicePatch> = /* @__PURE__ */ (() => ({
  ...comboboxGrouped.theme,
  id: 'combobox',
  name: '🔍 Combobox Padding & Item Density',
}))();
