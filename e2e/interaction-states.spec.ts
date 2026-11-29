import { test, expect } from '@playwright/test';
import { gotoTab } from './nav';

// Covers interactionStyles.ts's `.ai-btn`/`.ai-tab-trigger` rules — none of
// this is expressible in jsdom (see e2e/README.md).

test('hover tints a .ai-btn background via a live color-mix(), not a precomputed value', async ({ page }) => {
  await page.goto('/');

  const anyButton = page.locator('button.ai-btn').first();
  await anyButton.waitFor({ state: 'visible' });

  const before = await anyButton.evaluate(el => getComputedStyle(el).backgroundColor);
  await anyButton.hover();
  const after = await anyButton.evaluate(el => getComputedStyle(el).backgroundColor);

  expect(after).not.toBe(before);
});

test('real keyboard Tab navigation shows a :focus-visible ring on the first .ai-btn reached', async ({ page }) => {
  await page.goto('/');

  // No mouse interaction before this — Chromium's :focus-visible heuristic
  // suppresses the ring after recent pointer input, so the *order* here
  // (keyboard-only, from a fresh load) is what makes this assertion mean
  // anything.
  let found: { outlineStyle: string; matches: boolean } | null = null;
  for (let i = 0; i < 15 && !found; i++) {
    await page.keyboard.press('Tab');
    const info = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      if (!el || !el.classList.contains('ai-btn')) return null;
      return {
        outlineStyle: getComputedStyle(el).outlineStyle,
        matches: el.matches(':focus-visible'),
      };
    });
    if (info) found = info;
  }

  expect(found).not.toBeNull();
  expect(found!.matches).toBe(true);
  expect(found!.outlineStyle).toBe('solid');

  // outline-style alone no longer distinguishes focused/unfocused (it's
  // unconditionally 'solid' now -- see interactionStyles.ts's own comment);
  // outline-color actually being the real ring colour, not transparent, is
  // what proves the ring is genuinely visible here. outline-color
  // *transitions* on --ai-transition-duration-normal (220ms floor, issue
  // #411), not a snap, so this can't be read synchronously in the loop
  // above.
  //
  // De-flaked (issue #413): a fixed `waitForTimeout(150)` here raced that
  // 220ms transition directly -- under real CI scheduling (WebKit
  // specifically), 150ms of wall-clock time isn't a reliable proxy for
  // "the transition has produced a non-transparent value yet," so this
  // flaked repeatedly. `expect(...).not.toHaveCSS(...)` is a Playwright
  // web-first assertion -- it polls the real computed style until the
  // condition holds or its own timeout elapses, so it resolves the moment
  // the fade has progressed enough rather than sampling at a guessed
  // instant, the same "wait for a real signal, not a wall-clock guess"
  // principle this repo's own animationend-listener e2e tests already
  // establish elsewhere (see toast-animation.spec.ts).
  await expect(page.locator(':focus')).not.toHaveCSS('outline-color', 'rgba(0, 0, 0, 0)');
});

test('a mouse click does NOT leave a :focus-visible ring behind (matches native browser behavior)', async ({ page }) => {
  await page.goto('/');

  const anyButton = page.locator('button.ai-btn').first();
  await anyButton.click();

  // outline-style is now unconditionally 'solid' (see interactionStyles.ts's
  // own comment on why -- it lets outline-color fade in/out via transition
  // instead of the ring snapping on/off, since outline-style itself can't
  // smoothly interpolate). The actual "no visible ring" signal is now
  // outline-color staying transparent, not outline-style being 'none'.
  const outlineColor = await anyButton.evaluate(el => getComputedStyle(el).outlineColor);
  expect(outlineColor).toBe('rgba(0, 0, 0, 0)');
});

// Issue #1034 (WCAG 2.4.7): controls that reset their outline need a visible
// keyboard focus indicator of their own.
const TRANSPARENT = 'rgba(0, 0, 0, 0)';

// Puts focus on `target` by real keyboard navigation. A script focus() after a
// key press matches :focus-visible in Chromium but not in Linux WebKit (see
// AGENTS.md's Base UI testing notes), so focus the target, step back with
// Shift+Tab, then Tab onto it: Tab navigation matches :focus-visible in every
// engine. Text-editable elements (date segments) always match, so they don't
// need this.
async function tabOnto(page: import('@playwright/test').Page, target: import('@playwright/test').Locator) {
  await target.focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await expect(target).toBeFocused();
}

test('an Accordion trigger shows a focus ring on keyboard focus', async ({ page }) => {
  await page.goto('/');
  await gotoTab(page, 'Catalog', 'Accordion');

  const trigger = page.locator('.ai-accordion-trigger').first();
  await expect(trigger).toBeVisible();
  await expect(trigger).toHaveCSS('outline-color', TRANSPARENT);
  await tabOnto(page, trigger);
  await expect(trigger).not.toHaveCSS('outline-color', TRANSPARENT);
  await expect(trigger).toHaveCSS('outline-style', 'solid');
});

test('the collapsed Breadcrumb ellipsis shows a focus ring on keyboard focus', async ({ page }) => {
  await page.goto('/');
  await gotoTab(page, 'Catalog', 'Breadcrumb');
  // Middle crumbs collapse into the ellipsis menu only once the trail
  // overflows; the web-first assertion below polls until the resize lands.
  await page.setViewportSize({ width: 360, height: 800 });

  const ellipsis = page.getByRole('button', { name: 'Show hidden breadcrumb items' }).first();
  await expect(ellipsis).toBeVisible();
  await tabOnto(page, ellipsis);
  // `all: unset` leaves outline-color at currentcolor, so the style is the
  // real signal that a ring is declared at all.
  await expect(ellipsis).toHaveCSS('outline-style', 'solid');
  await expect(ellipsis).not.toHaveCSS('outline-color', TRANSPARENT);
});

test('the focused date segment shows its own focus indicator', async ({ page }) => {
  await page.goto('/');
  await gotoTab(page, 'Catalog', 'DatePicker');

  const segments = page.getByRole('spinbutton');
  const month = segments.first();
  const day = segments.nth(1);
  await expect(month).toBeVisible();
  await expect(month).toHaveCSS('outline-style', 'none');
  await page.keyboard.press('Shift');
  await month.focus();
  await expect(month).toBeFocused();
  await expect(month).toHaveCSS('outline-style', 'solid');
  await expect(month).not.toHaveCSS('outline-color', TRANSPARENT);
  // Moving to the next segment moves the indicator with it.
  await page.keyboard.press('Tab');
  await expect(day).toBeFocused();
  await expect(day).toHaveCSS('outline-style', 'solid');
  await expect(month).toHaveCSS('outline-style', 'none');
});

test(':active applies the animation slice\'s --ai-active-transform press feedback', async ({ page }) => {
  await page.goto('/');

  const anyButton = page.locator('button.ai-btn').first();
  const box = await anyButton.boundingBox();
  expect(box).not.toBeNull();

  const idle = await anyButton.evaluate(el => getComputedStyle(el).transform);
  await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
  await page.mouse.down();
  const pressed = await anyButton.evaluate(el => getComputedStyle(el).transform);
  await page.mouse.up();

  expect(pressed).not.toBe(idle);
});
