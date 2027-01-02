import { test, expect } from '@playwright/test';
import { MD_MARGIN_REM, SM_MARGIN_REM, readMarginMd } from './margin';

// Covers the responsive-breakpoint theme framework (src/theme/responsive.ts)
// end-to-end, at a real viewport, against demo/main.tsx's own dogfooded
// config (`marginMode: { base: 'sm', lg: 'md' }`). Not testable in
// jsdom by construction: jsdom never evaluates real @media rules against a
// real viewport, so a jsdom test could only assert the generated CSS
// *string* (already covered by src/__tests__/responsive.test.ts), never
// that the browser's cascade actually applies it. Since #1308 A10 the tiers are
// `@media` blocks of ThemeProvider's root variables sheet, after its base rule,
// so the way this feature can silently do nothing is if the variable is also
// set inline on <html>, or declared by another sheet, either of which would win
// over the block. The sheet and inline assertions below exist specifically to
// catch that failure mode, not just to double-check the visible number.

// --ai-margin-md is a calc() over the scale variables (#1206), so the value is
// resolved to rem with a probe element. md is the identity step (0.875rem,
// unchanged from the old `normal`); sm is 0.75 of it (the sm step multiplier).
const BELOW_LG = { width: 900, height: 800 }; // demo's lg threshold is 1024px
const ABOVE_LG = { width: 1280, height: 800 };

test('a responsive marginMode config resolves to its base tier below the configured breakpoint, entirely via CSS -- never inline', async ({ page }) => {
  await page.setViewportSize(BELOW_LG);
  await page.goto('/');

  const result = await readMarginMd(page);
  expect(result.rem).toBeCloseTo(SM_MARGIN_REM, 3);
  // The load-bearing assertions -- see header comment.
  expect(result.inline).toBe('');
  expect(result.root.split('@media')[0]).toContain('--ai-margin-md:');
  expect(result.root).toMatch(/@media \(min-width: 1024px\) \{\s*:where\(:root\) \{[^}]*--ai-margin-md:/);
  expect(result.otherSheets).toEqual([]);
});

test('the same config resolves to its overridden tier above the configured breakpoint, and back again on resize -- live re-matching, not a value baked in once at load', async ({ page }) => {
  await page.setViewportSize(ABOVE_LG);
  await page.goto('/');

  const wide = await readMarginMd(page);
  expect(wide.rem).toBeCloseTo(MD_MARGIN_REM, 3);
  expect(wide.inline).toBe('');

  await page.setViewportSize(BELOW_LG);
  // Poll: the resize re-matches asynchronously.
  await expect.poll(async () => (await readMarginMd(page)).rem).toBeCloseTo(SM_MARGIN_REM, 3);
  expect((await readMarginMd(page)).inline).toBe('');
});
