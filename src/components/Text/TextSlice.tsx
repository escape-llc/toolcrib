import { type ThemeSlice } from '../../theme/slice';
import { defineGroupedSlice, type SliceState, type SlicePatch } from '../../theme/groupedSlice';
import { css } from '../../theme/cssKinds';
import { type Size3 } from '../../theme/scale';
import { choiceGroup } from '../../theme/groups/choiceGroup';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    text: Partial<TextSliceState>;
  }
  interface ToolcribSlicePatchMap {
    text: TextSlicePatch;
  }
}

/** @barrelExport */
export type TextSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';
/** @barrelExport */
export type TextScale = Size3;

// The font ladder variable (`--ai-font-size-<step>`, which follows the live
// master font size) x this slice's own scale factor, applied once.
const SCALE_FACTOR: Record<TextScale, number> = { sm: 0.9, md: 1, lg: 1.125 };

const size = (factor: number, s: TextSize) =>
  css.length(factor === 1 ? `var(--ai-font-size-${s})` : `calc(var(--ai-font-size-${s}) * ${factor})`);

/** How big the whole `<Text>` size ramp runs, relative to the master font size: one choice driving all five ramp variables. */
const scale = /* @__PURE__ */ choiceGroup({
  field: 'scale',
  vars: {
    '--ai-text-size-xs': 'length',
    '--ai-text-size-sm': 'length',
    '--ai-text-size-md': 'length',
    '--ai-text-size-lg': 'length',
    '--ai-text-size-xl': 'length',
  },
  options: ['sm', 'md', 'lg'],
  defaultOption: 'md',
  emit: (option) => {
    const factor = SCALE_FACTOR[option];
    return {
      '--ai-text-size-xs': size(factor, 'xs'),
      '--ai-text-size-sm': size(factor, 'sm'),
      '--ai-text-size-md': size(factor, 'md'),
      '--ai-text-size-lg': size(factor, 'lg'),
      '--ai-text-size-xl': size(factor, 'xl'),
    };
  },
});

export const textGrouped = /* @__PURE__ */ defineGroupedSlice({
  id: 'text',
  name: '🔡 Text Size Ramp',
  category: 'Layout Primitives',
  groups: { scale },
});

export type TextSliceGroups = typeof textGrouped.groups;
/** The text slice state: `{ scale }`, a `{ scale }` choice. */
export type TextSliceState = SliceState<TextSliceGroups>;
/** A text override: any subset of the groups; a group replaces the theme's whole. */
export type TextSlicePatch = SlicePatch<TextSliceGroups>;

export const defaultTextState: TextSliceState = /* @__PURE__ */ (() => textGrouped.defaultState)();

export function getTextVariables(state: TextSliceState = defaultTextState): Record<string, string> {
  return textGrouped.theme.getCSSVariables(state);
}

// An object literal (with literal id and name) because the docs generator reads slice id/name statically.
export const TextThemeSlice: ThemeSlice<TextSliceState, Record<string, string>, TextSlicePatch> = /* @__PURE__ */ (() => ({
  ...textGrouped.theme,
  id: 'text',
  name: '🔡 Text Size Ramp',
}))();
