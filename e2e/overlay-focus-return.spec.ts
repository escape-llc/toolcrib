import { test, expect, type Page } from '@playwright/test';
import { gotoTab } from './nav';

// Docs say focus returns to the trigger when an overlay closes ("focus returns
// to it on close", Drawer/Popup/Modal props). Base UI does the work, but nothing
// here ever asserted it, so a regression (a trigger swapped for a wrapper that
// can't take focus, a close path that unmounts the trigger) would have been
// silent. One check per overlay family, via the keyboard: open with Enter,
// close with Escape, and the trigger is the active element again.
async function focusReturnsToTrigger(page: Page, tab: string, triggerName: string | RegExp) {
  await page.goto('/');
  await gotoTab(page, 'Catalog', tab);
  // By element + text, not role: an open modal hides its trigger from the accessibility tree.
  const trigger = page.locator('button').filter({ hasText: triggerName }).first();
  await trigger.focus();
  await page.keyboard.press('Enter');
  // Focus has moved into the overlay: it is no longer on the trigger.
  await expect(trigger).not.toBeFocused();
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
}

// C32: a dialog-family overlay closed by Escape or by a close control inside it
// returns focus to the element that had focus when it opened: its trigger, or,
// for an open from the event bus or Ctrl+K, whatever was focused at that moment.
// The Drawer and CommandPalette grid below is exhaustive over open path x close
// path (closing by a palette command, a backdrop press or the bus is out of scope).
const PALETTE_INPUT = 'Type a command or search...';

// Focus is inside the open dialog (document.activeElement is within [role="dialog"]).
async function expectFocusInsideDialog(page: Page) {
  await expect
    .poll(() => page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]')))
    .toBe(true);
}

// The Ctrl+K listener attaches in an effect after mount, so the first press can
// land before it (seen in WebKit). Opening is idempotent: retry until it shows.
async function openPaletteWithShortcut(page: Page) {
  const input = page.getByPlaceholder(PALETTE_INPUT);
  await expect(async () => {
    await page.keyboard.press('Control+k');
    await expect(input).toBeVisible({ timeout: 1000 });
  }).toPass();
}

type Closer = 'Escape' | 'close button';

async function close(page: Page, how: Closer) {
  if (how === 'Escape') {
    await page.keyboard.press('Escape');
  } else {
    // exact: the demo also has a "Close Drawer" button.
    await page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).click();
  }
}

// Re-read the opener by element + text after close (role locators can't see it
// while the overlay is open), then assert the C32 triple.
async function expectFocusReturnsToOpener(page: Page, openerText: string, open: () => Promise<void>, how: Closer) {
  const opener = page.locator('button').filter({ hasText: openerText }).first();
  await opener.focus();
  await open();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expectFocusInsideDialog(page);
  await expect(opener).not.toBeFocused();
  await close(page, how);
  await expect(page.getByRole('dialog')).not.toBeAttached();
  await expect(opener).toBeFocused();
}

test.describe('C32 Drawer returns focus to its opener', () => {
  for (const how of ['Escape', 'close button'] as const) {
    test(`own trigger, closed by ${how}`, async ({ page }) => {
      await page.goto('/');
      await gotoTab(page, 'Catalog', 'Drawer');
      await expectFocusReturnsToOpener(page, 'Open Drawer', () => page.keyboard.press('Enter'), how);
    });

    test(`bus open (theme-editor-panel) returns to the Alert button, closed by ${how}`, async ({ page }) => {
      await page.goto('/');
      await gotoTab(page, 'Catalog', 'Drawer');
      await expectFocusReturnsToOpener(page, 'Open the Theme Designer', () => page.keyboard.press('Enter'), how);
    });
  }
});

test.describe('C32 CommandPalette returns focus to its opener', () => {
  test('bus open from the button, closed by Escape', async ({ page }) => {
    await page.goto('/');
    await gotoTab(page, 'Catalog', 'CommandPalette');
    await expectFocusReturnsToOpener(page, 'Open Command Palette', () => page.keyboard.press('Enter'), 'Escape');
  });

  test('Ctrl+K while the button is focused, closed by Escape', async ({ page }) => {
    await page.goto('/');
    await gotoTab(page, 'Catalog', 'CommandPalette');
    await expectFocusReturnsToOpener(page, 'Open Command Palette', () => openPaletteWithShortcut(page), 'Escape');
  });
});

test('Modal returns focus to its trigger on close', async ({ page }) => {
  await focusReturnsToTrigger(page, 'Modal', 'Open Modal Dialog');
});

test('AlertDialog returns focus to its trigger on close', async ({ page }) => {
  await focusReturnsToTrigger(page, 'AlertDialog', 'Delete Record');
});

test('Popup returns focus to its trigger on close', async ({ page }) => {
  await focusReturnsToTrigger(page, 'Popup', 'Toggle Popup Menu');
});

test('DropdownMenu returns focus to its trigger on close', async ({ page }) => {
  await focusReturnsToTrigger(page, 'DropdownMenu', 'User Actions Menu');
});
