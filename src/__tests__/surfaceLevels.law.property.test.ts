/**
 * Issue #1253 (part 1 of #1252): the surface level color tokens, as emitted by `computeServerThemeCSS`.
 *
 * LAWS.md:
 *  - T47 readability: both texts are >= 4.5:1 on their own level (WCAG 2.x SC 1.4.3), every base hue,
 *    both modes, every surface contrast.
 *  - T48 order: levels get strictly darker with depth in light mode, strictly lighter in dark mode
 *    (owner ruling).
 *  - T49 distinct: adjacent levels differ by OKLab dE x100 >= 1.5 (sm), 2.5 (md), 4 (lg) (floors
 *    unsourced, per the contract).
 *
 * Oracles: the contract's table and tones, converted and measured by `testUtils/surfaceLevels.ts`
 * (HSV->HSL->8-bit, WCAG luminance, OKLab written from their definitions). The emitted expressions
 * (including the CSS contrast solves) are resolved by the test-only evaluator `testUtils/cssEval.ts`.
 * The pre-change fixture was recorded before any source change.
 */
import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { computeServerThemeCSS } from '../theme/serverThemeCSS';
import { defaultParameters } from '../theme/defaultParameters';
import type { HarmonyMode, ThemeParameters } from '../theme/harmonies';
import { STEP_KITS } from '../theme/scale';
import { paintCss, wcagLuminance8, type RGB8 } from './testUtils/cssEval';
import {
  BACKGROUNDS, CONTRASTS, LEVELS, MODES, MUTED_TONE, PRIMARY_TONE, SURFACE_NAMES,
  deltaOK100, need, paintHSV, parseRootVars, pickSurface, ratio, type Contrast, type Mode,
} from './testUtils/surfaceLevels';
import { PRE_SURFACE_DEFAULT, PRE_SURFACE_VARIANTS } from './testUtils/surfacePreChangeSnapshot';
import manifest from '../../ai-docs/component-manifest.json';

type Input = Record<string, unknown>;
const server = (p: Input) => parseRootVars(computeServerThemeCSS(p as never).rootVariablesCSS);

interface Level { bg: RGB8; text: RGB8; muted: RGB8 }
interface Rendered { ctx: string; hue: number; vars: Record<string, string>; levels: Level[] }

function render(h: number, mode: Mode, contrast: Contrast): Rendered {
  const vars = server({ baseColor: { ...defaultParameters.baseColor, h }, isDarkMode: mode === 'dark', surfaceContrast: contrast });
  const paint = (n: string) => paintCss(need(vars, n), vars);
  const levels = LEVELS.map((n) => ({
    bg: paint(`--ai-surface-${n}`),
    text: paint(`--ai-surface-${n}-text`),
    muted: paint(`--ai-surface-${n}-text-muted`),
  }));
  return { ctx: `h=${h} ${mode} ${contrast}`, hue: Number(need(vars, '--ai-hue-base')), vars, levels };
}

const cache = new Map<string, Rendered[]>();
/** Every integer hue for one mode and contrast, computed once. */
function allHues(mode: Mode, contrast: Contrast): Rendered[] {
  const key = `${mode}/${contrast}`;
  let hit = cache.get(key);
  if (!hit) {
    hit = Array.from({ length: 360 }, (_, h) => render(h, mode, contrast));
    cache.set(key, hit);
  }
  return hit;
}

const TABLE = CONTRASTS.flatMap((c) => MODES.map((m) => [c, m] as const));

describe.each(TABLE)('surface backgrounds are the contract table: %s %s', (contrast, mode) => {
  it('every integer hue paints HSV (S, V) at the base hue for levels 0-3', () => {
    const bad: string[] = [];
    for (const r of allHues(mode, contrast)) {
      LEVELS.forEach((n) => {
        const want = paintHSV(r.hue, BACKGROUNDS[contrast][mode][n]);
        if (String(r.levels[n].bg) !== String(want)) bad.push(`${r.ctx} level ${n}: got ${r.levels[n].bg}, want ${want}`);
      });
    }
    expect(bad.slice(0, 5), `${bad.length} wrong backgrounds`).toEqual([]);
  });

  it('the hue is carried by --ai-hue-base, like the other neutral tones', () => {
    const { vars, hue } = render(123, mode, contrast);
    expect(hue).toBe(123);
    for (const n of LEVELS) expect(need(vars, `--ai-surface-${n}`)).toContain('var(--ai-hue-base)');
  });
});

describe.each(TABLE)('T47 readability: %s %s', (contrast, mode) => {
  it('T47: both texts are >= 4.5:1 on their own level for every integer hue', () => {
    const bad: string[] = [];
    for (const r of allHues(mode, contrast)) {
      r.levels.forEach((l, n) => {
        for (const [what, c] of [['text', l.text], ['muted', l.muted]] as const) {
          const q = ratio(c, l.bg);
          if (!(q >= 4.5)) bad.push(`${r.ctx} level ${n} ${what}: ${q.toFixed(3)}`);
        }
      });
    }
    expect(bad.slice(0, 5), `${bad.length} unreadable pairs`).toEqual([]);
  });

  // Contract "Text": the starting tone is used unchanged when it already meets the solver's target
  // (4.56) on THIS level; otherwise it is solved against THIS level (not the page, not another level).
  // 8-bit rounding makes the boundary fuzzy, so [4.52, 4.62] may go either way.
  it.each([
    ['text', PRIMARY_TONE],
    ['muted', MUTED_TONE],
  ] as const)('%s starts from its tone and is solved against its own level only when needed', (what, tones) => {
    const bad: string[] = [];
    for (const r of allHues(mode, contrast)) {
      r.levels.forEach((l, n) => {
        const start = paintHSV(r.hue, tones[mode]);
        const startRatio = ratio(start, paintHSV(r.hue, BACKGROUNDS[contrast][mode][n]));
        const got = l[what];
        const gotRatio = ratio(got, l.bg);
        if (startRatio >= 4.62) {
          if (String(got) !== String(start)) bad.push(`${r.ctx} L${n}: tone ${start} meets ${startRatio.toFixed(2)} but got ${got}`);
        } else if (startRatio >= 4.52) {
          if (got.some((x, i) => Math.abs(x - start[i]) > 1)) bad.push(`${r.ctx} L${n}: borderline tone ${start}, got ${got}`);
        } else {
          if (!(gotRatio >= 4.5 && gotRatio <= 4.7)) bad.push(`${r.ctx} L${n}: solved ratio ${gotRatio.toFixed(3)}, want about 4.56`);
          const ly = wcagLuminance8(got), sy = wcagLuminance8(start);
          if (!(mode === 'light' ? ly <= sy : ly >= sy)) bad.push(`${r.ctx} L${n}: solved away from the background in the wrong direction`);
        }
      });
    }
    expect(bad.slice(0, 5), `${bad.length} wrong text colors`).toEqual([]);
  });
});

describe.each(TABLE)('T48 order and T49 distinct: %s %s', (contrast, mode) => {
  it('T48: levels get strictly darker (light) / lighter (dark) with depth, every integer hue', () => {
    const bad: string[] = [];
    for (const r of allHues(mode, contrast)) {
      for (let n = 1; n < r.levels.length; n++) {
        const prev = wcagLuminance8(r.levels[n - 1].bg);
        const here = wcagLuminance8(r.levels[n].bg);
        if (!(mode === 'light' ? here < prev : here > prev)) bad.push(`${r.ctx} level ${n - 1}->${n}: ${prev} -> ${here}`);
      }
    }
    expect(bad.slice(0, 5)).toEqual([]);
  });

  it('T49: adjacent levels differ by at least the contrast floor in OKLab, every integer hue', () => {
    const floor = { sm: 1.5, md: 2.5, lg: 4 }[contrast];
    const bad: string[] = [];
    for (const r of allHues(mode, contrast)) {
      for (let n = 1; n < r.levels.length; n++) {
        const d = deltaOK100(r.levels[n - 1].bg, r.levels[n].bg);
        if (!(d >= floor)) bad.push(`${r.ctx} level ${n - 1}->${n}: ${d.toFixed(3)} < ${floor}`);
      }
    }
    expect(bad.slice(0, 5)).toEqual([]);
  });
});

// ---------- arbitrary parameters (the laws are "for every input", not only the default theme) ----------

const HARMONIES: Record<HarmonyMode, true> = {
  monochromatic: true, analogous: true, 'split-complementary': true, triadic: true, tetradic: true,
  'protan-safe': true, 'deutan-safe': true, 'tritan-safe': true,
};
const dbl = (min: number, max: number) => fc.double({ min, max, noNaN: true, noDefaultInfinity: true });
const anyInput = fc.record({
  baseColor: fc.record({ h: dbl(0, 359.99), s: dbl(0, 100), v: dbl(0, 100) }),
  harmonyMode: fc.constantFrom(...(Object.keys(HARMONIES) as HarmonyMode[])),
  hueSpread: dbl(0, 180),
  saturationFactor: dbl(0, 2),
  darkenLightenFactor: dbl(0.1, 3),
  isDarkMode: fc.boolean(),
  surfaceContrast: fc.constantFrom(...CONTRASTS),
});

describe('surface tokens under arbitrary theme parameters', () => {
  it('T47: backgrounds are the table at --ai-hue-base and both texts stay readable (seed 20261253)', () => {
    fc.assert(
      fc.property(anyInput, (p) => {
        const vars = server(p);
        const mode: Mode = p.isDarkMode ? 'dark' : 'light';
        const hue = Number(need(vars, '--ai-hue-base'));
        for (const n of LEVELS) {
          const bg = paintCss(need(vars, `--ai-surface-${n}`), vars);
          expect(bg).toEqual(paintHSV(hue, BACKGROUNDS[p.surfaceContrast][mode][n]));
          for (const suffix of ['text', 'text-muted']) {
            const c = paintCss(need(vars, `--ai-surface-${n}-${suffix}`), vars);
            expect(ratio(c, bg), `level ${n} ${suffix} ${JSON.stringify(p)}`).toBeGreaterThanOrEqual(4.5);
          }
        }
      }),
      { seed: 20261253, numRuns: 300 },
    );
  });

  // Owner ruling: surface tones do not follow --ai-scale or stepFactors (nor the other size inputs).
  it('do not change with scale, stepFactors, size modes or shadow, and never reference the scale', () => {
    for (const isDarkMode of [false, true]) {
      for (const surfaceContrast of CONTRASTS) {
        const reference = pickSurface(server({ isDarkMode, surfaceContrast }));
        const others: Input[] = [
          { scale: 0.5 }, { scale: 3 }, { stepFactors: STEP_KITS.min }, { stepFactors: STEP_KITS.max },
          { paddingMode: 'xl', marginMode: 'xs', cornerRadiusMode: 'none', shadowMode: 'lg' },
        ];
        for (const o of others) expect(pickSurface(server({ isDarkMode, surfaceContrast, ...o })), JSON.stringify(o)).toEqual(reference);
        for (const [name, value] of Object.entries(reference)) expect(value, name).not.toMatch(/--ai-scale|--ai-font-size/);
      }
    }
  });

  it('the base hue is the only baseColor input: saturation and value of the base do not move them', () => {
    const reference = pickSurface(server({ baseColor: { h: 40, s: 90, v: 90 } }));
    const other = pickSurface(server({ baseColor: { h: 40, s: 10, v: 35 } }));
    expect(other).toEqual(reference);
  });
});

// ---------- default and fallback (Z03: an unknown step resolves to md, taken from defaultParameters) ----------

const INVALID: unknown[] = [
  undefined, null, '', 'xs', 'xl', 'none', 'hairline', 'MD', 'Lg', ' lg', 'medium', 0, 1, 2, true, [], ['lg'], {},
  { base: 'lg' }, { base: 'sm', md: 'lg' }, 'constructor', 'toString', '__proto__', 'hasOwnProperty',
];

describe('surfaceContrast default and fallback', () => {
  it('defaultParameters.surfaceContrast is md', () => {
    expect((defaultParameters as ThemeParameters).surfaceContrast).toBe('md');
  });

  it.each([false, true])('a missing value behaves as md (isDarkMode=%s), and sm and lg do not', (isDarkMode) => {
    const missing = pickSurface(server({ isDarkMode }));
    expect(missing).toEqual(pickSurface(server({ isDarkMode, surfaceContrast: 'md' })));
    expect(pickSurface(server({ isDarkMode, surfaceContrast: 'sm' }))).not.toEqual(missing);
    expect(pickSurface(server({ isDarkMode, surfaceContrast: 'lg' }))).not.toEqual(missing);
  });

  it.each([false, true])('every invalid value behaves as the default (isDarkMode=%s)', (isDarkMode) => {
    const expected = pickSurface(server({ isDarkMode }));
    for (const bad of INVALID) {
      expect(pickSurface(server({ isDarkMode, surfaceContrast: bad })), `surfaceContrast=${JSON.stringify(bad) ?? 'undefined'}`).toEqual(expected);
    }
  });

  // The ruled fallback is `defaultParameters.surfaceContrast`, not the literal 'md'.
  it('the fallback follows defaultParameters.surfaceContrast', () => {
    const params = defaultParameters as ThemeParameters;
    const lg = pickSurface(server({ surfaceContrast: 'lg' }));
    const original = params.surfaceContrast;
    params.surfaceContrast = 'lg';
    try {
      expect(pickSurface(server({ surfaceContrast: 'bogus' }))).toEqual(lg);
      expect(pickSurface(server({ surfaceContrast: undefined }))).toEqual(lg);
      expect(pickSurface(server({}))).toEqual(lg);
    } finally {
      params.surfaceContrast = original;
    }
  });
});

// ---------- every pre-existing variable is unchanged ----------

describe('every pre-existing CSS variable keeps its value', () => {
  it.each(Object.keys(PRE_SURFACE_VARIANTS))('%s, for every surfaceContrast', (name) => {
    const { parameters, diff } = PRE_SURFACE_VARIANTS[name];
    const before = { ...PRE_SURFACE_DEFAULT, ...diff };
    expect(Object.keys(before).length).toBeGreaterThan(200);
    for (const surfaceContrast of [undefined, ...CONTRASTS]) {
      const now = server(surfaceContrast ? { ...parameters, surfaceContrast } : parameters);
      const changed = Object.keys(before).filter((k) => now[k] !== before[k]);
      expect(changed.map((k) => `${k}: ${before[k]} -> ${now[k]}`), `${name} ${surfaceContrast}`).toEqual([]);
    }
  });
});

// ---------- manifest scanner requirement ----------

describe('surface token names', () => {
  it('are all listed in the component manifest theme variables (static literals in source)', () => {
    const listed = (manifest as { themeSystem: { cssVariables: string[] } }).themeSystem.cssVariables;
    expect(listed.length).toBeGreaterThan(100);
    expect(SURFACE_NAMES.filter((n) => !listed.includes(n))).toEqual([]);
  });
});
