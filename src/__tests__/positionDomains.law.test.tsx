/**
 * #1303 amendment 3, laws T78 and T79: position domains stop when content is no longer in that position.
 *
 * Contract (owner accepted, issue #1303): meaning domains (subtheme, surface mode, contrast) say what content is,
 * so they follow it into popups and modals. Position domains (Splitter layout, `UIGroup`) say where something
 * sits, so they stop when content is no longer in that position.
 *  - T78: content a toolkit component renders in an overlay (through a portal) starts with no Splitter position and
 *    no `UIGroup` position, whatever surrounds the component that opened it. The trigger keeps both. Meaning
 *    domains still reach the overlay content.
 *  - T79: a `Card` takes the position corners that apply to it and passes neither position domain to anything
 *    inside it, whatever its `layout`. `Content` still passes both through.
 *
 * Oracles. (1) Differential: what an overlay (or a Card's content) looks like inside a position domain must equal
 * what it looks like with no domain at all, compared as the corner radii of every rendered element. (2) Geometry:
 * the corners a position squares are the ones facing the neighbour. Nothing here reads a context.
 *
 * Overlay components, enumerated from the public exports (`src/index.ts`): Modal, AlertDialog, Drawer (four
 * positions), Popup (`trigger` and `anchor`), HoverCard, Tooltip, DropdownMenu, ContextMenu, Toast, Select,
 * Combobox, DatePicker, DateRangePicker, CommandPalette, Viewer, and the DataTable column menu.
 * Not covered directly: Breadcrumb's collapsed-items menu (a DropdownMenu that only appears after a layout
 * measurement jsdom cannot make), ThemeEditor's popups, selects and tooltips and the DataTable page-size select
 * (compositions of the components above). ChartTooltip is not portaled, so T78 does not apply to it.
 */
import type { ReactElement, ReactNode } from 'react';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, cleanup, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { Splitter } from '../components/Splitter/Splitter';
import { UIGroup } from '../components/UIGroup/UIGroup';
import { Card } from '../components/Card/Card';
import { CardSimple } from '../components/Card/CardSimple';
import { Content } from '../components/Layout/Content';
import { Button, Input, Textarea, Checkbox, Switch } from '../components/Form/FormComponents';
import { NumberField } from '../components/NumberField/NumberField';
import { Select } from '../components/Form/Select';
import { Combobox } from '../components/Form/Combobox';
import { ToggleGroup } from '../components/ToggleGroup/ToggleGroup';
import { DatePicker } from '../components/DatePicker/DatePicker';
import { DateRangePicker } from '../components/DatePicker/DateRangePicker';
import { TimeField } from '../components/DatePicker/TimeField';
import { FileUpload } from '../components/Form/FileUpload';
import { Modal } from '../components/Overlay/Modal';
import { Popup } from '../components/Overlay/Popup';
import { Drawer } from '../components/Overlay/Drawer';
import { AlertDialog } from '../components/AlertDialog/AlertDialog';
import { HoverCard } from '../components/HoverCard/HoverCard';
import { Tooltip } from '../components/Tooltip/Tooltip';
import { DropdownMenu } from '../components/DropdownMenu/DropdownMenu';
import { ContextMenu } from '../components/ContextMenu/ContextMenu';
import { CommandPalette } from '../components/CommandPalette/CommandPalette';
import { Viewer } from '../components/Viewer/Viewer';
import { ToastProvider, useToast } from '../components/Toast/ToastContext';
import { ToastContainer } from '../components/Toast/Toast';
import { StyleDomainProvider } from '../theme/StyleDomainContext';
import { type SubthemeName } from '../theme/subtheme';
import { OVERLAYS, OVERLAY_MARK, type Wrap } from './testUtils/surfaceCases';
import { region, levelAt } from './testUtils/surfaceMode';
import { actAndSettle, settleOverlay } from './testUtils/overlay';
import { readValue } from './testUtils/ruleReads';

afterEach(() => cleanup());

// ---- observation ------------------------------------------------------------------------------

type Corner = 'TL' | 'TR' | 'BL' | 'BR';
const CORNERS: [Corner, 'borderTopLeftRadius' | 'borderTopRightRadius' | 'borderBottomLeftRadius' | 'borderBottomRightRadius'][] = [
  ['TL', 'borderTopLeftRadius'],
  ['TR', 'borderTopRightRadius'],
  ['BL', 'borderBottomLeftRadius'],
  ['BR', 'borderBottomRightRadius'],
];

/** Every radius declaration on the element, as one comparable line. */
const radii = (el: HTMLElement): string =>
  [el.style.borderRadius, ...CORNERS.map(([, p]) => el.style[p])].join(' | ');

/** The corners rendered square. */
const squared = (el: HTMLElement): Corner[] =>
  CORNERS.filter(([, p]) => readValue(el.style[p]) === '0px').map(([c]) => c);

const describeEl = (el: HTMLElement): string => {
  const own = Array.from(el.childNodes)
    .filter((n) => n.nodeType === Node.TEXT_NODE)
    .map((n) => n.textContent)
    .join('')
    .trim();
  const role = el.getAttribute('role');
  const label = el.getAttribute('aria-label');
  return `${el.tagName.toLowerCase()}${role ? `[role=${role}]` : ''}${label ? `[${label}]` : ''}${own ? ` "${own}"` : ''}`;
};

interface Seen { name: string; radii: string }
const see = (els: Iterable<Element>): Seen[] =>
  Array.from(els)
    .filter((el) => !['STYLE', 'SCRIPT'].includes(el.tagName))
    .map((el) => ({ name: describeEl(el as HTMLElement), radii: radii(el as HTMLElement) }));

/** Everything rendered outside the render container: the portaled overlay. */
const portaled = (container: HTMLElement): Seen[] =>
  see(Array.from(document.body.querySelectorAll('*')).filter((el) => !container.contains(el)));

function differences(want: Seen[], got: Seen[]): string[] {
  if (want.length !== got.length) return [`${got.length} elements rendered, ${want.length} with no domain`];
  return want.flatMap((w, i) =>
    w.radii === got[i].radii ? [] : [`${got[i].name}: radii "${got[i].radii}", with no domain "${w.radii}"`],
  );
}

// ---- position domains -------------------------------------------------------------------------

interface Domain { name: string; wrap: Wrap; squares: Corner[] }

const none: Domain = { name: 'no domain', wrap: (ui) => ui, squares: [] };

const inSplitter = (orientation: 'horizontal' | 'vertical', slot: 'first' | 'second'): Wrap => (ui) => (
  <Splitter id="position-law" orientation={orientation}>
    {slot === 'first' ? ui : <div>other</div>}
    {slot === 'second' ? ui : <div>other</div>}
  </Splitter>
);

type Position = 'first' | 'middle' | 'last';
const inGroup = (orientation: 'horizontal' | 'vertical', position: Position): Wrap => (ui) => {
  const before = position === 'first' ? null : <Button key="before">before</Button>;
  const after = position === 'last' ? null : <Button key="after">after</Button>;
  return (
    <UIGroup orientation={orientation}>
      {before}
      {ui}
      {after}
    </UIGroup>
  );
};

const ALL: Corner[] = ['TL', 'TR', 'BL', 'BR'];
/** A position squares the corners that face its neighbour. */
const POSITIONS: Domain[] = [
  { name: 'Splitter horizontal first', wrap: inSplitter('horizontal', 'first'), squares: ['TR', 'BR'] },
  { name: 'Splitter horizontal second', wrap: inSplitter('horizontal', 'second'), squares: ['TL', 'BL'] },
  { name: 'Splitter vertical first', wrap: inSplitter('vertical', 'first'), squares: ['BL', 'BR'] },
  { name: 'Splitter vertical second', wrap: inSplitter('vertical', 'second'), squares: ['TL', 'TR'] },
  { name: 'UIGroup horizontal first', wrap: inGroup('horizontal', 'first'), squares: ['TR', 'BR'] },
  { name: 'UIGroup horizontal middle', wrap: inGroup('horizontal', 'middle'), squares: ALL },
  { name: 'UIGroup horizontal last', wrap: inGroup('horizontal', 'last'), squares: ['TL', 'BL'] },
  { name: 'UIGroup vertical first', wrap: inGroup('vertical', 'first'), squares: ['BL', 'BR'] },
  { name: 'UIGroup vertical middle', wrap: inGroup('vertical', 'middle'), squares: ALL },
  { name: 'UIGroup vertical last', wrap: inGroup('vertical', 'last'), squares: ['TL', 'TR'] },
];
const BOTH: Domain = {
  name: 'UIGroup middle inside a Splitter panel',
  wrap: (ui) => inSplitter('vertical', 'first')(<div>{inGroup('horizontal', 'middle')(ui)}</div>),
  squares: ALL,
};
const DOMAINS = [...POSITIONS, BOTH];

// ---- what is placed inside --------------------------------------------------------------------

const OPTIONS = [{ label: 'A', value: 'a' }, { label: 'B', value: 'b' }];

/** One of every toolkit component that can take a position's shape. */
const probes = (
  <div data-probes>
    <Button>probe button</Button>
    <Input aria-label="probe input" />
    <Textarea aria-label="probe textarea" />
    <Card><Card.Content>probe card</Card.Content></Card>
    <Card layout="auto"><Card.Content layout="auto">probe auto card</Card.Content></Card>
    <Content>probe content</Content>
    <NumberField aria-label="probe number" defaultValue={1} />
    <Select value="a" onChange={vi.fn()} options={OPTIONS} aria-label="probe select" />
    <Combobox options={OPTIONS} onChange={vi.fn()} aria-label="probe combobox" />
    <ToggleGroup aria-label="probe toggles" options={OPTIONS} />
    <Checkbox label="probe checkbox" />
    <Switch label="probe switch" />
    <DatePicker aria-label="probe date" />
    <TimeField aria-label="probe time" />
    <FileUpload aria-label="probe files" />
  </div>
);
/** Non-interactive probes, for places (menu items, captions) where a control would be nonsense. */
const labelProbes = (
  <span data-probes>
    <Card><Card.Content>probe card</Card.Content></Card>
    <Content>probe content</Content>
  </span>
);

// ---- overlays ---------------------------------------------------------------------------------

interface Overlay {
  name: string;
  open: (wrap: Wrap) => Promise<HTMLElement>;
  /** Narrows the comparison, where the portal also holds nodes that come and go on a timer (the toast announcer). */
  seen?: (container: HTMLElement) => Seen[];
}

const opener = <button>Open</button>;

const ToastOpener = () => {
  const { addToast } = useToast();
  return (
    <button
      onClick={() =>
        addToast({ id: 'law', type: 'info', title: 'Title', message: OVERLAY_MARK, sticky: true, actions: [{ label: 'Retry', onClick: () => {} }] })
      }
    >
      Open
    </button>
  );
};

const mounted = async (ui: ReactElement): Promise<HTMLElement> => {
  const { container } = render(ui);
  await settleOverlay();
  return container;
};

const OVERLAY_CASES: Overlay[] = [
  // The shared table (surface-mode laws): every portaled entry, with the probes as content where it takes content.
  ...OVERLAYS.filter((o) => o.scope === 'portal').map((o): Overlay => ({ name: o.name, open: (wrap) => o.open(wrap, probes) })),
  {
    name: 'Modal with every slot',
    open: async (wrap) => {
      const { container } = render(wrap(
        <Modal trigger={opener}>
          <Modal.Header>{labelProbes}<Modal.CloseButton /></Modal.Header>
          <Modal.Body>body</Modal.Body>
          <Modal.Footer><Modal.Actions>{probes}</Modal.Actions></Modal.Footer>
        </Modal>,
      ));
      await actAndSettle(() => fireEvent.click(screen.getByText('Open')));
      return container;
    },
  },
  {
    name: 'Popup anchored',
    open: async (wrap) => {
      const { container } = render(wrap(
        <Popup anchor={<div><Popup.Trigger><button>Open</button></Popup.Trigger></div>}>{probes}</Popup>,
      ));
      await actAndSettle(() => fireEvent.click(screen.getByText('Open')));
      return container;
    },
  },
  {
    name: 'Tooltip',
    open: async (wrap) => {
      const { container } = render(wrap(<Tooltip content={probes} delayDuration={0}><button>Open</button></Tooltip>));
      fireEvent.mouseEnter(screen.getByText('Open'));
      fireEvent.mouseMove(screen.getByText('Open'));
      await waitFor(() => expect(screen.getByText('probe button')).toBeInTheDocument());
      await settleOverlay();
      return container;
    },
  },
  {
    name: 'Toast',
    seen: () => see(screen.getByRole('region').querySelectorAll('*')),
    open:async (wrap) => {
      const { container } = render(wrap(<ToastProvider><ToastOpener /><ToastContainer /></ToastProvider>));
      await actAndSettle(() => fireEvent.click(screen.getByText('Open')));
      await waitFor(() => expect(screen.getByText(OVERLAY_MARK)).toBeInTheDocument());
      return container;
    },
  },
  {
    name: 'DatePicker popup',
    open: async (wrap) => {
      const { container } = render(wrap(<DatePicker aria-label="Meeting date" />));
      await actAndSettle(() => fireEvent.click(screen.getByLabelText('Open calendar')));
      return container;
    },
  },
  {
    name: 'DateRangePicker popup',
    open: async (wrap) => {
      const { container } = render(wrap(<DateRangePicker aria-label="Stay" />));
      await actAndSettle(() => fireEvent.click(screen.getByLabelText('Open calendar')));
      return container;
    },
  },
  {
    name: 'CommandPalette',
    open: (wrap) => mounted(wrap(<CommandPalette isOpen onOpenChange={() => {}} items={[{ value: 'a', label: labelProbes }]} />)),
  },
  {
    name: 'Viewer',
    open: (wrap) => mounted(wrap(<Viewer isOpen onOpenChange={() => {}} items={[{ id: '1', src: 'a.png', alt: 'a', caption: labelProbes }]} />)),
  },
  {
    name: 'DropdownMenu with rich labels',
    open: async (wrap) => {
      const { container } = render(wrap(<DropdownMenu trigger={opener} items={[{ value: 'a', label: labelProbes }]} />));
      await actAndSettle(() => fireEvent.mouseDown(screen.getByText('Open')));
      await waitFor(() => expect(screen.getByRole('menuitem')).toBeInTheDocument());
      return container;
    },
  },
  {
    name: 'ContextMenu with rich labels',
    open: async (wrap) => {
      const { container } = render(wrap(<ContextMenu items={[{ value: 'a', label: labelProbes }]}><div>Target</div></ContextMenu>));
      await actAndSettle(() => fireEvent.contextMenu(screen.getByText('Target')));
      await waitFor(() => expect(screen.getByRole('menuitem')).toBeInTheDocument());
      return container;
    },
  },
];

// ---- controls on the oracle -------------------------------------------------------------------

describe('T78/T79 controls: each domain really does shape what sits in it', () => {
  it.each(DOMAINS.map((d) => [d.name, d] as const))('%s squares a component placed there', (_name, d) => {
    const { container } = render(d.wrap(d.name.startsWith('Splitter') ? <Content data-testid="subject">x</Content> : <Button data-testid="subject">x</Button>));
    expect(squared(container.querySelector<HTMLElement>('[data-testid="subject"]')!)).toEqual(d.squares);
  });
});

// ---- T78 --------------------------------------------------------------------------------------

describe('T78: overlay content starts with no Splitter or UIGroup position', () => {
  it('the overlay list is complete', () => {
    const names = OVERLAY_CASES.map((o) => o.name);
    for (const n of ['Modal', 'AlertDialog', 'Drawer (top)', 'Drawer (right)', 'Drawer (bottom)', 'Drawer (left)', 'Popup', 'Popup anchored', 'HoverCard', 'Tooltip', 'Toast', 'DropdownMenu popup', 'ContextMenu popup', 'Select popup', 'Combobox popup', 'DatePicker popup', 'DateRangePicker popup', 'CommandPalette', 'Viewer', 'DataTable columns menu popup']) {
      expect(names).toContain(n);
    }
  });

  describe.each(OVERLAY_CASES.map((o) => [o.name, o] as const))('%s', (_name, o) => {
    it.each(DOMAINS.map((d) => [d.name, d] as const))('opened from %s looks as it does with no domain', async (_d, d) => {
      const seen = o.seen ?? portaled;
      const want = seen(await o.open(none.wrap));
      expect(want.length, 'something is rendered in the overlay').toBeGreaterThan(0);
      cleanup();
      const got = seen(await o.open(d.wrap));
      const failures = differences(want, got);
      expect(failures, failures.join('\n')).toEqual([]);
    });
  });
});

describe('T78 positive side: the trigger keeps its position', () => {
  const trigger = <Button data-testid="trigger">Open</Button>;
  const TRIGGERS: [string, ReactElement][] = [
    ['Modal', <Modal trigger={trigger}><Modal.Body>body</Modal.Body></Modal>],
    ['AlertDialog', <AlertDialog trigger={trigger}><AlertDialog.Body>body</AlertDialog.Body></AlertDialog>],
    ['Drawer', <Drawer trigger={trigger}>body</Drawer>],
    ['Popup', <Popup trigger={trigger}>body</Popup>],
    ['HoverCard', <HoverCard content="body">{trigger}</HoverCard>],
    ['Tooltip', <Tooltip content="body">{trigger}</Tooltip>],
    ['DropdownMenu', <DropdownMenu trigger={trigger} items={[{ value: 'a', label: 'A' }]} />],
    ['ContextMenu', <ContextMenu items={[{ value: 'a', label: 'A' }]}>{trigger}</ContextMenu>],
  ];
  const shape = (ui: ReactElement, d: Domain): string => {
    render(d.wrap(ui));
    const found = radii(screen.getByTestId('trigger'));
    cleanup();
    return found;
  };

  it.each(TRIGGERS)('%s: a Button trigger is shaped exactly as a bare Button in the same position', (_name, ui) => {
    const failures = DOMAINS.flatMap((d) => {
      const want = shape(trigger, d);
      const got = shape(ui, d);
      return got === want ? [] : [`${d.name}: "${got}", a bare Button has "${want}"`];
    });
    expect(failures, failures.join('\n')).toEqual([]);
  });

  // A consumer's own trigger: it forwards props and ref to its root, and the toolkit components inside it read their
  // position from where they sit, not from anything the overlay hands to the trigger element. So the overlay's
  // position reset must not cover the trigger. The injected `squareCorners` is dropped: a div has no such attribute.
  // The root is a <button>, which the toolkit assumes a component trigger renders; `Root="div"` is for the anchor,
  // which is not itself the thing clicked.
  const OwnTrigger = ({ squareCorners: _injected, Root = 'button', children, ...props }: { squareCorners?: unknown; Root?: 'button' | 'div'; children?: ReactNode }) => (
    <Root {...props}>
      <Input data-testid="own-input" aria-label="own input" readOnly />
      <Content data-testid="own-content">content</Content>
      <Card data-testid="own-card" layout="auto">card</Card>
      {children}
    </Root>
  );
  const own = <OwnTrigger />;
  const OWN_TRIGGERS: [string, ReactElement][] = [
    ['Modal', <Modal trigger={own}><Modal.Body>body</Modal.Body></Modal>],
    ['AlertDialog', <AlertDialog trigger={own}><AlertDialog.Body>body</AlertDialog.Body></AlertDialog>],
    ['Drawer', <Drawer trigger={own}>body</Drawer>],
    ['Popup', <Popup trigger={own}>body</Popup>],
    ['Popup anchor', <Popup anchor={<OwnTrigger Root="div"><Popup.Trigger><button>anchor open</button></Popup.Trigger></OwnTrigger>}>body</Popup>],
    ['Popup.Trigger in an anchor', <Popup anchor={<div><Popup.Trigger>{own}</Popup.Trigger></div>}>body</Popup>],
    ['HoverCard', <HoverCard content="body">{own}</HoverCard>],
    ['Tooltip', <Tooltip content="body">{own}</Tooltip>],
    ['DropdownMenu', <DropdownMenu trigger={own} items={[{ value: 'a', label: 'A' }]} />],
    ['ContextMenu', <ContextMenu items={[{ value: 'a', label: 'A' }]}>{own}</ContextMenu>],
  ];
  const ownShapes = (ui: ReactElement, d: Domain): string[] => {
    render(d.wrap(ui));
    const found = ['own-input', 'own-content', 'own-card'].map((id) => `${id}: ${radii(screen.getByTestId(id))}`);
    cleanup();
    return found;
  };

  it('control: every domain shapes something inside a consumer\'s own trigger', () => {
    const plain = ownShapes(own, none).join();
    for (const d of DOMAINS) expect(ownShapes(own, d).join(), d.name).not.toBe(plain);
  });

  it.each(OWN_TRIGGERS)('%s: what a consumer\'s own trigger holds is shaped as it is without the overlay', (_name, ui) => {
    const failures = DOMAINS.flatMap((d) => {
      const want = ownShapes(own, d);
      const got = ownShapes(ui, d);
      return got.flatMap((g, i) => (g === want[i] ? [] : [`${d.name}: "${g}", without the overlay "${want[i]}"`]));
    });
    expect(failures, failures.join('\n')).toEqual([]);
  });

  const FIELDS: [string, ReactElement, () => HTMLElement][] = [
    ['Select', <Select value="a" onChange={vi.fn()} options={OPTIONS} aria-label="Pick" />, () => screen.getByRole('combobox')],
    ['Combobox', <Combobox options={OPTIONS} onChange={vi.fn()} aria-label="Role" />, () => screen.getByRole('combobox').closest<HTMLElement>('div')!],
    ['DatePicker', <DatePicker aria-label="Meeting date" />, () => screen.getByRole('group', { name: 'Meeting date' })],
    ['DateRangePicker', <DateRangePicker aria-label="Stay" />, () => screen.getByRole('group', { name: 'Stay' })],
  ];
  it.each(FIELDS)('%s: the field that opens the popup is still squared by its UIGroup position', (_name, ui, find) => {
    const failures = POSITIONS.filter((d) => d.name.startsWith('UIGroup')).flatMap((d) => {
      render(d.wrap(ui));
      const got = squared(find());
      cleanup();
      return got.join() === d.squares.join() ? [] : [`${d.name}: squared [${got.join()}], want [${d.squares.join()}]`];
    });
    expect(failures, failures.join('\n')).toEqual([]);
  });
});

// #1307, owner's ruling (plan section 7, ruling 2): the subtheme rule at a portal is `fresh`, so an overlay starts
// neutral and the trigger's style domain does not reach it. Surface mode still does (`restart`).
describe('T78 positive side: surface mode reaches overlay content opened from a position domain; a subtheme does not (fresh)', () => {
  const SUBTHEMES: SubthemeName[] = ['error', 'success', 'warning', 'info'];
  const CONTENT = OVERLAYS.filter((o) => o.takesContent);
  const button = () => screen.getByText('meaning').closest('button')!.getAttribute('style');

  it.each(CONTENT.map((o) => [o.name, o] as const))('%s: no subtheme reaches a Button inside (the overlay starts neutral)', async (_name, o) => {
    const plain = (() => {
      render(<Button>meaning</Button>);
      const s = button();
      cleanup();
      return s;
    })();
    for (const subtheme of SUBTHEMES) {
      render(<StyleDomainProvider subtheme={subtheme}><Button>meaning</Button></StyleDomainProvider>);
      const want = button();
      cleanup();
      expect(want, `${subtheme} changes a Button at all`).not.toBe(plain);
      await o.open((ui) => <StyleDomainProvider subtheme={subtheme}>{POSITIONS[0].wrap(ui)}</StyleDomainProvider>, <Button>meaning</Button>);
      expect(button(), `${subtheme} inside ${o.name}`).toBe(plain);
      cleanup();
    }
  });

  it.each(CONTENT.map((o) => [o.name, o] as const))('%s: surface mode still levels a Card inside', async (_name, o) => {
    for (const d of [POSITIONS[0], POSITIONS[4]]) {
      await o.open((ui) => region(d.wrap(ui)), <Card data-testid="leveled">x</Card>);
      const painted = screen.getByTestId('leveled').closest('[data-ai-domain]');
      expect(painted?.getAttribute('data-ai-domain'), d.name).toBe(`surface-${levelAt(2)}`);
      cleanup();
    }
  });

  it('a position domain created inside the overlay still works', async () => {
    const inner = (
      <UIGroup orientation="vertical">
        <Button>top</Button>
        <Button>bottom</Button>
      </UIGroup>
    );
    for (const d of [none, ...DOMAINS]) {
      render(d.wrap(<Modal trigger={opener}><Modal.Body>{inner}</Modal.Body></Modal>));
      await act(async () => { fireEvent.click(screen.getByText('Open')); });
      await settleOverlay();
      expect(squared(screen.getByText('top')), d.name).toContain('BL');
      expect(squared(screen.getByText('bottom')), d.name).toContain('TL');
      cleanup();
    }
  });
});

// ---- T79 --------------------------------------------------------------------------------------

describe('T79: a Card takes its position and passes it to nothing inside', () => {
  const CARDS: [string, (inside: ReactNode) => ReactElement][] = [
    ['Card, children directly', (x) => <Card data-testid="card">{x}</Card>],
    ['Card layout=auto, children directly', (x) => <Card data-testid="card" layout="auto">{x}</Card>],
    ['Card.Header', (x) => <Card data-testid="card"><Card.Header>{x}</Card.Header></Card>],
    ['Card.Content', (x) => <Card data-testid="card"><Card.Content>{x}</Card.Content></Card>],
    ['Card.Content layout=auto', (x) => <Card data-testid="card" layout="auto"><Card.Content layout="auto">{x}</Card.Content></Card>],
    ['Card.Footer', (x) => <Card data-testid="card"><Card.Footer>{x}</Card.Footer></Card>],
    ['Card.Actions', (x) => <Card data-testid="card"><Card.Footer><Card.Actions>{x}</Card.Actions></Card.Footer></Card>],
    ['CardSimple title', (x) => <CardSimple data-testid="card" title={x}>body</CardSimple>],
    ['CardSimple children', (x) => <CardSimple data-testid="card" title="t">{x}</CardSimple>],
    ['CardSimple actions', (x) => <CardSimple data-testid="card" title="t" actions={x}>body</CardSimple>],
  ];
  const insideProbes = (card: (inside: ReactNode) => ReactElement, d: Domain): Seen[] => {
    const { container } = render(d.wrap(card(probes)));
    const found = see(container.querySelectorAll('[data-probes] *'));
    cleanup();
    return found;
  };

  it.each(CARDS)('%s: nothing inside is shaped by the Card\'s position', (_name, card) => {
    const want = insideProbes(card, none);
    expect(want.length).toBeGreaterThan(20);
    const failures = DOMAINS.flatMap((d) => differences(want, insideProbes(card, d)).map((f) => `${d.name}: ${f}`));
    expect(failures.length, failures.slice(0, 12).join('\n')).toBe(0);
  });

  // Which positions apply to a Card (#1303, step 2 ruling 1): UIGroup corners apply to any Card; Splitter corners
  // only with layout="auto" (or squareCorners="auto").
  const SHAPED: [string, ReactElement, boolean][] = [
    ['Card', <Card data-testid="card">x</Card>, false],
    ['Card layout=auto', <Card data-testid="card" layout="auto">x</Card>, true],
    ['CardSimple', <CardSimple data-testid="card" title="t">x</CardSimple>, false],
  ];

  it.each(SHAPED)('%s takes the corners of the positions that apply to it', (_name, card, takesSplitter) => {
    const failures = DOMAINS.map((d) => (d.name.startsWith('Splitter') && !takesSplitter ? { ...d, squares: [] } : d)).flatMap((d) => {
      render(d.wrap(card));
      const el = screen.getByTestId('card');
      const got = squared(el);
      // A direct child of a UIGroup may instead be shaped by the group's own stylesheet, which jsdom cannot apply.
      const bySheet = got.length === 0 && el.parentElement!.classList.contains('toolcrib-group');
      cleanup();
      return bySheet || got.join() === d.squares.join() ? [] : [`${d.name}: squared [${got.join()}], want [${d.squares.join()}]`];
    });
    expect(failures, failures.join('\n')).toEqual([]);
  });

  it('Content passes both position domains through to what it holds', () => {
    const failures = DOMAINS.flatMap((d) => {
      const shapes = (ui: ReactElement, wrap: Wrap): string[] => {
        render(wrap(ui));
        const found = [screen.getByText('through'), screen.getByTestId('card')].map(radii);
        cleanup();
        return found;
      };
      const held = (
        <>
          <Button>through</Button>
          <Card data-testid="card">x</Card>
        </>
      );
      // With Content between the domain and the components, they look as they do without it.
      const want = shapes(<div>{held}</div>, d.wrap);
      const got = shapes(<Content>{held}</Content>, d.wrap);
      return got.join() === want.join() ? [] : [`${d.name}: through Content "${got.join(' / ')}", through a div "${want.join(' / ')}"`];
    });
    expect(failures, failures.join('\n')).toEqual([]);
  });
});
