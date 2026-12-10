## 8. CSS Variable Theme System (HSV-Derived)

All colours are controlled by CSS variables injected at `:root` by `<ThemeProvider>`:

### Palette Variables
- `--ai-color-base` — The base HSV colour
- `--ai-color-primary`, `--ai-color-secondary`, `--ai-color-accent` — Harmony-derived
- `--ai-bg-primary`, `--ai-bg-surface`, `--ai-bg-container` — Background surfaces
- `--ai-text-primary`, `--ai-text-secondary` — Text colours
- `--ai-surface-0` (page) to `--ai-surface-3` — Surface level backgrounds, darker with depth in light mode and lighter in dark mode. Each has `-text` and `-text-muted` variants, readable (4.5:1) on that level. The `surfaceContrast` theme parameter (`sm`, `md`, `lg`; default `md`) sets how far apart the levels are. No toolcrib component paints with them yet.
- `--ai-border`, `--ai-focus-ring` — Borders and focus indicators

### Subtheme Variables
- `--ai-subtheme-error`, `--ai-subtheme-success`, `--ai-subtheme-warning`, `--ai-subtheme-info`
- Each has `-bg`, `-border`, `-text` variants

### Spacing & Shape Variables
- `--ai-padding-*`, `--ai-margin-*`, `--ai-radius-*`, `--ai-shadow-*`
- `--ai-transition-normal`, `--ai-transition-duration-normal`, `--ai-transition-easing`

The full list (96 variables and counting) lives in `component-manifest.json`'s `themeSystem.cssVariables` — consult it rather than guessing a name.
