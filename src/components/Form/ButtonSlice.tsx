import { type ThemeSlice } from '../../theme/slice';
import { defineGroupedSlice, type SliceState, type SlicePatch } from '../../theme/groupedSlice';
import { css } from '../../theme/cssKinds';
import { type Size5, type SizeNone } from '../../theme/scale';
import { choiceGroup } from '../../theme/groups/choiceGroup';
import { spacingGroup } from '../../theme/groups/spacingGroup';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    button: Partial<ButtonSliceState>;
  }
  interface ToolcribSlicePatchMap {
    button: ButtonSlicePatch;
  }
}

/** @barrelExport */
export type ButtonFontWeight = 'normal' | 'semibold' | 'bold';
export type ButtonIconGap = Size5 | SizeNone;

const WEIGHT_VALUE: Record<ButtonFontWeight, string> = {
  normal: '500',
  semibold: '600',
  bold: '700',
};

const weight = /* @__PURE__ */ choiceGroup({
  field: 'weight',
  vars: { '--ai-button-font-weight': 'other' },
  options: ['normal', 'semibold', 'bold'],
  defaultOption: 'semibold',
  emit: (w) => ({ '--ai-button-font-weight': css.other(WEIGHT_VALUE[w]) }),
});

/** The gap between a button's icon and its text: one step of the spacing scale, or `none`, so it moves with `densityShift`. */
const iconGap = /* @__PURE__ */ spacingGroup({
  sites: { '--ai-button-icon-gap': [1] },
  none: true,
  defaultStep: 'md',
});

export const buttonGrouped = /* @__PURE__ */ defineGroupedSlice({
  id: 'button',
  name: '🔘 Button Weight & Icon Spacing',
  category: 'Form Controls',
  groups: { weight, iconGap },
});

export type ButtonSliceGroups = typeof buttonGrouped.groups;
/** The button slice state: `{ weight; iconGap }`. */
export type ButtonSliceState = SliceState<ButtonSliceGroups>;
/** A button override: any subset of the groups; a group replaces the theme's whole. */
export type ButtonSlicePatch = SlicePatch<ButtonSliceGroups>;

export const defaultButtonState: ButtonSliceState = /* @__PURE__ */ (() => buttonGrouped.defaultState)();

export function getButtonVariables(state: ButtonSliceState = defaultButtonState): Record<string, string> {
  return buttonGrouped.theme.getCSSVariables(state);
}

// An object literal (with literal id and name) because the docs generator reads slice id/name statically.
export const ButtonThemeSlice: ThemeSlice<ButtonSliceState, Record<string, string>, ButtonSlicePatch> = /* @__PURE__ */ (() => ({
  ...buttonGrouped.theme,
  id: 'button',
  name: '🔘 Button Weight & Icon Spacing',
}))();
