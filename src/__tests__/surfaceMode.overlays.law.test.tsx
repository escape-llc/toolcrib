/**
 * #1289 (2c, surface mode), laws N2 and T60 (narrowed).
 *
 * Contract: issue #1289, "Contract (step 0)" A3 and the owner ruling of 2026-12-11 #2: portaled popups, menus
 * and modals take one fixed level, level 2, regardless of the trigger's depth; their own nested containers
 * step up from that level (a Card in a Modal is level 3, deeper stays 3); they keep their shadow; in surface
 * mode they set `data-ai-domain="surface-2"` instead of 2b's `surface`; in border mode they keep `surface`
 * (T60 unchanged there). The overlay reads the separation from React context (portal-safe), never from its DOM
 * ancestors. Amendment 1: overlay borders drop (the #1252 table) and the overlay paints its level's
 * `--ai-color-surface-N`.
 *
 *  - N2 (law): in surface mode every listed overlay (the 2b list: Modal, AlertDialog, the four Drawer
 *    positions, Popup, HoverCard, DropdownMenu, ContextMenu, the DataTable column menu, Select, Combobox,
 *    ChartTooltip) carries `surface-2` on the element that paints `--ai-color-surface-2`, for every trigger depth
 *    0 to 6; its first nested container is level 3. Exhaustive over the table and the depths.
 *  - T60: in border mode each carries `surface` and paints `--ai-color-surface`. Tooltip carries none in either
 *    mode, on itself or on any ancestor (#1308 step 4, L-one-stamp). Toast carries none in border mode and
 *    `surface-2` in surface mode (#1308 step 4, O2; `overlayBoundary.law.test.tsx`).
 *
 * Sources outside the code: owner ruling 2026-12-11 #2; DD-0001 "Portaled overlays take one fixed surface
 * domain" (a portal's DOM ancestors are not its visual context); React docs (a portal keeps its React context).
 *
 * Misreadings caught (frozen at step 0b of #1289):
 *  - M1 (separation read from DOM ancestors): the overlays here are portaled out of the region and must still
 *    be level 2.
 *  - M2 (the overlay takes `min(trigger depth + 1, 3)`, or resets the depth for its children).
 */
import type { ReactElement } from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup, screen, fireEvent, waitFor } from '@testing-library/react';
import { Card } from '../components/Card/Card';
import { Tooltip } from '../components/Tooltip/Tooltip';
import { ThemeProvider } from '../theme/themeContext';
import { SurfaceProvider } from '../theme/SurfaceContext';
import { OVERLAYS, OVERLAY_MARK, identity, type OverlayCase } from './testUtils/surfaceCases';
import { DOMAIN_ATTR, describeEl, outermost, paintersIn, paintsToken, portaledPainters } from './testUtils/domainAttribution';
import { dropsEdge, levelAt, levelCarriers, levelToken, nestCards, region } from './testUtils/surfaceMode';

afterEach(() => cleanup());

/** The element that paints `token` for this overlay (the outermost painter: an inner strip does not count). */
function painterOf(o: OverlayCase, container: HTMLElement, token: string): HTMLElement[] {
  if (o.scope === 'tooltip') return [screen.getByRole('tooltip')];
  return outermost(portaledPainters(container, token, o.name));
}

const DEPTHS = [0, 1, 2, 3, 4, 5, 6];

describe('N2: every overlay is level 2 in surface mode, whatever the trigger depth', () => {
  it('the table is the 2b list', () => {
    const names = OVERLAYS.map((o) => o.name);
    expect(names.filter((n) => n.startsWith('Drawer'))).toHaveLength(4);
    for (const n of ['Modal', 'AlertDialog', 'Popup', 'HoverCard', 'DropdownMenu popup', 'ContextMenu popup', 'DataTable columns menu popup', 'Select popup', 'Combobox popup', 'ChartTooltip']) {
      expect(names).toContain(n);
    }
  });

  it.each(OVERLAYS.map((o) => [o.name, o] as const))('%s: surface-2 on its painting element at trigger depth 0 to 6, painting --ai-color-surface-2', async (_name, o) => {
    const failures: string[] = [];
    for (const d of DEPTHS) {
      const container = await o.open((ui) => region(nestCards(d, ui)));
      const painters = painterOf(o, container, levelToken(2));
      if (o.scope === 'portal' && painters.length === 0) failures.push(`depth ${d}: nothing paints ${levelToken(2)}`);
      for (const p of painters) {
        if (!paintsToken(p, levelToken(2))) failures.push(`depth ${d}: ${describeEl(p)} does not paint ${levelToken(2)}`);
        if (p.getAttribute(DOMAIN_ATTR) !== 'surface-2') failures.push(`depth ${d}: ${describeEl(p)} has ${DOMAIN_ATTR}=${JSON.stringify(p.getAttribute(DOMAIN_ATTR))}, want "surface-2"`);
      }
      cleanup();
    }
    expect(failures, failures.join('\n')).toEqual([]);
  });

  it.each(OVERLAYS.filter((o) => o.hasBorder).map((o) => [o.name, o] as const))('%s: its border drops and nothing else on it is a surface level other than 2', async (_name, o) => {
    const container = await o.open((ui) => region(ui));
    const [p] = painterOf(o, container, levelToken(2));
    expect(p, 'a painting element').toBeDefined();
    expect(dropsEdge(p), `${describeEl(p)} drops its border`).toBe(true);
  });

  it.each(OVERLAYS.filter((o) => o.takesContent).map((o) => [o.name, o] as const))('%s: a Card inside is level 3, and deeper stays 3 (the overlay is a depth provider)', async (_name, o) => {
    const failures: string[] = [];
    for (const d of [0, 2, 4]) {
      const container = await o.open((ui) => region(nestCards(d, ui)), <Card>nested-in-overlay</Card>);
      await waitFor(() => expect(screen.getByText(OVERLAY_MARK)).toBeInTheDocument());
      const cards = levelCarriers(document.body).filter((el) => !container.contains(el) && el.textContent === 'nested-in-overlay');
      if (cards.length !== 1) failures.push(`depth ${d}: found ${cards.length} nested Cards`);
      else if (cards[0].getAttribute(DOMAIN_ATTR) !== 'surface-3') failures.push(`depth ${d}: nested Card is ${cards[0].getAttribute(DOMAIN_ATTR)}, want surface-3`);
      cleanup();
    }
    expect(failures, failures.join('\n')).toEqual([]);
  });

  it('a Card inside an overlay inside a Card inside an overlay is level 3 again (an overlay always starts at 2)', async () => {
    const modal = OVERLAYS.find((o) => o.name === 'Modal')!;
    const container = await modal.open((ui) => region(nestCards(1, ui)), <Card>deepest</Card>);
    const card = levelCarriers(document.body).filter((el) => !container.contains(el) && el.textContent === 'deepest');
    expect(card.map((c) => c.getAttribute(DOMAIN_ATTR))).toEqual(['surface-3']);
    expect(levelAt(2)).toBe(3);
  });
});

describe('M1: the overlay reads the mode from context, not from where it sits in the DOM', () => {
  it.each(OVERLAYS.filter((o) => o.scope === 'portal').map((o) => [o.name, o] as const))('%s: portaled out of a surface region it is still level 2; out of a border region inside a surface theme it is `surface`', async (_name, o) => {
    const inSurfaceRegion = await o.open((ui) => <ThemeProvider initialParameters={{ separation: 'border' } as never}><SurfaceProvider separation="surface">{ui}</SurfaceProvider></ThemeProvider>);
    expect(portaledPainters(inSurfaceRegion, levelToken(2), o.name).length).toBeGreaterThan(0);
    cleanup();
    const inBorderRegion = await o.open((ui) => <ThemeProvider initialParameters={{ separation: 'surface' } as never}><SurfaceProvider separation="border">{ui}</SurfaceProvider></ThemeProvider>);
    const painters = outermost(portaledPainters(inBorderRegion, '--ai-color-surface', o.name));
    for (const p of painters) expect(p.getAttribute(DOMAIN_ATTR), describeEl(p)).toBe('surface');
    expect(levelCarriers(document.body).filter((el) => !inBorderRegion.contains(el))).toEqual([]);
  });
});

describe('T60 narrowed: border mode is unchanged', () => {
  it.each(OVERLAYS.map((o) => [o.name, o] as const))('%s: in border mode (default, and an explicit border region) it carries `surface` and paints --ai-color-surface', async (_name, o) => {
    for (const wrap of [identity, (ui: ReactElement) => region(ui, 'border')]) {
      const container = await o.open(wrap);
      if (o.scope === 'tooltip') {
        expect(screen.getByRole('tooltip').getAttribute(DOMAIN_ATTR)).toBe('surface');
        expect(paintsToken(screen.getByRole('tooltip'), '--ai-color-surface')).toBe(true);
      } else {
        const painters = outermost(portaledPainters(container, '--ai-color-surface', o.name));
        expect(painters.length).toBeGreaterThan(0);
        for (const p of painters) expect(p.getAttribute(DOMAIN_ATTR), describeEl(p)).toBe('surface');
      }
      expect(paintersIn(document.body, levelToken(2)).filter((el) => !container.contains(el))).toEqual([]);
      cleanup();
    }
  });
});

// #1308 step 4: a Tooltip paints no surface level, so nothing on it or above it names one (the portal boundary
// stamps none).
describe('T60, L-one-stamp: Tooltip carries no domain on itself or on any ancestor, in either mode', () => {
  it.each(['border', 'surface'] as const)('%s', async (mode) => {
    render(
      region(
        <Tooltip content="Help text" delayDuration={0}><button>Hover target</button></Tooltip>,
        mode,
      ),
    );
    const target = screen.getByText('Hover target');
    fireEvent.mouseEnter(target);
    fireEvent.mouseMove(target);
    const tip = await waitFor(() => screen.getByRole('tooltip'));
    expect(tip).toHaveTextContent('Help text');
    const stamped = tip.closest(`[${DOMAIN_ATTR}]`);
    expect(stamped).toBeNull();
  });
});
