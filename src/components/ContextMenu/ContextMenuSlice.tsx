import { type ThemeSlice } from '../../theme/slice';
import { defineGroupedSlice, type SliceState, type SlicePatch } from '../../theme/groupedSlice';
import { type Size3, type SizeNone } from '../../theme/scale';
import { shadowGroup } from '../../theme/groups/shadowGroup';
import { spacingGroup } from '../../theme/groups/spacingGroup';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    contextmenu: Partial<ContextMenuSliceState>;
  }
  interface ToolcribSlicePatchMap {
    contextmenu: ContextMenuSlicePatch;
  }
}

/** Same shape as DropdownMenuSlice: ContextMenu shares DropdownMenu's visual structure entirely (see ContextMenu.tsx's own comment on reusing MenuItemData), kept as its own slice per the one-slice-per-component convention. */
/** @barrelExport */
export type ContextMenuShadowDepth = Size3 | SizeNone;
export type ContextMenuItemDensity = Size3;

/** The shadow depth step. */
const shadow = /* @__PURE__ */ shadowGroup({ var: '--ai-contextmenu-shadow', layers: [[1.25, 3.125, -0.625, 0.3]] });
/** The item padding: one step of the spacing scale, so it moves with `densityShift`. */
const item = /* @__PURE__ */ spacingGroup({
  sites: { '--ai-contextmenu-item-padding': [0.875, 1.5] },
  ladder: 'size3',
  none: false,
  defaultStep: 'md',
});

export const contextMenuGrouped = /* @__PURE__ */ defineGroupedSlice({
  id: 'contextmenu',
  name: '🖱️ Context Menu Shadow & Density',
  category: 'Overlays',
  groups: { shadow, item },
});

export type ContextMenuSliceGroups = typeof contextMenuGrouped.groups;
/** The context menu slice state: `{ shadow; item }`, each a `{ step }`. */
export type ContextMenuSliceState = SliceState<ContextMenuSliceGroups>;
/** A context menu override: any subset of the groups; a group replaces the theme's whole. */
export type ContextMenuSlicePatch = SlicePatch<ContextMenuSliceGroups>;

export const defaultContextMenuState: ContextMenuSliceState = /* @__PURE__ */ (() => contextMenuGrouped.defaultState)();

export function getContextMenuVariables(state: ContextMenuSliceState = defaultContextMenuState): Record<string, string> {
  return contextMenuGrouped.theme.getCSSVariables(state);
}

// An object literal (with literal id and name) because the docs generator reads slice id/name statically.
export const ContextMenuThemeSlice: ThemeSlice<ContextMenuSliceState, Record<string, string>, ContextMenuSlicePatch> = /* @__PURE__ */ (() => ({
  ...contextMenuGrouped.theme,
  id: 'contextmenu',
  name: '🖱️ Context Menu Shadow & Density',
}))();
