// Issue #1253: reference values for the surface level tokens, written from the contract's table and the
// definitions (HSV to HSL, CSS Color 4 hsl() to 8-bit sRGB, OKLab), never from src/theme.
import { paintCss, wcagRatio8, type RGB8 } from './cssEval';

export const CONTRASTS = ['sm', 'md', 'lg'] as const;
export type Contrast = (typeof CONTRASTS)[number];
export const MODES = ['light', 'dark'] as const;
export type Mode = (typeof MODES)[number];
export const LEVELS = [0, 1, 2, 3] as const;

export const SURFACE_NAMES = LEVELS.flatMap((n) => [`--ai-color-surface-${n}`, `--ai-color-on-surface-${n}`, `--ai-color-on-surface-${n}-muted`]);

type SV = readonly [number, number];
/** The contract's table: HSV saturation/value for levels 0, 1, 2, 3. */
export const BACKGROUNDS: Record<Contrast, Record<Mode, readonly SV[]>> = {
  sm: { light: [[4, 99], [5, 96.5], [6, 94], [7, 91.5]], dark: [[25, 6], [22, 10], [20, 13], [18, 16]] },
  md: { light: [[4, 99], [6, 95.5], [8, 92], [10, 88.5]], dark: [[25, 6], [21, 11], [19, 15], [17, 19]] },
  lg: { light: [[4, 99], [8, 93], [12, 87], [16, 81]], dark: [[25, 6], [22, 13], [20, 20], [18, 27]] },
};

/** The contract's starting tones: `--ai-color-text`'s and `--ai-color-text-muted`'s. */
export const PRIMARY_TONE: Record<Mode, SV> = { light: [20, 12], dark: [4, 96] };
export const MUTED_TONE: Record<Mode, SV> = { light: [15, 45], dark: [10, 72] };

/** HSV -> HSL (HSL percents rounded to whole numbers, as the other neutral tones are) -> 8-bit sRGB. */
export function paintHSV(h: number, [S, V]: SV): RGB8 {
  const v = V / 100;
  const l = v * (1 - S / 200);
  const s = l === 0 || l === 1 ? 0 : (v - l) / Math.min(l, 1 - l);
  // Painted by the same CSS Color 4 evaluator as the emitted values, so a channel that lands exactly
  // on .5 (e.g. hsl(130 10% 25%)) rounds the same way on both sides.
  return paintCss(`hsl(${h} ${Math.round(s * 100)}% ${Math.round(l * 100)}%)`);
}

/** OKLab (Ottosson 2020) of an 8-bit sRGB color. */
export function oklab(c: RGB8): [number, number, number] {
  const [r, g, b] = c.map((x) => {
    const u = x / 255;
    return u <= 0.04045 ? u / 12.92 : Math.pow((u + 0.055) / 1.055, 2.4);
  });
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

export function deltaOK100(a: RGB8, b: RGB8): number {
  const x = oklab(a), y = oklab(b);
  return 100 * Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
}

export const ratio = wcagRatio8;

/** Declarations of a `:root { ... }` stylesheet. Throws on an empty parse. */
export function parseRootVars(css: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const block of css.matchAll(/\{([^{}]*)\}/g)) {
    for (const decl of block[1].split(';')) {
      const i = decl.indexOf(':');
      if (i > 0) out[decl.slice(0, i).trim()] = decl.slice(i + 1).trim();
    }
  }
  if (Object.keys(out).length === 0) throw new Error('parsed no CSS variables');
  return out;
}

/** The named variable, or a failure naming it (never a vacuous pass). */
export function need(vars: Record<string, string>, name: string): string {
  const v = vars[name];
  if (v === undefined || v === '') throw new Error(`css variable ${name} missing`);
  return v;
}

export const pickSurface = (vars: Record<string, string>): Record<string, string> =>
  Object.fromEntries(SURFACE_NAMES.map((n) => [n, need(vars, n)]));
