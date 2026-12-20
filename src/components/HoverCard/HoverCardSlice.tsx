import { type ThemeSlice } from '../../theme/slice';
import { defineGroupedSlice, type SliceState, type SlicePatch } from '../../theme/groupedSlice';
import { css } from '../../theme/cssKinds';
import { resolveSize, type Size3, type SizeNone } from '../../theme/scale';
import { shadowGroup } from '../../theme/groups/shadowGroup';
import { stepGroup } from '../../theme/groups/stepGroup';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    hoverCard: Partial<HoverCardSliceState>;
  }
  interface ToolcribSlicePatchMap {
    hoverCard: HoverCardSlicePatch;
  }
}

/** @barrelExport */
export type HoverCardShadowDepth = Size3 | SizeNone;
export type HoverCardBorderStyle = Size3 | SizeNone;

/** The shadow depth step. */
const shadow = /* @__PURE__ */ shadowGroup({ var: '--ai-hovercard-shadow', layers: [[1.25, 3.125, -0.625, 0.3]] });
/** The border shorthand: the bare word none, else half the thickness unit at the step. */
const border = /* @__PURE__ */ stepGroup({
  var: '--ai-hovercard-border',
  kind: 'border',
  ladder: 'size3',
  none: true,
  defaultStep: 'md',
  render: (step) => css.border(step === 'none' ? 'none' : `${resolveSize('thickness', step, 0.5)} solid var(--ai-color-border)`),
});

export const hoverCardGrouped = /* @__PURE__ */ defineGroupedSlice({
  id: 'hoverCard',
  name: '🪧 Hover Card Shadow & Border',
  category: 'Overlays',
  groups: { shadow, border },
});

export type HoverCardSliceGroups = typeof hoverCardGrouped.groups;
/** The hover card slice state: `{ shadow; border }`, each a `{ step }`. */
export type HoverCardSliceState = SliceState<HoverCardSliceGroups>;
/** A hover card override: any subset of the groups; a group replaces the theme's whole. */
export type HoverCardSlicePatch = SlicePatch<HoverCardSliceGroups>;

export const defaultHoverCardState: HoverCardSliceState = /* @__PURE__ */ (() => hoverCardGrouped.defaultState)();

export function getHoverCardVariables(state: HoverCardSliceState = defaultHoverCardState): Record<string, string> {
  return hoverCardGrouped.theme.getCSSVariables(state);
}

// An object literal (with literal id and name) because the docs generator reads slice id/name statically.
export const HoverCardThemeSlice: ThemeSlice<HoverCardSliceState, Record<string, string>, HoverCardSlicePatch> = /* @__PURE__ */ (() => ({
  ...hoverCardGrouped.theme,
  id: 'hoverCard',
  name: '🪧 Hover Card Shadow & Border',
}))();
