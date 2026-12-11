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
