/**
 * Issue #1204 law 3: evaluating the resolved calc with the emitted variables is
 * monotonic in step, linear in --ai-scale for length domains, and alpha never
 * exceeds 1. Sources outside the code: arithmetic (a product of non-negative
 * factors is monotone in each factor and homogeneous of degree 1 in --ai-scale),
 * and the issue's formula text. The evaluator below parses ONLY the two formula
 * shapes the contract defines; it is not eval and not a CSS engine.
 */
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import {
  SIZE5_STEPS,
  SCALE_DOMAINS,
  resolveSize,
  scaleVariables,
  type ScaleDomain,
} from '../theme/scale';

const SEED = 20261207;
const NUM_RUNS = 300;

type Vars = Record<string, string>;

function lookup(vars: Vars, name: string): number {
  const raw = vars[name];
  if (raw === undefined) throw new Error(`variable ${name} not emitted`);
  const m = /^(-?\d*\.?\d+)(rem)?$/.exec(raw);
  if (!m) throw new Error(`unparseable value ${raw} for ${name}`);
  return parseFloat(m[1]);
}

const NUM = '(-?\\d*\\.?\\d+(?:e[-+]?\\d+)?)';
const CALC_RE = new RegExp(
  `^calc\\(var\\((--ai-unit-[a-z]+)\\) \\* var\\(--ai-scale\\) \\* var\\((--ai-scale-[a-z]+)\\) \\* ${NUM}\\)$`,
);
const ALPHA_RE = new RegExp(
  `^min\\(1, calc\\(var\\((--ai-unit-alpha)\\) \\* var\\((--ai-scale-[a-z]+)\\) \\* ${NUM}\\)\\)$`,
);

/** Reference evaluator for exactly the contract's two shapes (plus the literal '0'). */
function evaluate(expr: string, vars: Vars): number {
  if (expr === '0') return 0;
  let m = CALC_RE.exec(expr);
  if (m) return lookup(vars, m[1]) * lookup(vars, '--ai-scale') * lookup(vars, m[2]) * parseFloat(m[3]);
  m = ALPHA_RE.exec(expr);
  if (m) return Math.min(1, lookup(vars, m[1]) * lookup(vars, m[2]) * parseFloat(m[3]));
  throw new Error(`not a contract shape: ${expr}`);
}

const domainArb = fc.constantFrom(...SCALE_DOMAINS) as fc.Arbitrary<ScaleDomain>;
const lengthDomainArb = fc.constantFrom(...SCALE_DOMAINS.filter((d) => d !== 'alpha')) as fc.Arbitrary<ScaleDomain>;
const scaleArb = fc.double({ min: 0.25, max: 4, noNaN: true, noDefaultInfinity: true });
const factorArb = fc.double({ min: 0.125, max: 8, noNaN: true, noDefaultInfinity: true });
const cfg = { seed: SEED, numRuns: NUM_RUNS };

describe('law 3: resolved calc, evaluated with the emitted variables', () => {
  it('is monotonic non-decreasing in step, for every domain (strict for length domains)', async () => {
    await fc.assert(
      fc.property(domainArb, scaleArb, factorArb, (d, scale, factor) => {
        const vars = scaleVariables(scale);
        const values = SIZE5_STEPS.map((s) => evaluate(resolveSize(d, s, factor), vars));
        for (let i = 1; i < values.length; i++) {
          expect(values[i]).toBeGreaterThanOrEqual(values[i - 1]);
          if (d !== 'alpha') expect(values[i]).toBeGreaterThan(values[i - 1]);
        }
      }),
      cfg,
    );
  });

  it('is linear in --ai-scale for length domains: f(k*s) = k*f(s)', async () => {
    await fc.assert(
      fc.property(
        lengthDomainArb,
        fc.constantFrom(...SIZE5_STEPS),
        fc.double({ min: 0.25, max: 2, noNaN: true, noDefaultInfinity: true }),
        fc.double({ min: 0.5, max: 2, noNaN: true, noDefaultInfinity: true }),
        factorArb,
        (d, step, s, k, factor) => {
          const expr = resolveSize(d, step, factor);
          const base = evaluate(expr, scaleVariables(s));
          const scaled = evaluate(expr, scaleVariables(s * k));
          expect(scaled).toBeCloseTo(k * base, 9);
        },
      ),
      cfg,
    );
  });

  it('alpha does not depend on --ai-scale at all', async () => {
    await fc.assert(
      fc.property(fc.constantFrom(...SIZE5_STEPS), scaleArb, scaleArb, factorArb, (step, a, b, factor) => {
        const expr = resolveSize('alpha', step, factor);
        expect(evaluate(expr, scaleVariables(a))).toBe(evaluate(expr, scaleVariables(b)));
      }),
      cfg,
    );
  });

  it('alpha never exceeds 1, even for large factors and scales', async () => {
    await fc.assert(
      fc.property(
        fc.constantFrom(...SIZE5_STEPS),
        fc.double({ min: 0.25, max: 100, noNaN: true, noDefaultInfinity: true }),
        fc.double({ min: 0.125, max: 1000, noNaN: true, noDefaultInfinity: true }),
        (step, scale, factor) => {
          const v = evaluate(resolveSize('alpha', step, factor), scaleVariables(scale));
          expect(v).toBeLessThanOrEqual(1);
          expect(v).toBeGreaterThan(0);
        },
      ),
      cfg,
    );
  });

  it("'none' evaluates to 0 and every length value is positive and finite", async () => {
    await fc.assert(
      fc.property(domainArb, fc.constantFrom(...SIZE5_STEPS), scaleArb, factorArb, (d, step, scale, factor) => {
        const vars = scaleVariables(scale);
        expect(evaluate(resolveSize(d, 'none', factor), vars)).toBe(0);
        const v = evaluate(resolveSize(d, step, factor), vars);
        expect(Number.isFinite(v)).toBe(true);
        expect(v).toBeGreaterThan(0);
      }),
      cfg,
    );
  });

  it('reference evaluator self-check against a hand-computed value (md, scale 2, factor 3)', () => {
    // 1 (md) * 2 (scale) * 3 (factor) = 6 times the unit, by the issue's formula.
    const vars = { ...scaleVariables(2), '--ai-unit-space': '0.5rem' };
    expect(evaluate('calc(var(--ai-unit-space) * var(--ai-scale) * var(--ai-scale-md) * 3)', vars)).toBe(3);
  });
});
