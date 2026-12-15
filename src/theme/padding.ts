import { resolveSize, normalizeSize, SIZE5_STEPS, type Size5, type SizeNone } from './scale';
import { tierGroup } from './groups/tierGroup';

/** @barrelExport */
export type PaddingMode = Size5 | SizeNone;

/** The two sides of a two-value padding: block, then block x the inline/block ratio. */
function twoSides(step: Size5 | SizeNone, factor: number): [block: string, inline: string] {
  if (step === 'none') return ['0', '0'];
  const block = resolveSize('space', step, factor);
  return [block, `calc(${block} * var(--ai-space-x-ratio))`];
}

/** Two-value padding: block, then block x the inline/block ratio. */
function twoValue(step: Size5 | SizeNone, factor: number): string {
  return twoSides(step, factor).join(' ');
}

/** The factor of the `lg` padding, the one a content slot (Card content, the sidebar) takes with a `paddingMode`. */
const LG_FACTOR = 1.5;

/**
 * The block and the inline side of `resolvePadding(mode, 'lg')`, for a part that writes `padding-block` and
 * `padding-inline` apart.
 */
export function resolveLgPaddingSides(mode: PaddingMode): { block: string; inline: string } {
  const [block, inline] = twoSides(normalizeSize(mode, SIZE5_STEPS, { none: true }) as Size5 | SizeNone, LG_FACTOR);
  return { block, inline };
}

/** Unknown or legacy values resolve to `md`. */
export function getPaddingVariables(mode: PaddingMode = 'md'): Record<string, string> {
  const step = normalizeSize(mode, SIZE5_STEPS, { none: true }) as Size5 | SizeNone;
  return {
    '--ai-padding-xs': resolveSize('space', step, 0.5),
    '--ai-padding-sm': twoValue(step, 0.75),
    '--ai-padding-md': twoValue(step, 1),
    '--ai-padding-lg': twoValue(step, LG_FACTOR),
    '--ai-padding-xl': twoValue(step, 2),
  };
}

/**
 * The padding family as a section over the viewport (`factors.ts`, support `{W}`): a base mode and the tiers that
 * change it. The root sheet writes the base and one `@media (min-width)` block per tier that changes something.
 */
export const paddingGroup = /* @__PURE__ */ tierGroup({
  vars: { '--ai-padding-xs': 'length', '--ai-padding-sm': 'length', '--ai-padding-md': 'length', '--ai-padding-lg': 'length', '--ai-padding-xl': 'length' },
  emit: (mode) => getPaddingVariables(mode) as never,
});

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
