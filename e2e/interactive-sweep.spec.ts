import { test, expect, Page } from '@playwright/test';
import { demoPages } from './nav';
import { settleAnimations } from './settle';

// A general backstop against the whole CLASS of bug this session found and
// fixed one instance at a time (TabStrip's active-tab fontWeight/divider
// shifting every other tab, Toast's exit animation never playing) — rather
// than adding a bespoke assertion per bug, this sweeps every interactive
// control on every demo tab and checks for two things ANY component could
// get wrong: (1) a console error/exception, and (2) an unrelated sibling
// silently shifting position. Neither test knows anything about which
// component it's checking; both would have caught today's bugs without
// having been written with them in mind, and should catch the next one too.
//
// Deliberately not pixel-screenshot diffing (see the conversation that led
// here): CI runs on ubuntu-latest while this repo is developed on Windows,
// and font/antialiasing differences between the two would make screenshot
// baselines generated locally fail on every CI run for reasons that have
// nothing to do with a real regression. Measuring real DOM/CSS state
// (bounding boxes, console output) is the same approach every other spec in
// this suite already uses, and it's platform-stable.

// Every page of the demo: Overview, the Catalog index and each of its
// component/Systems pages (one live demo per page since issue #624), then
// Kits -- see demoPages in e2e/nav.ts.
// Overlays close basically everything (Modal, Popup, Drawer, AlertDialog,
// DropdownMenu, ContextMenu, Select) on Escape — one key between clicks
// keeps each interaction independent instead of compounding overlay state
// into the next one. Drawer in particular closes via its own JS timer
// (250ms, matching its CSS animation duration) rather than a real
// animationend, so its backdrop <div role="presentation"> — which blocks
// clicks on anything behind it — stays in the DOM for that whole window
// after Escape. A fixed short wait here isn't reliable across every overlay
// type's own close duration, so poll for the backdrop actually being gone
// instead of guessing a delay long enough for the slowest one.
//
// Waits on the overlay surfaces themselves -- the drawer backdrop's test
// point, any dialog, any open popup -- not every [role="presentation"]:
// Skeleton and React Aria's DateInput carry that role permanently, so the
// old selector could never reach 0 on a page showing either, and every
// settle() silently burned its full 2s timeout. That went unnoticed while
// they sat on separate tabs; issue #624's single Catalog page put
// them in every iteration.
//
// Menus count too (#722): a Base UI menu is modal, so while it is open its
// inert backdrop intercepts every click behind it. They weren't listed, so
// settle() thought a still-open menu was closed.
const OPEN_OVERLAY = '[data-ai-testid="drawer-backdrop"], [role="dialog"], [role="alertdialog"], [role="menu"], [data-base-ui-inert], .ai-popup-content';
async function settle(page: Page) {
  // Base UI mounts a popup a frame after the click that opens it. Escape sent
  // before that finds nothing to close and is lost, leaving the menu to open
  // right after and block every later click (#722). Let two frames pass first.
  await page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done())))).catch(() => {});
  await page.keyboard.press('Escape').catch(() => {});
  await expect(page.locator(OPEN_OVERLAY)).toHaveCount(0, { timeout: 2000 }).catch(() => {});
}

// A tab switch replays that panel's own entrance animation/transition;
// clicking mid-transition is exactly the kind of transient instability that
// makes a locator's own actionability retry loop (and, occasionally, the
// click itself) unreliable. One retry after a short pause absorbs that
// without weakening what the click actually proves once it does land.
async function clickRobust(locator: ReturnType<Page['locator']>, timeout = 2000): Promise<boolean> {
  try {
    await locator.click({ timeout });
    return true;
  } catch {
    try {
      await settleAnimations(locator.page());
      await locator.click({ timeout });
      return true;
    } catch {
      return false;
    }
  }
}

// Known, deliberate demo behaviors that legitimately log to console/
// pageerror — not real bugs, so the sweep shouldn't fail on them. Every
// other error still fails the sweep.
const EXPECTED_NOISE = [
  // Component Showcase's "💥 Trigger Error" button deliberately throws
  // (demo/App.tsx's Flaky component) to demonstrate AIErrorBoundary — React
  // logs a caught error to console.error even though it's handled, by
  // design, in every mode including production; this covers both React's
  // own "above error occurred in <Flaky>" boilerplate and the thrown
  // Error's own message.
  /Simulated render crash/,
  /<Flaky>/,
  // Wireframe Gallery's tiles render via <iframe sandbox="" srcDoc={...}> —
  // an intentionally maximally-restrictive sandbox (static, inert
  // wireframes only), so the browser's own "script blocked" enforcement is
  // the sandbox working as designed, not a bug.
  /Blocked script execution in 'about:srcdoc'/,
  // Component Showcase's <Avatar src="https://broken-image-url.example/...">
  // deliberately demonstrates the fallback-on-load-failure behavior.
  /broken-image-url\.example/,
  /ERR_NAME_NOT_RESOLVED/,
  // WebKit's own wording for the same broken-image DNS failure above --
  // Chromium logs "net::ERR_NAME_NOT_RESOLVED", WebKit logs "Could not
  // resolve hostname" instead. Same deliberate demo behavior, different
  // engine's error string; found running this suite against webkit for
  // the first time.
  /Could not resolve hostname/,
];
const isExpectedNoise = (text: string): boolean => EXPECTED_NOISE.some(re => re.test(text));

// A click that navigates (a link-like demo control, a command) would leave
// the rest of this page's sweep clicking on a different page -- put it back.
async function stayOn(page: Page, hash: string, go: () => Promise<void>) {
  if (new URL(page.url()).hash !== hash) await go();
}

// The ~95 pages are dealt round-robin into SWEEP_SHARDS independent tests,
// each with its own timeout. One serial test used about 60% of its 300s on a
// quiet machine and went over on a loaded WebKit runner (#722), failing with
// no page to blame. Every page is still swept exactly once; page i goes to
// shard i % SWEEP_SHARDS, so a new page lands in a shard on its own.
const SWEEP_SHARDS = 8;

for (let shard = 0; shard < SWEEP_SHARDS; shard++) {
test(`no console errors while clicking through every interactive control on every page (shard ${shard + 1}/${SWEEP_SHARDS})`, async ({ page }) => {
  // A hard ceiling per shard, so a genuine hang fails rather than running forever.
  test.setTimeout(300_000);
  const errors: string[] = [];
  page.on('console', msg => {
    if (msg.type() === 'error' && !isExpectedNoise(msg.text())) errors.push(msg.text());
  });
  page.on('pageerror', err => {
    if (!isExpectedNoise(err.message)) errors.push(err.message);
  });

  await page.goto('/');

  const pages = await demoPages(page);
  for (const { go } of pages.filter((_, i) => i % SWEEP_SHARDS === shard)) {
    await go();
    // Lets the panel's own entrance transition finish before the sweep
    // starts clicking through it — mid-transition is exactly when a
    // locator's actionability check ("stable" — the element's bounding box
    // must stop moving between consecutive frames) is most likely to be
    // fighting the animation itself rather than a real problem.
    await settleAnimations(page);
    await settle(page);
    const hash = new URL(page.url()).hash;

    const scope = page.getByTestId('main-content-scroll');
    const count = await scope.locator('button:visible:not([disabled])').count();

    for (let i = 0; i < count; i++) {
      // Re-queried fresh every iteration (not a snapshotted handle list) —
      // a prior click in this same loop can legitimately add/remove
      // buttons (opening a Popup adds its own close button, a fired toast
      // adds a dismiss button), so indices only stay meaningful against a
      // live, re-evaluated locator.
      const btn = scope.locator('button:visible:not([disabled])').nth(i);
      // A .count() check first, not straight into clickRobust() -- found
      // for real once the Data Table's "Delete Selected" started actually
      // removing rows (issue #329): deleting ~15 rows removes ~15 checkbox
      // buttons in one click, leaving later indices in this page's frozen
      // `count` stale. `.count()` resolves near-instantly with no
      // actionability retry loop, so a genuinely-gone element costs
      // milliseconds instead of clickRobust()'s two full click timeouts.
      if ((await btn.count()) === 0) continue;
      let clicked = await clickRobust(btn);
      // A click that fails while an overlay is still open is that overlay's
      // doing, not the control's: close it and try once more. Skipping on, with
      // the overlay still up, made every remaining control on the page burn two
      // full click timeouts (~4.3s each) before being skipped too (#722).
      if (!clicked && (await page.locator(OPEN_OVERLAY).count()) > 0) {
        await settle(page);
        clicked = await clickRobust(btn);
      }
      if (!clicked) continue; // detached/obscured by the time its turn came up — skip, not a failure
      await settle(page);
      await stayOn(page, hash, go);
    }
  }

  expect(errors, `console errors during interactive sweep (shard ${shard + 1}/${SWEEP_SHARDS}):\n${errors.join('\n')}`).toEqual([]);
});
}

// Sharded like the sweep above, for the same reason and with the same dealing:
// walking every page's cards in one test took ~170s on CI WebKit by itself, and
// being a single test it set the floor for how short a CI shard could get.
for (let shard = 0; shard < SWEEP_SHARDS; shard++) {
test(`interacting with one card's own control never shifts a sibling card's position (shard ${shard + 1}/${SWEEP_SHARDS})`, async ({ page }) => {
  // Same reasoning as the sweep above's own timeout: this walks every card
  // on every page, taking a fresh boundingBox() per card per interaction.
  test.setTimeout(300_000);
  await page.goto('/');

  const pages = await demoPages(page);
  for (const { label, go } of pages.filter((_, i) => i % SWEEP_SHARDS === shard)) {
    await go();
    await settleAnimations(page);
    await settle(page);
    const hash = new URL(page.url()).hash;

    const scope = page.getByTestId('main-content-scroll');
    // Card's own root div carries data-ai-layout-auto unconditionally
    // ('true' or 'false') — a reliable marker for "this is a Card
    // boundary" without needing a dedicated testid on every Card in the
    // demo.
    const cards = scope.locator(':scope > * [data-ai-layout-auto], :scope > [data-ai-layout-auto]');
    const cardCount = await cards.count();
    if (cardCount < 2) continue; // nothing to compare a shift against

    // Which cards sit inside which, taken before any click: a card nested in
    // the target (the Spec Sheet's state cards) legitimately goes with it when
    // the target's own collapser closes, so it is not a sibling.
    const nested = await cards.evaluateAll(els => els.map(outer => els.map(inner => outer !== inner && outer.contains(inner))));

    for (let target = 0; target < cardCount; target++) {
      // A fresh box for every card right before this interaction — not the
      // page's very first snapshot — since an earlier iteration's
      // interaction on a DIFFERENT card may have legitimately grown that
      // card's own height (e.g. it left an Accordion expanded), which
      // pushes later content down the page. That's normal document flow,
      // not the bug this test guards against, so only X/width are checked
      // below (a horizontal shift is never legitimate document flow the
      // way a vertical one can be) — see TabStrip's own fix for exactly
      // this failure mode.
      const before: Record<number, { x: number; width: number }> = {};
      for (let i = 0; i < cardCount; i++) {
        const box = await cards.nth(i).boundingBox();
        before[i] = { x: box?.x ?? 0, width: box?.width ?? 0 };
      }

      const control = cards.nth(target).locator('button:visible:not([disabled]):not([role="tab"])').first();
      if ((await control.count()) === 0) continue;
      if (!(await clickRobust(control))) continue;
      await settle(page);
      if (new URL(page.url()).hash !== hash) {
        await go(); // navigated away (see stayOn); nothing on this page to compare
        continue;
      }

      // The target holds cards of its own (the Spec Sheet's States collapser,
      // which closes them): the page is left changed and the indexes stop
      // lining up with `before`. Nothing to compare; toggle it back and wait for
      // the cards to return, so the next target sees the page as it was.
      if (nested[target].some(Boolean)) {
        await clickRobust(control);
        await expect.poll(() => cards.count()).toBe(cardCount);
        await settle(page);
        continue;
      }

      for (let i = 0; i < cardCount; i++) {
        if (i === target || nested[target][i]) continue; // this card's own growth/shrink is expected, and so is its contents'
        const box = await cards.nth(i).boundingBox();
        expect(box?.x, `page "${label}", card ${i} x-position after interacting with card ${target}`).toBeCloseTo(before[i].x, 0);
        expect(box?.width, `page "${label}", card ${i} width after interacting with card ${target}`).toBeCloseTo(before[i].width, 0);
      }
    }
  }
});
}