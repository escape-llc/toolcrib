/**
 * LAWS.md T93 (`run(xs ++ ys)` is `run(ys)` after `run(xs)`; `reset` is a projection; `densityShift` moves spacing
 * chains only).
 * Spike #1307: every theme operation is a list of moves (the free monoid), interpreted into patches.
 *  - `run(xs ++ ys) = run(ys) . run(xs)`: the interpretation is a homomorphism, Move* acts on Patch;
 *  - `compile(ms)` acts on a state exactly as the moves applied one by one;
 *  - `reset g` is a retraction (idempotent), a projection on the patch, not a composition on the right;
 *  - `densityShift(by)` is a product of per-slice moves, and it acts like one.
 *  - A shift in an instance's `overrides` is resolved against the theme's state, so it stays relative.
 */
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { render, renderHook, act } from '@testing-library/react';
import type { ReactNode } from 'react';
import { ThemeProvider, useTheme } from '../theme/themeContext';
import { Card } from '../components/Card/Card';
import { cardGrouped, getCardVariables, defaultCardState } from '../components/Card/CardSlice';
import { tableGrouped } from '../components/DataTable/DataTableSlice';
import { modalGrouped } from '../components/Overlay/ModalSlice';
import { drawerGrouped, getDrawerVariables } from '../components/Overlay/DrawerSlice';
import { accordionGrouped } from '../components/Accordion/AccordionSlice';
import { collapsibleGrouped } from '../components/Collapsible/CollapsibleSlice';
import { tabGrouped } from '../components/TabStrip/TabSlice';
import { stepperGrouped } from '../components/Stepper/StepperSlice';
import { appShellGrouped } from '../components/AppShell/AppShellSlice';
import { sidebarGrouped } from '../components/Sidebar/SidebarSlice';
import { separatorGrouped } from '../components/Separator/SeparatorSlice';
import { breadcrumbGrouped } from '../components/Breadcrumb/BreadcrumbSlice';
import { toolbarGrouped } from '../components/Toolbar/ToolbarSlice';
import { uiGroupGrouped } from '../components/UIGroup/UIGroupSlice';
import { galleryGrouped } from '../components/Gallery/GallerySlice';
import { kbdGrouped } from '../components/Kbd/KbdSlice';
import { alertDialogGrouped } from '../components/AlertDialog/AlertDialogSlice';
import { popupGrouped } from '../components/Overlay/PopupSlice';
import { hoverCardGrouped } from '../components/HoverCard/HoverCardSlice';
import { dropdownMenuGrouped } from '../components/DropdownMenu/DropdownMenuSlice';
import { contextMenuGrouped } from '../components/ContextMenu/ContextMenuSlice';
import { toastGrouped } from '../components/Toast/ToastSlice';
import { labelGrouped } from '../components/Form/LabelSlice';
import { buttonGrouped } from '../components/Form/ButtonSlice';
import { inputGrouped } from '../components/Form/InputSlice';
import { fileUploadGrouped } from '../components/Form/FileUploadSlice';
import { toggleGrouped } from '../components/ToggleGroup/ToggleSlice';
import { textGrouped } from '../components/Text/TextSlice';
import { selectGrouped } from '../components/Form/SelectSlice';
import { comboboxGrouped } from '../components/Form/ComboboxSlice';
import { treeGrouped } from '../components/Tree/TreeSlice';
import { ratingGrouped } from '../components/Rating/RatingSlice';
import { commandPaletteGrouped } from '../components/CommandPalette/CommandPaletteSlice';
import { carouselGrouped } from '../components/Carousel/CarouselSlice';
import { chartGrouped } from '../components/Chart/ChartSlice';
import { scrollAreaGrouped } from '../components/ScrollArea/ScrollAreaSlice';
import { datePickerGrouped } from '../components/DatePicker/DatePickerSlice';
import { toggleControlGrouped } from '../components/Form/ToggleControlSlice';
import { avatarGrouped } from '../components/Avatar/AvatarSlice';
import { progressGrouped } from '../components/Progress/ProgressSlice';
import { vuMeterGrouped } from '../components/VuMeter/VuMeterSlice';
import { radioGroupGrouped } from '../components/Form/RadioGroupSlice';
import { sliderGrouped } from '../components/Form/SliderSlice';
import { tooltipGrouped } from '../components/Tooltip/TooltipSlice';
import { viewerGrouped } from '../components/Viewer/ViewerSlice';
import { typographyGrouped } from '../theme/typography';
import { viewportGrouped } from '../theme/viewport';
import { livingColorGrouped } from '../theme/livingColor';
import type { GroupDefs, GroupedSlice, Move } from '../theme/groupedSlice';
import { shift, setTo } from '../theme/patchAlgebra';
import { densityShift, applyDensityShift } from '../theme/densityShift';
import { groupedSliceOf } from './testUtils/slicesBatch9b';
import { captureThemeSnapshot, applyThemeSnapshot, isThemeSnapshotLike } from '../theme/themePersistence';
import { GROUP_ARBS } from './testUtils/groupedSliceArbs';
import { slicePatchArb } from './testUtils/patchArbs';

const cfg = { seed: 20261214, numRuns: 300 } as const;

const SLICES = [
  { name: 'card', slice: cardGrouped as unknown as GroupedSlice<GroupDefs>, arb: GROUP_ARBS.card },
  { name: 'table', slice: tableGrouped as unknown as GroupedSlice<GroupDefs>, arb: GROUP_ARBS.table },
  { name: 'modal', slice: modalGrouped as unknown as GroupedSlice<GroupDefs>, arb: GROUP_ARBS.modal },
  { name: 'drawer', slice: drawerGrouped as unknown as GroupedSlice<GroupDefs>, arb: GROUP_ARBS.drawer },
  { name: 'accordion', slice: accordionGrouped as unknown as GroupedSlice<GroupDefs>, arb: GROUP_ARBS.accordion },
  { name: 'collapsible', slice: collapsibleGrouped as unknown as GroupedSlice<GroupDefs>, arb: GROUP_ARBS.collapsible },
  { name: 'tab', slice: tabGrouped as unknown as GroupedSlice<GroupDefs>, arb: GROUP_ARBS.tab },
  { name: 'stepper', slice: stepperGrouped as unknown as GroupedSlice<GroupDefs>, arb: GROUP_ARBS.stepper },
  { name: 'appshell', slice: appShellGrouped as unknown as GroupedSlice<GroupDefs>, arb: GROUP_ARBS.appshell },
  { name: 'sidebar', slice: sidebarGrouped as unknown as GroupedSlice<GroupDefs>, arb: GROUP_ARBS.sidebar },
  // #1308 step 7, batch 1. Gallery and Kbd have no chain group: `moveArb` offers only set/reset/resetAll there, and
  // the one law below that needs a chain group (set then shift is a constant) is skipped for them.
  { name: 'separator', slice: separatorGrouped as unknown as GroupedSlice<GroupDefs>, arb: GROUP_ARBS.separator },
  { name: 'breadcrumb', slice: breadcrumbGrouped as unknown as GroupedSlice<GroupDefs>, arb: GROUP_ARBS.breadcrumb },
  { name: 'toolbar', slice: toolbarGrouped as unknown as GroupedSlice<GroupDefs>, arb: GROUP_ARBS.toolbar },
  { name: 'uigroup', slice: uiGroupGrouped as unknown as GroupedSlice<GroupDefs>, arb: GROUP_ARBS.uigroup },
  { name: 'gallery', slice: galleryGrouped as unknown as GroupedSlice<GroupDefs>, arb: GROUP_ARBS.gallery },
  { name: 'kbd', slice: kbdGrouped as unknown as GroupedSlice<GroupDefs>, arb: GROUP_ARBS.kbd },
  // #1308 step 7, batch 2. Toast's `accent` is a choice (no chain), the other groups are step groups.
  { name: 'alertdialog', slice: alertDialogGrouped as unknown as GroupedSlice<GroupDefs>, arb: GROUP_ARBS.alertdialog },
  { name: 'popup', slice: popupGrouped as unknown as GroupedSlice<GroupDefs>, arb: GROUP_ARBS.popup },
  { name: 'hoverCard', slice: hoverCardGrouped as unknown as GroupedSlice<GroupDefs>, arb: GROUP_ARBS.hoverCard },
  { name: 'dropdownmenu', slice: dropdownMenuGrouped as unknown as GroupedSlice<GroupDefs>, arb: GROUP_ARBS.dropdownmenu },
  { name: 'contextmenu', slice: contextMenuGrouped as unknown as GroupedSlice<GroupDefs>, arb: GROUP_ARBS.contextmenu },
  { name: 'toast', slice: toastGrouped as unknown as GroupedSlice<GroupDefs>, arb: GROUP_ARBS.toast },
  // #1308 step 7, batch 3. The weights and Text's `scale` are choices (no chain); Text has no chain group at all.
  { name: 'label', slice: labelGrouped as unknown as GroupedSlice<GroupDefs>, arb: GROUP_ARBS.label },
  { name: 'button', slice: buttonGrouped as unknown as GroupedSlice<GroupDefs>, arb: GROUP_ARBS.button },
  { name: 'input', slice: inputGrouped as unknown as GroupedSlice<GroupDefs>, arb: GROUP_ARBS.input },
  { name: 'fileUpload', slice: fileUploadGrouped as unknown as GroupedSlice<GroupDefs>, arb: GROUP_ARBS.fileUpload },
  { name: 'toggle', slice: toggleGrouped as unknown as GroupedSlice<GroupDefs>, arb: GROUP_ARBS.toggle },
  { name: 'text', slice: textGrouped as unknown as GroupedSlice<GroupDefs>, arb: GROUP_ARBS.text },
  // batch 4: Select, Combobox, Tree, Rating and CommandPalette all use the spacing scale; each group is a { step } (Rating's icon size is a control size, not spacing)
  { name: 'select', slice: selectGrouped as unknown as GroupedSlice<GroupDefs>, arb: GROUP_ARBS.select },
  { name: 'combobox', slice: comboboxGrouped as unknown as GroupedSlice<GroupDefs>, arb: GROUP_ARBS.combobox },
  { name: 'tree', slice: treeGrouped as unknown as GroupedSlice<GroupDefs>, arb: GROUP_ARBS.tree },
  { name: 'rating', slice: ratingGrouped as unknown as GroupedSlice<GroupDefs>, arb: GROUP_ARBS.rating },
  { name: 'commandpalette', slice: commandPaletteGrouped as unknown as GroupedSlice<GroupDefs>, arb: GROUP_ARBS.commandpalette },
  // batch 5: none of the five uses the spacing scale, so none moves under densityShift
  { name: 'carousel', slice: carouselGrouped as unknown as GroupedSlice<GroupDefs>, arb: GROUP_ARBS.carousel },
  { name: 'chart', slice: chartGrouped as unknown as GroupedSlice<GroupDefs>, arb: GROUP_ARBS.chart },
  { name: 'scrollArea', slice: scrollAreaGrouped as unknown as GroupedSlice<GroupDefs>, arb: GROUP_ARBS.scrollArea },
  { name: 'datepicker', slice: datePickerGrouped as unknown as GroupedSlice<GroupDefs>, arb: GROUP_ARBS.datepicker },
  { name: 'togglecontrol', slice: toggleControlGrouped as unknown as GroupedSlice<GroupDefs>, arb: GROUP_ARBS.togglecontrol },
  // batch 6: Avatar and Progress (a `round | rounded` sum whose radius is a `step`-axis chain field) and VuMeter (a clamped
  // number, no chain: it offers `set` and `reset` only) use no spacing site, so none moves under densityShift
  { name: 'avatar', slice: avatarGrouped as unknown as GroupedSlice<GroupDefs>, arb: GROUP_ARBS.avatar },
  { name: 'progress', slice: progressGrouped as unknown as GroupedSlice<GroupDefs>, arb: GROUP_ARBS.progress },
  { name: 'vumeter', slice: vuMeterGrouped as unknown as GroupedSlice<GroupDefs>, arb: GROUP_ARBS.vumeter },
  // batch 7: RadioGroup (a spacing `gap`, a step-axis `dotSize`) and Slider (a step-axis track, a coupled `round | cap` thumb sum with a
  // `size` chain field on both fibers, a detents choice with no chain)
  { name: 'radiogroup', slice: radioGroupGrouped as unknown as GroupedSlice<GroupDefs>, arb: GROUP_ARBS.radiogroup },
  { name: 'slider', slice: sliderGrouped as unknown as GroupedSlice<GroupDefs>, arb: GROUP_ARBS.slider },
  // batch 8: Tooltip (a theme choice with no chain, a step-axis Size3 `size` with a mapped font size, a unit `corner`) and Viewer (a
  // step-axis Size3 `navButtonSize`, a caption-style choice with no chain); neither is on the spacing axis
  { name: 'tooltip', slice: tooltipGrouped as unknown as GroupedSlice<GroupDefs>, arb: GROUP_ARBS.tooltip },
  { name: 'viewer', slice: viewerGrouped as unknown as GroupedSlice<GroupDefs>, arb: GROUP_ARBS.viewer },
  // batch 9a: typography (two choices and two clamped numbers, none a chain), viewport (a sum over auto | manual | none, four number
  // fields and no chain field) and livingColor (a sum over on | off with one number field); none is on the spacing axis, so none
  // moves under densityShift
  { name: 'typography', slice: typographyGrouped as unknown as GroupedSlice<GroupDefs>, arb: GROUP_ARBS.typography },
  { name: 'viewport', slice: viewportGrouped as unknown as GroupedSlice<GroupDefs>, arb: GROUP_ARBS.viewport },
  { name: 'livingColor', slice: livingColorGrouped as unknown as GroupedSlice<GroupDefs>, arb: GROUP_ARBS.livingColor },
  // batch 9b: padding, margin, radius (one group `mode`, a section over the viewport, no chain) and shadow (one group `mode`, a bare
  // depth); the four are parameter-driven and on no spacing axis, so none moves under densityShift. Read through the module
  // namespace; a family that is not grouped yet is left out here and `slicesBatch9b.law` reports it.
  ...(['padding', 'margin', 'radius', 'shadow'] as const).map((id) => ({ name: id, slice: groupedSliceOf(id) as GroupedSlice<GroupDefs>, arb: GROUP_ARBS[id] })),
].filter((c) => c.slice !== undefined);

function moveArb(slice: GroupedSlice<GroupDefs>, arb: Record<string, fc.Arbitrary<unknown>>): fc.Arbitrary<Move<GroupDefs>> {
  const groups = Object.keys(slice.groups);
  const chain = groups.filter((g) => slice.groups[g].chain !== undefined);
  // a spacing field inside a sum group: `shift(by)` on one field, compiled to a fiberwise patch
  const fields = groups.flatMap((group) => (slice.groups[group].patches?.chainFields ?? []).map((f) => ({ group, field: f.field })));
  const fieldShift = fields.length > 0 ? [{ weight: 3, arbitrary: fc.record({ kind: fc.constant('shift'), by: fc.integer({ min: -8, max: 8 }) }).chain((m) => fc.constantFrom(...fields).map((f) => ({ ...m, ...f }))) }] : [];
  return fc.oneof(
    ...fieldShift,
    { weight: 4, arbitrary: fc.constantFrom(...groups).chain((group) => arb[group].map((value) => ({ kind: 'set', group, value }))) },
    // a slice with no chain group (a choice-only slice: Gallery, Kbd) offers no shift
    ...(chain.length > 0 ? [{ weight: 4, arbitrary: fc.record({ kind: fc.constant('shift'), group: fc.constantFrom(...chain), by: fc.integer({ min: -8, max: 8 }) }) }] : []),
    { weight: 2, arbitrary: fc.record({ kind: fc.constant('reset'), group: fc.constantFrom(...groups) }) },
    { weight: 1, arbitrary: fc.constant({ kind: 'resetAll' }) },
  ) as unknown as fc.Arbitrary<Move<GroupDefs>>;
}

describe.each(SLICES)('moves ($name)', ({ slice, arb }) => {
  const stateArb = fc.record(arb) as unknown as fc.Arbitrary<never>;
  const patchArb = slicePatchArb(slice, arb);
  const movesArb = fc.array(moveArb(slice, arb), { maxLength: 8 });

  it('homomorphism: run(xs ++ ys) = run(ys) . run(xs), on any patch; run([]) is the identity', async () => {
    await fc.assert(fc.property(movesArb, movesArb, patchArb, (xs, ys, p) => {
      expect(slice.run([...xs, ...ys])(p)).toEqual(slice.run(ys)(slice.run(xs)(p)));
      expect(slice.run([])(p)).toEqual(p);
    }), cfg);
  });

  it('compile(ms) is run(ms) from the identity, and compile(xs ++ ys) = run(ys)(compile(xs))', async () => {
    await fc.assert(fc.property(movesArb, movesArb, (xs, ys) => {
      expect(slice.compile(xs)).toEqual(slice.run(xs)({}));
      expect(slice.compile([...xs, ...ys])).toEqual(slice.run(ys)(slice.compile(xs)));
    }), cfg);
  });

  it('what a run returns is canonical (an identity group is an absent key), so equal runs are structurally equal', async () => {
    await fc.assert(fc.property(movesArb, patchArb, (ms, p) => {
      const r = slice.run(ms)(p);
      expect(slice.compose(r)).toEqual(r);
      expect(slice.normalizePatch(r)).toEqual(r);
    }), cfg);
  });

  it('apply(s, compile(ms)) is the moves applied to the state one by one (reset returns a group to the base)', async () => {
    await fc.assert(fc.property(stateArb, movesArb, (s, ms) => {
      expect(slice.apply(s, slice.compile(ms))).toEqual(slice.applyMoves(s, ms));
    }), cfg);
  });

  it('the action law on moves: apply(apply(s, compile(xs)), compile(ys)) = apply(s, compile(xs ++ ys)) when ys never resets', async () => {
    const noReset = movesArb.map((ms) => ms.filter((m) => m.kind !== 'reset' && m.kind !== 'resetAll'));
    await fc.assert(fc.property(stateArb, movesArb, noReset, (s, xs, ys) => {
      expect(slice.apply(slice.apply(s, slice.compile(xs)), slice.compile(ys))).toEqual(slice.apply(s, slice.compile([...xs, ...ys])));
    }), cfg);
  });

  it('reset is a retraction: idempotent, and the identity on a patch that already names nothing of the group', async () => {
    const groups = Object.keys(slice.groups);
    await fc.assert(fc.property(fc.constantFrom(...groups), patchArb, (g, p) => {
      const reset = [{ kind: 'reset', group: g } as unknown as Move<GroupDefs>];
      const once = slice.run(reset)(p);
      expect(slice.run(reset)(once)).toEqual(once);
      expect(g in once).toBe(false);
      // a projection: every other group is untouched
      for (const h of groups.filter((x) => x !== g)) expect((once as Record<string, unknown>)[h]).toEqual((p as Record<string, unknown>)[h]);
      if (!(g in p)) expect(once).toEqual(p);
    }), cfg);
    await fc.assert(fc.property(patchArb, (p) => {
      const all = [{ kind: 'resetAll' } as Move<GroupDefs>];
      expect(slice.run(all)(p)).toEqual({});
      expect(slice.run([...all, ...all])(p)).toEqual({});
    }), cfg);
  });

  it('reset is a projection, not a composition on the right: the group goes back to the theme, not to a constant', () => {
    const g = Object.keys(slice.groups).find((k) => slice.groups[k].chain) ?? Object.keys(slice.groups)[0];
    const ms = [{ kind: 'set', group: g, value: slice.defaultState[g as never] }, { kind: 'reset', group: g }] as unknown as Move<GroupDefs>[];
    expect(slice.compile(ms)).toEqual({});
    // composing the constant with anything keeps a constant; only reset removes the key
    expect(Object.keys(slice.compose(slice.compile(ms.slice(0, 1)), {}))).toEqual([g]);
  });

  it.skipIf(!Object.values(slice.groups).some((grp) => grp.chain))('shift moves clamp at the ends of the ladder and fold with constants: set then shift is a constant', () => {
    const g = Object.keys(slice.groups).find((k) => slice.groups[k].chain)!;
    const top = slice.compile([{ kind: 'shift', group: g, by: 99 }] as unknown as Move<GroupDefs>[]);
    const topState = slice.apply(slice.defaultState, top) as Record<string, { step: string }>;
    const bottom = slice.apply(slice.defaultState, slice.compile([{ kind: 'shift', group: g, by: -99 }] as unknown as Move<GroupDefs>[])) as Record<string, { step: string }>;
    expect(topState[g].step).not.toBe(bottom[g].step);
    const folded = slice.compile([{ kind: 'set', group: g, value: slice.defaultState[g as never] }, { kind: 'shift', group: g, by: 1 }] as unknown as Move<GroupDefs>[]);
    expect((folded as Record<string, { kind: string }>)[g].kind).toBe('const');
  });
});

describe('the typed move builders', () => {
  it('build the same moves the interpreter reads', () => {
    const { moves } = cardGrouped;
    const ms = [moves.set('spacing', { step: 'lg' }), moves.shift('spacing', 1), moves.set('headerPaint', { paint: 'tone' }), moves.reset('headerPaint')];
    expect(cardGrouped.compile(ms)).toEqual({ spacing: setTo({ step: 'xl' }) });
    expect(cardGrouped.compile([moves.shift('spacing', 1)])).toEqual({ spacing: expect.objectContaining({ kind: 'shift', by: 1 }) });
    expect(cardGrouped.compile([moves.shift('spacing', 1), moves.resetAll()])).toEqual({});
  });
});

// ---- densityShift: one cross-slice operation as a product of per-slice moves ----------------------------------------
describe('densityShift(by): a shift on every spacing-chain group of every grouped slice', () => {
  const bySlice = (d: Record<string, unknown>) => Object.keys(d).sort();

  it('names exactly the slices that have a spacing group or a spacing field in a sum (drawer), each by those only', () => {
    const d = densityShift(1) as Record<string, Record<string, { kind: string }>>;
    // #1308 step 7, D1: Breadcrumb and Toolbar use the spacing scale and move; Separator, UIGroup, Gallery and Kbd do not
    // batch 2, D1: DropdownMenu and ContextMenu use the spacing scale (item padding) and move, by `item` only; AlertDialog,
    // Popup, HoverCard and Toast do not
    // batch 3, D1: Label (gap), Button (iconGap), Input (padding, not the border width), FileUpload (density) and ToggleGroup
    // (`toggle`, padding) use the spacing scale and move, each by that group only; Text does not
    // batch 4, D1: Select (padding, item), Combobox (padding, item), Tree (indent, itemGap), Rating (gap, NOT the control-domain
    // icon size) and CommandPalette (item, and the space-domain list height, D4) use the spacing scale and move, by those only
    // batch 5: Carousel, Chart, ScrollArea, DatePicker and ToggleControl use no spacing site (control, thickness and blur
    // domains, the `scaleGroup` kind's axis is `step`), so none of them is named here
    // batch 6: Avatar and Progress (the radius domain, a `step`-axis chain field of a sum) and VuMeter (a unitless clamped number)
    // use no spacing site either, so none of the three is named here
    // batch 7, D1: RadioGroup's gap (two space-domain sites) moves, by `gap` only, NOT its control-domain dot size; Slider (the
    // thickness track, the control-domain thumb sum, the detents choice) uses no spacing site, so it is not named here
    expect(bySlice(d)).toEqual(['accordion', 'appshell', 'breadcrumb', 'button', 'card', 'collapsible', 'combobox', 'commandpalette', 'contextmenu', 'drawer', 'dropdownmenu', 'fileUpload', 'input', 'label', 'radiogroup', 'rating', 'select', 'sidebar', 'stepper', 'tab', 'table', 'toggle', 'toolbar', 'tree']);
    expect(Object.keys(d.select)).toEqual(['padding', 'item']);
    expect(Object.keys(d.combobox)).toEqual(['padding', 'item']);
    expect(Object.keys(d.tree)).toEqual(['indent', 'itemGap']);
    expect(Object.keys(d.rating)).toEqual(['gap']);
    expect(Object.keys(d.radiogroup)).toEqual(['gap']);
    expect(Object.keys(d.commandpalette)).toEqual(['item', 'list']);
    expect(Object.keys(d.label)).toEqual(['gap']);
    expect(Object.keys(d.button)).toEqual(['iconGap']);
    expect(Object.keys(d.input)).toEqual(['padding']);
    expect(Object.keys(d.fileUpload)).toEqual(['density']);
    expect(Object.keys(d.toggle)).toEqual(['padding']);
    expect(Object.keys(d.contextmenu)).toEqual(['item']);
    expect(Object.keys(d.dropdownmenu)).toEqual(['item']);
    expect(Object.keys(d.breadcrumb)).toEqual(['gap']);
    expect(Object.keys(d.toolbar)).toEqual(['slotGap']);
    expect(Object.keys(d.accordion).sort()).toEqual(['headerPadding', 'itemGap']);
    expect(Object.keys(d.appshell)).toEqual(['density']);
    expect(Object.keys(d.collapsible)).toEqual(['padding']);
    expect(Object.keys(d.sidebar)).toEqual(['itemGap']);
    expect(Object.keys(d.stepper)).toEqual(['size']);
    expect(Object.keys(d.tab)).toEqual(['size']);
    expect(Object.keys(d.card)).toEqual(['spacing']);
    expect(Object.keys(d.table)).toEqual(['density']);
    expect(Object.keys(d.drawer)).toEqual(['header']);
    expect(d.card.spacing.kind).toBe('shift');
    expect(d.drawer.header.kind).toBe('fiber');
  });

  it('shifts the Drawer header margin within each fiber; the tag and the other groups are untouched', () => {
    const d = (by: number) => (densityShift(by) as { drawer: never }).drawer;
    const { apply, defaultState } = drawerGrouped;
    const detached = { ...defaultState, header: { detached: true, margin: 'md' } } as typeof defaultState;
    // attached: `none` is a fixed point, so a relative move neither creates nor removes it
    expect(apply(defaultState, d(1)).header).toEqual({ detached: false, margin: 'none' });
    expect(apply(defaultState, d(-3)).header).toEqual({ detached: false, margin: 'none' });
    const attachedMd = { ...defaultState, header: { detached: false, margin: 'md' } } as typeof defaultState;
    expect(apply(attachedMd, d(1)).header).toEqual({ detached: false, margin: 'lg' });
    expect(apply(attachedMd, d(-99)).header).toEqual({ detached: false, margin: 'xs' });
    // detached: the fiber's own chain has no `none`, so the floor is xs, and the ceiling is xl
    expect(apply(detached, d(1)).header).toEqual({ detached: true, margin: 'lg' });
    expect(apply(detached, d(-99)).header).toEqual({ detached: true, margin: 'xs' });
    expect(apply(detached, d(99)).header).toEqual({ detached: true, margin: 'xl' });
    // the other groups are untouched
    expect(apply(detached, d(1)).size).toEqual(detached.size);
    expect(apply(detached, d(1)).placement).toEqual(detached.placement);
    // the written margin variable moves with the state
    const margin = (s: typeof defaultState) => getDrawerVariables(s)['--ai-drawer-header-margin'];
    expect(margin(apply(detached, d(1)))).toBe(margin({ ...detached, header: { detached: true, margin: 'lg' } }));
    expect(margin(apply(detached, d(1)))).not.toBe(margin(detached));
  });

  it('is a product of per-slice moves: each entry is the slice compiled from shift moves', () => {
    const d = densityShift(2) as Record<string, unknown>;
    expect(d.card).toEqual(cardGrouped.compile([cardGrouped.moves.shift('spacing', 2)]));
    expect(d.table).toEqual(tableGrouped.compile([tableGrouped.moves.shift('density', 2)]));
  });

  it('moves the default theme one step roomier (or tighter), clamped at the ends', () => {
    const d = (by: number) => densityShift(by) as { card: never; table: never };
    expect(cardGrouped.apply(cardGrouped.defaultState, d(1).card).spacing).toEqual({ step: 'lg' });
    expect(cardGrouped.apply(cardGrouped.defaultState, d(-1).card).spacing).toEqual({ step: 'sm' });
    expect(cardGrouped.apply(cardGrouped.defaultState, d(99).card).spacing).toEqual({ step: 'xl' });
    // `none` is an adjoined point: a relative move stops at xs and never reaches it
    expect(cardGrouped.apply(cardGrouped.defaultState, d(-99).card).spacing).toEqual({ step: 'xs' });
    // ... and never leaves it: a padding of `none` is a deliberate zero
    const none = { ...cardGrouped.defaultState, spacing: { step: 'none' } } as typeof cardGrouped.defaultState;
    expect(cardGrouped.apply(none, d(1).card).spacing).toEqual({ step: 'none' });
    expect(cardGrouped.apply(none, d(-1).card).spacing).toEqual({ step: 'none' });
    expect(tableGrouped.apply(tableGrouped.defaultState, d(-99).table).density).toEqual({ step: 'xs' });
    // the other groups of the slice are untouched
    expect(cardGrouped.apply(cardGrouped.defaultState, d(1).card).headerEdge).toEqual(cardGrouped.defaultState.headerEdge);
  });

  it('the action law: shifting by a then by b is shifting by the composite, on every state', async () => {
    await fc.assert(fc.asyncProperty(fc.integer({ min: -6, max: 6 }), fc.integer({ min: -6, max: 6 }), fc.constantFrom('card', 'table'), async (a, b, id) => {
      const { slice, arb } = SLICES.find((s) => s.name === id)!;
      const da = (densityShift(a) as Record<string, never>)[id];
      const db = (densityShift(b) as Record<string, never>)[id];
      await fc.assert(fc.property(fc.record(arb) as unknown as fc.Arbitrary<never>, (s) => {
        expect(slice.apply(slice.apply(s, da), db)).toEqual(slice.apply(s, slice.compose(da, db)));
      }), { ...cfg, numRuns: 30 });
    }), { ...cfg, numRuns: 40 });
  });

  it('applyDensityShift lands on a live theme through setSliceState, relative to the live state', () => {
    const wrapper = ({ children }: { children: ReactNode }) => <ThemeProvider>{children}</ThemeProvider>;
    const { result } = renderHook(() => useTheme(), { wrapper });
    act(() => applyDensityShift(result.current.setSliceState as never, 1));
    expect(result.current.sliceStates.card.spacing).toEqual({ step: 'lg' });
    expect(result.current.sliceStates.table.density).toEqual({ step: 'lg' });
    act(() => applyDensityShift(result.current.setSliceState as never, 1));
    expect(result.current.sliceStates.card.spacing).toEqual({ step: 'xl' });
    act(() => applyDensityShift(result.current.setSliceState as never, -2));
    expect(result.current.sliceStates.card.spacing).toEqual({ step: 'md' });
  });
});

// ---- instance overrides: a shift is relative to the theme ----------------------------------------------------------
describe('an instance override of shift(+1) is one step roomier than the theme, and stays so when the theme changes', () => {
  const padding = (el: HTMLElement) => el.style.getPropertyValue('--ai-card-padding');
  const roomier = (step: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | 'none') => getCardVariables({ ...defaultCardState, spacing: { step } })['--ai-card-padding'];

  it('resolves against the ThemeProvider state, then follows it', () => {
    function Probe() {
      const theme = useTheme();
      return (
        <>
          <button data-testid="go" onClick={() => theme.setSliceState('card', { spacing: setTo({ step: 'lg' }) })} />
          <Card data-testid="c" overrides={{ spacing: shift(1) }}>x</Card>
        </>
      );
    }
    const { getByTestId } = render(<ThemeProvider initialSliceStates={{ card: { spacing: setTo({ step: 'sm' }) } }}><Probe /></ThemeProvider>);
    expect(padding(getByTestId('c'))).toBe(roomier('md'));
    act(() => getByTestId('go').click());
    expect(padding(getByTestId('c'))).toBe(roomier('xl'));
  });

  it('with no provider the shift is relative to the slice default', () => {
    const { getByTestId } = render(<Card data-testid="c" overrides={{ spacing: shift(-1) }}>x</Card>);
    expect(padding(getByTestId('c'))).toBe(roomier('sm'));
  });

  it('#1308 step 6: the added inset site moves with the same shift (it is on the same group)', () => {
    const inset = (el: HTMLElement) => el.style.getPropertyValue('--ai-card-inset');
    const insetAt = (step: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | 'none') => getCardVariables({ ...defaultCardState, spacing: { step } })['--ai-card-inset'];
    const { getByTestId } = render(<Card data-testid="c" overrides={{ spacing: shift(1) }}>x</Card>);
    expect(inset(getByTestId('c'))).toBe(insetAt('lg'));
    expect(insetAt('lg')).not.toBe(insetAt('md'));
  });

  it('a shift on a group the override leaves out writes none of that group`s variables, and a constant ignores the theme', () => {
    const { getByTestId } = render(
      <ThemeProvider initialSliceStates={{ card: { spacing: setTo({ step: 'sm' }) } }}>
        <Card data-testid="c" overrides={{ spacing: setTo({ step: 'xl' }) }}>x</Card>
      </ThemeProvider>,
    );
    expect(padding(getByTestId('c'))).toBe(roomier('xl'));
    expect(getByTestId('c').style.getPropertyValue('--ai-card-header-border')).toBe('');
  });
});

// ---- persistence: a relative override persists as relative -----------------------------------------------------------
describe('persistence keeps a relative patch relative', () => {
  const relative = { schemaVersion: 1, sliceStates: { card: { spacing: { kind: 'shift', by: 1, lo: 2, hi: 5 } } } } as const;

  it('the schema accepts the normal form of a shift, and rejects a non-normal one', () => {
    expect(isThemeSnapshotLike(relative)).toBe(true);
    // not normal: by = 0 over the full range is the identity (an absent key), and lo > hi is not canonical
    expect(isThemeSnapshotLike({ schemaVersion: 1, sliceStates: { card: { spacing: { kind: 'shift', by: 0, lo: 0, hi: 5 } } } })).toBe(false);
    expect(isThemeSnapshotLike({ schemaVersion: 1, sliceStates: { card: { spacing: { kind: 'shift', by: 1, lo: 5, hi: 1 } } } })).toBe(false);
    expect(isThemeSnapshotLike({ schemaVersion: 1, sliceStates: { card: { headerPaint: { kind: 'shift', by: 1, lo: 0, hi: 1 } } } })).toBe(false);
    expect(isThemeSnapshotLike({ schemaVersion: 1, sliceStates: { card: { spacing: { kind: 'id' } } } })).toBe(false);
  });

  it('applied to two different themes it lands one step above each', () => {
    const at = (step: 'sm' | 'lg') => {
      const { result } = renderHook(() => useTheme(), { wrapper: ({ children }) => <ThemeProvider initialSliceStates={{ card: { spacing: setTo({ step }) } }}>{children}</ThemeProvider> });
      act(() => applyThemeSnapshot(result.current, relative as never));
      return result.current.sliceStates.card.spacing.step;
    };
    expect(at('sm')).toBe('md');
    expect(at('lg')).toBe('xl');
  });

  it('capture persists a grouped slice as constants, and apply(capture(s)) restores it exactly', () => {
    const { result } = renderHook(() => useTheme(), { wrapper: ThemeProvider });
    act(() => applyDensityShift(result.current.setSliceState as never, 1));
    const snap = captureThemeSnapshot(result.current);
    expect(isThemeSnapshotLike(snap)).toBe(true);
    expect((snap.sliceStates as Record<string, Record<string, { kind: string }>>).card.spacing.kind).toBe('const');
    const fresh = renderHook(() => useTheme(), { wrapper: ThemeProvider });
    act(() => applyThemeSnapshot(fresh.result.current, snap));
    expect(fresh.result.current.sliceStates.card).toEqual(result.current.sliceStates.card);
  });

  it('the old flat themes stay rejected', () => {
    expect(isThemeSnapshotLike({ schemaVersion: 1, sliceStates: { card: { padding: 'md' } } })).toBe(false);
    expect(isThemeSnapshotLike({ schemaVersion: 1, sliceStates: { card: { spacing: { step: 'md' } } } })).toBe(false);
  });
});
