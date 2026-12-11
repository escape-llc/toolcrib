# Component and API rules: compatibility, Form, data attributes

Index: [AGENTS.md](../AGENTS.md). Read this before changing a public component API, a Form control, or how a component forwards attributes.

## Core rules

The component/theme/event-bus rules (no prop-drilling, HSV-only color, `rem` units, anti-patterns) live in `ai-docs/CORE.md`, the single source of truth, read by consumers and shipped as-is. Do not duplicate them in contributor docs; change them there and keep references in sync.

## Backward compatibility for existing consumer call sites is not a goal — confirmed by the maintainer, 2026-09-11

Do not build compatibility shims, deprecation paths or legacy routing for removed or changed APIs in toolcrib's vendored source (`src/`, `ai-docs/`, `eslint-rules/`). Reason: consumers receive every update as a reviewed diff (`toolcrib merge`), not a semver-pinned npm install, so a breaking change is ordinary evolution; the consumer's AI agent reads the diff and fixes call sites. (`cli/` and `mcp/` are published npm packages with real semver obligations; see their `CONTRIBUTING.md`.) Do not add consumer-migration notes to PRs either.

- This covers runtime safety nets for a removed or changed prop: a dev-only warning, stripping it, or passing it through for old callers. TypeScript already fails the call site. `warnIfLegacyStyleProps` was deleted for this reason (#652); stripping `style`/`className` at runtime was rejected (#648), since a value forced past the compiler with a cast is a deliberate bypass. The enforcement is type-level: `src/__tests__/safeProps.test.ts` derives every component the `#toolcrib` barrel exports and fails `tsc`, naming the component, if any prop type accepts `style` or `className`.
- Standing example: `useInteractionAnalytics` replaced the cast-only `aiBus.on('*' as any, cb)` wildcard with a typed `aiBus.onAny(cb)`; a compat route for the old call was written, then reverted at the maintainer's direction (#193, #310).
- A silent data-loss or correctness regression (a value no longer reported, a callback no longer fired, no error) still gets a clear callout in the PR description or commit message so the consumer's agent has something to grep. The point is no defensive machinery, not hiding the change.
- `gemini-review.yml`'s prompt is told not to flag this category. If it does, the prompt drifted from this policy.

## `<Form>`'s `onSubmit`/`form:submitted` must receive the schema's parsed output, not raw field state

`FormContext.tsx`'s `handleSubmit` runs `schema.safeParse(values)` and must hand `onSubmit` and the `form:submitted` event that call's `result.data`, never the raw `values` state. Reason: `FormProps.onSubmit` is typed `z.infer<typeof schema>`, so a `z.coerce.number()` field must arrive as a real `number`; raw state silently discards `z.coerce.*`/`.transform()` output (this crashed `<DataTable>` with `.toFixed()` on a string in the Founder's Desk example).

- Field controls always store a raw value in `values`; only the one-time hand-off at submission routes through the parsed result.
- `parseValues()` (returns `{ errors, data }`) is the single place this is computed. Reading `values` directly in `handleSubmit` reintroduces the bug.
- `Form.test.tsx`'s `"regression: onSubmit receives the schema's parsed output, not raw field strings"` suite guards it.

## Every Form control meets one contract, checked in one test

`src/__tests__/formControlContract.test.tsx` runs every value control through the same Form checks:
- It takes its name from `<FormField>` and registers its starting value.
- An interaction writes to the Form and marks the field touched.
- It is named by the FormField label.
- `resetForm` restores both its value and what it shows, and clears its error.
- A Form `initialValue` shows exactly like the same value entered by hand.
- A disabled `<Fieldset>` disables it.
- When it fails validation it is `aria-invalid` and points at its error.

It also checks that a submit in the same tick the controls mount still sees every registered field, and renders each `@manifestStates` state the way the Catalog does and proves it, so the demo's States card cannot show a state that is not real.

- The first check fails if any manifest `Form Controls` component is in neither `CONTROLS` nor `EXEMPT`. A new control goes into `CONTROLS` with one interaction; the contract then reports what is missing.
- This is a test, not an audit skill, because it is mechanical and runs on every push (#880; its first run failed 9 of 20 controls, including the Form-wide `resetForm` dropping registered defaults and six controls never writing to the Form). It replaces the per-dimension hand lists in `Fieldset.test.tsx` and `invalidState.test.tsx`.

## Consumer `data-*` attributes — passed through to the role element, `data-testid` stays the consumer's

A hyphenated JSX attribute is never type-checked against props, so `<Modal data-track="x">` compiles everywhere; on a closed props interface it was silently dropped (#994; #967 was the first instance). Every component and slot passes consumer `data-*` through to one element: the one carrying its accessible role (what `getByRole` returns), or its outermost element if it has no role. A component that renders nothing of its own (`TooltipGroup`) is exempt.

- Closed props interfaces extend `DataAttributes` and collect them with `pickDataAttributes(rest)` (`src/theme/safeProps.ts`). Components already spreading `...props` from `StyleFreeAttributes` comply if it lands on that element. Never add a full HTML-attributes spread to a closed component: it would expose `onClick`, `role` and the like, which the component owns.
- The consumer's attributes are spread FIRST and every computed attribute after, so the toolkit wins a collision (the spread-ordering rule in [theme.md](theme.md)). That protects primitives' own state attributes (`data-open`, `data-disabled`, `data-checked`, ...).
- `data-testid` belongs to the consumer (Testing Library's and Playwright's `getByTestId` default); the toolkit never sets it. The toolkit's own test hooks are `data-ai-testid`, matching `.ai-*` classes and `--ai-*` variables. Query them with `getAi()` (`src/__tests__/testUtils/aiTestId.ts`) in unit tests and `[data-ai-testid="..."]` in Playwright.
- Primitive-owned state attributes (Base UI, React Aria) are the only unprefixed `data-*` names the toolkit emits; a hook the toolkit invents is `data-ai-*`.
- `data-toolcrib-safe-area` (`safeAreaBoundary.ts`) is the one consumer-set marker: consumers put it on their own elements; the toolkit never emits it.
- `id` and `aria-*` are out of scope: the toolkit generates and owns them.
- `src/__tests__/dataAttributeContract.test.tsx` renders every manifest component and slot with a probe attribute plus a consumer `data-testid` and checks both land on the role element only. Its first check fails if a component is in neither `CASES` nor `EXEMPT`.
