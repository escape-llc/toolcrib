import { test, expect } from '@playwright/test';
import { gotoTab } from './nav';

// Real layout is the only place autosize can be proven: jsdom has no
// scrollHeight, so Textarea.test.tsx drives the measured fallback with a
// stub. Both engines here support CSS `field-sizing: content`, so each test
// runs twice: natively, and with CSS.supports forced to false so the measured
// fallback (the path older browsers take) runs in a real engine too. Both must
// grow with each line, cap at maxRows, scroll beyond it, and shrink on clear.

for (const mode of ['field-sizing', 'measured fallback'] as const) {
  test(`Textarea autosize grows with lines, caps at maxRows, then scrolls (${mode})`, async ({ page }) => {
    if (mode === 'measured fallback') {
      await page.addInitScript(() => {
        const supports = CSS.supports.bind(CSS);
        CSS.supports = ((...args: [string, string?]) => (args[0] === 'field-sizing' ? false : supports(...(args as [string])))) as typeof CSS.supports;
      });
    }
    await page.goto('/');
    await gotoTab(page, 'Catalog', 'Textarea');
    const ta = page.getByRole('textbox', { name: 'Comment' });
    await ta.scrollIntoViewIfNeeded();
    await expect.poll(() => ta.evaluate(el => (el as HTMLElement).style.getPropertyValue('field-sizing'))).toBe(mode === 'field-sizing' ? 'content' : '');

    const metrics = () => ta.evaluate(el => {
      const t = el as HTMLTextAreaElement;
      return { height: t.getBoundingClientRect().height, scrolls: t.scrollHeight > t.clientHeight + 1 };
    });

    const empty = (await metrics()).height;
    await ta.fill('one\ntwo\nthree\nfour');
    await expect.poll(async () => (await metrics()).height).toBeGreaterThan(empty);
    const four = (await metrics()).height;

    await ta.fill('1\n2\n3\n4\n5\n6');
    await expect.poll(async () => (await metrics()).height).toBeGreaterThan(four);
    const six = (await metrics()).height;
    expect((await metrics()).scrolls).toBe(false);

    // Past maxRows (6): height stays put and the content scrolls.
    await ta.fill('1\n2\n3\n4\n5\n6\n7\n8\n9\n10');
    await expect.poll(async () => (await metrics()).scrolls).toBe(true);
    expect(Math.abs((await metrics()).height - six)).toBeLessThan(2);

    // Clearing it shrinks back to the minimum.
    await ta.fill('');
    await expect.poll(async () => (await metrics()).height).toBeCloseTo(empty, 0);
  });
}
