import { type ThemeSlice } from '../../theme/slice';
import { defineGroupedSlice, type SliceState, type SlicePatch } from '../../theme/groupedSlice';
import { css } from '../../theme/cssKinds';
import { numberGroup } from '../../theme/groups/numberGroup';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    vumeter: Partial<VuMeterSliceState>;
  }
  interface ToolcribSlicePatchMap {
    vumeter: VuMeterSlicePatch;
  }
}

export const VUMETER_THICKNESS_MIN = 1;
export const VUMETER_THICKNESS_MAX = 3;

/** Multiplier on the scale's height: 1 is the thin original, 3 is chunky. A unitless number, clamped. */
const thickness = /* @__PURE__ */ numberGroup({
  var: '--ai-vumeter-thickness',
  kind: 'ratio',
  min: VUMETER_THICKNESS_MIN,
  max: VUMETER_THICKNESS_MAX,
  default: 1.75,
  render: (n) => css.ratio(String(n)),
});

export const vuMeterGrouped = /* @__PURE__ */ defineGroupedSlice({
  id: 'vumeter',
  name: '🎚️ VU Meter Thickness',
  category: 'Data Display',
  groups: { thickness },
});

export type VuMeterSliceGroups = typeof vuMeterGrouped.groups;
/** The VU meter slice state: `{ thickness: { value } }`. */
export type VuMeterSliceState = SliceState<VuMeterSliceGroups>;
/** A VU meter override: any subset of the groups; a group replaces the theme's whole. */
export type VuMeterSlicePatch = SlicePatch<VuMeterSliceGroups>;

export const defaultVuMeterState: VuMeterSliceState = /* @__PURE__ */ (() => vuMeterGrouped.defaultState)();

export function getVuMeterVariables(state: VuMeterSliceState = defaultVuMeterState): Record<string, string> {
  return vuMeterGrouped.theme.getCSSVariables(state);
}

// An object literal (with literal id and name) because the docs generator reads slice id/name statically.
export const VuMeterThemeSlice: ThemeSlice<VuMeterSliceState, Record<string, string>, VuMeterSlicePatch> = /* @__PURE__ */ (() => ({
  ...vuMeterGrouped.theme,
  id: 'vumeter',
  name: '🎚️ VU Meter Thickness',
}))();
