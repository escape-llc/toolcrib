import { test, expect, type Locator, type Page } from '@playwright/test';
import { gotoTab } from './nav';

// #1159: a button that becomes `disabled` while focused (or an element that
// unmounts) drops keyboard focus to <body>. Prev/Next style controls must
// stay focusable at the end of their range (aria-disabled, no `disabled`).
// jsdom cannot model focus loss, so this drives the real keyboard in
// Chromium and WebKit.
//
// Each control is tagged with a marker attribute first, so "the same element
// is still focused" also fails if the control was unmounted and re-created.
// Waits are `expect(...).toPass()` polls on the control's own state, never
// fixed sleeps.

const MARK = 'data-e2e-pager-mark';

async function mark(control: Locator) {
  await control.evaluate((el, attr) => el.setAttribute(attr, '1'), MARK);
}

/** Focus `control` and press Enter until it reports aria-disabled="true". */
async function driveToLimit(page: Page, control: Locator) {
  await mark(control);
  await control.focus();
  await expect(async () => {
    await page.keyboard.press('Enter');
    await expect(control).toHaveAttribute('aria-disabled', 'true', { timeout: 1000 });
  }).toPass({ timeout: 20_000 });
}

async function expectStillFocused(page: Page, control: Locator) {
  const focused = page.locator(':focus');
  await expect(focused).toHaveAttribute(MARK, '1');
  expect(await page.evaluate(() => document.activeElement === document.body)).toBe(false);
  await expect(control).toBeFocused();
  await expect(control).toHaveAttribute('aria-disabled', 'true');
  await expect(control).not.toHaveAttribute('disabled', /.*/);
}

/** One more Enter at the limit changes nothing: `stateOf` is read before and after. */
async function expectFurtherEnterIsNoop(page: Page, control: Locator, stateOf: () => Promise<unknown>) {
  const before = await stateOf();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Space');
  await expect.poll(stateOf).toEqual(before);
  await expect(control).toBeFocused();
}

test.describe('Pagination (#1159)', () => {
  const setup = async (page: Page) => {
    await page.goto('/');
    await gotoTab(page, 'Catalog', 'Pagination');
    // The catalog shows three synced Pagination rows; the first is enough.
    const nav = page.locator('#cat-Pagination').getByRole('navigation', { name: 'Pagination' }).first();
    const currentPage = () => nav.locator('[aria-current="page"]').first().getAttribute('aria-label');
    return { nav, currentPage };
  };

  test('Next keeps focus at the last page', async ({ page }) => {
    const { nav, currentPage } = await setup(page);
    const next = nav.getByLabel('Next page');
    await driveToLimit(page, next);
    await expectStillFocused(page, next);
    await expectFurtherEnterIsNoop(page, next, currentPage);
  });

  test('Previous keeps focus at the first page', async ({ page }) => {
    const { nav, currentPage } = await setup(page);
    await driveToLimit(page, nav.getByLabel('Next page'));
    const prev = nav.getByLabel('Previous page');
    await driveToLimit(page, prev);
    await expectStillFocused(page, prev);
    await expectFurtherEnterIsNoop(page, prev, currentPage);
  });
});

test.describe('Carousel (#1159)', () => {
  // NEEDS A DEMO HOOK: the Catalog's Carousel demo uses `loop`, which can
  // never reach an end, so it needs a second, non-looping, non-autoplay
  // Carousel wrapped in <div data-ai-testid="carousel-finite"> (see report).
  const setup = async (page: Page) => {
    await page.goto('/');
    await gotoTab(page, 'Catalog', 'Carousel');
    const root = page.locator('[data-ai-testid="carousel-finite"]');
    const selected = () => root.locator('[role="tab"][aria-selected="true"]').getAttribute('aria-label');
    return { root, selected };
  };

  test('Next keeps focus on the last slide', async ({ page }) => {
    const { root, selected } = await setup(page);
    const next = root.getByLabel('Next slide');
    await driveToLimit(page, next);
    await expectStillFocused(page, next);
    await expectFurtherEnterIsNoop(page, next, selected);
  });

  test('Previous keeps focus on the first slide', async ({ page }) => {
    const { root, selected } = await setup(page);
    await driveToLimit(page, root.getByLabel('Next slide'));
    const prev = root.getByLabel('Previous slide');
    await driveToLimit(page, prev);
    await expectStillFocused(page, prev);
    await expectFurtherEnterIsNoop(page, prev, selected);
  });
});

test.describe('Stepper (#1159)', () => {
  const setup = async (page: Page) => {
    await page.goto('/');
    await gotoTab(page, 'Catalog', 'Stepper');
    const stepper = page.locator('#cat-Stepper');
    const activeStep = () => stepper.locator('[role="tab"][aria-current="step"]').textContent();
    return { stepper, activeStep };
  };

  // The demo's Profile step has a formId whose Form is invalid until a name is
  // typed, so Next becomes blocked after one press.
  test('Next keeps focus when forward navigation is blocked by an invalid step form', async ({ page }) => {
    const { stepper, activeStep } = await setup(page);
    const next = stepper.getByRole('button', { name: 'Next' });
    await driveToLimit(page, next);
    await expectStillFocused(page, next);
    await expectFurtherEnterIsNoop(page, next, activeStep);
  });

  test('Back keeps focus on the first step', async ({ page }) => {
    const { stepper, activeStep } = await setup(page);
    await driveToLimit(page, stepper.getByRole('button', { name: 'Next' }));
    const back = stepper.getByRole('button', { name: 'Back' });
    await driveToLimit(page, back);
    await expectStillFocused(page, back);
    await expectFurtherEnterIsNoop(page, back, activeStep);
  });
});

test.describe('Filmstrip (#1159)', () => {
  const setup = async (page: Page) => {
    // Narrow enough that the 10-frame strip overflows and shows its arrows.
    await page.setViewportSize({ width: 480, height: 800 });
    await page.goto('/');
    await gotoTab(page, 'Catalog', 'Filmstrip');
    const root = page.locator('#cat-Filmstrip');
    const strip = root.getByRole('listbox');
    const scrollLeft = () => strip.evaluate(el => Math.round(el.scrollLeft));
    return { root, scrollLeft };
  };

  test('the right arrow that holds focus stays mounted at the end, then unmounts after focus leaves', async ({ page }) => {
    const { root, scrollLeft } = await setup(page);
    const right = root.getByRole('button', { name: /scroll filmstrip right/i });
    await driveToLimit(page, right);
    await expectStillFocused(page, right);
    await expectFurtherEnterIsNoop(page, right, scrollLeft);

    // The last thumbnail is already in view at the end, so moving focus there
    // does not scroll the strip and re-enable the arrow.
    await root.getByRole('option').last().focus();
    await expect(right).toHaveCount(0);
  });

  test('the left arrow that holds focus stays mounted at the start, then unmounts after focus leaves', async ({ page }) => {
    const { root, scrollLeft } = await setup(page);
    await driveToLimit(page, root.getByRole('button', { name: /scroll filmstrip right/i }));
    const left = root.getByRole('button', { name: /scroll filmstrip left/i });
    await driveToLimit(page, left);
    await expectStillFocused(page, left);
    await expectFurtherEnterIsNoop(page, left, scrollLeft);

    await root.getByRole('option').first().focus();
    await expect(left).toHaveCount(0);
  });
});
