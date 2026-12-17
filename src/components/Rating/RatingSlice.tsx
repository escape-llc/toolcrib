import { type ThemeSlice } from '../../theme/slice';
import { defineGroupedSlice, type SliceState, type SlicePatch } from '../../theme/groupedSlice';
import { sizeTokens, type Size3, type Size5 } from '../../theme/scale';
import { spacingGroup } from '../../theme/groups/spacingGroup';
import { stepGroup } from '../../theme/groups/stepGroup';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    rating: Partial<RatingSliceState>;
  }
  interface ToolcribSlicePatchMap {
    rating: RatingSlicePatch;
  }
}

/** @barrelExport */
export type RatingIconSize = Size3;
export type RatingGap = Size5;

/** The icon size: a control-domain step (an icon is sized like a control, not spacing), so `densityShift` never moves it. */
const iconSize = /* @__PURE__ */ stepGroup({
  var: '--ai-rating-icon-size',
  kind: 'length',
  ladder: 'size3',
  none: false,
  defaultStep: 'md',
  render: (step) => sizeTokens('control', step, [0.6875]),
});

/** The gap between icons: one step of the spacing scale, so it moves with `densityShift`. */
const gap = /* @__PURE__ */ spacingGroup({
  sites: { '--ai-rating-gap': [0.5] },
  none: false,
  defaultStep: 'sm',
});

export const ratingGrouped = /* @__PURE__ */ defineGroupedSlice({
  id: 'rating',
  name: '⭐ Rating Icon Size & Gap',
  category: 'Form Controls',
  groups: { iconSize, gap },
});

export type RatingSliceGroups = typeof ratingGrouped.groups;
/** The rating slice state: `{ iconSize; gap }`, each a `{ step }`. */
export type RatingSliceState = SliceState<RatingSliceGroups>;
/** A rating override: any subset of the groups; a group replaces the theme's whole. */
export type RatingSlicePatch = SlicePatch<RatingSliceGroups>;

export const defaultRatingState: RatingSliceState = /* @__PURE__ */ (() => ratingGrouped.defaultState)();

export function getRatingVariables(state: RatingSliceState = defaultRatingState): Record<string, string> {
  return ratingGrouped.theme.getCSSVariables(state);
}

// An object literal (with literal id and name) because the docs generator reads slice id/name statically.
export const RatingThemeSlice: ThemeSlice<RatingSliceState, Record<string, string>, RatingSlicePatch> = /* @__PURE__ */ (() => ({
  ...ratingGrouped.theme,
  id: 'rating',
  name: '⭐ Rating Icon Size & Gap',
}))();
