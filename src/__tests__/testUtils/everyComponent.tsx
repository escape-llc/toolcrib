// Every component of the toolkit, with its variants and states, for the #1308 step 2c laws (L-important,
// L-read, L-noinherit). The list of component names it must cover is `ai-docs/component-manifest.json`
// (`toolkitStyles.law.test.tsx` checks that), so a new component cannot be left out silently.
// Overlays have an `open` step, so portalled content is in the document when a law reads it.
import { useEffect, type ReactElement } from 'react';
import { fireEvent, screen, waitFor, act } from '@testing-library/react';
import { vi, expect } from 'vitest';
import { CalendarDate, Time } from '@internationalized/date';
import { z } from 'zod';
import { actAndSettle, settleOverlay } from './overlay';
import { AccessibleIcon } from '../../components/Layout/AccessibleIcon';
import { Accordion } from '../../components/Accordion/Accordion';
import { Alert } from '../../components/Alert/Alert';
import { AlertDialog } from '../../components/AlertDialog/AlertDialog';
import { AppShell } from '../../components/AppShell/AppShell';
import { AspectRatio } from '../../components/Layout/AspectRatio';
import { Avatar } from '../../components/Avatar/Avatar';
import { Badge } from '../../components/Badge/Badge';
import { BarChart } from '../../components/Chart/BarChart';
import { Block } from '../../components/Layout/Block';
import { Breadcrumb } from '../../components/Breadcrumb/Breadcrumb';
import { Calendar } from '../../components/DatePicker/Calendar';
import { Card } from '../../components/Card/Card';
import { CardSimple } from '../../components/Card/CardSimple';
import { Carousel } from '../../components/Carousel/Carousel';
import { CheckboxGroup } from '../../components/Form/CheckboxGroup';
import { Collapsible } from '../../components/Collapsible/Collapsible';
import { Combobox } from '../../components/Form/Combobox';
import { CommandPalette } from '../../components/CommandPalette/CommandPalette';
import { Content } from '../../components/Layout/Content';
import { ContextMenu } from '../../components/ContextMenu/ContextMenu';
import { CopyButton } from '../../components/CopyButton/CopyButton';
import { DataTable, type Column } from '../../components/DataTable/DataTable';
import { DatePicker } from '../../components/DatePicker/DatePicker';
import { DateRangePicker } from '../../components/DatePicker/DateRangePicker';
import { DeferredContent } from '../../components/Layout/DeferredContent';
import { Drawer } from '../../components/Overlay/Drawer';
import { DropdownMenu } from '../../components/DropdownMenu/DropdownMenu';
import { EmptyState } from '../../components/EmptyState/EmptyState';
import { Fieldset } from '../../components/Fieldset/Fieldset';
import { FileUpload } from '../../components/Form/FileUpload';
import { Filmstrip } from '../../components/Filmstrip/Filmstrip';
import { Form } from '../../components/Form/FormContext';
import { Gallery } from '../../components/Gallery/Gallery';
import { Grid } from '../../components/Layout/Grid';
import { Heatmap } from '../../components/Chart/Heatmap';
import { HoverCard } from '../../components/HoverCard/HoverCard';
import { HStack, VStack } from '../../components/Layout/Stack';
import { Button, SubmitButton, Input, Textarea, Checkbox, Switch, FormField, FormError } from '../../components/Form/FormComponents';
import { Kbd } from '../../components/Kbd/Kbd';
import { Label } from '../../components/Form/Label';
import { LineChart } from '../../components/Chart/LineChart';
import { Link } from '../../components/Link/Link';
import { Listbox } from '../../components/Listbox/Listbox';
import { Meter } from '../../components/Meter/Meter';
import { Modal } from '../../components/Overlay/Modal';
import { NumberField } from '../../components/NumberField/NumberField';
import { OTPField } from '../../components/OTPField/OTPField';
import { Pagination } from '../../components/Pagination/Pagination';
import { PieChart } from '../../components/Chart/PieChart';
import { Popup } from '../../components/Overlay/Popup';
import { Progress } from '../../components/Progress/Progress';
import { RadioGroup } from '../../components/Form/RadioGroup';
import { RangeCalendar } from '../../components/DatePicker/RangeCalendar';
import { RangeSlider } from '../../components/Form/RangeSlider';
import { Rating } from '../../components/Rating/Rating';
import { ScaleLegend } from '../../components/Chart/ScaleLegend';
import { ScrollArea } from '../../components/ScrollArea/ScrollArea';
import { Select } from '../../components/Form/Select';
import { Separator } from '../../components/Separator/Separator';
import { Sidebar } from '../../components/Sidebar/Sidebar';
import { Skeleton } from '../../components/Skeleton/Skeleton';
import { Slider } from '../../components/Form/Slider';
import { Sparkline } from '../../components/Chart/Sparkline';
import { Spinner } from '../../components/Spinner/Spinner';
import { Splitter } from '../../components/Splitter/Splitter';
import { Stat } from '../../components/Stat/Stat';
import { Stepper } from '../../components/Stepper/Stepper';
import { TabStrip } from '../../components/TabStrip/TabStrip';
import { Text } from '../../components/Text/Text';
import { ThemeEditor } from '../../components/ThemeEditor/ThemeEditor';
import { TimeField } from '../../components/DatePicker/TimeField';
import { useToastActions } from '../../components/Toast/ToastContext';
import { Toggle, ToggleGroup } from '../../components/ToggleGroup/ToggleGroup';
import { Toolbar } from '../../components/Toolbar/Toolbar';
import { Tooltip, TooltipGroup } from '../../components/Tooltip/Tooltip';
import { Tree } from '../../components/Tree/Tree';
import { UIGroup } from '../../components/UIGroup/UIGroup';
import { Viewer } from '../../components/Viewer/Viewer';
import { ViewerContent } from '../../components/Viewer/ViewerContent';
import { VisuallyHidden } from '../../components/Layout/VisuallyHidden';
import { VuMeter } from '../../components/VuMeter/VuMeter';

if (typeof window !== 'undefined') {
  class ResizeObserverMock {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  class IntersectionObserverMock extends ResizeObserverMock {
    takeRecords() {
      return [];
    }
  }
  const g = globalThis as unknown as Record<string, unknown>;
  const w = window as unknown as Record<string, unknown>;
  // jsdom has no Web Animations API; Base UI's ScrollArea asks for it on a timer.
  const proto = window.Element.prototype as unknown as Record<string, unknown>;
  if (!proto.getAnimations) proto.getAnimations = () => [];
  if (!w.ResizeObserver) w.ResizeObserver = g.ResizeObserver = ResizeObserverMock;
  if (!w.IntersectionObserver) w.IntersectionObserver = g.IntersectionObserver = IntersectionObserverMock;
  if (!window.matchMedia) {
    window.matchMedia = ((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener() {},
      removeEventListener() {},
      addListener() {},
      removeListener() {},
      dispatchEvent: () => false,
    })) as unknown as typeof window.matchMedia;
  }
}

export interface Case {
  /** The component's name in the manifest (`Toast` is not listed there and is extra). */
  component: string;
  /** Variant or state. */
  variant: string;
  ui: () => ReactElement;
  /** Opens overlays, or puts an element into a state, after the render. Acts on the first instance. */
  open?: () => Promise<void>;
}

const SVG = 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="4" height="4"/%3E';
const OPTIONS = [
  { value: 'a', label: 'Alpha' },
  { value: 'b', label: 'Beta' },
];
const ITEMS = [
  { id: 'a', label: 'Alpha', content: 'A' },
  { id: 'b', label: 'Beta', content: 'B' },
  { id: 'c', label: 'Gamma', content: 'C', disabled: true },
];
const MENU = [
  { value: 'edit', label: 'Edit' },
  { value: 'sep', label: '', isSeparator: true },
  { value: 'gone', label: 'Gone', disabled: true },
];
interface Row {
  id: number;
  name: string;
}
const COLUMNS: Column<Row>[] = [
  { key: 'id', title: 'ID', sortable: true, resizable: true, pinned: 'left' },
  { key: 'name', title: 'Name', sortable: true, resizable: true },
];
const ROWS: Row[] = [
  { id: 1, name: 'One' },
  { id: 2, name: 'Two' },
  { id: 3, name: 'Three' },
];
const rowKey = (r: Row) => r.id;
const DATE = new CalendarDate(2026, 3, 15);
const RANGE = { start: new CalendarDate(2026, 3, 15), end: new CalendarDate(2026, 3, 18) };
const SERIES = [{ key: 's', label: 'Series', values: [1, 2, 3] }] as never;
const CATEGORIES = ['x', 'y', 'z'];

const first = (role: string, name?: string | RegExp) => screen.getAllByRole(role, name === undefined ? undefined : { name })[0];
const click = async (el: Element) => {
  await actAndSettle(() => fireEvent.click(el));
};
const mouseDown = async (el: Element) => {
  await actAndSettle(() => fireEvent.mouseDown(el));
};
const key = async (el: Element, k: string) => {
  await actAndSettle(() => fireEvent.keyDown(el, { key: k }));
};
const openText = (text: string) => async () => {
  await click(screen.getAllByText(text)[0]);
  await settleOverlay();
};

function Toasts() {
  const { addToast } = useToastActions();
  useEffect(() => {
    addToast({ id: 'a', type: 'success', title: 'Saved', message: 'Done', sticky: true, actions: [{ label: 'Undo', onClick: () => {} }] });
    addToast({ id: 'b', type: 'error', message: 'Working', sticky: true, loading: true });
  }, [addToast]);
  return <span>toasts</span>;
}

const BUTTON_VARIANTS = ['primary', 'secondary', 'outline', 'danger', 'ghost'] as const;
const SQUARE = ['top', 'bottom', 'left', 'right'] as const;

const many = (component: string, list: Array<[string, () => ReactElement, (() => Promise<void>)?]>): Case[] =>
  list.map(([variant, ui, open]) => ({ component, variant, ui, open }));

export const CASES: Case[] = [
  ...many('AccessibleIcon', [['default', () => <AccessibleIcon label="Star"><span>*</span></AccessibleIcon>]]),
  ...many('Accordion', [
    ['closed, open and disabled', () => <Accordion defaultValue="a" items={[{ value: 'a', title: 'Alpha', content: 'A' }, { value: 'b', title: 'Beta', content: 'B' }, { value: 'c', title: 'Gamma', content: 'C', disabled: true }]} />],
    ['multiple', () => <Accordion type="multiple" items={[{ value: 'a', title: 'Alpha', content: 'A' }]} />],
  ]),
  ...many('Alert', [
    ['dismissible with action', () => <Alert subtheme="info" onDismiss={vi.fn()} action={<Button size="sm">Act</Button>}><Alert.Title>T</Alert.Title><Alert.Description>D</Alert.Description></Alert>],
    ['outline', () => <Alert appearance="outline" subtheme="error">x</Alert>],
  ]),
  ...many('AlertDialog', [
    [
      'open',
      () => (
        <AlertDialog trigger={<button>Open dialog</button>} aria-label="Confirm">
          <AlertDialog.Header>H</AlertDialog.Header>
          <AlertDialog.Body>B</AlertDialog.Body>
          <AlertDialog.Footer>
            <AlertDialog.Actions>
              <AlertDialog.Cancel>Cancel</AlertDialog.Cancel>
              <AlertDialog.Action>Delete</AlertDialog.Action>
            </AlertDialog.Actions>
          </AlertDialog.Footer>
        </AlertDialog>
      ),
      openText('Open dialog'),
    ],
    ['closed with a Button trigger', () => <AlertDialog trigger={<Button>Open dialog</Button>} aria-label="Confirm">x</AlertDialog>],
  ]),
  ...many('AppShell', [['sidebar', () => <AppShell layout="sidebar-left"><AppShell.Header>H</AppShell.Header><AppShell.Sidebar>S</AppShell.Sidebar><AppShell.Main>M</AppShell.Main></AppShell>]]),
  ...many('AspectRatio', [['default', () => <AspectRatio ratio={2}><div>x</div></AspectRatio>]]),
  ...many('Avatar', [['fallback', () => <Avatar fallback="AB" />]]),
  ...many('Badge', [['solid', () => <Badge appearance="solid" subtheme="success">b</Badge>]]),
  ...many('BarChart', [['default', () => <BarChart categories={CATEGORIES} series={SERIES} width={300} height={200} title="Bars" />]]),
  ...many('Block', [
    ['bordered', () => <Block background="surface" border radius="lg">x</Block>],
    ['soft', () => <Block subtheme="info">x</Block>],
  ]),
  ...many('Breadcrumb', [
    ['links', () => <Breadcrumb><Breadcrumb.Item href="#a">A</Breadcrumb.Item><Breadcrumb.Item>B</Breadcrumb.Item></Breadcrumb>],
    [
      'collapsed, menu open',
      () => (
        <Breadcrumb overrides={{ maxItems: 3 } as never}>
          {['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'].map((n) => (
            <Breadcrumb.Item key={n} href={`#${n}`}>{n}</Breadcrumb.Item>
          ))}
        </Breadcrumb>
      ),
      async () => {
        const more = screen.queryAllByRole('button', { name: 'Show hidden breadcrumb items' })[0];
        if (more) await click(more);
      },
    ],
  ]),
  ...many('Button', [
    ...BUTTON_VARIANTS.map((v): [string, () => ReactElement] => [v, () => <Button variant={v}>Go</Button>]),
    ['disabled', () => <Button disabled>Go</Button>],
    ['aria-disabled', () => <Button aria-disabled>Go</Button>],
    ['subtheme with icons', () => <Button subtheme="error" size="lg" icon="*" trailingIcon="+">Go</Button>],
    ...SQUARE.map((s): [string, () => ReactElement] => [`squareCorners ${s}`, () => <Button squareCorners={s}>Go</Button>]),
    ['radius mode', () => <Button cornerRadiusMode="xl" size="sm">Go</Button>],
  ]),
  ...many('Calendar', [['selected', () => <Calendar aria-label="Cal" defaultValue={DATE} />]]),
  ...many('Card', [
    ['slots', () => <Card><Card.Header>H</Card.Header><Card.Content>C</Card.Content><Card.Footer><Card.Actions><Button>Go</Button></Card.Actions></Card.Footer></Card>],
    ['auto', () => <Card layout="auto"><Card.Content>C</Card.Content></Card>],
    ['squareCorners', () => <Card squareCorners="top"><Card.Content>C</Card.Content></Card>],
  ]),
  ...many('CardSimple', [['default', () => <CardSimple title="T" subtitle="S" footer="F" actions={<Button>Go</Button>}>x</CardSimple>]]),
  ...many('Carousel', [['default', () => <Carousel slides={[{ id: 'a', content: 'A' }, { id: 'b', content: 'B' }]} autoplay={{ delayMs: 100000 }} />]]),
  ...many('Checkbox', [
    ['unchecked', () => <Checkbox label="Agree" />],
    ['checked', () => <Checkbox label="Agree" defaultChecked />],
    ['disabled', () => <Checkbox label="Agree" disabled />],
    ['invalid', () => <Checkbox label="Agree" aria-invalid />],
  ]),
  ...many('CheckboxGroup', [
    ['selected', () => <CheckboxGroup aria-label="Pick" options={OPTIONS} defaultValue={['a']} />],
    ['disabled and invalid', () => <CheckboxGroup aria-label="Pick" options={OPTIONS} disabled aria-invalid direction="horizontal" />],
  ]),
  ...many('Collapsible', [
    ['closed', () => <Collapsible trigger="Toggle me">x</Collapsible>],
    ['open', () => <Collapsible trigger="Toggle me" defaultOpen>x</Collapsible>],
    ['disabled', () => <Collapsible trigger="Toggle me" disabled>x</Collapsible>],
  ]),
  ...many('Combobox', [
    ['closed', () => <Combobox options={OPTIONS} onChange={vi.fn()} aria-label="Pick" />],
    ['invalid and disabled', () => <Combobox options={OPTIONS} aria-label="Pick" disabled aria-invalid />],
    [
      'open with highlight',
      () => <Combobox options={OPTIONS} aria-label="Pick" />,
      async () => {
        const input = first('combobox');
        await actAndSettle(() => fireEvent.change(input, { target: { value: 'a' } }));
        await key(input, 'ArrowDown');
      },
    ],
    ['multiple with chips', () => <Combobox multiple options={OPTIONS} defaultValue={['a', 'b']} aria-label="Pick" />],
  ]),
  ...many('CommandPalette', [
    [
      'open',
      () => <CommandPalette isOpen items={[{ value: 'a', label: 'Alpha', group: 'G', shortcut: 'A' }, { value: 'b', label: 'Beta' }]} />,
      async () => {
        await settleOverlay();
        await key(document.querySelector('[role="dialog"] input')!, 'ArrowDown');
      },
    ],
  ]),
  ...many('Content',[['default', () => <Content><div>x</div><Content.Grow>y</Content.Grow></Content>]]),
  ...many('ContextMenu', [
    [
      'open with highlight',
      () => <ContextMenu items={MENU}><div>Target</div></ContextMenu>,
      async () => {
        await actAndSettle(() => fireEvent.contextMenu(screen.getAllByText('Target')[0]));
        await waitFor(() => expect(first('menuitem', 'Edit')).toBeInTheDocument());
        await key(first('menu'), 'ArrowDown');
      },
    ],
  ]),
  ...many('CopyButton', [
    ['text', () => <CopyButton value="v" />],
    ['icon only', () => <CopyButton value="v" iconOnly aria-label="Copy value" />],
  ]),
  ...many('DataTable', [
    [
      'toolbar, selection, pagination',
      () => (
        <DataTable
          data={ROWS}
          columns={COLUMNS}
          rowKey={rowKey}
          defaultPageSize={2}
          pageSizeOptions={[2, 5]}
          pagination
          quickFilter
          defaultQuickFilterValue="o"
          densitySelector
          csvExport
          columnVisibility
          selectable
          defaultSelectedKeys={['1']}
          renderBulkActions={() => <Button size="sm">Bulk</Button>}
          rowCommands={[{ id: 'go', label: 'Go', icon: '*' }] as never}
          defaultSortBy={[{ key: 'name', direction: 'asc' }] as never}
          onRowClick={vi.fn()}
        />
      ),
    ],
    ['editing', () => <DataTable data={ROWS} columns={COLUMNS} rowKey={rowKey} editable editSchema={z.object({ id: z.number(), name: z.string() })} defaultEditingKeys={['1']} defaultPageSize={5} />],
    ['single selection, empty', () => <DataTable data={[] as Row[]} columns={COLUMNS} rowKey={rowKey} selectable selectionMode="single" emptyState={<Button>Load</Button>} />],
    [
      'columns menu open',
      () => <DataTable data={ROWS} columns={COLUMNS} rowKey={rowKey} columnVisibility />,
      async () => {
        await mouseDown(first('button', 'Columns'));
      },
    ],
  ]),
  ...many('DatePicker', [
    ['closed', () => <DatePicker aria-label="Day" defaultValue={DATE} />],
    ['disabled', () => <DatePicker aria-label="Day" isDisabled />],
    ['invalid, squared', () => <DatePicker aria-label="Day" aria-invalid squareCorners="left" />],
    ['open', () => <DatePicker aria-label="Day" defaultValue={DATE} />, async () => click(screen.getAllByLabelText('Open calendar')[0])],
  ]),
  ...many('DateRangePicker', [
    ['closed', () => <DateRangePicker aria-label="Stay" />],
    ['open', () => <DateRangePicker aria-label="Stay" defaultValue={RANGE} />, async () => click(screen.getAllByLabelText('Open calendar')[0])],
  ]),
  ...many('DeferredContent', [['default', () => <DeferredContent estimatedHeight={20}>x</DeferredContent>]]),
  ...many('Drawer', [
    ...(['top', 'right', 'bottom', 'left'] as const).map((p): [string, () => ReactElement, () => Promise<void>] => [
      `open ${p}`,
      () => <Drawer title="T" position={p} trigger={<button>Open drawer</button>}><Button>In drawer</Button></Drawer>,
      openText('Open drawer'),
    ]),
    ['closed with a Button trigger', () => <Drawer title="T" trigger={<Button>Open drawer</Button>}>x</Drawer>],
  ]),
  ...many('DropdownMenu', [
    [
      'open with highlight, plain trigger',
      () => <DropdownMenu trigger={<button>Options</button>} items={MENU} />,
      async () => {
        await mouseDown(screen.getAllByText('Options')[0]);
        await waitFor(() => expect(first('menuitem', 'Edit')).toBeInTheDocument());
        await key(first('menu'), 'ArrowDown');
      },
    ],
    ['closed, Button trigger', () => <DropdownMenu trigger={<Button>Options</Button>} items={MENU} />],
    ['open, Button trigger', () => <DropdownMenu trigger={<Button>Options</Button>} items={MENU} />, async () => mouseDown(screen.getAllByText('Options')[0])],
  ]),
  ...many('EmptyState', [['default', () => <EmptyState><EmptyState.Icon>*</EmptyState.Icon><EmptyState.Title>T</EmptyState.Title><EmptyState.Description>D</EmptyState.Description><EmptyState.Action><Button>Go</Button></EmptyState.Action></EmptyState>]]),
  ...many('Fieldset', [['default', () => <Fieldset legend="L"><Input aria-label="n" /></Fieldset>]]),
  ...many('FileUpload', [
    ['empty', () => <FileUpload aria-label="Files" />],
    ['disabled, invalid, squared', () => <FileUpload aria-label="Files" disabled aria-invalid squareCorners="top" />],
    [
      'with a file',
      () => <FileUpload aria-label="Files" multiple />,
      async () => {
        const input = document.querySelector('input[type="file"]')!;
        await actAndSettle(() => fireEvent.change(input, { target: { files: [new File(['x'], 'a.txt', { type: 'text/plain' })] } }));
      },
    ],
  ]),
  ...many('Filmstrip', [['active and disabled', () => <Filmstrip items={ITEMS} defaultActiveId="a" aria-label="Strip" />]]),
  ...many('Form', [['fields and submit', () => <Form schema={z.object({ n: z.string() })} initialValues={{ n: '' }} onSubmit={vi.fn()}><FormField name="n" label="N" helperText="h"><Input /></FormField><SubmitButton>Send</SubmitButton></Form>]]),
  ...many('FormError', [
    [
      'shown',
      () => <Form schema={z.object({ n: z.string().min(3, 'Too short') })} initialValues={{ n: '' }} onSubmit={vi.fn()}><Input name="n" aria-label="n" /><FormError name="n" /><SubmitButton>Send</SubmitButton></Form>,
      async () => {
        await click(first('button', 'Send'));
      },
    ],
  ]),
  ...many('FormField', [['with Select', () => <Form schema={z.object({ n: z.string() })} initialValues={{ n: 'a' }} onSubmit={vi.fn()}><FormField name="n" label="N"><Select options={OPTIONS} /></FormField></Form>]]),
  ...many('Gallery', [['default', () => <Gallery items={[{ id: 'a', thumbnailSrc: SVG, fullSrc: SVG, alt: 'a', caption: 'A' }]} />]]),
  ...many('Grid', [['default', () => <Grid columns={2}><div>x</div></Grid>]]),
  ...many('Heatmap', [['default', () => <Heatmap columns={['a']} rows={['r']} values={[[1]]} width={100} height={100} title="H" />]]),
  ...many('HoverCard', [
    [
      'open',
      () => <HoverCard content={<Button>In card</Button>} openDelay={0} closeDelay={0}><a href="#p">@jane</a></HoverCard>,
      async () => {
        fireEvent.mouseEnter(screen.getAllByText('@jane')[0]);
        fireEvent.mouseMove(screen.getAllByText('@jane')[0]);
        await waitFor(() => expect(screen.getAllByText('In card')[0]).toBeInTheDocument());
      },
    ],
  ]),
  ...many('HStack', [['default', () => <HStack><Button>A</Button><Button>B</Button></HStack>]]),
  ...many('Input', [
    ['default', () => <Input aria-label="n" />],
    ['invalid and disabled', () => <Input aria-label="n" aria-invalid disabled />],
    ['password with sections', () => <Input aria-label="n" type="password" leadingSection="@" trailingSection=".com" clearable defaultValue="x" />],
    ['squared', () => <Input aria-label="n" squareCorners="left" size="lg" />],
  ]),
  ...many('Kbd', [['keys', () => <Kbd keys={['Ctrl', 'K']} />]]),
  ...many('Label', [['default', () => <Label>L</Label>]]),
  ...many('LineChart', [['area', () => <LineChart categories={CATEGORIES} series={SERIES} variant="area" width={300} height={200} title="Line" />]]),
  ...many('Link', [['default', () => <Link href="#x">link</Link>]]),
  ...many('Listbox', [['active and selected', () => <Listbox id="lb" aria-label="L" options={OPTIONS} activeIndex={0} selectedValues={['b']} onSelect={vi.fn()} />]]),
  ...many('Meter', [['default', () => <Meter aria-label="m" value={40} label="M" showValue />]]),
  ...many('Modal', [
    [
      'open',
      () => <Modal trigger={<button>Open modal</button>} aria-label="M"><Modal.Header>H</Modal.Header><Modal.Body>B</Modal.Body><Modal.Footer><Button>Ok</Button></Modal.Footer></Modal>,
      openText('Open modal'),
    ],
    ['closed with a Button trigger', () => <Modal trigger={<Button>Open modal</Button>} aria-label="M">x</Modal>],
  ]),
  ...many('NumberField', [
    ['default', () => <NumberField aria-label="n" defaultValue={1} />],
    ['disabled, invalid, squared', () => <NumberField aria-label="n" isDisabled aria-invalid squareCorners="right" />],
  ]),
  ...many('OTPField', [['default', () => <OTPField aria-label="code" length={4} defaultValue="12" />]]),
  ...many('Pagination', [['middle page', () => <Pagination totalItems={100} pageSize={10} defaultPage={5} />]]),
  ...many('PieChart', [['donut', () => <PieChart data={[{ label: 'a', value: 1 }, { label: 'b', value: 2 }] as never} innerRadius={10} width={200} height={200} title="Pie" />]]),
  ...many('Popup', [
    ['closed, plain trigger', () => <Popup trigger={<button>Open popup</button>}>x</Popup>],
    ['open, plain trigger', () => <Popup trigger={<button>Open popup</button>}><Button>In popup</Button></Popup>, openText('Open popup')],
    ['open top-end, plain trigger', () => <Popup trigger={<button>Open popup</button>} placement="top-end">x</Popup>, openText('Open popup')],
    ['open, plain trigger with its own radius', () => <Popup trigger={<button style={{ borderRadius: '2px 4px' }}>Open popup</button>}>x</Popup>, openText('Open popup')],
    ['closed, Button trigger', () => <Popup trigger={<Button>Open popup</Button>}>x</Popup>],
    ['open, Button trigger', () => <Popup trigger={<Button>Open popup</Button>}>x</Popup>, openText('Open popup')],
    ['closed anchor', () => <Popup anchor={<div>anchor</div>}>x</Popup>],
    ['open anchor', () => <Popup isOpen anchor={<div>anchor</div>}>x</Popup>, async () => settleOverlay()],
  ]),
  ...many('Progress', [['default', () => <Progress aria-label="p" value={40} />]]),
  ...many('RadioGroup', [
    ['selected', () => <RadioGroup aria-label="r" options={OPTIONS} defaultValue="a" />],
    ['disabled and invalid', () => <RadioGroup aria-label="r" options={OPTIONS} disabled aria-invalid direction="horizontal" />],
  ]),
  ...many('RangeCalendar', [['selected', () => <RangeCalendar aria-label="Cal" defaultValue={RANGE} />]]),
  ...many('RangeSlider', [
    ['horizontal', () => <RangeSlider aria-label="s" defaultValue={[2, 8]} min={0} max={10} />],
    ['vertical, disabled', () => <RangeSlider aria-label="s" defaultValue={[2, 8]} min={0} max={10} orientation="vertical" disabled />],
  ]),
  ...many('Rating', [
    ['rated', () => <Rating aria-label="r" defaultValue={3} />],
    ['read only', () => <Rating aria-label="r" value={3} readOnly />],
  ]),
  ...many('ScaleLegend', [['default', () => <ScaleLegend min={0} max={1} />]]),
  ...many('ScrollArea', [['both', () => <ScrollArea orientation="both" maxHeight="50px" type="always"><div>x</div></ScrollArea>]]),
  ...many('Select', [
    ['closed', () => <Select aria-label="s" options={OPTIONS} value="a" onChange={vi.fn()} />],
    ['disabled, invalid, squared', () => <Select aria-label="s" options={OPTIONS} disabled aria-invalid squareCorners="bottom" />],
    [
      'open with highlight',
      () => <Select aria-label="s" options={OPTIONS} defaultValue="a" />,
      async () => {
        await click(first('combobox'));
        await waitFor(() => expect(first('listbox')).toBeInTheDocument());
        await key(first('listbox'), 'ArrowDown');
      },
    ],
  ]),
  ...many('Separator', [['default', () => <Separator />]]),
  ...many('Sidebar', [
    ['expanded', () => <Sidebar aria-label="nav" activeId="a" items={[{ id: 'a', label: 'A', icon: '*' }, { id: 'b', label: 'B', href: '#b' }, { id: 'c', label: 'C', disabled: true }]} />],
    ['collapsed', () => <Sidebar aria-label="nav" defaultCollapsed items={[{ id: 'a', label: 'A', icon: '*' }]} />],
  ]),
  ...many('Skeleton', [['circle', () => <Skeleton shape="circle" />]]),
  ...many('Slider', [
    ['default', () => <Slider aria-label="v" defaultValue={3} />],
    ['vertical, disabled, invalid', () => <Slider aria-label="v" defaultValue={3} orientation="vertical" disabled aria-invalid />],
  ]),
  ...many('Sparkline', [['default', () => <Sparkline values={[1, 3, 2]} title="s" />]]),
  ...many('Spinner', [['default', () => <Spinner size="lg" />]]),
  ...many('Splitter', [
    ['horizontal with Panels', () => <Splitter><Splitter.Panel><div>a</div></Splitter.Panel><Splitter.Panel><div>b</div></Splitter.Panel></Splitter>],
    ['vertical with plain children', () => <Splitter orientation="vertical"><div>a</div><div>b</div></Splitter>],
  ]),
  ...many('Stat', [['delta', () => <Stat label="l" value={10} delta={1} />]]),
  ...many('Stepper', [
    ['first step', () => <Stepper steps={ITEMS} />],
    ['last step', () => <Stepper steps={ITEMS} defaultActiveIndex={1} />],
  ]),
  ...many('SubmitButton', [['in a form', () => <Form schema={z.object({})} initialValues={{}} onSubmit={vi.fn()}><SubmitButton variant="outline">Send</SubmitButton></Form>]]),
  ...many('Switch', [
    ['off', () => <Switch label="s" />],
    ['on', () => <Switch label="s" defaultChecked />],
    ['disabled and invalid', () => <Switch label="s" disabled aria-invalid />],
  ]),
  ...many('TabStrip', [
    ['active and disabled', () => <TabStrip id="t" defaultActiveId="a" items={[{ id: 'a', label: 'A', icon: '*' }, { id: 'b', label: 'B' }, { id: 'c', label: 'C', disabled: true }]} />],
    ['legacy Tab and Panel', () => <div><TabStrip.Tab id="a" active>A</TabStrip.Tab><TabStrip.Tab id="b">B</TabStrip.Tab><TabStrip.Panel groupId="g" value="a">x</TabStrip.Panel></div>],
    [
      'overflowing, with scroll arrows',
      () => <TabStrip id="o" items={[{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }]} />,
      async () => {
        const list = document.querySelector('[role="tablist"]') as HTMLElement;
        for (const el of [list, list.parentElement as HTMLElement]) {
          Object.defineProperties(el, {
            scrollWidth: { configurable: true, value: 500 },
            clientWidth: { configurable: true, value: 100 },
            scrollLeft: { configurable: true, value: 50, writable: true },
          });
          await actAndSettle(() => fireEvent.scroll(el));
        }
      },
    ],
  ]),
  ...many('Text', [['mono', () => <Text mono>t</Text>]]),
  ...many('Textarea', [
    ['default', () => <Textarea aria-label="n" />],
    ['autosize with count, invalid', () => <Textarea aria-label="n" autosize showCount maxLength={10} aria-invalid />],
  ]),
  ...many('ThemeEditor', [['default', () => <ThemeEditor themeManagement />]]),
  ...many('TimeField', [
    ['default', () => <TimeField aria-label="t" defaultValue={new Time(9, 30)} />],
    ['disabled, invalid, squared', () => <TimeField aria-label="t" isDisabled aria-invalid squareCorners="left" />],
  ]),
  ...many('Toast', [['two toasts', () => <Toasts />, async () => { await waitFor(() => expect(screen.getAllByText('Saved')[0]).toBeInTheDocument()); }]]),
  ...many('Toggle', [
    ['off', () => <Toggle>B</Toggle>],
    ['pressed', () => <Toggle defaultPressed>B</Toggle>],
    ['disabled', () => <Toggle disabled>B</Toggle>],
  ]),
  ...many('ToggleGroup', [
    ['single', () => <ToggleGroup aria-label="a" options={OPTIONS} defaultValue="a" />],
    ['multiple, disabled, squared', () => <ToggleGroup type="multiple" aria-label="a" options={OPTIONS} disabled squareCorners="bottom" />],
  ]),
  ...many('Toolbar', [['horizontal', () => <Toolbar aria-label="bar"><Toolbar.Left><Toolbar.Button>A</Toolbar.Button></Toolbar.Left><Toolbar.Center><Toggle>B</Toggle></Toolbar.Center><Toolbar.Separator /><Toolbar.Right><Button variant="ghost">C</Button></Toolbar.Right></Toolbar>]]),
  ...many('Tooltip', [
    ['closed, Button', () => <Tooltip content="tip"><Button>Hover</Button></Tooltip>],
    [
      'open',
      () => <Tooltip content="tip" delayDuration={0}><Button>Hover</Button></Tooltip>,
      async () => {
        await actAndSettle(() => {
          fireEvent.mouseEnter(screen.getAllByText('Hover')[0]);
          fireEvent.mouseMove(screen.getAllByText('Hover')[0]);
        });
      },
    ],
  ]),
  ...many('TooltipGroup', [['two', () => <TooltipGroup><Tooltip content="a"><Button>A</Button></Tooltip><Tooltip content="b"><Button>B</Button></Tooltip></TooltipGroup>]]),
  ...many('Tree', [['expanded and selected', () => <Tree aria-label="tree" defaultExpandedIds={['a']} defaultSelectedId="b" items={[{ id: 'a', label: 'A', children: [{ id: 'b', label: 'B' }] }, { id: 'c', label: 'C', disabled: true }]} />]]),
  ...many('UIGroup', [
    ['horizontal', () => <UIGroup><Button>A</Button><Input aria-label="n" /><Select aria-label="s" options={OPTIONS} /><Button>B</Button></UIGroup>],
    ['vertical, plain children', () => <UIGroup orientation="vertical" borderRadius="12px"><button>A</button><button>B</button></UIGroup>],
  ]),
  ...many('Viewer', [['open', () => <Viewer isOpen onOpenChange={vi.fn()} items={[{ id: 'a', src: SVG, alt: 'a' }, { id: 'b', src: SVG, alt: 'b' }]} />, async () => settleOverlay()]]),
  ...many('ViewerContent', [['inline', () => <ViewerContent onClose={vi.fn()} items={[{ id: 'a', src: SVG, alt: 'a', caption: 'c' }, { id: 'b', src: SVG, alt: 'b' }]} />]]),
  ...many('VisuallyHidden', [['default', () => <VisuallyHidden>x</VisuallyHidden>]]),
  ...many('VStack', [['default', () => <VStack><div>x</div></VStack>]]),
  ...many('VuMeter', [['live', () => <VuMeter label="v" level={0.5} holdPeak scale led />]]),
];

/** Component names in the order they first appear. */
export const CASE_COMPONENTS = [...new Set(CASES.map((c) => c.component))];

/** Runs a case's `open` step and lets effects settle. */
export async function openCase(c: Case): Promise<void> {
  await act(async () => {});
  if (c.open) await c.open();
  await act(async () => {});
}
