/**
 * A fixed, named breakpoint scale -- deliberately not arbitrary pixel
 * values a caller picks per instance, matching every other "mode" prop
 * in this theme system (PaddingMode/MarginMode/CornerRadiusMode). Values
 * chosen to be familiar to anyone coming from Tailwind's own default
 * scale (see TAILWIND.md), not because this system derives from it.
 * @barrelExport
 */
export type Breakpoint = 'sm' | 'md' | 'lg' | 'xl';

export const BREAKPOINTS: Record<Breakpoint, number> = { sm: 640, md: 768, lg: 1024, xl: 1280 };

// Ascending order is load-bearing, not cosmetic: the tiers of a section over
// the viewport factor `W` (`factors.ts`) are emitted as one
// `@media (min-width: ...)` block per tier in this order, and CSS's own
// "min-width" queries all stay simultaneously true once crossed (they aren't
// mutually exclusive ranges), so a wider viewport's block winning is entirely
// a product of it being LATER in source order at equal specificity.
export const BREAKPOINT_ORDER: readonly Breakpoint[] = ['sm', 'md', 'lg', 'xl'];

/**
 * A mode value that's either a single static setting (today's existing
 * behavior, unchanged) or varies by breakpoint. `base` is unconditional --
 * also the SSR/first-paint value, since it is the default point of the
 * viewport factor.
 * @barrelExport
 */
export interface ResponsiveModeConfig<TMode extends string> {
  base: TMode;
  sm?: TMode;
  md?: TMode;
  lg?: TMode;
  xl?: TMode;
}

export function isResponsiveConfig<TMode extends string>(
  value: TMode | ResponsiveModeConfig<TMode> | undefined
): value is ResponsiveModeConfig<TMode> {
  return typeof value === 'object' && value !== null && 'base' in value;
}

export function resolveBaseMode<TMode extends string>(value: TMode | ResponsiveModeConfig<TMode>): TMode {
  return isResponsiveConfig(value) ? value.base : value;
}
