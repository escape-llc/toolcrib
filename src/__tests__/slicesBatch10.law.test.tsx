/**
 * #1308 step 10: two defects before the PR (brief: #1308 comment 7889063409).
 *
 * LAW LAWS.md T99, instance scope, every component (owner ruling 1: "Overrides apply to the instance only, never deeper"):
 *   receive  - inside an outer instance of the same slice that overrides it, a component renders its variables (on its
 *              own elements and everything below them) as it does inside an outer instance that overrides nothing;
 *   publish  - content placed inside an overriding instance, reading the same slice, reads the theme;
 *   itself   - the overriding instance does render the override.
 * The components come from the source: every file under `src/components` that declares a slice `overrides` prop or
 * calls `useSliceOverrides` / `useInstanceScopedOverrides` must be in `CASES`, with one case per call.
 *
 * The outer (receive) and inner (publish) instance is `Probe`, the public protocol of `theme/instanceScope.tsx`
 * (hook plus `<InstanceOverrideScope>`), which stands for any component of the slice.
 *
 * Compound parts that legitimately receive their instance's override (no `Probe`-like publishing is wanted of them):
 *   - DatePicker and DateRangePicker pass `overrides` to their own field and calendar: parts of one instance (the
 *     "itself" law requires the opened calendar to carry it).
 *   - Every component's own inner elements (Card.Header, Modal.Body, menu items and so on) read the instance's
 *     variables through CSS. They are not instances and resolve nothing.
 *   - `TabStrip.Panel` is its own instance (it takes only the `panel` group), not a part of `TabStrip`.
 *
 * LAW (LAWS.md C31; WAI-ARIA 1.2 `aria-describedby`; Accessible Name and Description Computation 1.2): the accessible description of
 * the element with role `slider` includes the text referenced by the `aria-describedby` prop of `Slider` /
 * `RangeSlider`, on both thumbs. The prop's own documentation adds that it is merged with the field's error message.
 * The Theme Editor's derived sliders pass their help text the same way. No entry of `SLICE_SPECS` gives a slider a
 * tooltip today, so the law gives every entry one and renders the real slices through the public `deriveControls`.
 *
 * DOUBTS:
 *  D1 VuMeter and Gallery have no slot that a same-slice instance could be nested in (Gallery's captions are in a
 *     portal). Their `receive` cases can only be reached through the protocol (`Probe`), not from two built-in
 *     elements. They are kept: the brief's arbiter rules the four a defect.
 *  D2 "nor do its other descendants' theme variables" is read as: below the nested instance, every custom property
 *     resolves as with no override above.
 *  D3 The test author read `instanceScope.tsx`, `useSliceOverrides.ts`, `Slider.tsx`, part of `RangeSlider.tsx` and
 *     the four defective components: the brief's enumeration asks for the source. No expected value comes from them.
 *  D4 Elements are matched between renders by their child-index path from `<body>`.
 *  D5 The `publish` law has no case for content the instance's variables do not reach (Checkbox and Switch labels,
 *     Tooltip, DropdownMenu and ContextMenu popups, components with no node slot): nothing can be inherited there.
 *  D6 The slider law PASSES on d62e586: `@base-ui/react` 1.9.0 already puts the thumb's `aria-describedby` on the
 *     range input. The brief's premise did not hold; the law stays as the guard.
 *
 * MUTATION PROOFS (planted in the source on d62e586, run, reverted; new failures over the 20 the branch already has):
 *  M1 `useInstanceScopedOverrides` writes no resets -> 50 more (receive and publish).
 *  M2 `InstanceOverrideScope` publishes nothing -> the same 50.
 *  M3 `Card` publishes no groups -> 1: publish (Card).
 *  M4 `Separator` moves to `useSliceOverrides` -> 1: receive (Separator); the call count stays.
 *  M5 `Kbd` ignores its `overrides` -> 1: itself (Kbd).
 *  M6 a new override call in a component file -> 1: the enumeration.
 *  M7 `Slider` passes no `aria-describedby` to the thumb -> 5 slider description cases.
 */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { useId, type ReactElement, type ReactNode } from 'react';
import { render, cleanup, screen, fireEvent, act, waitFor } from '@testing-library/react';
import { CalendarDate } from '@internationalized/date';
import { z } from 'zod';
import { aiBus } from '../eventBus/eventBus';
import { ThemeProvider } from '../theme/themeContext';
import { InstanceOverrideScope, useInstanceScopedOverrides } from '../theme/instanceScope';
import { globalThemeSliceRegistry } from '../theme/slice';
import { ensureThemeSlicesRegistered } from '../theme/registerThemeSlices';
import { accordionGrouped } from '../components/Accordion/AccordionSlice';
import { alertDialogGrouped } from '../components/AlertDialog/AlertDialogSlice';
import { appShellGrouped } from '../components/AppShell/AppShellSlice';
import { avatarGrouped } from '../components/Avatar/AvatarSlice';
import { breadcrumbGrouped } from '../components/Breadcrumb/BreadcrumbSlice';
import { cardGrouped } from '../components/Card/CardSlice';
import { carouselGrouped } from '../components/Carousel/CarouselSlice';
import { chartGrouped } from '../components/Chart/ChartSlice';
import { collapsibleGrouped } from '../components/Collapsible/CollapsibleSlice';
import { commandPaletteGrouped } from '../components/CommandPalette/CommandPaletteSlice';
import { contextMenuGrouped } from '../components/ContextMenu/ContextMenuSlice';
import { tableGrouped } from '../components/DataTable/DataTableSlice';
import { datePickerGrouped } from '../components/DatePicker/DatePickerSlice';
import { dropdownMenuGrouped } from '../components/DropdownMenu/DropdownMenuSlice';
import { tabGrouped } from '../components/TabStrip/TabSlice';
import { toggleControlGrouped } from '../components/Form/ToggleControlSlice';
import { comboboxGrouped } from '../components/Form/ComboboxSlice';
import { fileUploadGrouped } from '../components/Form/FileUploadSlice';
import { buttonGrouped } from '../components/Form/ButtonSlice';
import { inputGrouped } from '../components/Form/InputSlice';
import { labelGrouped } from '../components/Form/LabelSlice';
import { radioGroupGrouped } from '../components/Form/RadioGroupSlice';
import { sliderGrouped } from '../components/Form/SliderSlice';
import { selectGrouped } from '../components/Form/SelectSlice';
import { galleryGrouped } from '../components/Gallery/GallerySlice';
import { hoverCardGrouped } from '../components/HoverCard/HoverCardSlice';
import { kbdGrouped } from '../components/Kbd/KbdSlice';
import { modalGrouped } from '../components/Overlay/ModalSlice';
import { popupGrouped } from '../components/Overlay/PopupSlice';
import { progressGrouped } from '../components/Progress/ProgressSlice';
import { ratingGrouped } from '../components/Rating/RatingSlice';
import { scrollAreaGrouped } from '../components/ScrollArea/ScrollAreaSlice';
import { separatorGrouped } from '../components/Separator/SeparatorSlice';
import { sidebarGrouped } from '../components/Sidebar/SidebarSlice';
import { stepperGrouped } from '../components/Stepper/StepperSlice';
import { textGrouped } from '../components/Text/TextSlice';
import { toggleGrouped } from '../components/ToggleGroup/ToggleSlice';
import { toolbarGrouped } from '../components/Toolbar/ToolbarSlice';
import { tooltipGrouped } from '../components/Tooltip/TooltipSlice';
import { treeGrouped } from '../components/Tree/TreeSlice';
import { viewerGrouped } from '../components/Viewer/ViewerSlice';
import { vuMeterGrouped } from '../components/VuMeter/VuMeterSlice';
import { Accordion } from '../components/Accordion/Accordion';
import { AlertDialog } from '../components/AlertDialog/AlertDialog';
import { AppShell } from '../components/AppShell/AppShell';
import { Avatar } from '../components/Avatar/Avatar';
import { Breadcrumb } from '../components/Breadcrumb/Breadcrumb';
import { Card } from '../components/Card/Card';
import { Carousel } from '../components/Carousel/Carousel';
import { BarChart } from '../components/Chart/BarChart';
import { LineChart } from '../components/Chart/LineChart';
import { Collapsible } from '../components/Collapsible/Collapsible';
import { CommandPalette } from '../components/CommandPalette/CommandPalette';
import { ContextMenu } from '../components/ContextMenu/ContextMenu';
import { DataTable } from '../components/DataTable/DataTable';
import { Calendar } from '../components/DatePicker/Calendar';
import { RangeCalendar } from '../components/DatePicker/RangeCalendar';
import { DatePicker } from '../components/DatePicker/DatePicker';
import { DateRangePicker } from '../components/DatePicker/DateRangePicker';
import { DropdownMenu } from '../components/DropdownMenu/DropdownMenu';
import { Filmstrip } from '../components/Filmstrip/Filmstrip';
import { CheckboxGroup } from '../components/Form/CheckboxGroup';
import { Combobox } from '../components/Form/Combobox';
import { FileUpload } from '../components/Form/FileUpload';
import { Button, Input, Textarea, Checkbox, Switch, FormField } from '../components/Form/FormComponents';
import { Form } from '../components/Form/FormContext';
import { Label } from '../components/Form/Label';
import { RadioGroup } from '../components/Form/RadioGroup';
import { Slider } from '../components/Form/Slider';
import { RangeSlider } from '../components/Form/RangeSlider';
import { Select } from '../components/Form/Select';
import { Gallery } from '../components/Gallery/Gallery';
import { HoverCard } from '../components/HoverCard/HoverCard';
import { Kbd } from '../components/Kbd/Kbd';
import { Modal } from '../components/Overlay/Modal';
import { Popup } from '../components/Overlay/Popup';
import { Progress } from '../components/Progress/Progress';
import { Rating } from '../components/Rating/Rating';
import { ScrollArea } from '../components/ScrollArea/ScrollArea';
import { Separator } from '../components/Separator/Separator';
import { Sidebar } from '../components/Sidebar/Sidebar';
import { Stepper } from '../components/Stepper/Stepper';
import { TabStrip } from '../components/TabStrip/TabStrip';
import { Text } from '../components/Text/Text';
import { Toggle, ToggleGroup } from '../components/ToggleGroup/ToggleGroup';
import { Toolbar } from '../components/Toolbar/Toolbar';
import { Tooltip } from '../components/Tooltip/Tooltip';
import { Tree } from '../components/Tree/Tree';
import { ViewerContent } from '../components/Viewer/ViewerContent';
import { VuMeter } from '../components/VuMeter/VuMeter';
import { deriveControls } from '../components/ThemeEditor/deriveControls';
import { SLICE_GROUPS, SLICE_SPECS } from '../components/ThemeEditor/sliceSpecs';
import { effectiveVars } from './testUtils/effectiveVars';
import { actAndSettle, settleOverlay } from './testUtils/overlay';
import { setTo } from '../theme/patchAlgebra';
import { overrideSites,overrideOf, themeValues, pathOf, at, inlineNames, declaresAny, type AnySlice } from './testUtils/slicesBatch10';

class ObserverMock {
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords() {
    return [];
  }
}
vi.stubGlobal('ResizeObserver', ObserverMock);
vi.stubGlobal('IntersectionObserver', ObserverMock);
(window.Element.prototype as unknown as { getAnimations?: () => unknown[] }).getAnimations ??= () => [];
window.matchMedia ??= ((query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })) as never;

afterEach(cleanup);

type Ov = never;
interface Case {
  name: string;
  /** Path under `src/components`. */
  file: string;
  /** Resolving calls in the source this case stands for (0: it only passes its overrides to its own parts). */
  calls: number;
  slice: unknown;
  ui: (o: Ov, kid: ReactNode) => ReactElement;
  open?: () => Promise<void>;
  /** `kid` is placed where the instance's variables are inherited. */
  slot?: boolean;
  /** Groups this component's `overrides` type leaves out. */
  omit?: readonly string[];
}

const SVG = 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="4" height="4"/%3E';
const OPTIONS = [{ value: 'a', label: 'Alpha' }, { value: 'b', label: 'Beta' }];
const DATE = new CalendarDate(2026, 3, 15);
const SERIES = [{ key: 's', label: 'Series', values: [1, 2, 3] }] as never;
const click = (el: Element) => actAndSettle(() => fireEvent.click(el));
const openText = (text: string) => async () => {
  await click(screen.getAllByText(text)[0]);
  await settleOverlay();
};
const hover = async (text: string) => {
  await actAndSettle(() => {
    fireEvent.mouseEnter(screen.getAllByText(text)[0]);
    fireEvent.mouseMove(screen.getAllByText(text)[0]);
  });
};
const openCalendar = () => click(screen.getAllByLabelText('Open calendar')[0]);

const FORM = 'Form/FormComponents.tsx';
const CASES: Case[] = [
  { name: 'Accordion', file: 'Accordion/Accordion.tsx', calls: 1, slice: accordionGrouped, slot: true, ui: (o, k) => <Accordion overrides={o} defaultValue="a" items={[{ value: 'a', title: 'A', content: k }]} /> },
  { name: 'AlertDialog', file: 'AlertDialog/AlertDialog.tsx', calls: 1, slice: alertDialogGrouped, slot: true, open: openText('Open it'), ui: (o, k) => <AlertDialog overrides={o} trigger={<button>Open it</button>} aria-label="C"><AlertDialog.Body>{k}</AlertDialog.Body></AlertDialog> },
  { name: 'AppShell', file: 'AppShell/AppShell.tsx', calls: 1, slice: appShellGrouped, slot: true, ui: (o, k) => <AppShell overrides={o}><AppShell.Header>H</AppShell.Header><AppShell.Main>{k}</AppShell.Main></AppShell> },
  { name: 'Avatar', file: 'Avatar/Avatar.tsx', calls: 1, slice: avatarGrouped, ui: (o) => <Avatar overrides={o} fallback="AB" /> },
  { name: 'Breadcrumb', file: 'Breadcrumb/Breadcrumb.tsx', calls: 1, slice: breadcrumbGrouped, slot: true, ui: (o, k) => <Breadcrumb overrides={o}><Breadcrumb.Item href="#a">A</Breadcrumb.Item><Breadcrumb.Item>{k}</Breadcrumb.Item></Breadcrumb> },
  { name: 'Card', file: 'Card/Card.tsx', calls: 1, slice: cardGrouped, slot: true, ui: (o, k) => <Card overrides={o}><Card.Header>H</Card.Header><Card.Content>{k}</Card.Content></Card> },
  { name: 'Carousel', file: 'Carousel/Carousel.tsx', calls: 1, slice: carouselGrouped, slot: true, ui: (o, k) => <Carousel overrides={o} slides={[{ id: 'a', content: k }, { id: 'b', content: 'B' }]} /> },
  { name: 'BarChart', file: 'Chart/BarChart.tsx', calls: 1, slice: chartGrouped, ui: (o) => <BarChart overrides={o} categories={['x', 'y', 'z']} series={SERIES} width={300} height={200} title="B" /> },
  { name: 'LineChart', file: 'Chart/LineChart.tsx', calls: 1, slice: chartGrouped, ui: (o) => <LineChart overrides={o} categories={['x', 'y', 'z']} series={SERIES} width={300} height={200} title="L" /> },
  { name: 'Collapsible', file: 'Collapsible/Collapsible.tsx', calls: 1, slice: collapsibleGrouped, slot: true, ui: (o, k) => <Collapsible overrides={o} trigger="T" defaultOpen>{k}</Collapsible> },
  { name: 'CommandPalette', file: 'CommandPalette/CommandPalette.tsx', calls: 1, slice: commandPaletteGrouped, open: () => settleOverlay(), ui: (o) => <CommandPalette overrides={o} isOpen items={[{ value: 'a', label: 'Alpha' }]} /> },
  { name: 'ContextMenu', file: 'ContextMenu/ContextMenu.tsx', calls: 1, slice: contextMenuGrouped, open: async () => { await actAndSettle(() => fireEvent.contextMenu(screen.getByText('Target'))); await settleOverlay(); }, ui: (o) => <ContextMenu overrides={o} items={[{ value: 'e', label: 'Edit' }]}><div><span>Target</span></div></ContextMenu> },
  { name: 'DataTable', file: 'DataTable/DataTable.tsx', calls: 1, slice: tableGrouped, slot: true, ui: (o, k) => <DataTable overrides={o} data={[{ id: 1 }]} rowKey={(r: { id: number }) => r.id} columns={[{ key: 'id', title: 'ID', render: () => k }]} /> },
  { name: 'Calendar', file: 'DatePicker/Calendar.tsx', calls: 1, slice: datePickerGrouped, ui: (o) => <Calendar overrides={o} aria-label="C" defaultValue={DATE} /> },
  { name: 'RangeCalendar', file: 'DatePicker/RangeCalendar.tsx', calls: 1, slice: datePickerGrouped, ui: (o) => <RangeCalendar overrides={o} aria-label="C" defaultValue={{ start: DATE, end: DATE }} /> },
  { name: 'DatePicker', file: 'DatePicker/DatePicker.tsx', calls: 0, slice: datePickerGrouped, open: openCalendar, ui: (o) => <DatePicker overrides={o} aria-label="D" defaultValue={DATE} /> },
  { name: 'DateRangePicker', file: 'DatePicker/DateRangePicker.tsx', calls: 0, slice: datePickerGrouped, open: openCalendar, ui: (o) => <DateRangePicker overrides={o} aria-label="D" defaultValue={{ start: DATE, end: DATE }} /> },
  { name: 'DropdownMenu', file: 'DropdownMenu/DropdownMenu.tsx', calls: 1, slice: dropdownMenuGrouped, open: async () => { await actAndSettle(() => fireEvent.mouseDown(screen.getByText('Opts'))); await settleOverlay(); }, ui: (o) => <DropdownMenu overrides={o} trigger={<button>Opts</button>} items={[{ value: 'e', label: 'Edit' }]} /> },
  { name: 'Filmstrip', file: 'Filmstrip/Filmstrip.tsx', calls: 1, slice: tabGrouped, slot: true, omit: ['panel'], ui: (o, k) => <Filmstrip overrides={o} aria-label="F" defaultActiveId="a" items={[{ id: 'a', label: 'A', content: k }]} /> },
  { name: 'CheckboxGroup', file: 'Form/CheckboxGroup.tsx', calls: 1, slice: toggleControlGrouped, slot: true, ui: (o, k) => <CheckboxGroup overrides={o} aria-label="P" options={[{ value: 'a', label: k }, { value: 'b', label: 'Beta' }]} defaultValue={['a']} /> },
  { name: 'Combobox', file: 'Form/Combobox.tsx', calls: 1, slice: comboboxGrouped, ui: (o) => <Combobox overrides={o} options={OPTIONS} aria-label="P" /> },
  { name: 'FileUpload', file: 'Form/FileUpload.tsx', calls: 1, slice: fileUploadGrouped, ui: (o) => <FileUpload overrides={o} aria-label="F" /> },
  { name: 'Button', file: FORM, calls: 1, slice: buttonGrouped, slot: true, ui: (o, k) => <Button overrides={o}>{k}</Button> },
  { name: 'Input', file: FORM, calls: 1, slice: inputGrouped, slot: true, ui: (o, k) => <Input overrides={o} aria-label="n" leadingSection={k} /> },
  { name: 'Checkbox', file: FORM, calls: 1, slice: toggleControlGrouped, ui: (o) => <Checkbox overrides={o} label="c" /> },
  { name: 'Switch', file: FORM, calls: 1, slice: toggleControlGrouped, ui: (o) => <Switch overrides={o} label="s" /> },
  { name: 'Textarea', file: FORM, calls: 1, slice: inputGrouped, ui: (o) => <Textarea overrides={o} aria-label="n" /> },
  { name: 'Label', file: 'Form/Label.tsx', calls: 1, slice: labelGrouped, slot: true, ui: (o, k) => <Label overrides={o}>{k}</Label> },
  { name: 'RadioGroup', file: 'Form/RadioGroup.tsx', calls: 1, slice: radioGroupGrouped, slot: true, ui: (o, k) => <RadioGroup overrides={o} aria-label="r" options={[{ value: 'a', label: k }, { value: 'b', label: 'Beta' }]} /> },
  { name: 'RangeSlider', file: 'Form/RangeSlider.tsx', calls: 1, slice: sliderGrouped, ui: (o) => <RangeSlider overrides={o} aria-label="r" defaultValue={[2, 8]} /> },
  { name: 'Select', file: 'Form/Select.tsx', calls: 1, slice: selectGrouped, slot: true, ui: (o, k) => <Select overrides={o} aria-label="s" options={[{ value: 'a', label: k }, { value: 'b', label: 'Beta' }]} defaultValue="a" /> },
  { name: 'Slider', file: 'Form/Slider.tsx', calls: 1, slice: sliderGrouped, ui: (o) => <Slider overrides={o} aria-label="v" /> },
  { name: 'Gallery', file: 'Gallery/Gallery.tsx', calls: 1, slice: galleryGrouped, ui: (o) => <Gallery overrides={o} items={[{ id: 'a', thumbnailSrc: SVG, fullSrc: SVG, alt: 'a' }]} /> },
  { name: 'HoverCard', file: 'HoverCard/HoverCard.tsx', calls: 1, slice: hoverCardGrouped, slot: true, open: async () => { await hover('@j'); await waitFor(() => expect(document.body.querySelector('[data-testid="kid"], [data-kid]')).not.toBeNull()); }, ui: (o, k) => <HoverCard overrides={o} openDelay={0} closeDelay={0} content={<div data-kid="">{k}</div>}><a href="#p">@j</a></HoverCard> },
  { name: 'Kbd', file: 'Kbd/Kbd.tsx', calls: 1, slice: kbdGrouped, slot: true, ui: (o, k) => <Kbd overrides={o}>{k}</Kbd> },
  { name: 'Modal', file: 'Overlay/Modal.tsx', calls: 1, slice: modalGrouped, slot: true, open: openText('Open it'), ui: (o, k) => <Modal overrides={o} trigger={<button>Open it</button>} aria-label="M"><Modal.Body>{k}</Modal.Body></Modal> },
  { name: 'Popup', file: 'Overlay/Popup.tsx', calls: 1, slice: popupGrouped, slot: true, open: openText('Open it'), ui: (o, k) => <Popup overrides={o} trigger={<button>Open it</button>}>{k}</Popup> },
  { name: 'Progress', file: 'Progress/Progress.tsx', calls: 1, slice: progressGrouped, ui: (o) => <Progress overrides={o} aria-label="p" value={40} /> },
  { name: 'Rating', file: 'Rating/Rating.tsx', calls: 1, slice: ratingGrouped, ui: (o) => <Rating overrides={o} aria-label="r" defaultValue={3} /> },
  { name: 'ScrollArea', file: 'ScrollArea/ScrollArea.tsx', calls: 1, slice: scrollAreaGrouped, slot: true, ui: (o, k) => <ScrollArea overrides={o} maxHeight="50px">{k}</ScrollArea> },
  { name: 'Separator', file: 'Separator/Separator.tsx', calls: 1, slice: separatorGrouped, ui: (o) => <Separator overrides={o} /> },
  { name: 'Sidebar', file: 'Sidebar/Sidebar.tsx', calls: 1, slice: sidebarGrouped, slot: true, ui: (o, k) => <Sidebar overrides={o} aria-label="nav" items={[{ id: 'a', label: 'A', icon: k }]} /> },
  { name: 'Stepper', file: 'Stepper/Stepper.tsx', calls: 1, slice: stepperGrouped, slot: true, ui: (o, k) => <Stepper overrides={o} steps={[{ id: 'a', label: 'A', content: k }]} /> },
  { name: 'TabStrip', file: 'TabStrip/TabStrip.tsx', calls: 1, slice: tabGrouped, slot: true, omit: ['panel'], ui: (o, k) => <TabStrip overrides={o} id="t" defaultActiveId="a" items={[{ id: 'a', label: 'A', icon: k }]} /> },
  { name: 'TabStrip.Panel', file: 'TabStrip/TabStrip.tsx', calls: 1, slice: tabGrouped, slot: true, open: () => act(async () => aiBus.emit('tab:changed', { id: 'g', activeId: 'a' })), omit: ['size', 'active', 'inactive'], ui: (o, k) => <TabStrip.Panel overrides={o} groupId="g" value="a">{k}</TabStrip.Panel> },
  { name: 'Text', file: 'Text/Text.tsx', calls: 1, slice: textGrouped, slot: true, ui: (o, k) => <Text overrides={o} as="span">{k}</Text> },
  { name: 'Toggle', file: 'ToggleGroup/ToggleGroup.tsx', calls: 1, slice: toggleGrouped, slot: true, ui: (o, k) => <Toggle overrides={o}>{k}</Toggle> },
  { name: 'ToggleGroup', file: 'ToggleGroup/ToggleGroup.tsx', calls: 1, slice: toggleGrouped, slot: true, ui: (o, k) => <ToggleGroup overrides={o} aria-label="a" options={[{ value: 'a', label: k }, { value: 'b', label: 'Beta' }]} /> },
  { name: 'Toolbar', file: 'Toolbar/Toolbar.tsx', calls: 1, slice: toolbarGrouped, slot: true, ui: (o, k) => <Toolbar overrides={o} aria-label="b"><Toolbar.Left>{k}</Toolbar.Left></Toolbar> },
  { name: 'Tooltip', file: 'Tooltip/Tooltip.tsx', calls: 1, slice: tooltipGrouped, open: async () => { await hover('Hov'); await settleOverlay(); }, ui: (o) => <Tooltip overrides={o} content="tip" delayDuration={0}><button>Hov</button></Tooltip> },
  { name: 'Tree', file: 'Tree/Tree.tsx', calls: 1, slice: treeGrouped, slot: true, ui: (o, k) => <Tree overrides={o} aria-label="t" items={[{ id: 'a', label: k }]} /> },
  { name: 'ViewerContent', file: 'Viewer/ViewerContent.tsx', calls: 1, slice: viewerGrouped, slot: true, ui: (o, k) => <ViewerContent overrides={o} onClose={() => {}} items={[{ id: 'a', src: SVG, alt: 'a', caption: k }, { id: 'b', src: SVG, alt: 'b' }]} /> },
  { name: 'VuMeter', file: 'VuMeter/VuMeter.tsx', calls: 1, slice: vuMeterGrouped, ui: (o) => <VuMeter overrides={o} label="v" level={0.5} /> },
];

/** Registered slices that no component takes `overrides` for: the theme-wide ones, and three whose component has no such prop. */
const NO_OVERRIDES_PROP = ['uigroup', 'padding', 'margin', 'radius', 'shadow', 'animation', 'typography', 'viewport', 'livingColor', 'drawer', 'toast'];

/** One instance of a slice by the public protocol, as every scoped component is. */
function Probe({ slice, overrides, id, children }: { slice: AnySlice; overrides: object; id: string; children?: ReactNode }) {
  const { vars, groups } = useInstanceScopedOverrides(slice, overrides as never);
  return (
    <div data-testid={id} style={vars}>
      <InstanceOverrideScope sliceId={slice.id} groups={groups}>
        {children}
      </InstanceOverrideScope>
    </div>
  );
}

async function mount(ui: ReactElement, c: Case) {
  render(<ThemeProvider initialParameters={{ separation: 'border' }}>{ui}</ThemeProvider>);
  await act(async () => {});
  if (c.open) await c.open();
  await act(async () => {});
}

const names = (slice: AnySlice) => Object.values(slice.groups).flatMap((g) => [...g.vars]);

/** The elements the case's own override is declared on, found in the render with the override. */
async function carriers(c: Case, patch: object) {
  const slice = c.slice as AnySlice;
  await mount(<Probe slice={slice} overrides={{}} id="outer">{c.ui(patch as Ov, 'x')}</Probe>, c);
  const found = [...document.body.querySelectorAll('*')].filter((el) => declaresAny(el, names(slice)));
  return found;
}

describe('T99 instance scope: enumeration', () => {
  it('has a case for every component file that takes slice overrides, one per resolving call', () => {
    const want = Object.fromEntries(overrideSites().map((s) => [s.file, s.calls]));
    const got: Record<string, number> = {};
    for (const c of CASES) got[c.file] = (got[c.file] ?? 0) + c.calls;
    expect(got).toEqual(want);
  });

  it('covers every registered slice, or names it as taking no overrides prop', () => {
    ensureThemeSlicesRegistered();
    const covered = [...new Set(CASES.map((c) => (c.slice as AnySlice).id))];
    expect([...covered, ...NO_OVERRIDES_PROP].sort()).toEqual(globalThemeSliceRegistry.getAll().map((s) => s.id).sort());
  });
});

describe.each(CASES.map((c) => [c.name, c] as const))('T99 instance scope: %s', (_name, c) => {
  const slice = c.slice as AnySlice;
  const { patch, expected } = overrideOf(slice, c.omit);
  const outer = overrideOf(slice).patch;

  it('the instance itself renders its override', async () => {
    const found = await carriers(c, patch);
    for (const [name, value] of Object.entries(expected)) {
      expect(found.map((el) => (el as HTMLElement).style.getPropertyValue(name)), name).toContain(value);
    }
  });

  it('a nested instance does not receive an outer instance\'s override', async () => {
    const paths = (await carriers(c, patch)).map(pathOf);
    expect(paths.length).toBeGreaterThan(0);
    cleanup();
    const read = async (above: object) => {
      await mount(<Probe slice={slice} overrides={above} id="outer">{c.ui({} as Ov, 'x')}</Probe>, c);
      const all = inlineNames();
      const got = new Map<string, Record<string, string | undefined>>();
      for (const path of paths) {
        const root = at(path);
        expect(root, `no element at ${path.join('.')} without the override`).toBeDefined();
        for (const el of [root!, ...root!.querySelectorAll('*')]) got.set(pathOf(el).join('.'), effectiveVars(el, [...new Set([...all, ...names(slice)])], themeValues(slice)));
      }
      cleanup();
      return got;
    };
    const plain = await read({});
    const under = await read(outer);
    const leaked = new Set<string>();
    for (const [path, vars] of under) {
      for (const name of new Set([...Object.keys(vars), ...Object.keys(plain.get(path) ?? {})])) {
        if (vars[name] !== plain.get(path)?.[name] && (vars[name] !== undefined || plain.get(path)?.[name] !== undefined)) leaked.add(name);
      }
    }
    expect([...leaked].sort(), 'variables the outer instance leaked into the nested one').toEqual([]);
  });

  it.runIf(c.slot)('content inside an overriding instance reads the theme', async () => {
    const kid = <Probe slice={slice} overrides={{}} id="kid"><i data-testid="leaf" /></Probe>;
    await mount(<Probe slice={slice} overrides={{}} id="outer">{c.ui(patch as Ov, kid)}</Probe>, c);
    const leaf = screen.getAllByTestId('leaf')[0];
    let below = false;
    for (let node = leaf.parentElement; node; node = node.parentElement) below ||= node.dataset.testid !== 'kid' && declaresAny(node, Object.keys(expected));
    expect(below, 'the content is not below the override, so the law would hold vacuously').toBe(true);
    const theme = themeValues(slice);
    expect(effectiveVars(leaf, names(slice), theme)).toEqual(Object.fromEntries(names(slice).map((n) => [n, theme[n]])));
  });
});

const INSET = setTo({ mode: 'auto', top: 0, right: 0, bottom: 0, left: 0 } as never);
const LOOP = setTo({ enabled: 'on', duration: 6 } as never);

function Described({ second = false, children }: { second?: boolean; children: (ids: string) => ReactNode }) {
  const a = useId();
  const b = useId();
  return (
    <>
      <p id={a}>Seconds before retry.</p>
      <p id={b}>Applies to every queue.</p>
      {children(second ? `${a} ${b}` : a)}
    </>
  );
}

describe('slider help text reaches the element with role slider (WAI-ARIA 1.2 aria-describedby)', () => {
  it.each([false, true])('Slider (two ids: %s)', (second) => {
    render(<Described second={second}>{(ids) => <Slider aria-label="Delay" aria-describedby={ids} />}</Described>);
    const slider = screen.getByRole('slider');
    expect(slider).toHaveAccessibleDescription(second ? /Seconds before retry\.\s+Applies to every queue\./ : /Seconds before retry\./);
  });

  it('Slider: a changed prop changes the description', () => {
    const ui = (id: string) => (
      <>
        <p id="one">First help.</p>
        <p id="two">Second help.</p>
        <Slider aria-label="Delay" aria-describedby={id} />
      </>
    );
    const view = render(ui('one'));
    view.rerender(ui('two'));
    expect(screen.getByRole('slider')).toHaveAccessibleDescription(/Second help\./);
  });

  it('RangeSlider: both thumbs', () => {
    render(<Described second>{(ids) => <RangeSlider aria-label="Band" aria-describedby={ids} />}</Described>);
    const thumbs = screen.getAllByRole('slider');
    expect(thumbs).toHaveLength(2);
    for (const thumb of thumbs) expect(thumb).toHaveAccessibleDescription(/Seconds before retry\.\s+Applies to every queue\./);
  });

  it.each([
    ['Slider', 1, () => <Slider aria-describedby="help" />, 10],
    ['RangeSlider', 2, () => <RangeSlider aria-describedby="help" />, [10, 20]],
  ] as const)('%s invalid in a Form: the prop text and the field error', async (_name, count, ui, initial) => {
    const value = count === 1 ? z.number().min(50, 'Too low') : z.array(z.number()).refine((v) => v[0] >= 50, 'Too low');
    render(
      <Form schema={z.object({ n: value })} initialValues={{ n: initial as never }} onSubmit={() => {}}>
        <p id="help">Seconds before retry.</p>
        <FormField name="n" label="Delay">
          {ui()}
        </FormField>
        <button type="submit">Send</button>
      </Form>,
    );
    await actAndSettle(() => fireEvent.click(screen.getByText('Send')));
    const thumbs = screen.getAllByRole('slider');
    expect(thumbs).toHaveLength(count);
    for (const thumb of thumbs) {
      expect(thumb).toHaveAccessibleDescription(/Seconds before retry\./);
      expect(thumb).toHaveAccessibleDescription(/Too low/);
    }
  });

  it('every derived Theme Editor slider is described by its control\'s help text', () => {
    let seen = 0;
    for (const [id, grouped] of Object.entries(SLICE_GROUPS)) {
      const specs = Object.fromEntries(Object.entries(SLICE_SPECS[id]).map(([key, spec]) => [key, { ...spec, tooltip: `Help for ${spec.label}.` }]));
      const slice = grouped as unknown as AnySlice;
      // The sums whose sliders only one case shows.
      const state = id === 'viewport' ? slice.apply(slice.defaultState, { inset: INSET } as never) : id === 'livingColor' ? slice.apply(slice.defaultState, { loop: LOOP } as never) : slice.defaultState;
      render(<>{deriveControls(grouped, specs)(state, () => {})}</>);
      for (const slider of screen.queryAllByRole('slider')) {
        seen++;
        const name = slider.getAttribute('aria-label') ?? '';
        const labelled = name || document.getElementById(slider.getAttribute('aria-labelledby') ?? '')?.textContent;
        expect(slider, `${id}: ${labelled}`).toHaveAccessibleDescription(new RegExp(`Help for ${labelled}\\.`));
      }
      cleanup();
    }
    // vumeter 1, speed 1, typography 2, viewport 4, livingColor duration 1.
    expect(seen).toBeGreaterThanOrEqual(9);
  });
});
