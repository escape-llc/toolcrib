import { test, expect } from '@playwright/test';

// LAWS.md T34 (issue #1126), real-browser half. demo/main.tsx already sets a
// responsive config with no app change needed: `marginMode: { base: 'sm', lg: 'md' }`
// (the only responsive config the demo can set; other tiers cannot be exercised
// without changing the app, which this spec deliberately does not do).
//
// Oracle: CSS Media Queries 4, `(min-width: N)` is inclusive, so the lg tier
// (1024, design contract) applies at 1024 and not at 1023. No other tier is
// configured, so the value must stay at base at every other edge and above lg
// must stay at the lg value. Values: src/theme/margin.ts, the 'md' step is the
// identity (0.875rem margin-md, unchanged from the old `normal`) and 'sm' is
// 0.75 of it (the scale's step multiplier for sm).
//
// --ai-margin-md is a calc() over the scale variables, so each check resolves it
// to a length with a probe element. No fixed sleeps: expect.poll re-reads until
// the value holds.

const MD_MARGIN_REM = 0.875;
const SM_MARGIN_REM = 0.75 * MD_MARGIN_REM;

const EDGES: Array<[number, number]> = [
  [639, SM_MARGIN_REM],
  [640, SM_MARGIN_REM],
  [767, SM_MARGIN_REM],
  [768, SM_MARGIN_REM],
  [1023, SM_MARGIN_REM],
  [1024, MD_MARGIN_REM],
  [1279, MD_MARGIN_REM],
  [1280, MD_MARGIN_REM],
];

async function marginMdRem(page: import('@playwright/test').Page): Promise<number> {
  return page.evaluate(() => {
    const probe = document.createElement('div');
    probe.style.marginLeft = 'var(--ai-margin-md)';
    document.body.appendChild(probe);
    const px = parseFloat(getComputedStyle(probe).marginLeft);
    probe.remove();
    return px / parseFloat(getComputedStyle(document.documentElement).fontSize);
  });
}

test('the demo responsive marginMode tier flips exactly at its breakpoint (1023 -> 1024), and nothing else flips at the other edges', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  const root = page.locator('html');
  await expect.poll(() => marginMdRem(page)).toBeCloseTo(MD_MARGIN_REM, 3);

  for (const [width, expected] of EDGES) {
    await page.setViewportSize({ width, height: 800 });
    await expect.poll(() => marginMdRem(page), { message: `viewport ${width}px` }).toBeCloseTo(expected, 3);
    // The inline style must never shadow the @media rule.
    expect(await root.evaluate(el => el.style.getPropertyValue('--ai-margin-md'))).toBe('');
  }
});
