import { type ThemeSlice } from '../../theme/slice';
import { defineGroupedSlice, type SliceState, type SlicePatch } from '../../theme/groupedSlice';
import { type Size3 } from '../../theme/scale';
import { scaleGroup } from '../../theme/groups/scaleGroup';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    togglecontrol: Partial<ToggleControlSliceState>;
  }
  interface ToolcribSlicePatchMap {
    togglecontrol: ToggleControlSlicePatch;
  }
}

/** Shared by `<Checkbox>` and `<Switch>` — both are small bounded toggle controls sized off the same scale. */
/** @barrelExport */
export type ToggleControlSize = Size3;

// Factors of the control unit (2rem) at md; every step scales them all by the
// same ladder multiplier, so the geometry holds on every step. The thumb's
// travel is *computed* from the others (width - thumb - 2*inset) instead of
// authored separately, so it can never drift out of sync with them.
const CHECKBOX = 0.5625;
const SWITCH = { width: 1.1875, height: 0.625, thumb: 0.5, inset: 0.0625 };
const TRAVEL = SWITCH.width - SWITCH.thumb - SWITCH.inset * 2;

/** The checkbox and switch geometry: one control-domain step drives all six sites. */
const size = /* @__PURE__ */ scaleGroup({
  sites: {
    '--ai-togglecontrol-checkbox-size': { domain: 'control', factors: [CHECKBOX] },
    '--ai-togglecontrol-switch-width': { domain: 'control', factors: [SWITCH.width] },
    '--ai-togglecontrol-switch-height': { domain: 'control', factors: [SWITCH.height] },
    '--ai-togglecontrol-switch-thumb-size': { domain: 'control', factors: [SWITCH.thumb] },
    '--ai-togglecontrol-switch-thumb-inset': { domain: 'control', factors: [SWITCH.inset] },
    '--ai-togglecontrol-switch-thumb-travel': { domain: 'control', factors: [TRAVEL] },
  },
  none: false,
  ladder: 'size3',
  defaultStep: 'md',
});

export const toggleControlGrouped = /* @__PURE__ */ defineGroupedSlice({
  id: 'togglecontrol',
  name: '☑️ Checkbox & Switch Size',
  category: 'Form Controls',
  groups: { size },
});

export type ToggleControlSliceGroups = typeof toggleControlGrouped.groups;
/** The toggle control slice state: `{ size }`, a `{ step }`. */
export type ToggleControlSliceState = SliceState<ToggleControlSliceGroups>;
/** A toggle control override: any subset of the groups; a group replaces the theme's whole. */
export type ToggleControlSlicePatch = SlicePatch<ToggleControlSliceGroups>;

export const defaultToggleControlState: ToggleControlSliceState = /* @__PURE__ */ (() => toggleControlGrouped.defaultState)();

export function getToggleControlVariables(state: ToggleControlSliceState = defaultToggleControlState): Record<string, string> {
  return toggleControlGrouped.theme.getCSSVariables(state);
}

// An object literal (with literal id and name) because the docs generator reads slice id/name statically.
export const ToggleControlThemeSlice: ThemeSlice<ToggleControlSliceState, Record<string, string>, ToggleControlSlicePatch> = /* @__PURE__ */ (() => ({
  ...toggleControlGrouped.theme,
  id: 'togglecontrol',
  name: '☑️ Checkbox & Switch Size',
}))();
