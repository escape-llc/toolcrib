# DD-0006 Surface mode

## S. Scope

Surface mode tells containers apart by their level instead of by a line. In scope: the separation setting, the level function, overlay levels, edges and lines, the absorbed inset and the DataTable's interior fills. Out of scope: the level colours and the contrast domains (`dd:1`), and the fold model (`dd:5`). `issue:1252` is the design.

## P. Parts

### Setting and context

`file:src/theme/defaultParameters.ts#Separation` is `border` or `surface`. The theme parameter `separation` defaults to `defaultParameters.separation`, which is `border`; `file:src/theme/defaultParameters.ts#resolveSeparation` sends any other value to that default, read at call time. `ThemeProvider` carries it, and `setSeparation` changes it.

`file:src/theme/SurfaceContext.tsx#SurfaceProvider` starts a region. It sets the region's `separation` (omitted, it inherits) and restarts the depth at 0. It renders no element and sets no attribute or variable, and the separation travels by React context only, so a portaled overlay follows the region of its trigger's place in the tree. `file:src/theme/SurfaceContext.tsx#useSurface` reads the separation and depth.

### Levels

A container at depth d paints level `min(d + 1, 3)`, painting that level's background inline and setting `data-ai-domain="surface-<level>"`, so the contrast domain of the level governs its content. Its content is at depth d + 1. The page is level 0.

In border mode a container draws its line and its `surface` tone; in surface mode it takes its level and drops the line. A container that keeps an explicit border (a prop or an `overrides` value that differs from the slice default) keeps it, takes no level and does not step the depth. A Block is a container for `surface` and `container` backgrounds only. `AppShell.Main` is page level. A region started inside a bordered container keeps that region's first container edge. A composite (Carousel, Filmstrip, Gallery, Viewer) gives each frame level `depth + 1` as siblings.

### Lines

`file:src/theme/surfaceDomain.ts#separates` is the one test for a line: it is drawn only between two regions that show the same tone, a region that paints nothing showing the ambient one. A container at depth 3 or deeper drops its edge although the tone above matches its own.

A dropped edge writes its width as `var(--ai-edge-width, <border-mode width>)` and sets `data-ai-edge="drop"`. `file:src/theme/serverThemeCSS.ts#TOOLCRIB_EDGE_CSS` sets `--ai-edge-width: 0` for that attribute inside `@media not (forced-colors: active)`. It is a constant, the same on the server and the client.

### Overlays

A portaled overlay is level 2 in surface mode whatever the trigger's depth, with its own nested containers stepping up from there (a Card in a Modal is level 3), and keeps its shadow. A toast is level 2 too. An overlay whose instance asks for its own border keeps it and takes no level (`file:src/theme/surfaceDomain.ts#overlayPaint`); its content is still at overlay depth.

### Absorbed inset

In surface mode `Card.Content` and `AppShell.Sidebar` without `paddingMode` are parts. A container that is a direct child of a part, or the child of a row marked `absorb` (`component:Grid`, `component:HStack`) that is itself a direct child, spans the part's full width with square corners, while the part's other children keep one inset in. The part publishes its inset (`file:src/theme/insetPart.ts#insetPartPadding`) and the first-paint rules decide with `:has(> ...)` (`file:src/theme/insetFirstPaint.ts#INSET_FIRST_PAINT_CSS`), so server HTML is already laid out. A portaled overlay is never absorbed.

### DataTable interior fills

When the DataTable's frame takes level L, base fills (the opaque underlay of pinned body cells, in body and placeholder rows) paint level L and carry no domain of their own. Toned fills (the header row, the pinned header cells including select-all and row commands, stripe rows and the pagination footer) paint level `min(L + 1, 3)`, and each carries `data-ai-domain` for that level on the painting element. A pinned cell is its row's own fill over level L. At L = 3 the toned level equals the frame's, so stripes vanish; the table lines stay and sticky header cells stay opaque. Controls (pagination buttons, page-size select, quick-filter input, row checkboxes and radios) keep `token:--ai-color-surface`. With no frame level every fill keeps its border-mode token.

In surface mode `file:src/components/DataTable/DataTableSlice.tsx` emits no `--ai-table-stripe-bg` except `transparent` when the slice's striped field is false, so stripes fall through to the toned level, on the client and the server alike. A consumer-set `--ai-table-stripe-bg` wins only when the table has no level.

### Forced colours and outlines

The contrast-domain sheet is one `@media not (forced-colors: active)` block, so under forced colours no domain rule applies and a dropped edge returns its border-mode width. In surface mode a control's outline reads `token:--ai-color-input-border`; in border mode `token:--ai-color-border`.

Border mode with no region emits no surface attribute or level.

## L. Laws

- `law:T62`, `law:T63`: level function and overlay levels.
- `law:T64`: no domain rule under forced colours.
- `law:T65`: border mode is the baseline.
- `law:T66`: control outlines.
- `law:T67`, `law:T68`: edges.
- `law:T69`, `law:T70`: DataTable fills and stripes.
- `law:T82`, `law:T83`, `law:T84`, `law:T85`, `law:T86`, `law:T87`: the absorbed inset and the line test.
- `law:T101`: one surface stamp.

## D. Decisions

- **Surface mode is context, not CSS cascade** (`issue:1252`, `issue:1289`). The separation and depth travel by React context, and a level is painted inline with an attribute for the domain. Rejected: a CSS variable or attribute on the region (a portal leaves the region's DOM subtree).
- **The inset is taken up by CSS** (`issue:1308`). The structure is the same in both modes and the server HTML is already laid out. Rejected: measuring or rewriting the tree in JavaScript.

## Q. Questions

- Portaled content has one fixed level. Does it get a tone of its own, tunable apart from the 0 to 3 ramp? See `issue:1289`.
