/**
 * LAWS.md T90 (patch monoid and action over real slices) and T94 (emission commutes with a patch), and T98 (identity,
 * associativity and action of the slice fold).
 * Spike #1307: a grouped slice's patch monoid, built with `fold.ts` and run through the generic harness. A patch
 * is a product of endomorphism submonoids, one per group; `compose` is the monoid, `apply` the action on state.
 * The commutation law `emit(apply(s, p)) = emit(s) (+) sparse(s, p)` is stated as a second action: patches also act
 * on the EMITTED variables (`v -> v (+) sparse(s, p)`, resolved against the state it lands on); `emit` is the
 * equivariant map between the two actions.
 * `last` (right-biased replacement) is the special case `{ id } U { const v }`: checked against the real `last`.
 * Domains: the real Animation, Card, DataTable, Modal and Drawer grouped slices.
 */
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { animationGrouped, type AnimationSliceGroups } from '../theme/animation';
import { cardGrouped, type CardSliceState,type CardSlicePatch } from '../components/Card/CardSlice';
import { tableGrouped, type TableSliceGroups } from '../components/DataTable/DataTableSlice';
import { modalGrouped, type ModalSliceGroups } from '../components/Overlay/ModalSlice';
import { drawerGrouped, type DrawerSliceGroups } from '../components/Overlay/DrawerSlice';
import { accordionGrouped, type AccordionSliceGroups } from '../components/Accordion/AccordionSlice';
import { collapsibleGrouped, type CollapsibleSliceGroups } from '../components/Collapsible/CollapsibleSlice';
import { tabGrouped, type TabSliceGroups } from '../components/TabStrip/TabSlice';
import { stepperGrouped, type StepperSliceGroups } from '../components/Stepper/StepperSlice';
import { appShellGrouped, type AppShellSliceGroups } from '../components/AppShell/AppShellSlice';
import { sidebarGrouped, type SidebarSliceGroups } from '../components/Sidebar/SidebarSlice';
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
import { globalThemeSliceRegistry } from '../theme/slice';
import { ensureThemeSlicesRegistered } from '../theme/registerThemeSlices';
import { GROUP_ARBS } from './testUtils/groupedSliceArbs';
import { groupedSliceOf } from './testUtils/slicesBatch9b';
import { isUnitGroup } from '../theme/groups/constGroup';
import { slicePatchArb } from './testUtils/patchArbs';
import { setTo } from '../theme/patchAlgebra';
import type { GroupDefs, GroupedSlice, SlicePatch, SliceState } from '../theme/groupedSlice';
import { last, product, type Domain, type Monoid } from '../theme/fold';
import { checkFoldLaws } from './testUtils/foldLaws';

const cfg = { seed: 20261214, numRuns: 200 } as const;

const maybe = <T>(a: fc.Arbitrary<T>): fc.Arbitrary<T | undefined> => fc.option(a, { nil: undefined });

interface Case<D extends GroupDefs> {
  name: string;
  slice: GroupedSlice<D>;
  arb: { [K in keyof D]: fc.Arbitrary<unknown> };
}

/** Builds the slice's two domains from the generic pieces and runs everything. */
function checkSlice<D extends GroupDefs>({ name, slice, arb }: Case<D>) {
  type S = SliceState<D>;
  type P = SlicePatch<D>;
  const keys = Object.keys(slice.groups) as (keyof D & string)[];

  const arbState = fc.record(Object.fromEntries(keys.map((k) => [k, arb[k]]))) as unknown as fc.Arbitrary<S>;
  const arbPatch = slicePatchArb(slice, arb as Record<string, fc.Arbitrary<unknown>>);

  // The patch monoid: group-wise composition, the empty patch as identity.
  const patchMonoid: Monoid<P> = { empty: {} as P, concat: (a, b) => slice.compose(a, b) };

  /** Patches act on the theme's state. */
  const stateDomain: Domain<S, P> = { monoid: patchMonoid, root: slice.defaultState, act: (s, p) => slice.apply(s, p) };
  /** Patches act on the emitted variables, resolved against the state: a pair `(state, vars)` moves together. */
  type SV = { s: S; v: ReturnType<typeof slice.emit> };
  const emitDomain: Domain<SV, P> = {
    monoid: patchMonoid,
    root: { s: slice.defaultState, v: slice.emit(slice.defaultState) },
    act: ({ s, v }, p) => ({ s: slice.apply(s, p), v: { ...v, ...slice.sparse(s, p) } as SV['v'] }),
  };
  const arbSV = arbState.map((s) => ({ s, v: slice.emit(s) }));

  describe(`fold.slices (${name}): patch monoid = product of endomorphism submonoids`, () => {
    describe('acting on state', () => checkFoldLaws(stateDomain, arbState, arbPatch));
    describe('acting on (state, emitted variables)', () => checkFoldLaws(emitDomain, arbSV, arbPatch));

    it('commutation: emit(apply(s, p)) = emit(s) (+) sparse(s, p)', async () => {
      await fc.assert(
        fc.property(arbState, arbPatch, (s, p) => {
          expect(slice.emit(stateDomain.act(s, p))).toEqual({ ...slice.emit(s), ...slice.sparse(s, p) });
        }),
        cfg,
      );
    });

    it('commutation holds along a whole path: emit(foldl(act, s, ps)) = foldl(act`, emit(s), ps).v', async () => {
      await fc.assert(
        fc.property(arbState, fc.array(arbPatch, { maxLength: 6 }), (s, ps) => {
          const left = slice.emit(ps.reduce(stateDomain.act, s));
          const right = ps.reduce(emitDomain.act, { s, v: slice.emit(s) }).v;
          expect(left).toEqual(right);
        }),
        cfg,
      );
    });

    it('`last` is the special case: on constants only, compose is the product of `last` monoids', async () => {
      const lastMonoid = product<Record<string, unknown>>(Object.fromEntries(keys.map((k) => [k, last<unknown>()])));
      const arbValues = fc.record(Object.fromEntries(keys.map((k) => [k, maybe(arb[k])])));
      const asPatch = (values: Record<string, unknown>) =>
        // a unit group has one value, so its only patch is the identity (an absent key): it is not a `last` contribution
        Object.fromEntries(Object.entries(values).filter(([k, v]) => v !== undefined && !isUnitGroup(slice.groups[k])).map(([k, v]) => [k, setTo(v)])) as P;
      const asValues = (p: P) => Object.fromEntries(Object.entries(p).map(([k, c]) => [k, (c as { value: unknown }).value]));
      await fc.assert(
        fc.property(arbValues, arbValues, (a, b) => {
          const viaLast = Object.fromEntries(Object.entries(lastMonoid.concat(a, b)).filter(([k, v]) => v !== undefined && !isUnitGroup(slice.groups[k])));
          const viaCompose = asValues(slice.compose(asPatch(a), asPatch(b)));
          expect(viaCompose).toEqual(viaLast);
        }),
        cfg,
      );
    });
  });
}

checkSlice<AnimationSliceGroups>({ name: 'animation', slice: animationGrouped, arb: GROUP_ARBS.animation as never });
checkSlice<typeof cardGrouped.groups>({ name: 'card', slice: cardGrouped, arb: GROUP_ARBS.card as never });
checkSlice<TableSliceGroups>({ name: 'datatable', slice: tableGrouped, arb: GROUP_ARBS.table as never });
checkSlice<ModalSliceGroups>({ name: 'modal', slice: modalGrouped, arb: GROUP_ARBS.modal as never });
checkSlice<DrawerSliceGroups>({ name: 'drawer', slice: drawerGrouped, arb: GROUP_ARBS.drawer as never });
checkSlice<AccordionSliceGroups>({ name: 'accordion', slice: accordionGrouped, arb: GROUP_ARBS.accordion as never });
checkSlice<CollapsibleSliceGroups>({ name: 'collapsible', slice: collapsibleGrouped, arb: GROUP_ARBS.collapsible as never });
checkSlice<TabSliceGroups>({ name: 'tab', slice: tabGrouped, arb: GROUP_ARBS.tab as never });
checkSlice<StepperSliceGroups>({ name: 'stepper', slice: stepperGrouped, arb: GROUP_ARBS.stepper as never });
checkSlice<AppShellSliceGroups>({ name: 'appshell', slice: appShellGrouped, arb: GROUP_ARBS.appshell as never });
checkSlice<SidebarSliceGroups>({ name: 'sidebar', slice: sidebarGrouped, arb: GROUP_ARBS.sidebar as never });
checkSlice<typeof separatorGrouped.groups>({ name: 'separator', slice: separatorGrouped, arb: GROUP_ARBS.separator as never });
checkSlice<typeof breadcrumbGrouped.groups>({ name: 'breadcrumb', slice: breadcrumbGrouped, arb: GROUP_ARBS.breadcrumb as never });
checkSlice<typeof toolbarGrouped.groups>({ name: 'toolbar', slice: toolbarGrouped, arb: GROUP_ARBS.toolbar as never });
checkSlice<typeof uiGroupGrouped.groups>({ name: 'uigroup', slice: uiGroupGrouped, arb: GROUP_ARBS.uigroup as never });
checkSlice<typeof galleryGrouped.groups>({ name: 'gallery', slice: galleryGrouped, arb: GROUP_ARBS.gallery as never });
checkSlice<typeof kbdGrouped.groups>({ name: 'kbd', slice: kbdGrouped, arb: GROUP_ARBS.kbd as never });
checkSlice<typeof alertDialogGrouped.groups>({ name: 'alertdialog', slice: alertDialogGrouped, arb: GROUP_ARBS.alertdialog as never });
checkSlice<typeof popupGrouped.groups>({ name: 'popup', slice: popupGrouped, arb: GROUP_ARBS.popup as never });
checkSlice<typeof hoverCardGrouped.groups>({ name: 'hoverCard', slice: hoverCardGrouped, arb: GROUP_ARBS.hoverCard as never });
checkSlice<typeof dropdownMenuGrouped.groups>({ name: 'dropdownmenu', slice: dropdownMenuGrouped, arb: GROUP_ARBS.dropdownmenu as never });
checkSlice<typeof contextMenuGrouped.groups>({ name: 'contextmenu', slice: contextMenuGrouped, arb: GROUP_ARBS.contextmenu as never });
checkSlice<typeof toastGrouped.groups>({ name: 'toast', slice: toastGrouped, arb: GROUP_ARBS.toast as never });
checkSlice<typeof labelGrouped.groups>({ name: 'label', slice: labelGrouped, arb: GROUP_ARBS.label as never });
checkSlice<typeof buttonGrouped.groups>({ name: 'button', slice: buttonGrouped, arb: GROUP_ARBS.button as never });
checkSlice<typeof inputGrouped.groups>({ name: 'input', slice: inputGrouped, arb: GROUP_ARBS.input as never });
checkSlice<typeof fileUploadGrouped.groups>({ name: 'fileUpload', slice: fileUploadGrouped, arb: GROUP_ARBS.fileUpload as never });
checkSlice<typeof toggleGrouped.groups>({ name: 'toggle', slice: toggleGrouped, arb: GROUP_ARBS.toggle as never });
checkSlice<typeof textGrouped.groups>({ name: 'text', slice: textGrouped, arb: GROUP_ARBS.text as never });
checkSlice<typeof selectGrouped.groups>({ name: 'select', slice: selectGrouped, arb: GROUP_ARBS.select as never });
checkSlice<typeof comboboxGrouped.groups>({ name: 'combobox', slice: comboboxGrouped, arb: GROUP_ARBS.combobox as never });
checkSlice<typeof treeGrouped.groups>({ name: 'tree', slice: treeGrouped, arb: GROUP_ARBS.tree as never });
checkSlice<typeof ratingGrouped.groups>({ name: 'rating', slice: ratingGrouped, arb: GROUP_ARBS.rating as never });
checkSlice<typeof commandPaletteGrouped.groups>({ name: 'commandpalette', slice: commandPaletteGrouped, arb: GROUP_ARBS.commandpalette as never });
checkSlice<typeof carouselGrouped.groups>({ name: 'carousel', slice: carouselGrouped, arb: GROUP_ARBS.carousel as never });
checkSlice<typeof chartGrouped.groups>({ name: 'chart', slice: chartGrouped, arb: GROUP_ARBS.chart as never });
checkSlice<typeof scrollAreaGrouped.groups>({ name: 'scrollArea', slice: scrollAreaGrouped, arb: GROUP_ARBS.scrollArea as never });
checkSlice<typeof datePickerGrouped.groups>({ name: 'datepicker', slice: datePickerGrouped, arb: GROUP_ARBS.datepicker as never });
checkSlice<typeof toggleControlGrouped.groups>({ name: 'togglecontrol', slice: toggleControlGrouped, arb: GROUP_ARBS.togglecontrol as never });
checkSlice<typeof avatarGrouped.groups>({ name: 'avatar', slice: avatarGrouped, arb: GROUP_ARBS.avatar as never });
checkSlice<typeof progressGrouped.groups>({ name: 'progress', slice: progressGrouped, arb: GROUP_ARBS.progress as never });
checkSlice<typeof vuMeterGrouped.groups>({ name: 'vumeter', slice: vuMeterGrouped, arb: GROUP_ARBS.vumeter as never });
checkSlice<typeof radioGroupGrouped.groups>({ name: 'radiogroup', slice: radioGroupGrouped, arb: GROUP_ARBS.radiogroup as never });
checkSlice<typeof sliderGrouped.groups>({ name: 'slider', slice: sliderGrouped, arb: GROUP_ARBS.slider as never });
checkSlice<typeof tooltipGrouped.groups>({ name: 'tooltip', slice: tooltipGrouped, arb: GROUP_ARBS.tooltip as never });
checkSlice<typeof viewerGrouped.groups>({ name: 'viewer', slice: viewerGrouped, arb: GROUP_ARBS.viewer as never });
checkSlice<typeof typographyGrouped.groups>({ name: 'typography', slice: typographyGrouped, arb: GROUP_ARBS.typography as never });
checkSlice<typeof viewportGrouped.groups>({ name: 'viewport', slice: viewportGrouped, arb: GROUP_ARBS.viewport as never });
checkSlice<typeof livingColorGrouped.groups>({ name: 'livingColor', slice: livingColorGrouped, arb: GROUP_ARBS.livingColor as never });
// batch 9b: padding, margin, radius (a section over the viewport) and shadow (a bare depth), one group `mode` each. They stay parameter-
// driven, so the provider never applies a patch to them, but they register as grouped slices and carry the same adapter. Read through the
// module namespace (a missing export is skipped here and reported by `slicesBatch9b.law`).
for (const id of ['padding', 'margin', 'radius', 'shadow'] as const) {
  const slice = groupedSliceOf(id) as GroupedSlice<GroupDefs> | undefined;
  if (slice) checkSlice<GroupDefs>({ name: id, slice, arb: GROUP_ARBS[id] as never });
}

describe('fold.slices: type level', () => {
  it('a patch is a product of group patches, and a state is a full product', () => {
    const state: CardSliceState = cardGrouped.defaultState;
    const patch: CardSlicePatch = { headerEdge: setTo({ line: 'none' }) };
    expect(cardGrouped.apply(state, patch).headerEdge).toEqual({ line: 'none' });
    expect(cardGrouped.apply(state, patch).spacing).toEqual(state.spacing);
  });
});

// Generic over the registry, no per-slice code: every slice that registers as grouped carries the adapter's patch
// operations, and the action the app uses (`setSliceState`: `applyPatch` on the live state) agrees with the slice's own.
describe('fold.slices (registry): every grouped slice acts by patches', () => {
  ensureThemeSlicesRegistered();
  const groupedSlices = globalThemeSliceRegistry.getAll().filter((s) => s.normalizePatch !== undefined);

  it('there is at least one, and each has a valid-value arbitrary for every group', () => {
    expect(groupedSlices.length).toBeGreaterThanOrEqual(4);
    for (const s of groupedSlices) expect(Object.keys(GROUP_ARBS[s.id] ?? {}).sort(), s.id).toEqual(Object.keys(s.defaultState as object).sort());
  });

  describe.each(groupedSlices.map((s) => [s.id, s] as const))('%s', (_id, s) => {
    const keys = Object.keys(s.defaultState as object);
    const arb = GROUP_ARBS[s.id];
    const arbState = fc.record(Object.fromEntries(keys.map((k) => [k, arb[k]]))) as fc.Arbitrary<Record<string, unknown>>;

    it('applyPatch(s, statePatch(t)) = t: a persisted state restores exactly, over any live state', async () => {
      await fc.assert(
        fc.property(arbState, arbState, (live, target) => {
          expect(s.applyPatch!(live as never, s.statePatch!(target as never))).toEqual(target);
        }),
        cfg,
      );
    });

    it('the identity patch (the empty product) leaves any state alone', async () => {
      await fc.assert(fc.property(arbState, (st) => { expect(s.applyPatch!(st as never, {} as never)).toEqual(st); }), cfg);
    });
  });
});
