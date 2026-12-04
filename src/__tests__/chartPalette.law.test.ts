import { describe, it, expect } from 'vitest';
import { generateHarmonyPalette, paletteToCSSVariables, type HarmonyMode } from '../theme/harmonies';
import { defaultParameters } from '../theme/serverThemeCSS';

// LAWS.md T22 (issue #1099): the 8 chart series colors (--ai-chart-series-1..8)
// are in fixed order, 8 distinct values per mode, every ADJACENT pair is
// OKLab dE*100 >= 15 for normal vision and >= 8 under protanopia and
// deuteranopia simulation, in light and dark, and independent of the theme's
// base color / harmonyMode. Tritanopia is computed and reported, not gated.
//
// Oracles, all written here from published sources (no validator script copied):
// - sRGB <-> linear: IEC 61966-2-1 transfer function.
// - OKLab: Bjorn Ottosson, "A perceptual color space for image processing" (2020).
// - CVD: Machado, Oliveira & Fernandes, "A Physiologically-based Model for
//   Simulation of Color Vision Deficiency", IEEE TVCG 15(6), 2009, Table 1,
//   severity 1.0, applied to LINEAR sRGB and clamped to [0,1].
// - dE = Euclidean distance in OKLab * 100.
// Deterministic: a fixed set of themes, no randomness.

type V3 = [number, number, number];
type M3 = [V3, V3, V3];

const mul = (m: M3, v: V3): V3 => [
  m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2],
  m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2],
  m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2],
];

const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));

function hexToLinear(hex: string): V3 {
  const m = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) throw new Error(`expected #rrggbb, got "${hex}"`);
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((x) => toLinear(x / 255)) as V3;
}

const M1: M3 = [
  [0.4122214708, 0.5363325363, 0.0514459929],
  [0.2119034982, 0.6806995451, 0.1073969566],
  [0.0883024619, 0.2817188376, 0.6299787005],
];
const M2: M3 = [
  [0.2104542553, 0.7936177850, -0.0040720468],
  [1.9779984951, -2.4285922050, 0.4505937099],
  [0.0259040371, 0.7827717662, -0.8086757660],
];

function linearToOklab(rgb: V3): V3 {
  const lms = mul(M1, rgb).map(Math.cbrt) as V3;
  return mul(M2, lms);
}

// Machado 2009, Table 1, severity 1.0.
const PROTAN: M3 = [
  [0.152286, 1.052583, -0.204868],
  [0.114503, 0.786281, 0.099216],
  [-0.003882, -0.048116, 1.051998],
];
const DEUTAN: M3 = [
  [0.367322, 0.860646, -0.227968],
  [0.280085, 0.672501, 0.047413],
  [-0.01182, 0.04294, 0.968881],
];
const TRITAN: M3 = [
  [1.255528, -0.076749, -0.178779],
  [-0.078411, 0.930809, 0.147602],
  [0.004733, 0.691367, 0.3039],
];

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const simulate = (m: M3, hex: string): V3 => mul(m, hexToLinear(hex)).map(clamp01) as V3;

const deltaE = (a: V3, b: V3) => 100 * Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

type Vision = 'normal' | 'protan' | 'deutan' | 'tritan';
const MATRIX: Record<Exclude<Vision, 'normal'>, M3> = { protan: PROTAN, deutan: DEUTAN, tritan: TRITAN };

function lab(hex: string, vision: Vision): V3 {
  return linearToOklab(vision === 'normal' ? hexToLinear(hex) : simulate(MATRIX[vision], hex));
}

function worstAdjacent(colors: string[], vision: Vision) {
  let worst = Infinity;
  let at = '';
  for (let i = 0; i < colors.length - 1; i++) {
    const d = deltaE(lab(colors[i], vision), lab(colors[i + 1], vision));
    if (d < worst) {
      worst = d;
      at = `slots ${i + 1}-${i + 2} (${colors[i]} vs ${colors[i + 1]})`;
    }
  }
  return { worst, at };
}

function seriesFor(mode: 'light' | 'dark', harmonyMode: HarmonyMode = 'analogous', baseColor = defaultParameters.baseColor): string[] {
  const isDarkMode = mode === 'dark';
  const palette = generateHarmonyPalette({ ...defaultParameters, baseColor, harmonyMode, isDarkMode });
  const vars = paletteToCSSVariables(palette, 'normal', 'rounded', 'normal', isDarkMode);
  return [1, 2, 3, 4, 5, 6, 7, 8].map((i) => {
    const v = vars[`--ai-chart-series-${i}`];
    if (!v) throw new Error(`--ai-chart-series-${i} missing for ${mode}`);
    return v;
  });
}

describe('LAWS.md T22: oracle self-tests', () => {
  it('sRGB transfer function matches IEC 61966-2-1 anchors', () => {
    expect(toLinear(0)).toBe(0);
    expect(toLinear(1)).toBeCloseTo(1, 12);
    expect(toLinear(0.04045)).toBeCloseTo(0.04045 / 12.92, 12);
    expect(toLinear(0.5)).toBeCloseTo(0.2140411, 6);
  });
  it('OKLab reference values from Ottosson 2020', () => {
    const white = linearToOklab(hexToLinear('#ffffff'));
    expect(white[0]).toBeCloseTo(1, 4);
    expect(white[1]).toBeCloseTo(0, 4);
    expect(white[2]).toBeCloseTo(0, 4);
    const red = linearToOklab(hexToLinear('#ff0000'));
    expect(red[0]).toBeCloseTo(0.62796, 4);
    expect(red[1]).toBeCloseTo(0.22486, 4);
    expect(red[2]).toBeCloseTo(0.12585, 4);
  });
  it('Machado matrices preserve white (row sums ~ 1)', () => {
    for (const m of [PROTAN, DEUTAN, TRITAN]) {
      for (const row of m) expect(row[0] + row[1] + row[2]).toBeCloseTo(1, 3);
    }
  });
});

describe.each(['light', 'dark'] as const)('LAWS.md T22: chart series palette, %s mode', (mode) => {
  const series = seriesFor(mode);

  it('has 8 distinct values in slot order', () => {
    expect(series).toHaveLength(8);
    expect(new Set(series.map((c) => c.toLowerCase())).size).toBe(8);
  });

  it('adjacent pairs are dE*100 >= 15 for normal vision', () => {
    const { worst, at } = worstAdjacent(series, 'normal');
    console.info(`[T22 ${mode}] worst normal adjacent dE = ${worst.toFixed(2)} at ${at}`);
    expect(worst, `worst adjacent at ${at}`).toBeGreaterThanOrEqual(15);
  });

  it.each(['protan', 'deutan'] as const)('adjacent pairs are dE*100 >= 8 under %s simulation', (vision) => {
    const { worst, at } = worstAdjacent(series, vision);
    console.info(`[T22 ${mode}] worst ${vision} adjacent dE = ${worst.toFixed(2)} at ${at}`);
    expect(worst, `worst adjacent at ${at}`).toBeGreaterThanOrEqual(8);
  });

  it('reports (does not gate) the worst tritanopia adjacent dE', () => {
    const { worst, at } = worstAdjacent(series, 'tritan');
    console.info(`[T22 ${mode}] worst tritan adjacent dE = ${worst.toFixed(2)} at ${at} (reported, not asserted)`);
    expect(Number.isFinite(worst)).toBe(true);
  });

  it('is independent of base color and harmonyMode', () => {
    const modes: HarmonyMode[] = ['monochromatic', 'analogous', 'split-complementary', 'triadic', 'tetradic'];
    const bases = [
      { h: 0, s: 100, v: 100 },
      { h: 120, s: 40, v: 60 },
      { h: 217, s: 85, v: 90 },
      { h: 300, s: 25, v: 35 },
    ];
    for (const m of modes) {
      for (const b of bases) expect(seriesFor(mode, m, b), `${m} ${JSON.stringify(b)}`).toEqual(series);
    }
  });
});
