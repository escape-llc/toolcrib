/**
 * The step spread (issue #1242, campaign #1202): the factor each non-`md` step
 * multiplies a domain's value by. The ONLY table holding these numerals. It lives
 * in its own import-free module so `defaultParameters.ts` can read the default
 * kit without a cycle through `scale.ts` (which reads `defaultParameters`).
 */

/** The four steps that carry a factor; `md` is always 1 and never a factor. */
export type StepFactorKey = 'xs' | 'sm' | 'lg' | 'xl';
/** Exactly four factors: xs, sm, lg, xl. */
export type StepFactors = Record<StepFactorKey, number>;

/** The inclusive range each step's factor may take; the bands are disjoint and md = 1 sits between sm and lg. */
export const STEP_BANDS: Record<StepFactorKey, { min: number; max: number }> = {
  xs: { min: 0.25, max: 0.6 },
  sm: { min: 0.75, max: 0.85 },
  lg: { min: 1.15, max: 1.6 },
  xl: { min: 1.75, max: 3 },
};

/** Factors snap to multiples of this. */
export const STEP_GRID = 0.05;
/** Factors carry at most this many decimals. */
export const STEP_DECIMALS = 2;

/** The named spreads. `default` is the single fallback for every missing or invalid factor. */
export const STEP_KITS: Record<'default' | 'tight' | 'wide' | 'linear' | 'min' | 'max', StepFactors> = {
  default: { xs: 0.5, sm: 0.75, lg: 1.5, xl: 2 },
  tight: { xs: 0.6, sm: 0.85, lg: 1.15, xl: 1.75 },
  wide: { xs: 0.3, sm: 0.75, lg: 1.6, xl: 3 },
  linear: { xs: 0.5, sm: 0.75, lg: 1.25, xl: 1.75 },
  min: { xs: 0.25, sm: 0.75, lg: 1.15, xl: 1.75 },
  max: { xs: 0.6, sm: 0.85, lg: 1.6, xl: 3 },
};

const KEYS: readonly StepFactorKey[] = ['xs', 'sm', 'lg', 'xl'];

/**
 * Any input to the four in-band, on-grid factors plus `md: 1`, keys in ladder order. A factor
 * counts only if it is a finite number inside its band (raw value, inclusive); otherwise that
 * step falls back to the default kit. An in-band value then rounds half up onto the grid.
 */
export function normalizeStepFactors(input: unknown): Record<'xs' | 'sm' | 'md' | 'lg' | 'xl', number> {
  const src: Record<string, unknown> =
    typeof input === 'object' && input !== null && !Array.isArray(input) ? (input as Record<string, unknown>) : {};
  const pick = (k: StepFactorKey): number => {
    let raw: unknown;
    try {
      raw = src[k];
    } catch {
      raw = undefined;
    }
    const { min, max } = STEP_BANDS[k];
    if (typeof raw !== 'number' || !Number.isFinite(raw) || raw < min || raw > max) return STEP_KITS.default[k];
    const snapped = Number((Math.round(raw * (1 / STEP_GRID)) / (1 / STEP_GRID)).toFixed(STEP_DECIMALS));
    return Math.min(max, Math.max(min, snapped));
  };
  return { xs: pick('xs'), sm: pick('sm'), md: 1, lg: pick('lg'), xl: pick('xl') };
}

/** `normalizeStepFactors` without `md`: the four stored factors. */
export function toStepFactors(input: unknown): StepFactors {
  const { xs, sm, lg, xl } = normalizeStepFactors(input);
  return { xs, sm, lg, xl };
}

/** True when the four factors equal the kit exactly. */
export function stepFactorsMatchKit(factors: StepFactors, kit: StepFactors): boolean {
  return KEYS.every((k) => factors[k] === kit[k]);
}
