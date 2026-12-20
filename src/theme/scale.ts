import type { z } from 'zod';
import type { Zod } from './patchAlgebra';
import { defaultParameters } from './defaultParameters';
import { css, type Css } from './cssKinds';
import { propertyRulesCSS, type PropertyDeclarations } from './propertyRules';
import { STEP_KITS, normalizeStepFactors } from './stepKits';
import { defineKindedGroup } from './groupedSlice';
import { UNIT, type Unit } from './groups/constGroup';

export { STEP_BANDS, STEP_GRID, STEP_KITS, STEP_DECIMALS, normalizeStepFactors, stepFactorsMatchKit, toStepFactors, type StepFactors, type StepFactorKey } from './stepKits';
import { type Breakpoint } from './responsive';

/**
 * The unified size scale (issue #1204, campaign #1202). The ONLY place sizing
 * numbers (step multipliers and per-domain base units) are authored; every
 * component size resolves through `resolveSize` into a `calc()` over the CSS
 * variables `scaleVariables` emits, so one `--ai-scale` knob resizes the lot.
 * @barrelExport
 */
export type Size5 = 'xs' | 'sm' | 'md' | 'lg' | 'xl';
/** @barrelExport */
export type Size3 = 'sm' | 'md' | 'lg';
/** @barrelExport */
export type SizeNone = 'none';
/**
 * A hairline is the implementation-defined border width (CSS `thin`), not a step:
 * it is not on the scale and never multiplied.
 * @barrelExport
 */
export type SizeHairline = 'hairline';

/** Five-step ladder, ascending. */
export const SIZE5_STEPS: readonly Size5[] = ['xs', 'sm', 'md', 'lg', 'xl'];
/** Three-step ladder, ascending; a subset of `SIZE5_STEPS`. */
export const SIZE3_STEPS: readonly Size3[] = ['sm', 'md', 'lg'];
/** Four-step ladder, ascending (no `xs`); a subset of `SIZE5_STEPS`. */
export type Size4 = 'sm' | 'md' | 'lg' | 'xl';
export const SIZE4_STEPS: readonly Size4[] = ['sm', 'md', 'lg', 'xl'];

/**
 * Unitless multiplier per step. `md` is the identity step.
 *
 * The steps are not uniform in difference (+0.25, +0.25, +0.5, +0.5) on purpose.
 * Size is judged by ratio, so they approximate a geometric ladder over 0.5 to 2
 * (a constant ratio of about 1.414: 0.5, 0.707, 1, 1.414, 2), rounded to readable
 * numbers; neighbouring ratios are 1.5x or 1.33x. A uniform-difference ladder
 * (0.5 to 1.5) would cut the top end's range. Owner ruling 2026-12-08: keep these
 * values. `Size3` (`sm`, `md`, `lg`) is a subset of this ladder.
 */
export const STEP_MULTIPLIERS: Record<Size5, number> = /* @__PURE__ */ Object.assign({}, STEP_KITS.default, { md: 1 });

/**
 * The font ladder: each step's font size as a fraction of the master font size
 * (px). The ONLY table holding these numerals; `--ai-scale` does not scale fonts.
 */
export const FONT_RATIOS: Record<Size5, number> = {
  xs: 0.75,
  sm: 0.8125,
  md: 0.875,
  lg: 1,
  xl: 1.125,
};

/** `master x ratio` as a plain px length: at most 4 decimals, trailing zeros trimmed. */
function fontPx(master: number, ratio: number): string {
  return `${Number((master * ratio).toFixed(4))}px`;
}

/** `--ai-font-size-<step>` for a master font size in px, as plain px strings. */
export function fontSizeVariables(master: number): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const [step, ratio] of Object.entries(FONT_RATIOS)) vars[`--ai-font-size-${step}`] = fontPx(master, ratio);
  return vars;
}

/** One row of the font-size listing: a ladder step, a Text size or a control size. */
export interface FontDegree {
  group: 'Ladder' | 'Text' | 'Control';
  name: string;
  px: string;
  sample: string;
}

/**
 * Every font size the theme emits for a master font size, read live from
 * `FONT_RATIOS`: the ladder steps, the Text sizes (default text scale) and the
 * control sizes (`sm`/`md`/`lg` are ladder `xs`/`md`/`lg`).
 */
export function fontDegrees(master: number): FontDegree[] {
  const rows: FontDegree[] = [];
  for (const [step, ratio] of Object.entries(FONT_RATIOS)) {
    rows.push({ group: 'Ladder', name: `--ai-font-size-${step}`, px: fontPx(master, ratio), sample: `Ladder ${step}` });
  }
  for (const [step, ratio] of Object.entries(FONT_RATIOS)) {
    rows.push({ group: 'Text', name: `--ai-text-size-${step}`, px: fontPx(master, ratio), sample: `Text ${step}` });
  }
  const control: Record<Size3, Size5> = { sm: 'xs', md: 'md', lg: 'lg' };
  for (const [size, step] of Object.entries(control)) {
    rows.push({ group: 'Control', name: `--ai-font-size-control-${size}`, px: fontPx(master, FONT_RATIOS[step]), sample: `Control ${size}` });
  }
  return rows;
}

export const SCALE_DOMAINS = ['space', 'control', 'thickness', 'blur', 'alpha', 'radius'] as const;
export type ScaleDomain = (typeof SCALE_DOMAINS)[number];

/** One base unit per domain: rem for lengths, a unitless number for `alpha`. */
export const SCALE_UNITS: Record<ScaleDomain, string> = {
  space: '0.5rem',
  control: '2rem',
  thickness: '0.125rem',
  blur: '0.5rem',
  alpha: '0.5',
  radius: '0.375rem',
};

/**
 * The extent domain: viewport-relative lengths, a sibling of the rem domains (not a member of
 * `SCALE_DOMAINS`). `EXTENT_UNITS` is the inline axis in vw, `EXTENT_UNITS_BLOCK` the block axis
 * in vh; one value for `base` and one per breakpoint tier. The ONLY tables holding these
 * numbers. Tunable data: wider screens ask for a smaller share.
 */
export const EXTENT_UNITS: Record<'base' | Breakpoint, number> = { base: 85, sm: 60, md: 45, lg: 35, xl: 30 };
/** The block-axis (vh) counterpart of `EXTENT_UNITS`. */
export const EXTENT_UNITS_BLOCK: Record<'base' | Breakpoint, number> = { base: 50, sm: 45, md: 40, lg: 35, xl: 30 };

/**
 * An extent as a CSS length: the unit (per tier, from `extentCSS`) times the global scale times
 * the step, capped at the viewport on that axis.
 */
export function resolveExtent(step: Size5, axis: 'inline' | 'block'): string {
  const s = (SIZE5_STEPS as readonly string[]).includes(step) ? step : 'md';
  return axis === 'inline'
    ? `min(100vw, calc(var(--ai-unit-extent) * var(--ai-scale) * var(--ai-scale-${s})))`
    : `min(100vh, calc(var(--ai-unit-extent-block) * var(--ai-scale) * var(--ai-scale-${s})))`;
}

const extentRow = (t: 'base' | Breakpoint) => ({
  '--ai-unit-extent': css.length(`${EXTENT_UNITS[t]}vw`),
  '--ai-unit-extent-block': css.length(`${EXTENT_UNITS_BLOCK[t]}vh`),
});

/**
 * The extent units as a group with support `{W}` and a constant value: its section over the viewport is the
 * tables above, one row per point. It is emitted into the root sheet like any section (the base row in the root
 * rule, one `@media (min-width)` block per tier whose row differs from the one below), never inline, so the
 * browser picks the tier.
 */
export const extentGroup = /* @__PURE__ */ defineKindedGroup({
  vars: { '--ai-unit-extent': 'length', '--ai-unit-extent-block': 'length' },
  defaultValue: UNIT,
  emit: () => extentRow('base'),
  emitAt: (_value, e) => extentRow(e.W),
  support: ['W'],
  normalize: () => UNIT,
  schema: (z: Zod) => z.strictObject({}) as unknown as z.ZodType<Unit>,
});

/** Inline-to-block ratio of two-value paddings (`--ai-space-x-ratio`, unitless). */
export const SPACE_X_RATIO = '2';

/**
 * Returns `value` when it is on `ladder` (or `'none'` when opted in), else `'md'`.
 */
export function normalizeSize(
  value: unknown,
  ladder: readonly string[],
  opts?: { none?: boolean; hairline?: boolean },
): string {
  if (typeof value !== 'string') return 'md';
  if (value === 'none') return opts?.none === true ? 'none' : 'md';
  if (value === 'hairline') return opts?.hairline === true ? 'hairline' : 'md';
  return ladder.includes(value) ? value : 'md';
}

/**
 * Resolves a domain and step to a CSS length/number expression over the scale
 * variables. `'none'` is exactly `'0'`; an unknown step falls back to `md`.
 * `alpha` ignores the global scale and is clamped to 1.
 */
export function resolveSize(domain: 'alpha', step: Size5 | SizeNone | SizeHairline, factor?: number): Css<'alpha'>;
export function resolveSize(domain: Exclude<ScaleDomain, 'alpha'>, step: Size5 | SizeNone | SizeHairline, factor?: number): Css<'length'>;
export function resolveSize(domain: ScaleDomain, step: Size5 | SizeNone | SizeHairline, factor?: number): Css<'length'> | Css<'alpha'>;
export function resolveSize(domain: ScaleDomain, step: Size5 | SizeNone | SizeHairline, factor = 1): string {
  if (step === 'none') return '0';
  if (step === 'hairline') return 'thin';
  const s = (SIZE5_STEPS as readonly string[]).includes(step) ? step : 'md';
  if (domain === 'alpha') {
    return `min(1, calc(var(--ai-unit-alpha) * var(--ai-scale-${s}) * ${factor}))`;
  }
  return `calc(var(--ai-unit-${domain}) * var(--ai-scale) * var(--ai-scale-${s}) * ${factor})`;
}

/**
 * A slice field's stored value as a step: the value itself when it is on `ladder`
 * (or `'none'` when the field opted in), else the field's own default step.
 * Unknown, legacy or non-string values never throw.
 */
export function fieldStep(
  value: unknown,
  ladder: readonly string[],
  def: Size5 | SizeNone,
  opts?: { none?: boolean; hairline?: false },
): Size5 | SizeNone;
export function fieldStep(
  value: unknown,
  ladder: readonly string[],
  def: Size5 | SizeNone | SizeHairline,
  opts: { none?: boolean; hairline: true },
): Size5 | SizeNone | SizeHairline;
export function fieldStep(
  value: unknown,
  ladder: readonly string[],
  def: Size5 | SizeNone | SizeHairline,
  opts?: { none?: boolean; hairline?: boolean },
): Size5 | SizeNone | SizeHairline {
  if (typeof value !== 'string') return def;
  if (value === 'none') return opts?.none === true ? 'none' : def;
  if (value === 'hairline') return opts?.hairline === true ? 'hairline' : def;
  return ladder.includes(value) ? (value as Size5) : def;
}

/**
 * A space-domain value of one or more whitespace-separated tokens, one factor
 * per token (a multiple of `--ai-unit-space`). `'none'` is a bare `0` per token,
 * so the token count never changes.
 */
export function spaceTokens(step: Size5 | SizeNone, factors: readonly number[]): Css<'length'> {
  return sizeTokens('space', step, factors);
}

/**
 * Like `spaceTokens`, for any length domain (`control`, `thickness`, ...): one
 * factor per whitespace-separated token; `'none'` is a bare `0` per token.
 */
export function sizeTokens(domain: Exclude<ScaleDomain, 'alpha'>, step: Size5 | SizeNone | SizeHairline, factors: readonly number[]): Css<'length'> {
  if (step === 'none') return css.length(factors.map(() => '0').join(' '));
  if (step === 'hairline') return css.length(factors.map(() => 'thin').join(' '));
  return css.length(factors.map((f) => resolveSize(domain, step, f)).join(' '));
}

/**
 * A box-shadow of black layers `[y, blur, spread, alpha]`: offsets and sizes are
 * factors of the blur unit, each alpha a factor of the alpha unit (clamped to 1).
 * `'none'` is the bare word `none`.
 */
export function shadowValue(
  step: Size5 | SizeNone,
  layers: ReadonlyArray<readonly [y: number, blur: number, spread: number, alpha: number]>,
): Css<'shadow'> {
  if (step === 'none') return css.shadow('none');
  return css.shadow(
    layers
      .map(([y, blur, spread, alpha]) =>
        `0 ${resolveSize('blur', step, y)} ${resolveSize('blur', step, blur)} ${resolveSize('blur', step, spread)} rgba(0, 0, 0, ${resolveSize('alpha', step, alpha)})`,
      )
      .join(', '),
  );
}

/**
 * A plain number on the alpha unit (no `--ai-scale`, no clamp): `offset` plus
 * the step-scaled part, e.g. a brightness `1 + ...` or a recede amount. `'none'`
 * is a bare `0`.
 */
export function unitlessValue(step: Size5 | SizeNone, factor: number, offset = 0): Css<'ratio'> {
  if (step === 'none') return css.ratio('0');
  const s = (SIZE5_STEPS as readonly string[]).includes(step) ? step : 'md';
  const part = `var(--ai-unit-alpha) * var(--ai-scale-${s}) * ${factor}`;
  return css.ratio(offset === 0 ? `calc(${part})` : `calc(${offset} + ${part})`);
}

/** The CSS custom properties for a given scale (default scale when missing or invalid). */
export function scaleVariables(scale?: number, stepFactors?: unknown): Record<string, string> {
  const valid = typeof scale === 'number' && Number.isFinite(scale) && scale > 0;
  const vars: Record<string, string> = {
    '--ai-scale': String(valid ? scale : defaultParameters.scale),
  };
  const factors = normalizeStepFactors(stepFactors);
  for (const s of SIZE5_STEPS) vars[`--ai-scale-${s}`] = String(factors[s]);
  for (const d of SCALE_DOMAINS) vars[`--ai-unit-${d}`] = SCALE_UNITS[d];
  vars['--ai-space-x-ratio'] = SPACE_X_RATIO;
  return vars;
}

/** The registration of every scale variable, `initial` equal to the default emission. */
export function scaleDeclarations(): PropertyDeclarations {
  const initials: Record<string, string> = {
    ...scaleVariables(),
    ...fontSizeVariables(defaultParameters.masterFontSize),
    ...extentRow('base'),
  };
  const ratios = ['--ai-scale', ...SIZE5_STEPS.map((s) => `--ai-scale-${s}`), '--ai-space-x-ratio'];
  return Object.fromEntries(
    Object.entries(initials).map(([name, initial]) => {
      const kind = name === '--ai-unit-alpha' ? 'alpha' : ratios.includes(name) ? 'ratio' : 'length';
      return [name, { kind, inherits: true, initial }];
    }),
  );
}

/**
 * One `@property` rule per scale variable: the initial value is the single
 * fallback, so no component writes `var(--x, literal)`.
 */
export function scaleInitialValuesCSS(): string {
  return propertyRulesCSS(scaleDeclarations());
}
