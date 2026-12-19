import { type ThemeSlice } from './slice';
import { defineGroupedSlice, type SliceState, type SlicePatch } from './groupedSlice';
import { resolveSize, type Size5, type SizeNone } from './scale';
import { tierGroup, type TierMode } from './groups/tierGroup';

/** @barrelExport */
export type MarginMode = Size5 | SizeNone;

/** The margin family as a section over the viewport (`factors.ts`, support `{W}`), like `paddingGroup`. */
export const marginGroup = /* @__PURE__ */ tierGroup({
  vars: { '--ai-margin-xs': 'length', '--ai-margin-sm': 'length', '--ai-margin-md': 'length', '--ai-margin-lg': 'length', '--ai-margin-xl': 'length', '--ai-margin-gap': 'length' },
  emit: (step: TierMode) => ({
    '--ai-margin-xs': resolveSize('space', step, 0.5),
    '--ai-margin-sm': resolveSize('space', step, 1),
    '--ai-margin-md': resolveSize('space', step, 1.75),
    '--ai-margin-lg': resolveSize('space', step, 2.5),
    '--ai-margin-xl': resolveSize('space', step, 3.5),
    '--ai-margin-gap': resolveSize('space', step, 1.75),
  }),
});

export const marginGrouped = /* @__PURE__ */ defineGroupedSlice({
  id: 'margin',
  name: 'Margin & Element Spacing Mode',
  category: 'Layout Primitives',
  groups: { mode: marginGroup },
});

export type MarginSliceGroups = typeof marginGrouped.groups;
/** The margin slice state: `{ mode }`, a section over the viewport. */
export type MarginSliceState = SliceState<MarginSliceGroups>;
export type MarginSlicePatch = SlicePatch<MarginSliceGroups>;

/** Unknown or legacy values resolve to `md`. */
export function getMarginVariables(mode: MarginMode = 'md'): Record<string, string> {
  return marginGroup.emit(marginGroup.normalize(mode)) as Record<string, string>;
}

/**
 * Resolves component margin or spacing gap.
 * If marginModeProp is provided, returns that mode's explicit margin overriding the global setting.
 * Otherwise returns CSS variable for automatic theme mode scaling.
 */
export function resolveMargin(
  marginModeProp?: MarginMode,
  size: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | 'gap' = 'md'
): string {
  if (marginModeProp) {
    const vars = getMarginVariables(marginModeProp);
    const key = `--ai-margin-${size}` as keyof typeof vars;
    return vars[key];
  }
  return `var(--ai-margin-${size})`;
}

// An object literal (with literal id and name) because the docs generator reads slice id/name statically.
export const MarginThemeSlice: ThemeSlice<MarginSliceState, Record<string, string>, MarginSlicePatch> = /* @__PURE__ */ (() => ({
  ...marginGrouped.theme,
  id: 'margin',
  name: 'Margin & Element Spacing Mode',
}))();
