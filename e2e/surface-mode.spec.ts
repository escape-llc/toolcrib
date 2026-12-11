import { test, expect, type Page } from '@playwright/test';
import { buildContrastDomainsCSS } from '../src/theme/contrastDomains';
import * as serverThemeCSS from '../src/theme/serverThemeCSS';
import { generateHarmonyPalette } from '../src/theme/harmonies';
import { defaultParameters } from '../src/theme/defaultParameters';
import { parseDomainRules } from '../src/__tests__/testUtils/domainCss';

// Issue #1289 (2c, surface mode), laws N3 and N7 as the browser decides them. The unit suite
// (src/__tests__/surfaceMode.stylesheet.law.test.tsx) proves the stylesheet TEXT is wrapped in a
// forced-colors condition; whether an engine honours that condition, and whether the dropped edge's width
// really returns under forced colors, is browser behaviour, so it is measured here in Chromium and WebKit
// (playwright.config.ts: the projects the suite runs).
//
// Contract (issue #1289): owner ruling 2026-12-11 #3 ("under @media (forced-colors: active) no domain rule
// applies, system colors win, and container borders return their width"); amendment 1 (dropped edge:
// `data-ai-edge="drop"` plus an inline width `var(--ai-edge-width, thin)`; the theme stylesheet adds
// `@media not (forced-colors: active) { [data-ai-edge="drop"] { --ai-edge-width: 0 } }`; domain rules wrapped in
// the same condition). The step-0b audit left the engine support of `not (forced-colors: active)` open
// ("WebKit support is unverified"), so the first group is the probe the arbiter asked for.
//
// The probe pages are built from the emitted text itself (`buildContrastDomainsCSS`, `TOOLCRIB_EDGE_CSS`),
// set into a blank document, so what is measured is the text the library ships, independent of the demo.
// What this file cannot show is a real component in surface mode (the demo has no surface-mode entry point
// before the change); step 4 should add a Theme Editor "Separation" scenario once it exists.

const palette = generateHarmonyPalette({ ...defaultParameters, isDarkMode: true });
const domainCSS = buildContrastDomainsCSS(palette, true, 'md');
const edgeCSS = (serverThemeCSS as unknown as { TOOLCRIB_EDGE_CSS?: string }).TOOLCRIB_EDGE_CSS ?? '';

const EDGE_STYLE = 'border: var(--ai-edge-width, thin) solid rgb(200, 0, 0); padding: 0; margin: 0';

async function load(page: Page) {
  const html = `<!doctype html><html><head><style>${domainCSS}\n${edgeCSS}</style></head><body>
    <div id="bare"></div>
    <div id="domain" data-ai-domain="surface-2"></div>
    <div id="drop" data-ai-edge="drop" style="${EDGE_STYLE}">drop</div>
    <div id="kept" style="${EDGE_STYLE}">kept</div>
  </body></html>`;
  await page.setContent(html);
}

const prop = (page: Page, id: string, name: string) =>
  page.evaluate(([i, n]) => getComputedStyle(document.getElementById(i)!).getPropertyValue(n).trim(), [id, name] as const);
const width = (page: Page, id: string) =>
  page.evaluate((i) => parseFloat(getComputedStyle(document.getElementById(i)!).borderTopWidth), id);

test.describe('engine probe: forced-colors is understood, so the wrapped rules mean what the contract says', () => {
  test('(forced-colors: none) matches by default, and (forced-colors: active) matches once forced colors are emulated', async ({ page }) => {
    await page.setContent('<!doctype html><html><body></body></html>');
    const none = await page.evaluate(() => matchMedia('(forced-colors: none)').matches);
    const active = await page.evaluate(() => matchMedia('(forced-colors: active)').matches);
    expect(none, 'this engine does not know the forced-colors media feature').toBe(true);
    expect(active).toBe(false);
    await page.emulateMedia({ forcedColors: 'active' });
    expect(await page.evaluate(() => matchMedia('(forced-colors: active)').matches)).toBe(true);
    expect(await page.evaluate(() => matchMedia('(forced-colors: none)').matches)).toBe(false);
  });

  test('`not (forced-colors: active)` is parsed as a media query that is true by default and false when forced', async ({ page }) => {
    await page.setContent('<!doctype html><html><body></body></html>');
    expect(await page.evaluate(() => matchMedia('not (forced-colors: active)').media)).not.toBe('not all');
    expect(await page.evaluate(() => matchMedia('not (forced-colors: active)').matches)).toBe(true);
    await page.emulateMedia({ forcedColors: 'active' });
    expect(await page.evaluate(() => matchMedia('not (forced-colors: active)').matches)).toBe(false);
  });
});

test.describe('N3: the domain rules apply normally and are off under forced colors', () => {
  test('the emitted text declares surface-2 (a positive witness for the parsed expectation)', () => {
    const rule = parseDomainRules(domainCSS).get('surface-2');
    expect(rule?.find((d) => d.name === '--ai-color-bg')?.value ?? '').not.toBe('');
  });

  test('by default the surface-2 domain element gets its declared --ai-color-bg and --ai-color-text', async ({ page }) => {
    await load(page);
    const rule = parseDomainRules(domainCSS).get('surface-2')!;
    const want = (n: string) => rule.find((d) => d.name === n)!.value;
    expect(await prop(page, 'domain', '--ai-color-bg')).toBe(want('--ai-color-bg'));
    expect(await prop(page, 'domain', '--ai-color-text')).toBe(want('--ai-color-text'));
    expect(await prop(page, 'bare', '--ai-color-bg')).toBe('');
  });

  test('under forced colors the same element gets none of the domain: no custom property, and the color-scheme of a bare element', async ({ page }) => {
    await page.emulateMedia({ forcedColors: 'active' });
    await load(page);
    expect(await prop(page, 'domain', '--ai-color-bg')).toBe('');
    expect(await prop(page, 'domain', '--ai-color-text')).toBe('');
    expect(await prop(page, 'domain', '--ai-color-input-border')).toBe('');
    const scheme = (id: string) => page.evaluate((i) => getComputedStyle(document.getElementById(i)!).colorScheme, id);
    expect(await scheme('domain')).toBe(await scheme('bare'));
  });
});

test.describe('N7: a dropped edge is zero wide normally and returns its width under forced colors', () => {
  test('by default [data-ai-edge="drop"] is 0 wide and the same border without the attribute keeps its width', async ({ page }) => {
    await load(page);
    expect(await width(page, 'drop')).toBe(0);
    expect(await width(page, 'kept')).toBeGreaterThan(0);
  });

  test('the rule does not leak: only the element with the attribute loses its width', async ({ page }) => {
    await load(page);
    expect(await prop(page, 'drop', '--ai-edge-width')).not.toBe('');
    expect(await prop(page, 'kept', '--ai-edge-width')).toBe('');
  });

  test('under forced colors the dropped edge has the width of a kept one (thin)', async ({ page }) => {
    await page.emulateMedia({ forcedColors: 'active' });
    await load(page);
    const kept = await width(page, 'kept');
    expect(kept).toBeGreaterThan(0);
    expect(await width(page, 'drop')).toBe(kept);
    expect(await prop(page, 'drop', '--ai-edge-width')).toBe('');
  });

  test('the width follows the media state live: forced on then off again', async ({ page }) => {
    await load(page);
    expect(await width(page, 'drop')).toBe(0);
    await page.emulateMedia({ forcedColors: 'active' });
    expect(await width(page, 'drop')).toBeGreaterThan(0);
    await page.emulateMedia({ forcedColors: 'none' });
    expect(await width(page, 'drop')).toBe(0);
  });
});
