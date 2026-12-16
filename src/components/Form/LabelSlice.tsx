import { type ThemeSlice } from '../../theme/slice';
import { defineGroupedSlice, type SliceState, type SlicePatch } from '../../theme/groupedSlice';
import { css } from '../../theme/cssKinds';
import { type Size5 } from '../../theme/scale';
import { choiceGroup } from '../../theme/groups/choiceGroup';
import { spacingGroup } from '../../theme/groups/spacingGroup';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    label: Partial<LabelSliceState>;
  }
  interface ToolcribSlicePatchMap {
    label: LabelSlicePatch;
  }
}

/** @barrelExport */
export type LabelWeight = 'normal' | 'medium' | 'semibold' | 'bold';
export type LabelGap = Size5;

const WEIGHT_VALUE: Record<LabelWeight, string> = {
  normal: 'var(--ai-font-weight-normal, 400)',
  medium: 'var(--ai-font-weight-medium, 500)',
  semibold: 'var(--ai-font-weight-semibold, 600)',
  bold: 'var(--ai-font-weight-bold, 700)',
};

/**
 * Defaults to `weight: 'normal'` (unlike `FormField`'s own label, which opts into `'semibold'` via `overrides`)
 * so `<Label>` looks unchanged when reused as `Checkbox`'s wrapping label, where the existing text was never
 * bold. `Switch` opts into the wider `lg` gap via its own `overrides`.
 */
const weight = /* @__PURE__ */ choiceGroup({
  field: 'weight',
  vars: { '--ai-label-weight': 'other' },
  options: ['normal', 'medium', 'semibold', 'bold'],
  defaultOption: 'normal',
  emit: (w) => ({ '--ai-label-weight': css.other(WEIGHT_VALUE[w]) }),
});

/** The gap between the label text and its control: one step of the spacing scale, so it moves with `densityShift`. */
const gap = /* @__PURE__ */ spacingGroup({
  sites: { '--ai-label-gap': [1] },
  none: false,
  defaultStep: 'md',
});

export const labelGrouped = /* @__PURE__ */ defineGroupedSlice({
  id: 'label',
  name: '🏷️ Label Weight & Gap',
  category: 'Form Controls',
  groups: { weight, gap },
});

export type LabelSliceGroups = typeof labelGrouped.groups;
/** The label slice state: `{ weight; gap }`. */
export type LabelSliceState = SliceState<LabelSliceGroups>;
/** A label override: any subset of the groups; a group replaces the theme's whole. */
export type LabelSlicePatch = SlicePatch<LabelSliceGroups>;

export const defaultLabelState: LabelSliceState = /* @__PURE__ */ (() => labelGrouped.defaultState)();

export function getLabelVariables(state: LabelSliceState = defaultLabelState): Record<string, string> {
  return labelGrouped.theme.getCSSVariables(state);
}

// An object literal (with literal id and name) because the docs generator reads slice id/name statically.
export const LabelThemeSlice: ThemeSlice<LabelSliceState, Record<string, string>, LabelSlicePatch> = /* @__PURE__ */ (() => ({
  ...labelGrouped.theme,
  id: 'label',
  name: '🏷️ Label Weight & Gap',
}))();
