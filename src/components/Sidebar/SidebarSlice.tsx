import { type ThemeSlice } from '../../theme/slice';
import { defineGroupedSlice, type SliceState, type SlicePatch } from '../../theme/groupedSlice';
import { type Size3, type SizeNone } from '../../theme/scale';
import { spacingGroup } from '../../theme/groups/spacingGroup';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    sidebar: Partial<SidebarSliceState>;
  }
  interface ToolcribSlicePatchMap {
    sidebar: SidebarSlicePatch;
  }
}

/** @barrelExport */
export type SidebarItemGap = Size3 | SizeNone;

const itemGap = /* @__PURE__ */ spacingGroup({
  sites: { '--ai-sidebar-item-gap': [0.75] },
  ladder: 'size3',
  none: true,
  defaultStep: 'sm',
});

export const sidebarGrouped = /* @__PURE__ */ defineGroupedSlice({
  id: 'sidebar',
  name: '🧭 Sidebar Nav Item Spacing',
  category: 'Containers',
  groups: { itemGap },
});

export type SidebarSliceGroups = typeof sidebarGrouped.groups;
/** The sidebar slice state: `{ itemGap }`. */
export type SidebarSliceState = SliceState<SidebarSliceGroups>;
/** A sidebar override: any subset of the groups; a group replaces the theme's whole. */
export type SidebarSlicePatch = SlicePatch<SidebarSliceGroups>;

export const defaultSidebarState: SidebarSliceState = /* @__PURE__ */ (() => sidebarGrouped.defaultState)();

export function getSidebarVariables(state: SidebarSliceState = defaultSidebarState): Record<string, string> {
  return sidebarGrouped.theme.getCSSVariables(state);
}

// An object literal (with literal id and name) because the docs generator reads slice id/name statically.
export const SidebarThemeSlice: ThemeSlice<SidebarSliceState, Record<string, string>, SidebarSlicePatch> = /* @__PURE__ */ (() => ({
  ...sidebarGrouped.theme,
  id: 'sidebar',
  name: '🧭 Sidebar Nav Item Spacing',
}))();
