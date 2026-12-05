import { type HSVColor, hsvToCSS } from './hsv';

// Color-vision-deficiency simulation used by the 'protan-safe' / 'deutan-safe' /
// 'tritan-safe' harmony modes (LAWS.md T38, issue #1130) to keep the four roles
// distinguishable. Sources: Machado, Oliveira & Fernandes, "A Physiologically-
// based Model for Simulation of Color Vision Deficiency", IEEE TVCG 15(6), 2009,
// Table 1 (severity 1.0) applied to linear sRGB and clamped to [0, 1]; OKLab from
// Ottosson, "A perceptual color space for image processing" (2020).

export type CvdKind = 'protan' | 'deutan' | 'tritan';
type V3 = [number, number, number];
type M3 = [V3, V3, V3];

const MATRIX: Record<CvdKind, M3> = {
  protan: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  deutan: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
  tritan: [
    [1.255528, -0.076749, -0.178779],
    [-0.078411, 0.930809, 0.147602],
    [0.004733, 0.691367, 0.3039],
  ],
};

const mul = (m: M3, v: V3): V3 => [
  m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2],
  m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2],
  m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2],
];

const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/**
 * 8-bit sRGB of an HSV color as the browser paints `hsvToCSS(hsv)`: the CSS
 * string itself is parsed (CSS Color 4 hsl() to sRGB), so the result is exactly
 * what is painted, including the rounding hsvToCSS applies.
 */
function renderedRgb8(hsv: HSVColor): V3 {
  const m = /^hsl\(\s*(-?[\d.]+)\s*,\s*([\d.]+)%\s*,\s*([\d.]+)%\s*\)$/i.exec(hsvToCSS(hsv));
  if (!m) throw new Error('hsvToCSS did not return an hsl() color');
  const h = ((Number(m[1]) % 360) + 360) % 360;
  const s = Number(m[2]) / 100;
  const l = Number(m[3]) / 100;
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    const a = s * Math.min(l, 1 - l);
    return l - a * Math.max(-1, Math.min(k - 3, Math.min(9 - k, 1)));
  };
  return [f(0), f(8), f(4)].map((x) => Math.round(x * 255)) as V3;
}

/** OKLab of a color as seen with the given deficiency, from the color as rendered. */
export function simulatedOklab(hsv: HSVColor, kind: CvdKind): V3 {
  const lin = renderedRgb8(hsv).map((x) => toLinear(x / 255)) as V3;
  const [r, g, b] = mul(MATRIX[kind], lin).map(clamp01);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

/** Euclidean OKLab distance times 100 between two simulated colors. */
export function deltaE100(a: V3, b: V3): number {
  return 100 * Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}
