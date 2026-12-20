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
 * defaultState and variables) is still eagerly registered
 * exactly as before, in each *Slice.tsx file, which is what SSR
 * (computeServerThemeCSS) and ThemeProvider's own :root variable
 * computation both correctly still depend on unconditionally.
 *
 * Keyed by each slice's own `id` (not the exported `XThemeSlice` object
 * itself) so ThemeEditor.tsx's existing registry-driven loop (iterating
 * `globalThemeSliceRegistry.getAll()`) needs only this one extra lookup,
 * with no other change to its own generic rendering logic.
 *
 * A simple slice's entry is derived from its groups and the spec table
 * (#1308); only the compound ones are written here.
 */
import { type ReactNode, useId } from 'react';
import { FieldRow } from './ThemeEditorFieldRow';
import { deriveControls, EdgeControl } from './deriveControls';
import { SLICE_SPECS } from './sliceSpecs';
import { Slider } from '../Form/Slider';
import { alertDialogGrouped } from '../AlertDialog/AlertDialogSlice';
import { appShellGrouped } from '../AppShell/AppShellSlice';
import { avatarGrouped, type AvatarSliceState, type AvatarSlicePatch, type AvatarRadius } from '../Avatar/AvatarSlice';
import { collapsibleGrouped } from '../Collapsible/CollapsibleSlice';
import { datePickerGrouped } from '../DatePicker/DatePickerSlice';
import { accordionGrouped, type AccordionSliceState, type AccordionSlicePatch, type AccordionHeaderPadding, type AccordionItemGap, type AccordionPanelAnimation } from '../Accordion/AccordionSlice';
import { chartGrouped } from '../Chart/ChartSlice';
import { carouselGrouped } from '../Carousel/CarouselSlice';
import { tableGrouped } from '../DataTable/DataTableSlice';
import { cardGrouped } from '../Card/CardSlice';
import { type GroupedSlice, type GroupDefs, type Move, type SlicePatch } from '../../theme/groupedSlice';
import { commandPaletteGrouped } from '../CommandPalette/CommandPaletteSlice';
import { breadcrumbGrouped } from '../Breadcrumb/BreadcrumbSlice';
import { dropdownMenuGrouped } from '../DropdownMenu/DropdownMenuSlice';
import { contextMenuGrouped } from '../ContextMenu/ContextMenuSlice';
import { hoverCardGrouped } from '../HoverCard/HoverCardSlice';
import { scrollAreaGrouped } from '../ScrollArea/ScrollAreaSlice';
import { ratingGrouped } from '../Rating/RatingSlice';
import { progressGrouped, type ProgressSliceState, type ProgressSlicePatch, type ProgressTrackRadius } from '../Progress/ProgressSlice';
import { sidebarGrouped } from '../Sidebar/SidebarSlice';
import { separatorGrouped } from '../Separator/SeparatorSlice';
import { textGrouped } from '../Text/TextSlice';
import { kbdGrouped } from '../Kbd/KbdSlice';
import { vuMeterGrouped, type VuMeterSliceState, type VuMeterSlicePatch, VUMETER_THICKNESS_MIN, VUMETER_THICKNESS_MAX } from '../VuMeter/VuMeterSlice';
import { galleryGrouped } from '../Gallery/GallerySlice';
import { drawerGrouped, type DrawerSliceState, type DrawerSlicePatch, type DrawerHeaderMargin, type DrawerBackdrop } from '../Overlay/DrawerSlice';
import { tabGrouped, type TabSliceState, type TabSlicePatch, type TabVariant, type TabSize, type TabPanelTransition } from '../TabStrip/TabSlice';
import { popupGrouped } from '../Overlay/PopupSlice';
import { buttonGrouped } from '../Form/ButtonSlice';
import { stepperGrouped } from '../Stepper/StepperSlice';
import { modalGrouped } from '../Overlay/ModalSlice';
import { comboboxGrouped } from '../Form/ComboboxSlice';
import { toastGrouped } from '../Toast/ToastSlice';
import { toggleGrouped } from '../ToggleGroup/ToggleSlice';
import { fileUploadGrouped } from '../Form/FileUploadSlice';
import { inputGrouped } from '../Form/InputSlice';
import { toolbarGrouped } from '../Toolbar/ToolbarSlice';
import { radioGroupGrouped } from '../Form/RadioGroupSlice';
import { labelGrouped } from '../Form/LabelSlice';
import { selectGrouped } from '../Form/SelectSlice';
import { sliderGrouped, type SliderSliceState, type SliderSlicePatch, type SliderTrackHeight, type SliderThumbSize, type SliderThumbShape } from '../Form/SliderSlice';
import { toggleControlGrouped } from '../Form/ToggleControlSlice';
import { viewerGrouped } from '../Viewer/ViewerSlice';
import { uiGroupGrouped } from '../UIGroup/UIGroupSlice';
import { treeGrouped } from '../Tree/TreeSlice';
import { tooltipGrouped } from '../Tooltip/TooltipSlice';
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
const NONE_OPTION = { label: 'none', value: 'none' };
/** Fields that opted into a real zero. */
const SIZE5_NONE_OPTIONS = [NONE_OPTION, ...SIZE5_OPTIONS];
const SIZE3_NONE_OPTIONS = [NONE_OPTION, ...SIZE3_OPTIONS];

/**
 * A grouped slice's editor change is a list of moves, interpreted into the patch `setSliceState` applies to the
 * live state (#1307): `change(moves.set('spacing', { step }))`.
 */
function movesInto<D extends GroupDefs>(slice: GroupedSlice<D>, onChange: (patch: SlicePatch<D>) => void) {
  return (...ms: Move<D>[]) => onChange(slice.compile(ms));
}

/**
 * A simple slice's entry. The table is read in here: a property access among a `@__PURE__` call's arguments would
 * keep the call, and with it every slice, in a consumer's bundle.
 */
function derived(slice: Parameters<typeof deriveControls>[0] & { readonly id: string }) {
  return deriveControls(slice, SLICE_SPECS[slice.id]);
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
  alertdialog: /* @__PURE__ */ derived(alertDialogGrouped),
  appshell: /* @__PURE__ */ derived(appShellGrouped),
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
  collapsible: /* @__PURE__ */ derived(collapsibleGrouped),
  datepicker: /* @__PURE__ */ derived(datePickerGrouped),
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
  chart: /* @__PURE__ */ derived(chartGrouped),
  carousel: /* @__PURE__ */ derived(carouselGrouped),
  table: /* @__PURE__ */ derived(tableGrouped),
  card: /* @__PURE__ */ derived(cardGrouped),
  commandpalette: /* @__PURE__ */ derived(commandPaletteGrouped),
  breadcrumb: /* @__PURE__ */ derived(breadcrumbGrouped),
  dropdownmenu: /* @__PURE__ */ derived(dropdownMenuGrouped),
  contextmenu: /* @__PURE__ */ derived(contextMenuGrouped),
  hoverCard: /* @__PURE__ */ derived(hoverCardGrouped),
  scrollArea: /* @__PURE__ */ derived(scrollAreaGrouped),
  rating: /* @__PURE__ */ derived(ratingGrouped),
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
  sidebar: /* @__PURE__ */ derived(sidebarGrouped),
  separator: /* @__PURE__ */ derived(separatorGrouped),
  text: /* @__PURE__ */ derived(textGrouped),
  vumeter: (state: VuMeterSliceState, onChange: (patch: VuMeterSlicePatch) => void) => (
    <VuMeterThicknessControl state={state} onChange={onChange} />
  ),
  kbd: /* @__PURE__ */ derived(kbdGrouped),
  gallery: /* @__PURE__ */ derived(galleryGrouped),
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
  popup: /* @__PURE__ */ derived(popupGrouped),
  button: /* @__PURE__ */ derived(buttonGrouped),
  stepper: /* @__PURE__ */ derived(stepperGrouped),
  modal: /* @__PURE__ */ derived(modalGrouped),
  combobox: /* @__PURE__ */ derived(comboboxGrouped),
  toast: /* @__PURE__ */ derived(toastGrouped),
  toggle: /* @__PURE__ */ derived(toggleGrouped),
  fileUpload: /* @__PURE__ */ derived(fileUploadGrouped),
  input: /* @__PURE__ */ derived(inputGrouped),
  toolbar: /* @__PURE__ */ derived(toolbarGrouped),
  radiogroup: /* @__PURE__ */ derived(radioGroupGrouped),
  label: /* @__PURE__ */ derived(labelGrouped),
  select: /* @__PURE__ */ derived(selectGrouped),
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
  togglecontrol: /* @__PURE__ */ derived(toggleControlGrouped),
  viewer: /* @__PURE__ */ derived(viewerGrouped),
  uigroup: /* @__PURE__ */ derived(uiGroupGrouped),
  tree: /* @__PURE__ */ derived(treeGrouped),
  tooltip: /* @__PURE__ */ derived(tooltipGrouped),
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
