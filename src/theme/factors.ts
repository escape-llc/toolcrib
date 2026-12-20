import { BREAKPOINTS } from './responsive';

/**
 * The factors of the theme environment (#1308, amendment A10): media conditions are not a side channel for
 * emitting CSS, they are factors of the model. The environment is a product of finite factors, `E = W x R x F`:
 *
 * | Factor | Points | Order | Media feature |
 * |---|---|---|---|
 * | `W` viewport | `base < sm < md < lg < xl` | a chain | `min-width` |
 * | `R` motion | `no-preference`, `reduce` | none | `prefers-reduced-motion` |
 * | `F` forced colors | `none`, `active` | none | `forced-colors` |
 *
 * Each factor has a default point (`base`, `no-preference`, `none`); the default point of `E` is also the server's
 * first paint. This module is the ONLY place a media query for a factor is spelled: a JS reader of a factor
 * (a component reading the viewport or the motion preference) never builds its own query string.
 */
export type Factor = 'W' | 'R' | 'F';

/** @barrelExport */
export const FACTOR_POINTS = {
  W: ['base', 'sm', 'md', 'lg', 'xl'],
  R: ['no-preference', 'reduce'],
  F: ['none', 'active'],
} as const;

export const FACTOR_DEFAULT = { W: 'base', R: 'no-preference', F: 'none' } as const;

/** The factors in the order their rules are emitted: `W` tiers ascending, then `R`, then `F`. */
export const FACTOR_ORDER: readonly Factor[] = ['W', 'R', 'F'];

export type WPoint = (typeof FACTOR_POINTS.W)[number];
export type RPoint = (typeof FACTOR_POINTS.R)[number];
export type FPoint = (typeof FACTOR_POINTS.F)[number];
/** One point of the environment `E`. */
export interface Env {
  W: WPoint;
  R: RPoint;
  F: FPoint;
}

/** The default point of `E`. */
export const defaultEnv = (): Env => ({ ...FACTOR_DEFAULT });

/**
 * The media query that holds exactly at `point` of `factor`. `null` only for the default `W` point: it is the
 * base rule and asks nothing. A `W` query is an up-set (`min-width`: the tier and every wider one); an `R` or `F`
 * query holds at its own point only.
 */
export function factorQuery(factor: 'W', point: WPoint): string | null;
export function factorQuery(factor: 'R', point: RPoint): string;
export function factorQuery(factor: 'F', point: FPoint): string;
export function factorQuery(factor: Factor, point: string): string | null;
export function factorQuery(factor: Factor, point: string): string | null {
  if (factor === 'W') return point === 'base' ? null : `(min-width: ${BREAKPOINTS[point as Exclude<WPoint, 'base'>]}px)`;
  if (factor === 'R') return `(prefers-reduced-motion: ${point})`;
  return `(forced-colors: ${point})`;
}
