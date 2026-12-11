# Toolcrib

Toolcrib is vendored in `./toolcrib/` and imported only as `import { Card, aiBus } from '#toolcrib';` (never `'toolcrib'`, never a relative path). Read the matching topic file below before touching that area; do not guess a prop, event or variable name.

## Non-negotiables

- Wrap the app root in `<ToolcribProvider>` once.
- No `style` or `className` on toolcrib components; stay in theme (props, then `overrides`, then `<StyleDomainProvider>`, then themed primitives such as `<Block>`).
- Cross-tree actions go through `aiBus`/`useAIEvent`; overlays are managed by `<Modal>`/`<Drawer>`/`<Popup>`, not your own `useState`.
- Forms are a Zod schema on `<Form>`; controls bind through `<FormField>`.
- All units are `rem`; colours are `var(--ai-*)` variables, never literals.
- Run `npm run lint` before calling a change done.

## Do not generate

- Manually wire <ThemeProvider> + <ToastProvider> + <ToastContainer> at the app root
- Manually manage overlay open/close with useState
- Hardcode z-index values
- Use px units for spacing
- Hardcode colour values (hex)
- Prop-drill callbacks through component trees
- Pass style={{...}}
- Create your own ResizeObserver
- Open an <AlertDialog>/<Modal> for a non-blocking message
- Hand-roll a full-viewport app layout frame with header/sidebar/main regions and manual sidebar-collapse state
- Hand-roll a breadcrumb trail with manual truncation/overflow logic
- Hand-roll month-grid calendar math (day-of-week offsets)
- Hand-roll swipe/drag physics
- N separate <Checkbox>es plus hand-written code to fold them into one array field
- Hand-roll a fuzzy-searchable command launcher with a raw <input> and manual filtering
- A hand-rolled copy button
- Fake per-row emphasis via column.render (styling each cell individually to approximate a highlighted row)
- Hand-roll a date-field + calendar popover
- Pair two <DatePicker>s for a date range and hand-validate that the end isn't before the start
- Build a second horizontally-scrollable-strip-with-overflow-arrows implementation for a row of media thumbnails
- Write register()
- Build a second lazy-render/IntersectionObserver mechanism for a grid of many thumbnails
- A hand-styled <kbd>
- Hardcode a link's color (or leave it unthemed)
- <Input type="number"> plus hand-rolled +/- buttons
- A row of hand-rolled single-character <input>s with manual focus moving
- Hand-roll page-index math (clamping)
- Build a date range from two separate <Calendar>s with hand-written "end must be after start" logic
- Build a row of clickable star <span>s with manual hover/click state for a rating input
- Hand-roll a left/right nav rail with a raw <nav>/<ul> and manual active-link state
- Hand-roll a pulsing/shimmering loading placeholder <div> for content that hasn't loaded yet
- Hand-roll a spinning-border <div> for indeterminate loading
- When computing a pixel-exact split via splitter:split_changed (e.g. "collapse this panel to exactly its own header's height")
- Hand-roll a multi-step wizard with useState for the active step and manual "can I advance" checks
- A raw <p style={{ fontSize}}
- Hand-roll a segmented time input (separate hour/minute/second <input>s with manual tab-order and validation)
- Hand-roll a nested list's expand/collapse with useState per node
- Build a bespoke fullscreen image lightbox
- Weld a media viewer's zoom/pan/nav content directly to one specific overlay component

## Read before

All paths are under `./toolcrib/ai-docs/`: topic files in `ai-docs/core/`, per-category prop detail in `ai-docs/manifest/<layout-primitives|containers|overlays|data-display|form-controls>.json`.

- `core/root-setup.md`: Root Setup
- `core/packages.md`: Recommended Complementary Packages
- `core/principles.md`: Core Principles
- `core/anti-patterns.md`: Anti-Patterns — DO NOT Generate These
- `core/components.md`: Component Reference
- `core/layout-auto.md`: `layout="auto"` — Fill & Corner-Squaring
- `core/z-index.md`: Z-Index Scale
- `core/theme-vars.md`: CSS Variable Theme System (HSV-Derived)
- `core/theme-slices.md`: Theme Slices
- `core/overrides.md`: Per-Instance Overrides & Style Domains
- `core/event-bus.md`: Event Bus — Complete Payload Reference
- `AUDIT_APP.md`: audit an existing app against the rows above.
- `toolcrib-mcp` (`list_components`, `get_component`, `search_components`): prefer these tools over reading the manifest when they are available.
