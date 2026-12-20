import { type ThemeSlice } from '../../theme/slice';
import { defineGroupedSlice, type SliceState, type SlicePatch } from '../../theme/groupedSlice';
import { type Size3, type Size5, type SizeNone } from '../../theme/scale';
import { spacingGroup } from '../../theme/groups/spacingGroup';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    tree: Partial<TreeSliceState>;
  }
  interface ToolcribSlicePatchMap {
    tree: TreeSlicePatch;
  }
}

/** @barrelExport */
export type TreeIndent = Size5 | SizeNone;
export type TreeItemGap = Size3 | SizeNone;

/** The per-level indent: one step of the spacing scale, or `none`, so it moves with `densityShift`. */
const indent = /* @__PURE__ */ spacingGroup({
  sites: { '--ai-tree-indent': [2.5] },
  none: true,
  defaultStep: 'md',
});

/** The gap between rows: three steps of the spacing scale, or `none` (the default, a fixed point of a shift). */
const itemGap = /* @__PURE__ */ spacingGroup({
  sites: { '--ai-tree-item-gap': [0.5] },
  none: true,
  ladder: 'size3',
  defaultStep: 'none',
});

export const treeGrouped = /* @__PURE__ */ defineGroupedSlice({
  id: 'tree',
  name: '🌳 Tree Indent & Row Spacing',
  category: 'Data Display',
  groups: { indent, itemGap },
});

export type TreeSliceGroups = typeof treeGrouped.groups;
/** The tree slice state: `{ indent; itemGap }`, each a `{ step }`. */
export type TreeSliceState = SliceState<TreeSliceGroups>;
/** A tree override: any subset of the groups; a group replaces the theme's whole. */
export type TreeSlicePatch = SlicePatch<TreeSliceGroups>;

export const defaultTreeState: TreeSliceState = /* @__PURE__ */ (() => treeGrouped.defaultState)();

export function getTreeVariables(state: TreeSliceState = defaultTreeState): Record<string, string> {
  return treeGrouped.theme.getCSSVariables(state);
}

// An object literal (with literal id and name) because the docs generator reads slice id/name statically.
export const TreeThemeSlice: ThemeSlice<TreeSliceState, Record<string, string>, TreeSlicePatch> = /* @__PURE__ */ (() => ({
  ...treeGrouped.theme,
  id: 'tree',
  name: '🌳 Tree Indent & Row Spacing',
}))();
