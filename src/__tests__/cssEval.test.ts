import { describe, it, expect } from 'vitest';
import { evalColor, paint8, paintCss, wcagLuminance8, wcagRatio8 } from './testUtils/cssEval';

// Self-tests for the test-only CSS evaluator (#1185). Expected values are known
// browser results / the CSS Color spec, not computed by the evaluator.

describe('cssEval: hsl()', () => {
  it.each([
    ['hsl(0 100% 50%)', [255, 0, 0]],
    ['hsl(120 100% 50%)', [0, 255, 0]],
    ['hsl(240, 100%, 50%)', [0, 0, 255]],
    ['hsl(0, 0%, 100%)', [255, 255, 255]],
    ['hsl(0 0% 0%)', [0, 0, 0]],
    ['hsl(0 0% 50%)', [128, 128, 128]], // 127.5 rounds up, as in browsers
    ['hsl(210 50% 40%)', [51, 102, 153]], // #336699, worked by hand from CSS Color 4 section 7.1
    ['hsl(360 100% 50%)', [255, 0, 0]], // 360 wraps to 0
  ])('%s paints %j', (css, rgb) => {
    expect(paintCss(css)).toEqual(rgb);
  });

  it('accepts a var() hue, including one nested in another variable', () => {
    expect(paintCss('hsl(var(--h) 100% 50%)', { '--h': '120' })).toEqual([0, 255, 0]);
    expect(paintCss('var(--c)', { '--c': 'hsl(var(--h) 100% 50%)', '--h': '240' })).toEqual([0, 0, 255]);
  });
});

describe('cssEval: relative colors in srgb-linear', () => {
  it('scaling white\'s red channel by 0.5 in linear light paints 188,255,255', () => {
    // linear 0.5 -> sRGB 0.7354 -> 187.5 -> 188 (IEC 61966-2-1 encoding)
    expect(paintCss('color(from white srgb-linear calc(r * 0.5) g b)')).toEqual([188, 255, 255]);
  });
  it('reads r, g, b from a var() origin and supports min/max/clamp/sign', () => {
    const v = { '--o': 'hsl(0 0% 100%)' };
    expect(paintCss('color(from var(--o) srgb-linear calc(r * sign(r - 0.5)) 0 0)', v)).toEqual([255, 0, 0]);
    expect(paintCss('color(from var(--o) srgb-linear min(r, 0) max(g, 1) clamp(0, b, 0.5))', v)).toEqual([0, 255, 188]);
  });
  it('keeps out-of-gamut values until paint, then clips', () => {
    const lin = evalColor('color(from white srgb-linear calc(r * 3) calc(g - 2) b)');
    expect(lin[0]).toBeCloseTo(3, 12);
    expect(lin[1]).toBeCloseTo(-1, 12);
    expect(paint8(lin)).toEqual([255, 0, 255]);
  });
  it('throws on an unset variable and on unsupported syntax', () => {
    expect(() => paintCss('var(--missing)')).toThrow();
    expect(() => paintCss('lab(50 0 0)')).toThrow();
  });
});

describe('cssEval: WCAG helpers', () => {
  it('black on white is 21:1, symmetric, and identical colors are 1:1', () => {
    expect(wcagRatio8([0, 0, 0], [255, 255, 255])).toBeCloseTo(21, 10);
    expect(wcagRatio8([255, 255, 255], [0, 0, 0])).toBeCloseTo(21, 10);
    expect(wcagRatio8([12, 34, 56], [12, 34, 56])).toBe(1);
  });
  it('luminance of the primaries follows the WCAG coefficients', () => {
    expect(wcagLuminance8([255, 0, 0])).toBeCloseTo(0.2126, 10);
    expect(wcagLuminance8([0, 255, 0])).toBeCloseTo(0.7152, 10);
    expect(wcagLuminance8([0, 0, 255])).toBeCloseTo(0.0722, 10);
  });
  it('#777777 on white is the textbook 4.48:1', () => {
    expect(wcagRatio8([119, 119, 119], [255, 255, 255])).toBeCloseTo(4.4777, 3);
  });
});
