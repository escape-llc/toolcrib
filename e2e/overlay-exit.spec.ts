/**
 * Step 3 of #1308, the two exit laws (contract and rulings R3, R4).
 *
 *  - L-exit: from the close request until the popup leaves the DOM, in every frame, every element from the popup to
 *    `<body>` keeps the `data-ai-*` attributes and inline `--ai-*` declarations it had while open, and the computed
 *    `--ai-*` values on the popup do not change. State attributes are not covered.
 *  - L-exit-shape: a popup that flipped by collision keeps the four computed corner radii it had while open, until
 *    it is removed. The anchor's corners are T81's and are not read here.
 *
 * Sources outside the code: step 3 of #1308; owner rulings R3, R4 (a closing element does not change shape; the
 * open popup's own radii are the expected ones); CSS custom properties and `getComputedStyle`.
 *
 * Seams (test-author):
 *  - The fixture is demo/harness/overlay-exit.html: one overlay per page, surface separation on, and
 *    `overrides.subtheme` on every overlay that accepts it.
 *  - Motion is emulated as `no-preference`, and the three duration tokens are stretched so an exit spans enough
 *    frames to be sampled on a loaded runner.
 *  - The popup is the element with the dialog, alertdialog, menu, listbox or tooltip role; the toast root for a
 *    toast. `Popup`, `HoverCard` and the date picker's popover have none of those roles (their popup is
 *    `role="presentation"`), so theirs is the open popup element Base UI marks focusable.
 *  - Shape: the radii are read on every element from that popup to `<body>`, so whichever of them paints the
 *    popup's corners is covered.
 */
import { test, expect, type Page } from '@playwright/test';

test.use({ viewport: { width: 1000, height: 700 }, contextOptions: { reducedMotion: 'no-preference' } });

interface Overlay {
  name: string;
  open: (page: Page) => Promise<void>;
  /** CSS selector of the popup element. */
  popup: string;
  close: (page: Page) => Promise<void>;
}

const trigger = (page: Page) => page.getByRole('button', { name: 'Open', exact: true });
const clickOpen = (page: Page) => trigger(page).click();
const escape = (page: Page) => page.keyboard.press('Escape');
const outside = (page: Page) => page.mouse.click(940, 40);
const away = (page: Page) => page.mouse.move(940, 40, { steps: 4 });
const BASE_POPUP = '[data-base-ui-focusable][data-open]';

const OVERLAYS: Overlay[] = [
  { name: 'modal', open: clickOpen, popup: '[role="dialog"]', close: escape },
  { name: 'alertdialog', open: clickOpen, popup: '[role="alertdialog"]', close: escape },
  { name: 'drawer', open: clickOpen, popup: '[role="dialog"]', close: escape },
  { name: 'popup', open: clickOpen, popup: BASE_POPUP, close: escape },
  { name: 'hovercard', open: page => page.getByRole('link', { name: 'Open' }).hover(), popup: BASE_POPUP, close: away },
  { name: 'tooltip', open: page => trigger(page).hover(), popup: '[role="tooltip"]', close: away },
  { name: 'dropdown', open: clickOpen, popup: '[role="menu"]', close: outside },
  { name: 'contextmenu', open: page => page.getByText('Open', { exact: true }).click({ button: 'right' }), popup: '[role="menu"]', close: outside },
  { name: 'select', open: page => page.getByRole('combobox').click(), popup: '[role="listbox"]', close: outside },
  {
    name: 'combobox',
    open: async page => {
      await page.getByRole('combobox').click();
      await page.keyboard.press('ArrowDown');
    },
    popup: '[role="listbox"]',
    close: outside,
  },
  { name: 'datepicker', open: page => page.getByRole('button', { name: /Open calendar/ }).click(), popup: BASE_POPUP, close: escape },
  { name: 'toast', open: clickOpen, popup: '.ai-toast-root', close: page => page.locator('.ai-toast-root button').last().click() },
];

/** Every overlay whose corners follow the side it actually opened on (the readers of `useActualPopoverSide`). */
const FLIPPING = ['popup', 'dropdown', 'combobox', 'datepicker'];

interface Frame {
  /** The signature of every element from the popup to body. */
  chain: string[];
  /** Computed `--ai-*` values on the popup. */
  vars: Record<string, string>;
  /** The four corner radii of every element from the popup to body. */
  radii: string[];
  /** A state attribute says this element is closing. */
  closing: boolean;
}

interface Recording {
  open: Frame;
  frames: Frame[];
  removed: boolean;
  side: string | null;
}

/** Opens the overlay, waits for its entrance to end, and starts recording one `Frame` per animation frame. */
async function openAndRecord(page: Page, overlay: Overlay, at: 'top' | 'bottom') {
  await page.goto(`/demo/harness/overlay-exit.html?case=${overlay.name}&at=${at}`);
  await page.addStyleTag({
    content: ':root { --ai-duration-fast: 600ms !important; --ai-duration-normal: 600ms !important; --ai-duration-slow: 600ms !important; }',
  });
  await overlay.open(page);
  const popup = page.locator(overlay.popup).first();
  await popup.waitFor({ state: 'visible' });
  await expect
    .poll(() => page.evaluate(() => document.getAnimations().filter(a => a.playState === 'running').length), {
      message: 'the entrance has finished',
    })
    .toBe(0);
  await popup.evaluate(el => {
    const chain = () => {
      const out: Element[] = [];
      for (let n: Element | null = el; n; n = n === document.body ? null : n.parentElement) out.push(n);
      return out;
    };
    const signature = (n: Element) => {
      const attrs = [...n.attributes].filter(a => a.name.startsWith('data-ai-')).map(a => `${a.name}=${a.value}`);
      const style = (n as HTMLElement).style;
      const vars = Array.from({ length: style.length }, (_, i) => style.item(i))
        .filter(p => p.startsWith('--ai-'))
        .map(p => `${p}: ${style.getPropertyValue(p).trim()}`);
      return `<${n.tagName.toLowerCase()}> ${attrs.sort().join(' ')} {${vars.sort().join('; ')}}`;
    };
    const names = new Set<string>();
    const read = () => {
      const cs = getComputedStyle(el);
      for (let i = 0; i < cs.length; i++) if (cs[i].startsWith('--ai-')) names.add(cs[i]);
      const nodes = chain();
      return {
        chain: nodes.map(signature),
        vars: Object.fromEntries([...names].map(p => [p, cs.getPropertyValue(p).trim()])),
        radii: nodes.map(n => {
          const s = getComputedStyle(n);
          return [s.borderTopLeftRadius, s.borderTopRightRadius, s.borderBottomRightRadius, s.borderBottomLeftRadius].join(' ');
        }),
        closing: nodes.some(n => n.hasAttribute('data-closed') || n.hasAttribute('data-ending-style')),
      };
    };
    const recording = {
      open: read(),
      frames: [] as ReturnType<typeof read>[],
      removed: false,
      side: chain().map(n => n.getAttribute('data-side')).find(s => s !== null) ?? null,
    };
    (window as unknown as { __exit: typeof recording }).__exit = recording;
    const tick = () => {
      if (!el.isConnected) {
        recording.removed = true;
        return;
      }
      recording.frames.push(read());
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

/** Requests the close and returns the recording once the popup has left the DOM. */
async function closeAndCollect(page: Page, overlay: Overlay): Promise<Recording> {
  // At least one open frame is recorded before the request.
  await page.waitForFunction(() => (window as unknown as { __exit: Recording }).__exit.frames.length > 0);
  await overlay.close(page);
  await page.waitForFunction(() => (window as unknown as { __exit: Recording }).__exit.removed, undefined, { timeout: 10_000 });
  const recording = await page.evaluate(() => (window as unknown as { __exit: Recording }).__exit);
  expect(recording.frames.length, 'sampled frames').toBeGreaterThan(0);
  expect(recording.frames.filter(f => f.closing).length, 'frames sampled while closing (the exit is animated)').toBeGreaterThanOrEqual(2);
  return recording;
}

const byName = (name: string) => {
  const found = OVERLAYS.find(o => o.name === name);
  if (!found) throw new Error(`no overlay named ${name}`);
  return found;
};

test.describe('L-exit: a closing overlay keeps its attributes and variables', () => {
  for (const overlay of OVERLAYS) {
    test(overlay.name, async ({ page }) => {
      await openAndRecord(page, overlay, 'top');
      const { open, frames } = await closeAndCollect(page, overlay);

      expect(open.chain.length, 'elements from the popup to body').toBeGreaterThan(1);
      expect(Object.keys(open.vars).length, 'computed --ai- properties on the popup').toBeGreaterThan(50);
      // Something on the portal chain can be lost: a stamp or an inline declaration.
      expect(open.chain.filter(s => /data-ai-|--ai-/.test(s)).length, 'stamped elements on the chain').toBeGreaterThan(0);

      const changed: string[] = [];
      frames.forEach((frame, i) => {
        if (frame.chain.join('\n') !== open.chain.join('\n')) {
          changed.push(`frame ${i}: chain\n  ${frame.chain.join('\n  ')}\n was\n  ${open.chain.join('\n  ')}`);
        }
        const names = new Set([...Object.keys(open.vars), ...Object.keys(frame.vars)]);
        const vars = [...names].filter(n => (frame.vars[n] ?? '') !== (open.vars[n] ?? ''));
        if (vars.length) changed.push(`frame ${i}: ${vars.slice(0, 4).map(n => `${n}: ${open.vars[n]} -> ${frame.vars[n]}`).join('; ')}`);
      });
      expect(changed.slice(0, 5), `${changed.length} change(s) during the exit`).toEqual([]);
    });
  }
});

test.describe('L-exit-shape: a flipped popup keeps its corners until it is removed', () => {
  for (const name of FLIPPING) {
    test(name, async ({ page }) => {
      const overlay = byName(name);
      await openAndRecord(page, overlay, 'bottom');
      const { open, frames, side } = await closeAndCollect(page, overlay);

      expect(side, 'the popup flipped to the top').toBe('top');
      // The flipped shape is observable: some element of the popup has a squared and a rounded corner.
      const shaped = open.radii.filter(r => new Set(r.split(' ')).size > 1);
      expect(shaped.length, `elements with unlike corners, among ${open.radii.join(' | ')}`).toBeGreaterThan(0);

      const changed = frames.flatMap((f, i) =>
        f.radii.join(' | ') === open.radii.join(' | ') ? [] : [`frame ${i}: ${f.radii.join(' | ')}`]
      );
      expect(changed.slice(0, 5), `open radii ${open.radii.join(' | ')}; ${changed.length} frame(s) differ`).toEqual([]);
    });
  }
});
