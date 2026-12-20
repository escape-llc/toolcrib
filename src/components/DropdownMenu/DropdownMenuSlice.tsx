import { type ThemeSlice } from '../../theme/slice';
import { defineGroupedSlice, type SliceState, type SlicePatch } from '../../theme/groupedSlice';
import { type Size3, type SizeNone } from '../../theme/scale';
import { shadowGroup } from '../../theme/groups/shadowGroup';
import { spacingGroup } from '../../theme/groups/spacingGroup';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    dropdownmenu: Partial<DropdownMenuSliceState>;
  }
  interface ToolcribSlicePatchMap {
    dropdownmenu: DropdownMenuSlicePatch;
  }
}

/** @barrelExport */
export type DropdownMenuShadowDepth = Size3 | SizeNone;
export type DropdownMenuItemDensity = Size3;

/** The shadow depth step. */
const shadow = /* @__PURE__ */ shadowGroup({ var: '--ai-dropdownmenu-shadow', layers: [[1.25, 3.125, -0.625, 0.3]] });
/** The item padding: one step of the spacing scale, so it moves with `densityShift`. */
const item = /* @__PURE__ */ spacingGroup({
  sites: { '--ai-dropdownmenu-item-padding': [0.875, 1.5] },
  ladder: 'size3',
  none: false,
  defaultStep: 'md',
});

export const dropdownMenuGrouped = /* @__PURE__ */ defineGroupedSlice({
  id: 'dropdownmenu',
  name: '⚙️ Dropdown Menu Shadow & Density',
  category: 'Overlays',
  groups: { shadow, item },
});

export type DropdownMenuSliceGroups = typeof dropdownMenuGrouped.groups;
/** The dropdown menu slice state: `{ shadow; item }`, each a `{ step }`. */
export type DropdownMenuSliceState = SliceState<DropdownMenuSliceGroups>;
/** A dropdown menu override: any subset of the groups; a group replaces the theme's whole. */
export type DropdownMenuSlicePatch = SlicePatch<DropdownMenuSliceGroups>;

export const defaultDropdownMenuState: DropdownMenuSliceState = /* @__PURE__ */ (() => dropdownMenuGrouped.defaultState)();

export function getDropdownMenuVariables(state: DropdownMenuSliceState = defaultDropdownMenuState): Record<string, string> {
  return dropdownMenuGrouped.theme.getCSSVariables(state);
}

// An object literal (with literal id and name) because the docs generator reads slice id/name statically.
export const DropdownMenuThemeSlice: ThemeSlice<DropdownMenuSliceState, Record<string, string>, DropdownMenuSlicePatch> = /* @__PURE__ */ (() => ({
  ...dropdownMenuGrouped.theme,
  id: 'dropdownmenu',
  name: '⚙️ Dropdown Menu Shadow & Density',
}))();
