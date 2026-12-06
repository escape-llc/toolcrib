// SPIKE (#1185): subtheme main / onMain / text and the leaf colors as CSS.
// The seeds below mirror generateMonochromaticSubTheme's raw colors; production
// would emit the seeds from the generator itself. This checks only the contrast
// solves and the leaf substitution, in standard (non-CVD) harmony mode.
import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { generateHarmonyPalette } from '../../theme/harmonies';
import { hsvToCSS, type HSVColor } from '../../theme/hsv';
import { solve, onColor } from './formulas';
import { evalColor, paint8, wcagLuminance8, wcagRatio8 } from './cssEval';

const hslLit = (c: HSVColor) => {
  const m = /hsl\((\d+), (\d+)%, (\d+)%\)/.exec(hsvToCSS(c))!;
  return `hsl(${m[1]} ${m[2]}% ${m[3]}%)`;
};
const render = (c: HSVColor) => paint8(evalColor(hslLit(c)));

describe('SPIKE subtheme closed form', () => {
  for (const dark of [false, true]) {
    it(`main >=3:1 vs surface, onMain >=4.5:1 on main, text >=4.5:1 on bg (${dark ? 'dark' : 'light'})`, () => {
      const worst = { main: Infinity, on: Infinity, text: Infinity };
      fc.assert(
        fc.property(
          fc.record({ h: fc.integer({ min: 0, max: 359 }), s: fc.integer({ min: 0, max: 100 }), v: fc.integer({ min: 0, max: 100 }) }),
          (base) => {
            const p = generateHarmonyPalette({
              baseColor: base, harmonyMode: 'analogous', hueSpread: 30, darkenLightenFactor: 1,
              saturationFactor: 1, paddingMode: 'normal', cornerRadiusMode: 'rounded', isDarkMode: dark,
            });
            const surface = render(p.bgSurface);
            const yS = String(wcagLuminance8(surface));
            const carriedS = Math.max(50, Math.min(95, p.base.s));
            const carriedV = dark ? Math.max(75, p.base.v) : Math.max(45, Math.min(75, p.base.v));
            for (const name of ['error', 'success', 'warning', 'info'] as const) {
              const sub = p.subThemes[name];
              const hue = Math.round(sub.main.h);
              const mainCss = solve(dark, hslLit({ h: hue, s: carriedS, v: carriedV }), yS, 3.05);
              const main = paint8(evalColor(mainCss));
              worst.main = Math.min(worst.main, wcagRatio8(main, surface));
              const on = paint8(evalColor(onColor(mainCss)));
              worst.on = Math.min(worst.on, wcagRatio8(on, main));
              const bg = render(sub.bg);
              const rawText: HSVColor = dark
                ? { h: hue, s: Math.max(10, carriedS * 0.3), v: 95 }
                : { h: hue, s: Math.min(100, carriedS * 1.25), v: 25 };
              const text = paint8(evalColor(solve(dark, hslLit(rawText), String(wcagLuminance8(bg)), 4.56)));
              worst.text = Math.min(worst.text, wcagRatio8(text, bg));
            }
            return true;
          },
        ),
        { numRuns: 1500 },
      );
      console.log(`[spike] subtheme ${dark ? 'dark' : 'light'} worst: main ${worst.main.toFixed(3)}, onMain ${worst.on.toFixed(3)}, text ${worst.text.toFixed(3)}`);
      expect(worst.main).toBeGreaterThanOrEqual(3.0);
      expect(worst.on).toBeGreaterThanOrEqual(4.5);
      expect(worst.text).toBeGreaterThanOrEqual(4.5);
    });
  }
});

describe('SPIKE leaf colors: only the hue is a variable', () => {
  it('hsl(var(--ai-hue-base) S% L%) paints exactly what hsvToCSS paints', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 359 }), fc.integer({ min: 0, max: 100 }), fc.integer({ min: 0, max: 100 }), fc.integer({ min: 0, max: 100 }), (h, s, v, hh) => {
        const c: HSVColor = { h, s, v };
        const m = /hsl\((\d+), (\d+)%, (\d+)%\)/.exec(hsvToCSS(c))!;
        const viaVar = paint8(evalColor(`hsl(var(--ai-hue-base) ${m[2]}% ${m[3]}%)`, { '--ai-hue-base': String(h) }));
        void hh;
        return JSON.stringify(viaVar) === JSON.stringify(render(c));
      }),
      { numRuns: 5000 },
    );
  });
  it('a gray base (powerless hue) still works because the hue is a number, not a relative color', () => {
    expect(paint8(evalColor('hsl(var(--ai-hue-base) 0% 50%)', { '--ai-hue-base': '0' }))).toEqual(render({ h: 0, s: 0, v: 50 }));
  });
});
