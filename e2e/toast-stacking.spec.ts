import { test, expect, type Locator, type Page } from '@playwright/test';
import { gotoTab } from './nav';
import { settleAnimations } from './settle';

type DOMRectJSON = { top: number; bottom: number; left: number; right: number; width: number; height: number };

const toastTops = (toasts: Locator) => toasts.evaluateAll(els => els.map(el => el.getBoundingClientRect().top));

/**
 * Reads a measurement that settles after a ResizeObserver callback, a
 * setState and a transform transition: settle, read, settle, read, until two
 * consecutive reads are equal (bounded by the poll timeout). settleAnimations
 * alone can run before the commit that starts the transition and find nothing
 * to wait for, so one read is not trusted.
 */
async function stableRead<T>(page: Page, read: () => Promise<T>): Promise<T> {
  let previous: string | undefined;
  let stable: T | undefined;
  await expect
    .poll(async () => {
      await settleAnimations(page);
      const current = await read();
      const key = JSON.stringify(current);
      const same = key === previous;
      previous = key;
      if (same) stable = current;
      return same;
    })
    .toBe(true);
  return stable as T;
}

// Real-browser confirmation of the "toasts jerk around instead of smoothly
// transitioning" fix -- complements src/__tests__/Toast.test.tsx's own
// jsdom suite (which already covers the underlying --stack-offset
// arithmetic exhaustively, using an estimated height since jsdom has no
// ResizeObserver/layout engine to measure a real one). The things only a
// real browser can prove: a toast's own height is actually measured (not
// just the estimate), the resulting stackOffset is applied as a real
// `transform: translateY(...)`, and dismissing one toast makes the
// remaining ones visibly move to new Y positions rather than snapping.
//
// Also the thing that actually caught useAdaptiveSize's own portal-timing
// bug (fixed alongside this): the FIRST toast ever mounted never got its
// real height measured at all (rootRef.current was still null on that
// hook's very first effect run, since the toast root portals into a
// Viewport that's itself still being set up in the same commit) -- every
// OTHER toast's stackOffset kept computing off the stale
// TOAST_ESTIMATED_HEIGHT_PX fallback for it forever, which this spec's own
// early failures (a 20-30px position mismatch after dismissing the first
// toast) is what actually surfaced, not code review.

test('multiple toasts stack at distinct Y positions, and dismissing one moves the rest into its place', async ({ page }) => {
  await page.goto('/');
  await gotoTab(page, 'Toast Subsystem');

  const fireInfo = page.getByRole('button', { name: 'Fire Info Toast', exact: true });
  await fireInfo.click();
  await fireInfo.click();
  await fireInfo.click();

  const toasts = page.locator('[data-ai-testid="toast-item"]');
  await expect(toasts).toHaveCount(3);

  // Real measured Y positions (getBoundingClientRect, not the CSS variable
  // directly) -- proves the transform is actually being applied and
  // rendered, not just present as an inert style value. ResizeObserver
  // reports each toast's REAL height after the mount, then the layout
  // settles, so read until two consecutive reads agree.
  const yPositions = await stableRead(page, () => toastTops(toasts));
  const [yTop, yMiddle, yBottom] = yPositions;
  expect(yMiddle).toBeGreaterThan(yTop);
  expect(yBottom).toBeGreaterThan(yMiddle);

  // Dismiss the topmost (first-added) toast -- the other two should slide
  // up into its place. Re-query after dismissal since the closed toast is
  // removed from the DOM once its own exit animation finishes.
  await toasts.first().locator('button[aria-label="Dismiss toast"]').click();
  await expect(toasts).toHaveCount(2, { timeout: 2000 });
  // The transform transition (--ai-toast-stack-duration, 260ms default) has
  // to finish before the positions are the settled ones, and before it
  // finishes they are mid-flight. Poll the asserted positions (same 3px
  // tolerance as before, for ordinary sub-pixel layout/font-metric variance
  // between the two measurements, not a precision this fix needs to hit
  // exactly): the remaining two toasts (previously middle/bottom) now occupy
  // the original top/middle slots.
  await expect
    .poll(async () => {
      const newYPositions = await toastTops(toasts);
      return Math.abs(newYPositions[0] - yTop) < 3 && Math.abs(newYPositions[1] - yMiddle) < 3;
    })
    .toBe(true);
});

// Regression for a real Gemini-caught bug on this fix's first pass:
// translateY(positive) always moves an element DOWN in screen space
// regardless of whether it's anchored via `top` or `bottom` -- a bottom-
// anchored stack needs a NEGATED offset to stack upward, away from the
// bottom edge, instead of further down/off-screen underneath it. The
// jsdom suite only ever checked the numeric magnitude of --stack-offset,
// never real layout, so it couldn't have caught this on its own -- only a
// real browser measurement (this test) proves each toast is actually
// ABOVE the one below it, not overlapping/off-screen.
test('a bottom-anchored stack stacks upward -- each earlier toast sits ABOVE the one below it, not off-screen', async ({ page }) => {
  await page.goto('/');
  await gotoTab(page, 'Toast Subsystem');

  await page.getByRole('combobox', { name: 'Toast Anchor Position:' }).click();
  await page.getByRole('option', { name: 'Bottom Right' }).click();

  const fireInfo = page.getByRole('button', { name: 'Fire Info Toast', exact: true });
  await fireInfo.click();
  await fireInfo.click();
  await fireInfo.click();

  const toasts = page.locator('[data-ai-testid="toast-item"]');
  await expect(toasts).toHaveCount(3);

  // DOM order matches insertion order; for a bottom anchor the LAST
  // inserted toast sits closest to the bottom edge (the smallest `top`,
  // i.e. highest on screen among the three -- no, largest `top`/lowest on
  // screen -- see the assertions below for the actual, verified direction)
  // and every earlier one stacks progressively ABOVE it.
  const viewportHeight = page.viewportSize()!.height;
  const yPositions = await stableRead(page, () => toastTops(toasts));
  const [yFirst, ySecond, yThird] = yPositions;

  // The bug this regresses: a positive (un-negated) offset would push
  // these below the viewport entirely instead of stacking upward.
  yPositions.forEach(y => expect(y).toBeLessThan(viewportHeight));
  // Third (most recent) is closest to the bottom edge; first (oldest) is
  // highest on screen -- each earlier toast has a SMALLER `top` than the
  // one added after it.
  expect(yFirst).toBeLessThan(ySecond);
  expect(ySecond).toBeLessThan(yThird);
});

// Regression for a real bug found by frame-by-frame measurement, not by
// reading the code or by any of this file's own before/after position
// assertions above (which only ever check the SETTLED state, so they
// couldn't have caught this either): the shared .ai-focus-ring class
// (interactionStyles.ts) sets its own `transition` shorthand. `transition`
// doesn't merge across rules -- the cascade picks ONE winning declaration
// for the whole property -- so Toast's own `transition: transform ...` rule
// has to beat it (by specificity since #1308; by `!important` before), and
// has to re-include outline-color's own transition, so winning that cascade
// doesn't cost the focus ring its fade. When .ai-focus-ring's rule won
// outright, every stack-offset change applied with NO transition at all: an
// instant snap, not motion. jsdom cannot observe
// this at all (confirmed directly: getComputedStyle(el).transitionProperty
// on an injected-stylesheet attribute-selector rule comes back as the
// bare initial value 'all', not the real cascaded result).
//
// Asserts the actual CSS mechanism directly (computed transitionProperty/
// transitionDuration), not inferred smoothness from position sampling --
// a frame-sampling version of this test was tried first and is
// deliberately NOT what shipped: it depends on how many real animation
// frames the browser/CI runner actually delivers during the transition
// window, which is neither controlled nor guaranteed (confirmed via a
// real CI run: reliable on Chromium, flaky on WebKit under CI load, where
// coarser frame delivery undercounts "partial steps" for a transition
// that's genuinely smooth, just sampled too sparsely to prove it that
// way). Checking the computed style is resolution-independent -- it
// proves the fix's actual mechanism is in effect regardless of how many
// frames happen to land during any single test run.
test('a stacked toast\'s transform transition includes BOTH outline-color and transform, not just one overriding the other', async ({ page }) => {
  await page.goto('/');
  await gotoTab(page, 'Toast Subsystem');

  const fireInfo = page.getByRole('button', { name: 'Fire Info Toast', exact: true });
  await fireInfo.click();
  await fireInfo.click();
  // The second toast must be mounted before nth(1) is read; evaluate
  // auto-waits for it, but say so explicitly.
  await expect(page.locator('[data-ai-testid="toast-item"]')).toHaveCount(2);

  const toastEl = page.locator('[data-ai-testid="toast-item"]').nth(1);
  const { transitionProperty, transitionDuration } = await toastEl.evaluate(el => {
    const cs = getComputedStyle(el);
    return { transitionProperty: cs.transitionProperty, transitionDuration: cs.transitionDuration };
  });

  // Both properties present in the SAME winning declaration -- if
  // .ai-focus-ring's rule had won instead (the regressed
  // state), transitionProperty would be just "outline-color", with no
  // "transform" entry at all.
  const properties = transitionProperty.split(',').map(s => s.trim());
  expect(properties).toContain('outline-color');
  expect(properties).toContain('transform');
  // A real, non-zero duration on transform specifically (not "0s" from
  // some other rule filling in a default) -- transitionDuration entries
  // line up positionally with transitionProperty's own list.
  const durations = transitionDuration.split(',').map(s => s.trim());
  const transformDuration = durations[properties.indexOf('transform')];
  expect(transformDuration).not.toBe('0s');

  // Issue #417: a frame-sampling "does the position actually move"
  // supplement used to live here, on top of the computed-style assertions
  // above. Removed -- it was always documented as best-effort, not primary
  // evidence, and kept flaking on WebKit (confirmed repeatedly, including
  // after the e2e matrix split gave WebKit its own dedicated runner --
  // this is real per-transition frame-delivery variance, not shared-runner
  // contention) for zero real marginal coverage: once transform is
  // confirmed present in the winning transition-property list with a real
  // non-zero duration (both asserted above), a real browser reliably
  // animates the resulting value change -- there's no known browser
  // behavior where duration+property are correctly set but no visual
  // interpolation occurs. Follows AGENTS.md's own "wait for a real signal,
  // never a time/frame-count guess" e2e rule.
});

// Regression for a real, live-reported bug: a bottom/right-anchored toast
// rendered near the TOP of the screen instead of near the bottom, clipped
// off the top edge ("the bottom edge starts off the bottom of the page.
// the first toast is clipped"). Root cause, confirmed via Chrome DevTools
// Protocol's CSS.getMatchedStylesForNode (not guessed): the toast's own
// `bottom`/`right` inset reused TOAST_VIEWPORT_PADDING, whose
// `--ai-padding-xl` resolves to a two-value, padding-shorthand-style
// string ("1rem 1.5rem") -- syntactically INVALID for a single-length
// property. Per the CSS Custom Properties spec, an invalid-at-computed-
// value-time `var()` substitution falls back the WHOLE declaration to the
// property's own initial value (`auto`), silently, with no console
// warning -- so `bottom`/`right` fell back to `auto` while the opposite,
// unset side's own initial `auto` won instead, pinning the toast near the
// top-left regardless of the selected anchor. jsdom cannot observe this
// (see Toast.test.tsx's own INSET assertions, which check the inline
// style STRING, not resolved CSS validity) -- only a real browser's own
// CSS engine actually evaluates whether a substituted value is valid for
// the property it lands in.
test('a bottom-right-anchored toast renders near the bottom-right of the viewport, not clipped at the top', async ({ page }) => {
  await page.goto('/');
  await gotoTab(page, 'Toast Subsystem');

  await page.getByRole('combobox', { name: 'Toast Anchor Position:' }).click();
  await page.getByRole('option', { name: 'Bottom Right' }).click();

  await page.getByRole('button', { name: 'Fire Info Toast', exact: true }).click();
  const toast = page.locator('[data-ai-testid="toast-item"]').first();
  await expect(toast).toBeVisible();

  const viewportSize = page.viewportSize()!;
  // The entrance animation is still moving the rect: read it once it is stable.
  const rect = await stableRead(page, () => toast.evaluate(el => el.getBoundingClientRect().toJSON() as DOMRectJSON));

  // The bug this regresses would have put the toast within a few px of
  // the TOP edge instead -- assert it's actually near the BOTTOM, within
  // a generous tolerance for the ~1rem inset plus stacking transform.
  expect(viewportSize.height - rect.bottom).toBeLessThan(64);
  expect(viewportSize.width - rect.right).toBeLessThan(64);
  // And not clipped off the top -- fully within the viewport vertically.
  expect(rect.top).toBeGreaterThan(0);
});

// Regression for issue #379: addToast used to re-sort the whole toasts
// array by priority on every insert, so a low/medium-priority toast fired
// FIRST could end up stacked visually below a higher-priority toast fired
// LATER. Toasts now always stack in FIFO (insertion) order -- priority
// still independently controls duration/stickiness (a real, unrelated
// urgent-toast behavior, confirmed still intact below via the 📌 sticky
// indicator), just not stacking position.
test('toasts stack in FIFO order regardless of priority -- a medium-priority toast fired first stays ahead of a later urgent one', async ({ page }) => {
  await page.goto('/');
  await gotoTab(page, 'Toast Subsystem');

  await page.getByRole('button', { name: 'Fire Info Toast', exact: true }).click();
  await page.getByRole('button', { name: 'Fire Urgent Error Toast', exact: true }).click();
  await expect(page.locator('[data-ai-testid="toast-item"]')).toHaveCount(2);

  const messages = await page.locator('[data-ai-testid="toast-item"]').allTextContents();
  expect(messages).toHaveLength(2);
  expect(messages[0]).toContain('Informational message');
  expect(messages[1]).toContain('Critical System Failure');
  // Priority's own, unrelated effect (stickiness) is still intact.
  expect(messages[1]).toContain('📌');
});
