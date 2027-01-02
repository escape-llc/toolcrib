# Testing

Index: [AGENTS.md](../AGENTS.md). Read this before adding or changing any test. Read [TEST_FIRST.md](TEST_FIRST.md) in full first if the change adds or changes tests.

## Test-first by independent authors (standing policy)

Set by the maintainer (#1073). **Before starting any change that adds or changes tests, read `contributing/TEST_FIRST.md` in full; it is the procedure.** The "Testing" section below works inside it. Binding on every session:

- **No self-affirming tests.** A test's expected answer comes from outside the code under test (an owner ruling, a spec section, an independent tool, a reference implementation, a mathematical law), and its author did not write and does not see that code.
- **Roles are separate.** The orchestrating session is the *arbiter*: it settles the proposal, briefs agents, rules on disputes and merges, and never writes both the tests and the code of one change. A *test author* subagent writes tests from the proposal and exported interfaces and shows they fail for the right reason. A different *implementer* subagent makes them pass and never edits a test, helper or fixture.
- **The contract is reviewed before any test exists, on every change.** A read-only *source auditor* checks each concrete claim in the contract (paths, counts, names, readers of shared tables, the tests that pin old values) and its premise against current source; a failed premise goes back to the owner. This step caught the most defects in the theme-scale campaign, where half of all defects entered through the contract. The arbiter also runs every CI check that can run locally (including `npm run test-bundle-size`).
- **Disputes are settled on proof**, never "the code does this". A real disagreement goes to a fresh, read-only *third agent* given both proofs; the arbiter records the ruling.
- **One agent per working tree**, each committing only its own paths.

`TEST_FIRST.md` has the full sequence, oracle sources, dispute procedure, hygiene rules, and what every brief must name.

## Testing

Write tests for anything you add: pure `src/theme`/`src/eventBus` logic and component behavior in `src/__tests__/`, CLI `lib/` functions in `cli/test/`. Match the existing file's conventions. `npm test` (root) must pass, plus `cd cli && npm test` / `cd mcp && npm test` when that package is touched; `TEST_FIRST.md` step 5 lists every check a change must pass. CI also runs `check-manifest`, `check-docs` and `check-index` before packaging a release.

`cli/` has its own `package.json`/`node_modules`, independent of root, deliberately: it is a standalone published npm package, and merging `node_modules` (npm/pnpm workspaces) risks a phantom dependency, `cli/` resolving something only because the toolkit's react/vite tree hoists it, working locally and breaking for every `npm install -g toolcrib` user. Nothing automated guards this for `cli/` the way `build-release.js` validates the toolkit's source, so the isolation is the safety net. Do not merge them without adding that check first.

### Mandatory: a co-located test for any component whose spread ordering matters

Any component that spreads `{...props}` (or `cloneElement`s a child) and computes a value that must win over a consumer's same-named prop gets a co-located test for that exact scenario: render with the consumer passing the colliding prop, put the component in the state that must win, assert the computed value survived. Correct source ordering alone is not enough; a future reorder needs something to fail. `SubmitButton`'s `Form.test.tsx` test (`'stays disabled while submitting even when the consumer passes their own disabled prop'`) is the template. `no-computed-prop-before-spread` (see [theme.md](theme.md)) is the fast first line of defense and replaces the old by-hand audit (grep `\.\.\.(rest)?[Pp]rops` under `src/components`); the behavioral test is still mandatory and stronger.

Known shapes: `Content.Grow`'s `tabIndex={0}` is deliberately placed *before* its spread so a consumer's `tabIndex` wins (commented in source); `SubmitButton` is the only whole-object `(props) => {...}` component (every other destructures colliding names out before spreading, which removes the collision by construction); the three `cloneElement` sites (`Splitter.tsx`, `Overlay/Drawer.tsx`, `UIGroup.tsx`) use the CSS-first/context-based fix from Theme overrides.

### `act()` warnings are not noise — they mean the assertion may be racing the update

A passing test with an `act()` warning is not proof: a state update happened outside the `act()` envelope RTL wraps, so the assertion may read a stale snapshot that happens to pass. Treat every `act()` warning as a bug in the test until proven otherwise. Diagnose which path first:
1. **The test triggers the update through something other than `fireEvent`/`render`:** a raw `requestAnimationFrame`/`setTimeout` callback the component scheduled, a callback prop invoked directly, or `vi.advanceTimersByTime(...)` whose timer causes a `setState`. Wrap that call in `act()` (sync `act(() => {...})`; if it needs a microtask/frame, `await act(async () => {...})`). Examples: `DataTable.test.tsx`'s scroll-throttling rAF wait (the frame itself in `act()`, not just awaited after); `FileUpload.test.tsx`'s directly-invoked `onProgress`; `Carousel.test.tsx`'s `vi.advanceTimersByTime()` driving a mocked embla instance.
2. **A third-party library schedules its own follow-up effect** after the test's synchronous block returned (`react-aria-components`' `DateSegment`/`Group` on mount). Nothing in the test causes it, so add a trailing `await act(async () => {})` (make the test `async`). See `TimeField.test.tsx`.
3. **The component genuinely needs `useLayoutEffect` (with a documented reason; see `Splitter.tsx`) and the test uses `renderToString`.** React is accurately describing an unavoidable SSR asymmetry; `act()` has nothing to flush. Scope a `vi.spyOn(console, 'error').mockImplementation(() => {})` around just the `renderToString` call(s), `mockRestore()` right after, with a comment (see `Splitter.test.tsx`'s SSR-determinism test).
4. **A raw DOM call (`.focus()`, `.blur()`, `.click()`) instead of `fireEvent`.** RTL does not wrap native DOM methods, so the update happens synchronously outside `act()`. The tell: ever-larger `await act(async () => { await new Promise(r => setTimeout(r, N)) })` flushes do nothing. Wrap the raw call itself: `act(() => { el.focus(); fireEvent.keyDown(el, ...); })` (`TimeField.test.tsx`: four warnings from one un-wrapped `hour.focus()`).

Never wrap a whole test or file in a blanket `console.error`/`console.warn` mock to hide an `act()` warning: it does not fix the race (cases 1/2), over-silences a legitimate warning (case 3), and swallows the next real regression's output. Scope any suppression to the exact call(s) producing the one understood warning, restore immediately.

### jsdom's environment gaps fail silently, not loudly — diagnose "won't open" as a missing API first

A missing browser API in jsdom fails where the component calls it, with the symptom elsewhere: a suspiciously untested branch in coverage, or a test that only asserts a displayed default. When an interaction test will not do the thing it tests, check for a missing jsdom API before blaming the component or test. Example: jsdom has no `scrollIntoView` and the old `<Select>` called it on mount, so no test had ever opened one (`88032bb`). Polyfill centrally in `setup.ts` (as with `ResizeObserver` and `IntersectionObserver`), not per file; a test that needs the API absent stubs it to `undefined` in its own scope. The exception is `Element.getAnimations`, which `setup.ts` deliberately leaves out: a global default made Base UI overlays wait on animation promises that never settle in jsdom (112 failures), so the tests that need it stub it in their own scope (#1368). jsdom also has no layout engine, so layout bugs (crushed flex children, visibility) need a real browser.

### When jsdom implements an API, drop the guarded stub; conform to jsdom

A stub installed behind `if (!window.X)` goes quiet without warning once jsdom ships `X`, and its answers stop applying. Remove the stub and have tests assert jsdom's real answer (citing the spec), or stub the API explicitly in the test it is about. jsdom 31.x provides `matchMedia` (it evaluates queries: `hover: hover` and `pointer: fine` are true, `prefers-reduced-motion` is `no-preference`), `ToggleEvent`, XPath and the DOM geometry types; the list of what `setup.ts` still stubs lives in its comment (#1331).

### Faking `setTimeout` freezes jsdom's animation frames (jsdom 31.1+)

From jsdom 31.1, `requestAnimationFrame` is scheduled on the global `setTimeout`, so a test that fakes `setTimeout` without `requestAnimationFrame` never sees a frame and hangs. Fake `requestAnimationFrame` and `cancelAnimationFrame` too, and drive frames with `vi.advanceTimersToNextFrame()`. That frame moves the clock 1 to 16 ms (to the next 16 ms boundary), not a fixed 16, so size any timing margin for the 16 ms upper bound (#1331).

### Base UI interaction tests: gestures, a frame of deferral, and span-based controls

Toolcrib's primitives are Base UI (`@base-ui/react`, #670; swapped in across #693–#718). Its jsdom behavior:
- **Menus open on `mousedown`** (floating-ui's `useClick`), not `pointerdown`/`click`: `fireEvent.mouseDown(trigger)`. For the keyboard path, a native `<button>` turns Enter/Space into a `click` with `detail: 0`, which jsdom does not synthesize from `keyDown`: `fireEvent.click(trigger, { detail: 0 })`.
- **Hover means mouse events.** Tooltip and HoverCard listen to `mouseenter`/`mousemove`/`mouseleave`. They open on focus only when the trigger matches `:focus-visible`, which a synthetic `.focus()` satisfies inconsistently across engines (not after a mouse click; after a key press, yes in Chromium, no in Linux WebKit). In e2e, open them by hover.
- **Base UI defers a frame.** Popups mount, focus moves, and closing panels (menus, accordion sections) unmount a frame after the event, so an assertion right after reads a stale DOM and late updates arrive as `act()` warnings. Use `actAndSettle()`/`settleOverlay()` from `src/__tests__/testUtils/overlay.ts` (the `act()` case 2).
- **A raw `.focus()` goes inside `act()`.** Slider thumbs and tabs set state in focus handlers (case 4).
- **Checkbox, Switch and Radio are a `<span role=…>` plus a hidden `<input>`, not a `<button>`.** Read `aria-checked` (not `data-state`) and `aria-disabled` (jest-dom's `toBeDisabled()` understands only native form controls). `getByLabelText`/`getByLabel` also matches the hidden input; query by role.
- **Never pass an explicit `undefined` for a role or ARIA prop to a Base UI part:** it overrides the part's own value (`role={undefined}` erased ToggleGroup's `role="group"`). Spread the prop only when it has a value.
- **Hoisted styles dedupe per document.** Base UI emits some `<style>`s via React's `href`/`precedence` hoisting (ScrollArea's scrollbar-hiding style), so only the first render in a document decides the nonce. A nonce test must be the file's first render of that component.

### React Aria Components tests need different assumptions again

`DatePicker`/`Calendar`/`TimeField` are built on `react-aria-components`, whose DOM/ARIA conventions differ from the other primitives:
- State is reflected via `data-selected`/`aria-disabled`.
- A calendar cell's accessible name is the full formatted date ("Sunday, March 15, 2026"), not the day number. `getByRole('button', { name: /15/ })` works by accident until a collision breaks it. Query by the full label, or scope to a container first (`DatePicker.test.tsx`'s `getDayCell`).
- `useCalendar` (so `<Calendar>`) appends the visible month/year to your `aria-label`; use a prefix match.
- Collection-based components (`ListBox`, `Menu`, `GridList`, `Breadcrumbs`) accept only **direct** children; violating this fails silently with no dev warning. Likely true of any other collection-based primitive from the library; check rather than assume plain-DOM composition.
- Dump the rendered markup when the first assertion is wrong, rather than guessing selectors.

### color-contrast is on — a carve-out for a tool limitation hides real defects too

`color-contrast` is enabled in the axe spec. It had been disabled rule-wide because Chromium serialized computed `color-mix()`/`hsl(from ...)` as `oklab(...)`/`color(srgb ...)`, which axe-core 4.13.0 could not parse; axe-core 4.14 fixed that, and re-enabling it exposed real defects: `--ai-color-text-muted` sat exactly on 4.5:1 in exact HSV but rendered at 4.42:1 (4.14:1 for small text elsewhere) because `hsvToCSS()` rounds HSL saturation/lightness to whole percents and the browser rounds each channel to 8 bits, and `primaryReadable` was checked against `bgSurface`, not the darker `bgContainer` it is painted on (3.86:1).

- `ensureRenderedWCAGContrast` (`hsv.ts`) verifies the ratio on colors as rendered, and every text role is checked against the worst surface it sits on. `renderedContrast.property.test.ts` pins it across random base colors in every harmony mode, light and dark.
- A rule disabled "until the tool is fixed" needs an owner and a trigger to re-enable. Re-test a carve-out on every bump of the tool it works around. `@axe-core/playwright` pins its own `axe-core`, so `package.json` carries an `overrides` entry forcing one version across both.
- color-contrast reads current pixels, so every scan first waits for finite animations and transitions to finish (`settleAnimations` in the spec, on the real completion signal, not a sleep).
- A disabled control must not dim its helper text with a wrapper `opacity` (CheckboxGroup, RadioGroup did): the helper is not itself marked disabled, so axe correctly measures it.
- A result that depends on what ran earlier in the file is usually a lingering `:hover` from the previous click; move the mouse away before a scan.

### e2e: wait for a real signal, never a fixed sleep — and add a "test-point" DOM hook rather than guess

A `page.waitForTimeout(N)` standing in for "wait until an async change finished" is a race against CI scheduling; treat it as a bug on sight (#413: `interaction-states.spec.ts` waited 150ms for a focus-ring fade that runs on `--ai-duration-normal`, 220ms floor; `accessibility.spec.ts` waited 300ms for a nested Modal's exit animation plus Presence teardown). A fixed sleep is acceptable only when nothing is meant to change (asserting a value stays constant over a short window); if a needed wait has no signal and adding one is impractical, say so rather than reaching for `waitForTimeout`. Use the real completion signal; one usually exists:
- A CSS property settling: Playwright's web-first `expect(locator).toHaveCSS(...)` / `.not.toHaveCSS(...)` poll until true; no new markup.
- An element finishing an animation/transition and unmounting: a filtered `animationend`/`transitionend` listener installed *before* the trigger (see `toast-animation.spec.ts`, `overlay-animations.spec.ts`), or `expect(locator).not.toBeAttached()` (`accessibility.spec.ts`'s nested-Modal fix, #413, using the dialog's existing accessible name).
- Nothing in the DOM/accessibility tree distinguishes the state: add a `data-ai-testid` rather than sleep. This is standing policy (a test-only attribute costs nothing and leaks no behavior); precedents: `ThemeEditor`'s `data-ai-testid="theme-editor-toolbar"`, `Modal`'s `data-ai-testid="modal-container"`. Ask "is there a stable hook" first, "would one more `data-ai-testid` make this deterministic" second.

**Two separate Playwright commands checking two related, independently timed facts are also a race.** `e2e/form-validation-transition.spec.ts` (#507) polled a wrapper's `gridTemplateRows` to `'0fr'`, then issued a separate `toBeAttached()` expecting the held error text still present. Each is its own CDP round trip; under a loaded runner the gap can exceed the CSS transition, so WebKit's `transitionend` and the component's real removal complete between the two checks. If the fact survives only a narrow window, have the browser record it the instant it happens: a `MutationObserver` armed in the SAME `page.evaluate()` that arms the real event (e.g. `transitionend`) writes `el.dataset.textRemovedEarly = 'true'` on the element, and Node reads it once the real signal has fired. Timing then stops mattering.

### CSS animation events: test the logic in jsdom, never race the events in a browser

`animationstart`/`animationend` are not a timing signal under load, and WebKit shows it first (#802, the fourth patch to `datatable-load-transition.spec.ts`'s bubbled-`animationend` check, after #508, #698 and #776). Under CPU contention WebKit delivered the rows' `animationstart` events late and batched, after the 220ms animation had finished (`document.getAnimations()` was empty in the first handler); 33 of 60 runs failed under load. Each earlier fix assumed the start event arrives while the animation plays. In order of preference:
1. **If the thing under test is a handler's logic** (which `animationend` clears a flag, whether a nested child's event is ignored), test it in jsdom: `el.dispatchEvent(new Event('webkitAnimationEnd', { bubbles: true }))` inside `act()`. React in jsdom listens for the *prefixed* name because jsdom's style object has the `webkit` animation properties but not the unprefixed ones, which is why `fireEvent.animationEnd` appears to never fire. The `DataTable.test.tsx` entrance-animation tests are the model.
2. **If it needs a real browser** (the animation actually plays), *wait* for completion: poll DOM state with `expect(...)`, `await settleAnimations(page)` from `e2e/settle.ts` (`finishAnimations(page)` for a page with JavaScript off, where nothing can await), or an `animationend`/`transitionend` listener installed before the trigger. Never *hold* an animation still by pausing it from inside an `animationstart` handler; it may already be too late.
3. **If a browser test must hold an animation still**, stretch it: set the theme duration token (`--ai-duration-normal`) very long before the trigger so it cannot finish inside the check window, and mind component backup timers (DataTable's `justLeftEmptyState` has a 2s one).

Before writing a new animation-timing e2e check, grep `git log --grep animationend -- e2e` and read what the previous fix assumed.
