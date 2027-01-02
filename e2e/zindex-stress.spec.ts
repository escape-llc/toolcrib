import { test, expect } from '@playwright/test';
import { gotoTab } from './nav';

// Adversarial stress test for the Z_INDEX scale (src/theme/zIndex.ts) --
// prompted directly by a self-audit finding that the scale's guarantee had
// never actually been tested against the two ways it's most likely to fail
// in practice: two instances of the *same* overlay type stacked on top of
// each other, and several *different* overlay types open simultaneously
// (the scale's real reason to exist). Belongs in e2e/, not the Vitest
// suite, for the same reason as every other spec here (see e2e/README.md)
// -- real stacking order is a genuine browser paint-pipeline question
// (elementFromPoint, computed z-index against real siblings), not
// something jsdom can answer.
//
// The first run of this test found nested same-tier instances got an
// *identical* numeric z-index, correct stacking depending entirely on
// portal/DOM append order rather than a real guarantee. That's now fixed
// by useStackedZIndex (src/theme/zIndexStack.tsx) -- this test asserts the
// stronger, current guarantee directly.

test('two nested Modals get strictly increasing z-index, not a tie', async ({ page }) => {
  await page.goto('/');
  await gotoTab(page, 'Catalog', 'Modal');
  await page.getByRole('button', { name: 'Open Modal Dialog' }).click();

  const outerContent = page.locator('[data-ai-testid="modal-container"]').first();
  await outerContent.waitFor({ state: 'visible' });

  await page.getByRole('button', { name: 'Open Nested Modal' }).click();

  const containers = page.locator('[data-ai-testid="modal-container"]');
  await expect(containers).toHaveCount(2);

  const [outerZ, innerZ] = await containers.evaluateAll((els) =>
    els.map((el) => Number(getComputedStyle(el).zIndex))
  );

  // useStackedZIndex's actual guarantee, checked directly: the second
  // Modal instance registers at a strictly higher depth than the first,
  // so its base z-index alone already clears the first instance's content
  // offset (base + 1) -- no tie anywhere, not dependent on DOM order.
  expect(innerZ).toBeGreaterThan(outerZ);

  // Despite the tie, real stacking must still put the nested dialog on top
  // -- confirmed via the browser's actual paint order (elementFromPoint at
  // a point inside both dialogs' bounding boxes), not just DOM/portal
  // append order assumed to correlate with it.
  const innerBox = await containers.nth(1).boundingBox();
  if (!innerBox) throw new Error('nested modal has no bounding box');
  const topElementIsInner = await page.evaluate(
    ({ x, y }) => {
      const el = document.elementFromPoint(x, y);
      const inner = document.querySelectorAll('[data-ai-testid="modal-container"]')[1];
      return inner.contains(el);
    },
    { x: innerBox.x + innerBox.width / 2, y: innerBox.y + innerBox.height / 2 }
  );
  expect(topElementIsInner).toBe(true);

  // Escape closes only the top (nested) dialog, leaving the parent open --
  // reconfirms AGENTS.md's prior manual finding as a standing, automated
  // regression rather than a one-time check. A brief settle wait between
  // the two Escape presses is required, not just defensive: Modal has no
  // custom Escape handler of its own, relying entirely on the Dialog's
  // built-in dismissable-layer stack (which tracks which mounted dialog is
  // currently "top" and should receive the keydown). React removing the
  // nested dialog's DOM node (what toHaveCount(1) alone confirms) and
  // the internal layer-stack bookkeeping registering that removal
  // are two different things -- confirmed for real: on a real CI runner
  // (ubuntu-latest, headless Chromium), firing the second Escape
  // immediately after the count-1 assertion passed twice in a row without
  // ever closing the parent, reproducibly, while the identical sequence
  // never failed locally. This wait is closing a real, confirmed race
  // between those two facts, not papering over a flaky assertion.
  // Base UI marks the parent popup `data-nested-dialog-open` while a nested
  // dialog is open: it is there now, so waiting for it to go is not vacuous.
  const nestedOpenParent = page.locator('[data-nested-dialog-open]');
  await expect(nestedOpenParent.first()).toBeAttached();
  await page.keyboard.press('Escape');
  await expect(containers).toHaveCount(1);
  // Replaces a fixed 200ms sleep for the layer-stack race above: the parent
  // stopped reporting a nested dialog and focus is back on the trigger that
  // opened the nested one (Base UI's default final focus), so the parent is
  // the top layer again. Checked at --repeat-each=20 in Chromium and WebKit
  // and 20 more in Chromium under CPU throttling rate 6: no failures.
  await expect(nestedOpenParent).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Open Nested Modal' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(containers).toHaveCount(0);
});

test('a Toast fired from inside an open Modal stacks above it, per Z_INDEX.TOAST > Z_INDEX.MODAL', async ({ page }) => {
  // Deliberately not DropdownMenu/ContextMenu paired with anything else --
  // a menu is modal while open (Base UI blocks pointer interaction outside
  // it and traps focus), so "two
  // different overlay types open at once" isn't achievable with a
  // Menu-family component as one of the two. Toast is: it doesn't take
  // focus or hide the page, so it's the one overlay type that can
  // genuinely coexist with any other. The demo's own Modal
  // instance already fires one from its "Confirm" button without closing
  // itself, which is what this test drives.
  await page.goto('/');
  await gotoTab(page, 'Catalog', 'Modal');
  await page.getByRole('button', { name: 'Open Modal Dialog' }).click();

  const modal = page.locator('[data-ai-testid="modal-container"]');
  await modal.waitFor({ state: 'visible' });

  await page.getByRole('button', { name: 'Confirm' }).click();
  await expect(modal).toBeVisible(); // Confirm doesn't close the dialog -- both are genuinely open together.

  const toast = page.locator('[data-ai-testid="toast-item"]').filter({ hasText: 'Action confirmed!' });
  await toast.waitFor({ state: 'visible' });

  // Z_INDEX.TOAST is applied to the Viewport (the toast item's real,
  // portal-direct parent -- see Toast.tsx's own comment on why there's no
  // per-toast wrapper div), not the individual toast item itself.
  const toastViewport = toast.locator('..');

  const [modalZ, toastZ] = await Promise.all([
    modal.evaluate((el) => Number(getComputedStyle(el).zIndex)),
    toastViewport.evaluate((el) => Number(getComputedStyle(el).zIndex)),
  ]);

  // The scale's actual ordering claim, checked directly rather than assumed
  // from the constants file alone.
  expect(toastZ).toBeGreaterThan(modalZ);

  // And real paint order agrees with the numbers, not just the CSS values.
  const toastBox = await toast.boundingBox();
  if (!toastBox) throw new Error('toast has no bounding box');
  const topElementIsToast = await page.evaluate(
    ({ x, y }) => {
      const el = document.elementFromPoint(x, y);
      return el?.textContent?.includes('Action confirmed!') ?? false;
    },
    { x: toastBox.x + toastBox.width / 2, y: toastBox.y + toastBox.height / 2 }
  );
  expect(topElementIsToast).toBe(true);
});
