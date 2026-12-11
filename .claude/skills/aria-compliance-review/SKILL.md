---
name: aria-compliance-review
description: Audit toolcrib's components for accessibility defects the standing axe-core E2E gate (e2e/accessibility.spec.ts) structurally cannot catch — keyboard-pattern completeness for custom widgets, label/description association correctness, focus-trap/restore-on-close behavior, `:focus-visible`-vs-`:focus-within` scope errors, and content hidden behind an unopened overlay that the scan never actually reaches. Use when asked for an accessibility/ARIA audit, "is this WCAG compliant," or "does axe passing mean we're actually accessible."
context: fork
agent: Explore
---

# ARIA compliance audit — what the axe-core gate can't see

`e2e/accessibility.spec.ts` already runs a real, standing WCAG 2.1 AA scan
(`@axe-core/playwright`) on every push across all 12 demo tabs, in both
light and dark mode. Its own header comment already states the boundary
explicitly: *"axe-core's ruleset only catches the automatable slice of real
WCAG issues (contrast, missing labels, invalid ARIA, landmark structure) —
keyboard-only flow correctness, focus order, and real screen-reader behavior
still need a human pass and aren't exercised here."* This skill exists to be
that human pass, on demand, for the categories that file already admits it
doesn't cover — not to duplicate what it already does well.

Verify every claim below against current source before reporting — findings
here were confirmed at authoring time against `e2e/accessibility.spec.ts`,
`contributing/theme.md`'s accessibility rules, and the current `.ai-focus-ring`
call sites, and may have drifted since.

## 1. Coverage check — what does the scan actually render?

**This is the first thing to check, before auditing any component**, because
it changes what "axe passes" even means. Read `scanEveryTab()` in
`e2e/accessibility.spec.ts`: it navigates the 12 top-level demo tabs and, as
of commit `fc35c62` (PR #267), opens the Theme Designer drawer and genuinely
scans its `ThemeEditor` content while open (`scanNamed('Theme Designer
drawer (ThemeEditor content)')`) — the dark-mode test's own transient
open-toggle-Escape sequence is separate and still doesn't scan, but the main
pass now does. Before `fc35c62`, the drawer's content was never scanned
while open at all; this is exactly why the `FieldRow` unassociated-label bug
(~50 call sites inside the Theme Designer's own drawer content, fixed in
commit `1b17cd3`) survived until a full manual audit found it — the standing
axe gate wasn't looking at that surface yet when that bug shipped. The
general lesson still holds even though this specific surface is now
covered: anything that only renders inside a closed-by-default
`<Drawer>`/`<Modal>`/`<Popup>`/`<ContextMenu>`/collapsed
`<Accordion>`/`<Collapsible>` section is invisible to axe regardless of how
thorough its ruleset is, because there's nothing in the DOM for it to
inspect, unless a test actually opens it before scanning — verify this
against current source for whatever surface you're auditing, since new
overlay/gated content can reintroduce the same gap the Theme Designer drawer
and Combobox's listbox (also fixed in `fc35c62`) once had.

Enumerate every overlay/gated surface in `demo/App.tsx` and cross-check
against `scanEveryTab()`'s navigation: for each one, is its content actually
open and in the DOM at some point during the scan? If not, name it
explicitly as an *unscanned surface*, not a false "no violations found" —
the two mean very different things, and only a manual pass (this skill, or
a scan-coverage fix to the E2E spec itself) closes the gap.

## 2. Custom widget keyboard-pattern completeness

axe-core inspects rendered markup; it never drives a keyboard, so a widget
can have a perfectly valid `role`/`aria-*` surface and still be completely
unusable without a mouse. For every component implementing a WAI-ARIA
Authoring Practices pattern — `Tree` (Treeview), `Combobox`, `CommandPalette`,
`Rating` (radiogroup), `Stepper`/`TabStrip` (tablist), `DataTable`'s
selection/sort controls, `Carousel` — confirm the *actual documented
keyboard interactions* for that pattern are implemented (arrow-key
navigation, Home/End, type-ahead where applicable, Escape to dismiss,
Enter/Space to activate), not just that the corresponding ARIA attributes
are present. Read the component's own keydown handler, don't infer
correctness from its `role` alone.

## 3. Label/description association — not just "has *a* name," but "has the *right* one"

axe's `label` rule catches a control with **zero** programmatic accessible
name; it does not verify that the visible label a sighted user reads is the
*same* one a screen reader announces. The `FieldRow` bug's precise shape was
a visible label and its `<Select>` both individually present in the DOM,
un-cross-referenced — confirm every shared label/field helper (`FieldRow`
and anything with the same shape) associates via `htmlFor`/`id` or
`aria-labelledby` generated from a single `useId()` call internal to the
helper, not left to each of ~50 call sites to remember correctly. A
single shared helper closes this class of bug at the source; auditing each
call site individually does not scale and was exactly how this one went
unnoticed for as long as it did.

## 4. Focus management for overlays

For `Modal`, `Drawer`, `Popup`, `AlertDialog`, `ContextMenu`: confirm (a)
focus is trapped inside while open — Tab/Shift+Tab never escapes to the
underlying page, (b) focus returns to the triggering element on close, and
(c) nested overlays behave correctly (per the example in `contributing/testing.md`: a
`<Viewer>` nested inside a `<Modal>` — Escape closes only the `<Viewer>`,
not the parent). None of this is inspectable from a single static DOM
snapshot, which is all axe ever sees.

**`HoverCard` is the one deliberate exception, confirmed, not a bug to
report.** Hover-card content is supplemental preview material, kept out of
the Tab order by design; `<Popup>` is the component for content that must be
keyboard-operable. On Base UI's PreviewCard (#700) this falls out of the
structure: the card is portaled to the end of `<body>`, so Tab from the
trigger moves on through the page, and the card closes once focus leaves the
trigger. `HoverCard.tsx`'s JSDoc and
`e2e/accessibility.spec.ts`'s regression test (Tab never lands inside the
card) both document this. A future finding that "a button inside
`HoverCard` isn't Tab-reachable" should confirm it's still this mechanism
before reporting it as new.

## 5. `:focus-visible` vs `:focus-within` scope errors

A documented, previously-real bug class (`contributing/theme.md`, commit `508e935`):
a plain `:focus-visible` rule only ever matches the exact element it's
applied to, so putting it on a non-focusable wrapper `<div>` around a real
focusable descendant (a `Combobox`'s own `<input>`, e.g.) drew **no ring at
all, ever** — a complete silent failure. The shared rule now covers both
shapes: `.ai-focus-ring` matches `:focus-visible` and
`.ai-focus-ring:has(:focus-visible)` (`interactionStyles.ts`), deliberately
not the broader `:focus-within`, which matches on any focus including
mouse clicks. There is no separate `:focus-within` class any more. Run
`grep -rn "ai-focus-ring" src/` and confirm each usage is either on the
element that receives real DOM focus or on a wrapper whose focusable
descendant is the intended ring owner, and that no component re-introduces
a hand-rolled `:focus-within` ring.

## 6. axe false-positive triage discipline — don't rubber-stamp the existing disable

`color-contrast` is **on** in `e2e/accessibility.spec.ts`. It was once
disabled rule-wide because axe-core 4.13 could not parse the
`color-mix()`/relative-color values Chromium serializes as `oklab(...)`/
`color(srgb ...)`; axe-core 4.14 reads them, and re-enabling it found real
defects. Don't treat a contrast complaint as that old false positive:
hand-check the WCAG ratio on the computed colors before dismissing one. Each
scan first waits for finite animations to finish (`settleAnimations`),
because contrast reads current pixels.

The scan exclusions are `.exclude('iframe')` on the full-tab sweeps
(Wireframe Gallery frames; an axe/Playwright hang) and
`BASE_UI_FOCUS_GUARD`: every scan
excludes `[data-base-ui-focus-guard]`, the invisible `aria-hidden`,
`tabindex="0"` sentinels Base UI puts at the edges of a focus trap (upstream
closed this as not a bug, citing W3C ACT rule 6cfa84). It excludes those
elements only; `aria-hidden-focus` stays on for everything else, and
`e2e/overlay-focus-guards.spec.ts` is its runtime half (Tab never settles on
a guard). Don't widen it to a rule-level disable. There is no
`ARIA_HIDDEN_FOCUS_DISABLED` carve-out for DropdownMenu/ContextMenu (#700):
Base UI's menus don't `aria-hidden` the rest of the page.

## 7. Live-region / dynamic-content announcement correctness

For state changes that happen without a corresponding focus move —
`Toast` appearing, `DataTable` sort/filter/pagination updates, async loading
states resolving — confirm screen-reader users get an announcement
(`aria-live`, `role="status"`/`"alert"`, or equivalent) rather than a
purely visual change. axe-core can confirm an `aria-live` region *exists*
in markup but cannot confirm it actually fires at the right moment for the
right change — trace the actual state-update path for a representative
case rather than trusting attribute presence alone.

## Reporting discipline

Match `owasp-review`'s standard, not a generic checklist pass:
- Quote the actual file:line for every finding, and state concretely what a
  keyboard-only or screen-reader user would experience — not a generic
  "may have accessibility issues."
- Every finding names a concrete failing case (a test, a command, or a rendered result), or is reported as **unverified**, never as a defect. Reading the code and believing it is not a reproduction.
- Explicitly separate "unscanned surface" (§1) from "scanned and clean" —
  collapsing the two into one "no findings" statement misrepresents what
  was actually checked.
- End with a status table per category (Assessed/Clean, Assessed/Finding(s),
  Unscanned-surface-identified) so nothing silently reads as verified when
  it was actually just never reached.
