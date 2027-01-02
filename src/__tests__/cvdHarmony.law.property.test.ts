import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { generateHarmonyPalette, paletteToCSSVariables, type HarmonyMode } from '../theme/harmonies';
import type { HSVColor } from '../theme/hsv';
import { defaultParameters } from '../theme/serverThemeCSS';
import { mixedDouble } from './testUtils/hsvArb';
import {
  PROTAN, DEUTAN, TRITAN, cssToRgb8, labOf, deltaE100, contrast, toLinear, type V3, type Vision,
} from './testUtils/cvdOracle';
import { PRE_CHANGE_SNAPSHOT } from './testUtils/harmonyPreChangeSnapshot';
import { paintCss } from './testUtils/cssEval';

// LAWS.md T38 (issue #1130): color-blind harmony modes.
//
// For each CVD harmony mode ('protan-safe', 'deutan-safe', 'tritan-safe'), light
// and dark, across generated base colors:
//  (1) under that mode's own Machado-2009 simulation, every pair among the
//      subtheme `main` colors (every key of palette.subThemes) and the four role
//      colors (primary, secondary, accent, quaternary) is OKLab dE*100 >= 8;
//  (2) every subtheme's text is >= 4.5:1 on its bg, bgSurface and bgContainer,
//      `main` is >= 3:1 on bgSurface, `onMain` is >= 4.5:1 on `main`, as rendered;
//  (3) the five original modes are unchanged (pinned literals, recorded pre-change);
//  (4) an unknown mode still falls back to defaultParameters.harmonyMode;
//  (5) the law iterates palette.subThemes, not a hand list.
//
// Oracles (all in testUtils/cvdOracle.ts, written from the sources, not from
// src/theme): IEC 61966-2-1 sRGB, Ottosson 2020 OKLab, Machado/Oliveira/Fernandes
// 2009 Table 1 (severity 1.0) CVD matrices, CSS Color 4 hsl() -> 8-bit RGB,
// WCAG 2.1 SC 1.4.3 / 1.4.11 contrast. The colors are read from the rendered CSS
// custom properties (paletteToCSSVariables), i.e. what the browser paints.
//
// The CVD mode names are the proposal's names; they do not exist until #1130 is
// implemented, so the cast below makes these fail at run time (expected red).

fc.configureGlobal({ seed: 20261204, numRuns: 300 });

const CVD_MODES = [
  ['protan-safe', 'protan'],
  ['deutan-safe', 'deutan'],
  ['tritan-safe', 'tritan'],
] as const;
const ORIGINAL_MODES: HarmonyMode[] = ['monochromatic', 'analogous', 'split-complementary', 'triadic', 'tetradic'];
const ROLES = ['primary', 'secondary', 'accent', 'quaternary'] as const;
const MIN_DE = 8;

// Realistic base-color domain, the same one the other palette laws use
// (subthemeContrast / renderedContrast: s in 20..100, v in 30..100), plus the
// four corners as explicit examples. See the report: whether dE >= 8 is reachable
// over this whole domain by hue alone is the owner's open risk. Narrow ONLY on a ruling.
const base: fc.Arbitrary<HSVColor> = fc.oneof(
  { arbitrary: fc.record({ h: mixedDouble(0, 360), s: mixedDouble(20, 100), v: mixedDouble(30, 100) }), weight: 9 },
  {
    arbitrary: fc.record({ h: fc.constantFrom(0, 60, 120, 180, 240, 300, 359.999), s: fc.constantFrom(20, 100), v: fc.constantFrom(30, 100) }),
    weight: 1,
  }
);

function render(baseColor: HSVColor, harmonyMode: HarmonyMode, isDarkMode: boolean) {
  const palette = generateHarmonyPalette({ ...defaultParameters, baseColor, harmonyMode, isDarkMode });
  const vars = paletteToCSSVariables(palette, 'md', 'md', 'md', isDarkMode);
  const get = (k: string): string => {
    const v = vars[k];
    if (!v) throw new Error(`css variable ${k} missing`);
    return v;
  };
  const paint = (k: string): V3 => paintCss(get(k), vars);
  return { palette, vars, get, paint };
}

/** Worst pairwise dE*100 among named colors under a vision; returns the pair names. */
function worstPair(named: Array<[string, string]>, vision: Vision) {
  const labs = named.map(([n, c]) => [n, c, labOf(cssToRgb8(c), vision)] as const);
  let worst = Infinity;
  let at = '';
  for (let i = 0; i < labs.length; i++) {
    for (let j = i + 1; j < labs.length; j++) {
      const d = deltaE100(labs[i][2], labs[j][2]);
      if (d < worst) {
        worst = d;
        at = `${labs[i][0]} ${labs[i][1]} vs ${labs[j][0]} ${labs[j][1]}`;
      }
    }
  }
  return { worst, at };
}

function namedColors(mode: HarmonyMode, b: HSVColor, dark: boolean): Array<[string, string]> {
  const { palette, get } = render(b, mode, dark);
  return [
    ...Object.keys(palette.subThemes).map((n): [string, string] => [`subtheme ${n}`, get(`--ai-color-${n}`)]),
    ...ROLES.map((r): [string, string] => [`role ${r}`, get(`--ai-color-${r}`)]),
  ];
}

describe('LAWS.md T38: oracle self-tests (the oracle can fail)', () => {
  it('sRGB transfer and Machado protan matrix on pure red', () => {
    expect(toLinear(1)).toBeCloseTo(1, 12);
    // Linear red (1,0,0) through Machado protan = first column, negative clamped to 0.
    const lab = labOf([255, 0, 0] as V3, 'protan');
    const direct = labOf([0, 0, 0] as V3, 'normal');
    expect(PROTAN[0][0]).toBeCloseTo(0.152286, 6);
    expect(lab[0]).toBeGreaterThan(direct[0]); // still lighter than black
  });
  it('identical colors are 0 apart; red vs green is far apart for normal vision', () => {
    expect(worstPair([['a', 'hsl(10, 50%, 50%)'], ['b', 'hsl(10, 50%, 50%)']], 'normal').worst).toBe(0);
    expect(worstPair([['r', 'hsl(0, 100%, 50%)'], ['g', 'hsl(120, 100%, 40%)']], 'normal').worst).toBeGreaterThan(30);
  });
  it('the bar can be violated: a red vs olive/green pair exists that is clearly different to normal vision but < 8 under protan and under deutan', () => {
    // Red-green confusion is the defining property of protan/deutan simulation.
    const red = 'hsl(0, 100%, 40%)';
    for (const v of ['protan', 'deutan'] as const) {
      let found = false;
      for (let h = 40; h <= 140 && !found; h += 2) {
        for (let l = 15; l <= 60 && !found; l += 1) {
          const c = `hsl(${h}, 100%, ${l}%)`;
          const normal = worstPair([['r', red], ['g', c]], 'normal').worst;
          const sim = worstPair([['r', red], ['g', c]], v).worst;
          if (normal > 25 && sim < MIN_DE) found = true;
        }
      }
      expect(found, v).toBe(true);
    }
  });
  it('WCAG contrast: black on white is 21:1, same color is 1:1', () => {
    expect(contrast([0, 0, 0], [255, 255, 255])).toBeCloseTo(21, 10);
    expect(contrast([12, 34, 56], [12, 34, 56])).toBe(1);
  });
  it('matrices exist for all three deficiencies', () => {
    expect([PROTAN, DEUTAN, TRITAN]).toHaveLength(3);
  });
});

describe.each(CVD_MODES)('LAWS.md T38: %s harmony mode', (mode, vision) => {
  describe.each([false, true])('isDarkMode=%s', (dark) => {
    it(`all subtheme mains and the four roles are pairwise dE*100 >= ${MIN_DE} under ${vision} simulation`, async () => {
      await fc.assert(
        fc.property(base, (b) => {
          const { worst, at } = worstPair(namedColors(mode as HarmonyMode, b, dark), vision);
          if (worst < MIN_DE) {
            throw new Error(`${mode} dark=${dark} base=${JSON.stringify(b)}: worst ${vision} dE*100 = ${worst.toFixed(2)} < ${MIN_DE} at ${at}`);
          }
        })
      );
    });

    it('every subtheme meets the rendered WCAG gates (text 4.5, main 3, onMain 4.5)', async () => {
      await fc.assert(
        fc.property(base, (b) => {
          const { palette, paint } = render(b, mode as HarmonyMode, dark);
          const names = Object.keys(palette.subThemes);
          expect(names.length).toBeGreaterThanOrEqual(4);
          // Surfaces, text and onMain are derived in CSS now (#1185): evaluate the emitted
          // expressions and measure the 8-bit paint.
          const surface = paint('--ai-color-surface');
          const container = paint('--ai-color-surface-container');
          for (const n of names) {
            const main = paint(`--ai-color-${n}`);
            const text = paint(`--ai-color-${n}-text`);
            const bg = paint(`--ai-color-${n}-bg`);
            const onMain = paint(`--ai-color-on-${n}`);
            const ctx = `${mode} dark=${dark} base=${JSON.stringify(b)} ${n}`;
            expect(contrast(main, surface), `${ctx} main on bgSurface`).toBeGreaterThanOrEqual(3);
            expect(contrast(onMain, main), `${ctx} onMain on main`).toBeGreaterThanOrEqual(4.5);
            for (const [label, s] of [['bg', bg], ['bgSurface', surface], ['bgContainer', container]] as const) {
              expect(contrast(text, s), `${ctx} text on ${label}`).toBeGreaterThanOrEqual(4.5);
            }
          }
        })
      );
    });
  });
});

describe('LAWS.md T38: the law iterates palette.subThemes, not a hand list', () => {
  it('every key of palette.subThemes has a rendered main/bg/text/on-main variable, and there are at least the four known', () => {
    for (const mode of [...ORIGINAL_MODES, ...CVD_MODES.map((m) => m[0] as HarmonyMode)]) {
      const { palette, vars } = render(defaultParameters.baseColor, mode, false);
      const names = Object.keys(palette.subThemes);
      for (const known of ['error', 'success', 'warning', 'info']) expect(names, mode).toContain(known);
      for (const n of names) {
        for (const name of [`--ai-color-${n}`, `--ai-color-${n}-bg`, `--ai-color-${n}-text`, `--ai-color-on-${n}`]) expect(vars[name], `${mode} ${name}`).toBeTruthy();
      }
    }
  });
});

describe('LAWS.md T38: the five original harmony modes are unchanged (pinned pre-change literals)', () => {
  const entries = Object.entries(PRE_CHANGE_SNAPSHOT);
  it('has the expected number of pins (3 bases x 5 modes x 2 schemes)', () => {
    expect(entries).toHaveLength(30);
  });
  it.each(entries)('%s', (key, expected) => {
    const m = /^(\d+)\/(\d+)\/(\d+) (\S+) (light|dark)$/.exec(key);
    if (!m) throw new Error(`bad snapshot key ${key}`);
    const dark = m[5] === 'dark';
    const { get } = render({ h: +m[1], s: +m[2], v: +m[3] }, m[4] as HarmonyMode, dark);
    const actual: string[] = ROLES.map((r) => get(`--ai-color-${r}`));
    for (const n of ['error', 'success', 'warning', 'info']) {
      for (const k of ['', '-bg', '-border']) actual.push(get(`--ai-color-${n}${k}`));
    }
    // The pins were recorded with `-text` and `-on-main` too; those two are derived in CSS
    // now (#1185) and are covered by derivedContrast.property.test.ts, so compare the
    // literals that still exist: roles, then each subtheme's main | bg | border.
    const pins = expected.split(' | ');
    const kept = [0, 1, 2, 3];
    for (let i = 0; i < 4; i++) kept.push(4 + 5 * i, 5 + 5 * i, 6 + 5 * i);
    expect(actual.join(' | ')).toBe(kept.map((i) => pins[i]).join(' | '));
  });
});

describe('LAWS.md T38: unknown mode still falls back to defaultParameters.harmonyMode', () => {
  it.each(['not-a-mode', '', 'toString', '__proto__', 'PROTAN-SAFE'])('%j', (bogus) => {
    for (const dark of [false, true]) {
      const expected = generateHarmonyPalette({ ...defaultParameters, harmonyMode: defaultParameters.harmonyMode, isDarkMode: dark });
      const got = generateHarmonyPalette({ ...defaultParameters, harmonyMode: bogus as unknown as HarmonyMode, isDarkMode: dark });
      expect(got).toEqual(expected);
    }
  });
});
