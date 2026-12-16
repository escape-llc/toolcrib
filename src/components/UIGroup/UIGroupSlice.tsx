import { type ThemeSlice } from '../../theme/slice';
import { defineGroupedSlice, type SliceState, type SlicePatch } from '../../theme/groupedSlice';
import { sizeTokens, type Size3, type SizeNone } from '../../theme/scale';
import { stepGroup } from '../../theme/groups/stepGroup';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    uigroup: Partial<UIGroupSliceState>;
  }
  interface ToolcribSlicePatchMap {
    uigroup: UIGroupSlicePatch;
  }
}

/** @barrelExport */
export type UIGroupOverlap = Size3 | SizeNone;

/**
 * How far neighbouring borders overlap: one step of the thickness scale, or `none`. The old default (-0.0625rem) is
 * the ladder's xs, which Size3 lacks: sm (-0.09375rem) is the one documented drift in the default rendering.
 */
const overlap = /* @__PURE__ */ stepGroup({
  var: '--ai-uigroup-overlap',
  kind: 'length',
  ladder: 'size3',
  none: true,
  defaultStep: 'sm',
  render: (step) => sizeTokens('thickness', step, [-1]),
});

export const uiGroupGrouped = /* @__PURE__ */ defineGroupedSlice({
  id: 'uigroup',
  name: '🔗 UIGroup Border Overlap',
  category: 'Layout Primitives',
  groups: { overlap },
});

export type UIGroupSliceGroups = typeof uiGroupGrouped.groups;
/** The UIGroup slice state: `{ overlap }`. */
export type UIGroupSliceState = SliceState<UIGroupSliceGroups>;
/** A UIGroup override: any subset of the groups; a group replaces the theme's whole. */
export type UIGroupSlicePatch = SlicePatch<UIGroupSliceGroups>;

export const defaultUIGroupState: UIGroupSliceState = /* @__PURE__ */ (() => uiGroupGrouped.defaultState)();

export function getUIGroupVariables(state: UIGroupSliceState = defaultUIGroupState): Record<string, string> {
  return uiGroupGrouped.theme.getCSSVariables(state);
}

// An object literal (with literal id and name) because the docs generator reads slice id/name statically.
export const UIGroupThemeSlice: ThemeSlice<UIGroupSliceState, Record<string, string>, UIGroupSlicePatch> = /* @__PURE__ */ (() => ({
  ...uiGroupGrouped.theme,
  id: 'uigroup',
  name: '🔗 UIGroup Border Overlap',
}))();
