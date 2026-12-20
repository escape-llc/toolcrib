import { type ThemeSlice } from '../../theme/slice';
import { defineGroupedSlice, type SliceState, type SlicePatch } from '../../theme/groupedSlice';
import { css } from '../../theme/cssKinds';
import { resolveSize, type Size3, type SizeNone } from '../../theme/scale';
import { shadowGroup } from '../../theme/groups/shadowGroup';
import { stepGroup } from '../../theme/groups/stepGroup';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    popup: Partial<PopupSliceState>;
  }
  interface ToolcribSlicePatchMap {
    popup: PopupSlicePatch;
  }
}

/** @barrelExport */
export type PopupShadowDepth = Size3 | SizeNone;
export type PopupBorderStyle = Size3 | SizeNone;

/** The shadow depth step. */
const shadow = /* @__PURE__ */ shadowGroup({ var: '--ai-popup-shadow', layers: [[1.25, 3.125, -0.625, 0.3]] });
/** The border shorthand: the bare word none, else half the thickness unit at the step. */
const border = /* @__PURE__ */ stepGroup({
  var: '--ai-popup-border',
  kind: 'border',
  ladder: 'size3',
  none: true,
  defaultStep: 'md',
  render: (step) => css.border(step === 'none' ? 'none' : `${resolveSize('thickness', step, 0.5)} solid var(--ai-color-border)`),
});

export const popupGrouped = /* @__PURE__ */ defineGroupedSlice({
  id: 'popup',
  name: '💬 Popup Shadow & Border',
  category: 'Overlays',
  groups: { shadow, border },
});

export type PopupSliceGroups = typeof popupGrouped.groups;
/** The popup slice state: `{ shadow; border }`, each a `{ step }`. */
export type PopupSliceState = SliceState<PopupSliceGroups>;
/** A popup override: any subset of the groups; a group replaces the theme's whole. */
export type PopupSlicePatch = SlicePatch<PopupSliceGroups>;

export const defaultPopupState: PopupSliceState = /* @__PURE__ */ (() => popupGrouped.defaultState)();

export function getPopupVariables(state: PopupSliceState = defaultPopupState): Record<string, string> {
  return popupGrouped.theme.getCSSVariables(state);
}

// An object literal (with literal id and name) because the docs generator reads slice id/name statically.
export const PopupThemeSlice: ThemeSlice<PopupSliceState, Record<string, string>, PopupSlicePatch> = /* @__PURE__ */ (() => ({
  ...popupGrouped.theme,
  id: 'popup',
  name: '💬 Popup Shadow & Border',
}))();
