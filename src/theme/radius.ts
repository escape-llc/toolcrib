import { resolveSize, normalizeSize, SIZE5_STEPS, type Size5, type SizeNone } from './scale';
import { tierGroup } from './groups/tierGroup';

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

/** Unknown or legacy values resolve to `md`. */
export function getRadiusVariables(mode: CornerRadiusMode): RadiusVariables {
  const step = normalizeSize(mode, SIZE5_STEPS, { none: true }) as Size5 | SizeNone;
  const r = (factor: number) => resolveSize('radius', step, factor);
  return {
    '--ai-radius-sm': r(0.67),
    '--ai-radius-md': r(1),
    '--ai-radius-lg': r(1.33),
    '--ai-radius-xl': r(2),
    '--ai-radius-full': RADIUS_FULL,
  };
}

/** The corner-radius family as a section over the viewport (`factors.ts`, support `{W}`), like `paddingGroup`. */
export const radiusGroup = /* @__PURE__ */ tierGroup({
  vars: { '--ai-radius-sm': 'length', '--ai-radius-md': 'length', '--ai-radius-lg': 'length', '--ai-radius-xl': 'length', '--ai-radius-full': 'length' },
  emit: (mode) => getRadiusVariables(mode) as never,
});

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

export const RadiusThemeSlice = {
  id: 'radius',
  name: 'Corner Rounding Mode',
  category: 'Layout Primitives' as const,
  defaultState: 'md' as CornerRadiusMode,
  getCSSVariables: (mode: CornerRadiusMode) => getRadiusVariables(mode),
};
