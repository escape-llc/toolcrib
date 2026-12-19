import { type ThemeSlice } from './slice';
import { defineGroupedSlice, defineKindedGroup, type SliceState, type SlicePatch } from './groupedSlice';
import { css } from './cssKinds';
import type { Zod } from './patchAlgebra';
import { resolveSize, normalizeSize, SIZE3_STEPS, type Size3, type SizeNone } from './scale';

/** @barrelExport */
export type ShadowMode = Size3 | SizeNone;

/** One layer: `0 <y> <blur> rgba(0, 0, 0, <alpha>)`, every number a scale expression. */
function layer(step: Size3, y: number, blur: number, alpha: number) {
  return css.shadow(`0 ${resolveSize('blur', step, y)} ${resolveSize('blur', step, blur)} rgba(0, 0, 0, ${resolveSize('alpha', step, alpha)})`);
}

const coerce = (input: unknown): ShadowMode => normalizeSize(input, SIZE3_STEPS, { none: true }) as ShadowMode;

/**
 * The shadow depth family: one depth step (`none`, `sm`, `md`, `lg`), no tiers, driving the three elevation
 * variables. Unknown or legacy values resolve to `md`.
 */
export const shadowModeGroup = /* @__PURE__ */ defineKindedGroup({
  vars: { '--ai-shadow-sm': 'shadow', '--ai-shadow-md': 'shadow', '--ai-shadow-lg': 'shadow' },
  defaultValue: 'md' as ShadowMode,
  emit: (mode: ShadowMode) => {
    const step = coerce(mode);
    if (step === 'none') return { '--ai-shadow-sm': css.shadow('none'), '--ai-shadow-md': css.shadow('none'), '--ai-shadow-lg': css.shadow('none') };
    return {
      '--ai-shadow-sm': layer(step, 0.125, 0.25, 0.1),
      '--ai-shadow-md': layer(step, 0.5, 1.5, 0.2),
      '--ai-shadow-lg': layer(step, 1.5, 3, 0.3),
    };
  },
  normalize: coerce,
  schema: (z: Zod) => z.enum(['none', ...SIZE3_STEPS] as [ShadowMode, ...ShadowMode[]]),
});

export const shadowGrouped = /* @__PURE__ */ defineGroupedSlice({
  id: 'shadow',
  name: 'Elevation & Shadow Depth',
  category: 'Layout Primitives',
  groups: { mode: shadowModeGroup },
});

export type ShadowSliceGroups = typeof shadowGrouped.groups;
/** The shadow slice state: `{ mode }`, a depth step. */
export type ShadowSliceState = SliceState<ShadowSliceGroups>;
export type ShadowSlicePatch = SlicePatch<ShadowSliceGroups>;

/** Unknown or legacy values resolve to `md`. */
export function getShadowVariables(mode: ShadowMode = 'md'): Record<string, string> {
  return shadowModeGroup.emit(shadowModeGroup.normalize(mode)) as Record<string, string>;
}

export function resolveShadow(
  shadowModeProp?: ShadowMode,
  size: 'sm' | 'md' | 'lg' = 'md'
): string {
  if (shadowModeProp) {
    const vars = getShadowVariables(shadowModeProp);
    const key = `--ai-shadow-${size}` as keyof typeof vars;
    return vars[key];
  }
  return `var(--ai-shadow-${size})`;
}

// An object literal (with literal id and name) because the docs generator reads slice id/name statically.
export const ShadowThemeSlice: ThemeSlice<ShadowSliceState, Record<string, string>, ShadowSlicePatch> = /* @__PURE__ */ (() => ({
  ...shadowGrouped.theme,
  id: 'shadow',
  name: 'Elevation & Shadow Depth',
}))();
