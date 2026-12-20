/**
 * #1271 (2b, "domains in use"), law T60: domain attribution. Contract: the issue's "2b contract,
 * narrowed (owner approved)", items C1 and C2.
 *
 *  - C1: only soft + subtheme `s` starts a domain, `<s>-bg`. Solid, outline and soft + variant start none.
 *    Alert, Badge, Block (with a subtheme) and Combobox chips set `data-ai-domain` on the element that
 *    paints the background. Exhaustive over appearance x variant x subtheme, "none" rows included.
 *  - C2: `data-ai-domain="surface"` on the element that paints `--ai-color-surface`, for Modal, AlertDialog,
 *    the Drawer panel, Popup, HoverCard, the menu popups (DropdownMenu, ContextMenu, the DataTable columns
 *    menu), the Select popup, the Combobox popup and ChartTooltip. Tooltip and Toast carry none in border mode
 *    (in surface mode a toast carries `surface-2`, #1308 step 4: `overlayBoundary.law.test.tsx`).
 *
 * Sources outside the code: the contract table above; dd:1 P "Contrast domains" (a rule per domain,
 * `[data-ai-domain="<name>"]`, the attribute goes on a descendant of `<html>`, "it never paints a
 * background; the component that sets the attribute does"); issue #1252 (soft + subtheme background is
 * the `<s>-bg` domain's background).
 *
 * The painting element is found from its inline style (testUtils/domainAttribution.ts), and the
 * attribute is asserted on THAT element, never "somewhere in the component".
 *
 * Misreadings caught (frozen at step 0b of #1271):
 *  - M1 (soft starts the same domain as solid): the `<s>-bg` expectation and the "none" rows.
 *  - M2 (attribute on a wrapper, sibling or inner element, or at one of two sites): every assertion is
 *    on the painting element itself; Alert's root, each chip, each overlay's painting element.
 */
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { Alert } from '../components/Alert/Alert';
import { StyleDomainProvider } from '../theme/StyleDomainContext';
import { Badge } from '../components/Badge/Badge';
import { Block } from '../components/Layout/Block';
import { Combobox } from '../components/Form/Combobox';
import { Select } from '../components/Form/Select';
import { Modal } from '../components/Overlay/Modal';
import { Drawer } from '../components/Overlay/Drawer';
import { Popup } from '../components/Overlay/Popup';
import { AlertDialog } from '../components/AlertDialog/AlertDialog';
import { HoverCard } from '../components/HoverCard/HoverCard';
import { DropdownMenu } from '../components/DropdownMenu/DropdownMenu';
import { ContextMenu } from '../components/ContextMenu/ContextMenu';
import { DataTable, type Column } from '../components/DataTable/DataTable';
import { ChartTooltip } from '../components/Chart/ChartTooltip';
import { Tooltip } from '../components/Tooltip/Tooltip';
import { setTo } from '../theme/patchAlgebra';
import { ToastProvider, useToast } from '../components/Toast/ToastContext';
import { ToastContainer } from '../components/Toast/Toast';
import type { Appearance, ColorVariant } from '../theme/colorVariant';
import type { SubthemeName } from '../theme/subtheme';
import { actAndSettle, settleOverlay } from './testUtils/overlay';
import { BACKGROUND_TOKEN } from './testUtils/domainCss';
import {
  DOMAIN_ATTR,
  describeEl,
  domainElementsIn,
  outermost,
  paintersIn,
  paintsToken,
  portaledPainters,
} from './testUtils/domainAttribution';

if (typeof window !== 'undefined' && !window.ResizeObserver) {
  class ResizeObserverMock {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  window.ResizeObserver = ResizeObserverMock as unknown as typeof ResizeObserver;
  (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = ResizeObserverMock;
}

const SUBTHEMES: Array<SubthemeName | undefined> = [undefined, 'error', 'success', 'warning', 'info'];
const VARIANTS: Array<ColorVariant | undefined> = [undefined, 'primary', 'secondary'];
const APPEARANCES: Array<Appearance | undefined> = [undefined, 'soft', 'solid', 'outline'];

/** The C1 table: a domain only for soft (the default appearance of Alert, Badge, Block) + subtheme. */
function expectedDomain(appearance: Appearance | undefined, subtheme: SubthemeName | undefined): string | undefined {
  const soft = appearance === undefined || appearance === 'soft';
  return soft && subtheme ? `${subtheme}-bg` : undefined;
}

/**
 * Asserts the C1 expectation for one rendered row: with a domain, the element(s) that paint the domain's
 * background token carry the attribute with exactly that value, and no element under `root` carries another
 * value; without one, no element under `root` carries the attribute at all.
 */
function checkRow(root: Element, want: string | undefined, label: string, failures: string[]): void {
  const carriers = domainElementsIn(root);
  if (want === undefined) {
    if (carriers.length > 0) failures.push(`${label}: wanted no domain, found ${carriers.map((c) => `${describeEl(c)}`).join(', ')}`);
    return;
  }
  const token = BACKGROUND_TOKEN[want];
  const painters = outermost(paintersIn(root, token));
  if (painters.length === 0) {
    failures.push(`${label}: nothing under the component paints ${token}, so the row cannot be checked`);
    return;
  }
  for (const p of painters) {
    if (p.getAttribute(DOMAIN_ATTR) !== want) failures.push(`${label}: the element painting ${token} (${describeEl(p)}) has ${DOMAIN_ATTR}=${JSON.stringify(p.getAttribute(DOMAIN_ATTR))}, want "${want}"`);
  }
  for (const c of carriers) {
    if (c.getAttribute(DOMAIN_ATTR) !== want) failures.push(`${label}: ${describeEl(c)} carries a different domain than "${want}"`);
  }
}

const fmt = (a: unknown, v: unknown, s: unknown) => `appearance=${String(a)} variant=${String(v)} subtheme=${String(s)}`;

describe('T60 C1: the element that paints a resolved background carries the domain from the table', () => {
  it('Alert: every appearance x variant x subtheme (a subtheme or variant is always set, so the default is not in the grid)', () => {
    const failures: string[] = [];
    let rows = 0;
    let withDomain = 0;
    for (const appearance of APPEARANCES) {
      for (const variant of VARIANTS) {
        for (const subtheme of SUBTHEMES) {
          if (!variant && !subtheme) continue; // Alert's own default (info) is checked below
          const { container, unmount } = render(<Alert appearance={appearance} variant={variant} subtheme={subtheme}>Message</Alert>);
          const want = expectedDomain(appearance, subtheme);
          if (want) withDomain++;
          rows++;
          checkRow(container, want, `Alert ${fmt(appearance, variant, subtheme)}`, failures);
          unmount();
        }
      }
    }
    expect(rows).toBe(4 * (3 * 5 - 1));
    expect(withDomain).toBe(24);
    expect(failures, failures.slice(0, 10).join('\n')).toEqual([]);
  });

  it('Alert with no subtheme or variant is the documented info alert: soft, so info-bg; solid and outline none', () => {
    const failures: string[] = [];
    const cases: Array<[Appearance | undefined, string | undefined]> = [[undefined, 'info-bg'], ['soft', 'info-bg'], ['solid', undefined], ['outline', undefined]];
    for (const [appearance, want] of cases) {
      const { container, unmount } = render(<Alert appearance={appearance}>Message</Alert>);
      checkRow(container, want, `Alert default subtheme, appearance=${String(appearance)}`, failures);
      unmount();
    }
    expect(failures, failures.join('\n')).toEqual([]);
  });

  it('Alert takes its subtheme from a StyleDomainProvider, and its domain follows', () => {
    const failures: string[] = [];
    const { container } = render(
      <StyleDomainProvider subtheme="error">
        <Alert>Message</Alert>
      </StyleDomainProvider>
    );
    checkRow(container, 'error-bg', 'Alert in StyleDomainProvider subtheme=error', failures);
    expect(failures, failures.join('\n')).toEqual([]);
  });

  it('Badge: every appearance x variant x subtheme, the neutral badge (neither set) included', () => {
    const failures: string[] = [];
    let rows = 0;
    let withDomain = 0;
    for (const appearance of APPEARANCES) {
      for (const variant of VARIANTS) {
        for (const subtheme of SUBTHEMES) {
          const { container, unmount } = render(<Badge appearance={appearance} variant={variant} subtheme={subtheme}>Label</Badge>);
          const want = expectedDomain(appearance, subtheme);
          if (want) withDomain++;
          rows++;
          checkRow(container, want, `Badge ${fmt(appearance, variant, subtheme)}`, failures);
          unmount();
        }
      }
    }
    expect(rows).toBe(4 * 3 * 5);
    expect(withDomain).toBe(24);
    expect(failures, failures.slice(0, 10).join('\n')).toEqual([]);
  });

  it('Block: every appearance x subtheme (Block has no variant prop); no subtheme is no domain', () => {
    const failures: string[] = [];
    let rows = 0;
    let withDomain = 0;
    for (const appearance of APPEARANCES) {
      for (const subtheme of SUBTHEMES) {
        const { container, unmount } = render(<Block appearance={appearance} subtheme={subtheme}>Content</Block>);
        const want = expectedDomain(appearance, subtheme);
        if (want) withDomain++;
        rows++;
        checkRow(container, want, `Block ${fmt(appearance, '-', subtheme)}`, failures);
        unmount();
      }
    }
    expect(rows).toBe(4 * 5);
    expect(withDomain).toBe(8);
    expect(failures, failures.slice(0, 10).join('\n')).toEqual([]);
  });

  it('Combobox chips: every explicit appearance x variant x subtheme, on each chip that paints (not the chip list)', () => {
    const failures: string[] = [];
    let rows = 0;
    let withDomain = 0;
    for (const appearance of ['soft', 'solid', 'outline'] as const) {
      for (const variant of VARIANTS) {
        for (const subtheme of SUBTHEMES) {
          if (!variant && !subtheme) continue; // no color chosen: the chip keeps its own default (see the report)
          const { container, unmount } = render(
            <Combobox
              multiple
              defaultValue={['admin', 'editor']}
              options={[{ label: 'Admin', value: 'admin' }, { label: 'Editor', value: 'editor' }]}
              onChange={vi.fn()}
              chipColor={() => ({ appearance, variant, subtheme })}
            />
          );
          const chips = Array.from(container.querySelectorAll<HTMLElement>('[data-ai-chip-value]'));
          expect(chips).toHaveLength(2);
          const want = expectedDomain(appearance, subtheme);
          for (const chip of chips) {
            rows++;
            if (want) withDomain++;
            checkRow(chip, want, `Combobox chip ${fmt(appearance, variant, subtheme)}`, failures);
          }
          // the chip list container (an ancestor of the chips) is not where the domain goes
          const list = chips[0].parentElement!;
          if (list !== container && list.hasAttribute(DOMAIN_ATTR)) failures.push(`Combobox ${fmt(appearance, variant, subtheme)}: ${describeEl(list)}, the chips' container, carries the domain`);
          unmount();
        }
      }
    }
    expect(rows).toBe(2 * 3 * (3 * 5 - 1));
    expect(withDomain).toBe(2 * 4 * 3);
    expect(failures, failures.slice(0, 10).join('\n')).toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------------
// C2
// ---------------------------------------------------------------------------------------------

const SURFACE = '--ai-color-surface';

interface Overlay {
  name: string;
  /**
   * Renders and opens the overlay; returns the container and where its painting element lives: 'portal' (found
   * by its inline style, outside the container) or 'tooltip' (ChartTooltip is not portaled: its one element is
   * named by `role="tooltip"`).
   */
  open: () => Promise<{ container: HTMLElement; scope: 'portal' | 'tooltip' }>;
}

const trigger = <button>Open</button>;

const OVERLAYS: Overlay[] = [
  {
    name: 'Modal',
    open: async () => {
      const { container } = render(<Modal trigger={trigger}><Modal.Body>Modal content</Modal.Body></Modal>);
      fireEvent.click(screen.getByText('Open'));
      await settleOverlay();
      return { container, scope: 'portal' };
    },
  },
  {
    name: 'AlertDialog',
    open: async () => {
      const { container } = render(
        <AlertDialog trigger={trigger} aria-label="Confirm">
          <AlertDialog.Body>Dialog content</AlertDialog.Body>
        </AlertDialog>
      );
      fireEvent.click(screen.getByText('Open'));
      await settleOverlay();
      return { container, scope: 'portal' };
    },
  },
  ...(['top', 'right', 'bottom', 'left'] as const).map((position): Overlay => ({
    name: `Drawer (${position})`,
    open: async () => {
      const { container } = render(<Drawer title="Drawer title" position={position} trigger={trigger}><div>Drawer content</div></Drawer>);
      fireEvent.click(screen.getByText('Open'));
      await settleOverlay();
      return { container, scope: 'portal' };
    },
  })),
  {
    name: 'Popup',
    open: async () => {
      const { container } = render(<Popup trigger={trigger}><div>Popup content</div></Popup>);
      fireEvent.click(screen.getByText('Open'));
      await settleOverlay();
      return { container, scope: 'portal' };
    },
  },
  {
    name: 'HoverCard',
    open: async () => {
      const { container } = render(
        <HoverCard content={<span>Card content</span>} openDelay={0} closeDelay={0}>
          <a href="#profile">@jane</a>
        </HoverCard>
      );
      fireEvent.mouseEnter(screen.getByText('@jane'));
      fireEvent.mouseMove(screen.getByText('@jane'));
      await waitFor(() => expect(screen.getByText('Card content')).toBeInTheDocument());
      return { container, scope: 'portal' };
    },
  },
  {
    name: 'DropdownMenu popup',
    open: async () => {
      const { container } = render(<DropdownMenu trigger={<button>Options</button>} items={[{ value: 'edit', label: 'Edit' }]} />);
      await actAndSettle(() => fireEvent.mouseDown(screen.getByText('Options')));
      await waitFor(() => expect(screen.getByRole('menuitem', { name: 'Edit' })).toBeInTheDocument());
      return { container, scope: 'portal' };
    },
  },
  {
    name: 'ContextMenu popup',
    open: async () => {
      const { container } = render(<ContextMenu items={[{ value: 'copy', label: 'Copy' }]}><div>Target</div></ContextMenu>);
      await actAndSettle(() => fireEvent.contextMenu(screen.getByText('Target')));
      await waitFor(() => expect(screen.getByRole('menuitem', { name: 'Copy' })).toBeInTheDocument());
      return { container, scope: 'portal' };
    },
  },
  {
    name: 'DataTable columns menu popup',
    open: async () => {
      interface Row { id: number; name: string }
      const columns: Column<Row>[] = [{ key: 'id', title: 'ID' }, { key: 'name', title: 'Name' }];
      const { container } = render(<DataTable data={[{ id: 1, name: 'One' }]} columns={columns} defaultPageSize={10} columnVisibility rowKey={(r) => r.id} />);
      await actAndSettle(() => fireEvent.mouseDown(screen.getByRole('button', { name: 'Columns' })));
      await waitFor(() => expect(screen.getByRole('menuitemcheckbox', { name: 'ID' })).toBeInTheDocument());
      return { container, scope: 'portal' };
    },
  },
  {
    name: 'Select popup',
    open: async () => {
      const { container } = render(<Select value="a" onChange={vi.fn()} options={[{ label: 'A', value: 'a' }, { label: 'B', value: 'b' }]} aria-label="Pick" />);
      fireEvent.click(screen.getByRole('combobox'));
      await waitFor(() => expect(screen.getByRole('listbox')).toBeInTheDocument());
      return { container, scope: 'portal' };
    },
  },
  {
    name: 'Combobox popup',
    open: async () => {
      const { container } = render(<Combobox options={[{ label: 'Admin', value: 'admin' }, { label: 'Editor', value: 'editor' }]} onChange={vi.fn()} aria-label="Role" />);
      fireEvent.change(screen.getByRole('combobox'), { target: { value: 'ed' } });
      await waitFor(() => expect(screen.getByText('Editor')).toBeInTheDocument());
      return { container, scope: 'portal' };
    },
  },
  {
    name: 'ChartTooltip',
    open: async () => {
      const { container } = render(<ChartTooltip left={10} top={10} title="Jan" rows={[{ label: 'Revenue', value: '10' }]} />);
      return { container, scope: 'tooltip' };
    },
  },
];

describe('T60 C2: the element that paints --ai-color-surface in each overlay carries data-ai-domain="surface"', () => {
  it('the overlay table is the contract\'s list', () => {
    const names = OVERLAYS.map((o) => o.name);
    for (const n of ['Modal', 'AlertDialog', 'Popup', 'HoverCard', 'DropdownMenu popup', 'ContextMenu popup', 'DataTable columns menu popup', 'Select popup', 'Combobox popup', 'ChartTooltip']) {
      expect(names).toContain(n);
    }
    expect(names.filter((n) => n.startsWith('Drawer'))).toHaveLength(4);
  });

  it.each(OVERLAYS.map((o) => [o.name, o] as const))('%s', async (_name, overlay) => {
    const { container, scope } = await overlay.open();
    const painters = scope === 'portal' ? portaledPainters(container, SURFACE, overlay.name) : [screen.getByRole('tooltip')];
    expect(painters.length, `${overlay.name}: no element paints ${SURFACE}`).toBeGreaterThan(0);
    for (const p of painters) expect(paintsToken(p, SURFACE), `${overlay.name}: ${describeEl(p)} paints ${SURFACE}`).toBe(true);
    // The panel itself is the outermost painter: an inner header strip or block does not count (Drawer: "the panel, not the header").
    const failures = outermost(painters)
      .filter((p) => p.getAttribute(DOMAIN_ATTR) !== 'surface')
      .map((p) => `${describeEl(p)} paints ${SURFACE} but ${DOMAIN_ATTR}=${JSON.stringify(p.getAttribute(DOMAIN_ATTR))}`);
    expect(failures, failures.join('\n')).toEqual([]);
    // dd:1 P: the attribute never goes on <html> (a provider's inline root variables would beat the domain rule).
    expect(document.documentElement.hasAttribute(DOMAIN_ATTR)).toBe(false);
  });
});

describe('T60 C2: in border mode Tooltip and Toast carry no domain', () => {
  it.each(['dark', 'light', 'accent'] as const)('Tooltip theme=%s', async (theme) => {
    render(
      <Tooltip content="Help text" delayDuration={0} overrides={{ theme: setTo({ theme }) }}>
        <button>Hover target</button>
      </Tooltip>
    );
    const target = screen.getByText('Hover target');
    fireEvent.mouseEnter(target);
    fireEvent.mouseMove(target);
    const tip = await waitFor(() => screen.getByRole('tooltip'));
    expect(tip).toHaveTextContent('Help text'); // the tooltip is really open: a positive witness
    expect(domainElementsIn(document.body).map(describeEl)).toEqual([]);
  });

  it('Toast', async () => {
    const Trigger = () => {
      const { addToast } = useToast();
      return <button onClick={() => addToast({ id: 't1', type: 'info', message: 'Toast message', duration: 0 })}>Show</button>;
    };
    render(
      <ToastProvider>
        <Trigger />
        <ToastContainer />
      </ToastProvider>
    );
    fireEvent.click(screen.getByText('Show'));
    expect(await screen.findByText('Toast message')).toBeInTheDocument(); // a positive witness
    expect(domainElementsIn(document.body).map(describeEl)).toEqual([]);
  });
});
