// Raw elements and literal styles are the point of this fixture: they stand for app code.
/* eslint-disable toolcrib-internal/prefer-toolcrib-component, toolcrib-internal/no-literal-style-values */
// e2e harness for law L-preserve (#1308 step 2c), served by the dev server at
// /demo/harness/preserve.html and never linked from the demo. e2e/l-preserve.spec.ts
// compares computed styles here with a baseline captured before step 2c.
//
// - `?part=group`: every control as the first, middle and last member of a UIGroup.
// - `?part=panes`: every control at both ends of horizontal and vertical Splitter panes.
// - `?part=alone`: every control with a ring or hover paint, the elements that had
//   `all: unset`, and triggers/anchors with one to four value radii.
//
// The wrapper sets non-default inherited text properties, so that an element which
// stops inheriting them is seen (#1308 amendment A1).
import React from 'react';
import ReactDOM from 'react-dom/client';
import { CalendarDate, Time } from '@internationalized/date';
import {
  Accordion,
  Breadcrumb,
  Button,
  Calendar,
  Carousel,
  Checkbox,
  CheckboxGroup,
  Collapsible,
  Combobox,
  CopyButton,
  DataTable,
  DatePicker,
  DateRangePicker,
  DropdownMenu,
  FileUpload,
  Filmstrip,
  Gallery,
  Input,
  Link,
  Listbox,
  NumberField,
  OTPField,
  Pagination,
  Popup,
  RadioGroup,
  RangeSlider,
  Rating,
  Select,
  Sidebar,
  Slider,
  Splitter,
  Stepper,
  Switch,
  TabStrip,
  Textarea,
  TimeField,
  Toggle,
  ToggleGroup,
  ToolcribProvider,
  Tree,
  UIGroup,
  ViewerContent,
  type Column,
} from '#toolcrib';

const OPTIONS = [
  { value: 'a', label: 'Alpha' },
  { value: 'b', label: 'Beta' },
];
const STEPS = [
  { id: 'a', label: 'One', content: 'A' },
  { id: 'b', label: 'Two', content: 'B' },
];
const SVG = 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="40" height="40"%3E%3Crect width="40" height="40" fill="teal"/%3E%3C/svg%3E';
const DATE = new CalendarDate(2026, 3, 15);
const noop = () => {};

/** One entry per control that can be a group member or a pane's content. */
const CONTROLS: Array<[string, () => React.ReactElement]> = [
  ['button', () => <Button>Go</Button>],
  ['button-outline', () => <Button variant="outline">Go</Button>],
  ['button-ghost', () => <Button variant="ghost">Go</Button>],
  ['button-disabled', () => <Button disabled>Go</Button>],
  ['plain-button', () => <button type="button">Plain</button>],
  ['plain-div', () => <div>Plain</div>],
  ['input', () => <Input aria-label="Name" defaultValue="x" />],
  ['textarea', () => <Textarea aria-label="Notes" rows={1} />],
  ['select', () => <Select aria-label="Pick" options={OPTIONS} value="a" onChange={noop} />],
  ['combobox', () => <Combobox aria-label="Find" options={OPTIONS} />],
  ['number', () => <NumberField aria-label="Count" defaultValue={1} />],
  ['otp', () => <OTPField aria-label="Code" length={2} />],
  ['checkbox', () => <Checkbox label="Agree" />],
  ['switch', () => <Switch label="On" />],
  ['radio', () => <RadioGroup aria-label="Radio" options={OPTIONS} defaultValue="a" />],
  ['checkbox-group', () => <CheckboxGroup aria-label="Boxes" options={OPTIONS} />],
  ['date', () => <DatePicker aria-label="Day" defaultValue={DATE} />],
  ['date-range', () => <DateRangePicker aria-label="Stay" defaultValue={{ start: DATE, end: new CalendarDate(2026, 3, 18) }} />],
  ['time', () => <TimeField aria-label="Time" defaultValue={new Time(9, 30)} />],
  ['file', () => <FileUpload aria-label="Files" />],
  ['toggle', () => <Toggle>B</Toggle>],
  ['toggle-group', () => <ToggleGroup aria-label="Align" options={OPTIONS} defaultValue="a" />],
  ['copy', () => <CopyButton value="v" />],
  ['popup', () => <Popup trigger={<Button>Popup</Button>}>x</Popup>],
  ['popup-plain', () => <Popup trigger={<button type="button">Popup</button>}>x</Popup>],
  ['menu', () => <DropdownMenu trigger={<Button>Menu</Button>} items={OPTIONS} />],
  ['collapsible', () => <Collapsible trigger="More">x</Collapsible>],
];

interface Row {
  id: number;
  name: string;
}
const COLUMNS: Column<Row>[] = [
  { key: 'id', title: 'ID', sortable: true, resizable: true },
  { key: 'name', title: 'Name', sortable: true },
];
const RADII = ['2px', '3px 6px', '3px 6px 9px', '3px 6px 9px 12px'];

const ALONE: Array<[string, () => React.ReactElement]> = [
  ...CONTROLS.filter(([name]) => name !== 'plain-div'),
  ['accordion', () => <Accordion defaultValue="a" items={[{ value: 'a', title: 'Alpha', content: 'A' }, { value: 'b', title: 'Beta', content: 'B' }]} />],
  [
    'breadcrumb',
    () => (
      // Narrow, so the middle crumbs collapse behind the ellipsis button.
      <div style={{ width: 80 }}>
        <Breadcrumb>
          {['Alphabetical-section', 'Bravery-department', 'Charlemagne-archive', 'Deltaworks-division', 'Echolocation-unit'].map((n) => (
            <Breadcrumb.Item key={n} href={`#${n}`}>{n}</Breadcrumb.Item>
          ))}
        </Breadcrumb>
      </div>
    ),
  ],
  ['calendar', () => <Calendar aria-label="Calendar" defaultValue={DATE} />],
  ['sidebar', () => <Sidebar aria-label="Side" activeId="a" items={[{ id: 'a', label: 'A', icon: '*' }, { id: 'b', label: 'B', href: '#b' }]} />],
  ['stepper', () => <Stepper steps={STEPS} />],
  ['rating', () => <Rating aria-label="Rating" defaultValue={2} />],
  ['viewer', () => <ViewerContent onClose={noop} items={[{ id: 'a', src: SVG, alt: 'a' }, { id: 'b', src: SVG, alt: 'b' }]} />],
  [
    'table',
    () => (
      <DataTable
        data={[{ id: 1, name: 'One' }, { id: 2, name: 'Two' }]}
        columns={COLUMNS}
        rowKey={(r) => r.id}
        defaultPageSize={5}
        pagination
        selectable
        quickFilter
        columnVisibility
        densitySelector
        csvExport
        rowCommands={[{ id: 'edit', label: 'Edit' }]}
      />
    ),
  ],
  ['table-single', () => <DataTable data={[{ id: 1, name: 'One' }]} columns={COLUMNS} rowKey={(r) => r.id} defaultPageSize={5} selectable selectionMode="single" />],
  ['tabs', () => <TabStrip id="lp" defaultActiveId="a" items={[{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }, { id: 'c', label: 'C', disabled: true }]} />],
  ['legacy-tab', () => <div><TabStrip.Tab id="a" active>A</TabStrip.Tab><TabStrip.Tab id="b">B</TabStrip.Tab></div>],
  ['filmstrip', () => <Filmstrip aria-label="Strip" defaultActiveId="a" items={[{ id: 'a', content: 'A' }, { id: 'b', content: 'B' }]} />],
  ['gallery', () => <Gallery items={[{ id: 'a', thumbnailSrc: SVG, fullSrc: SVG, alt: 'a' }]} />],
  ['carousel', () => <Carousel slides={[{ id: 'a', content: 'A' }, { id: 'b', content: 'B' }]} />],
  ['pagination', () => <Pagination totalItems={50} pageSize={10} defaultPage={2} />],
  ['link', () => <Link href="#x">link</Link>],
  ['listbox', () => <Listbox id="lp-list" aria-label="List" options={OPTIONS} activeIndex={0} />],
  ['slider', () => <Slider aria-label="Volume" defaultValue={3} />],
  ['range', () => <RangeSlider aria-label="Range" defaultValue={[2, 8]} min={0} max={10} />],
  ['tree', () => <Tree aria-label="Tree" defaultExpandedIds={['a']} defaultSelectedId="b" items={[{ id: 'a', label: 'A', children: [{ id: 'b', label: 'B' }] }]} />],
  // One to four value radii on the app's own trigger and anchor, outside any group or pane.
  ...RADII.map((radius, i): [string, () => React.ReactElement] => [
    `radius-${i + 1}-trigger`,
    () => <Popup trigger={<button type="button" style={{ borderRadius: radius }}>Radius</button>}>x</Popup>,
  ]),
  ...RADII.map((radius, i): [string, () => React.ReactElement] => [
    `radius-${i + 1}-anchor`,
    () => <Popup anchor={<div className="lp-anchor" style={{ borderRadius: radius }}>Anchor</div>}>x</Popup>,
  ]),
];

const cell: React.CSSProperties = { margin: '8px 16px', width: 720 };
const pane: React.CSSProperties = { ...cell, height: 140 };

interface Cell {
  name: string;
  style: React.CSSProperties;
  render: () => React.ReactNode;
}

const PARTS: Record<string, Cell[]> = {
  group: [
    ...CONTROLS.map(([name, ui]) => ({
      name: `group ${name}`,
      style: cell,
      render: () => (
        <UIGroup>
          {ui()}
          {ui()}
          {ui()}
        </UIGroup>
      ),
    })),
    ...CONTROLS.slice(0, 8).map(([name, ui]) => ({
      name: `group-vertical ${name}`,
      style: cell,
      render: () => (
        <UIGroup orientation="vertical" borderRadius="10px">
          {ui()}
          {ui()}
          {ui()}
        </UIGroup>
      ),
    })),
  ],
  panes: CONTROLS.flatMap(([name, ui]) =>
    (['horizontal', 'vertical'] as const).map((orientation) => ({
      name: `panes-${orientation} ${name}`,
      style: pane,
      render: () => (
        <Splitter orientation={orientation}>
          <Splitter.Panel>{ui()}</Splitter.Panel>
          <Splitter.Panel>{ui()}</Splitter.Panel>
        </Splitter>
      ),
    }))
  ),
  alone: ALONE.map(([name, ui]) => ({ name: `alone ${name}`, style: cell, render: ui })),
};
const CELLS = PARTS[new URLSearchParams(window.location.search).get('part') ?? 'alone'];

declare global {
  interface Window {
    lpCells?: string[];
    lpShow?: (name: string) => void;
  }
}

/**
 * One cell at a time, remounted on every `lpShow`: the spec samples each element on a fresh tree, so that no
 * open popup, pressed state or scroll position carries from one element to the next.
 */
const Stage = () => {
  const [shown, setShown] = React.useState({ name: '', mount: 0 });
  React.useEffect(() => {
    window.lpShow = (name) => setShown((s) => ({ name, mount: s.mount + 1 }));
    window.lpCells = CELLS.map((c) => c.name);
  }, []);
  const current = CELLS.find((c) => c.name === shown.name);
  return current ? (
    <div key={shown.mount} data-lp={current.name} style={current.style}>
      {current.render()}
    </div>
  ) : null;
};

ReactDOM.createRoot(document.getElementById('root')!).render(
  <ToolcribProvider>
    <main
      style={{
        padding: 24,
        font: 'italic 500 14px/1.9 serif',
        letterSpacing: '1px',
        wordSpacing: '3px',
        textTransform: 'uppercase',
        textIndent: '2px',
        textShadow: '1px 1px 0 rgb(200, 200, 200)',
        whiteSpace: 'nowrap',
        color: 'rgb(20, 90, 50)',
      }}
    >
      <Stage />
    </main>
  </ToolcribProvider>
);
