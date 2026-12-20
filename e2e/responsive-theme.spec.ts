import { test, expect } from '@playwright/test';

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
const MD_MARGIN_REM = 0.875;
const SM_MARGIN_REM = 0.75 * MD_MARGIN_REM;
const BELOW_LG = { width: 900, height: 800 }; // demo's lg threshold is 1024px
const ABOVE_LG = { width: 1280, height: 800 };

async function readMarginMd(page: import('@playwright/test').Page) {
  // ThemeProvider applies its CSS variables from a plain useEffect (not
  // useLayoutEffect), scheduled through React's own Scheduler after the
  // initial paint -- a real, if usually narrow, race against however fast
  // this test reads state right after goto. Chromium's own load-event
  // timing happened to leave enough of a gap for this to never matter in
  // practice; WebKit's doesn't -- found for real the first time this suite
  // ran against a second browser engine. Wait for the variable to actually
  // be populated before reading it, rather than trusting goto() alone.
  await page.waitForFunction(() => getComputedStyle(document.documentElement).getPropertyValue('--ai-margin-md').trim() !== '');
  return page.evaluate(() => {
    const probe = document.createElement('div');
    probe.style.marginLeft = 'var(--ai-margin-md)';
    document.body.appendChild(probe);
    const px = parseFloat(getComputedStyle(probe).marginLeft);
    probe.remove();
    return {
      rem: px / parseFloat(getComputedStyle(document.documentElement).fontSize),
      inline: document.documentElement.style.getPropertyValue('--ai-margin-md').trim(),
      // The provider's root sheet: the base tier in its root rule, the others in its `@media` blocks.
      root: document.getElementById('toolcrib-root-variables')!.textContent!,
      otherSheets: Array.from(document.querySelectorAll('style[id^="toolcrib-"]'))
        .filter((el) => el.id !== 'toolcrib-root-variables' && el.textContent!.includes('--ai-margin-md:'))
        .map((el) => el.id),
    };
  });
}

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
