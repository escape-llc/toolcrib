/**
 * Issue #1242: normalizeStepFactors over arbitrary input (contract law 6/7: "normalization
 * property test"). Oracles: step 0b ruling 2 as stated laws, not as the code's arithmetic:
 *  - never throws; output keys exactly xs, sm, md, lg, xl with md exactly 1;
 *  - every output factor is inside its band (inclusive), on the 0.05 grid, at most 2 decimals;
 *  - strictly increasing xs < sm < md < lg < xl (the disjoint bands guarantee it);
 *  - idempotent; output deep-equals itself after a JSON round trip;
 *  - per factor: a raw `typeof number` value inside its band comes out as the nearest grid
 *    point (within half a grid step); anything else comes out as that step's default;
 *  - md is never read from the input.
 * Fixed seed, per TEST_FIRST.md.
 */
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { STEP_BANDS, STEP_KITS, STEP_GRID, normalizeStepFactors } from '../theme/scale';

const SEED = 20261209;
const NUM_RUNS = 600;
const FOUR = ['xs', 'sm', 'lg', 'xl'] as const;
const LADDER = ['xs', 'sm', 'md', 'lg', 'xl'] as const;
const EPS = 1e-9;

const junk = fc.oneof(
  fc.double({ noNaN: false }),
  fc.double({ min: -5, max: 5, noNaN: true }),
  fc.string(),
  fc.constant(null),
  fc.constant(undefined),
  fc.boolean(),
  fc.array(fc.double()),
  fc.dictionary(fc.string(), fc.double()),
);

/**
 * A number biased toward and just around each step's band, plus the edges exactly. The edges are
 * written out here only to steer the generator (it is not an oracle: the laws below read the
 * bands from STEP_BANDS), and so the file still collects when the tables are absent.
 */
const EDGES = { xs: [0.25, 0.6], sm: [0.75, 0.85], lg: [1.15, 1.6], xl: [1.75, 3] } as const;
const nearBand = (s: (typeof FOUR)[number]) =>
  fc.oneof(
    fc.double({ min: EDGES[s][0] - 0.05, max: EDGES[s][1] + 0.05, noNaN: true }),
    fc.constantFrom(EDGES[s][0], EDGES[s][1], EDGES[s][0] - 1e-6, EDGES[s][1] + 1e-6),
  );

const factorObject = fc.record(
  { xs: fc.oneof(nearBand('xs'), junk), sm: fc.oneof(nearBand('sm'), junk), lg: fc.oneof(nearBand('lg'), junk), xl: fc.oneof(nearBand('xl'), junk), md: junk },
  { requiredKeys: [] },
);
const anyInput = fc.oneof(factorObject, junk, fc.anything());

const opts = { seed: SEED, numRuns: NUM_RUNS };

describe('normalizeStepFactors, generated input', () => {
  it('never throws; keys are exactly xs, sm, md, lg, xl; md is exactly 1', async () => {
    await fc.assert(
      fc.property(anyInput, (input) => {
        const n = normalizeStepFactors(input);
        expect(Object.keys(n)).toEqual([...LADDER]);
        expect(n.md).toBe(1);
      }),
      opts,
    );
  });

  it('every factor is in its band (inclusive), on the 0.05 grid, at most 2 decimals', async () => {
    await fc.assert(
      fc.property(anyInput, (input) => {
        const n = normalizeStepFactors(input);
        for (const s of FOUR) {
          expect(n[s]).toBeGreaterThanOrEqual(STEP_BANDS[s].min - EPS);
          expect(n[s]).toBeLessThanOrEqual(STEP_BANDS[s].max + EPS);
          expect(Math.abs(Math.round(n[s] / STEP_GRID) * STEP_GRID - n[s])).toBeLessThan(EPS);
          expect(Number(n[s].toFixed(2))).toBe(n[s]);
        }
      }),
      opts,
    );
  });

  it('is strictly increasing xs < sm < md < lg < xl', async () => {
    await fc.assert(
      fc.property(anyInput, (input) => {
        const n = normalizeStepFactors(input);
        for (let i = 1; i < LADDER.length; i++) expect(n[LADDER[i]]).toBeGreaterThan(n[LADDER[i - 1]]);
      }),
      opts,
    );
  });

  it('is idempotent, and survives a JSON round trip deep-equal', async () => {
    await fc.assert(
      fc.property(anyInput, (input) => {
        const once = normalizeStepFactors(input);
        expect(normalizeStepFactors(once)).toEqual(once);
        expect(JSON.parse(JSON.stringify(once))).toEqual(once);
      }),
      opts,
    );
  });

  it('per factor: a raw in-band number is rounded to the nearest grid point; anything else is that step\'s default', async () => {
    await fc.assert(
      fc.property(factorObject, (input) => {
        const n = normalizeStepFactors(input);
        for (const s of FOUR) {
          const raw = (input as Record<string, unknown>)[s];
          const inBand = typeof raw === 'number' && Number.isFinite(raw) && raw >= STEP_BANDS[s].min && raw <= STEP_BANDS[s].max;
          if (inBand) expect(Math.abs(n[s] - (raw as number))).toBeLessThanOrEqual(STEP_GRID / 2 + EPS);
          else expect(n[s]).toBe(STEP_KITS.default[s]);
        }
      }),
      opts,
    );
  });

  it('one factor\'s validity never affects another\'s (per-factor independence)', async () => {
    await fc.assert(
      fc.property(factorObject, fc.constantFrom(...FOUR), junk, (input, s, replacement) => {
        const a = normalizeStepFactors(input);
        const b = normalizeStepFactors({ ...(input as object), [s]: replacement });
        for (const t of FOUR) if (t !== s) expect(b[t]).toBe(a[t]);
      }),
      opts,
    );
  });

  it('md in the input never changes the result', async () => {
    await fc.assert(
      fc.property(factorObject, junk, (input, md) => {
        expect(normalizeStepFactors({ ...(input as object), md })).toEqual(normalizeStepFactors({ ...(input as object), md: undefined }));
      }),
      opts,
    );
  });
});
