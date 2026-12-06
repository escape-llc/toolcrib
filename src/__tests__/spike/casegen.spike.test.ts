// SPIKE: writes formula cases for browserCheck.mjs when SPIKE_CASES is set.
import { it } from 'vitest';
import fs from 'node:fs';
import { solve, onColor } from './formulas';

it.skipIf(!process.env.SPIKE_CASES)('write cases', () => {
  const cases: { css: string; vars: Record<string, string> }[] = [];
  const seeds = [[210, 12, 45], [0, 0, 50], [200, 0, 30], [60, 100, 50], [280, 80, 20], [120, 5, 90], [30, 60, 10], [330, 100, 70], [0, 0, 0], [0, 0, 100]];
  for (const [h, s, l] of seeds) {
    const seed = `hsl(${h} ${s}% ${l}%)`;
    for (const y of [0, 0.01, 0.05, 0.12, 0.18, 0.3, 0.6, 0.85, 1]) {
      for (const dark of [false, true]) {
        const css = solve(dark, seed, 'var(--y)', 4.56);
        cases.push({ css, vars: { '--y': String(y) } });
        const main = solve(dark, seed, 'var(--y)', 3.05);
        cases.push({ css: onColor(main), vars: { '--y': String(y) } });
      }
    }
  }
  fs.writeFileSync(process.env.SPIKE_CASES!, JSON.stringify(cases));
});
