import { test, expect } from '@playwright/test';
import { gotoTab } from './nav';

// Guards against a real regression: TabStrip.Trigger used to render the
// active tab with a heavier fontWeight (700 vs 500) than every inactive
// tab, and hid the divider line next to whichever tab was active/adjacent —
// both are width-changing side effects of `activeId`, so clicking any tab
// shifted every other tab's x-position by several pixels (measured up to
// ~13px in a real browser before the fix), and — since the filmstrip's own
// scroll-arrow buttons react to its measured content width via
// useAdaptiveSize/checkScroll — could also spuriously reveal/hide the
// scroll arrows purely from switching tabs. Reported directly as "jarring."
// Not reproducible in jsdom (no real font metrics/layout), only a real
// browser (see e2e/README.md's "real CSS resolution" scope).
test('clicking a tab does not shift any tab\'s x-position', async ({ page }) => {
  await page.goto('/');
  // The Catalog's own TabStrip demo (3 tabs). Every sidebar group is a
  // single page since issue #624, so the page-level strip is hidden and no
  // longer has tabs to click between.
  await gotoTab(page, 'Catalog', 'TabStrip');

  const tabs = page.locator(`#cat-TabStrip [role="tablist"]`).first().locator('[role="tab"]');
  const count = await tabs.count();
  expect(count).toBeGreaterThan(2);

  const before: (number | undefined)[] = [];
  for (let i = 0; i < count; i++) {
    before.push((await tabs.nth(i).boundingBox())?.x);
  }

  await tabs.nth(2).click();
  // Nothing is meant to change in this window: a fixed sleep is allowed for a
  // negative check. It only gives any (incorrect) width-driven reflow or
  // scroll-arrow toggle time to show up, which is what a regression would do.
  await page.waitForTimeout(300);

  for (let i = 0; i < count; i++) {
    const afterX = (await tabs.nth(i).boundingBox())?.x;
    expect(afterX, `tab ${i} x-position after click`).toBeCloseTo(before[i] ?? 0, 0);
  }
});
