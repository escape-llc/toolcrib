/**
 * Issue #1206 (phase 1b), generated-input laws for the four global mode tables.
 * Oracle: the issue formula `value = unit x scale x step x factor` and rulings 2
 * and 3, checked in factor-free form with the independent evaluator
 * (testUtils/cssCalc.ts). Fixed seed 20261208 (fast-check), as hsv.property.test.ts does.
 *
 *  P1 linearity: lengths at --ai-scale k equal k x lengths at scale 1, any k > 0.
 *  P2 ratio: value(step)/value(md) = STEP_MULTIPLIERS[step], any unit override.
 *  P3 two-value padding: second = first x ratio, any ratio > 0.
 *  P4 any string that is not a ladder name resolves to the md table (ruling 2).
 *  P5 server output stays inert (LAWS.md T33) for any mix of valid and junk modes.
 */
import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { getPaddingVariables, type PaddingMode } from '../theme/padding';
import { getMarginVariables, type MarginMode } from '../theme/margin';
import { getRadiusVariables, type CornerRadiusMode } from '../theme/radius';
import { getShadowVariables, type ShadowMode } from '../theme/shadow';
import { computeServerThemeCSS } from '../theme/serverThemeCSS';
import { SIZE5_STEPS, SIZE3_STEPS, STEP_MULTIPLIERS, scaleVariables, type Size5 } from '../theme/scale';
import { evalValue } from './testUtils/cssCalc';

const PARAMS = { seed: 20261208, numRuns: 200 };

type Get = (m: unknown) => Record<string, string>;
// `kinds`: emitted tokens that are a kind, not a ladder amount (#1246). `--ai-radius-full` is always
// fully round, so it is exempt by name from the linearity and step-ratio laws below.
const FAMILIES: Array<{ name: string; steps: readonly string[]; get: Get; unit: string; kinds?: string[] }> = [
  { name: 'padding', steps: SIZE5_STEPS, get: (m) => getPaddingVariables(m as PaddingMode), unit: 'space' },
  { name: 'margin', steps: SIZE5_STEPS, get: (m) => getMarginVariables(m as MarginMode), unit: 'space' },
  { name: 'radius', steps: SIZE5_STEPS, get: (m) => getRadiusVariables(m as CornerRadiusMode), unit: 'radius', kinds: ['--ai-radius-full'] },
  { name: 'shadow', steps: SIZE3_STEPS, get: (m) => getShadowVariables(m as ShadowMode), unit: 'blur' },
];
const ladderOf = (f: (typeof FAMILIES)[number], step: string): Record<string, string> =>
  Object.fromEntries(Object.entries(f.get(step)).filter(([k]) => !(f.kinds ?? []).includes(k)));

const familyArb = fc.constantFrom(...FAMILIES);
const scaleArb = fc.double({ min: 0.05, max: 6, noNaN: true });
const lengthsOf = (value: string, vars: Record<string, string>) => {
  const out = evalValue(value, vars).filter((e) => !e.alpha).map((e) => e.n);
  // non-vacuity: a value with no calc() would otherwise satisfy every ratio/linearity law trivially
  expect(out.length, `no calc() length found in: ${value}`).toBeGreaterThan(0);
  return out;
};
const withRatio = (scale: number, extra: Record<string, string> = {}) => ({
  ...scaleVariables(scale),
  '--ai-space-x-ratio': '2',
  ...extra,
});

describe('#1206 generated laws', () => {
  it('P1 linearity in --ai-scale, for every family, step, key and length', () => {
    fc.assert(
      fc.property(familyArb, fc.nat(), scaleArb, (f, si, k) => {
        const step = f.steps[si % f.steps.length];
        for (const [key, v] of Object.entries(ladderOf(f, step))) {
          const base = lengthsOf(v, withRatio(1));
          const scaled = lengthsOf(v, withRatio(k));
          expect(scaled.length, `${f.name} ${step} ${key}`).toBe(base.length);
          scaled.forEach((n, i) => expect(n / base[i], `${f.name} ${step} ${key}`).toBeCloseTo(k, 6));
        }
      }),
      PARAMS,
    );
  });

  it('P2 step ratio against md, for any scale and any unit override', () => {
    fc.assert(
      fc.property(familyArb, fc.nat(), scaleArb, fc.double({ min: 0.1, max: 9, noNaN: true }), (f, si, k, unit) => {
        const step = f.steps[si % f.steps.length];
        const vars = withRatio(k, { [`--ai-unit-${f.unit}`]: `${unit}rem` });
        const md = ladderOf(f, 'md');
        const at = ladderOf(f, step);
        for (const key of Object.keys(md)) {
          const a = lengthsOf(at[key], vars);
          const b = lengthsOf(md[key], vars);
          a.forEach((n, i) => expect(n / b[i], `${f.name} ${step} ${key}`).toBeCloseTo(STEP_MULTIPLIERS[step as Size5], 6));
        }
      }),
      PARAMS,
    );
  });

  it('P3 two-value padding: inline = block x --ai-space-x-ratio for any ratio', () => {
    fc.assert(
      fc.property(fc.constantFrom(...SIZE5_STEPS), scaleArb, fc.double({ min: 0.1, max: 8, noNaN: true }), (step, k, ratio) => {
        let two = 0;
        for (const [key, v] of Object.entries(getPaddingVariables(step))) {
          const ls = lengthsOf(v, withRatio(k, { '--ai-space-x-ratio': String(ratio) }));
          if (ls.length === 2) {
            two++;
            expect(ls[1] / ls[0], `${step} ${key}`).toBeCloseTo(ratio, 6);
          }
        }
        expect(two, `${step} has a two-value padding`).toBeGreaterThan(0);
      }),
      PARAMS,
    );
  });

  it('P4 any string that is not a ladder name resolves to the md table', () => {
    fc.assert(
      fc.property(
        familyArb,
        fc.oneof(fc.string(), fc.constantFrom('compact', 'normal', 'spacious', 'sharp', 'subtle', 'rounded', 'pill', 'elevated', 'glass')),
        (f, junk) => {
          fc.pre(!f.steps.includes(junk) && junk !== 'none');
          expect(() => f.get(junk)).not.toThrow();
          expect(f.get(junk)).toEqual(f.get('md'));
        },
      ),
      PARAMS,
    );
  });

  it('P5 computeServerThemeCSS stays inert (T33) for any mix of valid and junk modes, incl. responsive tiers', () => {
    const modeArb = fc.oneof(
      fc.constantFrom('none', ...SIZE5_STEPS, 'compact', 'pill', 'glass'),
      fc.string(),
    );
    const respArb = fc.oneof(
      modeArb,
      fc.record({ base: modeArb, sm: modeArb, lg: modeArb }, { requiredKeys: ['base'] }),
    );
    fc.assert(
      fc.property(respArb, respArb, respArb, modeArb, (pad, mar, rad, sh) => {
        let out;
        try {
          out = computeServerThemeCSS({ paddingMode: pad, marginMode: mar, cornerRadiusMode: rad, shadowMode: sh } as never);
        } catch {
          return; // refusing to produce output cannot violate the law
        }
        // rootVariablesCSS: flat `:where(:root) { decl; ... }`, no declaration carries < > { } ;
        const css = out.rootVariablesCSS;
        const lines = css.split('\n');
        expect(lines[0]).toBe(':where(:root) {');
        expect(lines[lines.length - 1]).toBe('}');
        for (const line of lines.slice(1, -1)) expect(line).toMatch(/^ {2}--[\w-]+: [^;{}<>]*;$/);
        for (const css2 of [css, out.responsiveCSS ?? '']) {
          expect(css2).not.toMatch(/<\/style/i);
          expect(css2).not.toContain('<');
          let depth = 0;
          for (const ch of css2) {
            if (ch === '{') depth++;
            if (ch === '}') depth--;
            expect(depth).toBeGreaterThanOrEqual(0);
          }
          expect(depth).toBe(0);
        }
      }),
      { ...PARAMS, numRuns: 60 },
    );
  }, 60_000);
});
