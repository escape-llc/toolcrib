import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { generateHarmonyPalette, paletteToCSSVariables, type HarmonyMode } from '../theme/harmonies';
import { hsvToCSS, type HSVColor } from '../theme/hsv';
import { defaultParameters } from '../theme/serverThemeCSS';
import { mixedDouble } from './testUtils/hsvArb';
import { paintCss, wcagLuminance8, wcagRatio8, type RGB8 } from './testUtils/cssEval';

// Issue #1185: the contrast-derived colors are emitted as CSS expressions
// (color(from <seed> srgb-linear calc(...)), hsl(var(--ai-hue-base) S% L%),
// var()), not solved in JS. These tests evaluate ONLY the emitted variable map
// with the test-only CSS evaluator (testUtils/cssEval.ts, written from CSS Color
// 4/5) and check each guarantee on the 8-bit paint.
//
// Oracles: WCAG 2.x relative luminance and contrast ratio (SC 1.4.3 Contrast
// (Minimum) 4.5:1 for text, SC 1.4.11 Non-text Contrast 3:1 for the subtheme
// fill); the CSS Color 4 sRGB 8-bit paint; for the leaf colors, the S/V recipes
// the palette used before this change. Those recipes were read from
// `git show main:src/theme/harmonies.ts` (expected values only, no logic copied);
// they are the pre-change output the proposal says must paint identically.
//
// LAWS.md T18: the "derived contrast guarantees as rendered" block checks the
// text roles' 4.5:1 for every harmony and both modes, over base colors with
// s>=20, v>=30 (the row's Coverage names that restriction).

fc.configureGlobal({ seed: 20261206 });

const ALL_MODES: Record<HarmonyMode, true> = {
  monochromatic: true,
  analogous: true,
  'split-complementary': true,
  triadic: true,
  tetradic: true,
  'protan-safe': true,
  'deutan-safe': true,
  'tritan-safe': true,
};
const MODES = Object.keys(ALL_MODES) as HarmonyMode[];
const SUBTHEMES = ['error', 'success', 'warning', 'info'] as const;
const ROLES = ['primary', 'secondary', 'accent', 'quaternary'] as const;

// The realistic base-color domain the other palette properties use.
const base: fc.Arbitrary<HSVColor> = fc.record({ h: mixedDouble(0, 360), s: mixedDouble(20, 100), v: mixedDouble(30, 100) });

const WHITE: RGB8 = [255, 255, 255];
const BLACK: RGB8 = [0, 0, 0];

function render(baseColor: HSVColor, harmonyMode: HarmonyMode, isDarkMode: boolean) {
  const palette = generateHarmonyPalette({ ...defaultParameters, baseColor, harmonyMode, isDarkMode });
  const vars = paletteToCSSVariables(palette, 'md', 'md', 'md', isDarkMode);
  const paint = (name: string): RGB8 => {
    if (vars[name] === undefined) throw new Error(`css variable ${name} missing`);
    return paintCss(vars[name], vars);
  };
  return { palette, vars, paint };
}

const isBlackOrWhite = (c: RGB8) => c.every((x) => x === 0) || c.every((x) => x === 255);
// Of pure black and pure white, the better contrast against `bg`.
const bestExtreme = (bg: RGB8) => Math.max(wcagRatio8(WHITE, bg), wcagRatio8(BLACK, bg));

describe('emitted derived variables: shape', () => {
  it.each(MODES)('%s: derived colors are CSS expressions, the numeric variables are numbers', (mode) => {
    for (const dark of [false, true]) {
      const { vars } = render(defaultParameters.baseColor, mode, dark);
      expect(vars['--ai-hue-base'], '--ai-hue-base').toMatch(/^\d+$/);
      expect(vars['--ai-lum-surface-container'], '--ai-lum-surface-container').toMatch(/^\d(\.\d{4})$/);
      for (const n of SUBTHEMES) expect(vars[`--ai-lum-${n}-bg`], `lum ${n}`).toMatch(/^\d(\.\d{4})$/);

      // Hue-substituted leaves (ruling 4): hsl(var(--ai-hue-base) S% L%).
      for (const k of ['--ai-color-bg', '--ai-color-surface', '--ai-color-surface-container', '--ai-color-text', '--ai-color-border', '--ai-color-scrollbar-thumb']) {
        expect(vars[k], k).toMatch(/^hsl\(\s*var\(--ai-hue-base\)\s+\d+%\s+\d+%\s*\)$/);
      }
      expect(vars['--ai-color-scrollbar-track']).toBe('var(--ai-color-surface-container)');

      // Contrast solves are relative-color expressions, not hsl()/rgb()/hex literals.
      const solved = [
        '--ai-color-text-muted',
        ...ROLES.map((r) => `--ai-color-on-${r}`),
        ...SUBTHEMES.flatMap((n) => [`--ai-color-on-${n}`, `--ai-color-${n}-text`]),
      ];
      for (const k of solved) {
        expect(vars[k], k).toBeDefined();
        expect(vars[k], k).not.toMatch(/^\s*(hsla?\(|rgba?\(|#)/);
        expect(vars[k], k).toContain('color(from');
      }

      // What stays in JS stays a literal.
      for (const k of ['--ai-color-primary', '--ai-color-primary-readable', '--ai-color-error', '--ai-color-error-bg']) {
        expect(vars[k], k).toMatch(/^hsl\(\d+, \d+%, \d+%\)$/);
      }
    }
  });

  it('GeneratedPalette no longer carries the derived fields (ruling 7)', () => {
    const palette = generateHarmonyPalette(defaultParameters) as unknown as Record<string, unknown>;
    for (const gone of ['textSecondary', 'textPrimary', 'border', 'scrollbarThumb', 'primaryText', 'secondaryText', 'accentText', 'quaternaryText']) {
      expect(gone in palette, gone).toBe(false);
    }
    for (const kept of ['base', 'primary', 'secondary', 'accent', 'quaternary', 'primaryReadable', 'secondaryReadable', 'bgPrimary', 'bgSurface', 'bgContainer', 'focusRing', 'subThemes']) {
      expect(kept in palette, kept).toBe(true);
    }
    const subs = palette.subThemes as Record<string, Record<string, unknown>>;
    for (const n of SUBTHEMES) {
      expect('text' in subs[n], `${n}.text`).toBe(false);
      expect('onMain' in subs[n], `${n}.onMain`).toBe(false);
      for (const kept of ['main', 'bg', 'border']) expect(kept in subs[n], `${n}.${kept}`).toBe(true);
    }
  });
});

describe.each(MODES)('LAWS.md T18: derived contrast guarantees as rendered: %s', (mode) => {
  it.each([false, true])('isDarkMode=%s', async (dark) => {
    await fc.assert(
      fc.property(base, (b) => {
        const { paint } = render(b, mode, dark);
        const ctx = `${mode} dark=${dark} base=${JSON.stringify(b)}`;
        const container = paint('--ai-color-surface-container');
        const surface = paint('--ai-color-surface');

        // SC 1.4.3: secondary text on the darkest/lightest of the three surfaces.
        expect(wcagRatio8(paint('--ai-color-text-muted'), container), `${ctx} text-secondary`).toBeGreaterThanOrEqual(4.5);

        // Text painted on each filled identity color: black or white, >= 4.5, and the better of the two.
        for (const r of ROLES) {
          const fill = paint(`--ai-color-${r}`);
          const text = paint(`--ai-color-on-${r}`);
          expect(isBlackOrWhite(text), `${ctx} ${r}-text is black or white`).toBe(true);
          expect(wcagRatio8(text, fill), `${ctx} ${r}-text on ${r}`).toBeGreaterThanOrEqual(4.5);
          expect(wcagRatio8(text, fill), `${ctx} ${r}-text is the better extreme`).toBeGreaterThanOrEqual(bestExtreme(fill) - 5e-3);
        }

        for (const n of SUBTHEMES) {
          const main = paint(`--ai-color-${n}`);
          const onMain = paint(`--ai-color-on-${n}`);
          const text = paint(`--ai-color-${n}-text`);
          const bg = paint(`--ai-color-${n}-bg`);
          expect(isBlackOrWhite(onMain), `${ctx} ${n} on-main is black or white`).toBe(true);
          expect(wcagRatio8(onMain, main), `${ctx} ${n} on-main on main`).toBeGreaterThanOrEqual(4.5);
          expect(wcagRatio8(onMain, main), `${ctx} ${n} on-main is the better extreme`).toBeGreaterThanOrEqual(bestExtreme(main) - 5e-3);
          expect(wcagRatio8(text, bg), `${ctx} ${n} text on its bg`).toBeGreaterThanOrEqual(4.5);
          // SC 1.4.11: the fill against the surface it sits on.
          expect(wcagRatio8(main, surface), `${ctx} ${n} main on surface`).toBeGreaterThanOrEqual(3);
        }
      }),
      { numRuns: 300 }
    );
  });
});

describe.each(MODES)('numeric variables and leaf colors: %s', (mode) => {
  // Pre-change recipes (S, V in HSV percent) for each hue-substituted leaf.
  const leafRecipe = (dark: boolean): Record<string, [number, number]> => ({
    '--ai-color-bg': dark ? [25, 6] : [4, 98],
    '--ai-color-surface': dark ? [20, 11] : [6, 100],
    '--ai-color-surface-container': dark ? [18, 16] : [8, 94],
    '--ai-color-text': dark ? [4, 96] : [20, 12],
    '--ai-color-border': dark ? [25, 22] : [12, 85],
    '--ai-color-scrollbar-thumb': dark ? [20, 35] : [15, 70],
  });

  it.each([false, true])('isDarkMode=%s', async (dark) => {
    await fc.assert(
      fc.property(base, (b) => {
        const { palette, vars, paint } = render(b, mode, dark);
        const ctx = `${mode} dark=${dark} base=${JSON.stringify(b)}`;

        expect(vars['--ai-hue-base'], `${ctx} hue`).toBe(String(Math.round(palette.base.h)));

        // Numbers are the WCAG luminance of the 8-bit paint of the background, to 4 decimals.
        expect(vars['--ai-lum-surface-container'], `${ctx} lum container`).toBe(wcagLuminance8(paint('--ai-color-surface-container')).toFixed(4));
        for (const n of SUBTHEMES) {
          expect(vars[`--ai-lum-${n}-bg`], `${ctx} lum ${n}`).toBe(wcagLuminance8(paint(`--ai-color-${n}-bg`)).toFixed(4));
        }

        // Leaves paint exactly what hsvToCSS gave for the same HSV.
        for (const [name, [s, v]] of Object.entries(leafRecipe(dark))) {
          const before = paintCss(hsvToCSS({ h: palette.base.h, s, v }));
          expect(paint(name), `${ctx} ${name}`).toEqual(before);
        }
        expect(paint('--ai-color-scrollbar-track'), `${ctx} track`).toEqual(paint('--ai-color-surface-container'));
      }),
      { numRuns: 300 }
    );
  });
});

describe('unreachable backgrounds degrade, they do not break', () => {
  // The contrast solve needs a target luminance in [0, 1]. Light mode darkens, so a
  // background darker than about Y = 0.178 cannot be reached; dark mode lightens, so
  // one lighter than about Y = 0.179 cannot (Y* = sqrt(1.05 * 0.05) - 0.05, from the
  // WCAG ratio with a pure black / white endpoint). Ruling 5: clamp, never NaN.
  const grays = [0, 1, 2, 5, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100];

  it.each([false, true])('text-secondary and subtheme text with a synthetic gray background, isDarkMode=%s', (dark) => {
    const { vars } = render(defaultParameters.baseColor, 'analogous', dark);
    for (const pct of grays) {
      const bg = `hsl(0 0% ${pct}%)`;
      const lum = wcagLuminance8(paintCss(bg));
      const synthetic: Record<string, string> = {
        ...vars,
        '--ai-color-surface-container': bg,
        '--ai-lum-surface-container': lum.toFixed(4),
      };
      for (const n of SUBTHEMES) {
        synthetic[`--ai-color-${n}-bg`] = bg;
        synthetic[`--ai-lum-${n}-bg`] = lum.toFixed(4);
      }
      const results: Array<[string, RGB8]> = [
        ['--ai-color-text-muted', paintCss(vars['--ai-color-text-muted'], synthetic)],
        ...SUBTHEMES.map((n): [string, RGB8] => [`--ai-color-${n}-text`, paintCss(vars[`--ai-color-${n}-text`], synthetic)]),
      ];
      const reachable = dark ? lum <= 0.15 : lum >= 0.2;
      const unreachable = dark ? lum >= 0.19 : lum <= 0.17;
      for (const [name, c] of results) {
        const ctx = `${name} dark=${dark} gray=${pct}% Y=${lum.toFixed(4)}`;
        for (const ch of c) {
          expect(Number.isInteger(ch), `${ctx} channel ${ch} is an integer`).toBe(true);
          expect(ch >= 0 && ch <= 255, `${ctx} channel ${ch} in range`).toBe(true);
        }
        if (unreachable) expect(isBlackOrWhite(c), `${ctx} degrades to pure black or white`).toBe(true);
        if (reachable) expect(wcagRatio8(c, paintCss(bg)), `${ctx} still reaches 4.5`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});
