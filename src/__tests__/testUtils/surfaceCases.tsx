// Issue #1289 (2c, surface mode): the case tables shared by the surface-mode laws and by the N4 baseline
// capture. This file imports only components and APIs that exist at 4c8120d (the commit the N4 fixture was
// captured on), never the new surface API, so the same tables work before and after the change.
//
// Every table is written from the contract (issue #1289: "Contract (step 0)", the owner rulings and
// "Contract amendment 1"), never from a component's source:
//  - CONTAINERS: Card, Block (`surface`, `container`), Accordion, AppShell header and sidebar, TabStrip,
//    DataTable frame (A2); Block `primary` and `transparent` are the non-containers (Q3).
//  - OVERLAYS: the 11 portaled overlays of the 2b list (A3), with Drawer's four positions.
//  - CONTROLS: the controls whose outline reads a border color (A7, as amended by the source audit).
import type { ReactElement, ReactNode } from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { vi, expect } from 'vitest';
import { Card } from '../../components/Card/Card';
import { Block } from '../../components/Layout/Block';
import { Accordion } from '../../components/Accordion/Accordion';
import { AppShell } from '../../components/AppShell/AppShell';
import { TabStrip } from '../../components/TabStrip/TabStrip';
import { DataTable, type Column } from '../../components/DataTable/DataTable';
import { Modal } from '../../components/Overlay/Modal';
import { Drawer } from '../../components/Overlay/Drawer';
import { Popup } from '../../components/Overlay/Popup';
import { AlertDialog } from '../../components/AlertDialog/AlertDialog';
import { HoverCard } from '../../components/HoverCard/HoverCard';
import { DropdownMenu } from '../../components/DropdownMenu/DropdownMenu';
import { ContextMenu } from '../../components/ContextMenu/ContextMenu';
import { Select } from '../../components/Form/Select';
import { Combobox } from '../../components/Form/Combobox';
import { ChartTooltip } from '../../components/Chart/ChartTooltip';
import { Input, Textarea, Checkbox, Switch } from '../../components/Form/FormComponents';
import { RadioGroup } from '../../components/Form/RadioGroup';
import { CheckboxGroup } from '../../components/Form/CheckboxGroup';
import { Slider } from '../../components/Form/Slider';
import { NumberField } from '../../components/NumberField/NumberField';
import { OTPField } from '../../components/OTPField/OTPField';
import { ToggleGroup } from '../../components/ToggleGroup/ToggleGroup';
import { DatePicker } from '../../components/DatePicker/DatePicker';
import { DateRangePicker } from '../../components/DatePicker/DateRangePicker';
import { TimeField } from '../../components/DatePicker/TimeField';
import { FileUpload } from '../../components/Form/FileUpload';
import { Stepper } from '../../components/Stepper/Stepper';
import { actAndSettle, settleOverlay } from './overlay';

if (typeof window !== 'undefined' && !window.ResizeObserver) {
  class ResizeObserverMock {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  window.ResizeObserver = ResizeObserverMock as unknown as typeof ResizeObserver;
  (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = ResizeObserverMock;
}

/** Wraps a rendered tree (a provider stack, nested Cards, ...). */
export type Wrap = (ui: ReactElement) => ReactElement;
export const identity: Wrap = (ui) => ui;

// ---- containers ---------------------------------------------------------------------------

export interface ContainerCase {
  name: string;
  /** Renders the container with `inner` in its content area; `contentSlot` says whether it has one. */
  ui: (inner?: ReactNode) => ReactElement;
  contentSlot: boolean;
  /** The element that must own the level: the container's own element, found inside `root`. */
  painter: (root: HTMLElement) => HTMLElement;
}

interface Row { id: number; name: string }
const COLUMNS: Column<Row>[] = [{ key: 'id', title: 'ID' }, { key: 'name', title: 'Name' }];

const firstDomain = (root: HTMLElement): HTMLElement => {
  const el = root.querySelector<HTMLElement>('[data-ai-domain]');
  if (!el) throw new Error('no element under the container carries data-ai-domain');
  return el;
};
const owner = (selector: string) => (root: HTMLElement): HTMLElement => {
  const el = root.querySelector<HTMLElement>(selector);
  if (!el) throw new Error(`no ${selector} under the container`);
  return el.closest<HTMLElement>('[data-ai-domain]') ?? firstDomain(el);
};

export const CONTAINERS: ContainerCase[] = [
  { name: 'Card', contentSlot: true, ui: (inner) => <Card><Card.Content>{inner ?? 'body'}</Card.Content></Card>, painter: firstDomain },
  { name: 'Block surface', contentSlot: true, ui: (inner) => <Block background="surface">{inner ?? 'body'}</Block>, painter: firstDomain },
  { name: 'Block container', contentSlot: true, ui: (inner) => <Block background="container">{inner ?? 'body'}</Block>, painter: firstDomain },
  {
    name: 'Accordion',
    contentSlot: true,
    ui: (inner) => <Accordion items={[{ value: 'a', title: 'Title A', content: inner ?? 'body' }]} defaultValue="a" />,
    painter: firstDomain,
  },
  {
    name: 'AppShell.Header',
    contentSlot: true,
    ui: (inner) => (
      <AppShell layout="sidebar-left">
        <AppShell.Header>{inner ?? 'header'}</AppShell.Header>
        <AppShell.Sidebar>side</AppShell.Sidebar>
        <AppShell.Main>main</AppShell.Main>
      </AppShell>
    ),
    painter: owner('header'),
  },
  {
    name: 'AppShell.Sidebar',
    contentSlot: true,
    ui: (inner) => (
      <AppShell layout="sidebar-left">
        <AppShell.Header>header</AppShell.Header>
        <AppShell.Sidebar>{inner ?? 'side'}</AppShell.Sidebar>
        <AppShell.Main>main</AppShell.Main>
      </AppShell>
    ),
    painter: owner('aside'),
  },
  {
    name: 'TabStrip',
    contentSlot: false,
    ui: () => <TabStrip id="surface-tabs" items={[{ id: 'one', label: 'One' }, { id: 'two', label: 'Two' }]} />,
    painter: firstDomain,
  },
  {
    name: 'DataTable',
    contentSlot: false,
    ui: () => <DataTable data={[{ id: 1, name: 'One' }]} columns={COLUMNS} defaultPageSize={10} rowKey={(r) => r.id} />,
    painter: firstDomain,
  },
];

/** `AppShell.Main`'s content stays at page level: the one place where a container's content is NOT stepped. */
export const appShellMain = (inner: ReactNode): ReactElement => (
  <AppShell layout="sidebar-left">
    <AppShell.Header>header</AppShell.Header>
    <AppShell.Sidebar>side</AppShell.Sidebar>
    <AppShell.Main>{inner}</AppShell.Main>
  </AppShell>
);

// ---- overlays -----------------------------------------------------------------------------

export interface OverlayCase {
  name: string;
  /** 'portal': found by its painted token outside the render container. 'tooltip': the lone `role="tooltip"` (ChartTooltip is not portaled, so it stays inside the render container). */
  scope: 'portal' | 'tooltip';
  /** True when arbitrary content (a nested Card) can be placed in it. */
  takesContent: boolean;
  /** True when the overlay paints a border today and so must carry `data-ai-edge` (the #1252 table, plus AlertDialog: step 2 ruling 3; only the Drawer panel has no edge). */
  hasBorder: boolean;
  /** Renders `wrap(<overlay trigger/>)`, opens it, and returns the render container. */
  open: (wrap: Wrap, inner?: ReactNode) => Promise<HTMLElement>;
}

const trigger = <button>Open</button>;
export const OVERLAY_MARK = 'OVERLAY-CONTENT';
const content = (inner?: ReactNode) => <div>{OVERLAY_MARK}{inner}</div>;

export const OVERLAYS: OverlayCase[] = [
  {
    name: 'Modal', scope: 'portal', takesContent: true, hasBorder: true,
    open: async (wrap, inner) => {
      const { container } = render(wrap(<Modal trigger={trigger}><Modal.Body>{content(inner)}</Modal.Body></Modal>));
      fireEvent.click(screen.getByText('Open'));
      await settleOverlay();
      return container;
    },
  },
  {
    name: 'AlertDialog', scope: 'portal', takesContent: true, hasBorder: true,
    open: async (wrap, inner) => {
      const { container } = render(wrap(<AlertDialog trigger={trigger} aria-label="Confirm"><AlertDialog.Body>{content(inner)}</AlertDialog.Body></AlertDialog>));
      fireEvent.click(screen.getByText('Open'));
      await settleOverlay();
      return container;
    },
  },
  ...(['top', 'right', 'bottom', 'left'] as const).map((position): OverlayCase => ({
    name: `Drawer (${position})`, scope: 'portal', takesContent: true, hasBorder: false,
    open: async (wrap, inner) => {
      const { container } = render(wrap(<Drawer title="Drawer title" position={position} trigger={trigger}>{content(inner)}</Drawer>));
      fireEvent.click(screen.getByText('Open'));
      await settleOverlay();
      return container;
    },
  })),
  {
    name: 'Popup', scope: 'portal', takesContent: true, hasBorder: true,
    open: async (wrap, inner) => {
      const { container } = render(wrap(<Popup trigger={trigger}>{content(inner)}</Popup>));
      fireEvent.click(screen.getByText('Open'));
      await settleOverlay();
      return container;
    },
  },
  {
    name: 'HoverCard', scope: 'portal', takesContent: true, hasBorder: true,
    open: async (wrap, inner) => {
      const { container } = render(wrap(<HoverCard content={content(inner)} openDelay={0} closeDelay={0}><a href="#profile">@jane</a></HoverCard>));
      fireEvent.mouseEnter(screen.getByText('@jane'));
      fireEvent.mouseMove(screen.getByText('@jane'));
      await waitFor(() => expect(screen.getByText(OVERLAY_MARK)).toBeInTheDocument());
      return container;
    },
  },
  {
    name: 'DropdownMenu popup', scope: 'portal', takesContent: false, hasBorder: true,
    open: async (wrap) => {
      const { container } = render(wrap(<DropdownMenu trigger={<button>Options</button>} items={[{ value: 'edit', label: 'Edit' }]} />));
      await actAndSettle(() => fireEvent.mouseDown(screen.getByText('Options')));
      await waitFor(() => expect(screen.getByRole('menuitem', { name: 'Edit' })).toBeInTheDocument());
      return container;
    },
  },
  {
    name: 'ContextMenu popup', scope: 'portal', takesContent: false, hasBorder: true,
    open: async (wrap) => {
      const { container } = render(wrap(<ContextMenu items={[{ value: 'copy', label: 'Copy' }]}><div>Target</div></ContextMenu>));
      await actAndSettle(() => fireEvent.contextMenu(screen.getByText('Target')));
      await waitFor(() => expect(screen.getByRole('menuitem', { name: 'Copy' })).toBeInTheDocument());
      return container;
    },
  },
  {
    name: 'DataTable columns menu popup', scope: 'portal', takesContent: false, hasBorder: true,
    open: async (wrap) => {
      const { container } = render(wrap(<DataTable data={[{ id: 1, name: 'One' }]} columns={COLUMNS} defaultPageSize={10} columnVisibility rowKey={(r) => r.id} />));
      await actAndSettle(() => fireEvent.mouseDown(screen.getByRole('button', { name: 'Columns' })));
      await waitFor(() => expect(screen.getByRole('menuitemcheckbox', { name: 'ID' })).toBeInTheDocument());
      return container;
    },
  },
  {
    name: 'Select popup', scope: 'portal', takesContent: false, hasBorder: true,
    open: async (wrap) => {
      const { container } = render(wrap(<Select value="a" onChange={vi.fn()} options={[{ label: 'A', value: 'a' }, { label: 'B', value: 'b' }]} aria-label="Pick" />));
      fireEvent.click(screen.getByRole('combobox'));
      await waitFor(() => expect(screen.getByRole('listbox')).toBeInTheDocument());
      return container;
    },
  },
  {
    name: 'Combobox popup', scope: 'portal', takesContent: false, hasBorder: true,
    open: async (wrap) => {
      const { container } = render(wrap(<Combobox options={[{ label: 'Admin', value: 'admin' }, { label: 'Editor', value: 'editor' }]} onChange={vi.fn()} aria-label="Role" />));
      fireEvent.change(screen.getByRole('combobox'), { target: { value: 'ed' } });
      await waitFor(() => expect(screen.getByText('Editor')).toBeInTheDocument());
      return container;
    },
  },
  {
    name: 'ChartTooltip', scope: 'tooltip', takesContent: false, hasBorder: true,
    open: async (wrap) => {
      const { container } = render(wrap(<ChartTooltip left={10} top={10} title="Jan" rows={[{ label: 'Revenue', value: '10' }]} />));
      return container;
    },
  },
];

// ---- controls -----------------------------------------------------------------------------

export interface ControlCase {
  name: string;
  ui: () => ReactElement;
}

export const CONTROLS: ControlCase[] = [
  { name: 'Input', ui: () => <Input aria-label="Name" /> },
  { name: 'Textarea', ui: () => <Textarea aria-label="Notes" /> },
  { name: 'Select', ui: () => <Select value="a" onChange={vi.fn()} options={[{ label: 'A', value: 'a' }, { label: 'B', value: 'b' }]} aria-label="Pick" /> },
  { name: 'Combobox', ui: () => <Combobox options={[{ label: 'Admin', value: 'admin' }]} onChange={vi.fn()} aria-label="Role" /> },
  { name: 'NumberField', ui: () => <NumberField aria-label="Count" defaultValue={1} /> },
  { name: 'OTPField', ui: () => <OTPField aria-label="Code" length={4} /> },
  { name: 'Checkbox', ui: () => <Checkbox label="Agree" /> },
  { name: 'Switch', ui: () => <Switch label="Enabled" /> },
  { name: 'RadioGroup', ui: () => <RadioGroup aria-label="Pick one" options={[{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }]} /> },
  { name: 'CheckboxGroup', ui: () => <CheckboxGroup aria-label="Pick" options={[{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }]} /> },
  { name: 'ToggleGroup', ui: () => <ToggleGroup aria-label="Align" options={[{ value: 'l', label: 'Left' }, { value: 'r', label: 'Right' }]} /> },
  { name: 'Slider', ui: () => <Slider aria-label="Volume" defaultValue={3} min={0} max={10} /> },
  // Added at step 4 (arbiter ruling 6 of #1289): contract A7 covers every control, so these four are wired too.
  // The calendar parts are the field group DatePicker and DateRangePicker share (`fieldGroupStyle`).
  { name: 'DatePicker', ui: () => <DatePicker aria-label="Meeting date" /> },
  { name: 'DateRangePicker', ui: () => <DateRangePicker aria-label="Stay" /> },
  { name: 'TimeField', ui: () => <TimeField aria-label="Start time" /> },
  { name: 'FileUpload', ui: () => <FileUpload aria-label="Attachments" /> },
  { name: 'Stepper', ui: () => <Stepper steps={[{ id: 'a', label: 'A', content: 'a' }, { id: 'b', label: 'B', content: 'b' }]} /> },
];
