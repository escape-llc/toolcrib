import { type ThemeParameters } from './harmonies';
import { type ShadowMode } from './shadow';
import { STEP_KITS, type StepFactors } from './stepKits';
import { type Size3 } from './scale';

// Lives in its own module (re-exported from ./serverThemeCSS, where it has
// always been importable) so that harmonies.ts can read
// `defaultParameters.harmonyMode` as its single fallback source without an
// import cycle: serverThemeCSS.ts imports harmonies.ts, so harmonies.ts
// cannot import serverThemeCSS.ts. The only import of harmonies here is
// type-only, erased at compile time.

// Shared with ThemeProvider (./themeContext, imports these back from
// ./serverThemeCSS) so the client component and the SSR function can never
// drift out of sync with each other -- see computeServerThemeCSS's own doc
// comment.
/**
 * How a container is told apart from what is under it: `border` draws a line (the original look), `surface`
 * drops the line and uses a lighter or darker surface level instead (`--ai-color-surface-1` to `-3`).
 * @barrelExport
 */
export type Separation = 'border' | 'surface';

export const defaultParameters: ThemeParameters & { shadowMode: ShadowMode; scale: number; masterFontSize: number; stepFactors: StepFactors; surfaceContrast: Size3; separation: Separation } = {
  // Matches presetThemes.ts's 'tailwind' preset — Tailwind CSS's blue-500
  // (#3b82f6) converted to HSV, light mode. Not derived from that preset
  // programmatically (see presetThemes.ts's header comment: presets are
  // pure bundled data with no dependency on this file); kept in sync by
  // hand, same as every preset here always has been.
  baseColor: { h: 217, s: 76, v: 96 },
  harmonyMode: 'analogous',
  hueSpread: 30,
  darkenLightenFactor: 1.0,
  saturationFactor: 1.0,
  paddingMode: 'md',
  marginMode: 'md',
  cornerRadiusMode: 'md',
  shadowMode: 'md',
  isDarkMode: false,
  scale: 1,
  stepFactors: STEP_KITS.default,
  masterFontSize: 16,
  surfaceContrast: 'md',
  separation: 'border',
};

/** `value` when it is a surface contrast step, else `defaultParameters.surfaceContrast` (read at call time). */
export function resolveSurfaceContrast(value: unknown): Size3 {
  return value === 'sm' || value === 'md' || value === 'lg' ? value : defaultParameters.surfaceContrast;
}

/** `value` when it is `border` or `surface`, else `defaultParameters.separation` (read at call time). */
export function resolveSeparation(value: unknown): Separation {
  return value === 'border' || value === 'surface' ? value : defaultParameters.separation;
}
