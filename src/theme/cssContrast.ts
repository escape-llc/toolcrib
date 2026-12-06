// Issue #1185: contrast-derived theme colors are emitted as CSS expressions, not
// solved in JS. These are the pure string builders for those expressions.
//
// The solves are closed-form in linear light: a relative color,
// `color(from <seed> srgb-linear calc(...))`, scales the seed's channels so its WCAG
// luminance lands on the luminance that yields the target ratio against a background.
// CSS cannot read one color's luminance into another color's expression, so the
// background's luminance is handed over as a plain number variable (`<y>`, usually
// `var(--ai-lum-...)`). The target luminance is clamped to [0, 1], so a background no
// color can contrast with degrades to pure black or white, never an invalid value.

/** WCAG relative luminance of the origin color's own linear channels, as a CSS expression. */
const LUM = '(0.2126 * r + 0.7152 * g + 0.0722 * b)';

/** Margin added to a guaranteed ratio so 8-bit rounding of the paint cannot dip below it. */
export const CONTRAST_MARGIN = 0.06;

/** The CSS ratio to solve for, given the ratio the theme guarantees. */
export const solveRatio = (guarantee: number): number => Math.round((guarantee + CONTRAST_MARGIN) * 100) / 100;

/** `seed` darkened (luminance only) until it reaches `ratio`:1 against a background of luminance `y`. */
export function darken(seed: string, y: string, ratio: number): string {
  const T = `clamp(0, (${y} + 0.05) / ${ratio} - 0.05, 1)`;
  const k = `min(1, ${T} / max(${LUM}, 0.0001))`;
  return `color(from ${seed} srgb-linear calc(r * ${k}) calc(g * ${k}) calc(b * ${k}))`;
}

/**
 * `seed` lightened until it reaches `ratio`:1 against a background of luminance `y`.
 * Scales up until a channel hits the gamut edge, then mixes toward white for the rest.
 */
export function lighten(seed: string, y: string, ratio: number): string {
  const T = `clamp(0, ${ratio} * (${y} + 0.05) - 0.05, 1)`;
  const k = `min(max(1, ${T} / max(${LUM}, 0.0001)), 1 / max(r, g, b, 0.0001))`;
  const scaled = `color(from ${seed} srgb-linear calc(r * ${k}) calc(g * ${k}) calc(b * ${k}))`;
  const t = `max(0, (${T} - ${LUM}) / max(1 - ${LUM}, 0.0001))`;
  return `color(from ${scaled} srgb-linear calc(r + (1 - r) * ${t}) calc(g + (1 - g) * ${t}) calc(b + (1 - b) * ${t}))`;
}

/** Darken on a light theme, lighten on a dark one. */
export function solveContrast(isDarkMode: boolean, seed: string, y: string, ratio: number): string {
  return (isDarkMode ? lighten : darken)(seed, y, ratio);
}

/**
 * Pure black or pure white, whichever contrasts more with `origin` (a CSS color,
 * e.g. `var(--ai-color-primary)`). The two are equal at Y* = sqrt(1.05 * 0.05) - 0.05;
 * below it white wins, above it black. The luminance is read off the origin itself,
 * so no number variable is needed.
 */
export function blackOrWhiteOn(origin: string, y?: string): string {
  const yStar = (Math.sqrt(1.05 * 0.05) - 0.05).toFixed(5);
  const s = `max(0, sign(${yStar} - ${y ?? LUM}))`;
  return `color(from ${origin} srgb-linear calc(1 * ${s}) calc(1 * ${s}) calc(1 * ${s}))`;
}

/** A number variable value with exactly 4 decimals (3 decimals is not enough to hold the guarantee). */
export const lumValue = (y: number): string => y.toFixed(4);
