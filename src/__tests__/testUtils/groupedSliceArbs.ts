/**
 * Valid-value arbitraries for the groups of every grouped slice (#1307).
 *
 * A group is a sum or a record whose string leaves are closed enums, so an arbitrary derived from the
 * default state (a random string per string leaf) is not a valid group value. The snapshot property
 * tests use these for the slices that have them and derive the rest from `defaultState`. The schema
 * law test asserts every registered grouped slice has an entry, so a new grouped slice cannot be
 * skipped silently.
 *
 * The shared group types (`Spacing`, `Edge`, `Step`) have one arbitrary each, reused by every slice that
 * uses the group: the arbitrary is part of the group's definition as far as the tests go.
 */
import * as fc from 'fast-check';

const SIZE5 = ['xs', 'sm', 'md', 'lg', 'xl'] as const;
const SIZE3 = ['sm', 'md', 'lg'] as const;

/** The shared `Edge` group: no line, or a solid line of a width (a step or the hairline). */
export const edgeArb: fc.Arbitrary<unknown> = fc.oneof(
  fc.constant({ line: 'none' }),
  fc.record({ line: fc.constant('solid'), width: fc.constantFrom(...SIZE5, 'hairline') }),
);
/** The shared `Spacing` group, with or without `none`. */
export const spacingArb = (none: boolean): fc.Arbitrary<unknown> => fc.record({ step: fc.constantFrom(...(none ? [...SIZE5, 'none'] : SIZE5)) });
/** The shared ladder-step groups (blur, shadow, overlay, recede): a Size3 step, with or without `none`. */
export const step3Arb = (none: boolean): fc.Arbitrary<unknown> => fc.record({ step: fc.constantFrom(...(none ? [...SIZE3, 'none'] : SIZE3)) });

/** The unit groups (`constGroup`) of each grouped slice: they have one value, so no patch of them exists (an absent key). */
export const UNIT_GROUPS: Record<string, readonly string[]> = { drawer: ['motion'], animation: ['loop', 'transitionProperties'], tab: ['inactive'], tooltip: ['corner'] };
/** `keys` without the slice's unit groups: what a snapshot or a patch can name. */
export const withoutUnits = (id: string, keys: string[]): string[] => keys.filter((k) => !(UNIT_GROUPS[id] ?? []).includes(k));

const EDGES: readonly unknown[] = [{ line: 'none' }, ...[...SIZE5, 'hairline'].map((width) => ({ line: 'solid', width }))];
const steps = (ladder: readonly string[]): unknown[] => ladder.map((step) => ({ step }));
const SUBTHEMES = ['primary', 'secondary', 'success', 'info'] as const;

/**
 * Every valid value of every group of the six container slices (#1308 step 5, contract B1 table): finite, so the law
 * tests enumerate them and the arbitraries below draw from them.
 */
export const CONTAINER_DOMAINS: Record<string, Record<string, readonly unknown[]>> = {
  accordion: {
    headerPadding: steps(SIZE5),
    itemGap: steps([...SIZE3, 'none']),
    frame: [{ variant: 'ghost' }, ...['bordered', 'cards'].flatMap((variant) => EDGES.map((edge) => ({ variant, edge })))],
    panel: ['slide-fade', 'expand', 'scale-fade', 'none'].map((animation) => ({ animation })),
  },
  collapsible: { padding: steps(SIZE5) },
  tab: {
    size: steps(SIZE3),
    active: [
      ...['pills', 'underline', 'segment'].flatMap((variant) => SUBTHEMES.map((subtheme) => ({ variant, subtheme }))),
      ...SUBTHEMES.flatMap((subtheme) => EDGES.map((edge) => ({ variant: 'cards', subtheme, edge }))),
    ],
    inactive: [{}],
    panel: ['fade', 'scale-fade', 'none'].map((transition) => ({ transition })),
  },
  stepper: {
    size: steps(SIZE3),
    transition: ['slide', 'fade', 'none'].map((enter) => ({ enter })),
  },
  appshell: { density: steps([...SIZE5, 'none']) },
  sidebar: { itemGap: steps([...SIZE3, 'none']) },
};

/**
 * Every valid value of the one group of each slice of #1308 step 7, batch 1 (Separator, Breadcrumb, Toolbar, UIGroup,
 * Gallery, Kbd; the group names are the test author's API choice, see `slicesBatch1.ts`): finite, so the law tests
 * enumerate them.
 */
export const BATCH1_DOMAINS: Record<string, Record<string, readonly unknown[]>> = {
  separator: { thickness: steps(['none', ...SIZE5]) },
  breadcrumb: { gap: steps(SIZE5) },
  toolbar: { slotGap: steps(['none', ...SIZE5]) },
  uigroup: { overlap: steps(['none', ...SIZE3]) },
  gallery: { thumbnail: ['square', 'landscape', 'portrait', 'auto'].map((aspectRatio) => ({ aspectRatio })) },
  kbd: { bottomEdge: ['raised', 'flat'].map((appearance) => ({ appearance })) },
};

/**
 * Every valid value of every group of each slice of #1308 step 7, batch 2 (AlertDialog, Popup, HoverCard, DropdownMenu,
 * ContextMenu, Toast; the group names are the test author's API choice, see `slicesBatch2.ts`): finite, so the law tests
 * enumerate them. A shadow, a border and a backdrop are a Size3 step or `none`; an overlay darkness and a menu's item
 * padding are a Size3 step; Toast's accent is a choice of two.
 */
export const BATCH2_DOMAINS: Record<string, Record<string, readonly unknown[]>> = {
  alertdialog: { backdrop: steps([...SIZE3, 'none']), overlay: steps(SIZE3) },
  popup: { shadow: steps([...SIZE3, 'none']), border: steps([...SIZE3, 'none']) },
  hoverCard: { shadow: steps([...SIZE3, 'none']), border: steps([...SIZE3, 'none']) },
  dropdownmenu: { shadow: steps([...SIZE3, 'none']), item: steps(SIZE3) },
  contextmenu: { shadow: steps([...SIZE3, 'none']), item: steps(SIZE3) },
  toast: { shadow: steps([...SIZE3, 'none']), accent: ['stripe', 'border-only'].map((style) => ({ style })) },
};

/**
 * Every valid value of every group of each slice of #1308 step 7, batch 3 (Label, Button, Input, FileUpload, ToggleGroup
 * (id `toggle`), Text; the group names are the test author's API choice, see `slicesBatch3.ts`): finite, so the law
 * tests enumerate them. A padding, gap or density is a Size5 step (a gap and an icon gap, the border width and the
 * icon gap with `none`); a weight and the Text scale are choices.
 */
export const BATCH3_DOMAINS: Record<string, Record<string, readonly unknown[]>> = {
  label: { weight: ['normal', 'medium', 'semibold', 'bold'].map((weight) => ({ weight })), gap: steps(SIZE5) },
  button: { weight: ['normal', 'semibold', 'bold'].map((weight) => ({ weight })), iconGap: steps(['none', ...SIZE5]) },
  input: { padding: steps(SIZE5), borderWidth: steps(['none', ...SIZE5]) },
  fileUpload: { density: steps(SIZE5) },
  toggle: { padding: steps(SIZE5) },
  text: { scale: SIZE3.map((scale) => ({ scale })) },
};

/**
 * Every valid value of every group of each slice of #1308 step 7, batch 4 (Select, Combobox, Tree, Rating, CommandPalette;
 * the group names are the test author's API choice, see `slicesBatch4.ts`): finite, so the law tests enumerate them. A
 * padding, indent, gap or icon size is a Size5 / Size3 step (Tree's two with `none`); CommandPalette's `list` is the
 * four-step ladder `sm | md | lg | xl` (owner ruling D4: no `xs`, no `none`).
 */
export const BATCH4_DOMAINS: Record<string, Record<string, readonly unknown[]>> = {
  select: { padding: steps(SIZE5), item: steps(SIZE3) },
  combobox: { padding: steps(SIZE5), item: steps(SIZE3) },
  tree: { indent: steps(['none', ...SIZE5]), itemGap: steps(['none', ...SIZE3]) },
  rating: { iconSize: steps(SIZE3), gap: steps(SIZE5) },
  commandpalette: { item: steps(SIZE3), list: steps(['sm', 'md', 'lg', 'xl']) },
};

/**
 * Every valid value of every group of each slice of #1308 step 7, batch 5 (Carousel, Chart, ScrollArea, DatePicker, ToggleControl; the
 * group names are the test author's API choice, see `slicesBatch5.ts`): finite. The sizes are Size3 steps (the shadow depth and the
 * edge fade with `none`); Carousel's `dotActive` and Chart's `grid` are choice groups.
 */
export const BATCH5_DOMAINS: Record<string, Record<string, readonly unknown[]>> = {
  carousel: {
    arrow: steps(SIZE3), dot: steps(SIZE3), gap: steps(SIZE3),
    dotActive: ['primary', 'secondary', 'success', 'info'].map((subtheme) => ({ subtheme })),
  },
  chart: { grid: ['visible', 'hidden'].map((style) => ({ style })), tooltip: steps(['none', ...SIZE3]), hover: steps(SIZE3) },
  scrollArea: { thumb: steps(SIZE3), fade: steps(['none', ...SIZE3]) },
  datepicker: { cell: steps(SIZE3) },
  togglecontrol: { size: steps(SIZE3) },
};

/**
 * Every valid value of every group of each slice of #1308 step 7, batch 6 (Avatar, Progress, VuMeter; the group names, the tag key
 * `kind` and the `{ value }` leaf are the test author's API choice, see `slicesBatch6.ts`). Avatar's and Progress's `corner` is a
 * sum: `round` (no field), or `rounded` with a radius step (`none` and the five steps). VuMeter's `thickness` is a clamped number
 * on [1, 3]: the domain lists both bounds, the default, interior points and the floats nearest a bound inside the range.
 */
export const BATCH6_DOMAINS: Record<string, Record<string, readonly unknown[]>> = {
  avatar: { corner: [{ kind: 'round' }, ...['none', ...SIZE5].map((radius) => ({ kind: 'rounded', radius }))] },
  progress: { corner: [{ kind: 'round' }, ...['none', ...SIZE5].map((radius) => ({ kind: 'rounded', radius }))] },
  vumeter: { thickness: [1, 1.0000000000000002, 1.25, 1.75, 2, 2.5, 2.9999999999999996, 3].map((value) => ({ value })) },
};

/**
 * Every valid value of every group of each slice of #1308 step 7, batch 7 (RadioGroup, Slider; the group names, the tag key `shape`
 * and the choice field `mode` are the test author's API choice, see `slicesBatch7.ts`). RadioGroup's `gap` is a Size5 step, its
 * `dotSize` a Size3 step. Slider's `trackHeight` is a Size3 step, its `thumb` a sum over the shape (`round | cap`) with a Size3 size
 * in both cases, its `detents` a choice off | on.
 */
export const BATCH7_DOMAINS: Record<string, Record<string, readonly unknown[]>> = {
  radiogroup: { gap: steps(SIZE5), dotSize: steps(SIZE3) },
  slider: {
    trackHeight: steps(SIZE3),
    thumb: ['round', 'cap'].flatMap((shape) => SIZE3.map((size) => ({ shape, size }))),
    detents: ['off', 'on'].map((mode) => ({ mode })),
  },
};

/**
 * Every valid value of every group of each slice of #1308 step 7, batch 8 (Tooltip, Viewer; the group names and the choice fields
 * `theme` and `style` are the test author's API choice, see `slicesBatch8.ts`). Tooltip's `theme` is a choice dark | light | accent,
 * its `size` a Size3 step, its `corner` a unit group (the one value `{}`). Viewer's `navButtonSize` is a Size3 step, its
 * `captionStyle` a choice plain | contrast.
 */
export const BATCH8_DOMAINS: Record<string, Record<string, readonly unknown[]>> = {
  tooltip: {
    theme: ['dark', 'light', 'accent'].map((theme) => ({ theme })),
    size: steps(SIZE3),
    corner: [{}],
  },
  viewer: {
    navButtonSize: steps(SIZE3),
    captionStyle: ['plain', 'contrast'].map((style) => ({ style })),
  },
};

/**
 * Every valid value of every group of each slice of #1308 step 7, batch 9a (typography, viewport, livingColor; the group names, the
 * choice field `family`, the tags `mode` and `enabled` and the bare numbers in a sum are the test author's API choice, see
 * `slicesBatch9a.ts`). The numbers are a finite list well inside every candidate bound. Typography's two families are choices, its
 * master font size and line height `{ value }` numbers; viewport's `inset` is `none` (no field) or `auto` / `manual` with four
 * insets; livingColor's `loop` is `off` (no field) or `on` with a duration.
 */
export const BATCH9A_DOMAINS: Record<string, Record<string, readonly unknown[]>> = {
  typography: {
    fontFamily: ['system', 'serif', 'monospace'].map((family) => ({ family })),
    monoFamily: ['system', 'cascadia', 'fira', 'courier'].map((family) => ({ family })),
    masterFontSize: [12, 14.6, 16, 20, 24].map((value) => ({ value })),
    baseLineHeight: [1.2, 1.5, 1.8, 2].map((value) => ({ value })),
  },
  viewport: {
    inset: [
      { mode: 'none' },
      ...['auto', 'manual'].flatMap((mode) => [[0, 0, 0, 0], [2.5, 0.25, 1, 0], [6, 6, 6, 6]].map((t) => ({ mode, top: t[0], right: t[1], bottom: t[2], left: t[3] }))),
    ],
  },
  livingColor: {
    loop: [{ enabled: 'off' }, ...[2, 6, 20].map((duration) => ({ enabled: 'on', duration }))],
  },
};

/**
 * Every valid value of the one group of each family of #1308 step 7, batch 9b (padding, margin, radius, shadow; the group name
 * `mode` and the value shapes are the test author's API choice, see `slicesBatch9b.ts`). Padding, margin and radius hold a section
 * over the viewport in normal form (a base and the tiers that differ from the tier below); shadow holds a bare depth step.
 */
const SECTIONS: readonly unknown[] = [{ base: 'md' }, { base: 'none' }, { base: 'xs', md: 'lg' }, { base: 'xl', sm: 'sm', lg: 'xs' }, { base: 'lg', xl: 'none' }];
export const BATCH9B_DOMAINS: Record<string, Record<string, readonly unknown[]>> = {
  padding: { mode: SECTIONS },
  margin: { mode: SECTIONS },
  radius: { mode: SECTIONS },
  shadow: { mode: ['none', 'sm', 'md', 'lg'] },
};

const finiteArbs = (domains: Record<string, Record<string, readonly unknown[]>>) =>
  Object.fromEntries(
    Object.entries(domains).map(([id, groups]) => [id, Object.fromEntries(Object.entries(groups).map(([g, values]) => [g, fc.constantFrom(...values)]))]),
  ) as Record<string, Record<string, fc.Arbitrary<unknown>>>;

const CONTAINER_ARBS = finiteArbs(CONTAINER_DOMAINS);
const BATCH1_ARBS = finiteArbs(BATCH1_DOMAINS);
const BATCH2_ARBS = finiteArbs(BATCH2_DOMAINS);
const BATCH3_ARBS = finiteArbs(BATCH3_DOMAINS);
const BATCH4_ARBS = finiteArbs(BATCH4_DOMAINS);
const BATCH5_ARBS = finiteArbs(BATCH5_DOMAINS);
const BATCH6_ARBS = finiteArbs(BATCH6_DOMAINS);
const BATCH7_ARBS = finiteArbs(BATCH7_DOMAINS);
const BATCH8_ARBS = finiteArbs(BATCH8_DOMAINS);
const BATCH9A_ARBS = finiteArbs(BATCH9A_DOMAINS);
const BATCH9B_ARBS = finiteArbs(BATCH9B_DOMAINS);

export const GROUP_ARBS: Record<string, Record<string, fc.Arbitrary<unknown>>> = {
  ...CONTAINER_ARBS,
  ...BATCH1_ARBS,
  ...BATCH2_ARBS,
  ...BATCH3_ARBS,
  ...BATCH4_ARBS,
  ...BATCH5_ARBS,
  ...BATCH6_ARBS,
  ...BATCH7_ARBS,
  ...BATCH8_ARBS,
  ...BATCH9A_ARBS,
  ...BATCH9B_ARBS,
  // #1308 step 2, contract A1: `motion` is one record (speed inside the documented [0.5, 2]); `loop` and
  // `transitionProperties` are unit groups.
  animation: {
    motion: fc.record({
      preset: fc.constantFrom('none', 'subtle', 'smooth', 'snappy', 'spring'),
      speed: fc.double({ min: 0.5, max: 2, noNaN: true, noDefaultInfinity: true }),
      enableHoverEffects: fc.boolean(),
      reducedMotion: fc.constantFrom('auto', 'always', 'never'),
      crossFade: fc.boolean(),
    }),
    loop: fc.constant({}),
    transitionProperties: fc.constant({}),
  },
  card: {
    spacing: spacingArb(true),
    headerPaint: fc.record({ paint: fc.constantFrom('none', 'tone') }),
    headerEdge: edgeArb,
  },
  table: {
    density: spacingArb(false),
    rowLines: edgeArb,
    columnLines: edgeArb,
    stripes: fc.record({ on: fc.boolean() }),
  },
  modal: {
    backdrop: step3Arb(true),
    overlay: step3Arb(false),
    recede: step3Arb(true),
  },
  drawer: {
    size: fc.oneof(fc.constant({ fill: true }), fc.record({ fill: fc.constant(false), extent: fc.constantFrom(...SIZE5) })),
    placement: fc.record({ position: fc.constantFrom('right', 'left', 'top', 'bottom') }),
    backdrop: step3Arb(true),
    header: fc.oneof(
      fc.record({ detached: fc.constant(false), margin: fc.constantFrom(...SIZE5, 'none') }),
      fc.record({ detached: fc.constant(true), margin: fc.constantFrom(...SIZE5) }),
    ),
    motion: fc.constant({}),
  },
};
