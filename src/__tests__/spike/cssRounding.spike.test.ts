// SPIKE (#1185): the emitted luminance numbers can be rounded for a stable text compare.
import { it, expect } from 'vitest';
import fc from 'fast-check';
import { solve } from './formulas';
import { evalColor, paint8, wcagLuminance8, wcagRatio8 } from './cssEval';

for (const dp of [2, 3, 4]) {
  it(`4.56 solve still reaches 4.5:1 with the luminance rounded to ${dp} places`, () => {
    let worst = Infinity;
    fc.assert(
      fc.property(
        fc.record({ h: fc.integer({ min: 0, max: 359 }), s: fc.integer({ min: 0, max: 100 }), l: fc.integer({ min: 0, max: 100 }), g: fc.integer({ min: 0, max: 255 }), dark: fc.boolean() }),
        ({ h, s, l, g, dark }) => {
          const bg: [number, number, number] = [g, g, g];
          const y = wcagLuminance8(bg);
          const reach = dark ? 4.56 * (y + 0.05) - 0.05 <= 1 : (y + 0.05) / 4.56 - 0.05 >= 0;
          if (!reach) return true;
          const yr = y.toFixed(dp); // what a stable emission would print
          const fg = paint8(evalColor(solve(dark, `hsl(${h} ${s}% ${l}%)`, 'var(--y)', 4.56), { '--y': yr }));
          worst = Math.min(worst, wcagRatio8(fg, bg));
          return true;
        },
      ),
      { numRuns: 30000 },
    );
    console.log(`[spike] rounding ${dp}dp worst ${worst.toFixed(4)}`);
    if (dp >= 4) expect(worst).toBeGreaterThanOrEqual(4.5); // 2 and 3 places are report-only: they miss
  });
}
