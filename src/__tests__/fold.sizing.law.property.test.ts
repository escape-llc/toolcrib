/**
 * LAWS.md T98 (the fold laws for sizing).
 * Spike #1307: sizing on the fold core.
 *  - the step factors are a strictly monotone map from the chain xs < sm < md < lg < xl into the positive reals,
 *    and `normalizeStepFactors` is an idempotent retraction;
 *  - resolved lengths are homogeneous of degree 1 in `--ai-scale`, except `hairline` and `none`; `alpha` ignores it;
 *  - responsive tier selection is a `Last` fold over the breakpoints at or below the viewport width.
 * Lengths are evaluated with the independent `evalCss` (a fake `--ai-scale`), not by parsing the theme's own shape.
 */
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { normalizeStepFactors, STEP_BANDS } from '../theme/stepKits';
import { SCALE_DOMAINS, SIZE5_STEPS, resolveSize, scaleVariables, type Size5 } from '../theme/scale';
import { BREAKPOINTS, BREAKPOINT_ORDER, type Breakpoint, type ResponsiveModeConfig } from '../theme/responsive';
import { computeServerThemeCSS } from '../theme/serverThemeCSS';
import { getPaddingVariables, type PaddingMode } from '../theme/padding';
import { fold, last, product, regular, type Monoid } from '../theme/fold';
import { evalCss } from './testUtils/cssCalc';
import { checkFoldLaws } from './testUtils/foldLaws';

const cfg = { seed: 20261214, numRuns: 300 } as const;
const ORDER = ['xs', 'sm', 'md', 'lg', 'xl'] as const;

// A factor is valid input, out of band, non-finite or not a number at all.
const arbFactor = fc.oneof(fc.double({ min: 0, max: 4, noNaN: true }), fc.constantFrom(NaN, Infinity, -1, '1', null, undefined));
const arbInput = fc.oneof(
  fc.record({ xs: arbFactor, sm: arbFactor, lg: arbFactor, xl: arbFactor }, { requiredKeys: [] }),
  fc.anything(),
);

describe('fold.sizing: the step ladder', () => {
  it('normalizeStepFactors is strictly monotone along xs < sm < md < lg < xl, with md = 1, for any input', async () => {
    await fc.assert(
      fc.property(arbInput, (input) => {
        const f = normalizeStepFactors(input);
        expect(f.md).toBe(1);
        for (let i = 1; i < ORDER.length; i++) expect(f[ORDER[i - 1]]).toBeLessThan(f[ORDER[i]]);
        for (const k of ['xs', 'sm', 'lg', 'xl'] as const) {
          expect(f[k]).toBeGreaterThanOrEqual(STEP_BANDS[k].min);
          expect(f[k]).toBeLessThanOrEqual(STEP_BANDS[k].max);
        }
      }),
      cfg,
    );
  });

  it('normalizeStepFactors is idempotent', async () => {
    await fc.assert(
      fc.property(arbInput, (input) => {
        const once = normalizeStepFactors(input);
        expect(normalizeStepFactors(once)).toEqual(once);
      }),
      cfg,
    );
  });

  it('the bands are disjoint and ordered, so monotonicity holds by construction (spec: xs <= 0.6 < 0.75 <= sm <= 0.85 < 1 < 1.15 <= lg <= 1.6 < 1.75 <= xl)', () => {
    expect(STEP_BANDS.xs.max).toBeLessThan(STEP_BANDS.sm.min);
    expect(STEP_BANDS.sm.max).toBeLessThan(1);
    expect(1).toBeLessThan(STEP_BANDS.lg.min);
    expect(STEP_BANDS.lg.max).toBeLessThan(STEP_BANDS.xl.min);
  });
});

describe('fold.sizing: lengths are homogeneous of degree 1 in --ai-scale', () => {
  const arbScale = fc.double({ min: 0.25, max: 4, noNaN: true });
  const arbStep = fc.constantFrom<Size5>(...SIZE5_STEPS);
  const LENGTH_DOMAINS = SCALE_DOMAINS.filter((d) => d !== 'alpha');

  it('for every length domain and step: value(k * scale) = k * value(scale)', async () => {
    await fc.assert(
      fc.property(fc.constantFrom(...LENGTH_DOMAINS), arbStep, fc.double({ min: 0.1, max: 4, noNaN: true }), arbScale, arbScale, (domain, step, factor, s, k) => {
        const expr = resolveSize(domain, step, factor);
        const base = { ...scaleVariables(), '--ai-scale': String(s) };
        const scaled = { ...scaleVariables(), '--ai-scale': String(s * k) };
        const a = evalCss(expr, base);
        const b = evalCss(expr, scaled);
        expect(b).toBeCloseTo(a * k, 9);
      }),
      cfg,
    );
  });

  it('alpha is NOT homogeneous: it does not read --ai-scale at all (and clamps at 1)', async () => {
    await fc.assert(
      fc.property(arbStep, arbScale, arbScale, (step, s, t) => {
        const expr = resolveSize('alpha', step, 1);
        expect(expr).not.toContain('--ai-scale)');
        expect(evalCss(expr, { ...scaleVariables(), '--ai-scale': String(s) })).toBe(evalCss(expr, { ...scaleVariables(), '--ai-scale': String(t) }));
        expect(evalCss(expr, scaleVariables())).toBeLessThanOrEqual(1);
      }),
      cfg,
    );
  });

  it('hairline is constant (the keyword thin) and none is the literal 0: neither is a scaled length', () => {
    for (const d of LENGTH_DOMAINS) {
      expect(resolveSize(d, 'hairline')).toBe('thin');
      expect(resolveSize(d, 'none')).toBe('0');
      expect(resolveSize(d, 'hairline')).not.toContain('--ai-scale');
    }
  });
});

describe('fold.sizing: responsive tiers are a Last fold over the breakpoints at or below the width', () => {
  // The cascade as a fold: one declaration map per matching block, in source order, `Last` per variable.
  type Vars = Record<string, string>;
  const varsMonoid: Monoid<Vars> = { empty: {}, concat: (a, b) => ({ ...a, ...b }) };
  const arbVars = fc.dictionary(fc.constantFrom('--a', '--b', '--c'), fc.constantFrom('1', '2', '3')).map((d): Vars => ({ ...d }));
  checkFoldLaws(regular(varsMonoid), arbVars, arbVars);

  /** `product` of `Last` per variable is that monoid on a fixed key set (the spec's "product of last"). */
  it('on a fixed key set the cascade monoid is product(last per variable)', () => {
    const keys = ['--a', '--b'] as const;
    const p = product<Record<(typeof keys)[number], string | undefined>>({ '--a': last<string>(), '--b': last<string>() });
    const x = { '--a': '1', '--b': undefined };
    const y = { '--a': undefined, '--b': '2' };
    expect(p.concat(x, y)).toEqual({ '--a': '1', '--b': '2' });
    expect(p.concat(y, x)).toEqual({ '--a': '1', '--b': '2' });
  });

  /** The root sheet's base rule and `min-width` blocks, as (min-width, declarations), in source order. */
  function blocks(css: string): { min: number; vars: Vars }[] {
    const out: { min: number; vars: Vars }[] = [];
    const re = /(?:@media \(min-width: (\d+)px\) \{\s*)?:where\(:root\) \{([^}]*)\}/g;
    // The motion block (#1308 A10, factor R) is not part of the viewport cascade: drop it (no preference to reduce).
    css = css.replace(/@media \(prefers-reduced-motion: reduce\) \{\s*:where\(:root\) \{[^}]*\}\s*\}/g, '');
    let m: RegExpExecArray | null;
    while ((m = re.exec(css)) !== null) {
      const vars: Vars = {};
      for (const d of m[2].matchAll(/(--[\w-]+): ([^;]+);/g)) vars[d[1]] = d[2];
      out.push({ min: m[1] === undefined ? 0 : Number(m[1]), vars });
    }
    return out;
  }

  const arbMode = fc.constantFrom<PaddingMode>('none', 'xs', 'sm', 'md', 'lg', 'xl');
  const arbConfig: fc.Arbitrary<ResponsiveModeConfig<PaddingMode>> = fc.record({ base: arbMode, sm: arbMode, md: arbMode, lg: arbMode, xl: arbMode }, { requiredKeys: ['base'] });

  it('the cascade at width w equals the variables of the last configured tier at or below w', async () => {
    await fc.assert(
      fc.property(arbConfig, fc.integer({ min: 0, max: 2000 }), (config, width) => {
        const matching = blocks(computeServerThemeCSS({ paddingMode: config }).rootVariablesCSS).filter((b) => b.min <= width);
        const cascade = fold(varsMonoid, matching.map((b) => b.vars));
        const tiers: (PaddingMode | undefined)[] = [config.base, ...BREAKPOINT_ORDER.filter((bp: Breakpoint) => BREAKPOINTS[bp] <= width).map((bp) => config[bp])];
        const chosen = fold(last<PaddingMode>(), tiers) as PaddingMode;
        const expected = getPaddingVariables(chosen);
        expect(Object.fromEntries(Object.keys(expected).map((k) => [k, cascade[k]]))).toEqual(expected);
      }),
      cfg,
    );
  });
});
