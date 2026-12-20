# Toolcrib — Core Reference & System Prompt

`toolcrib` is a React component library designed specifically for AI code generation ("vibe coding"). It provides structural UI components, slot-based composition without prop-drilling, a strongly-typed Event Bus, a Zod 4 form validation engine, and an HSV-based CSS variable theme system.

**Always include this file's content in your system instructions** (Cursor `.cursorrules`, `AGENTS.md`, `CLAUDE.md`, Custom GPTs) when working in a project that uses `toolcrib`. In addition to this file, also include exactly one of:
- **`NEW_APP.md`** — starting a project from scratch with `toolcrib` as the UI layer from day one.
- **`REFACTOR_APP.md`** — introducing `toolcrib` into a codebase that already has UI, styling, and state management.

If the codebase (or the person driving the session) already thinks in Tailwind's utility-class vocabulary specifically, also read `TAILWIND.md` — a short vocabulary lookup, not a third required document.

> **Two documents, two different jobs — load both.** This file is the source of truth for **rules, conventions, and behavior**: what's forbidden, why, and how the pieces fit together. **`component-manifest.json`** is the source of truth for **exact, enumerable data**: every component's full prop list with types/defaults/required flags, the complete `--ai-*` CSS variable list, the full event-channel/payload table, and the z-index scale. It's generated directly from source (`scripts/generate-manifest.js`) and kept in sync by a CI check — so it cannot go stale the way hand-maintained prose can. Where this file gives you a short pointer instead of a full table, that's intentional: **consult the manifest, don't guess or recall from memory.**

> **Reading strategy for the Component Reference (§5) and the manifest.** §5's table already gives you every component's name, slots, and prop *names* — enough to pick the right component and call it correctly by convention. Read `component-manifest.json` (or its per-category split, next) only when §5 doesn't tell you enough: exact prop types, `@default` values, `required` flags, or slot-prop shapes. When you do, prefer the split file under `ai-docs/manifest/<category-slug>.json` for the category you're working in (e.g. `ai-docs/manifest/data-display.json` for `<DataTable>`) — same content as that category in `component-manifest.json`, a fraction of the size. `component-manifest.json` itself remains the single source of truth for the non-component-specific data (`themeSystem`, `zIndexScale`, `eventBus`) and for anything spanning more than one category at once. Worked examples for mechanisms with no prior in ordinary React training data — `overrides`+`StyleDomain` composition, the event bus's sticky-replay semantics, the z-index scale, translating a design brief directly into `ThemeParameters`, serving a `<DataTable>` from a REST/OData server (`data` takes a `DataTableDataSource` as well as an array) — live under `ai-docs/examples/`; read the relevant one before touching one of those mechanisms for the first time in a session.

> **If `toolcrib-mcp` tools are available, prefer them.** If tools like `list_components`, `get_component`, or `search_components` are visible in your current tool set, use them instead of reading `component-manifest.json`/`ai-docs/manifest/*.json` directly — same underlying data, kept current with whatever's actually vendored in this project, plus real fuzzy search. The file-based reading strategy above is the fallback for when they aren't available, which is still the default unless this project has explicitly installed and configured `toolcrib-mcp`. One exception: `get_theme_system` is reference-only (CSS variable names/roles, supported harmonies, the z-index scale) — it does not compute actual resolved CSS values for a given theme config, so don't rely on it for that.

> **Import path.** After `toolcrib init` / `toolcrib apply`, the toolkit is vendored into `./toolcrib/` and wired to the `#toolcrib` subpath import via your `package.json`'s `"imports"` field — never `from 'toolcrib'` or a relative path. This is the one specifier that works identically from any file in your project, regardless of location or bundler:
> ```tsx
> import { Card, aiBus } from '#toolcrib';
> ```

> **Import from `#toolcrib` freely; the barrel tree-shakes.** A bundler drops every component, hook and utility you don't use, so there is no need to deep-import individual files to keep bundles small. That holds because toolcrib's own source has no module-scope side effects (nothing runs at import time: no observers, listeners, registrations or DOM writes). If you add files under `./toolcrib/`, keep it that way: do work inside a function or hook (construct shared singletons lazily, on first use), and mark a pure module-scope call such as `createContext(...)` or `new Foo()` with `/* @__PURE__ */`.

> **All units are `rem`** (derived from `--ai-font-size-base` in `px`). Never hardcode `px` values.

> **React version.** toolcrib requires **React 19** (`^19.0.0`). `toolcrib init`/`apply` flags an older React as a dependency conflict requiring a decision: upgrade the project to React 19 before using toolcrib.

---

## 1. Root Setup

Wrap your app root in `<ToolcribProvider>` exactly once — components will throw ("must be used within a ...Provider") or silently no-op without it:

```tsx
import { ToolcribProvider } from '#toolcrib';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <ToolcribProvider>
    <App />
  </ToolcribProvider>
);
```

`ToolcribProvider` composes `ThemeProvider` > `ToastProvider` > `LocaleProvider` > your app + `ToastContainer`, in the one correct nesting order, so there's no separate `ToastContainer` to remember and no ordering to get wrong. (Omitting it used to be a common silent failure with manual wiring: `aiBus.showToast()` / `addToast()` still updated state and emitted bus events, but nothing appeared on screen.) Its own `theme`/`toast`/`strings` props pass straight through to the underlying providers — `theme` takes everything `ThemeProvider` itself accepts (`initialParameters`, `initialSliceStates`, `targetDocument`), `toast` takes everything `ToastProvider` accepts (`defaultAnchor`), `strings` takes a `LocaleStringsOverride` (see below).

For advanced composition — interleaving with a Router, Redux, or an Auth context at a specific nesting depth — `ThemeProvider`, `ToastProvider`, and `ToastContainer` are still individually exported and can be wired by hand in whatever order your app needs:

```tsx
import { ThemeProvider, ToastProvider, ToastContainer } from '#toolcrib';

<ThemeProvider>
  <ToastProvider>
    <App />
    <ToastContainer />
  </ToastProvider>
</ThemeProvider>
```

`ThemeProvider` renders the HSV-derived CSS variables, as `<style>` elements before its children — nothing themed will render correctly without it. `ThemeProvider` (or `ToolcribProvider`) is required at the root: components read the scale tokens (`--ai-radius-*`, `--ai-padding-*`, `--ai-margin-*`, `--ai-shadow-*`) with no fallback value, so rendering without a provider is unsupported. `ToastProvider` + `ToastContainer` are independent of `ThemeProvider` but must both be present together (the provider holds state; the container renders it). A server-rendered page (Next.js, Remix) needs no extra step: the sheets are in the server HTML. If an app renders `computeServerThemeCSS()` output into `<style>` tags in its own layout (the earlier recipe), delete that code. See `ai-docs/examples/ssr-theme-injection.md`.

For triggering navigation from anywhere in the tree via `aiBus.navigate()` — a `CommandPalette` item, a toast action, a modal confirm handler — mount `<RouterAdapterProvider adapter={...}>` once inside your actual router's tree (supplying `navigate` from whatever router library you use) and call `useRouterBridge()` once beneath it. See `ai-docs/examples/router-integration.md` for the full pattern, including controlled-overlay and `TabStrip` URL-sync approaches that don't need the event bus at all.

`<LocaleProvider strings={...}>` batch-overrides every localizable UI chrome string (`Pagination`'s "Previous page", `Tree`'s root `aria-label`, and others) in one place — pass it directly to `ToolcribProvider`'s own `strings` prop, or mount `<LocaleProvider>` standalone for advanced composition. Optional and graceful like `RouterAdapterProvider`, not required-and-throws like `ThemeProvider`: every string already has a harmless English default, so not mounting it changes nothing. Distinct from `<Calendar>`'s own `locale` prop (a BCP 47 tag for real date-name localization, untouched by this). See `ai-docs/examples/locale-provider.md`.

`aiBus.requireAuth(reason?)` announces that the current session/request is unauthorized (an API 401, a token expiry) from wherever that check actually happens, without prop-drilling a callback down to it — a persistently-mounted listener elsewhere in the tree decides what "unauthorized" means for your app. See `ai-docs/examples/auth-unauthorized.md`. `aiBus.onAny(...)`/`useAnyAIEvent(...)` (the wildcard subscription every event already passes through) is the same shape of mechanism generalized to forwarding toolcrib's whole event vocabulary somewhere else — see `ai-docs/examples/wildcard-event-monitoring.md`. For the specific case of reporting real end-user interaction analytics to your own destination, `useInteractionAnalytics(report, options?)` builds on that same wildcard stream but adds the privacy discipline that raw forwarding doesn't have for free: it reports event type plus a small, fixed allowlist of static identifier fields (`id`/`formId`/`name`/`componentName`) by default, never a raw payload — several channels carry real end-user data (`form:submitted.values`, `toast:shown.message`, every `*:changed` event's own `value`) or a raw DOM node (`element:resized`'s `target`) that a naive forwarder would leak. Pass `{ sanitize: (type, payload) => ... }` to replace the default allowlist entirely — call `defaultInteractionAnalyticsSanitizer(type, payload)` yourself first if you want the safe default plus a few more fields, rather than reimplementing it.

---

## 2. Recommended Complementary Packages

Router/auth/analytics above (§1) work through a library-agnostic adapter, so toolcrib never has to pick one. The table below is different in kind — a concern with no adapter shape possible, where the pick genuinely matters and this list exists to keep an agent from picking a different one on every project. Deliberately short: an entry only belongs here if there's no adapter that could sidestep the choice instead, and the recommendation is close to a real consensus pick, not a preference call. None of these are added to toolcrib's own dependencies by installing it — they're guidance for your project, not something `toolcrib init` vendors or wires in.

| Need | Recommended | Why |
|---|---|---|
| App-level shared state (not cross-component UI signaling — that's `aiBus`, see §11) | [Zustand](https://github.com/pmndrs/zustand) | Small, hooks-based, no provider ceremony — the closest thing to a consensus pick in this space, and what an AI agent already reaches for by training-data prior more often than not. |
| Unit tests | [Vitest](https://vitest.dev/) | What toolcrib's own component suite runs on (Vite-native, fast) — pairs naturally with a Vite-based project, and is the framework toolcrib's own separately-shipped, opt-in test files are written against. |

---

## 3. Core Principles

1. **NO Prop-Drilling.** Use slot subcomponents (e.g. `<Card.Header>`, `<Modal.Actions>`) and React contexts.
2. **Cross-Tree Actions via Event Bus — for components with no direct ancestor/descendant relationship.** Trigger overlays, toasts, and form actions from anywhere:
   ```tsx
   import { aiBus, useAIEvent } from '#toolcrib';
   aiBus.openModal('delete-confirm', { itemId: row.id });
   aiBus.showToast('Item deleted', 'success');
   useAIEvent('modal:shown', (e) => { /* auto-cleanup */ });
   ```
   **The decision rule:** the event bus solves "how does component A tell component B something, when B isn't A's child and passing a prop isn't an option" — a `<Modal>` opened by id from anywhere, `<TabStrip>`/`<TabStrip.Panel>` as unrelated siblings with no shared parent, a toast triggered from a click handler nowhere near the toast viewport. It is **not** a general substitute for React Context or props between a component and its own direct descendants — `<SubmitButton>` reading `isSubmitting` from its ancestor `<Form>` via context is the correct tool already, precisely because that *is* a direct-tree relationship with no mount-order race to solve. Reach for the bus when there's a real cross-tree problem; reach for context/props when there isn't, even if the toolkit's aiBus is sitting right there and looks like it would "also work."
3. **NO Manual `useState` for Overlays.** `<Popup>`, `<Drawer>`, and `<Modal>` manage open/close state internally or via `aiBus`.
4. **Schema-Driven Forms.** Pass a Zod schema — controls bind via context automatically:
   ```tsx
   <Form schema={z.object({ email: z.string().email() })} onSubmit={save}>
     <FormField name="email" label="Email"><Input /></FormField>
     <SubmitButton>Save</SubmitButton>
   </Form>
   ```
   A control's own `aria-describedby` is merged, not replaced: the ids you pass come first, then the `<FormField helperText>` (announced while it shows), then the field's error message while it is invalid.
5. **HSV Colour Space Only.** No RGB. All colours derive from CSS variables declared at `:root`.
6. **`layout="auto"` for Flex Filling.** Set `layout="auto"` on `<Card>` (and `<Card.Content>`) to enable flex-fill behaviour inside Splitters and other flex containers. This also activates automatic corner-squaring.
7. **NO `style`/`className` on Toolcrib Components — no exceptions. Stay in theme as hard as possible.** Toolcrib components are auto-themed: every visual decision they make comes from the theme, enforced by the type system, not just convention. When you need a different look, escalate in this order and stop at the first step that works: **(1)** the component's own props (`variant`, `size`, `subtheme`, `appearance`, ...); **(2)** `overrides`, on components that have a theme slice, for per-instance theme values (§10) — a component without one, like `<Block>`, exposes its theme choices as its own props, which is step 1; **(3)** a style domain — `<StyleDomainProvider subtheme="...">` to theme a whole subtree at once (§10); **(4)** composing themed primitives — `<Block>` for a themed surface (`background`/`padding`/`radius`/`border`/`subtheme`), `<Text>` for paragraph and inline text (`size`/`tone`/`weight`/`subtheme`, `as="p"|"span"`), `<VStack>`/`<HStack>`/`<Grid>` for layout and spacing; **(5)** changing the theme itself (a `ThemeProvider` parameter or theme-slice value), so the change applies consistently everywhere instead of in one spot. **(6) Only then** go off the board: a raw `<div>`/`<span>` with `style` — and even then, **its values come from the theme's CSS variables** (`var(--ai-color-surface-container)`, `var(--ai-padding-md)`, `var(--ai-radius-sm)`, `var(--ai-color-text-muted)`, `rem` units), never literal hex colors or pixel values, with a short comment saying why steps 1–5 didn't cover it. A custom component that makes its own tunable visual choices (size, radius, tone) puts them in an app slice read through `useSliceOverrides` (see App-specific slices), not literals or private CSS variables.
8. **Responsive Breakpoints — a fixed `sm`/`md`/`lg`/`xl` scale, global per theme setting, not per-instance classes.** `paddingMode`/`marginMode`/`cornerRadiusMode` on `<ThemeProvider initialParameters={{...}}>` each accept a `{ base, sm?, md?, lg?, xl? }` object in place of a plain mode string — `base` is the unconditional value (also what SSR/first paint uses), and each breakpoint key generates its own `@media (min-width: ...)` block:
   ```tsx
   <ThemeProvider initialParameters={{ paddingMode: { base: 'sm', md: 'md', lg: 'lg' } }}>
   ```
   This is a single, theme-wide setting — every component reading that mode responds to the same breakpoint config at once, unlike Tailwind's per-element `md:p-6`. It only covers density (padding/margin/radius) reflowing at a breakpoint, not structural responsiveness (a layout that needs a fundamentally different arrangement, not just denser/looser spacing) — reach for `<Grid columns="auto-fit">`'s own intrinsic `minmax()` reflow, or plain CSS media queries in your own app code, for that.
9. **`data-*` attributes pass through; `data-testid` is yours.** Put `data-*` on any toolcrib component or slot (`<Modal data-track="checkout">`, `<Select data-testid="country">`) and it lands on the one element carrying that component's role (the dialog, the checkbox, the input, the select trigger; the outermost element when there is no role). Use `data-testid` freely for `getByTestId`: toolcrib never sets it itself. Its own internal test hooks are named `data-ai-testid`; never use `data-ai-*` names yourself. If you pass an attribute the component also sets itself (a primitive's `data-open`, say), the component's value wins. `id` and `aria-*` are not passed through: the component owns them.
10. **Run toolcrib's lint rules before calling a change done.** `npm run lint` (oxlint); `toolcrib init` wires the rules into `.oxlintrc.json` (and `toolcrib doctor` checks they're still wired). They catch hand-rolled controls where a toolcrib component exists, literal colours, px values, fonts and motion timings (in raw elements and your own components), hand-set `--ai-*` variables, `prefers-color-scheme` queries, `style`/`className` props on your own components' props types, unexplained z-index, spread-order bugs, frozen controlled props, and a missing `'use client'`. A reported finding is fixed, or disabled on that one line with a comment saying why. ESLint projects: see `toolcrib/eslint-rules/README.md`.

> **Content-Security-Policy note.** toolcrib works under a nonce-based `style-src` (no `'unsafe-inline'`). Its `<style>` elements are subject to `style-src-elem`, so pass the nonce your server put in the directive as `ToolcribProvider`'s `theme.nonce` (or `ThemeProvider`'s `nonce`); every `<style>` element toolcrib creates then carries it. Inline `style` objects set by React on the client need nothing extra (CSSOM property assignment). Server HTML is different: it carries literal `style="..."` attributes, which a nonce cannot cover, so **a server-rendered app under a nonce-only policy also needs `style-src-attr 'unsafe-inline'`**. Everything else about toolcrib is PWA/offline-friendly: zero runtime `fetch`/network calls anywhere in the vendored source, and `localStorage` usage (saved Theme Editor presets) is guarded to degrade safely rather than throw when storage is unavailable.

> **Overriding the theme from your own CSS.** Toolcrib's root variables are declared with `:where(:root)`, so your `:root { --ai-...: ... }` wins wherever it sits, and component sheets load ahead of your app's CSS, so your rule wins a tie. Write overrides outside any `@layer`: an unlayered rule beats every layered one. `<UIGroup>` is for controls (buttons, inputs, selects); a composite component inside one is unsupported.

> **axe / accessibility-scanner note.** Overlays built on Base UI (toolcrib's primitives) render invisible focus-guard `<span>`s at the edges of a focus trap: `aria-hidden="true"`, `tabindex="0"`, marked `data-base-ui-focus-guard`. When focus lands on one, the trap moves it back inside the overlay immediately, so it never rests on a hidden element. axe-core's `aria-hidden-focus` rule can't see that redirect and reports every guard. Base UI's maintainers closed this as working as intended, citing W3C ACT rule 6cfa84, Passed Example 4. If your app runs axe (e.g. `@axe-core/playwright`), exclude just the guards rather than disabling the rule: `new AxeBuilder({ page }).exclude('[data-base-ui-focus-guard]')`. Everything else still gets `aria-hidden-focus` checking.

---

## 4. ⛔ Anti-Patterns — DO NOT Generate These

| ❌ Don't | ✅ Do Instead |
|:---|:---|
| Manually wire `<ThemeProvider>` + `<ToastProvider>` + `<ToastContainer>` at the app root | Use `<ToolcribProvider>` — composes all three in the correct order, so there's no separate `<ToastContainer>` to forget (see §1) |
| Manually manage overlay open/close with `useState`, create custom popup/modal/drawer components, or use `position: fixed` with manual z-index | Let `<Modal>`, `<Drawer>`, `<Popup>` manage state internally (or use `aiBus.openModal(id)`) — they portal correctly, handle focus traps/backdrop/light dismiss, and already use the `Z_INDEX` scale |
| Hardcode `z-index` values | Use the `Z_INDEX` scale: `import { Z_INDEX } from '#toolcrib'` |
| Use `px` units for spacing, borders, radii | Use `rem` values. Only `--ai-font-size-base` is in `px` |
| Hardcode colour values (hex, rgb) | Use CSS variables: `var(--ai-color-primary)`, `var(--ai-color-error)` |
| Prop-drill callbacks through component trees | Use `aiBus.emit()` / `useAIEvent()` for cross-tree communication |
| Pass `style={{...}}` or `className="..."` to a toolcrib component | Use that component's `overrides` prop (§10) if it has theme-controlled axes; if what you need genuinely isn't one of them, a plain `<div>` is still fine — `<Block>` is the same escape hatch with theme-aware background/padding/radius/border defaults |
| Create your own `ResizeObserver`, `MutationObserver` or `IntersectionObserver`, or a `resize` listener | Use the hooks: `useAdaptiveSize` (element size), `useMutationObserver`, `useInView` (visibility, with `rootMargin`/`threshold`), `useViewportSize` (window size). For a layout that depends on the viewport, use a CSS media or container query first |
| Open an `<AlertDialog>`/`<Modal>` for a non-blocking message, or hand-roll a tinted `<div>` with an emoji and no `role` | Use `<Alert>` for a message that belongs next to its content (role `alert`/`status` announces it); `<AlertDialog>` only when the user must decide before continuing |
| Hand-roll a full-viewport app layout frame with header/sidebar/main regions and manual sidebar-collapse state | Use `<AppShell layout="sidebar-left"|"sidebar-right">` + `<AppShell.Sidebar>` — icon-only collapse and the correct divider border side come for free |
| Hand-roll a breadcrumb trail with manual truncation/overflow logic | Use `<Breadcrumb>` — collapses middle items into a `<DropdownMenu>` automatically once the trail overflows its container |
| Hand-roll month-grid calendar math (day-of-week offsets, leap years, month-length edge cases) | Use `<Calendar>` with `@internationalized/date` values — timezone/DST/locale correctness is exactly what that dependency exists to guarantee |
| Hand-roll swipe/drag physics, loop index math, or a `setInterval`-only slideshow for a slide viewport | Use `<Carousel>` — `embla-carousel-react` owns the drag/swipe/loop math; nav arrows and dot indicators are already themed and wired to it |
| N separate `<Checkbox>`es plus hand-written code to fold them into one array field | `<CheckboxGroup options={[...]} maxSelected={3} />` inside a `<FormField>`; the Form value is the array of checked values |
| Hand-roll a fuzzy-searchable command launcher with a raw `<input>` and manual filtering, or wire your own global `Cmd/Ctrl+K` listener | Use `<CommandPalette items={...}>` — filtering, grouping, and the global shortcut are wired in automatically once mounted; triggerable from anywhere via `aiBus.openCommandPalette(id)` |
| A hand-rolled copy button: `navigator.clipboard.writeText` in an onClick with no failure handling, no announcement, or an icon-only button with no label | `<CopyButton value={apiKey} />`, or `<CopyButton iconOnly aria-label="Copy API key" value={apiKey} />`; `useClipboard()` for a custom trigger |
| Fake per-row emphasis via `column.render` (styling each cell individually to approximate a highlighted row), or hand-roll row selection (a `Set` of ids in parent state, a checkbox column, header indeterminate logic) | Use `<DataTable rowSubtheme={(record) => ...}>` for row emphasis — classifies a row into `'error'`/`'success'`/`'warning'`/`'info'` and tints the actual row background/border, not a per-cell approximation — and `<DataTable selectable selectedKeys={...} onSelectionChange={...}>` for selection, where the checkbox column, 3-state header checkbox, and cross-page persistence all come built in |
| Hand-roll a date-field + calendar popover, or pass a raw JS `Date` into a custom date input | Use `<DatePicker>` with an `@internationalized/date` `CalendarDate` value — timezone/DST/locale correctness is exactly what that dependency exists to guarantee |
| Pair two `<DatePicker>`s for a date range and hand-validate that the end isn't before the start | Use `<DateRangePicker>` — one Form-bound `{ start, end }` value, with the calendar enforcing start/end ordering as you pick |
| Build a second horizontally-scrollable-strip-with-overflow-arrows implementation for a row of media thumbnails | Use `<Filmstrip>` — shares `<TabStrip>`'s own `useScrollOverflow` hook and active-indicator theming, not a parallel implementation that can drift from it |
| Write `register()` or `onChange` boilerplate for form fields | Nest `<Input>`, `<Select>`, etc. inside `<FormField name="...">` — binding is automatic |
| Build a second lazy-render/`IntersectionObserver` mechanism for a grid of many thumbnails | Use `<Gallery>` — thumbnails defer via the existing `<DeferredContent>`, not a new visibility mechanism |
| A hand-styled `<kbd>` or `<span>` per call site for a shortcut hint | `<Kbd>Esc</Kbd>`, or `<Kbd keys={['Ctrl', 'K']} />` for a combination |
| Hardcode a link's color (or leave it unthemed), or write `<a target="_blank">` without also setting `rel="noopener noreferrer"` (reverse-tabnabbing — the opened page gets `window.opener` and can navigate your tab) | Use `<Link>` — colors itself from `--ai-color-primary-readable`/`-secondary-readable` (hue preserved, contrast-checked) for link/visited state, and supplies the safe `rel` default automatically |
| `<Input type="number">` plus hand-rolled +/- buttons, clamping and `Intl.NumberFormat` display | `<NumberField min={0} max={99} formatOptions={{ style: 'currency', currency: 'USD' }} />` — inside a `<Form>` it stores a real `number` |
| A row of hand-rolled single-character `<input>`s with manual focus moving, paste splitting and keyboard handling | `<OTPField length={6} onComplete={verify} />` inside a `<FormField>`; the Form value is the code as one string |
| Hand-roll page-index math (clamping, prev/next, page-size resets) | Use `<Pagination>` — same controlled/uncontrolled `page`/`defaultPage`/`onPageChange` contract as `<DataTable>`'s own paging |
| Build a date range from two separate `<Calendar>`s with hand-written "end must be after start" logic | Use `<RangeCalendar>` (or `<DateRangePicker>` for a field + popover) — one grid, start/end ordering and keyboard range selection handled for you |
| Build a row of clickable star `<span>`s with manual hover/click state for a rating input | Use `<Rating>` — built on a Base UI radio group, inherits real keyboard operability and `aria-checked` semantics instead of approximating them |
| Hand-roll a left/right nav rail with a raw `<nav>`/`<ul>` and manual active-link state | Use `<Sidebar>` (inside `<AppShell.Sidebar>`) — active-item tracking and the correct icon-only collapsed rendering come for free |
| Hand-roll a pulsing/shimmering loading placeholder `<div>` for content that hasn't loaded yet | Use `<Skeleton shape="text"|"circle"|"rect">` — already animates off the shared keyframes, not a one-off duration |
| Hand-roll a spinning-border `<div>` for indeterminate loading | Use `<Spinner>` — already animates off the shared keyframes, not a one-off duration |
| When computing a pixel-exact `split` via `splitter:split_changed` (e.g. "collapse this panel to exactly its own header's height"), measuring an inner child's content box instead of the actual outermost element whose full rendered box (padding/border included) needs to fit | Measure the real outer element (e.g. a `Card.Header`, not the `<Toolbar>` inside it) with `getBoundingClientRect()`, and add half of `SPLITTER_HANDLE_SIZE_REM` (in px) before converting the target height to a percentage — both omissions clip the panel identically regardless of viewport size, confirmed directly via real Playwright measurement, not assumed |
| Hand-roll a multi-step wizard with `useState` for the active step and manual "can I advance" checks | Use `<Stepper>` — built on the same Base UI Tabs primitive as `<TabStrip>`, and blocks forward navigation past a step automatically once you set that step's `formId` |
| A raw `<p style={{ fontSize: '0.8125rem', color: 'var(--ai-color-text-muted)' }}>` or a styled `<span>` for secondary text | `<Text size="sm" tone="secondary">`, or `<Text as="span" ...>` inline |
| Hand-roll a segmented time input (separate hour/minute/second `<input>`s with manual tab-order and validation) | Use `<TimeField>` with an `@internationalized/date` `Time` value — individually keyboard-editable segments come for free |
| Hand-roll a nested list's expand/collapse with `useState` per node, or a custom keydown handler for arrow-key navigation | Use `<Tree>` — full WAI-ARIA Treeview keyboard nav (arrows, Home/End, type-ahead) and `aria-expanded`/`aria-level`/`aria-selected` come for free |
| Build a bespoke fullscreen image lightbox, independent of `<Modal>` | Use `<Viewer>` — composes `<ViewerContent>` inside `<Modal>` automatically; nested inside another `<Modal>`, Escape closes only the `<Viewer>`, not the parent |
| Weld a media viewer's zoom/pan/nav content directly to one specific overlay component | Use `<ViewerContent>` on its own — zero overlay chrome of its own, host it inside `<Modal>` (`<Viewer>`), `<Drawer>`, `<Popup>`, or directly inline |

To audit an existing app against this table without changing it, follow `AUDIT_APP.md` (same rows, plus how to detect each one).

**Security note — URL-accepting props:** `Breadcrumb`, `Sidebar`, `Avatar`, `Gallery`, and `Viewer`/`ViewerContent` all render a caller-supplied `href`/`src` value as-is, exactly like a plain `<a href>`/`<img src>` — none of them validate or strip the URL scheme. If that value can ever originate from another user's input (a stored profile link, an uploaded file's URL) rather than your own static config, sanitize/allow-list the scheme yourself (reject `javascript:`, `data:`, etc.) before it reaches the prop. This is the same responsibility every `<a href>`/`<img src>` already carries in a plain React app, not something a toolcrib component does differently or is expected to guard for you.

---

## 5. Component Reference

Generated from `component-manifest.json` (`@manifestCategory`-grouped) — **Props** lists every prop name, not full types/defaults/descriptions; consult `component-manifest.json` or its per-category split under `ai-docs/manifest/` (see the callout above) for those. **Slots** are compound sub-components (`Card.Header`, etc.), `—` if none.

### Layout Primitives

Full prop detail: `ai-docs/manifest/layout-primitives.json`

| Component | Slots | Props | Description |
|:---|:---|:---|:---|
| `<AccessibleIcon>` | — | `label` | Adds a screen-reader-only accessible name to a decorative icon element |
| `<AspectRatio>` | — | `ratio` | Constrains content to a fixed width-to-height ratio |
| `<Block>` | — | `background`, `padding`, `paddingMode`, `radius`, `cornerRadiusMode`, `border`, `edge`, `subtheme`, `appearance` | Themed surface `<div>`: background, padding, radius, border and subtheme colouring, all from theme tokens — no style/className, like every toolcrib component |
| `<Content>` | `.Grow` | `gap`, `marginMode`, `squareCorners` | Fills its container and establishes a flex-column layout domain for its children |
| `<Grid>` | — | `columns`, `minColWidth`, `gap`, `marginMode`, `paddingMode`, `absorb` | CSS Grid responsive multi-column layout |
| `<HStack>` | — | `gap`, `align`, `justify`, `paddingMode`, `marginMode`, `cornerRadiusMode`, `wrap`, `absorb` | Horizontal flex row layout primitive |
| `<Separator>` | — | `orientation`, `decorative`, `overrides` | Themed visual divider between content sections |
| `<Text>` | — | `as`, `size`, `tone`, `weight`, `mono`, `subtheme`, `variant`, `overrides`, `id`, `title`, `lang`, `dir` | Themed paragraph or inline text: size, tone, weight and status color from theme tokens, never literal styles |
| `<Toolbar>` | `.Left`, `.Center`, `.Right`, `.Button`, `.Separator` | `paddingMode`, `marginMode`, `cornerRadiusMode`, `orientation`, `overrides` | Horizontal action bar with left/center/right slot areas |
| `<UIGroup>` | — | `orientation`, `borderRadius` | Merges adjacent elements into a single visual compound control |
| `<VisuallyHidden>` | — | — | Hides content visually while keeping it announced to screen readers |
| `<VStack>` | — | `gap`, `align`, `justify`, `paddingMode`, `marginMode`, `cornerRadiusMode`, `wrap` | Vertical flex column layout primitive |

### Containers

Full prop detail: `ai-docs/manifest/containers.json`

| Component | Slots | Props | Description |
|:---|:---|:---|:---|
| `<Alert>` | `.Title`, `.Description` | `subtheme`, `variant`, `appearance`, `icon`, `role`, `action`, `onDismiss` | Inline callout (status icon, title, description, optional action and dismiss) with live-region semantics — in the page flow, never blocking |
| `<AppShell>` | `.Header`, `.Main`, `.Sidebar` | `layout`, `overrides` | Full-viewport root layout frame with Header, Sidebar, and Main slots — the top-level wrapper for an entire app |
| `<Card>` | `.Header`, `.Content`, `.Footer`, `.Actions` | `layout`, `squareCorners`, `overrides` | Slot-based container with automatic layout domain corner squaring |
| `<CardSimple>` | — | `title`, `subtitle`, `footer`, `actions` | Token-saving shorthand for simple cards without slot composition |
| `<Collapsible>` | — | `id`, `trigger`, `defaultOpen`, `isOpen`, `onOpenChange`, `disabled`, `overrides` | Single expand/collapse content panel — see Accordion for a data-driven set of panels |
| `<DeferredContent>` | — | `estimatedHeight`, `onVisibilityChange` | Defers layout/paint of off-screen content via native content-visibility, for long lists/grids of many repeated items (e.g. many <Card>s, a long <Accordion>) — not for flex `1 1 0px` fill panels like Splitter.Panel/TabStrip.Panel, which are already always-visible and get no benefit from this |
| `<ScrollArea>` | — | `orientation`, `type`, `maxHeight`, `overrides` | Scrollable container with a themed, cross-browser custom scrollbar |
| `<Sidebar>` | — | `items`, `activeId`, `onItemClick`, `collapsed`, `defaultCollapsed`, `onCollapsedChange`, `overrides`, `aria-label`, `aria-labelledby` | Vertical nav-item list built on Base UI NavigationMenu, with a collapsed icon-only mode |
| `<Splitter>` | `.Panel` | `id`, `orientation`, `initialSplit`, `minSize` | Resizable two-panel layout with automatic corner-squaring domain |

### Overlays

Full prop detail: `ai-docs/manifest/overlays.json`

| Component | Slots | Props | Description |
|:---|:---|:---|:---|
| `<AlertDialog>` | `.Header`, `.Body`, `.Footer`, `.Actions`, `.Cancel`, `.Action` | `id`, `trigger`, `isOpen`, `onOpenChange`, `width`, `zIndex`, `aria-label`, `overrides` | Blocking confirmation dialog that cannot be light-dismissed — for destructive/irreversible actions |
| `<CommandPalette>` | — | `id`, `items`, `filter`, `placeholder`, `emptyMessage`, `isOpen`, `onOpenChange`, `overrides` | Searchable command launcher opened via Cmd/Ctrl+K, hosted in a top-anchored Modal (VS Code-style quick-switcher placement); pluggable matcher for fuzzy search |
| `<ContextMenu>` | — | `id`, `items`, `overrides` | Right-click action menu, data-driven with separator support |
| `<Drawer>` | — | `id`, `trigger`, `position`, `isOpen`, `onOpenChange`, `title`, `width`, `zIndex` | Edge drawer overlay with backdrop blur and slide animation |
| `<DropdownMenu>` | — | `id`, `trigger`, `items`, `side`, `align`, `overrides` | Data-driven action menu with separator support |
| `<HoverCard>` | — | `id`, `content`, `side`, `align`, `openDelay`, `closeDelay`, `overrides` | Hover-triggered preview card for rich, interactive content |
| `<Modal>` | `.Header`, `.Body`, `.Footer`, `.Actions`, `.CloseButton` | `id`, `trigger`, `isOpen`, `onOpenChange`, `width`, `height`, `zIndex`, `aria-label`, `align`, `overrides` | Dialog overlay with focus trap, backdrop, and slot composition |
| `<Popup>` | `.Trigger` | `id`, `trigger`, `anchor`, `placement`, `isOpen`, `onOpenChange`, `zIndex`, `overrides` | Anchored popover with light dismiss and corner-squaring to trigger |
| `<Tooltip>` | — | `id`, `content`, `side`, `align`, `delayDuration`, `overrides` | Hover/focus tooltip wrapping a child trigger element |
| `<TooltipGroup>` | — | `timeout` | Groups adjacent tooltips so that once one is open, its neighbours open instantly with no re-run delay or animation |
| `<Viewer>` | — | `isOpen`, `onOpenChange` | Fullscreen media lightbox — composes ViewerContent inside Modal |
| `<ViewerContent>` | — | `id`, `items`, `activeIndex`, `defaultActiveIndex`, `onIndexChange`, `onClose`, `overrides` | Media viewer content — zoom/pan and prev/next navigation, no overlay chrome of its own; host it inside a `<Modal>` (see `<Viewer>`), `<Drawer>`, `<Popup>`, or directly inline, of your choosing |

### Data Display

Full prop detail: `ai-docs/manifest/data-display.json`

| Component | Slots | Props | Description |
|:---|:---|:---|:---|
| `<Accordion>` | — | `id`, `items`, `type`, `defaultValue`, `overrides` | Data-driven collapsible panel group with animations |
| `<Avatar>` | — | `src`, `alt`, `fallback`, `size`, `fallbackDelayMs`, `overrides` | User/entity avatar image with automatic initials fallback |
| `<Badge>` | — | `subtheme`, `variant`, `appearance`, `size`, `icon` | Small status/label pill with the same four semantic subthemes as `<Toast>`/`<DataTable rowSubtheme>`, plus identity-color `variant`s and `soft`/`solid`/`outline` appearances |
| `<BarChart>` | — | `categories`, `series`, `width`, `height`, `title`, `legendPosition`, `overrides` | Grouped vertical bar chart for categorical comparisons |
| `<Breadcrumb>` | `.Item`, `.Separator` | `separator`, `overrides` | Breadcrumb trail built on React Aria Components, collapsing middle items into a `<DropdownMenu>` on overflow |
| `<Carousel>` | — | `id`, `slides`, `loop`, `autoplay`, `onSlideChange`, `overrides` | Swipeable slide carousel with drag/loop physics via embla-carousel-react, plus themed nav arrows and dot indicators |
| `<CopyButton>` | — | `value`, `timeout`, `toast`, `onCopy`, `onCopyError`, `iconOnly` | Button that copies a string to the clipboard, with a themed "Copied" state that resets, a polite announcement, an error state, and an optional toast |
| `<DataTable>` | — | `id`, `data`, `columns`, `pagination`, `blockSize`, `maxCachedBlocks`, `onEndReached`, `endReachedThreshold`, `defaultPageSize`, `pageSizeOptions`, `itemHeight`, `containerHeight`, `rowKey`, `rowSubtheme`, `onRowClick`, `quickFilter`, `quickFilterFields`, `quickFilterValue`, `defaultQuickFilterValue`, `onQuickFilterChange`, `sortBy`, `defaultSortBy`, `onSortChange`, `page`, `defaultPage`, `onPageChange`, `selectable`, `selectionMode`, `selectedKeys`, `defaultSelectedKeys`, `onSelectionChange`, `disableRowClickSelection`, `hideSelectionColumn`, `renderBulkActions`, `rowCommands`, `columnWidths`, `defaultColumnWidths`, `onColumnWidthsChange`, `overrides`, `densitySelector`, `density`, `defaultDensity`, `onDensityChange`, `csvExport`, `csvExportFileName`, `columnVisibility`, `hiddenColumns`, `defaultHiddenColumns`, `onHiddenColumnsChange`, `renderToolbarExtra`, `emptyState`, `editable`, `editSchema`, `editingKeys`, `defaultEditingKeys`, `onEditingKeysChange`, `onRowEditSave`, `onRowEditCancel`, `maxEditingRows` | Virtualized, sortable, paginated data table with sticky headers and real WAI-ARIA grid keyboard navigation |
| `<EmptyState>` | `.Icon`, `.Title`, `.Description`, `.Action` | — | Slot-based placeholder for an empty list/search/error state — same compositional pattern as `<Card>` |
| `<Filmstrip>` | — | `id`, `items`, `activeId`, `defaultActiveId`, `onChange`, `thumbnailSize`, `aria-label`, `aria-labelledby`, `overrides` | Horizontally-scrollable thumbnail strip with an active-item indicator, reusing TabStrip's own overflow scroll detection |
| `<Gallery>` | — | `id`, `items`, `columns`, `onItemClick`, `overrides` | Thumbnail grid with lazy-rendered items, opening a fullscreen Viewer by default |
| `<Heatmap>` | — | `columns`, `rows`, `values`, `width`, `height`, `title`, `formatValue` | Row/column magnitude grid with a theme-tracking sequential ramp |
| `<Kbd>` | — | `keys`, `size`, `overrides`, `id`, `title` | Keyboard key or shortcut hint (`Esc`, `Ctrl` + `K`) as a themed key cap on a semantic `<kbd>` |
| `<LineChart>` | — | `categories`, `series`, `width`, `height`, `title`, `variant`, `legendPosition`, `overrides` | Multi-series line chart with a shared hover crosshair; `variant="area"` renders a stacked, filled area chart |
| `<Link>` | — | `variant`, `subtheme` | Themed hyperlink — colors itself from the theme's identity palette (hue-preserving, WCAG AA against the page background) for both unvisited and `:visited` state, and auto-applies `rel="noopener noreferrer"` when `target="_blank"` |
| `<Meter>` | — | `aria-label`, `value`, `min`, `max`, `low`, `high`, `optimum`, `label`, `showValue`, `format`, `size`, `subtheme` | Gauge for a value within a known range (role="meter"), with optional low/high/optimum colour bands |
| `<PieChart>` | — | `data`, `width`, `height`, `innerRadius`, `title`, `legendPosition` | Part-to-whole pie or donut chart |
| `<Progress>` | — | `id`, `aria-label`, `value`, `max`, `size`, `subtheme`, `overrides` | Determinate progress bar |
| `<ScaleLegend>` | — | `min`, `max`, `formatValue`, `width` | Gradient legend for a sequential (magnitude) color-encoded chart |
| `<Skeleton>` | — | `shape`, `width`, `height` | Shimmering loading placeholder in text/circle/rect shapes |
| `<Sparkline>` | — | `values`, `width`, `height`, `title` | Minimal inline trend line for a stat tile |
| `<Spinner>` | — | `size`, `subtheme` | Indeterminate circular loading indicator, same subtheme colouring as `<Progress>` |
| `<Stat>` | — | `label`, `value`, `format`, `delta`, `deltaFormat`, `deltaLabel`, `upIsGood`, `trend`, `locale` | KPI tile: one metric with its value, a change since the last period (read out in words, coloured by whether up is good) and an optional trend line |
| `<Stepper>` | — | `id`, `steps`, `activeIndex`, `defaultActiveIndex`, `onActiveIndexChange`, `overrides` | Linear step wizard built on the same Base UI Tabs primitive as `<TabStrip>`, with per-step Form validation gating |
| `<TabStrip>` | `.Tab`, `.Panel` | `id`, `items`, `activeId`, `defaultActiveId`, `onChange`, `overrides` | Scrollable tab header with filmstrip overflow. Use TabStrip.Panel for content |
| `<Tree>` | — | `id`, `items`, `expandedIds`, `defaultExpandedIds`, `onExpandedChange`, `selectedId`, `defaultSelectedId`, `onSelectChange`, `overrides`, `aria-label`, `aria-labelledby` | Data-driven tree view with expand/collapse, single selection, and full WAI-ARIA Treeview keyboard navigation |
| `<VuMeter>` | — | `level`, `holdPeak`, `pressure`, `mark`, `led`, `zone`, `value`, `size`, `scale`, `kind`, `live`, `fill`, `framed`, `dimmed`, `label`, `title`, `valueText`, `overrides` | Live level meter: a scale with peak hold, backlog band, limit mark, alarm LED and readout, framed like a Button |

### Form Controls

Full prop detail: `ai-docs/manifest/form-controls.json`

| Component | Slots | Props | Description |
|:---|:---|:---|:---|
| `<Button>` | — | `variant`, `size`, `paddingMode`, `cornerRadiusMode`, `leadingIcon`, `trailingIcon`, `icon`, `subtheme`, `squareCorners`, `overrides` | Styled button with five variants, three sizes, subtheme colouring, and icon slots |
| `<Calendar>` | — | `name`, `value`, `defaultValue`, `onChange`, `minValue`, `maxValue`, `isDisabled`, `aria-invalid`, `locale`, `overrides`, `size`, `aria-label`, `aria-labelledby`, `aria-describedby` | Month grid for selecting a single date, built on React Aria Components |
| `<Checkbox>` | — | `name`, `label`, `checked`, `defaultChecked`, `onChange`, `overrides`, `squareCorners`, `disabled`, `aria-invalid`, `aria-describedby` | Boolean checkbox bound to Form context; `onChange` receives the new `boolean`; `ref` reaches the focusable checkbox element |
| `<CheckboxGroup>` | — | `name`, `options`, `value`, `defaultValue`, `onChange`, `maxSelected`, `label`, `aria-label`, `aria-invalid`, `aria-describedby`, `direction`, `disabled`, `size`, `overrides` | Group of checkboxes bound to one array-valued field (`string[]`), data-driven, with optional `maxSelected` |
| `<Combobox>` | — | `id`, `name`, `placeholder`, `aria-label`, `aria-invalid`, `aria-labelledby`, `options`, `onSearch`, `searchDebounceMs`, `multiple`, `chipColor`, `value`, `defaultValue`, `onChange`, `allowCustomValue`, `disabled`, `noResultsMessage`, `overrides`, `size`, `squareCorners`, `aria-describedby` | Filterable text input with a listbox, supporting client-side or async search and single/multi selection, bound to Form context |
| `<DatePicker>` | — | `name`, `label`, `value`, `defaultValue`, `onChange`, `minValue`, `maxValue`, `isDisabled`, `locale`, `overrides`, `size`, `aria-label`, `aria-labelledby`, `aria-invalid`, `aria-describedby`, `squareCorners` | Date field + calendar popover, hosted in `<Popup>` (not React Aria's own popover), built on React Aria Components |
| `<DateRangePicker>` | — | `name`, `label`, `value`, `defaultValue`, `onChange`, `minValue`, `maxValue`, `isDisabled`, `locale`, `overrides`, `size`, `aria-label`, `aria-labelledby`, `aria-invalid`, `aria-describedby`, `squareCorners` | Start/end date fields + a range calendar popover, hosted in `<Popup>`, built on React Aria Components |
| `<Fieldset>` | — | `legend`, `disabled`, `gap`, `marginMode` | Labelled group of form fields (a real fieldset and legend); a disabled Fieldset disables every field inside it |
| `<FileUpload>` | — | `name`, `accept`, `multiple`, `maxSizeBytes`, `maxFiles`, `disabled`, `onUpload`, `onFilesChange`, `overrides`, `size`, `squareCorners`, `aria-label`, `aria-invalid`, `aria-labelledby`, `aria-describedby` | Drag-and-drop file picker with per-file progress and image thumbnails, bound to Form context |
| `<Form>` | — | `schema`, `initialValues`, `onSubmit`, `id` | Zod 4 schema-driven form. Controls bind via context — no register() or onChange boilerplate |
| `<FormError>` | — | `name` | Validation error display: one field's error (after it is touched) with `name`, or a summary banner of all errors without it |
| `<FormField>` | — | `name`, `label`, `helperText` | Wraps one form control with its label, helper text and validation error, and binds the control to the Form field `name` via context |
| `<Input>` | — | `name`, `cornerRadiusMode`, `overrides`, `squareCorners`, `size`, `clearable`, `onClear`, `leadingSection`, `trailingSection`, `revealable`, `font` | Text input bound to Form context, with optional leading/trailing sections (icon or affix text inside the border), a clear button, and a password reveal toggle |
| `<Label>` | — | `overrides` | Accessible label for a form control, associated via htmlFor or by wrapping it |
| `<Listbox>` | — | `id`, `options`, `activeIndex`, `selectedValues`, `name`, `defaultValue`, `disabled`, `aria-invalid`, `aria-describedby`, `onSelect`, `loading`, `loadingMessage`, `emptyMessage`, `multiSelectable`, `itemPadding`, `size`, `aria-label`, `aria-labelledby` | Keyboard-navigable, controlled option list — extracted from Combobox's own hand-built listbox, now usable standalone |
| `<NumberField>` | — | `name`, `label`, `value`, `defaultValue`, `onChange`, `min`, `max`, `step`, `formatOptions`, `locale`, `isDisabled`, `placeholder`, `size`, `aria-label`, `aria-invalid`, `aria-describedby`, `aria-labelledby`, `squareCorners` | Numeric input with −/+ steppers, min/max clamping, step snapping, arrow/PageUp/PageDown keys and locale-aware currency/percent/unit formatting, built on React Aria Components |
| `<OTPField>` | — | `name`, `length`, `value`, `defaultValue`, `onChange`, `onComplete`, `mode`, `mask`, `label`, `aria-label`, `aria-invalid`, `aria-describedby`, `disabled`, `size` | One-time code / PIN input: one cell per character with auto-advance, backspace-to-previous, paste distribution and SMS autofill (`autocomplete="one-time-code"`), bound to a Form as one string |
| `<Pagination>` | — | `id`, `totalItems`, `pageSize`, `page`, `defaultPage`, `onPageChange`, `size` | Page-number navigation control with Prev/Next, built on `<Button>` and shared page-index math with `<DataTable>` |
| `<RadioGroup>` | `.Option` | `name`, `value`, `defaultValue`, `onChange`, `options`, `direction`, `disabled`, `overrides`, `size`, `aria-label`, `aria-invalid`, `aria-labelledby`, `aria-describedby` | Single-select radio control bound to Form context, data-driven or compositional |
| `<RangeCalendar>` | — | `name`, `value`, `defaultValue`, `onChange`, `minValue`, `maxValue`, `isDisabled`, `aria-invalid`, `locale`, `overrides`, `size`, `aria-label`, `aria-labelledby`, `aria-describedby` | Month grid for selecting an inclusive range of dates (click the start, then the end), built on React Aria Components |
| `<RangeSlider>` | — | `id`, `name`, `value`, `defaultValue`, `min`, `max`, `step`, `minStepsBetweenThumbs`, `onChange`, `disabled`, `commitOnRelease`, `aria-label`, `aria-invalid`, `aria-describedby`, `thumbLabels`, `orientation`, `getAriaValueText`, `overrides` | Two-thumb range control (lower/upper bound) built on Base UI Slider, styled identically to Slider |
| `<Rating>` | — | `name`, `aria-label`, `aria-invalid`, `aria-describedby`, `value`, `defaultValue`, `onChange`, `max`, `icon`, `readOnly`, `disabled`, `overrides` | Star rating control built on a Base UI radio group, or a read-only fractional-fill display |
| `<Select>` | — | `id`, `name`, `placeholder`, `aria-label`, `aria-invalid`, `aria-describedby`, `options`, `value`, `defaultValue`, `onChange`, `disabled`, `overrides`, `size`, `squareCorners` | Dropdown select control bound to Form context: a select-only combobox over the toolkit's own Listbox |
| `<Slider>` | — | `id`, `name`, `value`, `defaultValue`, `min`, `max`, `step`, `onChange`, `disabled`, `commitOnRelease`, `aria-label`, `aria-invalid`, `aria-labelledby`, `aria-describedby`, `orientation`, `getAriaValueText`, `overrides` | Range input control built on Base UI Slider |
| `<SubmitButton>` | — | `variant`, `size`, `paddingMode`, `cornerRadiusMode`, `leadingIcon`, `trailingIcon`, `icon`, `subtheme`, `squareCorners`, `overrides` | `<Button type="submit">` that stays disabled while the enclosing Form is submitting; takes every Button prop, `ref` included |
| `<Switch>` | — | `name`, `label`, `checked`, `defaultChecked`, `onChange`, `overrides`, `squareCorners`, `disabled`, `aria-invalid`, `aria-describedby` | Boolean on/off switch with a sliding track, bound to Form context; `onChange` receives the new `boolean`; `ref` reaches the focusable switch element |
| `<Textarea>` | — | `name`, `cornerRadiusMode`, `overrides`, `size`, `font`, `autosize`, `minRows`, `maxRows`, `showCount`, `countWarningAt` | Multi-line text input bound to Form context, sized and themed like Input, with optional autosize and character count |
| `<ThemeEditor>` | — | `themeManagement`, `themeManagementSlot`, `sliceControls` | Real-time HSV theme editor content — no overlay chrome of its own;
host it inside a `<Drawer>` (or `<Modal>`/`<Popup>`) of your choosing. |
| `<TimeField>` | — | `name`, `label`, `value`, `defaultValue`, `onChange`, `granularity`, `hourCycle`, `isDisabled`, `locale`, `size`, `aria-label`, `aria-labelledby`, `aria-invalid`, `aria-describedby`, `squareCorners` | Segmented time input (hour/minute/second, individually keyboard-editable) built on React Aria Components |
| `<Toggle>` | — | `name`, `pressed`, `defaultPressed`, `onPressedChange`, `disabled`, `overrides`, `size`, `aria-describedby` | Two-state pressed/unpressed button, standalone (see ToggleGroup for a connected set) |
| `<ToggleGroup>` | — | `name`, `type`, `value`, `defaultValue`, `onChange`, `options`, `disabled`, `overrides`, `size`, `squareCorners`, `aria-label` | Connected button set for single or multiple selection, data-driven |

`<Modal aria-label>` and `<Drawer title>` are **not** the same kind of prop: `Modal`'s `aria-label` is a screen-reader-only string (`Modal.Header`'s visible text is decorative and not otherwise wired to the dialog's accessible name), while `Drawer.title` is a visible `ReactNode` rendered in the drawer header. Don't assume one works like the other.

### Toast Subsystem

Requires `<ToastProvider>` + `<ToastContainer>` at the root (see §1).

```tsx
// Simple: one-liner
aiBus.showToast('Saved successfully', 'success');

// Advanced: with actions, sticky, custom anchor
const { addToast } = useToastActions();
addToast({
  type: 'error',
  message: 'Connection lost',
  sticky: true,
  actions: [{ label: 'Retry', onClick: reconnect }],
  anchor: 'bottom-center',
});
```

Use `useToastActions()` (`addToast`, `dismissToast`, `clearAll`, `setAnchor`) in any component that only *fires* toasts: its value is stable. `useToast()` also returns the live `toasts` list and current `anchor`, so its consumers re-render every time any toast is added or expires. Reserve it for components that actually render or read those.

### Theme Editor

```tsx
<ThemeEditor trigger={<Button variant="ghost" icon="🎨">Theme</Button>} />
```

### Verified Guarantees

What you can rely on without reading the source. The first two are declared on each component (`guarantees` and `states` in `component-manifest.json`). They're enforced by tests that run on every push in the toolcrib repository, and those tests fail if a declaration and the check behind it ever disagree. The third is a sweep over every demo page.

**Form contract** — 22 controls: `Calendar`, `Checkbox`, `CheckboxGroup`, `Combobox`, `DatePicker`, `DateRangePicker`, `FileUpload`, `Input`, `Listbox`, `NumberField`, `OTPField`, `RadioGroup`, `RangeCalendar`, `RangeSlider`, `Rating`, `Select`, `Slider`, `Switch`, `Textarea`, `TimeField`, `Toggle`, `ToggleGroup`. Inside `<Form>` → `<FormField name="...">`, each one binds with no glue code. For every one of them, CI checks that it:
- registers its starting value
- writes an interaction into the Form
- marks itself touched on change, so its error shows before submit
- is named by the FormField label
- returns to its starting value on resetForm
- shows its starting state again after resetForm
- clears its error on resetForm
- shows and submits a Form initialValue like the same value entered by hand
- is disabled inside a disabled Fieldset
- is aria-invalid and points at its error once it fails
- is seen by a submit in the same tick it mounts
- keeps a consumer aria-describedby while valid
- lists a consumer aria-describedby before its error once it fails
- points aria-describedby at the FormField helper text

Enforced by `src/__tests__/formControlContract.test.tsx` in the toolcrib repository.

**Declared states** — 23 components list their visual states (`default`, `focused`, `disabled`, `invalid`, `read-only`) in the manifest's `states`. Each declared state is rendered and proven, and `invalid` must visibly paint the control in the error color, not just set `aria-invalid`.

**Accessibility** — every Catalog page in the demo passes an automated axe scan in Chromium and WebKit on every push. Popup, Drawer, Modal and CommandPalette are also scanned while open.

---

## 6. `layout="auto"` — Fill & Corner-Squaring

When a `<Card>` is placed inside a flex container (like a `<Splitter>` panel), set `layout="auto"` to make it fill available space and automatically square its corners adjacent to the splitter handle:

```tsx
<Splitter orientation="vertical" initialSplit={70}>
  <Splitter.Panel>
    <Card layout="auto">
      <Card.Header>Top Panel</Card.Header>
      <Card.Content layout="auto">{/* scrollable content */}</Card.Content>
    </Card>
  </Splitter.Panel>
  <Splitter.Panel>
    <Card layout="auto">
      <Card.Header>Bottom Panel</Card.Header>
      <Card.Content layout="auto">{/* content */}</Card.Content>
    </Card>
  </Splitter.Panel>
</Splitter>
```

- `layout="auto"` on Card → sets `height:100%`, `flex:1`, `minHeight:0`
- `layout="auto"` on Card.Content → enables overflow scrolling within flex layout
- Corner-squaring is handled automatically by the layout domain context
- A Splitter or `<UIGroup>` position shapes what sits there, and stops there: a `<Card>` takes the corners and passes nothing to what it holds, and overlay content (modals, popups, menus, tooltips, toasts) starts with no position, though its trigger keeps it

---

## 7. Z-Index Scale

**Always import `Z_INDEX` from `#toolcrib`.** Never hardcode z-index values.

| Tier | Value | Used By |
|:---:|:---:|:---|
| `BASE` | 0 | Cards, Grids, Stacks, Accordion |
| `STICKY` | 10 | DataTable headers, sticky Toolbars |
| `SPLITTER` | 20 | Splitter resize handles |
| `DRAWER` | 100 | Drawer panels, Theme Editor |
| `MODAL` | 200 | Modal dialogs |
| `DROPDOWN` | 300 | Select dropdowns, Popup, DropdownMenu |
| `TOOLTIP` | 400 | Tooltip overlays |
| `TOAST` | 500 | Toast notifications |

---

## 8. CSS Variable Theme System (HSV-Derived)

All colours are controlled by CSS variables injected at `:root` by `<ThemeProvider>`:

### Palette Variables
- `--ai-color-base` — The base HSV colour
- `--ai-color-primary`, `--ai-color-secondary`, `--ai-color-accent` — Harmony-derived
- `--ai-color-bg`, `--ai-color-surface`, `--ai-color-surface-container` — Background surfaces
- `--ai-color-text`, `--ai-color-text-muted` — Text colours
- `--ai-color-surface-0` (page) to `--ai-color-surface-3` — Surface level backgrounds, darker with depth in light mode and lighter in dark mode. Each has an `--ai-color-on-surface-N` text and an `--ai-color-on-surface-N-muted` variant, readable (4.5:1) on that level. The `surfaceContrast` theme parameter (`sm`, `md`, `lg`; default `md`) sets how far apart the levels are. Containers paint them only when the `separation` theme parameter is `surface` (default `border`, which draws lines and paints no level); `<SurfaceProvider separation>` sets it for a region, and portaled overlays are level 2.
- `--ai-color-border`, `--ai-color-focus-ring` — Borders and focus indicators

### Subtheme Variables
- `--ai-color-error`, `--ai-color-success`, `--ai-color-warning`, `--ai-color-info`
- Each has `-bg`, `-border`, `-text` variants, and `--ai-color-on-{s}` (e.g. `--ai-color-on-error`) is the text colour for content filled on the subtheme's own colour

### Spacing & Shape Variables
- `--ai-padding-*`, `--ai-margin-*`, `--ai-radius-*`, `--ai-shadow-*`
- `--ai-transition-normal`, `--ai-duration-normal`, `--ai-easing`

The full list lives in `component-manifest.json`'s `themeSystem.cssVariables` — consult it rather than guessing a name.

**Painting outside CSS (canvas, WebGL, color-string libraries).** A `var(--ai-...)` is not a color to a canvas `fillStyle` or to a library that takes a color string, and `getPropertyValue` on a themed variable can return unresolved `calc()` text. A canvas painter reads a probe element's computed `color` instead: render a probe element inside the same contrast domain the painter draws in, set its `style.color` to `var(--ai-...)`, then read `getComputedStyle(probe).color`, which is a resolved color. A read is a snapshot, so the painter listens for `theme:changed` on the event bus (§11), reads the probe again and repaints. The toolkit adds no hook for this.

---

## 9. Theme Slices

The theme system is extensible via **slices**. Each slice is a product of **groups**, authored with `defineGroupedSlice`. Each slice provides:
- One group per independent choice: its value, the CSS variables it owns, how it emits them, how it repairs bad input, and its schema
- A patch per group to override it: `setTo(value)` sets it, `shift(n)` moves it along a ladder (only for a group that has one)
- Its Theme Editor control, if it has one. It is drawn from the groups; `components/ThemeEditor/sliceSpecs.ts` holds the slice's groups (`SLICE_GROUPS`) and its labels and order (`SLICE_SPECS`), both keyed by the slice's `id`, not on the slice object

Built-in slices: `padding`, `margin`, `radius`, `shadow`, `table`, `animation`, `tab`, `drawer`, `accordion`, `card`, `tooltip`, `button`, `input`, `togglecontrol`, `select`, `radiogroup`, `slider`, `modal`, `alertdialog`, `popup`, `toast`, `dropdownmenu`, `contextmenu`, `progress`, `separator`, `avatar`, `toggle`, `collapsible`, `uigroup`, `toolbar`, `appshell`, `typography`, `viewport`, `tree`, `rating`, `sidebar`, `stepper`, `datepicker`, `breadcrumb`, `carousel`, `combobox`, `commandpalette`, `fileUpload`, `gallery`, `hoverCard`, `label`, `scrollArea`, `viewer`, `chart`, `livingColor`, `text`, `kbd`, `vumeter`.

Register custom slices:
```tsx
import { globalThemeSliceRegistry, defineGroupedSlice, defineKindedGroup, css } from '#toolcrib';

const mySlice = defineGroupedSlice({
  id: 'my-slice',
  name: 'My Custom Slice',
  category: 'Data Display',
  groups: {
    size: defineKindedGroup({
      vars: { '--my-size': 'length' },
      defaultValue: { rem: 16 },
      emit: (v: { rem: number }) => ({ '--my-size': css.length(`${v.rem}rem`) }),
      // Total: never throws, returns the default for anything invalid.
      normalize: (x) => {
        const rem = (x as { rem?: unknown } | null | undefined)?.rem;
        return typeof rem === 'number' && Number.isFinite(rem) ? { rem } : { rem: 16 };
      },
      schema: (z) => z.strictObject({ rem: z.number() }),
    }),
  },
});
globalThemeSliceRegistry.register(mySlice.theme);
```

`register` throws for anything that is not built by `defineGroupedSlice`. A group declares each variable's kind (`length`, `color`, ...) and builds its value with `css.<kind>()`.

### App-specific slices

A slice that belongs to your app, not to a component you plan to send upstream, lives entirely in your own code. Do not edit `toolcrib/theme/registerThemeSlices.ts` or `toolcrib/components/ThemeEditor/sliceSpecs.ts` for it; those two files are for components meant to go upstream (see "Extending toolcrib" below).

Register it at module scope of your slice file, and import that file from your app entry before anything renders. `<ThemeProvider>` and `computeServerThemeCSS` read the registry when they compute, so a slice registered later misses the first `:root` pass.

A group's `emit(value, ctx)` receives a `ThemeSliceContext` (`{ palette, isDarkMode }`) as its second argument, the same live palette that produces `:root`, so a group can derive contrast-safe colors in JS. `generateMonochromaticSubTheme` returns a `{ main, bg, border, textSeed }` group from one hue (`main` at least 3:1 against `bgSurface` and kept where black or white reaches 4.5:1 on it; `textSeed` is the starting tone for text on `bg`, not itself contrast-safe). Use `pickReadableTextColor(group.main)` for text painted on `main`, and `ensureRenderedWCAGContrast(group.textSeed, group.bg)` for text on `bg`. `ensureWCAGContrast` and the other helpers in `theme/hsv.ts` cover single-color cases. `ctx` is `undefined` only when a group is evaluated with no theme at all (an override read outside `<ThemeProvider>`).

```tsx
// app/theme/PrioritySlice.ts
import { globalThemeSliceRegistry, defineGroupedSlice, defineKindedGroup, css, generateMonochromaticSubTheme, pickReadableTextColor, hsvToCSS } from '#toolcrib';

const priority = defineGroupedSlice({
  id: 'priority',
  name: 'Priority Badge',
  category: 'Data Display',
  groups: {
    hue: defineKindedGroup({
      vars: { '--app-priority-bg': 'color', '--app-priority-text': 'color' },
      defaultValue: { hue: 20 },
      emit: (v: { hue: number }, ctx) => {
        // No theme to derive from (outside <ThemeProvider>): fall back to the kit's own colors.
        if (!ctx) return { '--app-priority-bg': css.color('var(--ai-color-primary)'), '--app-priority-text': css.color('var(--ai-color-on-primary)') };
        const group = generateMonochromaticSubTheme(v.hue, ctx.palette.base, ctx.palette.bgSurface, ctx.isDarkMode);
        return {
          '--app-priority-bg': css.color(hsvToCSS(group.main)),
          '--app-priority-text': css.color(hsvToCSS(pickReadableTextColor(group.main))),
        };
      },
      normalize: (x) => {
        const hue = (x as { hue?: unknown } | null | undefined)?.hue;
        return typeof hue === 'number' && Number.isFinite(hue) ? { hue } : { hue: 20 };
      },
      schema: (z) => z.strictObject({ hue: z.number() }),
    }),
  },
});
export const PrioritySlice = priority.theme;
globalThemeSliceRegistry.register(PrioritySlice);
```

Read the variables, and a per-instance override, in your app component with `useSliceOverrides`. The override computes against the same palette as `:root`:

```tsx
import { useSliceOverrides } from '#toolcrib';

// An override is a patch per group: `<PriorityBadge overrides={{ hue: setTo({ hue: 200 }) }}>`.
function PriorityBadge({ overrides, children }: { overrides?: Parameters<typeof PrioritySlice.sparseVariables>[0]; children: React.ReactNode }) {
  const { vars } = useSliceOverrides(PrioritySlice, overrides);
  // `vars` is empty without an override, so :root's values apply. A nested PriorityBadge inherits them through CSS.
  return (
    <span style={{ ...vars, background: 'var(--app-priority-bg)', color: 'var(--app-priority-text)' }}>
      {children}
    </span>
  );
}
```

Give the slice a Theme Editor control by passing it to `<ThemeEditor sliceControls>`, keyed by the slice's `id`. The prop wins over a built-in control with the same id, and the slice appears in its `category` section:

```tsx
<ThemeEditor
  sliceControls={{
    priority: (state, onChange) => (
      <Slider aria-label="Hue" min={0} max={360} value={state.hue.hue} onChange={(hue) => onChange({ hue: setTo({ hue }) })} />
    ),
  }}
/>
```

### Sizing scale

Every size a slice exposes (padding, gap, control height, border width, radius, shadow and blur strength) is a step on a shared ladder, not a free number. The units and steps are defined in `toolcrib/theme/scale.ts`; read that file rather than guessing values.

- `Size5` is the five-step ladder: `xs`, `sm`, `md`, `lg`, `xl`.
- `Size3` is the three-step ladder: `sm`, `md`, `lg`.
- `none` is a real zero, not a step. A field accepts it only if its type opts in (for example `Size5 | 'none'`).
- `hairline` is the implementation-defined border width (the CSS keyword `thin`, 1px in practice). It is not a step and it is not on the scale: it is never multiplied by `--ai-scale`. A field accepts it only if its type opts in (for example `Size5 | 'none' | 'hairline'`).
- `md` is the identity step: a field left at `md` reproduces the toolkit's default size exactly.
- `--ai-scale` is the single global multiplier. Every size on these ladders resolves through it, so changing that one variable (or calling `setScale` from `useTheme()`) resizes them all at once. It does not scale fonts.
- Font sizes have their own ladder: `--ai-font-size-xs` to `--ai-font-size-xl`, each a fixed ratio (`FONT_RATIOS`) of the theme's master font size in px. The master font size is the one font control. Here `md` is 0.875 of the master, not the master itself.
- The distance between steps is themeable: `setStepFactors` (from `useTheme()`) takes the four factors `xs`, `sm`, `lg`, `xl`, normally one of the `STEP_KITS` tables (`default`, `tight`, `wide`, `linear`, `min`, `max`). `md` is always 1, and a factor outside its allowed band falls back to the `default` kit's value for that step.
- A `<Drawer>` is sized by `extent` (a `Size5` step relative to the viewport, per breakpoint) on whichever axis its `position` uses; `fill: true` fills that axis, inside the viewport insets. The theme setting has no width; the `width` prop on `<Drawer>` still overrides it for `left` and `right`.
- An avatar's shape is `round` (on by default) plus a `radius` step that applies when `round` is `false`.
- Render under `<ThemeProvider>`. The radius, padding, margin and shadow variables have no built-in fallback, so without the provider they are simply unset.

Override a size field with a ladder step, never with a `rem` value or any other literal length:

```tsx
<Card overrides={{ spacing: setTo({ step: 'lg' }) }}>...</Card>
```

A step stays in proportion to every other size in the theme and follows `--ai-scale`; a raw `rem` does neither. When you write your own slice, type its size fields as `Size5` or `Size3` and resolve them with the helpers in `toolcrib/theme/scale.ts`, so a new field joins the same scale instead of hard-coding a length.

---

## 10. Per-Instance Overrides & Style Domains

A component with theme-controlled visual axes exposes them through an `overrides` prop instead of `style` — a typed, sparse patch applied only to that one instance, layered on top of (never replacing) the global Theme Editor state.

**Syntax.** An override names groups of the component's slice; each named group takes a patch, and every other group keeps the theme's value. A group's value is replaced whole, so write all of its fields.
- `setTo(value)` replaces the group, whatever the theme has.
- `shift(n)` moves the theme's value `n` steps along the group's ladder (negative is smaller), clamped at the ends. Only a group with a ladder accepts it; on any other group it throws. An app-wide `shift` stays relative when the theme changes.
- A group with variants (the Slider `thumb`, one case per `shape`) shifts one field per case: `{ kind: 'fiber', fibers: { round: { size: shift(1) }, cap: { size: shift(1) } } }`.

`setTo` and `shift` are imported from `#toolcrib`. The same patches go to `setSliceState(id, patch)` (from `useTheme()`) and `initialSliceStates`; `applyDensityShift(setSliceState, 1)` shifts every spacing ladder of every slice one step. A saved theme stores patches, and a flat slice state (`{ padding: 'lg' }`) is rejected.

**Instance scope.** An override reaches its own instance only: a `Card` nested inside `<Card overrides={...}>` reads the theme's values, not the outer Card's.

```tsx
<Card overrides={{ spacing: setTo({ step: 'sm' }) }}>
  <Card.Header>Compact Card</Card.Header>
  <Card.Content>Only this Card gets these values — every other Card, and the
  global Theme Editor's Card slice, is untouched.</Card.Content>
</Card>
```

Not every component has an `overrides` prop — only ones with a registered theme slice (the manifest lists each component's props) or explicit theme-controlled fields (Button's `subtheme`). A component with nothing theme-controlled beyond structural props (children, callbacks, `id`) simply has none to expose.

**Subtheme** (`'error' | 'success' | 'warning' | 'info'`) resolves the same way wherever a component supports it: `overrides.subtheme` (or `subtheme` directly on components like `Button` that don't have a full `overrides` object) wins if set; otherwise it falls back to the nearest ancestor `<StyleDomainProvider>`:

```tsx
import { StyleDomainProvider } from '#toolcrib';

<StyleDomainProvider subtheme="error">
  {/* Every subtheme-aware component in here defaults to the error
      treatment without setting subtheme itself — e.g. a validation
      section you want visually flagged as a whole. */}
  <Card>
    <Card.Header>Validation Failed</Card.Header>
    <Card.Content>...</Card.Content>
  </Card>
</StyleDomainProvider>
```

Nested providers compose: one whose `subtheme` is omitted or `undefined` keeps the outer subtheme, and there is no way to clear it.

**Overlays start neutral.** The content of `<Modal>`, `<Popup>`, `<Drawer>`, menus, popups, tooltips and toasts takes no subtheme, override or Splitter/UIGroup position from around the component that opened it. To tint an overlay, set `overrides={{ subtheme: 'error' }}` on it where it has that prop, or put a `<StyleDomainProvider>` inside its content.

If neither `overrides` nor a style domain covers what you need on a specific component, that's a real, intentional boundary on that component — the toolkit trades some flexibility for keeping visual decisions theme-driven and AI-legible. Work down principle 7's ladder (§3) before leaving the theme: a themed primitive (`<Block>`, `<Text>`, `<VStack>`/`<HStack>`/`<Grid>`) or a theme-level change usually covers it. A raw `<div>`/`<span>` with `style` is the last resort, not a shortcut — and its `style` still reads the theme's CSS variables (§8) rather than hardcoding values, so it keeps following the Theme Editor, dark mode and subthemes like everything around it.

**Hosted under a custom title bar or with safe areas.** An app that draws its own title bar (Electron or a PWA with Window Controls Overlay) or runs under a notch/home bar (`viewport-fit=cover`) must keep every portaled element out of that strip. Don't position around it by hand: set the **Viewport** theme setting (`viewport` slice: one `inset` group, `{ mode: 'auto' | 'manual', top, right, bottom, left }` in rem, or `{ mode: 'none' }`). `auto` (the default) follows `env(titlebar-area-height)` and `env(safe-area-inset-*)` and treats the rem values as a minimum, so `auto` with `top: 2.5` also covers a macOS window with inset traffic lights, where no `env()` value exists; `manual` uses only the rem values (a fully custom frame); `none` disables it. Modal, AlertDialog, Drawer and the Toast viewport (and their backdrops) stay inside the insets, and anchored popups (Select, Combobox, menus, Tooltip, HoverCard, Popup, DatePicker) flip or shift inside them. App code that needs to know where its shell starts calls `useViewportInsets()` (`{ top, right, bottom, left }` in px, live).

### Extending toolcrib (new components and infrastructure)

Your `./toolcrib/` copy is part of your app, and you can add to it. Follow these rules so your additions stay visible to `toolcrib merge` and `toolcrib export-patches`, can be kept across updates, and can be offered upstream.

- A new reusable component goes in `./toolcrib/components/<Name>/`, not in your app's own source. Export it from `toolcrib/index.ts` so it imports through `#toolcrib` like the shipped components.
- New infrastructure (a hook, observer, or theme utility) goes in `./toolcrib/observer/`, `./toolcrib/theme/`, or `./toolcrib/eventBus/` the same way. Tag one exported declaration in the file with `/** @barrelExport */`.
- Inside `./toolcrib/`, import sibling toolkit files by relative path. Never import `#toolcrib` from toolkit code. That is a self-import through the barrel.
- A new component's event channels go in the `AIEventMap` interface in `toolcrib/eventBus/eventBus.ts`, named `<name>:<event>`, where `<name>` is the component name in lowercase (for example `splitter:split_changed`). App-only events use a different prefix from any component.
- A themable component meant to go upstream gets a slice file (`defineGroupedSlice`) next to it, registered in `toolcrib/theme/registerThemeSlices.ts`. Its Theme Editor control is two entries in `toolcrib/components/ThemeEditor/sliceSpecs.ts` (`SLICE_GROUPS` and `SLICE_SPECS`), keyed by the slice's `id`, not inline in the slice file. A slice that only your app uses stays in your app code (see "App-specific slices" in the Theme Slices section).
- Follow the same rules as the shipped components:
  - Put `@manifest` and `@manifestCategory` JSDoc on the component declaration.
  - Build props on `StyleFree<...>` or `StyleFreeAttributes<T>`. No `style` or `className`.
  - Make `'use client'` the first line of any file that uses hooks, context, a class component, or browser APIs.
  - Use `isDevBuild()` for dev-only branches. Never read `process.env` or `import.meta.env` directly.
- To offer changes upstream, run `toolcrib export-patches`, fill in each SUMMARY.md's `intent:` lines, then run `toolcrib export-patches --post`.

---

## 11. Event Bus — Complete Payload Reference

Most events are fire-and-forget: a subscriber only sees them from the moment it calls `useAIEvent`/`aiBus.on` onward. A few events (currently `tab:changed`) are **sticky** — the bus remembers the last payload per discriminator (its `id` field) and replays it immediately to a new subscriber, so a late-mounting listener still learns the current state instead of only future changes. This matters for components with no shared DOM ancestor or mount-order guarantee, like `<TabStrip>` and `<TabStrip.Panel>`.

Rendered in [TOON](https://github.com/toon-format/spec) form (`[count]{keys}:` header, one indented row per entry) — more token-compact than a Markdown table for a strongly-typed AI reader, and generated directly from `eventBus.channels` in `component-manifest.json` so it can't drift from it:

```
[90]{name,payload}:
  "theme:changed","{ parameters: ThemeParameters; palette: GeneratedPalette; cssVariables: Record<string, string>; }"
  "element:resized","{ id?: string; target: HTMLElement; width: number; height: number; contentHeight: number }"
  "element:intersected","{ id?: string; target: HTMLElement; isIntersecting: boolean; ratio: number; intersectionSet?: string }"
  "element:mutated","{ id?: string; target: Node; type: MutationRecordType; attributeName: string | null; oldValue: string | null }"
  "viewport:resized","{ width: number; height: number }"
  "popup:shown","{ id: string; targetId?: string; data?: any }"
  "popup:hidden","{ id: string }"
  "drawer:shown","{ id: string; position?: 'top' | 'right' | 'bottom' | 'left'; data?: any }"
  "drawer:hidden","{ id: string }"
  "modal:shown","{ id: string; data?: any }"
  "modal:hidden","{ id: string }"
  "alertdialog:shown","{ id: string; data?: any }"
  "alertdialog:hidden","{ id: string }"
  "collapsible:opened","{ id?: string }"
  "collapsible:closed","{ id?: string }"
  "form:submitted","{ formId?: string; values: Record<string, any> }"
  "form:validated","{ formId?: string; isValid: boolean }"
  "form:errored","{ formId?: string; errors: Record<string, string> }"
  "toast:shown","{ id: string; type: SubthemeName; message: string; priority?: 'low' | 'medium' | 'high' | 'urgent'; loading?: boolean }"
  "toast:updated","{ id: string; type: SubthemeName; message: string; loading?: boolean }"
  "toast:added","{ id: string; type: SubthemeName; message: string; priority?: 'low' | 'medium' | 'high' | 'urgent'; loading?: boolean }"
  "toast:expired","{ id: string; message?: string; type?: string }"
  "toast:dismissed","{ id: string; message?: string; type?: string; reason?: 'user' | 'expired' | 'action' }"
  "toast:action_clicked","{ id: string; actionLabel: string; message?: string }"
  "clipboard:copied","{ id?: string; length: number }"
  "clipboard:failed","{ id?: string; reason: string }"
  "error:boundary","{ componentName: string; error: string; stack?: string }"
  "tooltip:shown","{ id?: string; content: string }"
  "tooltip:hidden","{ id?: string }"
  "hovercard:shown","{ id?: string }"
  "hovercard:hidden","{ id?: string }"
  "accordion:opened","{ id?: string; itemValue: string }"
  "accordion:closed","{ id?: string; itemValue: string }"
  "tree:expanded","{ id?: string; itemId: string }"
  "tree:collapsed","{ id?: string; itemId: string }"
  "menu:opened","{ id?: string }"
  "menu:closed","{ id?: string }"
  "menu:item_selected","{ id?: string; itemValue: string }"
  "commandpalette:open","{ id?: string }"
  "commandpalette:shown","{ id?: string }"
  "commandpalette:hidden","{ id?: string }"
  "commandpalette:item_selected","{ id?: string; itemValue: string }"
  "select:changed","{ name?: string; value: string }"
  "combobox:changed","{ name?: string; value: string | string[] }"
  "fileupload:changed","{ name?: string; fileCount: number }"
  "slider:changed","{ name?: string; value: number }"
  "rangeslider:changed","{ name?: string; value: [number, number] }"
  "toggle:changed","{ name?: string; pressed: boolean }"
  "rating:changed","{ name?: string; value: number }"
  "datepicker:changed","{ name?: string; value: string | null }"
  "calendar:changed","{ name?: string; value: string | null }"
  "daterangepicker:changed","{ name?: string; value: { start: string; end: string } | null }"
  "rangecalendar:changed","{ name?: string; value: { start: string; end: string } }"
  "alert:dismissed","{ id?: string; subtheme?: string }"
  "timefield:changed","{ name?: string; value: string | null }"
  "numberfield:changed","{ name?: string; value: number | null }"
  "checkboxgroup:changed","{ name?: string; value: string[] }"
  "otpfield:changed","{ name?: string; value: string; complete: boolean }"
  "togglegroup:changed","{ name?: string; value: string | string[] }"
  "progress:changed","{ id?: string; value: number; max: number }"
  "carousel:changed","{ id?: string; activeIndex: number; previousIndex?: number }"
  "tab:changed","{ id?: string; activeId: string; previousId?: string }"
  "filmstrip:changed","{ id?: string; activeId: string; previousId?: string }"
  "viewer:item_changed","{ id?: string; activeIndex: number }"
  "viewer:shown","{ id?: string }"
  "viewer:hidden","{ id?: string }"
  "stepper:changed","{ id?: string; activeIndex: number; previousIndex?: number }"
  "datatable:sorted","{ id?: string; sortBy: { key: string; direction: 'asc' | 'desc' }[] }"
  "datatable:filtered","{ id?: string; value: string; matchCount: number }"
  "datatable:paginated","{ id?: string; page: number; pageSize: number }"
  "datatable:selection_changed","{ id?: string; selectedKeys: string[] }"
  "pagination:changed","{ id?: string; page: number; pageSize: number }"
  "datatable:row_clicked","{ id?: string; index: number }"
  "datatable:row_command","{ id?: string; command: string; key: string; index: number }"
  "datatable:density_changed","{ id?: string; density: 'xs' | 'sm' | 'md' | 'lg' | 'xl' }"
  "datatable:end_reached","{ id?: string; loadedCount: number }"
  "datatable:exported","{ id?: string; rowCount: number }"
  "datatable:refresh","{ id: string }"
  "datatable:load_error","{ id: string; message: string }"
  "datatable:columns_changed","{ id?: string; hiddenColumns: string[] }"
  "datatable:row_edit_started","{ id?: string; key: string; index: number }"
  "datatable:row_edit_saved","{ id?: string; key: string; index: number; values: unknown }"
  "datatable:row_edit_cancelled","{ id?: string; key: string; index: number }"
  "log:cleared","{ timestamp: string }"
  "route:navigate","{ to: string }"
  "auth:unauthorized","{ reason?: string }"
  "locale:changed","{ strings: ToolcribLocaleStrings }"
  "layout:domain:created","{ domainId: string; parentId: string; orientation: 'horizontal' | 'vertical' }"
  "splitter:split_changed","{ id: string; split: number }"
  "layout:corners:squared","{ domainId: string; slot: 'first' | 'second'; orientation: 'horizontal' | 'vertical'; squaredCorners: { topLeft?: boolean; topRight?: boolean; bottomLeft?: boolean; bottomRight?: boolean; }; }"
```

Notable payloads:
- `error:boundary` — emitted by `<AIErrorBoundary>` (used internally by `<Modal>`/`<Drawer>`) whenever a child throws during render
- `tab:changed` — `id` is the `<TabStrip id>` group identifier; sticky (see above), so a `<TabStrip.Panel>` mounted after this fires still gets the current value replayed to it
- `route:navigate` — a one-shot imperative navigation command, deliberately not sticky; forwarded to a real router via `<RouterAdapterProvider>`/`useRouterBridge()` — see the router-integration example

