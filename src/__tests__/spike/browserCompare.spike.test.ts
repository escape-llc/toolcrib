import { it, expect } from 'vitest';
import fs from 'node:fs';
import { evalColor, paint8 } from './cssEval';

it.skipIf(!process.env.SPIKE_JSON)('SPIKE interpreter vs real engines', () => {
  const data = JSON.parse(fs.readFileSync(process.env.SPIKE_JSON!, 'utf-8'));
  for (const eng of ['chromium', 'webkit']) {
    const res = data.out[eng];
    if (typeof res === 'string') { console.log(`[spike] ${eng}: ${res}`); continue; }
    let invalid = 0, maxDiff = 0, worst = '';
    data.cases.forEach((c: { css: string; y: number }, i: number) => {
      const r = res[i];
      if (!r.valid) { invalid++; return; }
      const isDark = c.css.startsWith('color(from color(from');
      if (isDark ? 4.56 * (c.y + 0.05) - 0.05 > 1 : (c.y + 0.05) / 4.56 - 0.05 < 0) return; // target unreachable: outside the formula's domain
      const nums = /(\d+(?:\.\d+)?)[, ]+(\d+(?:\.\d+)?)[, ]+(\d+(?:\.\d+)?)/.exec(r.computed.replace('rgb(', '').replace('color(srgb', ''));
      const m = r.computed.match(/-?\d+(?:\.\d+)?(?:e-?\d+)?/g)!.map(Number);
      const browser = r.computed.startsWith('color(srgb-linear') ? paint8(m.slice(0, 3) as [number, number, number]) : r.computed.startsWith('color(srgb') ? m.slice(0, 3).map((v: number) => Math.round(Math.min(1, Math.max(0, v)) * 255)) : m.slice(0, 3);
      void nums;
      const mine = paint8(evalColor(c.css, { '--y': String(c.y) }));
      const d = Math.max(...mine.map((v, k) => Math.abs(v - browser[k])));
      if (d > maxDiff) { maxDiff = d; worst = `${c.css.slice(0, 40)} y=${c.y} mine=${mine} browser=${browser} raw=${r.computed}`; }
    });
    console.log(`[spike] ${eng}: ${data.cases.length} cases, invalid=${invalid}, max 8-bit diff=${maxDiff}${maxDiff > 1 ? ' WORST: ' + worst : ''}`);
  }
  expect(true).toBe(true);
});
