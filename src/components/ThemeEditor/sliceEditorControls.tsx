'use client';

/**
 * Every registered slice's Theme Editor control UI, consolidated into one
 * file instead of living inline inside each *Slice.tsx file -- Part of
 * #577 (registerThemeSlices.ts tree-shaking audit). Every one of these
 * functions references FieldRow (a real UI component, pulling in Select/
 * Label/etc. transitively) or, for the three Global-section slices,
 * <Slider> directly -- keeping them inline inside each component's own
 * always-eagerly-registered slice file meant importing ANY toolcrib
 * component (even just <Button>) unconditionally bundled all ~44 other
 * components' Theme Editor UI too, via themeContext.tsx's own eager
 * './registerThemeSlices' side-effect import. Moving them here means this
 * file -- not themeContext.tsx -- is what pulls FieldRow in, and this file
 * is only ever imported by ThemeEditor.tsx itself, an opt-in component a
 * consumer explicitly imports when they want live theme editing. Nothing
 * about *slice registration* changes: every slice's pure data (id,
 * defaultState, getCSSVariables, fieldVars) is still eagerly registered
 * exactly as before, in each *Slice.tsx file, which is what SSR
 * (computeServerThemeCSS) and ThemeProvider's own :root variable
 * computation both correctly still depend on unconditionally.
 *
 * Keyed by each slice's own `id` (not the exported `XThemeSlice` object
 * itself) so ThemeEditor.tsx's existing registry-driven loop (iterating
 * `globalThemeSliceRegistry.getAll()`) needs only this one extra lookup,
 * with no other change to its own generic rendering logic.
 */
import { type ReactNode, useId } from 'react';
import { FieldRow } from './ThemeEditorFieldRow';
import { Slider } from '../Form/Slider';
import { alertDialogGrouped, type AlertDialogSliceState, type AlertDialogSlicePatch, type AlertDialogBackdropBlur, type AlertDialogOverlayDarkness } from '../AlertDialog/AlertDialogSlice';
import { appShellGrouped, type AppShellSliceState, type AppShellSlicePatch, type AppShellDensity } from '../AppShell/AppShellSlice';
import { avatarGrouped, type AvatarSliceState, type AvatarSlicePatch, type AvatarRadius } from '../Avatar/AvatarSlice';
import { collapsibleGrouped, type CollapsibleSliceState, type CollapsibleSlicePatch, type CollapsiblePadding } from '../Collapsible/CollapsibleSlice';
import { datePickerGrouped, type DatePickerSliceState, type DatePickerSlicePatch, type DatePickerCellSize } from '../DatePicker/DatePickerSlice';
import { accordionGrouped, type AccordionSliceState, type AccordionSlicePatch, type AccordionHeaderPadding, type AccordionItemGap, type AccordionPanelAnimation } from '../Accordion/AccordionSlice';
import { chartGrouped, type ChartSliceState, type ChartSlicePatch, type ChartGridStyle, type ChartTooltipShadow, type ChartHoverEmphasis } from '../Chart/ChartSlice';
import { carouselGrouped, type CarouselSliceState, type CarouselSlicePatch, type CarouselArrowSize, type CarouselDotSize, type CarouselDotSubtheme } from '../Carousel/CarouselSlice';
import { tableGrouped, type TableSliceState, type TableSlicePatch, type TableDensity } from '../DataTable/DataTableSlice';
import { cardGrouped, type CardSliceState, type CardSlicePatch, type CardPadding, type CardHeaderPaint } from '../Card/CardSlice';
import { type GroupedSlice, type GroupDefs, type Move, type SlicePatch } from '../../theme/groupedSlice';
import { type Edge } from '../../theme/groups/edgeGroup';
import { commandPaletteGrouped, type CommandPaletteSliceState, type CommandPaletteSlicePatch, type CommandPaletteItemDensity, type CommandPaletteListHeight } from '../CommandPalette/CommandPaletteSlice';
import { breadcrumbGrouped, type BreadcrumbSliceState, type BreadcrumbSlicePatch, type BreadcrumbGap } from '../Breadcrumb/BreadcrumbSlice';
import { dropdownMenuGrouped, type DropdownMenuSliceState, type DropdownMenuSlicePatch, type DropdownMenuShadowDepth, type DropdownMenuItemDensity } from '../DropdownMenu/DropdownMenuSlice';
import { contextMenuGrouped, type ContextMenuSliceState, type ContextMenuSlicePatch, type ContextMenuShadowDepth, type ContextMenuItemDensity } from '../ContextMenu/ContextMenuSlice';
import { hoverCardGrouped, type HoverCardSliceState, type HoverCardSlicePatch, type HoverCardShadowDepth, type HoverCardBorderStyle } from '../HoverCard/HoverCardSlice';
import { scrollAreaGrouped, type ScrollAreaSliceState, type ScrollAreaSlicePatch, type ScrollbarWidth, type ScrollAreaEdgeFade } from '../ScrollArea/ScrollAreaSlice';
import { ratingGrouped, type RatingSliceState, type RatingSlicePatch, type RatingIconSize, type RatingGap } from '../Rating/RatingSlice';
import { progressGrouped, type ProgressSliceState, type ProgressSlicePatch, type ProgressTrackRadius } from '../Progress/ProgressSlice';
import { sidebarGrouped, type SidebarSliceState, type SidebarSlicePatch, type SidebarItemGap } from '../Sidebar/SidebarSlice';
import { separatorGrouped, type SeparatorSliceState, type SeparatorSlicePatch, type SeparatorThickness } from '../Separator/SeparatorSlice';
import { textGrouped, type TextSliceState, type TextSlicePatch, type TextScale } from '../Text/TextSlice';
import { kbdGrouped, type KbdSliceState, type KbdSlicePatch, type KbdAppearance } from '../Kbd/KbdSlice';
import { vuMeterGrouped, type VuMeterSliceState, type VuMeterSlicePatch, VUMETER_THICKNESS_MIN, VUMETER_THICKNESS_MAX } from '../VuMeter/VuMeterSlice';
import { galleryGrouped, type GallerySliceState, type GallerySlicePatch, type GalleryThumbnailAspectRatio } from '../Gallery/GallerySlice';
import { drawerGrouped, type DrawerSliceState, type DrawerSlicePatch, type DrawerHeaderMargin, type DrawerBackdrop } from '../Overlay/DrawerSlice';
import { tabGrouped, type TabSliceState, type TabSlicePatch, type TabVariant, type TabSize, type TabPanelTransition } from '../TabStrip/TabSlice';
import { popupGrouped, type PopupSliceState, type PopupSlicePatch, type PopupShadowDepth, type PopupBorderStyle } from '../Overlay/PopupSlice';
import { buttonGrouped, type ButtonSliceState, type ButtonSlicePatch, type ButtonFontWeight, type ButtonIconGap } from '../Form/ButtonSlice';
import { stepperGrouped, type StepperSliceState, type StepperSlicePatch, type StepperSize, type StepperTransition } from '../Stepper/StepperSlice';
import { modalGrouped, type ModalSliceState, type ModalSlicePatch, type ModalBackdropBlur, type ModalOverlayDarkness, type ModalNestedRecede } from '../Overlay/ModalSlice';
import { comboboxGrouped, type ComboboxSliceState, type ComboboxSlicePatch, type ComboboxPadding, type ComboboxItemDensity } from '../Form/ComboboxSlice';
import { toastGrouped, type ToastSliceState, type ToastSlicePatch, type ToastShadowDepth, type ToastAccentStyle } from '../Toast/ToastSlice';
import { toggleGrouped, type ToggleSliceState, type ToggleSlicePatch, type TogglePadding } from '../ToggleGroup/ToggleSlice';
import { fileUploadGrouped, type FileUploadSliceState, type FileUploadSlicePatch, type FileUploadDensity } from '../Form/FileUploadSlice';
import { inputGrouped, type InputSliceState, type InputSlicePatch, type InputPadding, type InputBorderWidth } from '../Form/InputSlice';
import { toolbarGrouped, type ToolbarSliceState, type ToolbarSlicePatch, type ToolbarSlotGap } from '../Toolbar/ToolbarSlice';
import { radioGroupGrouped, type RadioGroupSliceState, type RadioGroupSlicePatch, type RadioGroupGap, type RadioGroupDotSize } from '../Form/RadioGroupSlice';
import { labelGrouped, type LabelSliceState, type LabelSlicePatch, type LabelWeight, type LabelGap } from '../Form/LabelSlice';
import { selectGrouped, type SelectSliceState, type SelectSlicePatch, type SelectPadding, type SelectItemDensity } from '../Form/SelectSlice';
import { sliderGrouped, type SliderSliceState, type SliderSlicePatch, type SliderTrackHeight, type SliderThumbSize, type SliderThumbShape } from '../Form/SliderSlice';
import { toggleControlGrouped, type ToggleControlSliceState, type ToggleControlSlicePatch, type ToggleControlSize } from '../Form/ToggleControlSlice';
import { viewerGrouped, type ViewerSliceState, type ViewerSlicePatch, type ViewerNavButtonSize, type ViewerCaptionStyle } from '../Viewer/ViewerSlice';
import { uiGroupGrouped, type UIGroupSliceState, type UIGroupSlicePatch, type UIGroupOverlap } from '../UIGroup/UIGroupSlice';
import { treeGrouped, type TreeSliceState, type TreeSlicePatch, type TreeIndent, type TreeItemGap } from '../Tree/TreeSlice';
import { tooltipGrouped, type TooltipSliceState, type TooltipSlicePatch, type TooltipTheme, type TooltipSize } from '../Tooltip/TooltipSlice';
import { animationGrouped, type AnimationSliceState, type AnimationSlicePatch, type AnimationPreset } from '../../theme/animation';
import { livingColorGrouped, defaultLivingColorState, type LivingColorSliceState, type LivingColorSlicePatch } from '../../theme/livingColor';
import { typographyGrouped, type TypographySliceState, type TypographySlicePatch, type FontFamilyPreset, type MonoFamilyPreset } from '../../theme/typography';
import { viewportGrouped, type ViewportSliceState, type ViewportSlicePatch, type ViewportMode } from '../../theme/viewport';
import { Switch, Checkbox } from '../Form/FormComponents';
import { type Size5 } from '../../theme/scale';

/** The ladder options of every scale-driven field, labelled by step name. */
const SIZE5_OPTIONS = [
  { label: 'xs', value: 'xs' },
  { label: 'sm', value: 'sm' },
  { label: 'md', value: 'md' },
  { label: 'lg', value: 'lg' },
  { label: 'xl', value: 'xl' },
];
const SIZE3_OPTIONS = SIZE5_OPTIONS.slice(1, 4);
const SIZE4_OPTIONS = SIZE5_OPTIONS.slice(1);
const NONE_OPTION = { label: 'none', value: 'none' };
/** Fields that opted into a real zero. */
const SIZE5_NONE_OPTIONS = [NONE_OPTION, ...SIZE5_OPTIONS];
const SIZE3_NONE_OPTIONS = [NONE_OPTION, ...SIZE3_OPTIONS];
/** A border width that opted into the hairline: the implementation-defined width, not a step. */
const HAIRLINE_OPTION = { label: 'hairline (thin)', value: 'hairline' };
/** The width of a solid edge: a zero width is the `none` line, never a width. */
const EDGE_WIDTH_OPTIONS = [HAIRLINE_OPTION, ...SIZE5_OPTIONS];

/**
 * A grouped slice's editor change is a list of moves, interpreted into the patch `setSliceState` applies to the
 * live state (#1307): `change(moves.set('spacing', { step }))`.
 */
function movesInto<D extends GroupDefs>(slice: GroupedSlice<D>, onChange: (patch: SlicePatch<D>) => void) {
  return (...ms: Move<D>[]) => onChange(slice.compile(ms));
}

/** The one control for a shared `Edge` group (#1307): a line switch, and the width only while the line is solid. */
function EdgeControl({ label, edge, onChange }: { label: string; edge: Edge; onChange: (next: Edge) => void }) {
  return (
    <>
      <FieldRow
        label={label}
        value={edge.line}
        onChange={val => onChange(val === 'none' ? { line: 'none' } : { line: 'solid', width: edge.line === 'solid' ? edge.width : 'hairline' })}
        options={[
          { label: 'None', value: 'none' },
          { label: 'Solid', value: 'solid' },
        ]}
      />
      {edge.line === 'solid' && (
        <FieldRow
          label={`${label} Width`}
          value={edge.width}
          onChange={val => onChange({ line: 'solid', width: val as Extract<Edge, { line: 'solid' }>['width'] })}
          options={EDGE_WIDTH_OPTIONS}
        />
      )}
    </>
  );
}

/** The VuMeter slice's control: a labelled slider, the label tied to the slider by id like FieldRow does for its select. */
function VuMeterThicknessControl({ state, onChange }: { state: VuMeterSliceState; onChange: (patch: VuMeterSlicePatch) => void }) {
  const labelId = useId();
  const change = movesInto(vuMeterGrouped, onChange);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.375rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.875rem', fontWeight: 'var(--ai-font-weight-semibold, 600)' }}>
        <span id={labelId}>Meter Thickness</span>
        <span>{state.thickness.value}x</span>
      </div>
      <Slider
        aria-labelledby={labelId}
        getAriaValueText={v => `${v}x`}
        min={VUMETER_THICKNESS_MIN}
        max={VUMETER_THICKNESS_MAX}
        step={0.25}
        value={state.thickness.value}
        onChange={v => change(vuMeterGrouped.moves.set('thickness', { value: v }))}
      />
    </div>
  );
}

export const SLICE_EDITOR_CONTROLS: Record<string, (state: any, onChange: (next: any) => void) => ReactNode> = {
  alertdialog: (state: AlertDialogSliceState, onChange: (patch: AlertDialogSlicePatch) => void) => {
    const { moves } = alertDialogGrouped;
    const change = movesInto(alertDialogGrouped, onChange);
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <FieldRow
          label="Alert Dialog Backdrop Blur"
          value={state.backdrop.step}
          onChange={val => change(moves.set('backdrop', { step: val as AlertDialogBackdropBlur }))}
          options={SIZE3_NONE_OPTIONS}
        />
        <FieldRow
          label="Alert Dialog Overlay Darkness"
          value={state.overlay.step}
          onChange={val => change(moves.set('overlay', { step: val as AlertDialogOverlayDarkness }))}
          options={SIZE3_OPTIONS}
        />
      </div>
    );
  },
  appshell: (state: AppShellSliceState, onChange: (patch: AppShellSlicePatch) => void) => {
    const { moves } = appShellGrouped;
    const change = movesInto(appShellGrouped, onChange);
    return (
      <FieldRow
        label="App Shell Header & Main Density"
        tooltip="Since AppShell is meant to render once, this mostly exists for consistency with other components"
        value={state.density.step}
        onChange={val => change(moves.set('density', { step: val as AppShellDensity }))}
        options={SIZE5_NONE_OPTIONS}
      />
    );
  },
  avatar: (state: AvatarSliceState, onChange: (patch: AvatarSlicePatch) => void) => {
    const { moves } = avatarGrouped;
    const change = movesInto(avatarGrouped, onChange);
    const { corner } = state;
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <Switch
          label="Round"
          checked={corner.kind === 'round'}
          onChange={round => change(moves.set('corner', round ? { kind: 'round' } : { kind: 'rounded', radius: 'md' }))}
        />
        <FieldRow
          label="Avatar Radius"
          value={corner.kind === 'rounded' ? corner.radius : 'md'}
          onChange={val => change(moves.set('corner', { kind: 'rounded', radius: val as AvatarRadius }))}
          options={SIZE5_NONE_OPTIONS}
        />
      </div>
    );
  },
  collapsible: (state: CollapsibleSliceState, onChange: (patch: CollapsibleSlicePatch) => void) => {
    const { moves } = collapsibleGrouped;
    const change = movesInto(collapsibleGrouped, onChange);
    return (
      <FieldRow
        label="Collapsible Header & Content Padding"
        value={state.padding.step}
        onChange={val => change(moves.set('padding', { step: val as CollapsiblePadding }))}
        options={SIZE5_OPTIONS}
      />
    );
  },
  datepicker: (state: DatePickerSliceState, onChange: (patch: DatePickerSlicePatch) => void) => {
    const { moves } = datePickerGrouped;
    const change = movesInto(datePickerGrouped, onChange);
    return (
      <FieldRow
        label="Date Picker Grid Cell Size"
        value={state.cell.step}
        onChange={val => change(moves.set('cell', { step: val as DatePickerCellSize }))}
        options={SIZE3_OPTIONS}
      />
    );
  },
  accordion: (state: AccordionSliceState, onChange: (patch: AccordionSlicePatch) => void) => {
    const { moves } = accordionGrouped;
    const change = movesInto(accordionGrouped, onChange);
    const { frame } = state;
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <FieldRow
          label="Accordion Header Padding"
          value={state.headerPadding.step}
          onChange={val => change(moves.set('headerPadding', { step: val as AccordionHeaderPadding }))}
          options={SIZE5_OPTIONS}
        />
        <FieldRow
          label="Inter-Header Item Gap Margin"
          value={state.itemGap.step}
          onChange={val => change(moves.set('itemGap', { step: val as AccordionItemGap }))}
          options={SIZE3_NONE_OPTIONS}
        />
        {frame.variant !== 'ghost' && (
          <EdgeControl label="Accordion Item Border" edge={frame.edge} onChange={edge => change(moves.set('frame', { ...frame, edge }))} />
        )}
        <FieldRow
          label="Panel Transition & Animation Preset"
          value={state.panel.animation}
          onChange={val => change(moves.set('panel', { animation: val as AccordionPanelAnimation }))}
          options={[
            { label: 'Slide & Fade Down (Smooth 0.25s)', value: 'slide-fade' },
            { label: 'Quick Expand (Snappy 0.2s)', value: 'expand' },
            { label: 'Scale & Fade (Pop In)', value: 'scale-fade' },
            { label: 'None (Instant Toggle)', value: 'none' },
          ]}
        />
      </div>
    );
  },
  chart: (state: ChartSliceState, onChange: (patch: ChartSlicePatch) => void) => {
    const { moves } = chartGrouped;
    const change = movesInto(chartGrouped, onChange);
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <FieldRow
          label="Chart Gridlines"
          value={state.grid.style}
          onChange={val => change(moves.set('grid', { style: val as ChartGridStyle }))}
          options={[
            { label: 'Visible', value: 'visible' },
            { label: 'Hidden', value: 'hidden' },
          ]}
        />
        <FieldRow
          label="Chart Tooltip Shadow"
          value={state.tooltip.step}
          onChange={val => change(moves.set('tooltip', { step: val as ChartTooltipShadow }))}
          options={SIZE3_NONE_OPTIONS}
        />
        <FieldRow
          label="Chart Hover Emphasis"
          tooltip="How strongly a bar or slice lifts (brightness + ring width) on hover/focus"
          value={state.hover.step}
          onChange={val => change(moves.set('hover', { step: val as ChartHoverEmphasis }))}
          options={SIZE3_OPTIONS}
        />
      </div>
    );
  },
  carousel: (state: CarouselSliceState, onChange: (patch: CarouselSlicePatch) => void) => {
    const { moves } = carouselGrouped;
    const change = movesInto(carouselGrouped, onChange);
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <FieldRow
          label="Carousel Arrow Size"
          value={state.arrow.step}
          onChange={val => change(moves.set('arrow', { step: val as CarouselArrowSize }))}
          options={SIZE3_OPTIONS}
        />
        <FieldRow
          label="Carousel Dot Size"
          value={state.dot.step}
          onChange={val => change(moves.set('dot', { step: val as CarouselDotSize }))}
          options={SIZE3_OPTIONS}
        />
        <FieldRow
          label="Carousel Active Dot Colour"
          value={state.dotActive.subtheme}
          onChange={val => change(moves.set('dotActive', { subtheme: val as CarouselDotSubtheme }))}
          options={[
            { label: 'Primary', value: 'primary' },
            { label: 'Secondary', value: 'secondary' },
            { label: 'Success', value: 'success' },
            { label: 'Info', value: 'info' },
          ]}
        />
        <FieldRow
          label="Carousel Slide Gap"
          value={state.gap.step}
          onChange={val => change(moves.set('gap', { step: val as CarouselArrowSize }))}
          options={SIZE3_OPTIONS}
        />
      </div>
    );
  },
  table: (state: TableSliceState, onChange: (patch: TableSlicePatch) => void) => {
    const { moves } = tableGrouped;
    const change = movesInto(tableGrouped, onChange);
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <FieldRow
          label="Table Cell Density"
          tooltip="Configures padding and row height across all Data Table instances"
          value={state.density.step}
          onChange={val => change(moves.set('density', { step: val as TableDensity }))}
          options={SIZE5_OPTIONS}
        />
        <EdgeControl label="Row Lines" edge={state.rowLines} onChange={rowLines => change(moves.set('rowLines', rowLines))} />
        <EdgeControl label="Column Lines" edge={state.columnLines} onChange={columnLines => change(moves.set('columnLines', columnLines))} />
      </div>
    );
  },
  card: (state: CardSliceState, onChange: (patch: CardSlicePatch) => void) => {
    const { moves } = cardGrouped;
    const change = movesInto(cardGrouped, onChange);
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <FieldRow
          label="Card Padding"
          value={state.spacing.step}
          onChange={val => change(moves.set('spacing', { step: val as CardPadding }))}
          options={SIZE5_NONE_OPTIONS}
        />
        <FieldRow
          label="Card Header Fill"
          tooltip="The header's background across all Card components, independent of its bottom line"
          value={state.headerPaint.paint}
          onChange={val => change(moves.set('headerPaint', { paint: val as CardHeaderPaint }))}
          options={[
            { label: 'None (Card Surface)', value: 'none' },
            { label: 'Subtle Tint', value: 'tone' },
          ]}
        />
        <EdgeControl label="Card Header Line" edge={state.headerEdge} onChange={headerEdge => change(moves.set('headerEdge', headerEdge))} />
      </div>
    );
  },
  commandpalette: (state: CommandPaletteSliceState, onChange: (patch: CommandPaletteSlicePatch) => void) => {
    const { moves } = commandPaletteGrouped;
    const change = movesInto(commandPaletteGrouped, onChange);
    return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <FieldRow
            label="Command Palette Item Density"
            value={state.item.step}
            onChange={val => change(moves.set('item', { step: val as CommandPaletteItemDensity }))}
            options={SIZE3_OPTIONS}
          />
          <FieldRow
            label="Command Palette Max List Height"
            tooltip="How tall the scrollable item list can grow before it scrolls internally"
            value={state.list.step}
            onChange={val => change(moves.set('list', { step: val as CommandPaletteListHeight }))}
            options={SIZE4_OPTIONS}
          />
        </div>
    );
  },
  breadcrumb: (state: BreadcrumbSliceState, onChange: (patch: BreadcrumbSlicePatch) => void) => {
    const { moves } = breadcrumbGrouped;
    const change = movesInto(breadcrumbGrouped, onChange);
    return (
      <FieldRow
        label="Breadcrumb Item Gap"
        value={state.gap.step}
        onChange={val => change(moves.set('gap', { step: val as BreadcrumbGap }))}
        options={SIZE5_OPTIONS}
      />
    );
  },
  dropdownmenu: (state: DropdownMenuSliceState, onChange: (patch: DropdownMenuSlicePatch) => void) => {
    const { moves } = dropdownMenuGrouped;
    const change = movesInto(dropdownMenuGrouped, onChange);
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <FieldRow
          label="Dropdown Menu Shadow Depth"
          value={state.shadow.step}
          onChange={val => change(moves.set('shadow', { step: val as DropdownMenuShadowDepth }))}
          options={SIZE3_NONE_OPTIONS}
        />
        <FieldRow
          label="Dropdown Menu Item Density"
          value={state.item.step}
          onChange={val => change(moves.set('item', { step: val as DropdownMenuItemDensity }))}
          options={SIZE3_OPTIONS}
        />
      </div>
    );
  },
  contextmenu: (state: ContextMenuSliceState, onChange: (patch: ContextMenuSlicePatch) => void) => {
    const { moves } = contextMenuGrouped;
    const change = movesInto(contextMenuGrouped, onChange);
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <FieldRow
          label="Context Menu Shadow Depth"
          value={state.shadow.step}
          onChange={val => change(moves.set('shadow', { step: val as ContextMenuShadowDepth }))}
          options={SIZE3_NONE_OPTIONS}
        />
        <FieldRow
          label="Context Menu Item Density"
          value={state.item.step}
          onChange={val => change(moves.set('item', { step: val as ContextMenuItemDensity }))}
          options={SIZE3_OPTIONS}
        />
      </div>
    );
  },
  hoverCard: (state: HoverCardSliceState, onChange: (patch: HoverCardSlicePatch) => void) => {
    const { moves } = hoverCardGrouped;
    const change = movesInto(hoverCardGrouped, onChange);
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <FieldRow
          label="Hover Card Shadow Depth"
          value={state.shadow.step}
          onChange={val => change(moves.set('shadow', { step: val as HoverCardShadowDepth }))}
          options={SIZE3_NONE_OPTIONS}
        />
        <FieldRow
          label="Hover Card Border Style"
          value={state.border.step}
          onChange={val => change(moves.set('border', { step: val as HoverCardBorderStyle }))}
          options={SIZE3_NONE_OPTIONS}
        />
      </div>
    );
  },
  scrollArea: (state: ScrollAreaSliceState, onChange: (patch: ScrollAreaSlicePatch) => void) => {
    const { moves } = scrollAreaGrouped;
    const change = movesInto(scrollAreaGrouped, onChange);
    return (
      <>
        <FieldRow
          label="Scrollbar Width"
          value={state.thumb.step}
          onChange={val => change(moves.set('thumb', { step: val as ScrollbarWidth }))}
          options={SIZE3_OPTIONS}
        />
        <FieldRow
          label="Edge Fade"
          value={state.fade.step}
          onChange={val => change(moves.set('fade', { step: val as ScrollAreaEdgeFade }))}
          options={SIZE3_NONE_OPTIONS}
        />
      </>
    );
  },
  rating: (state: RatingSliceState, onChange: (patch: RatingSlicePatch) => void) => {
    const { moves } = ratingGrouped;
    const change = movesInto(ratingGrouped, onChange);
    return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <FieldRow
            label="Rating Icon Size"
            value={state.iconSize.step}
            onChange={val => change(moves.set('iconSize', { step: val as RatingIconSize }))}
            options={SIZE3_OPTIONS}
          />
          <FieldRow
            label="Rating Icon Gap"
            value={state.gap.step}
            onChange={val => change(moves.set('gap', { step: val as RatingGap }))}
            options={SIZE5_OPTIONS}
          />
        </div>
    );
  },
  progress: (state: ProgressSliceState, onChange: (patch: ProgressSlicePatch) => void) => {
    const { moves } = progressGrouped;
    const change = movesInto(progressGrouped, onChange);
    const { corner } = state;
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <Switch
          label="Round"
          checked={corner.kind === 'round'}
          onChange={round => change(moves.set('corner', round ? { kind: 'round' } : { kind: 'rounded', radius: 'md' }))}
        />
        <FieldRow
          label="Progress Bar Track Radius"
          value={corner.kind === 'rounded' ? corner.radius : 'md'}
          onChange={val => change(moves.set('corner', { kind: 'rounded', radius: val as ProgressTrackRadius }))}
          options={SIZE5_NONE_OPTIONS}
        />
      </div>
    );
  },
  sidebar: (state: SidebarSliceState, onChange: (patch: SidebarSlicePatch) => void) => {
    const { moves } = sidebarGrouped;
    const change = movesInto(sidebarGrouped, onChange);
    return (
      <FieldRow
        label="Sidebar Nav Item Spacing"
        value={state.itemGap.step}
        onChange={val => change(moves.set('itemGap', { step: val as SidebarItemGap }))}
        options={SIZE3_NONE_OPTIONS}
      />
    );
  },
  separator: (state: SeparatorSliceState, onChange: (patch: SeparatorSlicePatch) => void) => {
    const { moves } = separatorGrouped;
    const change = movesInto(separatorGrouped, onChange);
    return (
      <FieldRow
        label="Separator Thickness"
        value={state.thickness.step}
        onChange={val => change(moves.set('thickness', { step: val as SeparatorThickness }))}
        options={SIZE5_NONE_OPTIONS}
      />
    );
  },
  text: (state: TextSliceState, onChange: (patch: TextSlicePatch) => void) => {
    const change = movesInto(textGrouped, onChange);
    return (
      <FieldRow
        label="Text Size Ramp"
        tooltip="Scales every <Text> size step together, relative to the master font size"
        value={state.scale.scale}
        onChange={val => change(textGrouped.moves.set('scale', { scale: val as TextScale }))}
        options={SIZE3_OPTIONS}
      />
    );
  },
  vumeter: (state: VuMeterSliceState, onChange: (patch: VuMeterSlicePatch) => void) => (
    <VuMeterThicknessControl state={state} onChange={onChange} />
  ),
  kbd: (state: KbdSliceState, onChange: (patch: KbdSlicePatch) => void) => {
    const { moves } = kbdGrouped;
    const change = movesInto(kbdGrouped, onChange);
    return (
      <FieldRow
        label="Keyboard Key Appearance"
        value={state.bottomEdge.appearance}
        onChange={val => change(moves.set('bottomEdge', { appearance: val as KbdAppearance }))}
        options={[
          { label: 'Raised (0.125rem bottom edge)', value: 'raised' },
          { label: 'Flat (even hairline)', value: 'flat' },
        ]}
      />
    );
  },
  gallery: (state: GallerySliceState, onChange: (patch: GallerySlicePatch) => void) => {
    const { moves } = galleryGrouped;
    const change = movesInto(galleryGrouped, onChange);
    return (
      <FieldRow
        label="Gallery Thumbnail Aspect Ratio"
        value={state.thumbnail.aspectRatio}
        onChange={val => change(moves.set('thumbnail', { aspectRatio: val as GalleryThumbnailAspectRatio }))}
        options={[
          { label: 'Square (1:1)', value: 'square' },
          { label: 'Landscape (16:9)', value: 'landscape' },
          { label: 'Portrait (3:4)', value: 'portrait' },
          { label: 'Auto (Natural Image Ratio)', value: 'auto' },
        ]}
      />
    );
  },
  drawer: (state: DrawerSliceState, onChange: (patch: DrawerSlicePatch) => void) => {
    const { moves } = drawerGrouped;
    const change = movesInto(drawerGrouped, onChange);
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        {!state.size.fill && (
          <FieldRow
            label="Drawer Panel Extent"
            tooltip="How much of the screen a Drawer panel takes on its own axis; shrinks as the screen grows"
            value={state.size.extent}
            onChange={val => change(moves.set('size', { fill: false, extent: val as Size5 }))}
            options={SIZE5_OPTIONS}
          />
        )}
        <Checkbox
          label="Fill the screen"
          checked={state.size.fill}
          onChange={fill => change(moves.set('size', fill ? { fill: true } : { fill: false, extent: 'md' }))}
        />
        <FieldRow
          label="Drawer Header Margin"
          value={state.header.margin}
          onChange={val => change(moves.set('header', state.header.detached ? { detached: true, margin: val as Size5 } : { detached: false, margin: val as DrawerHeaderMargin }))}
          options={state.header.detached ? SIZE5_OPTIONS : SIZE5_NONE_OPTIONS}
        />
        <Switch
          label="Floating card header"
          checked={state.header.detached}
          // A floating header is never flush: an unset margin becomes `md`.
          onChange={detached => change(moves.set('header', detached ? { detached: true, margin: state.header.margin === 'none' ? 'md' : state.header.margin } : { detached: false, margin: state.header.margin }))}
        />
        <FieldRow
          label="Backdrop Glassmorphism Blur"
          value={state.backdrop.step}
          onChange={val => change(moves.set('backdrop', { step: val as DrawerBackdrop }))}
          options={SIZE3_NONE_OPTIONS}
        />
      </div>
    );
  },
  viewport: (state: ViewportSliceState, onChange: (patch: ViewportSlicePatch) => void) => {
    const { moves } = viewportGrouped;
    const change = movesInto(viewportGrouped, onChange);
    const { inset } = state;
    // The four insets are carried between `auto` and `manual`; `none` has none, so leaving it starts at zeros.
    const insets = inset.mode === 'none' ? { top: 0, right: 0, bottom: 0, left: 0 } : { top: inset.top, right: inset.right, bottom: inset.bottom, left: inset.left };
    return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <FieldRow
            label="Viewport Insets"
            tooltip="Keeps overlays and popups out of an app's own title bar or the device safe areas"
            value={inset.mode}
            onChange={val => change(moves.set('inset', (val as ViewportMode) === 'none' ? { mode: 'none' } : { mode: val as 'auto' | 'manual', ...insets }))}
            options={[
              { label: 'Auto (Title Bar Overlay & Safe Areas)', value: 'auto' },
              { label: 'Manual (Set Each Edge)', value: 'manual' },
              { label: 'None (Full Window)', value: 'none' },
            ]}
          />
          {inset.mode !== 'none' &&
            (['top', 'right', 'bottom', 'left'] as const).map(edge => (
              <div key={edge} style={{ display: 'flex', flexDirection: 'column', gap: '0.375rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.875rem', fontWeight: 'var(--ai-font-weight-semibold, 600)' }}>
                  <span>
                    {edge.charAt(0).toUpperCase() + edge.slice(1)} Inset{inset.mode === 'auto' ? ' (minimum)' : ''}
                  </span>
                  <span>{inset[edge]}rem</span>
                </div>
                <Slider
                  aria-label={`Viewport ${edge} inset`}
                  getAriaValueText={v => `${v / 4}rem`}
                  value={Math.round(inset[edge] * 4)}
                  min={0}
                  max={24}
                  step={1}
                  onChange={val => change(moves.set('inset', { ...inset, [edge]: val / 4 }))}
                />
              </div>
            ))}
        </div>
    );
  },
  tab: (state: TabSliceState, onChange: (patch: TabSlicePatch) => void) => {
    const { moves } = tabGrouped;
    const change = movesInto(tabGrouped, onChange);
    const { active } = state;
    // A variant change keeps the chosen colour; `cards` alone has an edge, which starts as a solid hairline.
    const withVariant = (variant: TabVariant): TabSliceState['active'] => {
      if (variant !== 'cards') return { variant, subtheme: active.subtheme };
      return { variant, subtheme: active.subtheme, edge: active.variant === 'cards' ? active.edge : { line: 'solid', width: 'hairline' } };
    };
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <FieldRow
          label="Tab Group Variant"
          tooltip="Configures tab trigger visual styling across all TabStrip components"
          value={active.variant}
          onChange={val => change(moves.set('active', withVariant(val as TabVariant)))}
          options={[
            { label: 'Pills (Rounded Pill Triggers)', value: 'pills' },
            { label: 'Underline (Bottom Active Indicator)', value: 'underline' },
            { label: 'Cards (Folder Tab Header Style)', value: 'cards' },
            { label: 'Segment (Segmented Control)', value: 'segment' },
          ]}
        />
        <FieldRow
          label="Tab Density & Size"
          value={state.size.step}
          onChange={val => change(moves.set('size', { step: val as TabSize }))}
          options={SIZE3_OPTIONS}
        />
        {active.variant === 'cards' && (
          <EdgeControl label="Cards Tab Active Border" edge={active.edge} onChange={edge => change(moves.set('active', { ...active, edge }))} />
        )}
        <FieldRow
          label="Tab Panel Switch Animation"
          value={state.panel.transition}
          onChange={val => change(moves.set('panel', { transition: val as TabPanelTransition }))}
          options={[
            { label: 'Fade In (Smooth Dissolve Transition)', value: 'fade' },
            { label: 'Scale & Fade (Pop & Scale Transition)', value: 'scale-fade' },
            { label: 'None (Instant Panel Switching)', value: 'none' },
          ]}
        />
      </div>
    );
  },
  popup: (state: PopupSliceState, onChange: (patch: PopupSlicePatch) => void) => {
    const { moves } = popupGrouped;
    const change = movesInto(popupGrouped, onChange);
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <FieldRow
          label="Popup Shadow Depth"
          value={state.shadow.step}
          onChange={val => change(moves.set('shadow', { step: val as PopupShadowDepth }))}
          options={SIZE3_NONE_OPTIONS}
        />
        <FieldRow
          label="Popup Border Style"
          value={state.border.step}
          onChange={val => change(moves.set('border', { step: val as PopupBorderStyle }))}
          options={SIZE3_NONE_OPTIONS}
        />
      </div>
    );
  },
  button: (state: ButtonSliceState, onChange: (patch: ButtonSlicePatch) => void) => {
    const { moves } = buttonGrouped;
    const change = movesInto(buttonGrouped, onChange);
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <FieldRow
          label="Button Font Weight"
          value={state.weight.weight}
          onChange={val => change(moves.set('weight', { weight: val as ButtonFontWeight }))}
          options={[
            { label: 'Normal (500)', value: 'normal' },
            { label: 'Semibold (600)', value: 'semibold' },
            { label: 'Bold (700)', value: 'bold' },
          ]}
        />
        <FieldRow
          label="Button Icon Gap"
          value={state.iconGap.step}
          onChange={val => change(moves.set('iconGap', { step: val as ButtonIconGap }))}
          options={SIZE5_NONE_OPTIONS}
        />
      </div>
    );
  },
  stepper: (state: StepperSliceState, onChange: (patch: StepperSlicePatch) => void) => {
    const { moves } = stepperGrouped;
    const change = movesInto(stepperGrouped, onChange);
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <FieldRow
          label="Stepper Indicator Size"
          value={state.size.step}
          onChange={val => change(moves.set('size', { step: val as StepperSize }))}
          options={SIZE3_OPTIONS}
        />
        <FieldRow
          label="Step Transition"
          value={state.transition.enter}
          onChange={val => change(moves.set('transition', { enter: val as StepperTransition }))}
          options={[
            { label: 'Slide (direction of travel)', value: 'slide' },
            { label: 'Fade', value: 'fade' },
            { label: 'None', value: 'none' },
          ]}
        />
      </div>
    );
  },
  modal: (state: ModalSliceState, onChange: (patch: ModalSlicePatch) => void) => {
    const { moves } = modalGrouped;
    const change = movesInto(modalGrouped, onChange);
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <FieldRow
          label="Modal Backdrop Blur"
          value={state.backdrop.step}
          onChange={val => change(moves.set('backdrop', { step: val as ModalBackdropBlur }))}
          options={SIZE3_NONE_OPTIONS}
        />
        <FieldRow
          label="Modal Overlay Darkness"
          value={state.overlay.step}
          onChange={val => change(moves.set('overlay', { step: val as ModalOverlayDarkness }))}
          options={SIZE3_OPTIONS}
        />
        <FieldRow
          label="Recede Behind a Nested Dialog"
          value={state.recede.step}
          onChange={val => change(moves.set('recede', { step: val as ModalNestedRecede }))}
          options={SIZE3_NONE_OPTIONS}
        />
      </div>
    );
  },
  combobox: (state: ComboboxSliceState, onChange: (patch: ComboboxSlicePatch) => void) => {
    const { moves } = comboboxGrouped;
    const change = movesInto(comboboxGrouped, onChange);
    return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <FieldRow
            label="Combobox Padding"
            value={state.padding.step}
            onChange={val => change(moves.set('padding', { step: val as ComboboxPadding }))}
            options={SIZE5_OPTIONS}
          />
          <FieldRow
            label="Combobox Item Density"
            value={state.item.step}
            onChange={val => change(moves.set('item', { step: val as ComboboxItemDensity }))}
            options={SIZE3_OPTIONS}
          />
        </div>
    );
  },
  toast: (state: ToastSliceState, onChange: (patch: ToastSlicePatch) => void) => {
    const { moves } = toastGrouped;
    const change = movesInto(toastGrouped, onChange);
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <FieldRow
          label="Toast Shadow Depth"
          value={state.shadow.step}
          onChange={val => change(moves.set('shadow', { step: val as ToastShadowDepth }))}
          options={SIZE3_NONE_OPTIONS}
        />
        <FieldRow
          label="Toast Accent Style"
          value={state.accent.style}
          onChange={val => change(moves.set('accent', { style: val as ToastAccentStyle }))}
          options={[
            { label: 'Stripe (0.3125rem Accent Bar)', value: 'stripe' },
            { label: 'Border Only (No Accent Bar)', value: 'border-only' },
          ]}
        />
      </div>
    );
  },
  toggle: (state: ToggleSliceState, onChange: (patch: ToggleSlicePatch) => void) => {
    const change = movesInto(toggleGrouped, onChange);
    return (
      <FieldRow
        label="Toggle & Toggle Group Padding"
        value={state.padding.step}
        onChange={val => change(toggleGrouped.moves.set('padding', { step: val as TogglePadding }))}
        options={SIZE5_OPTIONS}
      />
    );
  },
  fileUpload: (state: FileUploadSliceState, onChange: (patch: FileUploadSlicePatch) => void) => {
    const change = movesInto(fileUploadGrouped, onChange);
    return (
      <FieldRow
        label="File Upload Dropzone Density"
        value={state.density.step}
        onChange={val => change(fileUploadGrouped.moves.set('density', { step: val as FileUploadDensity }))}
        options={SIZE5_OPTIONS}
      />
    );
  },
  input: (state: InputSliceState, onChange: (patch: InputSlicePatch) => void) => {
    const { moves } = inputGrouped;
    const change = movesInto(inputGrouped, onChange);
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <FieldRow
          label="Input & Textarea Padding"
          value={state.padding.step}
          onChange={val => change(moves.set('padding', { step: val as InputPadding }))}
          options={SIZE5_OPTIONS}
        />
        <FieldRow
          label="Input & Textarea Border Width"
          value={state.borderWidth.step}
          onChange={val => change(moves.set('borderWidth', { step: val as InputBorderWidth }))}
          options={SIZE5_NONE_OPTIONS}
        />
      </div>
    );
  },
  toolbar: (state: ToolbarSliceState, onChange: (patch: ToolbarSlicePatch) => void) => {
    const { moves } = toolbarGrouped;
    const change = movesInto(toolbarGrouped, onChange);
    return (
      <FieldRow
        label="Toolbar Slot Gap"
        value={state.slotGap.step}
        onChange={val => change(moves.set('slotGap', { step: val as ToolbarSlotGap }))}
        options={SIZE5_NONE_OPTIONS}
      />
    );
  },
  radiogroup: (state: RadioGroupSliceState, onChange: (patch: RadioGroupSlicePatch) => void) => {
    const { moves } = radioGroupGrouped;
    const change = movesInto(radioGroupGrouped, onChange);
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <FieldRow
          label="Radio Group Gap"
          value={state.gap.step}
          onChange={val => change(moves.set('gap', { step: val as RadioGroupGap }))}
          options={SIZE5_OPTIONS}
        />
        <FieldRow
          label="Radio Dot Size"
          value={state.dotSize.step}
          onChange={val => change(moves.set('dotSize', { step: val as RadioGroupDotSize }))}
          options={SIZE3_OPTIONS}
        />
      </div>
    );
  },
  label: (state: LabelSliceState, onChange: (patch: LabelSlicePatch) => void) => {
    const { moves } = labelGrouped;
    const change = movesInto(labelGrouped, onChange);
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <FieldRow
          label="Label Font Weight"
          value={state.weight.weight}
          onChange={val => change(moves.set('weight', { weight: val as LabelWeight }))}
          options={[
            { label: 'Normal (400)', value: 'normal' },
            { label: 'Medium (500)', value: 'medium' },
            { label: 'Semibold (600)', value: 'semibold' },
            { label: 'Bold (700)', value: 'bold' },
          ]}
        />
        <FieldRow
          label="Label Gap"
          tooltip="Space between the label's own content and the control it wraps (e.g. Checkbox/Switch)"
          value={state.gap.step}
          onChange={val => change(moves.set('gap', { step: val as LabelGap }))}
          options={SIZE5_OPTIONS}
        />
      </div>
    );
  },
  select: (state: SelectSliceState, onChange: (patch: SelectSlicePatch) => void) => {
    const { moves } = selectGrouped;
    const change = movesInto(selectGrouped, onChange);
    return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <FieldRow
            label="Select Trigger Padding"
            value={state.padding.step}
            onChange={val => change(moves.set('padding', { step: val as SelectPadding }))}
            options={SIZE5_OPTIONS}
          />
          <FieldRow
            label="Select Item Density"
            value={state.item.step}
            onChange={val => change(moves.set('item', { step: val as SelectItemDensity }))}
            options={SIZE3_OPTIONS}
          />
        </div>
    );
  },
  slider: (state: SliderSliceState, onChange: (patch: SliderSlicePatch) => void) => {
    const { moves } = sliderGrouped;
    const change = movesInto(sliderGrouped, onChange);
    const { thumb } = state;
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <FieldRow
          label="Slider Track Height"
          value={state.trackHeight.step}
          onChange={val => change(moves.set('trackHeight', { step: val as SliderTrackHeight }))}
          options={SIZE3_OPTIONS}
        />
        <FieldRow
          label="Slider Thumb Size"
          value={thumb.size}
          onChange={val => change(moves.set('thumb', { shape: thumb.shape, size: val as SliderThumbSize }))}
          options={SIZE3_OPTIONS}
        />
        <FieldRow
          label="Slider Thumb Shape"
          value={thumb.shape}
          onChange={val => change(moves.set('thumb', { shape: val as SliderThumbShape, size: thumb.size }))}
          options={[
            { label: 'Round', value: 'round' },
            { label: 'Cap (flat fader with centre line)', value: 'cap' },
          ]}
        />
        <FieldRow
          label="Slider Detents"
          tooltip="Draws a tick at every step when the range has at most 32 steps"
          value={state.detents.mode}
          onChange={val => change(moves.set('detents', { mode: val as 'off' | 'on' }))}
          options={[
            { label: 'Off', value: 'off' },
            { label: 'On', value: 'on' },
          ]}
        />
      </div>
    );
  },
  togglecontrol: (state: ToggleControlSliceState, onChange: (patch: ToggleControlSlicePatch) => void) => {
    const { moves } = toggleControlGrouped;
    const change = movesInto(toggleControlGrouped, onChange);
    return (
      <FieldRow
        label="Checkbox & Switch Size"
        value={state.size.step}
        onChange={val => change(moves.set('size', { step: val as ToggleControlSize }))}
        options={SIZE3_OPTIONS}
      />
    );
  },
  viewer: (state: ViewerSliceState, onChange: (patch: ViewerSlicePatch) => void) => {
    const { moves } = viewerGrouped;
    const change = movesInto(viewerGrouped, onChange);
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <FieldRow
          label="Viewer Nav Button Size"
          value={state.navButtonSize.step}
          onChange={val => change(moves.set('navButtonSize', { step: val as ViewerNavButtonSize }))}
          options={SIZE3_OPTIONS}
        />
        <FieldRow
          label="Viewer Caption Style"
          tooltip="'Contrast' adds a dark bar + light text, for viewers hosted over busy/light media"
          value={state.captionStyle.style}
          onChange={val => change(moves.set('captionStyle', { style: val as ViewerCaptionStyle }))}
          options={[
            { label: 'Plain (Flush With Surface)', value: 'plain' },
            { label: 'Contrast (Dark Bar + Light Text)', value: 'contrast' },
          ]}
        />
      </div>
    );
  },
  uigroup: (state: UIGroupSliceState, onChange: (patch: UIGroupSlicePatch) => void) => {
    const { moves } = uiGroupGrouped;
    const change = movesInto(uiGroupGrouped, onChange);
    return (
      <FieldRow
        label="UIGroup Border Overlap"
        tooltip="Global only — this shared, singleton stylesheet has no per-instance scoping to override"
        value={state.overlap.step}
        onChange={val => change(moves.set('overlap', { step: val as UIGroupOverlap }))}
        options={SIZE3_NONE_OPTIONS}
      />
    );
  },
  tree: (state: TreeSliceState, onChange: (patch: TreeSlicePatch) => void) => {
    const { moves } = treeGrouped;
    const change = movesInto(treeGrouped, onChange);
    return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <FieldRow
            label="Tree Indent"
            value={state.indent.step}
            onChange={val => change(moves.set('indent', { step: val as TreeIndent }))}
            options={SIZE5_NONE_OPTIONS}
          />
          <FieldRow
            label="Tree Row Gap"
            value={state.itemGap.step}
            onChange={val => change(moves.set('itemGap', { step: val as TreeItemGap }))}
            options={SIZE3_NONE_OPTIONS}
          />
        </div>
    );
  },
  tooltip: (state: TooltipSliceState, onChange: (patch: TooltipSlicePatch) => void) => {
    const { moves } = tooltipGrouped;
    const change = movesInto(tooltipGrouped, onChange);
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <FieldRow
          label="Tooltip Colour Theme"
          value={state.theme.theme}
          onChange={val => change(moves.set('theme', { theme: val as TooltipTheme }))}
          options={[
            { label: 'Dark (Default)', value: 'dark' },
            { label: 'Light (Surface Colour)', value: 'light' },
            { label: 'Accent (Harmony Accent Colour)', value: 'accent' },
          ]}
        />
        <FieldRow
          label="Tooltip Size"
          value={state.size.step}
          onChange={val => change(moves.set('size', { step: val as TooltipSize }))}
          options={SIZE3_OPTIONS}
        />
      </div>
    );
  },
  animation: (state: AnimationSliceState, onChange: (patch: AnimationSlicePatch) => void) => {
    const { moves } = animationGrouped;
    const change = movesInto(animationGrouped, onChange);
    const { motion } = state;
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <FieldRow
          label="Transition Physics Preset"
          tooltip="Configures global easing curves and transition durations across all components"
          value={motion.preset}
          onChange={val => change(moves.set('motion', { ...motion, preset: val as AnimationPreset }))}
          options={[
            { label: 'Smooth (Standard Easing Curve)', value: 'smooth' },
            { label: 'Spring (Elastic Bouncy Physics)', value: 'spring' },
            { label: 'Snappy (Fast Responsive Curves)', value: 'snappy' },
            { label: 'Subtle (Gentle Slow Fades)', value: 'subtle' },
            { label: 'None (Instant 0s Transitions)', value: 'none' },
          ]}
        />
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.375rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.875rem', fontWeight: 'var(--ai-font-weight-semibold, 600)' }}>
            <span>Motion Duration Factor</span>
            <span>{motion.speed}x</span>
          </div>
          <Slider
            aria-label="Motion Duration Factor"
            getAriaValueText={v => `${v / 100}x`}
            value={Math.round(motion.speed * 100)}
            min={50}
            max={200}
            step={25}
            onChange={val => change(moves.set('motion', { ...motion, speed: val / 100 }))}
          />
        </div>
        <FieldRow
          label="Theme Change Cross-Fade"
          tooltip="Fades between the old and new theme with a view transition instead of switching at once. Off when motion is reduced or the browser has no view transitions."
          value={motion.crossFade ? 'on' : 'off'}
          onChange={val => change(moves.set('motion', { ...motion, crossFade: val === 'on' }))}
          options={[
            { label: 'Off (Instant Swap)', value: 'off' },
            { label: 'On (Cross-Fade)', value: 'on' },
          ]}
        />
      </div>
    );
  },
  livingColor: (state: LivingColorSliceState, onChange: (patch: LivingColorSlicePatch) => void) => {
    const { moves } = livingColorGrouped;
    const change = movesInto(livingColorGrouped, onChange);
    const { loop } = state;
    // `off` carries no duration: the slider shows the default one (disabled), and `on` starts there.
    const duration = loop.enabled === 'on' ? loop.duration : defaultLivingColorState.loop.enabled === 'on' ? defaultLivingColorState.loop.duration : 6;
    return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <FieldRow
            label="Living Color"
            tooltip="Enables the ambient color-breathe/glow-pulse loop for elements opted in via .ai-living-accent / .ai-living-glow"
            value={loop.enabled}
            onChange={val => change(moves.set('loop', val === 'off' ? { enabled: 'off' } : { enabled: 'on', duration }))}
            options={[
              { label: 'On', value: 'on' },
              { label: 'Off', value: 'off' },
            ]}
          />
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.375rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.875rem', fontWeight: 'var(--ai-font-weight-semibold, 600)' }}>
              <span>Breathe Duration</span>
              <span>{duration}s</span>
            </div>
            <Slider
              aria-label="Breathe Duration"
              value={duration}
              getAriaValueText={v => `${v}s`}
              min={2}
              max={20}
              step={1}
              onChange={val => change(moves.set('loop', { enabled: 'on', duration: val }))}
              disabled={loop.enabled === 'off'}
            />
          </div>
        </div>
    );
  },
  typography: (state: TypographySliceState, onChange: (patch: TypographySlicePatch) => void) => {
    const { moves } = typographyGrouped;
    const change = movesInto(typographyGrouped, onChange);
    return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <FieldRow
            label="Font Family"
            tooltip="Sets --ai-font-sans, consumed anywhere a component uses fontFamily: 'inherit' up to :root"
            value={state.fontFamily.family}
            onChange={val => change(moves.set('fontFamily', { family: val as FontFamilyPreset }))}
            options={[
              { label: 'System (Inter / system-ui)', value: 'system' },
              { label: 'Serif (Georgia / Times)', value: 'serif' },
              { label: 'Monospace (SF Mono / Consolas)', value: 'monospace' },
            ]}
          />
          <FieldRow
            label="Monospace Font"
            tooltip="Sets --ai-font-mono, read by <Text mono>, <Kbd>, <VuMeter> and font='mono' on <Input>/<Textarea>"
            value={state.monoFamily.family}
            onChange={val => change(moves.set('monoFamily', { family: val as MonoFamilyPreset }))}
            options={[
              { label: 'System (ui-monospace / SF Mono)', value: 'system' },
              { label: 'Cascadia Code', value: 'cascadia' },
              { label: 'Fira Code', value: 'fira' },
              { label: 'Courier New', value: 'courier' },
            ]}
          />
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem' }}>
              <span>Master Font Size (rem Base)</span>
              <span>{state.masterFontSize.value}px</span>
            </div>
            <Slider
              aria-label="Master Font Size"
              min={12}
              max={24}
              getAriaValueText={v => `${v}px`}
              value={state.masterFontSize.value}
              onChange={val => change(moves.set('masterFontSize', { value: val }))}
              commitOnRelease
            />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem' }}>
              <span>Line Height (Text Density)</span>
              <span>{state.baseLineHeight.value.toFixed(1)}</span>
            </div>
            <Slider
              aria-label="Line Height"
              min={1.2}
              max={2}
              step={0.1}
              value={state.baseLineHeight.value}
              onChange={val => change(moves.set('baseLineHeight', { value: val }))}
              commitOnRelease
            />
          </div>
        </div>
    );
  },
};
