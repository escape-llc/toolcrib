import { type ThemeSlice } from './slice';
import { resolveSize, normalizeSize, SIZE3_STEPS, type Size3, type SizeNone } from './scale';

/** @barrelExport */
export type ShadowMode = Size3 | SizeNone;

/** One layer: `0 <y> <blur> rgba(0, 0, 0, <alpha>)`, every number a scale expression. */
function layer(step: Size3, y: number, blur: number, alpha: number): string {
  return `0 ${resolveSize('blur', step, y)} ${resolveSize('blur', step, blur)} rgba(0, 0, 0, ${resolveSize('alpha', step, alpha)})`;
}

/** Unknown or legacy values resolve to `md`. */
export function getShadowVariables(mode: ShadowMode = 'md'): Record<string, string> {
  const step = normalizeSize(mode, SIZE3_STEPS, { none: true }) as Size3 | SizeNone;
  if (step === 'none') {
    return { '--ai-shadow-sm': 'none', '--ai-shadow-md': 'none', '--ai-shadow-lg': 'none' };
  }
  return {
    '--ai-shadow-sm': layer(step, 0.125, 0.25, 0.1),
    '--ai-shadow-md': layer(step, 0.5, 1.5, 0.2),
    '--ai-shadow-lg': layer(step, 1.5, 3, 0.3),
  };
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

export const ShadowThemeSlice: ThemeSlice<ShadowMode> = {
  id: 'shadow',
  name: 'Elevation & Shadow Depth',
  category: 'Layout Primitives',
  defaultState: 'md',
  getCSSVariables: (mode) => getShadowVariables(mode),
};
