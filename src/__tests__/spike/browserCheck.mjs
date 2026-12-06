// SPIKE: real-engine computed colors for the cases in SPIKE_CASES; writes {cases, out} to SPIKE_JSON.
import { chromium, webkit } from '@playwright/test';
import fs from 'node:fs';
const cases = JSON.parse(fs.readFileSync(process.env.SPIKE_CASES, 'utf-8'));
const out = {};
for (const [name, type] of [['chromium', chromium], ['webkit', webkit]]) {
  let browser;
  try { browser = await type.launch(); } catch (e) { out[name] = 'launch failed: ' + String(e).slice(0, 80); continue; }
  const page = await browser.newPage();
  out[name] = await page.evaluate((cs) => cs.map(({ css, vars }) => {
    const d = document.createElement('div');
    for (const [k, v] of Object.entries(vars)) d.style.setProperty(k, v);
    d.style.color = css;
    document.body.appendChild(d);
    return { valid: d.style.color !== '', computed: getComputedStyle(d).color };
  }), cases);
  await browser.close();
}
fs.writeFileSync(process.env.SPIKE_JSON, JSON.stringify({ cases, out }));
