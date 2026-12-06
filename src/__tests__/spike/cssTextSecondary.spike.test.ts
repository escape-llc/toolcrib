// SPIKE (#1185): does a closed-form linear-light CSS formula reproduce the
// contrast guarantee of ensureRenderedWCAGContrast for textSecondary?
import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { generateHarmonyPalette } from '../../theme/harmonies';
import { hsvToCSS, type HSVColor } from '../../theme/hsv';
import { evalColor, paint8, wcagLuminance8, wcagRatio8 } from './cssEval';

const RATIO = 4.5;
// Margin over the exact boundary for 8-bit rounding, like LUMINANCE_SAFETY_MARGIN.
const TARGET_RATIO = 4.56;
const LUM = '(0.2126 * r + 0.7152 * g + 0.0722 * b)';

// Seed color at the base hue: hsl(var(--ai-hue-base) S% L%) from fixed HSV.
function seedCSS(s: number, v: number): string {
  const css = hsvToCSS({ h: 0, s, v }); // "hsl(0, S%, L%)"
  const m = /hsl\(0, (\d+)%, (\d+)%\)/.exec(css)!;
  return `hsl(var(--ai-hue-base) ${m[1]}% ${m[2]}%)`;
}

// Light mode: foreground must be darker than the container. k = min(1, T / Y).
function lightFormula(seed: string): string {
  const T = `clamp(0, (var(--ai-y-container) + 0.05) / ${TARGET_RATIO} - 0.05, 1)`;
  const k = `min(1, ${T} / max(${LUM}, 0.0001))`;
  return `color(from ${seed} srgb-linear calc(r * ${k}) calc(g * ${k}) calc(b * ${k}))`;
}

// Dark mode: foreground must be lighter. Scale up to the gamut edge, then mix to white.
function darkFormula(seed: string): string {
  const T = `clamp(0, ${TARGET_RATIO} * (var(--ai-y-container) + 0.05) - 0.05, 1)`;
  const k = `min(max(1, ${T} / max(${LUM}, 0.0001)), 1 / max(r, g, b, 0.0001))`;
  const scaled = `color(from ${seed} srgb-linear calc(r * ${k}) calc(g * ${k}) calc(b * ${k}))`;
  const t = `max(0, (${T} - ${LUM}) / max(1 - ${LUM}, 0.0001))`;
  return `color(from ${scaled} srgb-linear calc(r + (1 - r) * ${t}) calc(g + (1 - g) * ${t}) calc(b + (1 - b) * ${t}))`;
}

function check(base: HSVColor, isDark: boolean) {
  const p = generateHarmonyPalette({
    baseColor: base, harmonyMode: 'analogous', hueSpread: 30, darkenLightenFactor: 1,
    saturationFactor: 1, paddingMode: 'normal', cornerRadiusMode: 'rounded', isDarkMode: isDark,
  });
  // Container as rendered (what the browser paints), from the same CSS the engine emits.
  const contCss = hsvToCSS(p.bgContainer);
  const m = /hsl\((\d+), (\d+)%, (\d+)%\)/.exec(contCss)!;
  const cont = paint8(evalColor(`hsl(${m[1]} ${m[2]}% ${m[3]}%)`));
  const yContainer = wcagLuminance8(cont);
  const hue = Math.round(p.base.h);
  const seed = isDark ? seedCSS(10, 72) : seedCSS(15, 45);
  const css = isDark ? darkFormula(seed) : lightFormula(seed);
  const fg = paint8(evalColor(css, { '--ai-hue-base': String(hue), '--ai-y-container': String(yContainer) }));
  return { ratio: wcagRatio8(fg, cont), fg, cont };
}

describe('SPIKE textSecondary closed form', () => {
  for (const isDark of [false, true]) {
    it(`meets 4.5:1 as rendered, ${isDark ? 'dark' : 'light'}`, () => {
      let worst = Infinity;
      let fails = 0;
      fc.assert(
        fc.property(
          fc.record({ h: fc.integer({ min: 0, max: 359 }), s: fc.integer({ min: 0, max: 100 }), v: fc.integer({ min: 0, max: 100 }) }),
          (base) => {
            const { ratio } = check(base, isDark);
            worst = Math.min(worst, ratio);
            if (ratio < RATIO) fails++;
            return true;
          },
        ),
        { numRuns: 3000 },
      );
      console.log(`[spike] ${isDark ? 'dark' : 'light'} worst ratio ${worst.toFixed(4)}, runs under 4.5: ${fails}`);
      expect(worst).toBeGreaterThanOrEqual(RATIO);
    });
  }
});

describe('SPIKE stress: arbitrary seed and background, both directions', () => {
  for (const isDark of [false, true]) {
    it(`reaches the ratio whenever it is reachable (${isDark ? 'lighten' : 'darken'})`, () => {
      let worst = Infinity;
      let n = 0;
      fc.assert(
        fc.property(
          fc.record({ h: fc.integer({ min: 0, max: 359 }), s: fc.integer({ min: 0, max: 100 }), l: fc.integer({ min: 0, max: 100 }), g: fc.integer({ min: 0, max: 255 }) }),
          ({ h, s, l, g }) => {
            const cont: [number, number, number] = [g, g, g];
            const y = wcagLuminance8(cont);
            // reachable only if the target luminance fits in [0, 1]
            if (isDark ? TARGET_RATIO * (y + 0.05) - 0.05 > 1 : (y + 0.05) / TARGET_RATIO - 0.05 < 0) return true;
            const seed = `hsl(${h} ${s}% ${l}%)`;
            const css = isDark ? darkFormula(seed) : lightFormula(seed);
            const fg = paint8(evalColor(css, { '--ai-y-container': String(y) }));
            const ratio = wcagRatio8(fg, cont);
            // in the darken direction a seed already past the bound is kept; skip nothing, it still must pass
            worst = Math.min(worst, ratio); n++;
            return true;
          },
        ),
        { numRuns: 20000 },
      );
      console.log(`[spike] stress ${isDark ? 'dark' : 'light'}: ${n} reachable cases, worst ratio ${worst.toFixed(4)}`);
      expect(worst).toBeGreaterThanOrEqual(RATIO);
    });
  }
});

describe('SPIKE clamp: unreachable backgrounds degrade to pure black/white, never NaN', () => {
  for (const isDark of [false, true]) {
    it(`${isDark ? 'dark' : 'light'}`, () => {
      fc.assert(
        fc.property(
          fc.record({ h: fc.integer({ min: 0, max: 359 }), s: fc.integer({ min: 0, max: 100 }), l: fc.integer({ min: 0, max: 100 }), g: fc.integer({ min: 0, max: 255 }) }),
          ({ h, s, l, g }) => {
            const y = wcagLuminance8([g, g, g]);
            const unreachable = isDark ? TARGET_RATIO * (y + 0.05) - 0.05 > 1 : (y + 0.05) / TARGET_RATIO - 0.05 < 0;
            if (!unreachable) return true;
            const seed = `hsl(${h} ${s}% ${l}%)`;
            const fg = paint8(evalColor(isDark ? darkFormula(seed) : lightFormula(seed), { '--ai-y-container': String(y) }));
            const want = isDark ? 255 : 0;
            return fg.every((c) => !Number.isNaN(c) && Math.abs(c - want) <= 1);
          },
        ),
        { numRuns: 5000 },
      );
    });
  }
});
