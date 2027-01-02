import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import {
  ensureRenderedWCAGContrast,
  getRenderedContrastRatio,
  quantizeToCSS,
  mixHSVInSRGB,
  hsvToCSS,
  type HSVColor,
} from '../theme/hsv';
import { generateHarmonyPalette, paletteToCSSVariables, type HarmonyMode } from '../theme/harmonies';
import { defaultParameters } from '../theme/serverThemeCSS';
import { mixedDouble } from './testUtils/hsvArb';
import { paintCss, wcagRatio8, type RGB8 } from './testUtils/cssEval';

// axe-core 4.14 reading real pixels showed the palette's "4.5:1" secondary
// text measuring 4.42:1 on screen: hsvToCSS rounds saturation/lightness to
// whole percents and the browser rounds each channel to 8 bits, so a color
// placed exactly on the boundary can land under it. These pin the
// guarantee on the colors as rendered.
//
// LAWS.md T15 (quantizeToCSS), T16 (ensureRenderedWCAGContrast, one
// background; the array overload is in contrastFixedPoint.law.property.test.ts)
// and T17 (mixHSVInSRGB endpoints; the row's Coverage is endpoints only).

// Uniform-plus-edges, not bare fc.double: see testUtils/hsvArb.ts (issue #1106).
const finiteDouble = mixedDouble;
fc.configureGlobal({ seed: 20261204 });
const hsv = fc.record({ h: finiteDouble(0, 360), s: finiteDouble(0, 100), v: finiteDouble(0, 100) });

describe('quantizeToCSS (LAWS.md T15)', () => {
  it('is idempotent and stays in range', async () => {
    await fc.assert(
      fc.property(hsv, (c) => {
        const q = quantizeToCSS(c);
        expect(q.s).toBeGreaterThanOrEqual(0);
        expect(q.v).toBeLessThanOrEqual(100.0000001);
        // quantizing again lands on the same CSS string
        expect(hsvToCSS(quantizeToCSS(q))).toBe(hsvToCSS(q));
      }),
      { numRuns: 2000 }
    );
  });
});

describe('ensureRenderedWCAGContrast (LAWS.md T16)', () => {
  it('meets the ratio on the rendered colors for realistic surfaces, light and dark', async () => {
    const lightBg = fc.record({ h: finiteDouble(0, 360), s: finiteDouble(0, 30), v: finiteDouble(88, 100) });
    const darkBg = fc.record({ h: finiteDouble(0, 360), s: finiteDouble(0, 40), v: finiteDouble(4, 22) });
    await fc.assert(
      fc.property(hsv, lightBg, fc.constantFrom(3.0, 4.5), (fg, bg, min) => {
        const out = ensureRenderedWCAGContrast(fg, bg, min, false);
        expect(getRenderedContrastRatio(out, bg)).toBeGreaterThanOrEqual(min);
      }),
      { numRuns: 3000 }
    );
    await fc.assert(
      fc.property(hsv, darkBg, fc.constantFrom(3.0, 4.5), (fg, bg, min) => {
        const out = ensureRenderedWCAGContrast(fg, bg, min, true);
        expect(getRenderedContrastRatio(out, bg)).toBeGreaterThanOrEqual(min);
      }),
      { numRuns: 3000 }
    );
  });
});

describe('mixHSVInSRGB (LAWS.md T17)', () => {
  it('is the first color at 100%, the second at 0%, and stays in range', async () => {
    await fc.assert(
      fc.property(hsv, hsv, (a, b) => {
        const at100 = mixHSVInSRGB(a, b, 100);
        const at0 = mixHSVInSRGB(a, b, 0);
        expect(getRenderedContrastRatio(at100, a)).toBeCloseTo(1, 1);
        expect(getRenderedContrastRatio(at0, b)).toBeCloseTo(1, 1);
        const mid = mixHSVInSRGB(a, b, 12);
        expect(mid.s).toBeGreaterThanOrEqual(0);
        expect(mid.s).toBeLessThanOrEqual(100.0001);
        expect(mid.v).toBeLessThanOrEqual(100.0001);
      }),
      { numRuns: 1000 }
    );
  });
});

describe('generated palette: text roles clear 4.5:1 as rendered, on the darkest surface they sit on', () => {
  const modes: HarmonyMode[] = ['monochromatic', 'analogous', 'split-complementary', 'triadic', 'tetradic'];
  const base: fc.Arbitrary<HSVColor> = fc.record({ h: finiteDouble(0, 360), s: finiteDouble(20, 100), v: finiteDouble(30, 100) });

  it.each([false, true])('isDarkMode=%s', async (isDarkMode) => {
    await fc.assert(
      fc.property(base, fc.constantFrom(...modes), (baseColor, harmonyMode) => {
        const p = generateHarmonyPalette({ ...defaultParameters, baseColor, harmonyMode, isDarkMode });
        // textSecondary is derived in CSS now (#1185): measure the emitted variable as painted.
        const vars = paletteToCSSVariables(p, 'md', 'md', 'md', isDarkMode);
        const paint = (name: string) => paintCss(vars[name], vars);
        expect(wcagRatio8(paint('--ai-color-text-muted'), paint('--ai-color-surface-container'))).toBeGreaterThanOrEqual(4.5);
        expect(getRenderedContrastRatio(p.primaryReadable, p.bgContainer)).toBeGreaterThanOrEqual(4.5);
        expect(getRenderedContrastRatio(p.secondaryReadable, p.bgContainer)).toBeGreaterThanOrEqual(4.5);
        // colorVariant.ts's soft appearance paints 12% of the identity color over the surface
        expect(getRenderedContrastRatio(p.primaryReadable, mixHSVInSRGB(p.primary, p.bgSurface, 12))).toBeGreaterThanOrEqual(4.5);
        expect(getRenderedContrastRatio(p.secondaryReadable, mixHSVInSRGB(p.secondary, p.bgSurface, 12))).toBeGreaterThanOrEqual(4.5);
      }),
      { numRuns: 400 }
    );
  });
});

// Button's outline and ghost variants paint their text with the subtheme's
// `-text` role (#1057), so it has to be readable on every surface such a
// button sits on and under its hover tint (`.ai-btn:hover` mixes currentColor
// at 12% over the transparent background, i.e. over the surface).
describe('generated palette: every subtheme text role is readable under outline/ghost buttons', () => {
  const modes: HarmonyMode[] = ['monochromatic', 'analogous', 'split-complementary', 'triadic', 'tetradic'];
  const base: fc.Arbitrary<HSVColor> = fc.record({ h: finiteDouble(0, 360), s: finiteDouble(20, 100), v: finiteDouble(30, 100) });
  const names = ['error', 'success', 'warning', 'info'] as const;

  it.each([false, true])('isDarkMode=%s', async (isDarkMode) => {
    await fc.assert(
      fc.property(base, fc.constantFrom(...modes), (baseColor, harmonyMode) => {
        const p = generateHarmonyPalette({ ...defaultParameters, baseColor, harmonyMode, isDarkMode });
        // The subtheme text role is derived in CSS now (#1185): measure the emitted variable as painted.
        const vars = paletteToCSSVariables(p, 'md', 'md', 'md', isDarkMode);
        const paint = (name: string) => paintCss(vars[name], vars);
        // `.ai-btn:hover` mixes currentColor at 12% over the surface: color-mix(in srgb), 8-bit.
        const hoverTint = (fg: RGB8, surface: RGB8): RGB8 =>
          fg.map((c, i) => Math.round(0.12 * c + 0.88 * surface[i])) as RGB8;
        for (const name of names) {
          const text = paint(`--ai-color-${name}-text`);
          const surfaces = [paint('--ai-color-surface'), paint('--ai-color-surface-container'), paint(`--ai-color-${name}-bg`)];
          for (const surface of surfaces) {
            expect(wcagRatio8(text, surface), `${name} text on surface`).toBeGreaterThanOrEqual(4.5);
            expect(wcagRatio8(text, hoverTint(text, surface)), `${name} text on hover tint`).toBeGreaterThanOrEqual(4.5);
          }
        }
      }),
      { numRuns: 400 }
    );
  });
});
