import { type ThemeSlice } from '../../theme/slice';
import { defineGroupedSlice, type SliceState, type SlicePatch } from '../../theme/groupedSlice';
import { sizeTokens, type Size5, type SizeNone } from '../../theme/scale';
import { stepGroup } from '../../theme/groups/stepGroup';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    separator: Partial<SeparatorSliceState>;
  }
  interface ToolcribSlicePatchMap {
    separator: SeparatorSlicePatch;
  }
}

/** @barrelExport */
export type SeparatorThickness = Size5 | SizeNone;

/** The line's thickness: one step of the thickness scale, or `none`. */
const thickness = /* @__PURE__ */ stepGroup({
  var: '--ai-separator-thickness',
  kind: 'length',
  ladder: 'size5',
  none: true,
  defaultStep: 'xs',
  render: (step) => sizeTokens('thickness', step, [1]),
});

export const separatorGrouped = /* @__PURE__ */ defineGroupedSlice({
  id: 'separator',
  name: '➖ Separator Thickness',
  category: 'Layout Primitives',
  groups: { thickness },
});

export type SeparatorSliceGroups = typeof separatorGrouped.groups;
/** The separator slice state: `{ thickness }`. */
export type SeparatorSliceState = SliceState<SeparatorSliceGroups>;
/** A separator override: any subset of the groups; a group replaces the theme's whole. */
export type SeparatorSlicePatch = SlicePatch<SeparatorSliceGroups>;

export const defaultSeparatorState: SeparatorSliceState = /* @__PURE__ */ (() => separatorGrouped.defaultState)();

export function getSeparatorVariables(state: SeparatorSliceState = defaultSeparatorState): Record<string, string> {
  return separatorGrouped.theme.getCSSVariables(state);
}

// An object literal (with literal id and name) because the docs generator reads slice id/name statically.
export const SeparatorThemeSlice: ThemeSlice<SeparatorSliceState, Record<string, string>, SeparatorSlicePatch> = /* @__PURE__ */ (() => ({
  ...separatorGrouped.theme,
  id: 'separator',
  name: '➖ Separator Thickness',
}))();
