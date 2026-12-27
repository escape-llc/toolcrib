/**
 * LAWS.md T100 (portal boundary) and T101 (one surface stamp: a boundary element carries no surface attribute, and every
 * `surface-N` element paints that level).
 * #1308 step 4: overlays on the portal boundary.
 *
 * Contract: issue #1308, step 4 contract (items B1 to B6) as amended by the step 4 rulings. Owner rulings: O1
 * (#1291: ChartTooltip has its box in border mode), O2 (a toast paints surface level 2), O3 (a bordered overlay
 * is still an overlay for its content).
 *
 *  - B1 (T78): the DataTable column menu's popup is inside a portal boundary; the toolbar has none of its own.
 *  - B2, L-one-stamp (new law): no boundary element carries `data-ai-domain` or `data-ai-edge`, and every element
 *    an overlay renders with a `surface-N` value paints `--ai-color-surface-N`. A Tooltip has no domain on itself
 *    or on any ancestor.
 *  - B3 (T60 changed, T63, T68): a toast carries `surface-2`, no `data-ai-edge`, and its gradient ends in
 *    `--ai-color-surface-2`, at every depth; in border mode its inline style is what it was.
 *  - B4 (T63, T67): no overlay-local surface override; the joint fold's overlay step has no explicit-border input.
 *  - B5 (T65 narrowed, O1): ChartTooltip's box reaches the DOM in both modes.
 *  - B6 (pin): DropdownMenu and ContextMenu share one animation sheet.
 *
 * Misreadings (frozen at step 0b): V1 (the boundary swapped in place outside `Menu.Portal`), V2 (a bordered
 * Popup or HoverCard paints `surface-2`), V3 (the toast is a container and paints `surface-3`), V4 (the toast's
 * lines follow `dropEdge`, its gradient is replaced, or its border-mode style changes), V5 (the column menu also
 * takes the menu animation sheet and class).
 *
 * Sources of expected values: the contract and rulings above; for "unchanged" values, the inline style emitted
 * at 5085ae7 (before step 4).
 */
import type { ReactElement, ReactNode } from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, renderHook, cleanup, screen, fireEvent, waitFor } from '@testing-library/react';
import { Card } from '../components/Card/Card';
import { ChartTooltip } from '../components/Chart/ChartTooltip';
import { ContextMenu } from '../components/ContextMenu/ContextMenu';
import { DataTable, type Column } from '../components/DataTable/DataTable';
import { DropdownMenu } from '../components/DropdownMenu/DropdownMenu';
import { HoverCard } from '../components/HoverCard/HoverCard';
import { Popup } from '../components/Overlay/Popup';
import { ToastProvider, useToast, type ToastType } from '../components/Toast/ToastContext';
import { ToastContainer } from '../components/Toast/Toast';
import { Tooltip } from '../components/Tooltip/Tooltip';
import { BOUNDARY_ATTR, boundaryStamp, crossBoundary, rootStates, PORTAL_RULES } from '../theme/portalBoundary';
import { SurfaceProvider, useSurfaceOverlay } from '../theme/SurfaceContext';
import * as surfaceDomain from '../theme/surfaceDomain';
import { jointDomain, jointGenerators, levelAtDepth, type JointStep } from '../theme/surfaceDomain';
import { ThemeProvider } from '../theme/themeContext';
import { setTo } from '../theme/patchAlgebra';
import { stripColorFallbacks } from './testUtils/slicesBatch9c';
import { getAllAi } from './testUtils/aiTestId';
import { actAndSettle, settleOverlay } from './testUtils/overlay';
import { DOMAIN_ATTR, describeEl, outermost, paintersIn, paintsToken } from './testUtils/domainAttribution';
import { EDGE_ATTR, levelCarriers, nestCards, region } from './testUtils/surfaceMode';
import { OVERLAYS, OVERLAY_MARK, identity, type Wrap } from './testUtils/surfaceCases';

afterEach(() => cleanup());

const MODES = ['border', 'surface'] as const;
const DEPTHS = [0, 1, 2, 3, 4, 5, 6];

const boundaries = (): Element[] => Array.from(document.body.querySelectorAll(`[${BOUNDARY_ATTR}]`));

async function openTooltip(wrap: Wrap): Promise<HTMLElement> {
  const { container } = render(wrap(<Tooltip content="Help text" delayDuration={0}><button>Hover target</button></Tooltip>));
  const target = screen.getByText('Hover target');
  fireEvent.mouseEnter(target);
  fireEvent.mouseMove(target);
  await waitFor(() => expect(screen.getByRole('tooltip')).toHaveTextContent('Help text'));
  return container;
}

function AddToast({ type }: { type: ToastType }) {
  const { addToast } = useToast();
  return <button onClick={() => addToast({ id: 't1', type, message: 'Toast message', duration: 0 })}>add-toast</button>;
}

/** Renders one toast; `around` wraps the container only (where the contract says the separation is read). */
async function openToast(wrap: Wrap, type: ToastType = 'info', around: (c: ReactElement) => ReactNode = (c) => c) {
  const { container } = render(
    wrap(
      <ToastProvider>
        <AddToast type={type} />
        {around(<ToastContainer />)}
      </ToastProvider>,
    ),
  );
  fireEvent.click(screen.getByText('add-toast'));
  await waitFor(() => expect(getAllAi('toast-item')).toHaveLength(1));
  return { container, toast: getAllAi('toast-item')[0] as HTMLElement };
}

// ---- B1 ----------------------------------------------------------------------------------------------------------------

interface Row { id: number; name: string }
const COLUMNS: Column<Row>[] = [{ key: 'id', title: 'ID' }, { key: 'name', title: 'Name' }];

describe('T78 (B1): the DataTable column menu crosses the portal boundary', () => {
  it.each(MODES)('%s mode: the open popup has a boundary ancestor, and the toolbar has no boundary element of its own', async (mode) => {
    const { container } = render(
      region(<DataTable data={[{ id: 1, name: 'One' }]} columns={COLUMNS} defaultPageSize={10} columnVisibility rowKey={(r) => r.id} />, mode),
    );
    expect(container.querySelector(`[${BOUNDARY_ATTR}]`), 'closed: a boundary element in the table itself').toBeNull();
    await actAndSettle(() => fireEvent.mouseDown(screen.getByRole('button', { name: 'Columns' })));
    const item = await waitFor(() => screen.getByRole('menuitemcheckbox', { name: 'ID' }));
    const popup = item.closest('[role="menu"]');
    expect(popup, 'the popup').not.toBeNull();
    expect(popup!.closest(`[${BOUNDARY_ATTR}]`), 'the popup has a boundary ancestor').not.toBeNull();
    expect(container.querySelector(`[${BOUNDARY_ATTR}]`), 'open: a boundary element in the table itself').toBeNull();
    // V5: it does not also take the menus' animation class.
    expect(popup!.classList.contains('ai-menu-popup')).toBe(false);
  });
});

// ---- B2, L-one-stamp ---------------------------------------------------------------------------------------------------

interface Stamped {
  name: string;
  portaled: boolean;
  /** Renders a `surface-2` element in surface mode (every overlay but Tooltip). */
  paints: boolean;
  open: (wrap: Wrap) => Promise<HTMLElement>;
}

const STAMPED: Stamped[] = [
  ...OVERLAYS.map((o): Stamped => ({
    name: o.name,
    portaled: o.scope === 'portal',
    paints: true,
    open: (wrap) => o.open(wrap, o.takesContent ? <Card>inner-card</Card> : undefined),
  })),
  { name: 'Tooltip', portaled: true, paints: false, open: openTooltip },
  { name: 'Toast', portaled: true, paints: true, open: async (wrap) => (await openToast(wrap)).container },
];

/** `var(--ai-color-surface-N)` as the background, or as the end colour of a background gradient. */
const paintsLevel = (el: Element, n: string): boolean =>
  paintsToken(el, `--ai-color-surface-${n}`) ||
  new RegExp(`(?:^|;)\\s*background(?:-image)?\\s*:\\s*linear-gradient\\([^;]*var\\(--ai-color-surface-${n}\\) 100%\\)`).test(el.getAttribute('style') ?? '');

describe('L-one-stamp (B2): no boundary element carries a surface attribute, and every surface-N element paints that level', () => {
  it.each(STAMPED.map((o) => [o.name, o] as const))('%s: both modes, trigger depth 0 and 3', async (_name, o) => {
    const failures: string[] = [];
    for (const mode of MODES) {
      for (const d of [0, 3]) {
        const at = `${mode} depth ${d}`;
        const container = await o.open((ui) => region(nestCards(d, ui), mode));
        if (o.portaled && boundaries().length === 0) failures.push(`${at}: no boundary element (the overlay is not on the boundary)`);
        for (const b of boundaries()) {
          for (const attr of [DOMAIN_ATTR, EDGE_ATTR]) {
            if (b.hasAttribute(attr)) failures.push(`${at}: the boundary element carries ${attr}="${b.getAttribute(attr)}"`);
          }
        }
        // What the overlay renders: everything outside the render container, and ChartTooltip (not portaled).
        const rendered = Array.from(document.body.querySelectorAll('*')).filter((el) => !container.contains(el) || el.getAttribute('role') === 'tooltip');
        const levels = rendered.filter((el) => /^surface-\d$/.test(el.getAttribute(DOMAIN_ATTR) ?? ''));
        for (const el of levels) {
          const n = el.getAttribute(DOMAIN_ATTR)!.slice('surface-'.length);
          if (!paintsLevel(el, n)) failures.push(`${at}: ${describeEl(el)} does not paint --ai-color-surface-${n}`);
        }
        if (mode === 'surface' && o.paints && !levels.some((el) => el.getAttribute(DOMAIN_ATTR) === 'surface-2')) failures.push(`${at}: nothing carries surface-2`);
        if (mode === 'border' && levels.length > 0) failures.push(`${at}: ${levels.length} surface-N element(s) in border mode`);
        cleanup();
      }
    }
    expect(failures, failures.join('\n')).toEqual([]);
  });

  it("the boundary's stamp names no surface attribute, whatever it is crossed from", () => {
    for (let depth = 0; depth <= 5; depth++) {
      for (const separation of MODES) {
        const states = { ...rootStates(), surface: { separation, depth, bordered: false, keepFirst: false }, subtheme: 'error' as const };
        const { attrs } = boundaryStamp(crossBoundary(PORTAL_RULES, states));
        expect(Object.keys(attrs), `${separation} depth ${depth}`).not.toContain(DOMAIN_ATTR);
        expect(Object.keys(attrs), `${separation} depth ${depth}`).not.toContain(EDGE_ATTR);
      }
    }
  });
});

describe('L-one-stamp (B2): a Tooltip has no surface attribute on itself or on any ancestor', () => {
  it.each(MODES)('%s mode, trigger depth 0, 1 and 3', async (mode) => {
    for (const d of [0, 1, 3]) {
      await openTooltip((ui) => region(nestCards(d, ui), mode));
      const carriers: string[] = [];
      for (let el: Element | null = screen.getByRole('tooltip'); el !== null; el = el.parentElement) {
        if (el.hasAttribute(DOMAIN_ATTR) || el.hasAttribute(EDGE_ATTR)) carriers.push(describeEl(el));
      }
      expect(carriers, `depth ${d}`).toEqual([]);
      cleanup();
    }
  });
});

// ---- B3 ----------------------------------------------------------------------------------------------------------------

const TOAST_TYPES: ToastType[] = ['info', 'success', 'warning', 'error'];

const radius = (corner: string, side: string) => `border-${corner}-radius: var(--ai-corner-${side}, var(--ai-radius-lg));`;

/** The inline style of a lone toast in border mode, as emitted at 5085ae7 (the ruling: "today's, string for string"). */
const borderToastStyle = (type: ToastType): string =>
  [
    '--toast-swipe-movement-x: 0px; --toast-swipe-movement-y: 0px; --toast-index: 0; --toast-offset-y: 0px;',
    'position: absolute; inset: 1rem 1rem auto auto; --stack-offset: 0px;',
    radius('top-left', 'tl'),
    radius('top-right', 'tr'),
    radius('bottom-right', 'br'),
    radius('bottom-left', 'bl'),
    `background: linear-gradient(135deg, var(--ai-color-${type}-bg) 0%, var(--ai-color-surface, #ffffff) 100%);`,
    'color: var(--ai-color-text, #111827); border-top-width: ; border-right-width: ; border-bottom-width: ;',
    `border-left: var(--ai-toast-accent-width, 0.3125rem) solid var(--ai-color-${type}-text);`,
    'border-top-style: ; border-right-style: ; border-bottom-style: ; border-top-color: ; border-right-color: ; border-bottom-color: ;',
    'border-image-source: ; border-image-slice: ; border-image-width: ; border-image-outset: ; border-image-repeat: ;',
    'box-shadow: var(--ai-toast-shadow); min-width: 17.5rem; max-width: 26.25rem; pointer-events: auto;',
  ].join(' ');

/** B3: the same string with only the gradient's end colour replaced. Status border and accent bar are unchanged. */
const surfaceToastStyle = (type: ToastType): string => borderToastStyle(type).replace('var(--ai-color-surface, #ffffff) 100%', 'var(--ai-color-surface-2) 100%');

describe('T63, T60 (changed, O2), T68 (B3): a toast is level 2 in surface mode, at every depth', () => {
  it.each(TOAST_TYPES)('%s: surface-2, no data-ai-edge, gradient ending in surface-2, lines unchanged, depth 0 to 6', async (type) => {
    for (const d of DEPTHS) {
      const { toast } = await openToast((ui) => region(ui), type, (c) => nestCards(d, c));
      expect(toast.getAttribute(DOMAIN_ATTR), `depth ${d}`).toBe('surface-2');
      expect(toast.hasAttribute(EDGE_ATTR), `depth ${d}`).toBe(false);
      expect(stripColorFallbacks(toast.getAttribute('style')!), `depth ${d}`).toBe(stripColorFallbacks(surfaceToastStyle(type)));
      cleanup();
    }
  });

  it('the separation is the one in context where the container is', async () => {
    const themed = (separation: 'border' | 'surface'): Wrap => (ui) => <ThemeProvider initialParameters={{ separation } as never}>{ui}</ThemeProvider>;
    const surfaceRegion = await openToast(themed('border'), 'info', (c) => <SurfaceProvider separation="surface">{c}</SurfaceProvider>);
    expect(surfaceRegion.toast.getAttribute(DOMAIN_ATTR)).toBe('surface-2');
    expect(stripColorFallbacks(surfaceRegion.toast.getAttribute('style')!)).toBe(stripColorFallbacks(surfaceToastStyle('info')));
    cleanup();
    const borderRegion = await openToast(themed('surface'), 'info', (c) => <SurfaceProvider separation="border">{c}</SurfaceProvider>);
    expect(borderRegion.toast.hasAttribute(DOMAIN_ATTR)).toBe(false);
    expect(stripColorFallbacks(borderRegion.toast.getAttribute('style')!)).toBe(stripColorFallbacks(borderToastStyle('info')));
  });
});

describe('T65 (B3): in border mode a toast emits what it emitted before', () => {
  it.each(TOAST_TYPES)('%s: the same inline style string and no domain or edge, depth 0 to 6', async (type) => {
    for (const d of DEPTHS) {
      for (const wrap of [identity, (ui: ReactElement) => region(ui, 'border')]) {
        const { toast } = await openToast(wrap, type, (c) => nestCards(d, c));
        expect(stripColorFallbacks(toast.getAttribute('style')!), `depth ${d}`).toBe(stripColorFallbacks(borderToastStyle(type)));
        expect(toast.hasAttribute(DOMAIN_ATTR)).toBe(false);
        expect(toast.hasAttribute(EDGE_ATTR)).toBe(false);
        cleanup();
      }
    }
  });
});

// ---- B4 ----------------------------------------------------------------------------------------------------------------

// #1308 step 7 batch 2: Popup and HoverCard are grouped; the explicit border override is the group `border` (a constant `{ step }`)
const BORDERED: Array<[string, (inner: ReactNode, borderStyle: 'lg' | undefined) => ReactElement, () => Promise<void>]> = [
  [
    'Popup',
    (inner, borderStyle) => <Popup trigger={<button>Open</button>} overrides={borderStyle ? { border: setTo({ step: borderStyle }) } : undefined}>{inner}</Popup>,
    async () => {
      fireEvent.click(screen.getByText('Open'));
      await settleOverlay();
    },
  ],
  [
    'HoverCard',
    (inner, borderStyle) => (
      <HoverCard content={inner} openDelay={0} closeDelay={0} overrides={borderStyle ? { border: setTo({ step: borderStyle }) } : undefined}>
        <a href="#profile">@jane</a>
      </HoverCard>
    ),
    async () => {
      fireEvent.mouseEnter(screen.getByText('@jane'));
      fireEvent.mouseMove(screen.getByText('@jane'));
      await waitFor(() => expect(screen.getByText(OVERLAY_MARK)).toBeInTheDocument());
    },
  ],
];

describe('T63, T67 (B4, O3; a pin, passes before the change): a bordered overlay keeps its line and is still an overlay for its content', () => {
  it.each(BORDERED)('%s: a Card inside is level 3 with or without its own borderStyle, as the joint fold says', async (_name, ui, open) => {
    // The fold's overlay step: the content sees one depth, and a Card there paints that depth's level.
    const inside = levelAtDepth(jointGenerators.overlay()(jointDomain('surface').root).surface.depth);
    expect(inside).toBe(3);
    for (const borderStyle of [undefined, 'lg'] as const) {
      for (const d of [0, 2]) {
        const at = `borderStyle=${String(borderStyle)} depth ${d}`;
        const { container } = render(region(nestCards(d, ui(<div>{OVERLAY_MARK}<Card>nested-in-overlay</Card></div>, borderStyle))));
        await open();
        const cards = levelCarriers(document.body).filter((el) => !container.contains(el) && el.textContent === 'nested-in-overlay');
        expect(cards.map((c) => c.getAttribute(DOMAIN_ATTR)), at).toEqual([`surface-${inside}`]);
        const portaled = (token: string) => outermost(paintersIn(document.body, token).filter((el) => !container.contains(el)));
        if (borderStyle) {
          const panels = portaled('--ai-color-surface');
          expect(panels.map((p) => [p.getAttribute(DOMAIN_ATTR), p.getAttribute(EDGE_ATTR)]), at).toEqual([['surface', null]]);
          expect(portaled('--ai-color-surface-2'), at).toEqual([]);
        } else {
          expect(portaled('--ai-color-surface-2').map((p) => p.getAttribute(DOMAIN_ATTR)), at).toEqual(['surface-2']);
        }
        cleanup();
      }
    }
  });
});

describe('B4: no overlay-local surface override', () => {
  const read = (explicitBorder?: boolean): Record<string, unknown> => {
    const { result } = renderHook(() => useSurfaceOverlay(explicitBorder), {
      wrapper: ({ children }) => <SurfaceProvider separation="surface">{children}</SurfaceProvider>,
    });
    return { ...result.current };
  };

  it('useSurfaceOverlay returns neither `wrap` nor `surface`', () => {
    for (const explicitBorder of [undefined, true]) {
      const keys = Object.keys(read(explicitBorder));
      expect(keys).toContain('attrs');
      expect(keys).not.toContain('wrap');
      expect(keys).not.toContain('surface');
    }
  });

  it('useSurfaceOverlay keeps `explicitBorder`: no level for a bordered panel', () => {
    expect((read().attrs as Record<string, string>)['data-ai-domain']).toBe('surface-2');
    expect((read(true).attrs as Record<string, string>)['data-ai-domain']).toBeUndefined();
  });

  it('the joint fold has no explicit-border input on its overlay step, and `overlayChild` is gone', () => {
    // @ts-expect-error the overlay step takes no argument (checked by tsc)
    void (() => jointGenerators.overlay(true));
    const asked = (jointGenerators.overlay as (explicitBorder?: boolean) => JointStep)(true);
    for (const separation of MODES) {
      const root = jointDomain(separation).root;
      expect(asked(root), separation).toEqual(jointGenerators.overlay()(root));
    }
    expect(Object.keys(surfaceDomain)).not.toContain('overlayChild');
  });
});

// ---- B5 ----------------------------------------------------------------------------------------------------------------

const chart = <ChartTooltip left={10} top={20} title="Jan" rows={[{ label: 'Revenue', value: '10' }]} />;

/** The inline declarations of the rendered ChartTooltip, by property. */
function chartStyle(wrap: Wrap): { el: HTMLElement; decls: Record<string, string> } {
  render(wrap(chart));
  const el = screen.getByRole('tooltip');
  const decls: Record<string, string> = {};
  for (const d of (el.getAttribute('style') ?? '').split(';')) {
    const i = d.indexOf(':');
    if (i > 0) decls[d.slice(0, i).trim()] = d.slice(i + 1).trim();
  }
  return { el, decls };
}

/** What a mode does not change. Position is as emitted at 5085ae7. */
function expectBox(decls: Record<string, string>) {
  const radii = Object.entries(decls).filter(([name]) => name.endsWith('radius'));
  expect(radii.length, 'a corner radius').toBeGreaterThan(0);
  for (const [name, value] of radii) expect(value, name).toContain('var(--ai-radius-sm');
  expect(decls.padding).toBe('0.5rem 0.625rem');
  expect(decls['box-shadow']).toBe('var(--ai-chart-tooltip-shadow)');
  expect(decls['pointer-events']).toBe('none');
  expect(decls['min-width']).toBe('8rem');
  expect(decls.position).toBe('absolute');
  expect(decls.transform).toBe('translate(20px, 30px)');
}

describe('T65 (narrowed: ChartTooltip, O1), T60 (B5): the chart tooltip has its box in both modes', () => {
  const borderWays: Array<[string, Wrap]> = [
    ['no provider', identity],
    ['ThemeProvider at the default', (ui) => <ThemeProvider>{ui}</ThemeProvider>],
    ['SurfaceProvider border', (ui) => region(ui, 'border')],
  ];

  it.each(borderWays)('border mode, %s', (_name, wrap) => {
    const { el, decls } = chartStyle(wrap);
    expect(paintsToken(el, '--ai-color-surface')).toBe(true);
    expect(decls.border).toMatch(/^1px solid var\(--ai-color-border(, #[0-9a-f]+)?\)$/i);
    expectBox(decls);
    expect(el.getAttribute(DOMAIN_ATTR)).toBe('surface');
    expect(el.hasAttribute(EDGE_ATTR)).toBe(false);
  });

  it('surface mode is unchanged (a pin, passes before the change)', () => {
    const { el, decls } = chartStyle((ui) => region(ui));
    expect(decls.background).toBe('var(--ai-color-surface-2)');
    expect(decls.border).toBe('var(--ai-edge-width, 1px) solid var(--ai-color-border)');
    expectBox(decls);
    expect(el.getAttribute(DOMAIN_ATTR)).toBe('surface-2');
    expect(el.getAttribute(EDGE_ATTR)).toBe('drop');
  });
});

// ---- B6 ----------------------------------------------------------------------------------------------------------------

describe('B6 (a pin, passes before the change): one menu animation sheet', () => {
  it('with a DropdownMenu and a ContextMenu mounted the document has one sheet for `.ai-menu-popup`', () => {
    render(
      <>
        <DropdownMenu trigger={<button>Options</button>} items={[{ value: 'edit', label: 'Edit' }]} />
        <ContextMenu items={[{ value: 'copy', label: 'Copy' }]}>
          <div>Target</div>
        </ContextMenu>
      </>,
    );
    const sheets = Array.from(document.querySelectorAll('style')).filter((s) => s.textContent?.includes('.ai-menu-popup['));
    expect(sheets).toHaveLength(1);
  });
});
