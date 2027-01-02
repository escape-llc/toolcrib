/**
 * LAWS.md T88 (variables are a partition; `emit` is total), T89 (normalization is an idempotent retraction) and T94
 * (emission commutes with a patch: `emit(apply(s, p))` equals `emit(s)` overwritten by `sparse(s, p)`).
 * Spike #1307: the algebra of grouped slices, over the real Card and DataTable slices, fixed seed.
 *  - State is a product of sums; variables are a partition (type-level `AllDisjoint`, runtime registry test).
 *  - Overrides are a monoid acting on state (identity, associativity, action).
 *  - Emission is a homomorphism: emit(apply(s, p)) = emit(s) (+) sparse(s, p), a shift resolved against the state s.
 *  - Normalization is an idempotent retraction.
 */
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { z } from 'zod';
import { globalThemeSliceRegistry, type ThemeSliceContext } from '../theme/slice';
import { ensureThemeSlicesRegistered } from '../theme/registerThemeSlices';
import {
  defineGroup, defineGroupedSlice, assertNever,
  type AllDisjoint, type Disjoint, type GroupedSlice, type GroupDefs,
} from '../theme/groupedSlice';
import { animationGrouped, type AnimationSliceGroups } from '../theme/animation';
import { cardGrouped, type CardSliceGroups } from '../components/Card/CardSlice';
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
import { GROUP_ARBS } from './testUtils/groupedSliceArbs';
import { groupedSliceOf } from './testUtils/slicesBatch9b';
import { slicePatchArb } from './testUtils/patchArbs';
import { setTo } from '../theme/patchAlgebra';

const cfg = { seed: 20261214, numRuns: 200 } as const;

// ---- compile-time laws -----------------------------------------------------------------------------------------
const animationDisjoint: AllDisjoint<AnimationSliceGroups> = true;
const cardDisjoint: AllDisjoint<CardSliceGroups> = true;
const tableDisjoint: AllDisjoint<TableSliceGroups> = true;
const modalDisjoint: AllDisjoint<ModalSliceGroups> = true;
const drawerDisjoint: AllDisjoint<DrawerSliceGroups> = true;
const accordionDisjoint: AllDisjoint<AccordionSliceGroups> = true;
const collapsibleDisjoint: AllDisjoint<CollapsibleSliceGroups> = true;
const tabDisjoint: AllDisjoint<TabSliceGroups> = true;
const stepperDisjoint: AllDisjoint<StepperSliceGroups> = true;
const appShellDisjoint: AllDisjoint<AppShellSliceGroups> = true;
const sidebarDisjoint: AllDisjoint<SidebarSliceGroups> = true;
void [accordionDisjoint, collapsibleDisjoint, tabDisjoint, stepperDisjoint, appShellDisjoint, sidebarDisjoint];
const pair: Disjoint<'--a', '--b'> = true;
// @ts-expect-error '--a' is in both unions
const overlap: Disjoint<'--a' | '--b', '--b'> = true;

const numberSchema = () => z.number();
const overlapping = defineGroup({ vars: ['--x'], defaultValue: 0, emit: () => ({ '--x': '0' }), normalize: () => 0, schema: numberSchema });
const overlapping2 = defineGroup({ vars: ['--x', '--y'], defaultValue: 0, emit: () => ({ '--x': '0', '--y': '0' }), normalize: () => 0, schema: numberSchema });
// @ts-expect-error two groups own '--x'
defineGroupedSlice({ id: 'bad', name: 'bad', category: 'Containers', groups: { a: overlapping, b: overlapping2 } });
// @ts-expect-error emit must return every owned variable ('--y' missing)
defineGroup({ vars: ['--x', '--y'], defaultValue: 0, emit: () => ({ '--x': '0' }), normalize: () => 0, schema: numberSchema });
// Totality over a sum: a variant nobody handles is a compile error at `assertNever`.
type Sum = { k: 'a' } | { k: 'b' };
export const totalOverSum = (s: Sum) => {
  switch (s.k) {
    case 'a': return 1;
    case 'b': return 2;
    default: return assertNever(s);
  }
};
void [animationDisjoint, cardDisjoint,tableDisjoint, modalDisjoint, drawerDisjoint, pair, overlap];

// ---- arbitraries -------------------------------------------------------------------------------------------------
const ctxArb = fc.constantFrom('border', 'surface', undefined).map((separation) => ({ separation }) as unknown as ThemeSliceContext);

interface Case<D extends GroupDefs> {
  name: string;
  slice: GroupedSlice<D>;
  arb: { [K in keyof D]: fc.Arbitrary<unknown> };
}
const CASES = [
  { name: 'animation', slice: animationGrouped, arb: GROUP_ARBS.animation },
  { name: 'card', slice: cardGrouped, arb: GROUP_ARBS.card },
  { name: 'table', slice: tableGrouped, arb: GROUP_ARBS.table },
  { name: 'modal', slice: modalGrouped, arb: GROUP_ARBS.modal },
  { name: 'drawer', slice: drawerGrouped, arb: GROUP_ARBS.drawer },
  { name: 'accordion', slice: accordionGrouped, arb: GROUP_ARBS.accordion },
  { name: 'collapsible', slice: collapsibleGrouped, arb: GROUP_ARBS.collapsible },
  { name: 'tab', slice: tabGrouped, arb: GROUP_ARBS.tab },
  { name: 'stepper', slice: stepperGrouped, arb: GROUP_ARBS.stepper },
  { name: 'appshell', slice: appShellGrouped, arb: GROUP_ARBS.appshell },
  { name: 'sidebar', slice: sidebarGrouped, arb: GROUP_ARBS.sidebar },
  { name: 'separator', slice: separatorGrouped, arb: GROUP_ARBS.separator },
  { name: 'breadcrumb', slice: breadcrumbGrouped, arb: GROUP_ARBS.breadcrumb },
  { name: 'toolbar', slice: toolbarGrouped, arb: GROUP_ARBS.toolbar },
  { name: 'uigroup', slice: uiGroupGrouped, arb: GROUP_ARBS.uigroup },
  { name: 'gallery', slice: galleryGrouped, arb: GROUP_ARBS.gallery },
  { name: 'kbd', slice: kbdGrouped, arb: GROUP_ARBS.kbd },
  { name: 'alertdialog', slice: alertDialogGrouped, arb: GROUP_ARBS.alertdialog },
  { name: 'popup', slice: popupGrouped, arb: GROUP_ARBS.popup },
  { name: 'hoverCard', slice: hoverCardGrouped, arb: GROUP_ARBS.hoverCard },
  { name: 'dropdownmenu', slice: dropdownMenuGrouped, arb: GROUP_ARBS.dropdownmenu },
  { name: 'contextmenu', slice: contextMenuGrouped, arb: GROUP_ARBS.contextmenu },
  { name: 'toast', slice: toastGrouped, arb: GROUP_ARBS.toast },
  { name: 'label', slice: labelGrouped, arb: GROUP_ARBS.label },
  { name: 'button', slice: buttonGrouped, arb: GROUP_ARBS.button },
  { name: 'input', slice: inputGrouped, arb: GROUP_ARBS.input },
  { name: 'fileUpload', slice: fileUploadGrouped, arb: GROUP_ARBS.fileUpload },
  { name: 'toggle', slice: toggleGrouped, arb: GROUP_ARBS.toggle },
  { name: 'text', slice: textGrouped, arb: GROUP_ARBS.text },
  { name: 'select', slice: selectGrouped, arb: GROUP_ARBS.select },
  { name: 'combobox', slice: comboboxGrouped, arb: GROUP_ARBS.combobox },
  { name: 'tree', slice: treeGrouped, arb: GROUP_ARBS.tree },
  { name: 'rating', slice: ratingGrouped, arb: GROUP_ARBS.rating },
  { name: 'commandpalette', slice: commandPaletteGrouped, arb: GROUP_ARBS.commandpalette },
  { name: 'carousel', slice: carouselGrouped, arb: GROUP_ARBS.carousel },
  { name: 'chart', slice: chartGrouped, arb: GROUP_ARBS.chart },
  { name: 'scrollArea', slice: scrollAreaGrouped, arb: GROUP_ARBS.scrollArea },
  { name: 'datepicker', slice: datePickerGrouped, arb: GROUP_ARBS.datepicker },
  { name: 'togglecontrol', slice: toggleControlGrouped, arb: GROUP_ARBS.togglecontrol },
  { name: 'avatar', slice: avatarGrouped, arb: GROUP_ARBS.avatar },
  { name: 'progress', slice: progressGrouped, arb: GROUP_ARBS.progress },
  { name: 'vumeter', slice: vuMeterGrouped, arb: GROUP_ARBS.vumeter },
  { name: 'radiogroup', slice: radioGroupGrouped, arb: GROUP_ARBS.radiogroup },
  { name: 'slider', slice: sliderGrouped, arb: GROUP_ARBS.slider },
  { name: 'tooltip', slice: tooltipGrouped, arb: GROUP_ARBS.tooltip },
  { name: 'viewer', slice: viewerGrouped, arb: GROUP_ARBS.viewer },
  // batch 9a: typography (two choices, two numbers, the master driving nine variables), viewport (a sum over auto | manual | none of
  // four numbers) and livingColor (a sum over on | off of one number)
  { name: 'typography', slice: typographyGrouped, arb: GROUP_ARBS.typography },
  { name: 'viewport', slice: viewportGrouped, arb: GROUP_ARBS.viewport },
  { name: 'livingColor', slice: livingColorGrouped, arb: GROUP_ARBS.livingColor },
  // batch 9b: padding, margin, radius (one group `mode`, a section over the viewport) and shadow (one group `mode`, a bare depth); the
  // four stay parameter-driven. Read through the module namespace; a family that is not grouped yet is left out here and the exact id
  // list below fails for it.
  ...(['padding', 'margin', 'radius', 'shadow'] as const).map((id) => ({ name: id, slice: groupedSliceOf(id), arb: GROUP_ARBS[id] })),
].filter((c) => c.slice !== undefined) as unknown as Case<GroupDefs>[];

describe.each(CASES)('grouped slice laws: $name', ({ slice, arb }) => {
  const stateArb = fc.record(arb as Record<string, fc.Arbitrary<unknown>>) as fc.Arbitrary<never>;
  // Canonical patches: identity, constants and (chain groups) clamped shifts, as `compose` returns them.
  const patchArb = slicePatchArb(slice, arb as Record<string, fc.Arbitrary<unknown>>) as fc.Arbitrary<never>;

  it('patch monoid: identity, associativity', async () => {
    await fc.assert(fc.property(patchArb, patchArb, patchArb, (p, q, r) => {
      expect(slice.compose({}, p)).toEqual(p);
      expect(slice.compose(p, {})).toEqual(p);
      expect(slice.compose(slice.compose(p, q), r)).toEqual(slice.compose(p, slice.compose(q, r)));
    }), cfg);
  });

  it('action: apply(apply(s, p), q) = apply(s, p (+) q), and apply(s, {}) = s', async () => {
    await fc.assert(fc.property(stateArb, patchArb, patchArb, (s, p, q) => {
      expect(slice.apply(slice.apply(s, p), q)).toEqual(slice.apply(s, slice.compose(p, q)));
      expect(slice.apply(s, {})).toEqual(s);
    }), cfg);
  });

  it('emission homomorphism: emit(apply(s, p)) = emit(s) (+) sparse(s, p)  [the coupled-override law, shifts resolved against s]', async () => {
    await fc.assert(fc.property(stateArb, patchArb, ctxArb, (s, p, ctx) => {
      expect(slice.emit(slice.apply(s, p), ctx)).toEqual({ ...slice.emit(s, ctx), ...slice.sparse(s, p, ctx) });
    }), cfg);
  });

  it('sparse writes only the variables of the groups the patch names', async () => {
    await fc.assert(fc.property(stateArb, patchArb, (s, p) => {
      const owned = Object.keys(p as object).flatMap((g) => slice.groups[g].vars);
      expect(Object.keys(slice.sparse(s, p)).sort()).toEqual([...owned].sort());
    }), cfg);
  });

  it('emit is total: every owned variable of every group is present for every valid state', async () => {
    await fc.assert(fc.property(stateArb, ctxArb, (s, ctx) => {
      const all = Object.values(slice.groups).flatMap((g) => [...g.vars]).sort();
      expect(Object.keys(slice.emit(s, ctx)).sort()).toEqual(all);
    }), cfg);
  });

  it('normalize: identity on valid values, idempotent on anything, never throws', async () => {
    await fc.assert(fc.property(stateArb, (s) => {
      expect(slice.normalizeState(s)).toEqual(s);
      for (const g of Object.keys(slice.groups)) expect(slice.groups[g].normalize((s as Record<string, unknown>)[g])).toEqual((s as Record<string, unknown>)[g]);
    }), cfg);
    await fc.assert(fc.property(fc.anything(), (x) => {
      const once = slice.normalizeState(x);
      expect(slice.normalizeState(once)).toEqual(once);
      const patch = slice.normalizePatch(x);
      expect(slice.normalizePatch(patch)).toEqual(patch);
    }), cfg);
  });
});

describe('DataTable lines: row and column lines are independent; surface-mode stripes (T70)', () => {
  const solid = { line: 'solid', width: 'hairline' } as const;
  const none = { line: 'none' } as const;
  it('the three old looks are row x column: horizontal = solid x none, grid = solid x solid, none = none x none', () => {
    const v = (rowLines: unknown, columnLines: unknown) => tableGrouped.sparse(tableGrouped.defaultState, { rowLines: setTo(rowLines), columnLines: setTo(columnLines) } as never);
    expect(v(solid, none)['--ai-table-column-border']).toBe('none');
    expect(v(solid, none)['--ai-table-row-border']).toContain('solid');
    expect(v(solid, solid)['--ai-table-column-border']).toContain('solid');
    expect(v(none, none)).toEqual({ '--ai-table-row-border': 'none', '--ai-table-column-border': 'none' });
  });

  it('the combination the old sum could not say (columns only) is valid and emits exactly that', () => {
    const v = tableGrouped.sparse(tableGrouped.defaultState, { rowLines: setTo(none), columnLines: setTo(solid) });
    expect(v['--ai-table-row-border']).toBe('none');
    expect(v['--ai-table-column-border']).toContain('solid');
  });

  it('the default is unchanged: horizontal hairline rows, no column lines', () => {
    const v = tableGrouped.theme.getCSSVariables(tableGrouped.defaultState);
    expect(v['--ai-table-row-border']).toBe('thin solid var(--ai-color-border)');
    expect(v['--ai-table-column-border']).toBe('none');
  });

  it('in surface mode the stripe variable is only ever "transparent" (stripes off) or unset', () => {
    const ctx = { separation: 'surface' } as unknown as ThemeSliceContext;
    expect(tableGrouped.theme.getCSSVariables(tableGrouped.apply(tableGrouped.defaultState, { stripes: setTo({ on: true }) }), ctx)['--ai-table-stripe-bg']).toBeUndefined();
    expect(tableGrouped.theme.getCSSVariables(tableGrouped.apply(tableGrouped.defaultState, { stripes: setTo({ on: false }) }), ctx)['--ai-table-stripe-bg']).toBe('transparent');
  });
});

describe('registry partition: no CSS variable is owned by two groups', () => {
  const grouped = () => {
    ensureThemeSlicesRegistered();
    return globalThemeSliceRegistry.getAll().filter((s) => s.sparseVariables !== undefined);
  };

  it('the grouped slices include every slice ported so far (a newly ported slice is added here and to CASES)', () => {
    expect(grouped().map((s) => s.id).sort()).toEqual(['accordion', 'alertdialog', 'animation', 'appshell', 'avatar', 'breadcrumb', 'button', 'card', 'carousel', 'chart', 'collapsible', 'combobox', 'commandpalette', 'contextmenu', 'datepicker', 'drawer', 'dropdownmenu', 'fileUpload', 'gallery', 'hoverCard', 'input', 'kbd', 'label', 'livingColor', 'margin', 'modal', 'padding', 'popup', 'progress', 'radiogroup', 'radius', 'rating', 'scrollArea', 'select', 'separator', 'shadow', 'sidebar', 'slider', 'stepper', 'tab', 'table', 'text', 'toast', 'toggle', 'togglecontrol', 'toolbar', 'tooltip', 'tree', 'typography', 'uigroup', 'viewer', 'viewport', 'vumeter']);
    expect(CASES.map((c) => c.slice.id).sort()).toEqual(grouped().map((s) => s.id).sort());
  });

  it('every variable has exactly one owning group across all grouped slices', () => {
    const owner = new Map<string, string>();
    for (const s of grouped()) {
      for (const [group, vars] of Object.entries(s.ownedVars ?? {})) {
        for (const name of vars as string[]) {
          expect(owner.get(name), `${name} owned by ${owner.get(name)} and ${s.id}.${group}`).toBeUndefined();
          owner.set(name, `${s.id}.${group}`);
        }
      }
    }
  });

  it('every variable a grouped slice emits has an owner', () => {
    for (const s of grouped()) {
      const owned = new Set(Object.values(s.ownedVars ?? {}).flat() as string[]);
      for (const name of Object.keys(s.getCSSVariables(s.defaultState))) expect(owned.has(name), `${s.id}: ${name}`).toBe(true);
    }
  });
});
