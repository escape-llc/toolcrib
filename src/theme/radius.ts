import { type ThemeSlice } from './slice';
import { defineGroupedSlice, type SliceState, type SlicePatch } from './groupedSlice';
import { css } from './cssKinds';
import { resolveSize, type Size5, type SizeNone } from './scale';
import { tierGroup, type TierMode } from './groups/tierGroup';

/** @barrelExport */
export type CornerRadiusMode = Size5 | SizeNone;

export interface RadiusVariables extends Record<string, string> {
  '--ai-radius-sm': string;
  '--ai-radius-md': string;
  '--ai-radius-lg': string;
  '--ai-radius-xl': string;
  '--ai-radius-full': string;
}

/** Fully round (pill) radius; the same in every mode, so it is not part of the scale. */
const RADIUS_FULL = '999rem';

/** The corner-radius family as a section over the viewport (`factors.ts`, support `{W}`), like `paddingGroup`. */
export const radiusGroup = /* @__PURE__ */ tierGroup({
  vars: { '--ai-radius-sm': 'length', '--ai-radius-md': 'length', '--ai-radius-lg': 'length', '--ai-radius-xl': 'length', '--ai-radius-full': 'length' },
  emit: (step: TierMode) => ({
    '--ai-radius-sm': resolveSize('radius', step, 0.67),
    '--ai-radius-md': resolveSize('radius', step, 1),
    '--ai-radius-lg': resolveSize('radius', step, 1.33),
    '--ai-radius-xl': resolveSize('radius', step, 2),
    '--ai-radius-full': css.length(RADIUS_FULL),
  }),
});

export const radiusGrouped = /* @__PURE__ */ defineGroupedSlice({
  id: 'radius',
  name: 'Corner Rounding Mode',
  category: 'Layout Primitives',
  groups: { mode: radiusGroup },
});

export type RadiusSliceGroups = typeof radiusGrouped.groups;
/** The radius slice state: `{ mode }`, a section over the viewport. */
export type RadiusSliceState = SliceState<RadiusSliceGroups>;
export type RadiusSlicePatch = SlicePatch<RadiusSliceGroups>;

/** Unknown or legacy values resolve to `md`. */
export function getRadiusVariables(mode: CornerRadiusMode): RadiusVariables {
  return radiusGroup.emit(radiusGroup.normalize(mode)) as RadiusVariables;
}

export function resolveRadius(
  radiusMode?: CornerRadiusMode,
  size: 'sm' | 'md' | 'lg' | 'xl' = 'md'
): string {
  if (!radiusMode) {
    return `var(--ai-radius-${size})`;
  }
  const vars = getRadiusVariables(radiusMode);
  return vars[`--ai-radius-${size}`];
}

// An object literal (with literal id and name) because the docs generator reads slice id/name statically.
export const RadiusThemeSlice: ThemeSlice<RadiusSliceState, Record<string, string>, RadiusSlicePatch> = /* @__PURE__ */ (() => ({
  ...radiusGrouped.theme,
  id: 'radius',
  name: 'Corner Rounding Mode',
}))();
