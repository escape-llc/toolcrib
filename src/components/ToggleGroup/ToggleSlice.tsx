import { type ThemeSlice } from '../../theme/slice';
import { defineGroupedSlice, type SliceState, type SlicePatch } from '../../theme/groupedSlice';
import { type Size5 } from '../../theme/scale';
import { spacingGroup } from '../../theme/groups/spacingGroup';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    toggle: Partial<ToggleSliceState>;
  }
  interface ToolcribSlicePatchMap {
    toggle: ToggleSlicePatch;
  }
}

/** Shared by `<Toggle>` and `<ToggleGroup>`: both render the same button shape. */
/** @barrelExport */
export type TogglePadding = Size5;

/** The button padding and the gap between its parts: one step of the spacing scale, so it moves with `densityShift`. */
const padding = /* @__PURE__ */ spacingGroup({
  sites: {
    '--ai-toggle-padding': [0.875, 1.5],
    '--ai-toggle-gap': [0.75],
  },
  none: false,
  defaultStep: 'md',
});

export const toggleGrouped = /* @__PURE__ */ defineGroupedSlice({
  id: 'toggle',
  name: '🔀 Toggle & Toggle Group Padding',
  category: 'Form Controls',
  groups: { padding },
});

export type ToggleSliceGroups = typeof toggleGrouped.groups;
/** The toggle slice state: `{ padding }`, a `{ step }`. */
export type ToggleSliceState = SliceState<ToggleSliceGroups>;
/** A toggle override: any subset of the groups; a group replaces the theme's whole. */
export type ToggleSlicePatch = SlicePatch<ToggleSliceGroups>;

export const defaultToggleState: ToggleSliceState = /* @__PURE__ */ (() => toggleGrouped.defaultState)();

export function getToggleVariables(state: ToggleSliceState = defaultToggleState): Record<string, string> {
  return toggleGrouped.theme.getCSSVariables(state);
}

// An object literal (with literal id and name) because the docs generator reads slice id/name statically.
export const ToggleThemeSlice: ThemeSlice<ToggleSliceState, Record<string, string>, ToggleSlicePatch> = /* @__PURE__ */ (() => ({
  ...toggleGrouped.theme,
  id: 'toggle',
  name: '🔀 Toggle & Toggle Group Padding',
}))();
