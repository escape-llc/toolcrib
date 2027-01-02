import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { toLinear } from './testUtils/cssEval';
import { getHSVLuminance, hexToHSV, hsvToCSS, type HSVColor } from '../theme/hsv';

// LAWS.md T01, T02, T03 (issue #1076): the HSV <-> RGB <-> hex <-> hsl() conversions.
//
// Oracles, all written in this file from the cited sources:
//  - refHsvToRgb: the classic sextant HSV->RGB (A. R. Smith, "Color Gamut
//    Transform Pairs", 1978; the same algorithm as Wikipedia's "HSL and HSV").
//    Channels come out in [0,1]; max = V, max - min = V*S.
//  - refHslToRgb: CSS Color 4 section 7 sample code `hslToRgb`.
//  - refLuminance: WCAG 2.x relative luminance (sRGB linearisation, 0.2126 / 0.7152 / 0.0722).
//  - Hex notation: CSS Color 4 section 5 (`#rgb` is `#rrggbb` with every digit doubled).
//
// T01: `hsvToRGB01` is module-private, so it is checked through its exported
// observable, `getHSVLuminance`, which is WCAG luminance of exactly that RGB.
// Three channels weighted 0.21/0.72/0.07 across a generated hue sweep pins every
// channel; a wrong sextant, swapped channel or wrong scale breaks the sum.
// T02: all 2^24 hex values are swept for the hex->HSV->RGB round trip (reference
// converter); a strided sweep additionally goes through the exported luminance.
// T03: tolerance derived below from the precision of the `hsl()` output format.

const SEED = 20261204;

type RGB = [number, number, number];

function refHsvToRgb(h: number, s: number, v: number): RGB {
  // h in degrees, s and v in [0,1]
  const hh = (((h % 360) + 360) % 360) / 60;
  const i = Math.floor(hh);
  const f = hh - i;
  const p = v * (1 - s);
  const q = v * (1 - s * f);
  const t = v * (1 - s * (1 - f));
  switch (i % 6) {
    case 0: return [v, t, p];
    case 1: return [q, v, p];
    case 2: return [p, v, t];
    case 3: return [p, q, v];
    case 4: return [t, p, v];
    default: return [v, p, q];
  }
}

// CSS Color 4 section 7 sample code. hue in degrees, sat and light in [0,1].
function refHslToRgb(hue: number, sat: number, light: number): RGB {
  hue = ((hue % 360) + 360) % 360;
  const f = (n: number) => {
    const k = (n + hue / 30) % 12;
    const a = sat * Math.min(light, 1 - light);
    return light - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return [f(0), f(8), f(4)];
}

const refLuminance = ([r, g, b]: RGB) => 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);

const finiteDouble = (min: number, max: number) => fc.double({ min, max, noNaN: true, noDefaultInfinity: true });
// h in [0,360): the half-open range of HSVColor's own contract.
// fc.double() is heavily biased toward extremes (tiny magnitudes, the range ends):
// measured, only 16 of 20000 hues landed in 60..120. So mix a uniform generator
// (integers scaled to millidegrees / hundredths of a percent) with the extremes.
const uniformHsv: fc.Arbitrary<HSVColor> = fc.record({
  h: fc.integer({ min: 0, max: 359_999 }).map((n) => n / 1000),
  s: fc.integer({ min: 0, max: 10_000 }).map((n) => n / 100),
  v: fc.integer({ min: 0, max: 10_000 }).map((n) => n / 100),
});
const extremeHsv: fc.Arbitrary<HSVColor> = fc.record({
  h: finiteDouble(0, 360).filter((h) => h < 360),
  s: finiteDouble(0, 100),
  v: finiteDouble(0, 100),
});
const hsvArb: fc.Arbitrary<HSVColor> = fc.oneof(
  { arbitrary: uniformHsv, weight: 4 },
  { arbitrary: extremeHsv, weight: 1 },
);

describe('LAWS.md T01: HSV -> RGB (through getHSVLuminance)', () => {
  it('luminance equals the WCAG luminance of the reference HSV->RGB, for generated HSV', async () => {
    await fc.assert(
      fc.property(hsvArb, (c) => {
        const expected = refLuminance(refHsvToRgb(c.h, c.s / 100, c.v / 100));
        expect(Math.abs(getHSVLuminance(c) - expected), JSON.stringify(c)).toBeLessThan(1e-6);
      }),
      { seed: SEED, numRuns: 20000 },
    );
  });

  it('the six primaries/secondaries and greys land on their textbook colors', () => {
    const cases: Array<[number, RGB]> = [
      [0, [1, 0, 0]], [60, [1, 1, 0]], [120, [0, 1, 0]],
      [180, [0, 1, 1]], [240, [0, 0, 1]], [300, [1, 0, 1]],
    ];
    for (const [h, rgb] of cases) {
      expect(getHSVLuminance({ h, s: 100, v: 100 }), `h=${h}`).toBeCloseTo(refLuminance(rgb), 9);
    }
    expect(getHSVLuminance({ h: 123, s: 0, v: 100 })).toBeCloseTo(1, 9);
    expect(getHSVLuminance({ h: 123, s: 50, v: 0 })).toBeCloseTo(0, 9);
    // S=0 is grey whatever the hue
    expect(getHSVLuminance({ h: 10, s: 0, v: 50 })).toBeCloseTo(getHSVLuminance({ h: 250, s: 0, v: 50 }), 12);
  });

  it('luminance is in [0,1] for every generated input (channels stay in [0,1])', async () => {
    await fc.assert(
      fc.property(hsvArb, (c) => {
        const y = getHSVLuminance(c);
        expect(y).toBeGreaterThanOrEqual(0);
        expect(y).toBeLessThanOrEqual(1 + 1e-12);
      }),
      { seed: SEED, numRuns: 5000 },
    );
  });
});

const hex2 = (n: number) => n.toString(16).padStart(2, '0');

describe('LAWS.md T02: hexToHSV', () => {
  it('round-trips every one of the 2^24 hex colors to the original 8-bit triple (reference HSV->RGB)', () => {
    let bad: string | null = null;
    outer: for (let r = 0; r < 256; r++) {
      for (let g = 0; g < 256; g++) {
        for (let b = 0; b < 256; b++) {
          const hsv = hexToHSV(`#${hex2(r)}${hex2(g)}${hex2(b)}`);
          const [rr, gg, bb] = refHsvToRgb(hsv.h, hsv.s / 100, hsv.v / 100);
          if (Math.round(rr * 255) !== r || Math.round(gg * 255) !== g || Math.round(bb * 255) !== b) {
            bad = `#${hex2(r)}${hex2(g)}${hex2(b)} -> ${JSON.stringify(hsv)} -> ${[rr, gg, bb].map((x) => Math.round(x * 255))}`;
            break outer;
          }
        }
      }
    }
    expect(bad, 'first hex that does not round-trip').toBeNull();
  }, 120_000);

  it('hex -> HSV -> exported luminance matches the original color (strided sweep)', async () => {
    await fc.assert(
      fc.property(fc.integer({ min: 0, max: 255 }), fc.integer({ min: 0, max: 255 }), fc.integer({ min: 0, max: 255 }), (r, g, b) => {
        const hsv = hexToHSV(`#${hex2(r)}${hex2(g)}${hex2(b)}`);
        const expected = refLuminance([r / 255, g / 255, b / 255]);
        expect(Math.abs(getHSVLuminance(hsv) - expected), `#${hex2(r)}${hex2(g)}${hex2(b)}`).toBeLessThan(1e-6);
      }),
      { seed: SEED, numRuns: 20000 },
    );
  });

  it('greys (r=g=b) give s=0 and v = level/255*100', () => {
    for (let n = 0; n < 256; n++) {
      const hsv = hexToHSV(`#${hex2(n)}${hex2(n)}${hex2(n)}`);
      expect(hsv.s, `grey ${n}`).toBe(0);
      expect(hsv.v, `grey ${n}`).toBeCloseTo((n / 255) * 100, 6);
    }
  });

  it('#abc is identical to #aabbcc for all 4096 short forms', () => {
    for (let n = 0; n < 4096; n++) {
      const d = [(n >> 8) & 15, (n >> 4) & 15, n & 15].map((x) => x.toString(16));
      expect(hexToHSV(`#${d.join('')}`), `#${d.join('')}`).toEqual(hexToHSV(`#${d[0]}${d[0]}${d[1]}${d[1]}${d[2]}${d[2]}`));
    }
  });
});

// T03 tolerance. The output rounds H to whole degrees (|dH| <= 0.5 deg), S and L
// to whole percent (|dS|, |dL| <= 0.005). With C = S*(1 - |2L-1|) the HSL chroma:
//  - hue error moves a channel by at most C * (0.5/60) <= 0.00834
//  - lightness error moves every channel by <= 0.005
//  - saturation/lightness error on chroma: dC <= dS*(1-|2L-1|) + S*2*dL <= 0.005 + 0.01,
//    and a channel is L +- C/2, so <= 0.0075
// Sum: 0.0208; use 0.022 per channel (in [0,1] units, i.e. ~5.6 of 255).
const HSL_TOL = 0.022;

function parseHsl(css: string): { h: number; s: number; l: number; a?: number } {
  const m = /^hsla?\((-?\d+), (\d+)%, (\d+)%(?:, ([\d.]+))?\)$/.exec(css);
  if (!m) throw new Error(`not a whole-number hsl() string: ${css}`);
  return { h: Number(m[1]), s: Number(m[2]), l: Number(m[3]), a: m[4] === undefined ? undefined : Number(m[4]) };
}

describe('LAWS.md T03: hsvToCSS', () => {
  it('emits an hsl() that denotes the same color as the HSV, within the format precision', async () => {
    await fc.assert(
      fc.property(hsvArb, (c) => {
        const css = hsvToCSS(c);
        const { h, s, l } = parseHsl(css);
        const got = refHslToRgb(h, s / 100, l / 100);
        const want = refHsvToRgb(c.h, c.s / 100, c.v / 100);
        for (let i = 0; i < 3; i++) {
          expect(Math.abs(got[i] - want[i]), `${JSON.stringify(c)} -> ${css}, channel ${i}`).toBeLessThanOrEqual(HSL_TOL);
        }
      }),
      { seed: SEED, numRuns: 20000 },
    );
  });

  it('emitted L is round(100*V(1-S/2)) and S is round(100*(V-L)/min(L,1-L)), 0 when L is 0 or 1', async () => {
    await fc.assert(
      fc.property(hsvArb, (c) => {
        const S = c.s / 100;
        const V = c.v / 100;
        const L = V * (1 - S / 2);
        const Shsl = L <= 0 || L >= 1 ? 0 : (V - L) / Math.min(L, 1 - L);
        const { s, l } = parseHsl(hsvToCSS(c));
        // whole-percent output: within half a percent of the exact value (small slack for float noise)
        expect(Math.abs(l - L * 100), `L of ${JSON.stringify(c)}`).toBeLessThanOrEqual(0.5 + 1e-9);
        expect(Math.abs(s - Shsl * 100), `S of ${JSON.stringify(c)}`).toBeLessThanOrEqual(0.5 + 1e-9);
      }),
      { seed: SEED, numRuns: 20000 },
    );
  });

  it('black, white and greys have s=0; exact examples', () => {
    expect(parseHsl(hsvToCSS({ h: 200, s: 80, v: 0 })).s).toBe(0); // L=0
    expect(parseHsl(hsvToCSS({ h: 200, s: 0, v: 100 }))).toMatchObject({ s: 0, l: 100 }); // L=1
    expect(parseHsl(hsvToCSS({ h: 90, s: 0, v: 40 }))).toMatchObject({ s: 0, l: 40 });
    expect(hsvToCSS({ h: 0, s: 100, v: 100 })).toBe('hsl(0, 100%, 50%)'); // red
    expect(hsvToCSS({ h: 120, s: 100, v: 50 })).toBe('hsl(120, 100%, 25%)');
  });

  it('with alpha < 1 the same color is emitted with that alpha', () => {
    const { h, s, l, a } = parseHsl(hsvToCSS({ h: 210, s: 60, v: 70 }, 0.5));
    const plain = parseHsl(hsvToCSS({ h: 210, s: 60, v: 70 }));
    expect({ h, s, l }).toEqual({ h: plain.h, s: plain.s, l: plain.l });
    expect(a).toBe(0.5);
  });
});
