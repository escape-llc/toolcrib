# DD-0001 Theme engine

## S. Scope

### Purpose

The theme engine turns a small set of inputs (a base color in HSV, a harmony mode, dark or light, a global size scale, a handful of per-component slice states) into CSS custom properties and the few stylesheets that read them. Every themed value a component paints with arrives through `var(--ai-...)`; no component computes a color or a size from theme parameters itself.

The engine runs in two places that must agree byte for byte: the client (`component:ThemeEditor` drives it live through `file:src/theme/themeContext.tsx#ThemeProvider`) and the server (`file:src/theme/serverThemeCSS.ts#computeServerThemeCSS`). Both call the same pure functions; neither re-implements the other.

### In scope

- HSV input handling and the color math on it (`file:src/theme/hsv.ts`).
- The harmony palette and its CSS variable emission (`file:src/theme/harmonies.ts`).
- Contrast: the JavaScript solvers that pick palette inputs, and the CSS-expression solvers that derive text roles at paint time (`file:src/theme/cssContrast.ts`).
- Surface levels: four stepped neutral backgrounds with paired texts.
- The unified size scale and every sizing domain built on it (`file:src/theme/scale.ts`).
- Theme slices, sparse per-instance overrides, subthemes and style domains.
- Client emission, server emission, SSR and CSP constraints.
- The token naming convention and its tiers.

### Out of scope

- Consumer usage rules. Those are in `file:ai-docs/CORE.md` and the files it links; this document describes how the engine is built, not how an app uses it.
- Component internals. A component's own layout is its own business; this document covers only how it obtains theme values.
- Cascade layers. The toolkit uses none and does not account for an app's (owner ruling, `issue:1252`). Contrast domains use neither `@layer` nor `@scope`.
- The generator pipeline (manifest, docs, barrel) and the test procedure; see `agents:Testing` for the latter.

## P. Parts

### Input and color math

- `file:src/theme/hsv.ts` owns the HSV model (`file:src/theme/hsv.ts#HSVColor`): normalization, hue shift, saturation and value adjustment, HSV to CSS, WCAG luminance and contrast, and the two contrast solvers. HSV is the only color input the engine accepts. Internal math is free to use any space; the solvers work on luminance, and the surface-level and CVD checks use OKLab.
- `file:src/theme/hsv.ts#normalizeHSV` is the single place hue, saturation and value are clamped and wrapped. Every other function in the file starts from a normalized color.
- Two solvers, with different jobs:
  - `file:src/theme/hsv.ts#ensureWCAGContrast` bisects Value (then Saturation) in exact arithmetic. It is the cheap, theoretical solve.
  - `file:src/theme/hsv.ts#ensureRenderedWCAGContrast` solves against the color as a browser paints it (after `hsl()` rounding and 8-bit channels, via `file:src/theme/hsv.ts#quantizeToCSS`) and accepts several backgrounds at once. Palette inputs that carry a contrast guarantee use this one.
- `file:src/theme/hsv.ts#mixHSVInSRGB` mirrors `color-mix()` in sRGB so JavaScript can predict a tint the stylesheet paints.
- `file:src/theme/defaultParameters.ts#defaultParameters` is the one source of fallback values. A missing or invalid parameter resolves to a field of this object, read at call time; no module carries its own default literal. `file:src/theme/defaultParameters.ts#resolveSurfaceContrast` is the pattern.

### Harmony palette

- `file:src/theme/harmonies.ts#generateHarmonyPalette` maps `file:src/theme/harmonies.ts#ThemeParameters` to a `file:src/theme/harmonies.ts#GeneratedPalette`: four hue roles (primary, secondary, accent, quaternary), two readable variants, three base surfaces, a focus ring color, and four subthemes (error, success, warning, info).
- Eight harmony modes: five geometric (monochromatic, analogous, split-complementary, triadic, tetradic) and three color-vision-deficiency modes. The CVD modes select role hues under a simulated deficiency and nudge each subtheme anchor hue; an unknown mode behaves as `defaultParameters.harmonyMode`.
- `file:src/theme/harmonies.ts#generateMonochromaticSubTheme` builds one subtheme from an anchor hue and carries the base color's saturation and value. It also serves app-defined slices.
- The chart series colors are two fixed 8-slot tables, independent of the base color and harmony, so series separation holds for every theme.
- `file:src/theme/harmonies.ts#paletteToCSSVariables` is the only function that turns a palette into the global variable map. It composes padding, margin and radius variables, the neutral leaves, the surface levels, role fills, subtheme families and the chart series.

### Contrast solvers in CSS

- `file:src/theme/cssContrast.ts` builds CSS expressions, not values. A text role is a relative color, `color(from <seed> srgb-linear ...)`, whose channels are scaled until its luminance reaches the ratio against a background. CSS cannot read one color's luminance into another's expression, so each background's luminance is emitted as a plain number variable and the solve references it.
- `file:src/theme/cssContrast.ts#solveContrast` darkens in light mode and lightens in dark mode. `file:src/theme/cssContrast.ts#blackOrWhiteOn` picks pure black or pure white by comparing against the crossover luminance, for text that sits on a fill.
- `file:src/theme/cssContrast.ts#solveRatio` adds `file:src/theme/cssContrast.ts#CONTRAST_MARGIN` to every guaranteed ratio, so 8-bit rounding of the painted result cannot dip below the guarantee. `file:src/theme/cssContrast.ts#lumValue` fixes the luminance number at four decimals; three are not enough to hold the margin.
- The luminance numbers are the `--ai-lum-*` family, for example `token:--ai-lum-surface-0` and `token:--ai-lum-error-bg`. They are primitives: solves read them, components never do.

### Surface levels

- `token:--ai-color-surface-0` to `token:--ai-color-surface-3` are four neutral backgrounds at the base hue. Level 0 is the page, each deeper level is darker in light mode and lighter in dark mode.
- Each level has two paired texts, for example `token:--ai-color-on-surface-0` and `token:--ai-color-on-surface-0-muted`, solved in CSS against that level's own `--ai-lum-surface-N`.
- The separation between levels is the `surfaceContrast` parameter (`sm`, `md`, `lg`), a table of saturation and value pairs per mode (`SURFACE_TONES` in `file:src/theme/harmonies.ts`). A parameter outside the three steps resolves to the default.
- The bordered-mode neutrals are separate and stay: `token:--ai-color-bg`, `token:--ai-color-surface`, `token:--ai-color-surface-container`. In light mode the card surface is lighter than the page, while level N is darker with depth, so the two sets are not interchangeable.
- The Theme Editor exposes `surfaceContrast`. Components paint a level only in surface mode (see Surface mode below).

### Contrast domains

A contrast domain is a background (a neutral surface or a fill) together with the text, link, border, highlight and selection colors that clear their WCAG ratios on it. `file:src/theme/contrastDomains.ts` owns them; `issue:1262` is the engine and `issue:1252` the design.

- Domains: 11 neutral and 8 filled. The neutral ones are `page` (`token:--ai-color-bg`), `surface`, `surface-container`, `surface-0` to `surface-3` and the four status backgrounds `error-bg`, `success-bg`, `warning-bg`, `info-bg`. The filled ones are the four hue roles and the four statuses: `primary`, `secondary`, `accent`, `quaternary`, `error`, `success`, `warning`, `info`; each domain's background is the fill itself.
- One rule per domain, `[data-ai-domain="<name>"]`, built by `file:src/theme/contrastDomains.ts#buildContrastDomainsCSS` from the single-domain function `file:src/theme/contrastDomains.ts#contrastDomainRule`. There is no `@layer` and no `@scope`: the rule declares its properties on the domain element itself, so the nearest domain wins by inheritance. Domains and how they reach content are in `dd:4`.
- A rule declares `token:--ai-color-bg` (the domain's own background), `token:--ai-color-text`, `token:--ai-color-text-muted`, `token:--ai-color-link`, `token:--ai-color-link-visited`, `token:--ai-color-placeholder`, `token:--ai-color-input-border`, `token:--ai-color-focus-ring`, `token:--ai-color-hover-bg`, the `selected` colors, the two readable colors and the four status texts. It also sets the `color` property to `var(--ai-color-text)` so inherited text follows the domain, and `color-scheme` as `dark` when the text is light, else `light`. It never paints a background; the component that sets the attribute does.
- Direction is decided in JavaScript, per domain, by comparing the background's unrounded painted luminance with Y*, the luminance where black and white text contrast equally (`file:src/theme/cssContrast.ts#blackOrWhiteOn`). Below Y* the text lightens; at or above it darkens. It never reads `isDarkMode`, because a dark theme still has a light status background. A single CSS expression cannot choose lighten or darken with the current builders, and every background is known at theme time (`law:T54`).
- The highlight, `token:--ai-color-hover-bg`, is the background's painted 8-bit channels mixed 12% in gamma sRGB, emitted as the `rgb()` literal of the rounded result, so the painted color is exactly the one the solves used. On neutral domains it mixes toward black when the text darkens and toward white when it lightens. On filled domains it mixes away from the text, which never lowers the contrast (`law:T53`).
- The reference luminance for a neutral text role is the lower of the background's and the highlight's when darkening, the higher when lightening, so a role that clears 4.5:1 there clears it on both (`law:T50`). Borders (`input-border`, `focus-ring`) are solved the same way at 3:1 (`law:T51`).
- `selected` is one theme-wide value per role (`token:--ai-color-selected` for primary, `-secondary-selected`, `-accent-selected`, `-quaternary-selected`), the same in every neutral domain, solved at 3:1 against the darkest neutral background and highlight in light mode or the lightest in dark mode (`law:T52`).
- Filled domains use pure black or pure white for every foreground role, whichever contrasts more with the fill. The worst case is a fill at Y*, about 4.58:1, so no fill is ever adjusted (`law:T14`, `law:T50`). Muted text, placeholder and links lose their color distinction inside a fill.
- Every value is an `rgb()` literal solved in JavaScript from the palette. No value is a relative-color expression, and none refers through `var()` to a property its own rule declares, which would be a cycle that computes to nothing (`law:T56`). Literals also keep the stylesheet small, about 13 KB.
- The root map holds nine of the tokens, with the `page` domain's values: `token:--ai-color-link`, `token:--ai-color-link-visited`, `token:--ai-color-placeholder`, `token:--ai-color-input-border`, `token:--ai-color-hover-bg`, `token:--ai-color-selected` and the three `-selected` roles. `link` and `link-visited` equal the readable colors so existing links do not change. Every root key that existed before keeps its value (`file:src/theme/contrastDomains.ts#contrastRootVariables`, `law:T57`).
- Delivery: `file:src/theme/themeContext.tsx#ThemeProvider` renders the text as a `<style>` element with the id `file:src/theme/contrastDomains.ts#TOOLCRIB_CONTRAST_DOMAINS_STYLE_ID` (see Provider and client emission). `file:src/theme/serverThemeCSS.ts#computeServerThemeCSS` returns the same text as `contrastDomainsCSS`, so the server and client text are identical (`law:T55`). The module has no `'use client'` directive and no module-scope side effects, so the server path can import it.
- The whole stylesheet is wrapped in one `@media not (forced-colors: active)` block, so no domain rule applies under forced colors (`law:T64`, `law:T55`).
- Components that set `data-ai-domain` (on the element that paints the background, computed after any consumer `data-*`): in border mode `data-ai-domain="surface"` (in surface mode `surface-2`, `law:T63`) on Modal, AlertDialog, the Drawer panel, Popup, HoverCard, the DropdownMenu, ContextMenu and DataTable column-menu popups, the Select popup, the Combobox popup and ChartTooltip; `<s>-bg` on a soft subtheme Alert, Badge, Block and Combobox chip (`file:src/theme/colorVariant.ts#resolveColorVariant` returns it as `domain`). Solid, outline and soft variant results start none. Tooltip and Toast carry none (`law:T60`). Inside an overlay, `Block background="primary"` paints the overlay's background; this is accepted.
- `file:src/components/Link/Link.tsx#Link` and `file:src/theme/serverThemeCSS.ts#TOOLCRIB_LINK_CSS` (`a, .ai-link`) set the property `text-decoration-line` to `underline`, never with `!important`, so Breadcrumb and Sidebar links keep their inline `none`. `<Link>` means a link in running text.
- Follow-ups, not done: filled domains, Button domains, the tint and Heatmap bases (planned law T59), hover highlights and level P (see Surface mode).

### Surface mode

Surface mode tells containers apart by their level instead of by a line. `issue:1252` is the design and `issue:1289` the build.

- Setting: `file:src/theme/defaultParameters.ts#Separation` is `border` or `surface`. The theme parameter `separation` defaults to `defaultParameters.separation`, which is `border`; `file:src/theme/defaultParameters.ts#resolveSeparation` sends any other value to that default, read at call time. `ThemeProvider` carries it, and `setSeparation` changes it.
- Context: `file:src/theme/SurfaceContext.tsx#SurfaceProvider` starts a region. It sets the region's `separation` (omitted, it inherits) and restarts the depth at 0. It renders no element and sets no attribute or variable, and the separation travels by React context only, so a portaled popup or modal follows the region of its trigger's place in the tree, never its DOM ancestors. `file:src/theme/SurfaceContext.tsx#useSurface` reads the separation and depth.
- Level function: a container at depth d paints level `min(d + 1, 3)`, painting `token:--ai-color-surface-1` to `-3` inline and setting `data-ai-domain="surface-<level>"`, so the contrast domain of that level governs its content. Its content is at depth d + 1. The page is level 0 and the deepest level is 3 (`law:T62`).
- Border to surface mapping: in border mode a container draws its line and its `surface` tone; in surface mode it takes its level and drops the line. A container that keeps an explicit border (a prop or an `overrides` value that differs from the slice default) keeps it, takes no level and does not step the depth; a restated default is not a choice. A Block is a container for `surface` and `container` backgrounds only. `AppShell.Main` is page level. A region started inside a bordered container keeps that region's first container edge. A composite (Carousel, Filmstrip, Gallery, Viewer) gives each frame level `depth + 1` as siblings (`law:T67`).
- Overlays: a portaled overlay is level 2 in surface mode, whatever the trigger's depth, with its own nested containers stepping up from there (a Card in a Modal is level 3). It keeps its shadow. In border mode it keeps `data-ai-domain="surface"` (`law:T63`, `law:T60`).
- DataTable interior fills: when the DataTable's frame took level L (`useSurfaceContainer().level` is not null), its fills split in two kinds, following the Card footer. Base fills (the opaque underlay of pinned body cells, in body and placeholder rows) paint level L and carry no domain of their own. Toned fills (the header row, the pinned header cells including select-all and row commands, stripe rows and the pagination footer) paint `nextLevel(L)`, capped at 3, and each carries `data-ai-domain="surface-<that level>"` on the painting element, so its text follows that domain with no wrapper. A pinned cell is its row's own fill over level L, so a striped pinned cell reads L + 1. At L = 3 the toned level equals the frame's, so stripes vanish and the header row and footer paint `surface-3` or nothing; the table lines stay, sticky header cells stay opaque, and no fallback colour is added. Controls (pagination buttons, page-size select, quick-filter input, row checkboxes and radios) are not interior fills and keep `token:--ai-color-surface`. With no frame level (border mode) every fill keeps its pre-surface token (`law:T69`, `law:T65`).
- DataTable stripe variable: in surface mode `file:src/components/DataTable/DataTableSlice.tsx` stops emitting `--ai-table-stripe-bg` except `transparent` when the slice's striped field is false, so stripes fall through to the toned level, on the client and the server alike. A consumer-set `--ai-table-stripe-bg` wins only when the table has no level; at a level (including inside a region) the stripe fill is the toned level directly and the variable is never read. Border mode still emits the container-tone value (`law:T70`).
- Edge mechanism: a dropped edge writes its width as `var(--ai-edge-width, <border-mode width>)` and sets `data-ai-edge="drop"`. `file:src/theme/serverThemeCSS.ts#TOOLCRIB_EDGE_CSS` sets `--ai-edge-width: 0` for that attribute, inside `@media not (forced-colors: active)`. It is a constant, delivered as `edgeCSS` by `computeServerThemeCSS` and as a `<style>` element with the id `file:src/theme/themeContext.tsx#TOOLCRIB_EDGE_STYLE_ID` by `ThemeProvider`, so the server and client text are identical and no parameter changes it (`law:T68`).
- Forced colors: the contrast-domain stylesheet is one `@media not (forced-colors: active)` block, so under forced colors no domain rule applies, system colors win, and a dropped edge falls back to its border-mode width (`law:T64`). `color-scheme` on a dark domain is emitted by the domain rule inside that block.
- Outlines: in surface mode a control reads `token:--ai-color-input-border` for its outline, which is at least 3:1 on its level's background; in border mode it reads `token:--ai-color-border` (`law:T66`).
- Border mode is the baseline: with `border` as the separation and no region every component emits what it emitted before surface mode (`law:T65`).
- Level P, a separate tone for portaled content tunable apart from the 0 to 3 ramp, is a follow-up (`issue:1289`). It swaps the overlay domain from `surface-2` to a domain of its own and changes nothing in the levels, edges or forced colors.

### Scale and sizing domains

- `file:src/theme/scale.ts` is the only file that authors sizing numbers: step factors, per-domain base units, font ratios, extent units. Every size elsewhere resolves through `file:src/theme/scale.ts#resolveSize` into a `calc()` over variables.
- Ladders: `file:src/theme/scale.ts#Size5` (xs to xl) and `file:src/theme/scale.ts#Size3` (sm, md, lg, a subset). `none` is a bare `0`; `hairline` is the keyword `thin`, never multiplied. `file:src/theme/scale.ts#normalizeSize` and `file:src/theme/scale.ts#fieldStep` collapse an unknown value to a safe step.
- Domains (`file:src/theme/scale.ts#SCALE_DOMAINS`): space, control, thickness, blur, alpha, radius. A resolved size is unit times `token:--ai-scale` times the step factor times a per-site factor. `alpha` ignores `--ai-scale` and clamps to 1.
- Step factors: `file:src/theme/stepKits.ts#STEP_KITS` holds named spreads, `file:src/theme/stepKits.ts#normalizeStepFactors` makes any input four in-band, on-grid factors plus `md` equal to 1.
- Fonts: `file:src/theme/scale.ts#FONT_RATIOS` times the master font size, in px, `--ai-font-size-<step>`. `token:--ai-scale` does not scale fonts. `token:--ai-font-size-control-md` and its siblings map the three control sizes onto ladder steps.
- Extent: a viewport-relative domain, `file:src/theme/scale.ts#resolveExtent`, capped at `100vw` or `100vh`. `file:src/theme/scale.ts#extentGroup` varies over the viewport width: its base row goes in the `:root` rule and `file:src/theme/sections.ts#groupBlocks` writes one mobile-first `@media (min-width)` block per breakpoint (`file:src/theme/responsive.ts#BREAKPOINTS`) that differs from the one below, so the stylesheet, not JavaScript, picks the tier. The unit variables are `token:--ai-unit-extent` and `token:--ai-unit-extent-block`.
- Per-domain emitters: `file:src/theme/padding.ts#getPaddingVariables`, `file:src/theme/margin.ts#getMarginVariables`, `file:src/theme/radius.ts#getRadiusVariables`, `file:src/theme/shadow.ts#getShadowVariables`, and `file:src/theme/controlSize.ts#resolveControlPadding` for sized controls. The padding, margin and radius slices can take a responsive configuration (`file:src/theme/responsive.ts#ResponsiveModeConfig`): their group (`file:src/theme/groups/tierGroup.ts#tierGroup`) varies over the viewport width.
- Other global families: motion (`file:src/theme/animation.tsx#getAnimationVariables`, for example `token:--ai-duration-normal` and `token:--ai-easing`), typography (`file:src/theme/typography.tsx#getTypographyVariables`, for example `token:--ai-font-sans`), layering (`file:src/theme/zIndex.ts#Z_INDEX`, `file:src/theme/zIndexStack.tsx`), viewport and safe-area insets (`file:src/theme/viewport.ts`).

### Slices, overrides, subthemes, domains

- `file:src/theme/slice.ts#ThemeSlice` is the unit of component theming: an id, a category, a default state, `getCSSVariables`, and optional `fieldVars` (state field to the variables it influences). `file:src/theme/slice.ts#globalThemeSliceRegistry` holds every registered slice; `file:src/theme/registerThemeSlices.ts#ensureThemeSlicesRegistered` populates it lazily and both emission paths call it before reading.
- Each slice's data stays in its own file and registers eagerly with the registry; the Theme Editor draws its control from the group descriptors (`file:src/components/ThemeEditor/deriveControls.tsx#deriveControls`) with the labels and layout in `file:src/components/ThemeEditor/sliceSpecs.ts#SLICE_SPECS`, so a consumer that never mounts the editor does not bundle its controls.
- `file:src/theme/slice.ts#getSparseVariables` computes only the variables a partial state touches, through `fieldVars`. A slice without `fieldVars` returns its full result, which is correct but shadows the global value for fields the caller never named.
- `file:src/theme/useSliceOverrides.ts#useSliceOverrides` turns a component's `overrides` prop into `{ vars, subtheme }`. The component spreads `vars` into its root `style` after its own properties.
- `file:src/theme/useSliceOverrides.ts#useResolvedSubtheme` serves components that have a subtheme but no slice. `file:src/theme/subtheme.ts#resolveSubtheme` is the single place that knows a subtheme's variable names.
- `file:src/theme/StyleDomainContext.tsx#StyleDomainProvider` lets a subtree default to a subtheme. It is React context rather than CSS inheritance because portaled overlays leave the DOM subtree but stay in the React tree. The instance value wins over the domain value, and providers nest as `dd:4` describes.
- `file:src/theme/SliceContextContext.tsx` supplies the live palette and dark-mode flag to `useSliceOverrides`, so an instance override computes the same colors as `:root`.

### Provider and client emission

- `file:src/theme/themeContext.tsx#ThemeProvider` holds parameters and slice states, computes the palette (memoized), builds `cssVariables` by merging palette variables, slice variables and `scaleVariables`, and renders its sheets as `<style>` elements before its children, so they are in server HTML. Nothing is written inline on `<html>`.
- The sheets are the root variables, the responsive tiers, contrast domains, typography base, link, theme transitions, dropped edge, scrollbar, the scale `@property` rules (`token:--ai-scale` and the rest), extent tiers, shared keyframes, living color, the interaction rules and the first-paint rules. A first-paint rule is one that changes how server HTML looks with no interaction.
- Rules that declare `--ai-*` variables select `:where(:root)`, which has no specificity, so an app's `:root` rule wins wherever it sits.
- `file:src/theme/styleWriter.tsx` is the only code that writes document CSS. It renders the provider's sheets, or writes them into `targetDocument`. A component's sheet is hoisted by React, or written to the document head when there is a `nonce` or a `targetDocument`. Both happen before any layout effect below them.
- Some things depend on measurement and appear only after hydration, such as the edge fade of `component:ScrollArea`.
- A variable family under responsive control is left out of the root rule, so only its `@media` blocks declare it.
- The provider emits `event:theme:changed` from an effect, with parameters, palette and variables.
- `file:src/theme/themePersistence.ts#captureThemeSnapshot` and `file:src/theme/themePersistence.ts#applyThemeSnapshot` round-trip the full theme state; `file:src/theme/themeFileTransfer.ts` moves it through files. Apply validates first and changes nothing on failure.
- `targetDocument` and `nonce` thread through every injection: a portaled iframe document gets its own variables, and a strict nonce-based `style-src` accepts every tag.

### Server emission

- `file:src/theme/serverThemeCSS.ts#computeServerThemeCSS` is the DOM-free counterpart: given the same `initialParameters` and `initialSliceStates`, it returns separate strings (root variables, responsive, extent, typography, link, keyframes, transitions, living color, scrollbar), the same text the provider renders. An app does not need to call it.
- The module has no `'use client'` directive and must not import `file:src/theme/themeContext.tsx`: a client-marked module makes every export unusable from a Server Component.
- `rootVariablesCSS` is concatenated text, the only place theme values are joined into markup. A declaration whose name is not a custom property, or whose value contains `<`, `>`, `{`, `}` or `;`, is dropped.
- `computeServerThemeCSS` returns no `@property` rules; the provider renders them itself.

### Token naming and tiers

- Namespace: every theme token starts with `--ai-`. Colors are `--ai-color-<role>`; text on a fill or surface is `--ai-color-on-<fill>` (for example `token:--ai-color-on-primary`); status text on a neutral background is `--ai-color-<status>-text` (for example `token:--ai-color-error-text`).
- Category first, state last: `token:--ai-shadow-hover`, `token:--ai-transform-hover`, `token:--ai-duration-normal`.
- Tiers:
  - Primitive: raw palette leaves and luminance numbers (`token:--ai-lum-surface-0`, the shared `token:--ai-hue-base`). Solves read them; app code does not paint with them.
  - Semantic: a named role (`token:--ai-color-text`, `token:--ai-color-text-muted`, `token:--ai-color-border`, `token:--ai-color-focus-ring`, `token:--ai-color-link`, the surface backgrounds and their texts).
  - Situational: one usage, for example a state-carrying fill. No token of this tier is emitted.
- The names are the ones a model with no repository context reaches for most often (probe results are in `issue:1252`). The one deliberate departure is `on-<fill>`, chosen because it cannot be read as text colored by the fill.
- A manifest-derived list of every variable is `ai-docs/component-manifest.json`'s `themeSystem.cssVariables`; this document references tokens, it does not list them.

## F. Flow

Each stage takes the previous stage's output and guarantees something the next stage depends on. A stage that breaks its guarantee fails a law, not just a test.

### Stage 1: HSV input to normalized color

- Takes: any HSV triple, including NaN, negative or out-of-range parts.
- Guarantees: hue in `[0, 360)`, saturation and value in `[0, 100]`, never NaN; normalization is idempotent and hue is an angle (`law:T07`, `law:T08`, `law:T09`, `law:T10`).
- Conversions to RGB, hex and CSS are standard and lose nothing beyond rounding (`law:T01`, `law:T02`, `law:T03`).

### Stage 2: normalized color to palette

- Takes: `ThemeParameters` (base color, harmony mode, hue spread, saturation and darken factors, dark flag, surface contrast).
- Guarantees: four distinct hue roles for every mode (`law:T21`, `law:T38`); an invalid harmony mode behaves as the default (`law:T37`); the chart series are fixed and separable (`law:T22`); subthemes meet their contrast promises as rendered (`law:T19`, `law:T20`); text roles clear 4.5:1 on the surfaces they sit on (`law:T18`).
- The luminance and contrast primitives it relies on are monotone and bounded (`law:T04`, `law:T05`, `law:T06`), which is what makes the bisecting solvers exact (`law:T11`, `law:T12`, `law:T13`, `law:T16`).

### Stage 3: palette to CSS variables

- Takes: a `GeneratedPalette`, the resolved padding, margin and radius modes, the dark flag and the surface contrast.
- Produces: palette colors as literals; contrast-solved roles as CSS expressions over `--ai-lum-*` numbers; neutral leaves as `hsl(var(--ai-hue-base) ...)`.
- Guarantees: every emitted color is the same color as its HSV (`law:T03`); every surface text clears 4.5:1 on its own level as rendered (`law:T47`); level backgrounds are ordered and distinct (`law:T48`, `law:T49`); `law:T14` holds for black-or-white picks.
- Every renamed token has one name: no emitted declaration or `var()` reference carries a previous name (`law:R1` records the post-conditions), and no existing root value changes when tokens are added (`law:T57`, checked with `kit:narrow-oracle`). Emission is collected with `kit:theme-emission-collector`.
- The contrast-domain stylesheet is a separate output of the same palette (see Contrast domains under Parts); it is not part of the variable map.

### Stage 4: variables to the document

- Client: `ThemeProvider` writes each variable to `<html>` inline, skipping responsive-controlled keys, and injects the stylesheets. Server: `computeServerThemeCSS` returns the same variables as `:root` text through the sanitizer, so output is safe to render into a `<style>` tag (`law:T33`).
- Guarantees: the two paths produce the same variable set for the same input; responsive blocks are `:root` first, then ascending `min-width` blocks (`law:T34`); a snapshot applied to the provider reproduces the captured state (`law:T30`, `law:T31`, `law:T32`).
- Why inline plus stylesheet: inline writes make updates immediate and exact, while `@media` and `@property` need stylesheet text; the two never carry the same key.

### Stage 5: slice variables

- Takes: slice states merged over each slice's `defaultState`, plus the palette context.
- Guarantees: `getCSSVariables` is total and never yields an undefined value, even for corrupted state (`law:T28`); `getSparseVariables` returns a subset of the full output with equal values, and every `fieldVars` entry names an emitted variable (`law:T27`). Slice registration order decides collisions: the latest registration wins.
- Every enum field on a slice state is on a ladder or is registered as a non-ladder field (`law:Z01`); no new literal `rem` lands in a slice or theme file (`law:Z02`).

### Stage 6: component reads

- A component reads theme values only through `var(--ai-...)`, `file:src/theme/scale.ts#resolveSize` and its siblings, `file:src/theme/useSliceOverrides.ts#useSliceOverrides` and `file:src/theme/subtheme.ts#resolveSubtheme`.
- A read of a radius, padding, margin or shadow token carries no fallback literal (`law:Z09`). The provider is required; the only fallback is the `@property` initial value.
- Sizes follow the scale laws: `law:Z03` for the formula and ladder, `law:Z04` for hairline, `law:Z05` for fonts, `law:Z06` for extents, `law:Z07` for step spreads, `law:Z08` for the avatar's round mode.

### Expression levels

Every value the theme emits, and every value a component writes, sits at one of three levels. The level decides what the value follows at runtime. For a calc, so does where it is written.

- **Constant:** a literal with no `var()` and no function over other values. Examples: palette colors as `hsl()`, the contrast-domain `rgb()` literals, the `--ai-lum-*` numbers, step factors. A constant means the same thing wherever it is read.
- **Var:** a bare `var(--ai-...)` reference. It resolves on the element that reads it, so inside a `[data-ai-domain]` element it yields the domain's value.
- **Calc:** any CSS function over other values: `calc()`, `clamp()`, `sign()`, `color-mix()`, a relative color `color(from ...)`, and `hsl(var(--ai-hue-base) ...)`. Examples: the contrast solves in `file:src/theme/cssContrast.ts`, `file:src/theme/cssContrast.ts#blackOrWhiteOn`, the soft tints of `file:src/theme/colorVariant.ts#resolveColorVariant`, the `.ai-btn` hover in `file:src/theme/interactionStyles.ts`, and every size from `file:src/theme/scale.ts#resolveSize`.

Where a calc is written:

- **Declared calc:** a custom property whose value is a calc. A custom property substitutes its `var()`s on the element that declares it, and descendants inherit the substituted text. The root text solves and `--ai-color-on-<fill>` are declared on `<html>`, so everything below reads them with the page's inputs. A declared calc follows a domain only where a domain rule redeclares it, and the domain rules redeclare their roles as constants (see Contrast domains under Parts).
- **Use-site calc:** a calc written in the property that paints, in an inline `style` or in a rule on the painting element. It reads the variables in force on that element, so a calc over `token:--ai-color-bg` follows the nearest domain.
- A value that has to follow its domain is a var or a use-site calc, never a declared calc.

Live inputs are the scale family: `token:--ai-scale`, `--ai-scale-<step>` and `--ai-unit-<domain>` (for example `token:--ai-unit-space`). They are initial values meant to change at runtime and are only meaningful inside `calc()`. Nothing resolves or snapshots them, so a token built from a live input is redeclared wherever the input can change, or is written at the use site. Every other variable is a constant or a declared calc. Contrast solves do not depend on scale inputs, so redeclaring them under a scope never conflicts with a live input.

### Color spaces

- Every color calc names its space, chosen for its job. Tints, hover and highlights mix in gamma-encoded sRGB (`color-mix(in srgb ...)`). The contrast solves work in `srgb-linear`, where WCAG luminance is defined. The Heatmap ramp (`file:src/components/Chart/sequentialColor.ts`) mixes in `oklab`.
- JavaScript that predicts or checks a color the stylesheet paints works in that calc's space. `file:src/theme/hsv.ts#mixHSVInSRGB` mirrors `color-mix(in srgb)` (`law:T17`). The contrast-domain highlight is mixed in gamma sRGB on 8-bit channels, as the stylesheet would mix it. A change to a calc's space changes its mirror in the same change.
- JavaScript-only math is free to use any space: the solvers work on luminance, and the surface-level and CVD checks use OKLab.

### Non-CSS painters

- CSS resolves every level, but a painter outside CSS does not: canvas 2D, WebGL, or a library that takes a color string. To these, `var(...)` is not a color. `getPropertyValue` on a declared calc returns its substituted text, which is still a calc.
- The read that works at every level is a computed `color`. Set the `style.color` of an element inside the right domain to `var(--ai-...)`, then read `getComputedStyle(element).color`, which returns a resolved color.
- A read is a snapshot. `event:theme:changed` is the engine's runtime signal, so a non-CSS painter listens for it, reads its colors again and repaints.
- `@property` rules (`file:src/theme/scale.ts#scaleInitialValuesCSS`) register each scale variable with an initial value equal to its default emission. One renderer (`file:src/theme/propertyRules.ts#propertyRulesCSS`) writes them from each variable's declared kind and initial value: typed `<number>` or `<length>`, except the five `rem` units (space, control, thickness, blur, radius), which are `*` because browsers reject a typed `rem` initial value. They are injected by the client provider only; the server emits none. Because the initial value is the single fallback, no component writes `var(--x, literal)` for a scale variable.

## L. Laws

Law text lives in `contributing/LAWS.md`. One line each on what the law guards here.

### Color engine

- `law:T01`: HSV to RGB is standard, so every later color is built on a correct base.
- `law:T02`: hex parsing round-trips, so imported colors are exact.
- `law:T03`: the emitted `hsl()` equals the HSV within rounding.
- `law:T04`: luminance follows the WCAG formula, the basis of every contrast number.
- `law:T05`: luminance is monotone in value and saturation, which the bisection solvers need.
- `law:T06`: contrast ratio is bounded and symmetric.
- `law:T07`: normalized HSV is always in range and never NaN.
- `law:T08`: normalization is idempotent and periodic in hue.
- `law:T09`: hue shifts compose as a circle action.
- `law:T10`: saturation and value adjustments stay clamped and monotone.
- `law:T11`: the bisection solver reaches the requested ratio.
- `law:T12`: when it cannot, it returns the true extreme.
- `law:T13`: a compliant color is a fixed point and hue is preserved.
- `law:T14`: black or white text on any fill reaches 4.5:1.
- `law:T15`: quantizing to CSS precision is idempotent and in range.
- `law:T16`: the rendered solver holds on painted colors, including several backgrounds.
- `law:T17`: sRGB mixing matches `color-mix()`.

### Palette and subthemes

- `law:T18`: palette text roles clear 4.5:1 on their surfaces in every mode and harmony.
- `law:T19`: subtheme text clears 4.5:1 on its surfaces.
- `law:T20`: subtheme fills clear 3:1 and their on-fill text 4.5:1.
- `law:T21`: harmony hue geometry matches the named scheme.
- `law:T22`: chart series stay separable under normal and simulated color vision.
- `law:T37`: an unknown harmony mode never throws and falls back to the default.
- `law:T38`: the CVD modes keep roles and subtheme fills pairwise separable under simulation.

### Surface levels

- `law:T47`: surface level texts are readable on their own level.
- `law:T48`: level backgrounds deepen monotonically in each mode.
- `law:T49`: adjacent levels differ by a minimum OKLab distance.

### Contrast domains

- `law:T50`: every text role clears 4.5:1 on its domain's background and highlight.
- `law:T51`: input borders and focus rings clear 3:1 on both, in neutral domains.
- `law:T52`: each `selected` token is one theme-wide value that clears 3:1 on every neutral background and highlight.
- `law:T53`: on a fill, the highlight never lowers the text contrast.
- `law:T54`: text direction depends on the background's luminance alone.
- `law:T55`: server and client domain text are identical (inside the forced-colors wrapper) and safe inside a `<style>` tag.
- `law:T56`: no custom property's value refers to a property its own rule declares.
- `law:T58`: the seeds each role is solved from have no law of their own (a recorded gap).
- `law:T60`: a component sets `data-ai-domain` on its painting element exactly where the contract says (soft + subtheme gives `<s>-bg`; the listed overlays give `surface` in border mode and `surface-2` in surface mode; every other row gives none).
- `law:T61`: a Card, an input and a neutral Badge stay at 4.5:1 inside each `<s>-bg` domain.

### Surface mode

- `law:T62`: a container at depth d paints level `min(d + 1, 3)`, and a provider restarts the depth.
- `law:T63`: every listed overlay is level 2 for every trigger depth, and its nested container is level 3.
- `law:T64`: no domain rule applies under forced colors.
- `law:T65`: border mode emits what it emitted before surface mode.
- `law:T66`: a control's outline is at least 3:1 on its level in surface mode.
- `law:T67`: dropped and kept edges follow the edge table (partial: composites by example).
- `law:T68`: `data-ai-edge="drop"` appears only in surface mode, and its rule is a constant inside the forced-colors condition.
- `law:T69`: DataTable base fills paint level L, toned fills paint `min(L + 1, 3)` with their own domain, and the tone disappears at the cap.
- `law:T70`: in surface mode the slice emits no stripe variable except `transparent` when the slice's striped field is false, and a consumer value wins only when the table has no level.

### Layering, motion, interaction

- `law:T23`: the z-index tiers form a strict total order.
- `law:T24`: concurrent stack registrations get distinct depths.
- `law:T25`: durations are ordered fast, normal, slow for every preset.
- `law:T26`: reduced motion zeroes every duration.
- `law:T35`: easing control points stay in range.
- `law:T36`: the focus ring is visible against adjacent colors.

### Slices, persistence, emission

- `law:T27`: sparse variables are a consistent subset of the full output.
- `law:T28`: slices are total on corrupted state.
- `law:T29`: viewport insets are finite, non-negative lengths.
- `law:T30`: only schema-valid snapshots are accepted, and applying one is atomic.
- `law:T31`: reading a theme file always settles with a documented outcome.
- `law:T32`: export then import is the identity.
- `law:T33`: server root declarations cannot escape a `<style>` tag.
- `law:T34`: responsive CSS has the right cascade order.
- `law:R1`: retired as an isomorphism; its post-conditions (no previous name is emitted or referenced, every new name is) remain.
- `law:T57`: existing root values are unchanged by added tokens, and the nine added tokens carry the page domain's values.

### Sizing scale

- `law:Z01`: every enum field is on a ladder or registered as not on one.
- `law:Z02`: literal `rem` outside the scale file is on an exact-count allowlist.
- `law:Z03`: a size is unit, scale, step and factor, with `md` the identity.
- `law:Z04`: `hairline` is the keyword `thin`, never multiplied.
- `law:Z05`: the font ladder is master size times ratio, and the scale does not touch fonts.
- `law:Z06`: an extent is the viewport-capped product on its own axis.
- `law:Z07`: step factors are banded, total, idempotent and increasing.
- `law:Z08`: a round avatar is `50%` regardless of the radius mode.
- `law:Z09`: reads of the four emitted size families carry no fallback.
- `law:Z10`: a detached Drawer header always floats inset; its `none` margin resolves to `md`, and its radius follows `detached` alone.

## K. Kits

- `kit:theme-emission-collector`: one call gathers everything the theme emits over a fixed input grid; every emission law starts here.
- `kit:narrow-oracle`: a change that adds tokens is checked against a fixture of the old keys taken from the code before the change, so existing values cannot move.
- `kit:theme-grid`: the 1776-theme input grid every contrast-domain law runs over.
- `kit:domain-css-oracle`: domain tables, role lists, Y*, the highlight mix and a painter, written from the contract so contrast-domain laws never read `src/theme`.
- `kit:domain-theme-view`: one grid theme evaluated into per-domain painted colors.
- `kit:surface-level-oracle`: surface-level laws compare against reference values written from the contract's table, never from `src/theme`.
- `kit:css-evaluators`: test-only evaluators for the subset of CSS the theme emits, so a solved color or a `calc()` is checked as a browser would paint it.
- `kit:cvd-oracle`: color-vision-deficiency simulation and OKLab distance written from the published matrices, for palette separation laws.
- `kit:rendered-contrast-solve`: every palette input that carries a contrast promise is solved against the painted color.
- `kit:css-contrast-solvers`: every contrast-derived text role is a CSS expression over a luminance number, not a JavaScript value.
- `kit:scale-resolve-size`: every component size resolves through the one formula; nothing authors a size literal.
- `kit:property-initial-values`: the single fallback for a scale variable is its `@property` initial value.
- `kit:step-kits`: named step spreads are the only table of step factors, normalized by one function.
- `kit:sparse-slice-variables`: a per-instance override emits only the variables its fields influence.
- `kit:theme-slice-registry`: a new component theme axis is one slice file, registered lazily, with its editor control in the consolidated controls file.
- `kit:subtheme-variables`: subtheme variable names come from one resolver.
- `kit:global-style-injection`: a rule that inline styles cannot express is injected once per document and id, with the CSP nonce.
- `kit:ladder-scan`: an AST scan with exact-count allowlists keeps sizing literals from growing.

## D. Decisions

### HSV stays the input; internal math is free

- Decision: the theme accepts HSV only. Contrast solving works on luminance, surface and CVD checks use OKLab, and the CSS solvers work in linear light.
- Rejected: an OKLCH or OKLab input (a second input model for every consumer to learn, for no gain a user could see in the Theme Editor); HSL input (a different parameterization of the same gamut, with no simpler hue story).
- Source: `issue:1252`.

### Contrast is a CSS expression over a luminance number

- Decision: contrast-derived text roles are emitted as relative-color expressions (`color(from <seed> srgb-linear ...)`) over `--ai-lum-*` numbers, with `file:src/theme/cssContrast.ts#CONTRAST_MARGIN` added to every ratio.
- Rejected: solving every role in JavaScript (the role would have to be recomputed and re-emitted whenever a scope changes its background, and could not follow a background that only the stylesheet knows); `color-contrast()` (unshipped); `contrast-color()` (black or white only, already covered by `file:src/theme/cssContrast.ts#blackOrWhiteOn`); style container queries (incomplete support).
- Source: `issue:1252`.

### Contrast domain values are literals solved in JavaScript

- Decision: a domain rule holds `rgb()` literals solved in JavaScript, and the text direction is chosen per domain in JavaScript. Fills are black or white, which needs no adjustment.
- Rejected: relative-color expressions per domain (the stylesheet reached 86 KB, and parsing it on every theme change made property tests exceed their time limit); a self-referencing `var()` (a cycle computes to nothing); one CSS expression for lighten-or-darken (not expressible with the builders); direction from `isDarkMode` (a dark theme has light status backgrounds); a `selected` value solved per domain (it would differ between domains for the same role).
- Source: `issue:1262`, `issue:1252`.

### Where a calc is written decides what it follows

- Decision: a value that follows its domain is a var or a use-site calc. A declared calc is read with the inputs of the element that declares it. Domain rules redeclare their roles as constants.
- Rejected: a declared calc over `token:--ai-color-bg` on `<html>` (it is frozen at the page background in every domain); redeclaring every calc inside each domain rule (the relative-color stylesheet reached 86 KB, see the domain-literal decision below).
- Source: `issue:1271`, `issue:1262`.

### A JavaScript mirror works in its calc's color space

- Decision: JavaScript that predicts or checks a painted color uses the color space of the CSS calc that paints it, and both change together.
- Rejected: checking in a different space from the paint (a law would then pass on colors the screen does not show).
- Source: `issue:1271`.

### Non-CSS painters read computed colors and repaint on theme change

- Decision: the documented read is a computed `color` on an element inside the domain, and a painter that reads it listens for `event:theme:changed`. The engine adds no hook for it.
- Rejected: `getPropertyValue` on the token (a declared calc returns calc text); a hook that returns a snapshot of values (it goes stale on every theme change and differs per domain).
- Source: `issue:1271`.

### Portaled overlays take one fixed surface domain

- Decision: a portaled overlay (modal, dialog, drawer panel, popup, hover card, menu, select and combobox popup, chart tooltip) sets `data-ai-domain="surface"` on its painting element in border mode, and `surface-2` in surface mode (level 2 whatever the trigger's depth, with its shadow kept; its nested containers step up from 2), whatever the trigger's own domain. Tooltip and Toast set none.
- Rejected: the level of the nearest ancestor (a portal's DOM ancestors are not its visual context).
- Source: `issue:1271`, `issue:1289`.

### Forced colors turn contrast domains off

- Decision: when the media feature `(forced-colors: active)` matches, no domain rule applies. The domain stylesheet is wrapped in `@media not (forced-colors: active)`, system colors win, and a dropped container edge returns its border-mode width through the unset `--ai-edge-width`. `color-scheme` on a dark domain is part of the domain rule, so it sits inside the wrapper too.
- Rejected: zeroing the edge with a fixed inline `0` (it would stay invisible under forced colors, where the border is the only separation).
- Source: `issue:1252`, `issue:1289`.

### Surface mode is context, not CSS cascade

- Decision: the separation and depth travel by React context (`file:src/theme/SurfaceContext.tsx#SurfaceProvider`), and a level is painted inline with an attribute for the domain, so portaled overlays and every depth follow without `@scope` or per-region variables. Separation is not emitted into the stylesheet, so the server text does not depend on it.
- Rejected: a CSS variable or attribute on the region (a portal leaves the region's DOM subtree).
- Source: `issue:1252`, `issue:1289`.

### Contrast is checked on the painted color

- Decision: palette inputs with a contrast promise use `file:src/theme/hsv.ts#ensureRenderedWCAGContrast`, and every text role is checked against the worst surface it sits on, as rendered.
- Rejected: exact-arithmetic ratios only (HSL rounding and 8-bit channels cost a few hundredths of a ratio, enough to fail an axe check on a promised 4.5:1); checking a role against one surface (a text role is painted on several).
- Source: `issue:1252`.

### Tokens follow one tier and naming convention

- Decision: `--ai-color-<role>` for every color token, `--ai-color-on-<fill>` for text on a fill, `--ai-color-<status>-text` for status text on a neutral background, category first and state last for every other family, and the tiers primitive, semantic, situational.
- Rejected: shadcn-style `background`/`foreground` (no votes in the probe); `<fill>-text` for text on a fill (reads as text colored by the fill; the cause of an undefined-variable defect); a `-text` suffix for both meanings; keeping state-first names (`--ai-hover-shadow`).
- Source: `issue:1255`, `issue:1252`. The names were chosen by the probe results recorded in `issue:1252`, not by preference.

### Surface levels are neutral tones, not borders

- Decision: depth is expressed by four stepped backgrounds with paired texts, solved in CSS, rather than by outlining each container. The bordered-mode neutrals stay as their own set.
- Rejected: folding `--ai-color-bg`, `--ai-color-surface` and `--ai-color-surface-container` into levels 0 to 3 (the card surface is lighter than the page in light mode, levels are darker, so the fold would switch every app to the level look); a fixed spacing between levels (`surfaceContrast` lets the Theme Editor tune separation).
- Source: `issue:1253`, `issue:1252`.

### One scale, one place for sizing numbers

- Decision: every size is `unit x scale x step x factor` over variables, with the numbers authored once in `file:src/theme/scale.ts`. Step factors are a ladder from a named kit (`file:src/theme/stepKits.ts#STEP_KITS`), roughly geometric over 0.5 to 2.
- Rejected: component-local rem literals (they bypass `--ai-scale`); a uniform-difference ladder (it cuts the top end's range, and size is judged by ratio); numeric spacing names such as `space-1` to `space-16` (the models' choice, but t-shirt steps are the ruled vocabulary).
- Source: `issue:1202`, `issue:1204`, `issue:1242`.

### No compatibility aliases

- Decision: a renamed token has one name. The previous name is absent from emission and from source, checked by post-condition tests (`law:R1`), not by an alias table. The rename is complete: the isomorphism against a frozen oracle that proved it is retired, because added tokens change the emitted text.
- Rejected: emitting both names for a release; a dev-time warning for the absent name. A consumer's agent reads the compile or review diff and updates call sites.
- Source: `issue:1255`, `agents:Testing`.

### No hard-coded fallback literals

- Decision: a read of a scale, radius, padding, margin or shadow variable has no `var(--x, literal)` fallback. The `@property` initial value is the single fallback, and the provider is required.
- Rejected: per-site fallback literals (they drift from the default, and a mount-time flash shows the drifted value); a generic fall-back-on-bad-input rule for parameters, ruled only for `harmonyMode` through `file:src/theme/defaultParameters.ts#defaultParameters`.
- Source: `issue:1246`.

### `light-dark()` is not used

- Decision: dark and light are two emissions chosen by the `isDarkMode` parameter, not one emission with `light-dark()` pairs.
- Rejected: `light-dark()` (it follows the document's `color-scheme`, not the theme parameter, so a theme in dark mode on a light-scheme page would paint the wrong half; every solve would also carry both branches).
- Source: `issue:1252`.

### Server and client share the pure functions

- Decision: `ThemeProvider` and `computeServerThemeCSS` call the same functions on the same inputs, and the server module stays free of `'use client'`.
- Rejected: a separate server implementation (it drifts); a client-only provider with a post-hydration flash.
- Source: `issue:1252`.

### Slice editor UI is separate from slice data

- Decision: a slice's variables stay in its own file and register eagerly; its editor control is derived from its groups and the table in `file:src/components/ThemeEditor/sliceSpecs.ts`.
- Rejected: a render function on the slice (every slice file would import the editor's field components, and an app that imports one component would bundle every control).
- Source: `issue:1252`.

### Sizing domains are data, not code branches

- Decision: a new sizing axis adds a domain to `file:src/theme/scale.ts#SCALE_DOMAINS` and a unit to `file:src/theme/scale.ts#SCALE_UNITS`; `file:src/theme/scale.ts#resolveSize` needs no new branch except `alpha`.
- Rejected: per-component scale helpers (they hide literals from the ladder scan).
- Source: `issue:1202`.

## Q. Questions

- Which content do the tones not cover (images, gradients, translucent backgrounds), and does an app-registered surface stay a flat opaque color? See `issue:1252#7597291256`.
- How is the color-space match between a calc and its JavaScript mirror enforced automatically: by construction (one constant names the space, and both the CSS builder and the mirror read it), by a scan that pairs every color calc in `src/` with a mirror in the same space, or both? See `issue:1271`.
- A non-CSS painter whose element moves into another domain receives no `event:theme:changed`. Does the engine signal a domain change, or is it the painter's own concern? See `issue:1271`.
- Should component bodies follow `--ai-scale`, or only slice-owned values, given about 770 literal `rem` sites that bypass it? See `issue:1229`.
- Should the adjust functions accept negative factors, and what do they return when they do? See `issue:1175`.
- Which slice fields lack `fieldVars` coverage, and should a missing entry be a build failure rather than an over-shadowing fallback? See `issue:1175`.
- What bound and which discontinuity list define Lipschitz continuity of the palette in the base color (T43)? See `issue:1175`.
- Does simulating color-vision deficiency twice equal simulating once, within a stated tolerance, once clamping is accounted for (T44)? See `issue:1175`.
- What remains of the CVD palette review points after the CVD harmony modes? See `issue:1175`.
- Which runtime lists mirror a theme union without a type-level equality check (T46 gaps: Theme Editor selector options, the generated-docs mode list)? See `issue:1175`.
