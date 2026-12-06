// SPIKE: compare real-engine computed colors with the interpreter's for sampled formulas.
import { chromium, webkit } from '@playwright/test';
import { createRequire } from 'node:module';
const LUM = '(0.2126 * r + 0.7152 * g + 0.0722 * b)';
const T = 4.56;
const light = (seed) => { const t = `((var(--y) + 0.05) / ${T} - 0.05)`; const k = `min(1, ${t} / max(${LUM}, 0.0001))`; return `color(from ${seed} srgb-linear calc(r * ${k}) calc(g * ${k}) calc(b * ${k}))`; };
const dark = (seed) => { const t = `(${T} * (var(--y) + 0.05) - 0.05)`; const k = `min(max(1, ${t} / max(${LUM}, 0.0001)), 1 / max(r, g, b, 0.0001))`; const sc = `color(from ${seed} srgb-linear calc(r * ${k}) calc(g * ${k}) calc(b * ${k}))`; const tt = `max(0, (${t} - ${LUM}) / max(1 - ${LUM}, 0.0001))`; return `color(from ${sc} srgb-linear calc(r + (1 - r) * ${tt}) calc(g + (1 - g) * ${tt}) calc(b + (1 - b) * ${tt}))`; };
const cases = [];
for (const [h,s,l] of [[210,12,45],[0,0,50],[200,0,30],[60,100,50],[280,80,20],[120,5,90],[30,60,10],[330,100,70]]) {
  for (const y of [0.01, 0.05, 0.12, 0.6, 0.85]) {
    cases.push({ css: light(`hsl(${h} ${s}% ${l}%)`), y });
    cases.push({ css: dark(`hsl(${h} ${s}% ${l}%)`), y });
  }
}
const out = {};
for (const [name, type] of [['chromium', chromium], ['webkit', webkit]]) {
  let browser;
  try { browser = await type.launch(); } catch (e) { out[name] = 'launch failed: ' + String(e).slice(0, 80); continue; }
  const page = await browser.newPage();
  out[name] = await page.evaluate((cs) => cs.map(({ css, y }) => {
    const d = document.createElement('div');
    d.style.setProperty('--y', String(y));
    d.style.color = css;
    document.body.appendChild(d);
    return { valid: d.style.color !== '', computed: getComputedStyle(d).color };
  }), cases);
  await browser.close();
}
console.log(JSON.stringify({ cases: cases.map(c => ({ css: c.css, y: c.y })), out }));
