## 9. Theme Slices

The theme system is extensible via **slices**. Each slice provides:
- A state interface
- CSS variable generation from that state
- Its Theme Editor control, if it has one. Controls live in `components/ThemeEditor/sliceEditorControls.tsx`, keyed by the slice's `id`, not on the slice object

Built-in slices: `padding`, `margin`, `radius`, `shadow`, `table`, `animation`, `tab`, `drawer`, `accordion`, `card`, `tooltip`, `button`, `input`, `togglecontrol`, `select`, `radiogroup`, `slider`, `modal`, `alertdialog`, `popup`, `toast`, `dropdownmenu`, `contextmenu`, `progress`, `separator`, `avatar`, `toggle`, `collapsible`, `uigroup`, `toolbar`, `appshell`, `typography`, `viewport`, `tree`, `rating`, `sidebar`, `stepper`, `datepicker`, `breadcrumb`, `carousel`, `combobox`, `commandpalette`, `fileUpload`, `gallery`, `hoverCard`, `label`, `scrollArea`, `viewer`, `chart`, `livingColor`, `text`, `kbd`, `vumeter`.

Register custom slices:
```tsx
import { globalThemeSliceRegistry, ThemeSlice } from '#toolcrib';

const MySlice: ThemeSlice<{ size: number }> = {
  id: 'my-slice',
  name: 'My Custom Slice',
  category: 'Data Display',
  defaultState: { size: 16 },
  getCSSVariables: (state) => ({ '--my-size': `${state.size}rem` }),
};
globalThemeSliceRegistry.register(MySlice);
```

### App-specific slices

A slice that belongs to your app, not to a component you plan to send upstream, lives entirely in your own code. Do not edit `toolcrib/theme/registerThemeSlices.ts` or `toolcrib/components/ThemeEditor/sliceEditorControls.tsx` for it; those two files are for components meant to go upstream (see "Extending toolcrib" below).

Register it at module scope of your slice file, and import that file from your app entry before anything renders. `<ThemeProvider>` and `computeServerThemeCSS` read the registry when they compute, so a slice registered later misses the first `:root` pass.

`getCSSVariables` receives a `ThemeSliceContext` (`{ palette, isDarkMode }`) as its second argument, the same live palette that produces `:root`, so a slice can derive contrast-safe colors in JS. `generateMonochromaticSubTheme` returns a `{ main, bg, border, textSeed }` group from one hue (`main` at least 3:1 against `bgSurface` and kept where black or white reaches 4.5:1 on it; `textSeed` is the starting tone for text on `bg`, not itself contrast-safe). Use `pickReadableTextColor(group.main)` for text painted on `main`, and `ensureRenderedWCAGContrast(group.textSeed, group.bg)` for text on `bg`. `ensureWCAGContrast` and the other helpers in `theme/hsv.ts` cover single-color cases. `ctx` is `undefined` only when a slice is evaluated with no theme at all (an override read outside `<ThemeProvider>`).

```tsx
// app/theme/PrioritySlice.ts
import { globalThemeSliceRegistry, generateMonochromaticSubTheme, pickReadableTextColor, hsvToCSS, type ThemeSlice } from '#toolcrib';

export const PrioritySlice: ThemeSlice<{ hue: number }> = {
  id: 'priority',
  name: 'Priority Badge',
  category: 'Data Display',
  defaultState: { hue: 20 },
  fieldVars: { hue: ['--app-priority-bg', '--app-priority-text'] },
  getCSSVariables: (state, ctx) => {
    // No theme to derive from (outside <ThemeProvider>): fall back to the kit's own colors.
    if (!ctx) return { '--app-priority-bg': 'var(--ai-color-primary)', '--app-priority-text': 'var(--ai-color-primary-text)' };
    const group = generateMonochromaticSubTheme(state.hue, ctx.palette.base, ctx.palette.bgSurface, ctx.isDarkMode);
    return {
      '--app-priority-bg': hsvToCSS(group.main),
      '--app-priority-text': hsvToCSS(pickReadableTextColor(group.main)),
    };
  },
};
globalThemeSliceRegistry.register(PrioritySlice);
```

Read the variables, and a per-instance override, in your app component with `useSliceOverrides`. The override computes against the same palette as `:root`:

```tsx
import { useSliceOverrides } from '#toolcrib';

function PriorityBadge({ overrides, children }: { overrides?: { hue?: number }; children: React.ReactNode }) {
  const { vars } = useSliceOverrides(PrioritySlice, overrides);
  // `vars` is empty without an override, so :root's values apply.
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
      <Slider aria-label="Hue" min={0} max={360} value={state.hue} onChange={(hue) => onChange({ hue })} />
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
<Card overrides={{ padding: 'lg' }}>...</Card>
```

A step stays in proportion to every other size in the theme and follows `--ai-scale`; a raw `rem` does neither. When you write your own slice, type its size fields as `Size5` or `Size3` and resolve them with the helpers in `toolcrib/theme/scale.ts`, so a new field joins the same scale instead of hard-coding a length.
