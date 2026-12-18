/**
 * Shared fixture for the #1214 (campaign #1202, phase 2D) tests: the Progress
 * track radius (ladder + a `round` boolean) and the HoverCard / Popup border
 * width (Size3 + none) moved onto the `radius` and `thickness` units of
 * `src/theme/scale.ts`.
 *
 * Oracles (nothing here is read from the new implementation):
 *  - field names, state keys, ladders, defaults and the exact formulas are the
 *    issue's contract (#1214);
 *  - the OLD default values are `0.625rem` (Progress `pill`) and
 *    `0.0625rem solid var(--ai-color-border, #e5e7eb)` (HoverCard/Popup `bordered`),
 *    stated in the issue. They are used for "defaults reproduce the old value
 *    exactly at scale 1" and for nothing else;
 *  - output variable names: `--ai-progress-radius` is the variable the Progress
 *    and Meter components read today (a `var(--ai-progress-radius, ...)` in the
 *    component sources); `--ai-hovercard-border` is named by the issue and
 *    `--ai-popup-border` is its "popup equivalent" (an API choice made here);
 *  - slice ids `progress`, `hoverCard`, `popup` are the registry ids (the two
 *    latter appear in the earlier phases' tables);
 *  - evaluation uses the independent CSS evaluator in cssCalc.ts.
 */
import { SIZE3_STEPS, SIZE5_STEPS, scaleVariables, type ScaleDomain } from '../../theme/scale';
import { sliceOf, REM_LITERAL, tokenize, stateWith, patchWith, undefinedPatch, defaultOf } from './spacingFields';
import { evalCss, topLevelExprs } from './cssCalc';
import { cornerRaw } from './slicesBatch6';

export { sliceOf, REM_LITERAL, tokenize, topLevelExprs, patchWith, undefinedPatch, defaultOf };

/**
 * `var(--x, fallback)` -> `var(--x)`. #1308 step 7: the literal colour fallbacks go (a grouped border is
 * `<width> solid var(--ai-color-border)`), and the contract is that names and values are unchanged with the fallbacks
 * ignored. Every border value read through this file is compared fallback-free, so the tests hold before and after.
 */
export const stripFallbacks = (v: string): string => v.replace(/var\((--[\w-]+),[^()]*\)/g, 'var($1)');

/** #1308 step 7 batch 6: one group `corner`; the ladder leaf is the dotted path `corner.radius`, the tag is `corner.kind`. */
export const PROGRESS = { slice: 'progress', group: 'corner', radiusKey: 'corner.radius', roundKey: 'corner.kind', variable: '--ai-progress-radius' } as const;
/** Old `pill`, in rem. */
export const OLD_ROUND_REM = 0.625;
/** The factor the round formula must use so that scale 1 gives exactly OLD_ROUND_REM (radius unit is 0.375rem). */
export const ROUND_FACTOR = OLD_ROUND_REM / 0.375;
export const PROGRESS_STEPS: readonly string[] = [...SIZE5_STEPS];
/** The Theme Editor's option order. */
export const PROGRESS_VALUES: string[] = ['none', ...SIZE5_STEPS];
export const PROGRESS_LEGACY = ['sharp', 'rounded', 'pill'];

export interface BorderField {
  typeName: string;
  slice: string;
  /** #1308 step 7 batch 2: the border is the `{ step }` of the group `border`. */
  key: 'step';
  group: 'border';
  variable: string;
}
export const BORDERS: BorderField[] = [
  { typeName: 'HoverCardBorderStyle', slice: 'hoverCard', key: 'step', group: 'border', variable: '--ai-hovercard-border' },
  { typeName: 'PopupBorderStyle', slice: 'popup', key: 'step', group: 'border', variable: '--ai-popup-border' },
];
export const BORDER_STEPS: readonly string[] = [...SIZE3_STEPS];
export const BORDER_VALUES: string[] = ['none', ...SIZE3_STEPS];
export const BORDER_LEGACY = ['bordered', 'borderless'];
/** Old `bordered` value, exactly. */
export const OLD_BORDER = '0.0625rem solid var(--ai-color-border, #e5e7eb)';
export const BORDER_TAIL = 'solid var(--ai-color-border)';
/** Thickness unit 0.125rem x 0.5 = the old 0.0625rem at scale 1, md. */
export const BORDER_FACTOR = 0.5;
export const OLD_BORDER_REM = 0.0625;

/** Words only the removed vocabularies used; none of them may label a ladder option. */
export const LEGACY_WORDS = /sharp|rounded|\bpill\b|bordered|borderless|subtle|compact|\bthin\b|\bthick\b|\blarge\b|\bsmall\b|\bmedium\b|rem\b/i;

/** Values that must be treated as unknown and resolve to the field default step. */
export function unknownRadius(): unknown[] {
  return [...PROGRESS_LEGACY, 'bordered', 'subtle', '', 'MD', ' md', 'md ', 'huge', 'auto', 'null', 'undefined', undefined, null, 0, 3, true, false, {}, [], 'constructor', '__proto__', 'toString'];
}
export function unknownBorder(): unknown[] {
  return [...BORDER_LEGACY, 'sharp', 'rounded', 'pill', 'subtle', 'thin', '', 'MD', ' md', 'md ', 'huge', 'auto', 'xs', 'xl', undefined, null, 0, 3, true, false, {}, [], 'constructor', '__proto__', 'toString'];
}

type Rec = Record<string, unknown>;

/**
 * #1308 step 7 batch 6: the Progress track is the group `corner` (a sum, see slicesBatch6.ts). `over` is still the OLD flat
 * description `{ round, trackRadius }`; this builds the state it means. An absent `round` is the default (round); a `round`
 * that is not a boolean is an unknown tag, so the whole default.
 */
function cornerState(over: Rec): Rec {
  if (!('round' in over) && !('trackRadius' in over)) return {};
  return { corner: cornerRaw('round' in over ? over.round : true, over.trackRadius) };
}

/** The Progress slice's variables for `over` merged onto the default state. */
export function progressVars(over: Rec): Record<string, string> {
  const s = sliceOf(PROGRESS.slice);
  return s.getCSSVariables({ ...s.defaultState, ...cornerState(over) }) as Record<string, string>;
}
/** The Progress radius value for `over` merged onto the default state; throws when absent. */
export function radiusOf(over: Rec): string {
  const v = progressVars(over)[PROGRESS.variable];
  if (typeof v !== 'string' || v === '') throw new Error(`${PROGRESS.variable} missing from the progress slice output`);
  return v;
}
/** The value for a state given WITHOUT the default merged in (a persisted legacy state). */
export function radiusOfRaw(state: Rec): string {
  const v = (sliceOf(PROGRESS.slice).getCSSVariables(cornerState(state) as never) as Record<string, string>)[PROGRESS.variable];
  if (typeof v !== 'string' || v === '') throw new Error(`${PROGRESS.variable} missing from the progress slice output`);
  return v;
}

/** The border slice's variables with exactly the one field replaced (inside its group). */
export function borderVars(b: BorderField, value: unknown): Record<string, string> {
  return sliceOf(b.slice).getCSSVariables(stateWith(b, value) as never) as Record<string, string>;
}
/** The border value of one step, the colour fallback stripped (see `stripFallbacks`). */
export function borderOf(b: BorderField, value: unknown): string {
  const v = borderVars(b, value)[b.variable];
  if (typeof v !== 'string' || v === '') throw new Error(`${b.variable} missing from the ${b.slice} slice output`);
  return stripFallbacks(v);
}
export function borderOfRaw(b: BorderField, state: Rec): string {
  const v = (sliceOf(b.slice).getCSSVariables(state as never) as Record<string, string>)[b.variable];
  if (typeof v !== 'string' || v === '') throw new Error(`${b.variable} missing from the ${b.slice} slice output`);
  return stripFallbacks(v);
}

/** The exact expression the contract gives for a border width at `step`. */
export function borderWidthExpr(step: string): string {
  return `calc(var(--ai-unit-thickness) * var(--ai-scale) * var(--ai-scale-${step}) * ${BORDER_FACTOR})`;
}
/** The exact border value the contract gives at `step` (`none` is the bare word). */
export function borderExpected(step: string): string {
  return step === 'none' ? 'none' : `${borderWidthExpr(step)} ${BORDER_TAIL}`;
}

/** Evaluates one lone length expression (a `calc(...)`, or a bare `0`), in rem, at a scale. */
export function evalLength(expr: string, scale = 1, extra: Record<string, string> = {}): number {
  return evalCss(expr, { ...scaleVariables(scale), ...extra });
}

/**
 * Evaluates a border value's width token at a scale. Throws unless the value is
 * `<one length expression> solid var(--ai-color-border, #e5e7eb)`: three top-level
 * tokens, the first a calc over the scale variables (so an unmigrated rem literal
 * cannot pass a law by having nothing to evaluate).
 */
export function borderWidth(value: string, scale = 1, extra: Record<string, string> = {}): number {
  const toks = tokenize(stripFallbacks(value));
  if (toks.length !== 3 || toks[1] !== 'solid' || toks[2] !== 'var(--ai-color-border)') {
    throw new Error(`expected '<width> solid var(--ai-color-border)' (a colour fallback is ignored), got: ${value}`);
  }
  const exprs = topLevelExprs(toks[0]);
  if (exprs.length !== 1 || exprs[0] !== toks[0]) throw new Error(`width must be a single calc() expression, got: ${toks[0]}`);
  return evalLength(toks[0], scale, extra);
}

/** `--ai-unit-<d>` multiplied by `k`, as an override map. */
export function scaledUnits(domains: readonly ScaleDomain[], k: number): Record<string, string> {
  const base = scaleVariables();
  return Object.fromEntries(domains.map((d) => [`--ai-unit-${d}`, `calc(${base[`--ai-unit-${d}`]} * ${k})`]));
}
/** Every unit that must NOT move a radius value. */
export const OTHER_FOR_RADIUS: ScaleDomain[] = ['space', 'control', 'thickness', 'blur', 'alpha'];
/** Every unit that must NOT move a border width. */
export const OTHER_FOR_BORDER: ScaleDomain[] = ['space', 'control', 'radius', 'blur', 'alpha'];
