---
name: antipattern-review
description: Re-check toolcrib's own source against the standing lessons recorded in AGENTS.md and contributing/*.md (spread ordering, 'use client', theme-variable naming, flex-shrink in scroll columns, explicit-undefined props, backward-compat shims, and the rest) before a release. Reports one status per rule, running the existing lint rule or test where one exists and a defined grep or read where none does. Distinct from owasp-review/actions-injection-review (security), aria-compliance-review (accessibility) and treeshaking-review (bundle size) - this is about repeating a mistake the repo has already found once. Use when asked for an anti-pattern re-check, as contributing/RELEASING.md step 4 before tagging, or after a large change to src/.
context: fork
agent: Explore
---

# Anti-pattern re-check - known mistakes, found once, checked again

The contributor docs (the AGENTS.md index and the `contributing/` topic files)
record each mistake this repo has already made as a rule with its reason and a
pointer to the history. Nothing
in a single generation pass forces a check for "does this new code repeat one
of them", and CI only covers the rules that happen to have a lint rule or a
test. This skill is the read-and-recognise pass for the rest, and the place
that says which rules are mechanically covered and which are not.

**Scope:** the vendored source, `src/theme`, `src/eventBus`, `src/observer`,
`src/components/**`, plus `e2e/` for the e2e rules. Tests under
`src/__tests__/` are read only where a rule below says so. `demo/` is checked
by its own lint rules, not here.

**This skill is read-only.** It reports; it does not edit, file issues, or
fix. The reader decides what to do with each finding.

## How to run it

1. **Read AGENTS.md and every `contributing/*.md` topic file fresh, every
   run.** Do not rely on the list below being complete: it was written against
   the pre-split AGENTS.md of 2026-12-05. Skim the headings and every rule, and
   compare them to the rule table. A lesson present in the docs but absent from the table is itself a finding
   ("rule not covered by this skill"); report it and check it by hand.
2. **Run the mechanical checks first** (section 1). A rule they cover is
   reported as "covered by X, passing", not re-read.
3. **Then run the manual checks** (section 2), one rule at a time.
4. **Then the report** (section 3).

## Reporting discipline (applies to every finding)

- Quote `file:line`.
- **Show the mechanism, not just the code shape.** `contributing/gemini-review.md` records that the
  weekly audit's checklist produced false positives where a line matched a
  rule's shape but the rule's mechanism did not operate (an explicit
  `undefined` where the part owns no value to erase; `flex-shrink` on an item
  whose minimum size cannot resolve to 0). A finding must name the concrete
  failure a user or consumer would see, and say how it was confirmed (a
  command's output, a test, a quoted line plus the reasoning). If it can't be
  confirmed, report it as **unverified**, not as a defect.
- A rule's own documented exceptions are not findings. Confirm the exception
  still holds (its comment and its reason are still true) and say so.

## 1. Mechanical checks - run these, report the result

Run each from the repo root. A failure is a finding; quote the output.

On Windows run the `npx vitest` commands from PowerShell: from Git Bash they can fail with "Vitest failed to find the runner", which is a shell problem, not a finding.

| Rule (contributor-doc section; the old AGENTS.md section names map to `contributing/*.md` headings of the same name) | Check |
|:---|:---|
| Spread ordering, computed prop before `{...props}` | `npm run lint` (`no-computed-prop-before-spread`). Syntactic only; the co-located behavioral tests are the stronger check, see section 2, rule 1. |
| `'use client'` as the first line of any file using hooks, context, browser APIs or a class component | `npm run lint` (`no-missing-use-client`). Same-file only; the `nextjs-fixture` job in `ci.yml` is the authoritative backstop for transitive cases. Report whether that job passed on the latest `main`. |
| Hardcoded `z-index` | `npm run lint` (`no-unexplained-zindex`). |
| Bare `process.env` / ambient bundler globals | `npm run lint` (`no-restricted-globals` on `process`); `isDevBuild()` is the only sanctioned route. |
| No `style` / `className` on any component's props | `npx tsc --noEmit` (`src/__tests__/safeProps.test.ts` fails by component name). |
| Consumer `data-*` passes through to the role element | `npx vitest run src/__tests__/dataAttributeContract.test.tsx`. |
| Every Form control meets one contract | `npx vitest run src/__tests__/formControlContract.test.tsx`. |
| `@manifest` tags, slots as pure `Object.assign`, `@PURE` annotations | `npm run check-manifest`, `npm run check-docs`, `npm run check-index`. |
| Module-scope side effects defeat tree-shaking | `npm run test-bundle-size`; the deeper audit is the `treeshaking-review` skill, do not duplicate it here. |
| No references to the private plans folder in tracked files | `npm run lint-private-refs`. |
| Accessibility on every demo page | Not run here; the `aria-compliance-review` skill and the e2e axe job own it. Report only whether the e2e job passed on the latest `main`. |

If a command can't run (missing install, no network), say so and mark that
rule **not checked**; never report it as clean.

## 2. Manual checks - rules no tool covers

Each rule gives the grep or read to run. Only a hit that passes the
"mechanism" test in the reporting discipline is a finding.

1. **A computed value must win over a consumer's value (spread ordering and
   `cloneElement`).** The lint rule only sees one syntactic shape. Read each
   `cloneElement` call site (`grep -rln cloneElement src`, excluding tests):
   a value injected into a child's `style` loses to the child's own trailing
   spread. Confirm each site uses the sanctioned approach (the child reads
   context, a typed prop, or a scoped stylesheet). Also check that any
   component using the whole-object `(props) =>` shape applies computed values
   after `{...props}`, and that it has a co-located test where the consumer
   passes the colliding prop.
2. **Undefined or retired theme variable names.** `--ai-color-on-<name>`
   (a role, a subtheme or `surface-N`) is real: it is the text colour on that
   fill. The old role `-text` names (`--ai-color-<role>-text` for primary,
   secondary, accent, quaternary) and every `subtheme`-prefixed custom property
   (the `ai-subtheme-` family) are not real
   any more: `grep -rnE "ai-color-(primary|secondary|accent|quaternary)-text|ai-subtheme-" src`
   (excluding tests) must find nothing. `--ai-color-<subtheme>-text` is real
   and means themed text, not text on a fill. Before reporting any other
   `var(--ai-...)` name as undefined, grep its definition in
   `harmonies.ts`/`paletteToCSSVariables`. A naming convention is not evidence.
3. **A flex child in a scrollable column needs `flex-shrink: 0`.** jsdom has
   no layout, so no test sees this. For each flex-column container that
   hosts arbitrary or growing content inside a scroll region (TabStrip.Panel,
   VStack, Card content, panels in Splitter), read the stylesheet for a
   `> * { flex-shrink: 0 }` style rule on the direct children. Report only if
   you can name the content that would be crushed rather than scrolled.
4. **Shorthand plus sometimes-present longhand style.** A component that sets
   a shorthand (`borderRadius`) always and a longhand
   (`borderBottomLeftRadius`) only sometimes makes React warn on the toggle.
   `grep -rn "borderRadius" src/components` and read each hit that also sets a
   conditional corner; the pattern to compare against is `Button`'s four
   unconditional longhands.
5. **A theme slice emits a CSS variable for an inherited property that
   nothing applies.** For each slice's `getCSSVariables`, take variables for
   `color`, `line-height`, `font-*` and similar inherited properties and grep
   for a `var(...)` consumer, usually a `:root` rule. A variable that is
   emitted and never read is a finding.
6. **Slice editor controls stay out of the slice file.**
   `grep -rln "FieldRow\|from '.*Slider'" src/components/*/*Slice.tsx
   src/theme/animation.tsx src/theme/livingColor.tsx src/theme/typography.tsx`
   must print nothing. Any hit is a regression: the control belongs in
   `ThemeEditor/sliceEditorControls.tsx`. (Verified empty on 2026-12-05.)
7. **Explicit `undefined` for a role or ARIA prop on a Base UI part.**
   `grep -rnE "(role|aria-[a-z]+)=\{undefined\}" src --include=*.tsx`. The
   defect is erasing a value the part must keep (`role={undefined}` erased
   ToggleGroup's `role="group"`). Deliberate erasures with a comment giving
   the reason are exceptions, confirm the comment is still true: `TabStrip`'s
   `aria-controls={undefined}` (the panel it would point at is never
   rendered) and `Toast`'s `aria-modal={undefined}` (unsupported on
   `role="group"`) were assessed on 2026-12-05. Report any hit with no
   comment, or whose reason no longer holds.
8. **The toolkit never sets `data-testid`.** `grep -rn "data-testid" src`
   excluding tests must print nothing; its own hooks are `data-ai-testid`.
9. **No backward-compatibility shims.** `grep -rniE "legacy|deprecated|compat|shim|fallback for old" src`
   excluding tests. A parallel code path kept for an old call shape, a
   dev-only warning about a removed prop, or runtime stripping of a removed
   prop is a finding. A comment merely mentioning a browser's legacy behavior
   is not.
10. **Wrapped third-party primitives and the ARIA attributes the pattern
    calls for.** Spot-check that `Modal` and `AlertDialog` still render
    `aria-modal="true"` (the primitive never sets it; their tests assert it).
    The wider sweep belongs to `aria-compliance-review`.
11. **e2e: a fixed sleep standing in for a real signal.**
    `grep -rn "waitForTimeout" e2e`. A hit is a finding unless nothing on the
    page is meant to change asynchronously. Also check the comment text:
    several hits are comments explaining a removed sleep, which are not
    findings.
12. **Blanket console mocks hiding `act()` warnings.**
    `grep -rn "spyOn(console" src/__tests__` and check each is scoped to one
    call and restored right after, with a comment, per contributing/testing.md. A mock that
    wraps a whole test or file is a finding.
13. **Line endings and encoding.** `git ls-files --eol | grep -c "w/crlf"`
    should print 0 (a stale CRLF file breaks shebangs and hides from
    `git status`). Check for double-encoded UTF-8 (mojibake) with
    `git grep -n -I -E "Ã.|â€" -- ':!package-lock.json' ':!.claude/skills/antipattern-review/SKILL.md'`
    (this file is excluded because it contains the pattern); must print nothing.
    A scripted edit once corrupted comments this way and only the automated
    review caught it.
14. **Form `onSubmit` receives the schema's parsed output.** In
    `FormContext.tsx`, `handleSubmit` must pass `data` from the same
    `parseValues(values)` result to `onSubmit` and `form:submitted`, never the
    raw `values`. Read the function and confirm.

## 3. Report

End with a table, one row per rule, in the order the contributor docs list them, with exactly one
status each:

- **Covered, passing** - name the check that ran (section 1).
- **Clean** - a manual check ran and found nothing; name the command.
- **Finding** - `file:line`, the concrete failure, how it was confirmed.
- **Unverified** - looked wrong but could not be confirmed; say what is
  missing.
- **Not checked** - the command could not run; say why.
- **Not covered by this skill** - a lesson found in the contributor docs that
  has no row here. Name the file and section so the skill can be extended.

Then three short lists: findings to fix before the tag, rules that are in
the contributor docs but neither tool-covered nor checkable by a defined read (these are
the process gaps), and anything in this skill that no longer matches the
source (a renamed test, a removed rule), so the skill can be corrected.

Do not fix anything. Releases are tagged only after the reader has decided
what to do with each finding.
