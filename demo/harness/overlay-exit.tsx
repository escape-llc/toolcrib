// e2e harness for the #1308 step 3 laws L-exit and L-exit-shape, served by the dev server and driven by
// e2e/overlay-exit.spec.ts. `?case=` picks one overlay; `&at=bottom` puts its trigger at the bottom of the
// viewport, so a popup that opens downwards flips. Surface separation is on and every overlay that accepts
// `overrides.subtheme` has one, so the portal chain carries attributes and variables that could be lost.
import type { ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { CalendarDate } from '@internationalized/date';
import {
  AlertDialog,
  Button,
  Combobox,
  ContextMenu,
  DatePicker,
  Drawer,
  DropdownMenu,
  HoverCard,
  Link,
  Modal,
  Popup,
  Select,
  ToolcribProvider,
  Tooltip,
  useToastActions,
} from '#toolcrib';

const OPTIONS = [
  { value: 'a', label: 'Alpha' },
  { value: 'b', label: 'Bravo' },
  { value: 'c', label: 'Charlie' },
];
const ITEMS = [
  { value: 'edit', label: 'Edit' },
  { value: 'copy', label: 'Copy' },
  { value: 'drop', label: 'Delete' },
];
const SUB = { subtheme: 'info' } as const;

const marker = <span data-exit-marker="">Overlay content</span>;

const FireToast = () => {
  const { addToast } = useToastActions();
  return <Button onClick={() => addToast({ type: 'info', message: 'Exit toast', sticky: true })}>Open</Button>;
};

const CASES: Record<string, () => ReactNode> = {
  modal: () => (
    <Modal trigger={<Button>Open</Button>} aria-label="Exit modal" overrides={SUB}>
      <Modal.Body>{marker}</Modal.Body>
    </Modal>
  ),
  alertdialog: () => (
    <AlertDialog trigger={<Button>Open</Button>} aria-label="Exit alert" overrides={SUB}>
      <AlertDialog.Body>{marker}</AlertDialog.Body>
      <AlertDialog.Footer>
        <AlertDialog.Actions>
          <AlertDialog.Cancel>Cancel</AlertDialog.Cancel>
        </AlertDialog.Actions>
      </AlertDialog.Footer>
    </AlertDialog>
  ),
  drawer: () => (
    <Drawer title="Exit drawer" trigger={<Button>Open</Button>}>
      {marker}
    </Drawer>
  ),
  popup: () => (
    <Popup trigger={<Button>Open</Button>} overrides={SUB}>
      <div style={{ height: 120, width: 220 }}>{marker}</div>
    </Popup>
  ),
  hovercard: () => (
    <HoverCard content={marker} openDelay={0} closeDelay={0} overrides={SUB}>
      <Link href="#card">Open</Link>
    </HoverCard>
  ),
  tooltip: () => (
    <Tooltip content={marker} delayDuration={0} overrides={SUB}>
      <Button>Open</Button>
    </Tooltip>
  ),
  dropdown: () => <DropdownMenu trigger={<Button>Open</Button>} items={ITEMS} overrides={SUB} />,
  contextmenu: () => (
    <ContextMenu items={ITEMS} overrides={SUB}>
      <div style={{ padding: '2.5rem' }}>Open</div>
    </ContextMenu>
  ),
  select: () => <Select aria-label="Exit select" options={OPTIONS} defaultValue="a" overrides={SUB} />,
  combobox: () => <Combobox aria-label="Exit combobox" options={OPTIONS} />,
  datepicker: () => <DatePicker aria-label="Exit day" defaultValue={new CalendarDate(2026, 3, 15)} />,
  toast: () => <FireToast />,
};

const params = new URLSearchParams(window.location.search);
const name = params.get('case') ?? '';
// The query string is only compared, never used as a key, so it cannot reach a prototype member.
const make = Object.entries(CASES).find(([key]) => key === name)?.[1];
if (!make) throw new Error(`overlay-exit harness: unknown case "${name}"`);
const bottom = params.get('at') === 'bottom';

createRoot(document.getElementById('root')!).render(
  <ToolcribProvider theme={{ initialParameters: { separation: 'surface' } }}>
    <div style={bottom ? { position: 'fixed', left: 200, bottom: 8, width: 280 } : { position: 'absolute', left: 200, top: 200, width: 280 }}>
      {make()}
    </div>
  </ToolcribProvider>,
);
