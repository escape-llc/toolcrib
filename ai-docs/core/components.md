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
