import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { getRenderedContrastRatio, type HSVColor } from '../theme/hsv';
import { generateHarmonyPalette, generateMonochromaticSubTheme, paletteToCSSVariables, type HarmonyMode } from '../theme/harmonies';
import { defaultParameters } from '../theme/serverThemeCSS';
import { mixedDouble } from './testUtils/hsvArb';
import { paintCss, wcagRatio8 } from './testUtils/cssEval';

// LAWS.md T20 (issue #1079): every subtheme from generateMonochromaticSubTheme
// has `main` at >= 3:1 against the palette's bgSurface, and `onMain` at >= 4.5:1
// on `main`, measured on the colors as the browser renders them. Both are
// promised in that function's JSDoc. Oracles: WCAG 2.1 SC 1.4.11 Non-text
// Contrast (3:1) and SC 1.4.3 Contrast (Minimum) (4.5:1).
//
// Separate file from renderedContrast.property.test.ts (law T19, text roles):
// that file is about the palette's text roles; this one is about the solid
// `main` fill and the content painted on it.

// Uniform-plus-edges, not bare fc.double: see testUtils/hsvArb.ts (issue #1106).
const finiteDouble = mixedDouble;
const modes: HarmonyMode[] = ['monochromatic', 'analogous', 'split-complementary', 'triadic', 'tetradic'];
const base: fc.Arbitrary<HSVColor> = fc.record({ h: finiteDouble(0, 360), s: finiteDouble(20, 100), v: finiteDouble(30, 100) });
const SEED = 20261204;

describe('LAWS.md T20: subtheme main/onMain contrast as rendered', () => {
  it.each([false, true])('arbitrary anchor hue, isDarkMode=%s', (isDarkMode) => {
    fc.assert(
      fc.property(base, fc.constantFrom(...modes), finiteDouble(0, 360), (baseColor, harmonyMode, anchorHue) => {
        const p = generateHarmonyPalette({ ...defaultParameters, baseColor, harmonyMode, isDarkMode });
        const sub = generateMonochromaticSubTheme(anchorHue, p.base, p.bgSurface, isDarkMode);
        expect(getRenderedContrastRatio(sub.main, p.bgSurface), 'main on bgSurface (SC 1.4.11)').toBeGreaterThanOrEqual(3);
        // onMain is derived in CSS now (#1185) as the better of pure black / pure white on
        // `main`, so the JS side's remaining duty is to leave `main` where one of the two
        // reaches 4.5:1 (SC 1.4.3). The emitted --ai-subtheme-<n>-on-main is measured below
        // and in derivedContrast.property.test.ts.
        const white: HSVColor = { h: 0, s: 0, v: 100 };
        const black: HSVColor = { h: 0, s: 0, v: 0 };
        const best = Math.max(getRenderedContrastRatio(white, sub.main), getRenderedContrastRatio(black, sub.main));
        expect(best, 'better of black/white on main (SC 1.4.3)').toBeGreaterThanOrEqual(4.5);
      }),
      { numRuns: 2000, seed: SEED }
    );
  });

  it.each([false, true])('the palette\'s own semantic subthemes, isDarkMode=%s', (isDarkMode) => {
    const names = ['error', 'success', 'warning', 'info'] as const;
    fc.assert(
      fc.property(base, fc.constantFrom(...modes), (baseColor, harmonyMode) => {
        const p = generateHarmonyPalette({ ...defaultParameters, baseColor, harmonyMode, isDarkMode });
        const vars = paletteToCSSVariables(p, 'normal', 'rounded', 'normal', isDarkMode);
        const paint = (n: string) => paintCss(vars[n], vars);
        for (const name of names) {
          const sub = p.subThemes[name];
          expect(getRenderedContrastRatio(sub.main, p.bgSurface), `${name} main on bgSurface`).toBeGreaterThanOrEqual(3);
          // onMain is derived in CSS now (#1185): measure the emitted variable as painted.
          expect(wcagRatio8(paint(`--ai-subtheme-${name}-on-main`), paint(`--ai-subtheme-${name}`)), `${name} onMain on main`).toBeGreaterThanOrEqual(4.5);
        }
      }),
      { numRuns: 1000, seed: SEED }
    );
  });
});
