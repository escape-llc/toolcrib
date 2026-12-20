/**
 * #1308 step 11: every node slot publishes its instance scope (brief: #1308 comment 7889440533).
 *
 * LAW T99, publish half, every slot (owner ruling 1: "Overrides apply to the instance only, never deeper"): for every
 * component that takes `overrides`, content put into ANY prop that accepts a node (including render functions, and node
 * fields of item arrays) reads no override from that instance. The content is `Probe`, a same-slice instance with no
 * override of its own, so it must read the theme on every variable of the slice. Portalled slots are included.
 *
 * The slot list is not written from the source: `testUtils/slicesBatch11.ts` reads the exported prop types with the
 * compiler's type checker, and the enumeration test fails when a component or a slot is missing from, or extra in,
 * `CASES`. A compound's part (`Card.Header`) is part of its instance, so its slots are listed under the root.
 *
 * Four slots have no publish case, each with its own witness:
 *   `Breadcrumb` `children`: only `Breadcrumb.Item` elements are rendered; their content is the `Item.children` slot.
 *   `TabStrip` `Tab.children`: `TabStripProps` takes no `children` (the scan lists none), so a `TabStrip.Tab` cannot be
 *     placed inside a `TabStrip` instance except through a slot that is itself listed.
 *   `Input` `children`: the type inherits it from `<input>`, a void element; React refuses to render it.
 *   `Textarea` `children`: the control's value is always set, so the content never reaches the page.
 *
 * Every other case asserts that its content is rendered and that the override is declared somewhere in the document, so
 * a slot passes because nothing reaches its content, not because nothing was rendered.
 *
 * DOUBTS:
 *  D1 The scan sees a prop by its type. A node passed through a wider type (`unknown`, `any`, a context, the event bus,
 *     for example a toast message) is not a slot to it.
 *  D2 Objects are walked into only when declared under `src/`.
 *  D3 A component reached only as a part with no `overrides` of its own, and not exported as a member of a root that
 *     has them, is not listed.
 *  D4 The test author read parts of `DataTable`, `Combobox`, `TabStrip`, `Toolbar`, `Viewer`, `Gallery`, `Popup` and
 *     `Input` to place content. No expected value comes from them.
 *
 *  D5 `Breadcrumb` moves `Item.children` into a `DropdownMenu` when the trail overflows. jsdom has no layout, so that
 *     path has no case.
 *
 * FAILING ON 08ae884 (13): Avatar `fallback`; Rating `icon`; Tooltip `content`; DropdownMenu, ContextMenu and
 * CommandPalette `items[].icon` and `items[].label`; CommandPalette `emptyMessage`; Combobox `noResultsMessage` and
 * `options[].render()`; Stepper `steps[].label`.
 *
 * MUTATION PROOFS (planted in the source on 08ae884, run on this file, reverted):
 *  M1 `InstanceOverrideScope` passes the parent scope through -> 101 failed, 18 passed.
 *  M2 `Kbd` publishes no groups -> 1 new: `Kbd children`.
 *  M3 a new `suffix?: ReactNode` prop on `KbdProps` -> 1 new: the enumeration.
 */
import { describe, it, expect, afterEach, vi } from 'vitest';
import type { ReactElement, ReactNode } from 'react';
import { render, cleanup, screen, fireEvent, act } from '@testing-library/react';
import { CalendarDate } from '@internationalized/date';
import { ThemeProvider } from '../theme/themeContext';
import { InstanceOverrideScope, useInstanceScopedOverrides } from '../theme/instanceScope';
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
import {
  Accordion, AlertDialog, AppShell, Avatar, Breadcrumb, Button, Card, CardSimple, Carousel, Checkbox, CheckboxGroup,
  Collapsible, Combobox, CommandPalette, ContextMenu, CopyButton, DataTable, DatePicker, DateRangePicker, DropdownMenu,
  Filmstrip, Gallery, HoverCard, Input, Kbd, Label, Modal, Popup, RadioGroup, Rating, ScrollArea, Select, Sidebar,
  Stepper, SubmitButton, Switch, TabPanel, TabStrip, Text, Textarea, Toggle, ToggleGroup, Toolbar, Tooltip, Tree,
  Viewer, ViewerContent, Form,
} from '../index';
import { z } from 'zod';
import { effectiveVars } from './testUtils/effectiveVars';
import { actAndSettle, settleOverlay } from './testUtils/overlay';
import { overrideOf, themeValues, declaresAny, type AnySlice } from './testUtils/slicesBatch10';
import { nodeSlots } from './testUtils/slicesBatch11';

class ResizeMock {
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords() {
    return [];
  }
}
/** Everything observed is in view, so deferred content (Gallery thumbnails) renders. */
class InViewMock extends ResizeMock {
  private readonly cb: IntersectionObserverCallback;
  constructor(cb: IntersectionObserverCallback) {
    super();
    this.cb = cb;
  }
  override observe(target?: Element) {
    this.cb([{ isIntersecting: true, intersectionRatio: 1, target } as IntersectionObserverEntry], this as never);
  }
}
vi.stubGlobal('ResizeObserver', ResizeMock);
vi.stubGlobal('IntersectionObserver', InViewMock);
(window.Element.prototype as unknown as { getAnimations?: () => unknown[] }).getAnimations ??= () => [];
(window.Element.prototype as unknown as { scrollIntoView?: () => void }).scrollIntoView ??= () => {};
window.matchMedia ??= ((query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })) as never;

afterEach(cleanup);

type Ov = never;
type Open = () => Promise<unknown>;
interface Slot {
  ui: (o: Ov, k: ReactElement) => ReactElement;
  open?: Open;
  /** The fewest renderings of the content, where the slot is shown in more than one place. */
  min?: number;
}
type Entry = Slot | ((o: Ov, k: ReactElement) => ReactElement) | { exempt: string };
interface Case {
  slice: unknown;
  omit?: readonly string[];
  slots: Record<string, Entry>;
}

const SVG = 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="4" height="4"/%3E';
const DATE = new CalendarDate(2026, 3, 15);
const RANGE = { start: DATE, end: DATE };
const ITEMS = [{ id: 'a', src: SVG, alt: 'a' }, { id: 'b', src: SVG, alt: 'b' }];

const click = (el: Element) => actAndSettle(() => fireEvent.click(el));
const openText = (text: string): Open => async () => {
  await click(screen.getAllByText(text, { exact: false, selector: 'button' })[0]);
  await settleOverlay();
};
const hover = (selector: string): Open => async () => {
  await actAndSettle(() => {
    const el = document.querySelector(selector)!;
    fireEvent.mouseEnter(el);
    fireEvent.mouseMove(el);
  });
  await act(async () => new Promise((r) => setTimeout(r, 20)));
  await settleOverlay();
};
const openDropdown: Open = async () => {
  await actAndSettle(() => fireEvent.mouseDown(screen.getByText('Opts')));
  await settleOverlay();
};
const openContext: Open = async () => {
  await actAndSettle(() => fireEvent.contextMenu(screen.getByText('Target')));
  await settleOverlay();
};
const openListbox: Open = async () => {
  const box = screen.getAllByRole('combobox')[0];
  await actAndSettle(() => {
    fireEvent.focus(box);
    fireEvent.mouseDown(box);
    fireEvent.click(box);
    fireEvent.keyDown(box, { key: 'ArrowDown' });
  });
  await settleOverlay();
};
const openCalendar: Open = () => click(screen.getAllByLabelText('Open calendar')[0]);
const openThumb: Open = async () => {
  await click(screen.getByRole('button', { name: 'a' }));
  await settleOverlay();
};

const modalUi = (part: (k: ReactElement) => ReactNode): Slot => ({
  open: openText('Open it'),
  ui: (o, k) => <Modal overrides={o} trigger={<button>Open it</button>} aria-label="M">{part(k)}</Modal>,
});
const dialogUi = (part: (k: ReactElement) => ReactNode): Slot => ({
  open: openText('Open it'),
  ui: (o, k) => <AlertDialog overrides={o} trigger={<button>Open it</button>} aria-label="C">{part(k)}</AlertDialog>,
});
const buttonSlots = (B: typeof Button, wrap: (el: ReactElement) => ReactElement = (el) => el): Record<string, Entry> => ({
  children: (o, k) => wrap(<B overrides={o}>{k}</B>),
  icon: (o, k) => wrap(<B overrides={o} icon={k} aria-label="b" />),
  leadingIcon: (o, k) => wrap(<B overrides={o} leadingIcon={k}>T</B>),
  trailingIcon: (o, k) => wrap(<B overrides={o} trailingIcon={k}>T</B>),
});
const submit = (el: ReactElement) => <Form schema={z.object({})} initialValues={{}} onSubmit={() => {}}>{el}</Form>;
const menuItem = (field: 'icon' | 'label', k: ReactElement) => [{ value: 'e', label: 'Edit', [field]: k }];

const panel: Case = {
  slice: tabGrouped,
  omit: ['size', 'active', 'inactive'],
  slots: { children: (o, k) => <TabPanel overrides={o} groupId="g" value="a" fill>{k}</TabPanel> },
};
panel.slots.children = {
  ui: panel.slots.children as Slot['ui'],
  open: async () => {
    const { aiBus } = await import('../eventBus/eventBus');
    await act(async () => aiBus.emit('tab:changed', { id: 'g', activeId: 'a' }));
  },
};

const CASES: Record<string, Case> = {
  Accordion: {
    slice: accordionGrouped,
    slots: {
      'items[].content': (o, k) => <Accordion overrides={o} defaultValue="a" items={[{ value: 'a', title: 'A', content: k }]} />,
      'items[].title': (o, k) => <Accordion overrides={o} defaultValue="a" items={[{ value: 'a', title: k, content: 'C' }]} />,
    },
  },
  AlertDialog: {
    slice: alertDialogGrouped,
    slots: {
      'Action.children': dialogUi((k) => <AlertDialog.Footer><AlertDialog.Actions><AlertDialog.Action onClick={() => {}}>{k}</AlertDialog.Action></AlertDialog.Actions></AlertDialog.Footer>),
      'Actions.children': dialogUi((k) => <AlertDialog.Footer><AlertDialog.Actions>{k}</AlertDialog.Actions></AlertDialog.Footer>),
      'Body.children': dialogUi((k) => <AlertDialog.Body>{k}</AlertDialog.Body>),
      'Cancel.children': dialogUi((k) => <AlertDialog.Footer><AlertDialog.Actions><AlertDialog.Cancel>{k}</AlertDialog.Cancel></AlertDialog.Actions></AlertDialog.Footer>),
      'Footer.children': dialogUi((k) => <AlertDialog.Footer>{k}</AlertDialog.Footer>),
      'Header.children': dialogUi((k) => <AlertDialog.Header>{k}</AlertDialog.Header>),
      children: dialogUi((k) => k),
      trigger: { open: openText('Open it'), ui: (o, k) => <AlertDialog overrides={o} trigger={<button>Open it{k}</button>} aria-label="C">x</AlertDialog> },
    },
  },
  AppShell: {
    slice: appShellGrouped,
    slots: {
      'Header.children': (o, k) => <AppShell overrides={o}><AppShell.Header>{k}</AppShell.Header><AppShell.Main>M</AppShell.Main></AppShell>,
      'Main.children': (o, k) => <AppShell overrides={o}><AppShell.Main>{k}</AppShell.Main></AppShell>,
      'Sidebar.children': (o, k) => <AppShell overrides={o}><AppShell.Sidebar>{k}</AppShell.Sidebar><AppShell.Main>M</AppShell.Main></AppShell>,
      children: (o, k) => <AppShell overrides={o}>{k}</AppShell>,
    },
  },
  Avatar: { slice: avatarGrouped, slots: { fallback: (o, k) => <Avatar overrides={o} fallback={k} /> } },
  BarChart: { slice: chartGrouped, slots: {} },
  Breadcrumb: {
    slice: breadcrumbGrouped,
    slots: {
      'Item.children': (o, k) => <Breadcrumb overrides={o}><Breadcrumb.Item href="#a">{k}</Breadcrumb.Item><Breadcrumb.Item>B</Breadcrumb.Item></Breadcrumb>,
      'Separator.children': (o, k) => <Breadcrumb overrides={o} separator={<Breadcrumb.Separator>{k}</Breadcrumb.Separator>}><Breadcrumb.Item href="#a">A</Breadcrumb.Item><Breadcrumb.Item>B</Breadcrumb.Item></Breadcrumb>,
      children: { exempt: 'only Breadcrumb.Item children are rendered' },
      separator: (o, k) => <Breadcrumb overrides={o} separator={k}><Breadcrumb.Item href="#a">A</Breadcrumb.Item><Breadcrumb.Item>B</Breadcrumb.Item></Breadcrumb>,
    },
  },
  Button: { slice: buttonGrouped, slots: buttonSlots(Button) },
  Calendar: { slice: datePickerGrouped, slots: {} },
  Card: {
    slice: cardGrouped,
    slots: {
      'Actions.children': (o, k) => <Card overrides={o}><Card.Footer><Card.Actions>{k}</Card.Actions></Card.Footer></Card>,
      'Content.children': (o, k) => <Card overrides={o}><Card.Content>{k}</Card.Content></Card>,
      'Footer.children': (o, k) => <Card overrides={o}><Card.Footer>{k}</Card.Footer></Card>,
      'Header.children': (o, k) => <Card overrides={o}><Card.Header>{k}</Card.Header></Card>,
      children: (o, k) => <Card overrides={o}>{k}</Card>,
    },
  },
  CardSimple: {
    slice: cardGrouped,
    slots: {
      actions: (o, k) => <CardSimple overrides={o} actions={k}>C</CardSimple>,
      children: (o, k) => <CardSimple overrides={o}>{k}</CardSimple>,
      footer: (o, k) => <CardSimple overrides={o} footer={k}>C</CardSimple>,
      subtitle: (o, k) => <CardSimple overrides={o} title="T" subtitle={k}>C</CardSimple>,
      title: (o, k) => <CardSimple overrides={o} title={k}>C</CardSimple>,
    },
  },
  Carousel: { slice: carouselGrouped, slots: { 'slides[].content': (o, k) => <Carousel overrides={o} slides={[{ id: 'a', content: k }, { id: 'b', content: 'B' }]} /> } },
  Checkbox: { slice: toggleControlGrouped, slots: { label: (o, k) => <Checkbox overrides={o} label={k} /> } },
  CheckboxGroup: {
    slice: toggleControlGrouped,
    slots: {
      label: (o, k) => <CheckboxGroup overrides={o} label={k} options={[{ value: 'a', label: 'A' }]} />,
      'options[].helperText': (o, k) => <CheckboxGroup overrides={o} aria-label="P" options={[{ value: 'a', label: 'A', helperText: k }]} />,
      'options[].label': (o, k) => <CheckboxGroup overrides={o} aria-label="P" options={[{ value: 'a', label: k }]} />,
    },
  },
  Collapsible: {
    slice: collapsibleGrouped,
    slots: {
      children: (o, k) => <Collapsible overrides={o} trigger="T" defaultOpen>{k}</Collapsible>,
      trigger: (o, k) => <Collapsible overrides={o} trigger={k} defaultOpen>C</Collapsible>,
    },
  },
  Combobox: {
    slice: comboboxGrouped,
    slots: {
      noResultsMessage: { open: openListbox, ui: (o, k) => <Combobox overrides={o} options={[]} noResultsMessage={k} aria-label="P" /> },
      'options[].render()': { open: openListbox, ui: (o, k) => <Combobox overrides={o} options={[{ value: 'a', label: 'Alpha', render: () => k }]} aria-label="P" /> },
    },
  },
  CommandPalette: {
    slice: commandPaletteGrouped,
    slots: {
      emptyMessage: { open: () => settleOverlay(), ui: (o, k) => <CommandPalette overrides={o} isOpen items={[]} emptyMessage={k} /> },
      'items[].icon': { open: () => settleOverlay(), ui: (o, k) => <CommandPalette overrides={o} isOpen items={menuItem('icon', k)} /> },
      'items[].label': { open: () => settleOverlay(), ui: (o, k) => <CommandPalette overrides={o} isOpen items={menuItem('label', k)} /> },
    },
  },
  ContextMenu: {
    slice: contextMenuGrouped,
    slots: {
      children: { open: openContext, ui: (o, k) => <ContextMenu overrides={o} items={[{ value: 'e', label: 'Edit' }]}><div><span>Target</span>{k}</div></ContextMenu> },
      'items[].icon': { open: openContext, ui: (o, k) => <ContextMenu overrides={o} items={menuItem('icon', k)}><div>Target</div></ContextMenu> },
      'items[].label': { open: openContext, ui: (o, k) => <ContextMenu overrides={o} items={menuItem('label', k)}><div>Target</div></ContextMenu> },
    },
  },
  CopyButton: { slice: buttonGrouped, slots: { children: (o, k) => <CopyButton overrides={o} value="v">{k}</CopyButton> } },
  DataTable: {
    slice: tableGrouped,
    slots: {
      'columns[].editEditor()': {
        ui: (o, k) => <DataTable overrides={o} editable editSchema={z.object({ id: z.number(), n: z.string() })} defaultEditingKeys={['1']} data={[{ id: 1, n: 'x' }]} rowKey={(r: { id: number; n: string }) => String(r.id)} columns={[{ key: 'n', title: 'N', editable: true, editEditor: () => k }]} />,
        open: async () => {
          if (!screen.queryByTestId('leaf')) await click(screen.getByRole('button', { name: /edit/i, expanded: false }));
        },
      },
      'columns[].render()': (o, k) => <DataTable overrides={o} data={[{ id: 1 }]} rowKey={(r: { id: number }) => r.id} columns={[{ key: 'id', title: 'ID', render: () => k }]} />,
      emptyState: (o, k) => <DataTable overrides={o} data={[]} emptyState={k} columns={[{ key: 'id', title: 'ID' }]} />,
      'renderBulkActions()': (o, k) => <DataTable overrides={o} selectable defaultSelectedKeys={['1']} renderBulkActions={() => k} data={[{ id: 1 }]} rowKey={(r: { id: number }) => String(r.id)} columns={[{ key: 'id', title: 'ID' }]} />,
      'renderToolbarExtra()': (o, k) => <DataTable overrides={o} renderToolbarExtra={() => k} data={[{ id: 1 }]} columns={[{ key: 'id', title: 'ID' }]} />,
    },
  },
  DatePicker: { slice: datePickerGrouped, slots: { label: { open: openCalendar, ui: (o, k) => <DatePicker overrides={o} label={k} aria-label="D" defaultValue={DATE} /> } } },
  DateRangePicker: { slice: datePickerGrouped, slots: { label: { open: openCalendar, ui: (o, k) => <DateRangePicker overrides={o} label={k} aria-label="D" defaultValue={RANGE} /> } } },
  DropdownMenu: {
    slice: dropdownMenuGrouped,
    slots: {
      'items[].icon': { open: openDropdown, ui: (o, k) => <DropdownMenu overrides={o} trigger={<button>Opts</button>} items={menuItem('icon', k)} /> },
      'items[].label': { open: openDropdown, ui: (o, k) => <DropdownMenu overrides={o} trigger={<button>Opts</button>} items={menuItem('label', k)} /> },
      trigger: { open: openDropdown, ui: (o, k) => <DropdownMenu overrides={o} trigger={<button>Opts{k}</button>} items={[{ value: 'e', label: 'Edit' }]} /> },
    },
  },
  FileUpload: { slice: fileUploadGrouped, slots: {} },
  Filmstrip: { slice: tabGrouped, omit: ['panel'], slots: { 'items[].content': (o, k) => <Filmstrip overrides={o} aria-label="F" defaultActiveId="a" items={[{ id: 'a', label: 'A', content: k }]} /> } },
  Gallery: { slice: galleryGrouped, slots: { 'items[].caption': { open: openThumb, ui: (o, k) => <Gallery overrides={o} items={[{ id: 'a', thumbnailSrc: SVG, fullSrc: SVG, alt: 'a', caption: k }]} /> } } },
  HoverCard: {
    slice: hoverCardGrouped,
    slots: {
      children: { open: hover('a[href="#p"]'), ui: (o, k) => <HoverCard overrides={o} openDelay={0} closeDelay={0} content={<div>c</div>}><a href="#p">@j{k}</a></HoverCard> },
      content: { open: hover('a[href="#p"]'), ui: (o, k) => <HoverCard overrides={o} openDelay={0} closeDelay={0} content={k}><a href="#p">@j</a></HoverCard> },
    },
  },
  Input: {
    slice: inputGrouped,
    slots: {
      children: { exempt: 'void element' },
      leadingSection: (o, k) => <Input overrides={o} aria-label="n" leadingSection={k} />,
      trailingSection: (o, k) => <Input overrides={o} aria-label="n" trailingSection={k} />,
    },
  },
  Kbd: { slice: kbdGrouped, slots: { children: (o, k) => <Kbd overrides={o}>{k}</Kbd> } },
  Label: { slice: labelGrouped, slots: { children: (o, k) => <Label overrides={o}>{k}</Label> } },
  LineChart: { slice: chartGrouped, slots: {} },
  Modal: {
    slice: modalGrouped,
    slots: {
      'Actions.children': modalUi((k) => <Modal.Footer><Modal.Actions>{k}</Modal.Actions></Modal.Footer>),
      'Body.children': modalUi((k) => <Modal.Body>{k}</Modal.Body>),
      'CloseButton.children': modalUi((k) => <Modal.CloseButton>{k}</Modal.CloseButton>),
      'Footer.children': modalUi((k) => <Modal.Footer>{k}</Modal.Footer>),
      'Header.children': modalUi((k) => <Modal.Header>{k}</Modal.Header>),
      children: modalUi((k) => k),
      trigger: { open: openText('Open it'), ui: (o, k) => <Modal overrides={o} trigger={<button>Open it{k}</button>} aria-label="M">x</Modal> },
    },
  },
  Popup: {
    slice: popupGrouped,
    slots: {
      'Trigger.children': { open: openText('Open it'), ui: (o, k) => <Popup overrides={o} anchor={<div><Popup.Trigger><button>Open it{k}</button></Popup.Trigger></div>}>x</Popup> },
      anchor: { open: openText('Open it'), ui: (o, k) => <Popup overrides={o} anchor={<div><Popup.Trigger><button>Open it</button></Popup.Trigger>{k}</div>}>x</Popup> },
      children: { open: openText('Open it'), ui: (o, k) => <Popup overrides={o} trigger={<button>Open it</button>}>{k}</Popup> },
      trigger: { open: openText('Open it'), ui: (o, k) => <Popup overrides={o} trigger={<button>Open it{k}</button>}>x</Popup> },
    },
  },
  Progress: { slice: progressGrouped, slots: {} },
  RadioGroup: {
    slice: radioGroupGrouped,
    slots: {
      'Option.helperText': (o, k) => <RadioGroup overrides={o} aria-label="r"><RadioGroup.Option value="a" label="A" helperText={k} /></RadioGroup>,
      'Option.label': (o, k) => <RadioGroup overrides={o} aria-label="r"><RadioGroup.Option value="a" label={k} /></RadioGroup>,
      children: (o, k) => <RadioGroup overrides={o} aria-label="r">{k}</RadioGroup>,
      'options[].helperText': (o, k) => <RadioGroup overrides={o} aria-label="r" options={[{ value: 'a', label: 'A', helperText: k }]} />,
      'options[].label': (o, k) => <RadioGroup overrides={o} aria-label="r" options={[{ value: 'a', label: k }]} />,
    },
  },
  RangeCalendar: { slice: datePickerGrouped, slots: {} },
  RangeSlider: { slice: sliderGrouped, slots: {} },
  Rating: { slice: ratingGrouped, slots: { icon: (o, k) => <Rating overrides={o} aria-label="r" defaultValue={3} icon={k} /> } },
  ScrollArea: { slice: scrollAreaGrouped, slots: { children: (o, k) => <ScrollArea overrides={o} maxHeight="50px">{k}</ScrollArea> } },
  Select: {
    slice: selectGrouped,
    slots: { 'options[].label': { open: openListbox, min: 2, ui: (o, k) => <Select overrides={o} aria-label="s" options={[{ value: 'a', label: k }, { value: 'b', label: 'Beta' }]} defaultValue="a" /> } },
  },
  Separator: { slice: separatorGrouped, slots: {} },
  Sidebar: {
    slice: sidebarGrouped,
    slots: {
      'items[].icon': (o, k) => <Sidebar overrides={o} aria-label="nav" items={[{ id: 'a', label: 'A', icon: k }]} />,
      'items[].label': (o, k) => <Sidebar overrides={o} aria-label="nav" items={[{ id: 'a', label: k }]} />,
    },
  },
  Slider: { slice: sliderGrouped, slots: {} },
  Stepper: {
    slice: stepperGrouped,
    slots: {
      'steps[].content': (o, k) => <Stepper overrides={o} steps={[{ id: 'a', label: 'A', content: k }]} />,
      'steps[].label': (o, k) => <Stepper overrides={o} steps={[{ id: 'a', label: k, content: 'C' }]} />,
    },
  },
  SubmitButton: { slice: buttonGrouped, slots: buttonSlots(SubmitButton as typeof Button, submit) },
  Switch: { slice: toggleControlGrouped, slots: { label: (o, k) => <Switch overrides={o} label={k} /> } },
  TabPanel: panel,
  TabStrip: {
    slice: tabGrouped,
    omit: ['panel'],
    slots: {
      'Tab.children': { exempt: 'TabStrip takes no children' },
      'items[].icon': (o, k) => <TabStrip overrides={o} id="t" defaultActiveId="a" items={[{ id: 'a', label: 'A', icon: k }]} />,
      'items[].label': (o, k) => <TabStrip overrides={o} id="t" defaultActiveId="a" items={[{ id: 'a', label: k }]} />,
    },
  },
  'TabStrip.Panel': panel,
  Text: { slice: textGrouped, slots: { children: (o, k) => <Text overrides={o} as="span">{k}</Text> } },
  Textarea: { slice: inputGrouped, slots: { children: { exempt: 'the value is always set' } } },
  Toggle: { slice: toggleGrouped, slots: { children: (o, k) => <Toggle overrides={o}>{k}</Toggle> } },
  ToggleGroup: {
    slice: toggleGrouped,
    slots: {
      'options[].icon': (o, k) => <ToggleGroup overrides={o} aria-label="a" options={[{ value: 'a', label: 'A', icon: k }]} />,
      'options[].label': (o, k) => <ToggleGroup overrides={o} aria-label="a" options={[{ value: 'a', label: k }]} />,
    },
  },
  Toolbar: {
    slice: toolbarGrouped,
    slots: {
      'Center.children': (o, k) => <Toolbar overrides={o} aria-label="b"><Toolbar.Center>{k}</Toolbar.Center></Toolbar>,
      'Left.children': (o, k) => <Toolbar overrides={o} aria-label="b"><Toolbar.Left>{k}</Toolbar.Left></Toolbar>,
      'Right.children': (o, k) => <Toolbar overrides={o} aria-label="b"><Toolbar.Right>{k}</Toolbar.Right></Toolbar>,
      children: (o, k) => <Toolbar overrides={o} aria-label="b">{k}</Toolbar>,
    },
  },
  'Toolbar.Button': { slice: buttonGrouped, slots: buttonSlots(Toolbar.Button as unknown as typeof Button, (el) => <Toolbar aria-label="b">{el}</Toolbar>) },
  Tooltip: {
    slice: tooltipGrouped,
    slots: {
      children: { open: hover('button'), ui: (o, k) => <Tooltip overrides={o} content="tip" delayDuration={0}><button>Hov{k}</button></Tooltip> },
      content: { open: hover('button'), ui: (o, k) => <Tooltip overrides={o} content={k} delayDuration={0}><button>Hov</button></Tooltip> },
    },
  },
  Tree: { slice: treeGrouped, slots: { 'items[].label': (o, k) => <Tree overrides={o} aria-label="t" items={[{ id: 'a', label: k }]} /> } },
  Viewer: { slice: viewerGrouped, slots: { 'items[].caption': { open: () => settleOverlay(), ui: (o, k) => <Viewer overrides={o} isOpen items={[{ ...ITEMS[0], caption: k }, ITEMS[1]]} /> } } },
  ViewerContent: { slice: viewerGrouped, slots: { 'items[].caption': (o, k) => <ViewerContent overrides={o} onClose={() => {}} items={[{ ...ITEMS[0], caption: k }, ITEMS[1]]} /> } },
  VuMeter: { slice: vuMeterGrouped, slots: {} },
};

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

async function mount(ui: ReactElement, open?: Open) {
  render(<ThemeProvider initialParameters={{ separation: 'border' }}>{ui}</ThemeProvider>);
  await act(async () => {});
  if (open) await open();
  await act(async () => {});
}

describe('T99 instance scope: every node slot is listed', () => {
  it('the listed slots are the node props of the exported types', () => {
    const listed = Object.fromEntries(Object.entries(CASES).map(([name, c]) => [name, Object.keys(c.slots).sort()]));
    expect(listed).toEqual(nodeSlots());
  }, 120_000);
});

type Row = [string, string, Case, Slot];
const rows: Row[] = [];
for (const [name, c] of Object.entries(CASES)) {
  for (const [path, entry] of Object.entries(c.slots)) {
    if (typeof entry === 'function') rows.push([name, path, c, { ui: entry }]);
    else if (!('exempt' in entry)) rows.push([name, path, c, entry]);
  }
}

describe('T99 instance scope: content in a node slot reads the theme', () => {
  it.each(rows)('%s %s', async (_name, _path, c, slot) => {
    const slice = c.slice as AnySlice;
    const { patch, expected } = overrideOf(slice, c.omit);
    const kid = (
      <Probe slice={slice} overrides={{}} id="kid">
        <i data-testid="leaf" />
      </Probe>
    );
    await mount(<Probe slice={slice} overrides={{}} id="outer">{slot.ui(patch as Ov, kid)}</Probe>, slot.open);

    const leaves = screen.queryAllByTestId('leaf');
    expect(leaves.length, 'the content is not rendered').toBeGreaterThanOrEqual(slot.min ?? 1);
    const carried = [...document.body.querySelectorAll<HTMLElement>('*')].some(
      (el) => el.dataset.testid !== 'kid' && declaresAny(el, Object.keys(expected)) && Object.entries(expected).some(([n, v]) => el.style.getPropertyValue(n) === v),
    );
    expect(carried, 'the override is declared nowhere, so the law would hold vacuously').toBe(true);

    const theme = themeValues(slice);
    const names = Object.values(slice.groups).flatMap((g) => [...g.vars]);
    const want = Object.fromEntries(names.map((n) => [n, theme[n]]));
    for (const leaf of leaves) expect(effectiveVars(leaf, names, theme)).toEqual(want);
  });
});

describe('T99 instance scope: the exempt slots cannot hold content', () => {
  it('Input children: React refuses the void element', () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => render(<Input aria-label="n" {...{ children: <i data-testid="leaf" /> }} />)).toThrow(/void element/);
    quiet.mockRestore();
  });

  it('Breadcrumb children: a node that is not a Breadcrumb.Item never reaches the page', () => {
    render(<Breadcrumb><i data-testid="leaf" /><Breadcrumb.Item>A</Breadcrumb.Item></Breadcrumb>);
    expect(screen.getByText('A')).toBeInTheDocument();
    expect(screen.queryAllByTestId('leaf')).toHaveLength(0);
  });

  it('Textarea children: never reaches the page', () => {
    render(<Textarea aria-label="n" {...{ children: <i data-testid="leaf" /> }} />);
    expect(screen.queryAllByTestId('leaf')).toHaveLength(0);
    expect(screen.getByRole('textbox')).toHaveValue('');
  });
});
