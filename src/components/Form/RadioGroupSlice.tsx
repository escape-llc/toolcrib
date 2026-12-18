import { type ThemeSlice } from '../../theme/slice';
import { defineGroupedSlice, type SliceState, type SlicePatch } from '../../theme/groupedSlice';
import { type Size3, type Size5 } from '../../theme/scale';
import { scaleGroup } from '../../theme/groups/scaleGroup';
import { spacingGroup } from '../../theme/groups/spacingGroup';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    radiogroup: Partial<RadioGroupSliceState>;
  }
  interface ToolcribSlicePatchMap {
    radiogroup: RadioGroupSlicePatch;
  }
}

/** @barrelExport */
export type RadioGroupGap = Size5;
export type RadioGroupDotSize = Size3;

/** The option spacing: one spacing step drives the horizontal and the vertical gap, so it moves with `densityShift`. */
const gap = /* @__PURE__ */ spacingGroup({
  sites: {
    '--ai-radiogroup-gap-horizontal': [2.5],
    '--ai-radiogroup-gap-vertical': [1.25],
  },
  none: false,
  defaultStep: 'md',
});

/** The dot diameter and the inner dot, on the control unit (a size, not spacing: `densityShift` leaves it alone). */
const dotSize = /* @__PURE__ */ scaleGroup({
  sites: {
    '--ai-radiogroup-dot-size': { domain: 'control', factors: [0.5625] },
    '--ai-radiogroup-dot-inner-size': { domain: 'control', factors: [0.25] },
  },
  none: false,
  ladder: 'size3',
  defaultStep: 'md',
});

export const radioGroupGrouped = /* @__PURE__ */ defineGroupedSlice({
  id: 'radiogroup',
  name: '🔘 Radio Group Spacing & Dot Size',
  category: 'Form Controls',
  groups: { gap, dotSize },
});

export type RadioGroupSliceGroups = typeof radioGroupGrouped.groups;
/** The radio group slice state: `{ gap; dotSize }`. */
export type RadioGroupSliceState = SliceState<RadioGroupSliceGroups>;
/** A radio group override: any subset of the groups; a group replaces the theme's whole. */
export type RadioGroupSlicePatch = SlicePatch<RadioGroupSliceGroups>;

export const defaultRadioGroupState: RadioGroupSliceState = /* @__PURE__ */ (() => radioGroupGrouped.defaultState)();

export function getRadioGroupVariables(state: RadioGroupSliceState = defaultRadioGroupState): Record<string, string> {
  return radioGroupGrouped.theme.getCSSVariables(state);
}

// An object literal (with literal id and name) because the docs generator reads slice id/name statically.
export const RadioGroupThemeSlice: ThemeSlice<RadioGroupSliceState, Record<string, string>, RadioGroupSlicePatch> = /* @__PURE__ */ (() => ({
  ...radioGroupGrouped.theme,
  id: 'radiogroup',
  name: '🔘 Radio Group Spacing & Dot Size',
}))();
