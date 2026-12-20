import { type ThemeSlice } from '../../theme/slice';
import { defineGroupedSlice, type SliceState, type SlicePatch } from '../../theme/groupedSlice';
import { type Size5, type SizeNone } from '../../theme/scale';
import { spacingGroup } from '../../theme/groups/spacingGroup';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    toolbar: Partial<ToolbarSliceState>;
  }
  interface ToolcribSlicePatchMap {
    toolbar: ToolbarSlicePatch;
  }
}

/** @barrelExport */
export type ToolbarSlotGap = Size5 | SizeNone;

/** The gap within each slot: one step of the spacing scale, or `none`, so it moves with `densityShift`. */
const slotGap = /* @__PURE__ */ spacingGroup({
  sites: { '--ai-toolbar-slot-gap': [1] },
  none: true,
  defaultStep: 'md',
});

export const toolbarGrouped = /* @__PURE__ */ defineGroupedSlice({
  id: 'toolbar',
  name: '🧰 Toolbar Slot Gap',
  category: 'Layout Primitives',
  groups: { slotGap },
});

export type ToolbarSliceGroups = typeof toolbarGrouped.groups;
/** The toolbar slice state: `{ slotGap }`. */
export type ToolbarSliceState = SliceState<ToolbarSliceGroups>;
/** A toolbar override: any subset of the groups; a group replaces the theme's whole. */
export type ToolbarSlicePatch = SlicePatch<ToolbarSliceGroups>;

export const defaultToolbarState: ToolbarSliceState = /* @__PURE__ */ (() => toolbarGrouped.defaultState)();

export function getToolbarVariables(state: ToolbarSliceState = defaultToolbarState): Record<string, string> {
  return toolbarGrouped.theme.getCSSVariables(state);
}

// An object literal (with literal id and name) because the docs generator reads slice id/name statically.
export const ToolbarThemeSlice: ThemeSlice<ToolbarSliceState, Record<string, string>, ToolbarSlicePatch> = /* @__PURE__ */ (() => ({
  ...toolbarGrouped.theme,
  id: 'toolbar',
  name: '🧰 Toolbar Slot Gap',
}))();
