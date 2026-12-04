import { describe, it, expect } from 'vitest';
import { pickReadableTextColor, type HSVColor } from '../theme/hsv';

// LAWS.md T14 (issue #1078): for every background, pickReadableTextColor
// returns black or white, the returned one has WCAG contrast >= 4.5:1 against
// the background, and it is the higher-contrast of the two.
//
// Oracles, all written here from the WCAG 2.1 definitions:
//  - "relative luminance" glossary: Y = 0.2126 R + 0.7152 G + 0.0722 B, with
//    each sRGB channel c8/255 linearized as c/12.92 when c <= 0.04045, else
//    ((c + 0.055) / 1.055)^2.4.
//  - contrast ratio: (L1 + 0.05) / (L2 + 0.05), L1 the lighter. SC 1.4.3
//    (Contrast, Minimum) requires 4.5:1 for normal text.
// The theoretical worst case for the better of black/white is ~4.58:1 near
// Y ~ 0.179, so >= 4.5 is always reachable and is asserted directly.
//
// Inputs: EXHAUSTIVE over all 2^24 sRGB colors. Each (r,g,b) is converted to
// the HSVColor the function takes with a reference RGB->HSV conversion written
// in this file (NOT the exported converter, so this test does not depend on
// law T02). The oracle luminance uses the original integer RGB.
//
// Ties: if the two ratios are equal (within 1e-9) either answer is accepted;
// the returned color must still be pure black or pure white and meet 4.5.
//
// Reference conversion rounds s and v to full double precision, so converting
// back inside the function lands within float error of the original RGB.

const lin = new Float64Array(256);
for (let i = 0; i < 256; i++) {
  const c = i / 255;
  lin[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function luminance(r: number, g: number, b: number): number {
  return 0.2126 * lin[r] + 0.7152 * lin[g] + 0.0722 * lin[b];
}

function contrast(y1: number, y2: number): number {
  const hi = Math.max(y1, y2);
  const lo = Math.min(y1, y2);
  return (hi + 0.05) / (lo + 0.05);
}

function rgbToHsv(r: number, g: number, b: number): HSVColor {
  const rn = r / 255, gn = g / 255, bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return { h, s: max === 0 ? 0 : (d / max) * 100, v: max * 100 };
}

describe('LAWS.md T14: pickReadableTextColor is black or white, >= 4.5:1, and the better of the two', () => {
  it('holds for all 2^24 sRGB backgrounds', () => {
    const EPS = 1e-9;
    let minChosen = Infinity;
    let minAt = '';
    const failures: string[] = [];

    for (let r = 0; r < 256; r++) {
      for (let g = 0; g < 256; g++) {
        for (let b = 0; b < 256; b++) {
          const y = luminance(r, g, b);
          const cWhite = contrast(1, y);
          const cBlack = contrast(0, y);
          const out = pickReadableTextColor(rgbToHsv(r, g, b));

          const isWhite = out.s === 0 && out.v === 100;
          const isBlack = out.s === 0 && out.v === 0;
          let msg = '';
          if (!isWhite && !isBlack) {
            msg = `not pure black/white: ${JSON.stringify(out)}`;
          } else {
            const chosen = isWhite ? cWhite : cBlack;
            const other = isWhite ? cBlack : cWhite;
            if (chosen < minChosen) {
              minChosen = chosen;
              minAt = `rgb(${r},${g},${b})`;
            }
            if (chosen < 4.5) msg = `contrast ${chosen} < 4.5`;
            else if (chosen < other - EPS) msg = `picked ${isWhite ? 'white' : 'black'} (${chosen}) but ${isWhite ? 'black' : 'white'} is better (${other})`;
          }
          if (msg && failures.length < 10) failures.push(`rgb(${r},${g},${b}) Y=${y}: ${msg}`);
          else if (msg) failures.push('');
        }
      }
    }

    // Reported minimum observed (theory: ~4.58 near Y ~ 0.179).
    console.log(`T14 minimum chosen contrast: ${minChosen} at ${minAt}`);
    const count = failures.length;
    expect(failures.filter(Boolean), `${count} violating backgrounds (first 10 shown)`).toEqual([]);
    expect(minChosen).toBeGreaterThanOrEqual(4.5);
  }, 600_000);
});
