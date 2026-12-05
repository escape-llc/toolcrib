// Independent color-vision-deficiency oracle for tests (LAWS.md T35). Written here
// from published sources, with no import from src/theme:
// - sRGB <-> linear: IEC 61966-2-1 transfer function.
// - OKLab: Bjorn Ottosson, "A perceptual color space for image processing" (2020).
// - CVD: Machado, Oliveira & Fernandes, "A Physiologically-based Model for
//   Simulation of Color Vision Deficiency", IEEE TVCG 15(6), 2009, Table 1,
//   severity 1.0, applied to LINEAR sRGB and clamped to [0,1].
// - dE = Euclidean distance in OKLab * 100.
// - hsl(): CSS Color 4 section 7 HSL-to-sRGB conversion, rounded to 8 bits the
//   way a browser paints it.
// - Contrast: WCAG 2.1 relative luminance and contrast ratio (SC 1.4.3 / 1.4.11).

export type V3 = [number, number, number];
export type M3 = [V3, V3, V3];
export type Vision = 'normal' | 'protan' | 'deutan' | 'tritan';

const mul = (m: M3, v: V3): V3 => [
  m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2],
  m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2],
  m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2],
];

export const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));

/** Parse `hsl(H, S%, L%)` (as the palette's CSS variables carry it) to 8-bit sRGB. */
export function cssToRgb8(css: string): V3 {
  const m = /^hsl\(\s*(-?[\d.]+)\s*,\s*([\d.]+)%\s*,\s*([\d.]+)%\s*\)$/i.exec(css.trim());
  if (!m) throw new Error(`expected hsl(h, s%, l%), got "${css}"`);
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

export const rgb8ToLinear = (rgb: V3): V3 => rgb.map((x) => toLinear(x / 255)) as V3;

const M1: M3 = [
  [0.4122214708, 0.5363325363, 0.0514459929],
  [0.2119034982, 0.6806995451, 0.1073969566],
  [0.0883024619, 0.2817188376, 0.6299787005],
];
const M2: M3 = [
  [0.2104542553, 0.793617785, -0.0040720468],
  [1.9779984951, -2.428592205, 0.4505937099],
  [0.0259040371, 0.7827717662, -0.808675766],
];

export const linearToOklab = (rgb: V3): V3 => mul(M2, mul(M1, rgb).map(Math.cbrt) as V3);

export const PROTAN: M3 = [
  [0.152286, 1.052583, -0.204868],
  [0.114503, 0.786281, 0.099216],
  [-0.003882, -0.048116, 1.051998],
];
export const DEUTAN: M3 = [
  [0.367322, 0.860646, -0.227968],
  [0.280085, 0.672501, 0.047413],
  [-0.01182, 0.04294, 0.968881],
];
export const TRITAN: M3 = [
  [1.255528, -0.076749, -0.178779],
  [-0.078411, 0.930809, 0.147602],
  [0.004733, 0.691367, 0.3039],
];
export const MATRIX = { protan: PROTAN, deutan: DEUTAN, tritan: TRITAN } as const;

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/** OKLab of an 8-bit sRGB color as seen with the given vision. */
export function labOf(rgb: V3, vision: Vision): V3 {
  const lin = rgb8ToLinear(rgb);
  return linearToOklab(vision === 'normal' ? lin : (mul(MATRIX[vision], lin).map(clamp01) as V3));
}

export const deltaE100 = (a: V3, b: V3) => 100 * Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

export const luminance = (rgb: V3): number => {
  const [r, g, b] = rgb8ToLinear(rgb);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

export function contrast(a: V3, b: V3): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
