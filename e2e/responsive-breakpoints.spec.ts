import { test, expect } from '@playwright/test';

// LAWS.md T34 (issue #1126), real-browser half. demo/main.tsx already sets a
// responsive config with no app change needed: `marginMode: { base: 'compact', lg: 'normal' }`
// (the only responsive config the demo can set; other tiers cannot be exercised
// without changing the app, which this spec deliberately does not do).
//
// Oracle: CSS Media Queries 4, `(min-width: N)` is inclusive, so the lg tier
// (1024, design contract) applies at 1024 and not at 1023. No other tier is
// configured, so the value must stay at base at every other edge and above lg
// must stay at the lg value. Values: src/theme/margin.ts 'compact' / 'normal'.
//
// No fixed sleeps: toHaveCSS polls the computed custom property until it holds.

const COMPACT_MARGIN_MD = '0.625rem';
const NORMAL_MARGIN_MD = '0.875rem';

const EDGES: Array<[number, string]> = [
  [639, COMPACT_MARGIN_MD],
  [640, COMPACT_MARGIN_MD],
  [767, COMPACT_MARGIN_MD],
  [768, COMPACT_MARGIN_MD],
  [1023, COMPACT_MARGIN_MD],
  [1024, NORMAL_MARGIN_MD],
  [1279, NORMAL_MARGIN_MD],
  [1280, NORMAL_MARGIN_MD],
];

test('the demo responsive marginMode tier flips exactly at its breakpoint (1023 -> 1024), and nothing else flips at the other edges', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  const root = page.locator('html');
  await expect(root).toHaveCSS('--ai-margin-md', NORMAL_MARGIN_MD);

  for (const [width, expected] of EDGES) {
    await page.setViewportSize({ width, height: 800 });
    await expect(root, `viewport ${width}px`).toHaveCSS('--ai-margin-md', expected);
    // The inline style must never shadow the @media rule.
    expect(await root.evaluate(el => el.style.getPropertyValue('--ai-margin-md'))).toBe('');
  }
});
