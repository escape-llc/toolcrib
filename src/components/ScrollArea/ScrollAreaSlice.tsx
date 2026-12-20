import { type ThemeSlice } from '../../theme/slice';
import { defineGroupedSlice, type SliceState, type SlicePatch } from '../../theme/groupedSlice';
import { sizeTokens, type Size3, type SizeNone } from '../../theme/scale';
import { stepGroup } from '../../theme/groups/stepGroup';
import { blurGroup } from '../../theme/groups/blurGroup';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    scrollArea: Partial<ScrollAreaSliceState>;
  }
  interface ToolcribSlicePatchMap {
    scrollArea: ScrollAreaSlicePatch;
  }
}

/** @barrelExport */
export type ScrollbarWidth = Size3;

/** @barrelExport */
export type ScrollAreaEdgeFade = Size3 | SizeNone;

/** The scrollbar thumb width: a thickness-domain step. */
const thumb = /* @__PURE__ */ stepGroup({
  var: '--ai-scrollarea-thumb-size',
  kind: 'length',
  ladder: 'size3',
  none: false,
  defaultStep: 'md',
  render: (step) => sizeTokens('thickness', step, [4]),
});

/**
 * How far the edges with more content to scroll fade out. `none` is a bare 0 fade rather than a separate code path:
 * the mask's min(fade, overflow) stops then collapse to the edge.
 */
const fade = /* @__PURE__ */ blurGroup({ var: '--ai-scrollarea-fade-size', factor: 3 });

export const scrollAreaGrouped = /* @__PURE__ */ defineGroupedSlice({
  id: 'scrollArea',
  name: '📜 Scrollbar Width',
  category: 'Containers',
  groups: { thumb, fade },
});

export type ScrollAreaSliceGroups = typeof scrollAreaGrouped.groups;
/** The scroll area slice state: `{ thumb; fade }`, each a `{ step }`. */
export type ScrollAreaSliceState = SliceState<ScrollAreaSliceGroups>;
/** A scroll area override: any subset of the groups; a group replaces the theme's whole. */
export type ScrollAreaSlicePatch = SlicePatch<ScrollAreaSliceGroups>;

export const defaultScrollAreaState: ScrollAreaSliceState = /* @__PURE__ */ (() => scrollAreaGrouped.defaultState)();

export function getScrollAreaVariables(state: ScrollAreaSliceState = defaultScrollAreaState): Record<string, string> {
  return scrollAreaGrouped.theme.getCSSVariables(state);
}

// An object literal (with literal id and name) because the docs generator reads slice id/name statically.
export const ScrollAreaThemeSlice: ThemeSlice<ScrollAreaSliceState, Record<string, string>, ScrollAreaSlicePatch> = /* @__PURE__ */ (() => ({
  ...scrollAreaGrouped.theme,
  id: 'scrollArea',
  name: '📜 Scrollbar Width',
}))();
