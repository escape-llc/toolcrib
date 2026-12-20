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
