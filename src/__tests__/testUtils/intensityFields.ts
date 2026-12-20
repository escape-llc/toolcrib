/**
 * Shared fixture for the #1212 (campaign #1202, phase 2C) intensity tests:
 * shadow depth, backdrop blur, emphasis and overlay darkness fields moved onto
 * the `blur` and `alpha` units of `src/theme/scale.ts`.
 *
 * Oracles (nothing here is read from the new implementation):
 *  - the field list, ladders (all Size3), `none` opt-ins, slice ids and state keys
 *    are the issue's field table and rulings 1-4 (#1212);
 *  - `old` is each output variable's OLD DEFAULT value, copied from the slice
 *    tables as they stood on main at e4d8717 (git history is the oracle for
 *    ruling 1: "`md` is the old default value of the field, reproduced exactly at
 *    scale 1"). It is used for that and for nothing else. Every old default is the
 *    word `subtle` / `normal`, which becomes `md`;
 *  - `oldOther` records the old NON-default values for documentation only. Ruling 1
 *    says those map to the nearest step and follow the ladder multipliers, so they
 *    may drift from the old exact values; they are never asserted;
 *  - evaluation uses the independent CSS evaluator in cssCalc.ts (calc, min, var).
 *
 * The per-field factor is unknown to the tests, so every law is factor-free.
 */
import { SIZE3_STEPS, scaleVariables, type ScaleDomain } from '../../theme/scale';
import { sliceOf, REM_LITERAL, tokenize, varsFor, patchWith, undefinedPatch, defaultOf, fieldPath, stateWith } from './spacingFields';
import { evalCss, evalValue, topLevelExprs } from './cssCalc';

// The grouped-slice helpers are shared with the spacing fixture (#1307): a field is `group.key` in a grouped slice.
export { sliceOf, REM_LITERAL, tokenize, topLevelExprs, varsFor, patchWith, undefinedPatch, defaultOf, fieldPath, stateWith };

/**
 * How one output variable is built:
 *  - `shadow`: a box-shadow whose lengths are on the blur unit and whose colour
 *    alphas are on the alpha unit; `none` is the bare word `none`;
 *  - `length`: one blur-unit length; `none` is a bare `0`;
 *  - `alpha`: one alpha-unit number inside a colour; there is no `none`;
 *  - `unitless`: a plain number (arbiter rulings on #1212): `offset + calc(var(--ai-unit-alpha)
 *    * var(--ai-scale-<step>) * f)`, no `--ai-scale`, no clamp, no rem; `none` (where opted in)
 *    is a bare `0`. The recede step (offset 0) and the chart hover brightness (offset 1).
 */
export type VarKind = 'shadow' | 'length' | 'alpha' | 'unitless';

export interface IntensityVar {
  kind: VarKind;
  /** Non-zero length tokens of the old default value, in rem, in textual order. */
  lengths: number[];
  /** Colour alpha tokens of the old default value, in textual order. */
  alphas: number[];
  /** The old default value when the variable is `unitless` (a plain number). */
  free?: number;
  /** The constant the step-scaled part is added to (`unitless` only). */
  offset?: number;
}

export interface IntensityField {
  /** Unique id of this table row. */
  name: string;
  /** Exported type name, as in the source today (ruling 1). */
  typeName: string;
  slice: string;
  key: string;
  /** Set for a grouped slice (#1307): the group whose value holds `key`. */
  group?: string;
  /** Field opts into `none`. */
  none: boolean;
  /** Mapped step of the field's current default: always `md` (ruling 1). */
  def: 'md';
  /** Output variable -> its old default value. */
  old: Record<string, IntensityVar>;
  /** Old non-default values, documentation only, never asserted. */
  oldOther: string[];
  /** Raised to the arbiter: the issue's formula does not obviously fit this field. */
  flag?: string;
}

const shadow = (lengths: number[], alphas: number[]): IntensityVar => ({ kind: 'shadow', lengths, alphas });
const length = (n: number): IntensityVar => ({ kind: 'length', lengths: [n], alphas: [] });
const alpha = (n: number): IntensityVar => ({ kind: 'alpha', lengths: [], alphas: [n] });
const unitless = (n: number, offset: number): IntensityVar => ({ kind: 'unitless', lengths: [], alphas: [], free: n, offset });

const MENU_SHADOW = shadow([0.625, 1.5625, -0.3125], [0.15]);
const MENU_OTHER = ['elevated: 0 1.25rem 2.5rem -0.5rem rgba(0,0,0,0.28)'];

const S = (
  name: string, slice: string, key: string, none: boolean, old: Record<string, IntensityVar>, oldOther: string[], flag?: string, group?: string,
): IntensityField => ({ name, typeName: name, slice, key, none, def: 'md', old, oldOther, flag, ...(group ? { group } : {}) });

export const FIELDS: IntensityField[] = [
  // shadow depth, Size3 + none (old subtle | elevated; the old default subtle becomes md)
  // #1308 step 7 batch 5: Chart and ScrollArea are grouped; the shadow depth, the hover emphasis and the edge fade are the `{ step }` of their groups
  S('ChartTooltipShadow', 'chart', 'step', true, { '--ai-chart-tooltip-shadow': shadow([0.25, 0.75, -0.125], [0.15]) },
    ['elevated: 0 0.75rem 1.5rem -0.25rem rgba(0, 0, 0, 0.28)'], undefined, 'tooltip'),
  // #1308 step 7 batch 2: these slices are grouped; the shadow depth is the `{ step }` of the group `shadow`
  S('ContextMenuShadowDepth', 'contextmenu', 'step', true, { '--ai-contextmenu-shadow': MENU_SHADOW }, MENU_OTHER, undefined, 'shadow'),
  S('DropdownMenuShadowDepth', 'dropdownmenu', 'step', true, { '--ai-dropdownmenu-shadow': MENU_SHADOW }, MENU_OTHER, undefined, 'shadow'),
  S('HoverCardShadowDepth', 'hoverCard', 'step', true, { '--ai-hovercard-shadow': MENU_SHADOW }, MENU_OTHER, undefined, 'shadow'),
  S('PopupShadowDepth', 'popup', 'step', true, { '--ai-popup-shadow': MENU_SHADOW }, MENU_OTHER, undefined, 'shadow'),
  S('ToastShadowDepth', 'toast', 'step', true, { '--ai-toast-shadow': shadow([0.625, 0.9375, -0.1875, 0.25, 0.375, -0.125], [0.12, 0.06]) },
    ['elevated: 0 1.25rem 1.875rem -0.375rem rgba(0,0,0,0.22), 0 0.5rem 0.75rem -0.25rem rgba(0,0,0,0.12)'], undefined, 'shadow'),
  // backdrop blur, Size3 + none (old none | subtle | heavy; the old default subtle becomes md)
  S('ModalBackdropBlur', 'modal', 'step', true, { '--ai-modal-backdrop-blur': length(0.1875) }, ['heavy: 0.5rem'], undefined, 'backdrop'),
  S('AlertDialogBackdropBlur', 'alertdialog', 'step', true, { '--ai-alertdialog-backdrop-blur': length(0.1875) }, ['heavy: 0.5rem'], undefined, 'backdrop'),
  S('DrawerBackdrop', 'drawer', 'step', true, { '--ai-drawer-backdrop-blur': length(0.125) }, ['heavy: 0.5rem'], undefined, 'backdrop'),
  S('ModalNestedRecede', 'modal', 'step', true, { '--ai-modal-nested-scale-step': unitless(0.04, 0) }, ['strong: 0.08'], undefined, 'recede'),
  S('ScrollAreaEdgeFade', 'scrollArea', 'step', true, { '--ai-scrollarea-fade-size': length(1.5) }, ['strong: 3rem', 'none: 0px'], undefined, 'fade'),
  // emphasis, Size3 (old subtle | bold)
  S('ChartHoverEmphasis', 'chart', 'step', false,
    { '--ai-chart-hover-ring-width': length(0.125), '--ai-chart-hover-brightness': unitless(1.1, 1) },
    ['bold: ring 0.1875rem, brightness 1.2'], undefined, 'hover'),
  // overlay darkness, Size3 (alpha unit; old light | normal | dark; the old default normal becomes md)
  S('ModalOverlayDarkness', 'modal', 'step', false, { '--ai-modal-overlay-bg': alpha(0.5) }, ['light: 0.3', 'dark: 0.7'], undefined, 'overlay'),
  S('AlertDialogOverlayDarkness', 'alertdialog', 'step', false, { '--ai-alertdialog-overlay-bg': alpha(0.5) }, ['light: 0.3', 'dark: 0.7'], undefined, 'overlay'),
];

export const STEPS: string[] = [...SIZE3_STEPS];

/** Every value the field accepts, `none` included when it opted in (the Theme Editor's order). */
export function validValues(f: IntensityField): string[] {
  return f.none ? ['none', ...STEPS] : [...STEPS];
}
/** Values that must be treated as unknown and resolve to the field's default step (ruling 3). */
export function unknownValues(f: IntensityField): unknown[] {
  const out: unknown[] = [
    'subtle', 'elevated', 'heavy', 'strong', 'bold', 'light', 'normal', 'dark', 'thin', 'compact', 'large', '', 'MD', ' md', 'md ', 'huge', 'auto', 'null',
    'undefined', 'xs', 'xl', undefined, null, 0, 3, true, false, {}, [],
  ];
  if (!f.none) out.push('none');
  return out;
}

export interface Parsed {
  /** Non-zero lengths (rem) in textual order. */
  lengths: number[];
  /** Colour alphas in textual order. */
  alphas: number[];
}

/**
 * Evaluates one declared value at a scale (`--ai-scale`), with optional variable
 * overrides. Lengths exclude literal/zero offsets (a `0` x-offset is not a token
 * the formula must produce). A `none` value yields nothing.
 */
export function parseVar(value: string, scale = 1, extra: Record<string, string> = {}): Parsed {
  if (value === 'none') return { lengths: [], alphas: [] };
  const vars = { ...scaleVariables(scale), ...extra };
  const parts = evalValue(value, vars);
  return {
    lengths: parts.filter((p) => !p.alpha && p.n !== 0).map((p) => p.n),
    alphas: parts.filter((p) => p.alpha).map((p) => p.n),
  };
}

/**
 * `parseVar`, but throws unless the value has exactly the old default's token
 * counts. Every law that loops over parsed tokens goes through this, so a value
 * with no calc()/min() at all (an unmigrated rem literal) cannot pass a law by
 * having nothing to loop over.
 */
export function parseChecked(value: string, v: IntensityVar, scale = 1, extra: Record<string, string> = {}): Parsed {
  const p = parseVar(value, scale, extra);
  if (p.lengths.length !== v.lengths.length || p.alphas.length !== v.alphas.length) {
    throw new Error(`expected ${v.lengths.length} length and ${v.alphas.length} alpha expression(s) from the scale, got ${p.lengths.length}/${p.alphas.length} in: ${value}`);
  }
  return p;
}

/** A `unitless` variable's value as one number (the offset included). */
export function evalFree(value: string, scale = 1, extra: Record<string, string> = {}): number {
  return evalCss(value, { ...scaleVariables(scale), ...extra });
}

/** `--ai-unit-<d>` multiplied by `k`, as an override map. */
export function scaledUnits(domains: readonly ScaleDomain[], k: number): Record<string, string> {
  const base = scaleVariables();
  return Object.fromEntries(domains.map((d) => [`--ai-unit-${d}`, `calc(${base[`--ai-unit-${d}`]} * ${k})`]));
}
/** The order along the ladder used by every monotonic law. */
export const OTHER_UNITS: ScaleDomain[] = ['space', 'control', 'thickness', 'radius'];

/** Slice ids the fields live in, each once. */
export const SLICE_IDS = [...new Set(FIELDS.map((f) => f.slice))];

/** Variables across every field. */
export const ALL_VARS = FIELDS.flatMap((f) => Object.entries(f.old).map(([name, v]) => ({ f, name, v })));
