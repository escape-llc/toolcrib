import { test, expect } from '@playwright/test';

// Step 2 of #1308 (contract M4, A5): a theme swap is instant. After the dark-mode toggle no CSSTransition exists
// in `document.getAnimations()`, in the frame of the swap or the next one: the swap rule
// (`data-ai-theme-swap`, `transition: none !important`) beats every transition, inline ones included.
//
// Only CSSTransition instances are counted (a CSSAnimation, e.g. a loop, is not a swap artefact).
// The toggle is a programmatic click, after the pointer has settled, so a hover fade of the button itself is not
// mistaken for a swap transition: the theme change is the only style change in the sampled frames.
// The reduced-motion half of #1308's motion e2e is deliberately not in this file yet (its contract is being re-specified).

test('a dark-mode toggle starts no CSS transition', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Open Theme Designer' }).click();
  const toggle = page.getByRole('button', { name: /Light Mode|Dark Mode/ });
  await toggle.hover();

  // Settle: nothing is transitioning before the toggle (the hover fade has finished).
  await expect
    .poll(() => page.evaluate(() => document.getAnimations().filter((a) => a instanceof CSSTransition).length))
    .toBe(0);

  // Premise: transitions are on in this page, so "none started" is not vacuous.
  const someTransitionConfigured = await page.evaluate(() =>
    [...document.querySelectorAll('*')].some((el) => {
      const cs = getComputedStyle(el);
      return cs.transitionProperty !== 'none' && cs.transitionDuration.split(',').some((d) => parseFloat(d) > 0);
    }),
  );
  expect(someTransitionConfigured, 'the page has elements with a real transition configured').toBe(true);

  const result = await toggle.evaluate(async (el) => {
    const surface = () => getComputedStyle(document.documentElement).getPropertyValue('--ai-color-surface').trim();
    const before = surface();
    const count = () => document.getAnimations().filter((a) => a instanceof CSSTransition).map((a) => `${(a as CSSTransition).transitionProperty}`);
    (el as HTMLElement).click();
    const samples = [count()];
    for (let i = 0; i < 2; i++) {
      await new Promise<void>((r) => requestAnimationFrame(() => r()));
      samples.push(count());
    }
    return { before, after: surface(), samples };
  });

  expect(result.after, 'the theme really changed').not.toBe(result.before);
  expect(result.samples, 'CSSTransition properties in the swap frame, frame 1 and frame 2').toEqual([[], [], []]);
});
