import { expect, type Page } from '@playwright/test';

/**
 * Waits for every finite animation and transition on the page to finish
 * (the real completion signal, not a sleep), after letting the browser start
 * the ones a just-made change has queued (see the two-frame wait below).
 * color-contrast reads the pixels' current colors, and a rect read
 * mid-entrance is a moving target, so an overlay still fading in (opacity
 * ramping 0 to 1), a color mid-transition or a panel still sliding in
 * measures wrong. Infinite animations (spinners, shimmer) are skipped by
 * default: they never finish.
 *
 * It does not cover ResizeObserver-driven re-layout: a change that only
 * starts an animation after a later commit can be missed. Callers that
 * measure such a value read it until two consecutive reads agree.
 */
export async function settleAnimations(page: Page, { skipInfinite = true }: { skipInfinite?: boolean } = {}): Promise<void> {
  await page.evaluate(async skip => {
    // Two frames first: a transition (e.g. an overlay's fade-in from
    // Base UI's starting style) only exists as an Animation object once the
    // browser has run a style recalc after the state change. Asked
    // immediately after a click, getAnimations() is still empty, "nothing to
    // wait for" is the wrong answer, and the scan lands mid-fade. WebKit on
    // a loaded CI runner showed it every time.
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    const pending = () =>
      document
        .getAnimations()
        .filter(
          a =>
            a.effect &&
            a.playState !== 'finished' &&
            // An infinite animation never finishes, so awaiting it would hang;
            // with skipInfinite off the caller has asked to wait on it anyway.
            (!skip || a.effect.getComputedTiming().iterations !== Infinity)
        );
    for (let i = 0; i < 5 && pending().length > 0; i++) {
      await Promise.all(pending().map(a => a.finished.catch(() => undefined)));
    }
  }, skipInfinite);
}

/**
 * Jumps every animation and transition on the page to its end, synchronously
 * (no rAF, no await in the page function), so it is safe on a page with
 * JavaScript disabled, where a snapshot must not race a running animation.
 * Finite ones are finished, ones that cannot finish (infinite) are cancelled,
 * and it repeats because a finished color transition on a parent can start
 * another on each child that inherits it. On return no animation's `playState`
 * is not `'finished'`; if some remain after 100 passes the calling test fails.
 * Use `settleAnimations` instead when the change that animates was just made
 * (it also waits for the transition to exist).
 */
export async function finishAnimations(page: Page): Promise<void> {
  const left = await page.evaluate(() => {
    let running = 0;
    for (let pass = 0; pass < 100; pass++) {
      void document.body.offsetHeight;
      const animations = document.getAnimations().filter(a => a.playState !== 'finished');
      running = animations.length;
      if (!running) break;
      for (const a of animations) {
        try {
          a.finish();
        } catch {
          a.cancel();
        }
      }
    }
    return running;
  });
  expect(left, `${left} animations still running after 100 passes`).toBe(0);
}
