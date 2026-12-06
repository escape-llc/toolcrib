// SPIKE (#1185): black-or-white text pick as a CSS threshold on background luminance.
import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { evalColor, paint8, wcagLuminance8, wcagRatio8 } from './cssEval';

const Y_STAR = Math.sqrt(1.05 * 0.05) - 0.05; // equal contrast vs black and white
// white when the background is darker than Y*, else black; no branches, just sign().
const onFormula = `color(from white srgb-linear calc(r * max(0, sign(${Y_STAR.toFixed(5)} - var(--ai-y)))) calc(g * max(0, sign(${Y_STAR.toFixed(5)} - var(--ai-y)))) calc(b * max(0, sign(${Y_STAR.toFixed(5)} - var(--ai-y)))))`;

describe('SPIKE black-or-white pick', () => {
  it('always picks the higher-contrast option for any 8-bit background', () => {
    fc.assert(
      fc.property(fc.tuple(fc.integer({ min: 0, max: 255 }), fc.integer({ min: 0, max: 255 }), fc.integer({ min: 0, max: 255 })), (bg) => {
        const y = wcagLuminance8(bg);
        const fg = paint8(evalColor(onFormula, { '--ai-y': String(y) }));
        const picked = wcagRatio8(fg, bg);
        const best = Math.max(wcagRatio8([0, 0, 0], bg), wcagRatio8([255, 255, 255], bg));
        // within 1e-3 of the best option (ties at the threshold differ in the 5th decimal), and always >= 4.5:1
        return picked >= best - 1e-3 && picked >= 4.5;
      }),
      { numRuns: 100000 },
    );
  });
  it('emits exactly black or white', () => {
    expect(paint8(evalColor(onFormula, { '--ai-y': '0.5' }))).toEqual([0, 0, 0]);
    expect(paint8(evalColor(onFormula, { '--ai-y': '0.01' }))).toEqual([255, 255, 255]);
  });
});
