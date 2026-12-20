import { type ThemeSlice } from '../../theme/slice';
import { defineGroupedSlice, type SliceState, type SlicePatch } from '../../theme/groupedSlice';
import { type Size5 } from '../../theme/scale';
import { spacingGroup } from '../../theme/groups/spacingGroup';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    breadcrumb: Partial<BreadcrumbSliceState>;
  }
  interface ToolcribSlicePatchMap {
    breadcrumb: BreadcrumbSlicePatch;
  }
}

/** @barrelExport */
export type BreadcrumbGap = Size5;

/** The gap between items: one step of the spacing scale, so it moves with `densityShift`. */
const gap = /* @__PURE__ */ spacingGroup({
  sites: { '--ai-breadcrumb-gap': [1] },
  none: false,
  defaultStep: 'sm',
});

export const breadcrumbGrouped = /* @__PURE__ */ defineGroupedSlice({
  id: 'breadcrumb',
  name: '🍞 Breadcrumb Item Gap',
  category: 'Data Display',
  groups: { gap },
});

export type BreadcrumbSliceGroups = typeof breadcrumbGrouped.groups;
/** The breadcrumb slice state: `{ gap }`. */
export type BreadcrumbSliceState = SliceState<BreadcrumbSliceGroups>;
/** A breadcrumb override: any subset of the groups; a group replaces the theme's whole. */
export type BreadcrumbSlicePatch = SlicePatch<BreadcrumbSliceGroups>;

export const defaultBreadcrumbState: BreadcrumbSliceState = /* @__PURE__ */ (() => breadcrumbGrouped.defaultState)();

export function getBreadcrumbVariables(state: BreadcrumbSliceState = defaultBreadcrumbState): Record<string, string> {
  return breadcrumbGrouped.theme.getCSSVariables(state);
}

// An object literal (with literal id and name) because the docs generator reads slice id/name statically.
export const BreadcrumbThemeSlice: ThemeSlice<BreadcrumbSliceState, Record<string, string>, BreadcrumbSlicePatch> = /* @__PURE__ */ (() => ({
  ...breadcrumbGrouped.theme,
  id: 'breadcrumb',
  name: '🍞 Breadcrumb Item Gap',
}))();
