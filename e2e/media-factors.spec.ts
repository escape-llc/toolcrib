import { test, expect, type Page } from '@playwright/test';
import { gotoTab } from './nav';

// Step 2b of #1308 (amendment A10: `@media` is a factor of the theme model), in a real browser. jsdom never evaluates
// a media query against a real viewport or a real `prefers-reduced-motion`, so the cascade claim (L-media) is checked
// here at the two factors the unit tests can only simulate with an evaluator: R (motion) and W (viewport).
//
// Oracles: the contract text (A3 + A10 + R1: under 'auto' and an OS that asks to reduce, the durations are `0s` and
// `--ai-motion-on` is `0`; the Spinner's own loop token `--ai-duration-loop-spin` is `0.8s` at every point and its
// animation keeps running, owner Q1) and the demo's own responsive config (demo/main.tsx: `marginMode: { base: 'sm',
// lg: 'md' }`, lg = 1024px; the existing fixture of e2e/responsive-theme.spec.ts). Widths 600 and 1100 sit inside the
// base tier and the lg tier. `--ai-margin-md` is md = 0.875rem, sm = 0.75 of it.

const rootVar = (page: Page, name: string) =>
  page.evaluate((n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim(), name);

/** `220ms` -> 220, `0s` -> 0, `0.8s` -> 800. */
const toMs = (v: string) => {
  const m = /^(\d*\.?\d+)(ms|s)$/.exec(v);
  if (!m) throw new Error(`not a duration: ${JSON.stringify(v)}`);
  return m[2] === 's' ? Number(m[1]) * 1000 : Number(m[1]);
};

test("with the OS asking to reduce motion and reducedMotion 'auto', the durations are 0s and the switch is 0; the Spinner keeps its loop", async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => getComputedStyle(document.documentElement).getPropertyValue('--ai-duration-normal').trim() !== '');

  // Premise: without the preference the page is NOT in the zero form, so "0s" below is the media block's doing.
  expect(toMs(await rootVar(page, '--ai-duration-normal')), 'no preference: a real duration').toBeGreaterThan(0);
  expect(await rootVar(page, '--ai-motion-on')).toBe('1');

  // The media query re-evaluates live (no reload): this is the cascade at R = reduce.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect.poll(() => rootVar(page, '--ai-duration-normal')).toBe('0s');
  expect(await rootVar(page, '--ai-duration-fast')).toBe('0s');
  expect(await rootVar(page, '--ai-duration-slow')).toBe('0s');
  expect(await rootVar(page, '--ai-motion-on')).toBe('0');

  // The Spinner's loop token is not zeroed, and its animation is running.
  await gotoTab(page, 'Catalog', 'Spinner');
  const spinner = page.locator('#cat-Spinner [role="status"]').first();
  await expect(spinner).toBeVisible();
  expect(await spinner.evaluate((el) => getComputedStyle(el).getPropertyValue('--ai-duration-loop-spin').trim())).toBe('0.8s');
  await expect
    .poll(() =>
      spinner.evaluate((el) =>
        el
          .getAnimations({ subtree: true })
          .filter((a) => a instanceof CSSAnimation && a.playState === 'running')
          .map((a) => a.effect?.getComputedTiming().duration),
      ),
    )
    .toContain(800);

  // And back: the preference is a factor, not a one-way switch.
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect.poll(() => rootVar(page, '--ai-motion-on')).toBe('1');
  expect(toMs(await rootVar(page, '--ai-duration-normal'))).toBeGreaterThan(0);
});

// ---- W: a responsive section resolves to its tier's value ----------------------------------------------------------
const MD_MARGIN_REM = 0.875;
const SM_MARGIN_REM = 0.75 * MD_MARGIN_REM;

async function readMarginMd(page: Page) {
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
      root: document.getElementById('toolcrib-root-variables')?.textContent ?? '',
    };
  });
}

for (const [width, rem, tier] of [[600, SM_MARGIN_REM, 'base'], [1100, MD_MARGIN_REM, 'lg']] as const) {
  test(`at ${width}px wide a responsive margin resolves to its ${tier} tier, from the one root sheet and never inline`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/');
    const r = await readMarginMd(page);
    expect(r.rem).toBeCloseTo(rem, 3);
    expect(r.inline).toBe('');
    // L-one-sheet: the variable's whole section is in the root sheet, with its tier block (no separate responsive sheet).
    expect(r.root).toContain('--ai-margin-md:');
    expect(r.root).toMatch(/@media\s*\(\s*min-width:\s*1024px\s*\)/);
    expect(await page.evaluate(() => document.getElementById('toolcrib-responsive-theme'))).toBeNull();
  });
}
