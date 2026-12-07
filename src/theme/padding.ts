import { resolveSize, normalizeSize, SIZE5_STEPS, type Size5, type SizeNone } from './scale';

/** @barrelExport */
export type PaddingMode = Size5 | SizeNone;

/** Two-value padding: block, then block x the inline/block ratio. */
function twoValue(step: Size5 | SizeNone, factor: number): string {
  if (step === 'none') return '0 0';
  const block = resolveSize('space', step, factor);
  return `${block} calc(${block} * var(--ai-space-x-ratio))`;
}

/** Unknown or legacy values resolve to `md`. */
export function getPaddingVariables(mode: PaddingMode = 'md'): Record<string, string> {
  const step = normalizeSize(mode, SIZE5_STEPS, { none: true }) as Size5 | SizeNone;
  return {
    '--ai-padding-xs': resolveSize('space', step, 0.5),
    '--ai-padding-sm': twoValue(step, 0.75),
    '--ai-padding-md': twoValue(step, 1),
    '--ai-padding-lg': twoValue(step, 1.5),
    '--ai-padding-xl': twoValue(step, 2),
  };
}

/**
 * Resolves component padding.
 * If paddingModeProp is provided, returns that mode's explicit padding overriding the global setting.
 * Otherwise returns CSS variable for automatic theme mode scaling.
 */
export function resolvePadding(
  paddingModeProp?: PaddingMode,
  size: 'xs' | 'sm' | 'md' | 'lg' | 'xl' = 'md'
): string {
  if (paddingModeProp) {
    const vars = getPaddingVariables(paddingModeProp);
    const key = `--ai-padding-${size}` as keyof typeof vars;
    return vars[key];
  }
  return `var(--ai-padding-${size})`;
}

export const PaddingThemeSlice = {
  id: 'padding',
  name: 'Padding Density Mode',
  category: 'Layout Primitives' as const,
  defaultState: 'md' as PaddingMode,
  getCSSVariables: (mode: PaddingMode) => getPaddingVariables(mode),
};
