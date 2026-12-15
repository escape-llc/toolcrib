import { type ThemeSlice } from '../../theme/slice';
import { defineGroupedSlice, type SliceState, type SlicePatch } from '../../theme/groupedSlice';
import { type Size5 } from '../../theme/scale';
import { spacingGroup } from '../../theme/groups/spacingGroup';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    collapsible: Partial<CollapsibleSliceState>;
  }
  interface ToolcribSlicePatchMap {
    collapsible: CollapsibleSlicePatch;
  }
}

/** @barrelExport */
export type CollapsiblePadding = Size5;

const padding = /* @__PURE__ */ spacingGroup({
  sites: { '--ai-collapsible-header-padding': [1.75, 2.25], '--ai-collapsible-content-padding': [2, 2.25] },
  none: false,
  defaultStep: 'md',
});

export const collapsibleGrouped = /* @__PURE__ */ defineGroupedSlice({
  id: 'collapsible',
  name: '📂 Collapsible Padding',
  category: 'Containers',
  groups: { padding },
});

export type CollapsibleSliceGroups = typeof collapsibleGrouped.groups;
/** The collapsible slice state: `{ padding }`. */
export type CollapsibleSliceState = SliceState<CollapsibleSliceGroups>;
/** A collapsible override: any subset of the groups; a group replaces the theme's whole. */
export type CollapsibleSlicePatch = SlicePatch<CollapsibleSliceGroups>;

export const defaultCollapsibleState: CollapsibleSliceState = /* @__PURE__ */ (() => collapsibleGrouped.defaultState)();

export function getCollapsibleVariables(state: CollapsibleSliceState = defaultCollapsibleState): Record<string, string> {
  return collapsibleGrouped.theme.getCSSVariables(state);
}

// An object literal (with literal id and name) because the docs generator reads slice id/name statically.
export const CollapsibleThemeSlice: ThemeSlice<CollapsibleSliceState, Record<string, string>, CollapsibleSlicePatch> = /* @__PURE__ */ (() => ({
  ...collapsibleGrouped.theme,
  id: 'collapsible',
  name: '📂 Collapsible Padding',
}))();
