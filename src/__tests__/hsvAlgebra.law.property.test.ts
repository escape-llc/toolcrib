/**
 * LAWS.md T08, T09, T10 (issue #1138): the hue/saturation/value algebra in
 * src/theme/hsv.ts, checked as laws, not examples.
 *
 * Oracles (none taken from the code under test):
 *  - T08 normalizeHSV: idempotence (f(f(x)) = f(x)) and angle periodicity
 *    (h and h + 360k are the same angle). Range [0, 360) is the documented
 *    contract of the function's own JSDoc.
 *  - T09 shiftHue: the circle group action. Rotating by a then b equals rotating
 *    by a + b, and rotating by 0 is the identity, with equality of hues taken
 *    modulo 360 (circular distance, so 359.9999999 and 0 are equal).
 *  - T10 adjustSaturation / adjustValue / applyDarkenLighten: a clamped scaling
 *    s' = clamp(s * f, 0, 100). Range bound, factor 1 is the identity, and
 *    monotone non-decreasing in the factor. Hue is not touched.
 *
 * Tolerances (floating point), stated:
 *  - Hue equality: circular distance <= HUE_TOL = 1e-6 degrees. Inputs for the
 *    two-step group-action law are limited to |h|, |a|, |b| <= 1e6 so double
 *    rounding of a + b (ulp ~ 1e-10 at 1e6) stays far below the tolerance.
 *    Beyond that, a + b is not even representable mod 360, so the law is
 *    meaningless in floating point; huge magnitudes are still tested for the
 *    range bound and for s/v being unchanged.
 *  - Identity at factor 1 and at shift 0 is compared with the same tolerance.
 *
 * Factor domain: monotonicity is asserted for NON-NEGATIVE, finite factors only.
 * The JSDoc says "a factor (0..2+)". A negative factor has no stated meaning
 * (reflection? clamp to 0? a delta, as the JSDoc of adjustValue hints with
 * "factor or delta"?), so its behaviour is deliberately NOT asserted: reported
 * to the arbiter instead of guessed. Infinity is excluded too (0 * Infinity is NaN).
 *
 * applyDarkenLighten === adjustValue is a design claim from the function's own
 * JSDoc ("Identical operation to adjustValue"), not an outside-source law.
 *
 * Fixed seed: 20261204.
 */
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { normalizeHSV, shiftHue, adjustSaturation, adjustValue, applyDarkenLighten, type HSVColor } from '../theme/hsv';
import { mixedDouble } from './testUtils/hsvArb';

fc.configureGlobal({ seed: 20261204, numRuns: 2000 });

const HUE_TOL = 1e-6;

/** Circular distance between two angles in degrees, in [0, 180]. */
function circDist(a: number, b: number): number {
  const d = (((a - b) % 360) + 360) % 360;
  return Math.min(d, 360 - d);
}

const sv = mixedDouble(0, 100);
const hueNear = mixedDouble(-720, 720);
const hueFar = mixedDouble(-1e6, 1e6);
// Edge-case hues: signed zero, smallest denormals, finite extremes, huge magnitudes.
const hueEdge = fc.constantFrom(0, -0, 5e-324, -5e-324, 360, -360, 359.99999999, 1e300, -1e300, Number.MAX_VALUE, -Number.MAX_VALUE, 1e15, -1e15);
const anyHue = fc.oneof({ arbitrary: hueNear, weight: 3 }, { arbitrary: hueFar, weight: 2 }, { arbitrary: hueEdge, weight: 2 });

const colorArb = (h: fc.Arbitrary<number>): fc.Arbitrary<HSVColor> => fc.record({ h, s: sv, v: sv });
const anyColor = colorArb(anyHue);

// Non-negative finite factors: typical, plus 0, tiny, huge, and finite extremes.
const factorEdge = fc.constantFrom(0, -0, 5e-324, 1, 2, 1e-9, 1e9, 1e300, Number.MAX_VALUE);
const factor = fc.oneof({ arbitrary: mixedDouble(0, 4), weight: 4 }, { arbitrary: factorEdge, weight: 1 });

describe('T08 normalizeHSV', () => {
  it('result hue is in [0, 360) and finite', async () => {
    await fc.assert(
      fc.property(anyColor, (c) => {
        const n = normalizeHSV(c);
        expect(Number.isFinite(n.h)).toBe(true);
        expect(n.h).toBeGreaterThanOrEqual(0);
        expect(n.h).toBeLessThan(360);
      }),
    );
  });

  it('is idempotent: normalize(normalize(x)) equals normalize(x) exactly', async () => {
    await fc.assert(
      fc.property(anyColor, (c) => {
        const once = normalizeHSV(c);
        const twice = normalizeHSV(once);
        expect(twice).toEqual(once);
      }),
    );
  });

  it('is periodic: h and h + 360k normalize to the same angle (circular, tolerance 1e-6)', async () => {
    await fc.assert(
      fc.property(hueFar, fc.integer({ min: -1000, max: 1000 }), sv, sv, (h, k, s, v) => {
        const a = normalizeHSV({ h, s, v });
        const b = normalizeHSV({ h: h + 360 * k, s, v });
        expect(circDist(a.h, b.h)).toBeLessThanOrEqual(HUE_TOL);
        expect(b.s).toBe(a.s);
        expect(b.v).toBe(a.v);
      }),
    );
  });
});

describe('T09 shiftHue (circle group action)', () => {
  it('shift(0) is the identity on the circle, s and v unchanged', async () => {
    await fc.assert(
      fc.property(anyColor, fc.constantFrom(0, -0), (c, zero) => {
        const r = shiftHue(c, zero);
        // Only finite-range hues are compared; extremes still get range checks below.
        if (Math.abs(c.h) <= 1e6) expect(circDist(r.h, c.h)).toBeLessThanOrEqual(HUE_TOL);
        expect(r.s).toBe(c.s);
        expect(r.v).toBe(c.v);
      }),
    );
  });

  it('shift(a) then shift(b) equals shift(a + b) modulo 360', async () => {
    await fc.assert(
      fc.property(colorArb(hueFar), hueFar, hueFar, (c, a, b) => {
        const two = shiftHue(shiftHue(c, a), b);
        const one = shiftHue(c, a + b);
        expect(circDist(two.h, one.h)).toBeLessThanOrEqual(HUE_TOL);
      }),
    );
  });

  it('shift(a) then shift(-a) returns to the start modulo 360 (inverse)', async () => {
    await fc.assert(
      fc.property(colorArb(hueNear), hueFar, (c, a) => {
        const back = shiftHue(shiftHue(c, a), -a);
        expect(circDist(back.h, c.h)).toBeLessThanOrEqual(HUE_TOL);
      }),
    );
  });

  it('keeps saturation and value unchanged and the hue in [0, 360) for any delta, including extremes', async () => {
    const delta = fc.oneof({ arbitrary: hueFar, weight: 3 }, { arbitrary: hueEdge, weight: 2 });
    await fc.assert(
      fc.property(anyColor, delta, (c, d) => {
        // Domain: h + d must itself be a finite double. h = MAX_VALUE with d = 1e300
        // overflows to Infinity in the plain sum, so no angle exists to compare.
        fc.pre(Number.isFinite(c.h + d));
        const r = shiftHue(c, d);
        expect(r.s).toBe(c.s);
        expect(r.v).toBe(c.v);
        expect(Number.isFinite(r.h)).toBe(true);
        expect(r.h).toBeGreaterThanOrEqual(0);
        expect(r.h).toBeLessThan(360);
      }),
    );
  });
});

type Adjuster = (c: HSVColor, f: number) => HSVColor;
const adjusters: Array<[string, Adjuster, 's' | 'v']> = [
  ['adjustSaturation', adjustSaturation, 's'],
  ['adjustValue', adjustValue, 'v'],
  ['applyDarkenLighten', applyDarkenLighten, 'v'],
];
// Hues here are valid input hues; the adjusters must leave them alone (circularly).
const validColor = colorArb(mixedDouble(0, 360));

describe.each(adjusters)('T10 %s', (_name, fn, channel) => {
  it('clamps every channel to [0, 100] for non-negative factors', async () => {
    await fc.assert(
      fc.property(validColor, factor, (c, f) => {
        const r = fn(c, f);
        for (const x of [r.s, r.v]) {
          expect(Number.isFinite(x)).toBe(true);
          expect(x).toBeGreaterThanOrEqual(0);
          expect(x).toBeLessThanOrEqual(100);
        }
      }),
    );
  });

  it('factor 1 is the identity', async () => {
    await fc.assert(
      fc.property(validColor, (c) => {
        const r = fn(c, 1);
        expect(circDist(r.h, c.h)).toBeLessThanOrEqual(HUE_TOL);
        expect(r.s).toBeCloseTo(c.s, 9);
        expect(r.v).toBeCloseTo(c.v, 9);
      }),
    );
  });

  it('leaves hue unchanged', async () => {
    await fc.assert(
      fc.property(validColor, factor, (c, f) => {
        expect(circDist(fn(c, f).h, c.h)).toBeLessThanOrEqual(HUE_TOL);
      }),
    );
  });

  it('is monotone non-decreasing in the (non-negative) factor', async () => {
    await fc.assert(
      fc.property(validColor, factor, factor, (c, f1, f2) => {
        const lo = Math.min(f1, f2);
        const hi = Math.max(f1, f2);
        expect(fn(c, lo)[channel]).toBeLessThanOrEqual(fn(c, hi)[channel]);
      }),
    );
  });

  it('factor 0 gives 0 on the adjusted channel', async () => {
    await fc.assert(
      fc.property(validColor, (c) => {
        expect(fn(c, 0)[channel]).toBe(0);
      }),
    );
  });
});

describe('T10 design claim (JSDoc, not an outside-source law): applyDarkenLighten is identical to adjustValue', () => {
  it('returns exactly the same color for every input', async () => {
    await fc.assert(
      fc.property(validColor, factor, (c, f) => {
        expect(applyDarkenLighten(c, f)).toEqual(adjustValue(c, f));
      }),
    );
  });
});
