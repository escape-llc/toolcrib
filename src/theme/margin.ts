import { resolveSize, normalizeSize, SIZE5_STEPS, type Size5, type SizeNone } from './scale';
import { tierGroup } from './groups/tierGroup';

/** @barrelExport */
export type MarginMode = Size5 | SizeNone;

/** Unknown or legacy values resolve to `md`. */
export function getMarginVariables(mode: MarginMode = 'md'): Record<string, string> {
  const step = normalizeSize(mode, SIZE5_STEPS, { none: true }) as Size5 | SizeNone;
  const r = (factor: number) => resolveSize('space', step, factor);
  return {
    '--ai-margin-xs': r(0.5),
    '--ai-margin-sm': r(1),
    '--ai-margin-md': r(1.75),
    '--ai-margin-lg': r(2.5),
    '--ai-margin-xl': r(3.5),
    '--ai-margin-gap': r(1.75),
  };
}

/** The margin family as a section over the viewport (`factors.ts`, support `{W}`), like `paddingGroup`. */
export const marginGroup = /* @__PURE__ */ tierGroup({
  vars: { '--ai-margin-xs': 'length', '--ai-margin-sm': 'length', '--ai-margin-md': 'length', '--ai-margin-lg': 'length', '--ai-margin-xl': 'length', '--ai-margin-gap': 'length' },
  emit: (mode) => getMarginVariables(mode) as never,
});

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

export const MarginThemeSlice = {
  id: 'margin',
  name: 'Margin & Element Spacing Mode',
  category: 'Layout Primitives' as const,
  defaultState: 'md' as MarginMode,
  getCSSVariables: (mode: MarginMode) => getMarginVariables(mode),
};
