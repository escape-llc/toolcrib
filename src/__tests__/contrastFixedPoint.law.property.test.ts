import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { ensureWCAGContrast, ensureRenderedWCAGContrast, type HSVColor } from '../theme/hsv';
import { mixedDouble } from './testUtils/hsvArb';

// LAWS.md T40 (issue #1139): the contrast searches are fixed points of their
// own gate. Three laws, each on adversarial input (any bg, either direction,
// minRatio from 1 up to the theoretical maximum 21):
//   1. Idempotence: f(f(c)) equals f(c). Source: fixed-point law; a result that
//      already passes its own gate must not be moved by a second application.
//   2. Termination: the call returns, with finite, in-range components (no NaN).
//   3. Reached when reachable: if the requested extreme (white when lightening,
//      black when darkening) can meet the ratio against every background, the
//      result meets it; otherwise it is not required to (T11-T13 cover the
//      "true extreme" statements, not repeated here).
//
// LAWS.md T16 (array-of-backgrounds overload): the last test of the
// ensureRenderedWCAGContrast block meets the ratio on every background.
//
// Oracle, written here from the specs, not imported from the code under test:
//   - WCAG 2.1 SC 1.4.3 / "relative luminance" and "contrast ratio" definitions
//     (sRGB linearization with the 0.03928 / 12.92 / 2.4 constants; (L1+.05)/(L2+.05)).
//   - HSV -> HSL: L = V(1 - S/2); S_hsl = (V-L)/min(L,1-L)   (the formula the
//     hsvToCSS JSDoc states).
//   - "As rendered": hsvToCSS rounds hue, HSL saturation and lightness to whole
//     numbers (JSDoc of hsvToCSS/quantizeToCSS); CSS Color 4 hsl() -> sRGB; the
//     browser then stores each channel as 8 bits.
// Dense generated sweep, fixed seed, no exhaustive enumeration.

fc.configureGlobal({ seed: 20261204 });

const hsvArb = fc.record({ h: mixedDouble(0, 360), s: mixedDouble(0, 100), v: mixedDouble(0, 100) });
const minRatioArb = fc.oneof(
  mixedDouble(1, 21),
  fc.constantFrom(1, 3, 4.5, 7, 21)
);

function linearize(ch: number): number {
  return ch <= 0.03928 ? ch / 12.92 : Math.pow((ch + 0.055) / 1.055, 2.4);
}
function luminance(rgb: [number, number, number]): number {
  return 0.2126 * linearize(rgb[0]) + 0.7152 * linearize(rgb[1]) + 0.0722 * linearize(rgb[2]);
}
function ratio(l1: number, l2: number): number {
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function norm(c: HSVColor): HSVColor {
  const h = ((c.h % 360) + 360) % 360;
  return { h, s: Math.min(100, Math.max(0, c.s)), v: Math.min(100, Math.max(0, c.v)) };
}

// CSS Color 4 hsl() (h degrees, s and l in 0..1) -> sRGB 0..1
function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    const a = s * Math.min(l, 1 - l);
    return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return [f(0), f(8), f(4)];
}

/** Exact (unrounded) rgb of an HSV color: the plain HSV definition. */
function exactRgb(c: HSVColor): [number, number, number] {
  const { h, s, v } = norm(c);
  const S = s / 100;
  const V = v / 100;
  const f = (n: number) => {
    const k = (n + h / 60) % 6;
    return V - V * S * Math.max(0, Math.min(k, 4 - k, 1));
  };
  return [f(5), f(3), f(1)];
}

/** Rgb as painted: CSS rounding of h / s% / l%, then 8-bit channels. */
function renderedRgb(c: HSVColor): [number, number, number] {
  const { h, s, v } = norm(c);
  const V = v / 100;
  const L = V * (1 - s / 100 / 2);
  const sHsl = L === 0 || L === 1 ? 0 : (V - L) / Math.min(L, 1 - L);
  const hr = Math.round(h) % 360;
  const sr = Math.round(sHsl * 100) / 100;
  const lr = Math.round(L * 100) / 100;
  const [r, g, b] = hslToRgb(hr, sr, lr);
  return [Math.round(r * 255) / 255, Math.round(g * 255) / 255, Math.round(b * 255) / 255];
}

const exactContrast = (a: HSVColor, b: HSVColor) => ratio(luminance(exactRgb(a)), luminance(exactRgb(b)));
const renderedContrast = (a: HSVColor, b: HSVColor) => ratio(luminance(renderedRgb(a)), luminance(renderedRgb(b)));

const WHITE: HSVColor = { h: 0, s: 0, v: 100 };
const BLACK: HSVColor = { h: 0, s: 0, v: 0 };

function expectSame(a: HSVColor, b: HSVColor) {
  expect(a.h).toBeCloseTo(b.h, 9);
  expect(a.s).toBeCloseTo(b.s, 9);
  expect(a.v).toBeCloseTo(b.v, 9);
}
function expectWellFormed(c: HSVColor) {
  for (const x of [c.h, c.s, c.v]) expect(Number.isFinite(x)).toBe(true);
  expect(c.h).toBeGreaterThanOrEqual(0);
  expect(c.h).toBeLessThan(360);
  expect(c.s).toBeGreaterThanOrEqual(0);
  expect(c.s).toBeLessThanOrEqual(100 + 1e-9);
  expect(c.v).toBeGreaterThanOrEqual(0);
  expect(c.v).toBeLessThanOrEqual(100 + 1e-9);
}

describe('LAWS T40: ensureWCAGContrast is a fixed point of its own gate', () => {
  it('is idempotent, terminates with a well-formed color, and meets the ratio when reachable', () => {
    fc.assert(
      fc.property(hsvArb, hsvArb, minRatioArb, fc.boolean(), (fg, bg, min, isDarkBg) => {
        const once = ensureWCAGContrast(fg, bg, min, isDarkBg);
        expectWellFormed(once);
        const twice = ensureWCAGContrast(once, bg, min, isDarkBg);
        expectSame(twice, once);

        // isDarkBg = lighten toward white; otherwise darken toward black.
        const extreme = isDarkBg ? WHITE : BLACK;
        // 1e-6 slack: the oracle and the code compute the same ratio by different float paths.
        if (exactContrast(extreme, bg) >= min + 1e-6) {
          expect(exactContrast(once, bg)).toBeGreaterThanOrEqual(min - 1e-6);
        }
      }),
      { numRuns: 4000 }
    );
  });
});

describe('LAWS T40: ensureRenderedWCAGContrast is a fixed point of its own gate', () => {
  it('is idempotent, terminates with a well-formed color, and meets the ratio as rendered when reachable (one bg)', () => {
    fc.assert(
      fc.property(hsvArb, hsvArb, minRatioArb, fc.boolean(), (fg, bg, min, isDarkBg) => {
        const once = ensureRenderedWCAGContrast(fg, bg, min, isDarkBg);
        expectWellFormed(once);
        const twice = ensureRenderedWCAGContrast(once, bg, min, isDarkBg);
        expectSame(twice, once);

        const extreme = isDarkBg ? WHITE : BLACK;
        if (renderedContrast(extreme, bg) >= min + 1e-6) {
          expect(renderedContrast(once, bg)).toBeGreaterThanOrEqual(min - 1e-9);
        }
      }),
      { numRuns: 4000 }
    );
    // 2.9 s locally under coverage, about 3.1x that on the CI coverage runner (#1332).
  }, 30_000);

  it('is idempotent and meets the ratio on every background when several are given', () => {
    fc.assert(
      fc.property(hsvArb, fc.array(hsvArb, { minLength: 1, maxLength: 4 }), minRatioArb, fc.boolean(), (fg, bgs, min, isDarkBg) => {
        const once = ensureRenderedWCAGContrast(fg, bgs, min, isDarkBg);
        expectWellFormed(once);
        const twice = ensureRenderedWCAGContrast(once, bgs, min, isDarkBg);
        expectSame(twice, once);

        const extreme = isDarkBg ? WHITE : BLACK;
        if (bgs.every((bg) => renderedContrast(extreme, bg) >= min + 1e-6)) {
          for (const bg of bgs) expect(renderedContrast(once, bg)).toBeGreaterThanOrEqual(min - 1e-9);
        }
      }),
      { numRuns: 3000 }
    );
    // Up to four backgrounds a run, so no cheaper than the one-background case above (#1332).
  }, 30_000);
});
