import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { getHSVLuminance } from '../theme/hsv';
import { mixedDouble } from './testUtils/hsvArb';
import { toLinear } from './testUtils/cssEval';

// LAWS.md T05 (#1077): getHSVLuminance never decreases as V rises at fixed
// h,s; at V=100 it never increases as S rises; always within [0,1].
// LAWS.md T04: getHSVLuminance agrees with the WCAG relative-luminance
// reference to 1e-9 over generated colors (the first test below).
//
// Oracle sources (outside the code under test):
//  - Standard HSV -> RGB conversion (Smith 1978; sextant formulation).
//  - WCAG 2.1 "relative luminance": linearize each sRGB channel
//    (c <= 0.04045 ? c/12.92 : ((c+0.055)/1.055)^2.4; IEC 61966-2-1, WCAG 2.x), then
//    L = 0.2126 R + 0.7152 G + 0.0722 B.
// The reference below is written from those two definitions. Monotonicity is
// asserted EXACTLY (no tolerance) on both the code and the reference.
// The sweep is dense (not exhaustive); the property runs use a fixed seed.

fc.configureGlobal({ seed: 20261204 });

function refLuminance(h: number, s: number, v: number): number {
  const S = s / 100;
  const V = v / 100;
  const C = V * S;
  const hp = (((h % 360) + 360) % 360) / 60;
  const X = C * (1 - Math.abs((hp % 2) - 1));
  let r = 0, g = 0, b = 0;
  if (hp < 1) [r, g, b] = [C, X, 0];
  else if (hp < 2) [r, g, b] = [X, C, 0];
  else if (hp < 3) [r, g, b] = [0, C, X];
  else if (hp < 4) [r, g, b] = [0, X, C];
  else if (hp < 5) [r, g, b] = [X, 0, C];
  else [r, g, b] = [C, 0, X];
  const m = V - C;
  return 0.2126 * toLinear(r + m) + 0.7152 * toLinear(g + m) + 0.0722 * toLinear(b + m);
}

const lumCode = (h: number, s: number, v: number) => getHSVLuminance({ h, s, v });

describe('T05: luminance monotonicity (WCAG relative luminance)', () => {
  it('T04: stays within [0,1] and agrees with the WCAG reference', async () => {
    await fc.assert(
      fc.property(mixedDouble(0, 360), mixedDouble(0, 100), mixedDouble(0, 100), (h, s, v) => {
        const L = lumCode(h, s, v);
        expect(L).toBeGreaterThanOrEqual(0);
        expect(L).toBeLessThanOrEqual(1);
        expect(Math.abs(L - refLuminance(h, s, v))).toBeLessThan(1e-9);
      }),
      { numRuns: 5000 },
    );
  });

  it('T04: agrees with the reference in the threshold gap (a channel in (0.03928, 0.04045])', async () => {
    // Gray: every channel is v/100. Continuous v in the gap; 8-bit input has no value there.
    await fc.assert(
      fc.property(fc.double({ min: 3.928000001, max: 4.045, noNaN: true }), (v) => {
        expect(Math.abs(lumCode(0, 0, v) - refLuminance(0, 0, v))).toBeLessThan(1e-9);
      }),
      { numRuns: 500 },
    );
    expect(Math.abs(lumCode(0, 0, 4) - refLuminance(0, 0, 4))).toBeLessThan(1e-9);
  });

  it('never decreases as V rises at fixed h,s (exact, no tolerance)', async () => {
    await fc.assert(
      fc.property(mixedDouble(0, 360), mixedDouble(0, 100), mixedDouble(0, 100), mixedDouble(0, 100), (h, s, a, b) => {
        const [v1, v2] = a <= b ? [a, b] : [b, a];
        expect(refLuminance(h, s, v2)).toBeGreaterThanOrEqual(refLuminance(h, s, v1));
        expect(lumCode(h, s, v2)).toBeGreaterThanOrEqual(lumCode(h, s, v1));
      }),
      { numRuns: 5000 },
    );
  });

  it('at V=100 never increases as S rises (exact, no tolerance)', async () => {
    await fc.assert(
      fc.property(mixedDouble(0, 360), mixedDouble(0, 100), mixedDouble(0, 100), (h, a, b) => {
        const [s1, s2] = a <= b ? [a, b] : [b, a];
        expect(refLuminance(h, s2, 100)).toBeLessThanOrEqual(refLuminance(h, s1, 100));
        expect(lumCode(h, s2, 100)).toBeLessThanOrEqual(lumCode(h, s1, 100));
      }),
      { numRuns: 5000 },
    );
  });

  it('dense deterministic sweep: V fine steps and S steps, every 15 degrees of hue', () => {
    const violations: string[] = [];
    for (let h = 0; h < 360; h += 15) {
      for (let s = 0; s <= 100; s += 2.5) {
        let prev = -Infinity;
        for (let i = 0; i <= 400; i++) {
          const v = i / 4;
          const L = lumCode(h, s, v);
          if (L < prev) violations.push(`V: h=${h} s=${s} v=${v} L=${L} < prev=${prev}`);
          if (L < 0 || L > 1) violations.push(`range: h=${h} s=${s} v=${v} L=${L}`);
          prev = L;
        }
      }
      let prevS = Infinity;
      for (let i = 0; i <= 400; i++) {
        const s = i / 4;
        const L = lumCode(h, s, 100);
        if (L > prevS) violations.push(`S: h=${h} s=${s} L=${L} > prev=${prevS}`);
        prevS = L;
      }
    }
    expect(violations.slice(0, 5)).toEqual([]);
  });
});
