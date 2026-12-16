import { type ThemeSlice } from '../../theme/slice';
import { defineGroupedSlice, type SliceState, type SlicePatch } from '../../theme/groupedSlice';
import { sizeTokens, type Size5, type SizeNone } from '../../theme/scale';
import { spacingGroup } from '../../theme/groups/spacingGroup';
import { stepGroup } from '../../theme/groups/stepGroup';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    input: Partial<InputSliceState>;
  }
  interface ToolcribSlicePatchMap {
    input: InputSlicePatch;
  }
}

/** Shared by `<Input>` and `<Textarea>`: both are plain bordered text fields with the same visual knobs. */
/** @barrelExport */
export type InputPadding = Size5;
export type InputBorderWidth = Size5 | SizeNone;

/** The field's padding: one step of the spacing scale, so it moves with `densityShift`. */
const padding = /* @__PURE__ */ spacingGroup({
  sites: { '--ai-input-padding': [1, 1.5] },
  none: false,
  defaultStep: 'md',
});

/** The border width: a thickness step (not spacing, so no density shift), with `none` the lowest position. */
const borderWidth = /* @__PURE__ */ stepGroup({
  var: '--ai-input-border-width',
  kind: 'length',
  ladder: 'size5',
  none: true,
  defaultStep: 'xs',
  render: (step) => sizeTokens('thickness', step, [1]),
});

export const inputGrouped = /* @__PURE__ */ defineGroupedSlice({
  id: 'input',
  name: '📝 Input & Textarea Padding & Border',
  category: 'Form Controls',
  groups: { padding, borderWidth },
});

export type InputSliceGroups = typeof inputGrouped.groups;
/** The input slice state: `{ padding; borderWidth }`, each a `{ step }`. */
export type InputSliceState = SliceState<InputSliceGroups>;
/** An input override: any subset of the groups; a group replaces the theme's whole. */
export type InputSlicePatch = SlicePatch<InputSliceGroups>;

export const defaultInputState: InputSliceState = /* @__PURE__ */ (() => inputGrouped.defaultState)();

export function getInputVariables(state: InputSliceState = defaultInputState): Record<string, string> {
  return inputGrouped.theme.getCSSVariables(state);
}

// An object literal (with literal id and name) because the docs generator reads slice id/name statically.
export const InputThemeSlice: ThemeSlice<InputSliceState, Record<string, string>, InputSlicePatch> = /* @__PURE__ */ (() => ({
  ...inputGrouped.theme,
  id: 'input',
  name: '📝 Input & Textarea Padding & Border',
}))();
