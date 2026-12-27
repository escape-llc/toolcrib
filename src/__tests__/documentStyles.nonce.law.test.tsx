/**
 * Issue #1303, the nonce path.
 *  - T76 (N6): with a nonce, every style element the toolkit creates or renders
 *    carries it.
 *  - T72 (N2) on this path: component sheets are written at insertion time, so
 *    they are in the document before any layout effect.
 *  - C4: component sheets go to the document head, once per id.
 *
 * Sources outside the code: CSP Level 3 (a nonce-only `style-src` blocks an
 * element without it); HTML (the `nonce` IDL property); React's effect order;
 * contract C4 on #1303. Every test in this file uses the same nonce, as one
 * page has one.
 */
import { describe, it, expect, vi } from 'vitest';

// Relies on ResizeObserver being absent (as in jsdom): with setup.ts's inert default present, Base UI's
// ScrollArea calls Element.getAnimations, which jsdom lacks.
vi.stubGlobal('ResizeObserver', undefined);
import { useLayoutEffect } from 'react';
import { render, act } from '@testing-library/react';
import { ThemeProvider } from '../theme/themeContext';
import { AIErrorBoundary } from '../components/ErrorBoundary/AIErrorBoundary';
import { Stepper } from '../components/Stepper/Stepper';
import { Modal } from '../components/Overlay/Modal';
import { Tooltip } from '../components/Tooltip/Tooltip';
import { Accordion } from '../components/Accordion/Accordion';
import { UIGroup } from '../components/UIGroup/UIGroup';
import { ScrollArea } from '../components/ScrollArea/ScrollArea';
import { PROVIDER_SHEETS, FIRST_PAINT_SHEETS, findSheet, requireSheet, toolkitStyles } from './testUtils/documentStyles';

const NONCE = 'n-1303';

const COMPONENT_SHEETS = [
  'toolcrib-stepper-styles',
  'toolcrib-modal-nested-recede',
  'toolcrib-modal-animations-baseui',
  'toolcrib-tooltip-instant',
];

const Thrower = (): never => {
  throw new Error('boom-1303');
};

const Components = () => (
  <>
    <Stepper steps={[{ id: 'a', label: 'A', content: 'a' }]} />
    <Stepper steps={[{ id: 'b', label: 'B', content: 'b' }]} />
    <Modal isOpen aria-label="host" onOpenChange={() => {}}>
      body
    </Modal>
    <Tooltip content="tip">
      <button type="button">tip</button>
    </Tooltip>
    <Accordion items={[{ value: 'a', title: 'A', content: 'a' }]} />
    <UIGroup>
      <button type="button">g</button>
    </UIGroup>
    <ScrollArea>s</ScrollArea>
  </>
);

describe('nonce path', () => {
  it('T72: provider and component sheets are all there, nonced, before any layout effect', async () => {
    const seen: Record<string, string | null> = {};
    const Probe = () => {
      useLayoutEffect(() => {
        for (const id of [...PROVIDER_SHEETS, ...FIRST_PAINT_SHEETS, ...COMPONENT_SHEETS]) {
          const el = findSheet(document, id);
          seen[id] = el ? el.nonce : null;
        }
      }, []);
      return null;
    };
    const view = render(
      <ThemeProvider nonce={NONCE}>
        <Probe />
        <Components />
      </ThemeProvider>
    );
    await act(async () => {});
    expect(Object.keys(seen).length).toBeGreaterThan(10);
    expect(Object.entries(seen).filter(([, nonce]) => nonce !== NONCE)).toEqual([]);
    view.unmount();
  });

  it('T76: every style element carries the nonce, an error boundary catching included', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const view = render(
        <ThemeProvider nonce={NONCE}>
          <Components />
          <AIErrorBoundary fallback={() => <p>fallback-1303</p>}>
            <Thrower />
          </AIErrorBoundary>
        </ThemeProvider>
      );
      await act(async () => {});
      const styles = toolkitStyles(document);
      expect(styles.length).toBeGreaterThan(PROVIDER_SHEETS.length);
      expect(styles.filter(s => s.nonce !== NONCE).map(s => s.id || s.getAttribute('data-href') || s.textContent?.slice(0, 40))).toEqual([]);
      view.unmount();
    } finally {
      spy.mockRestore();
    }
  });

  it('C4: a component sheet is written to the head, once per id, and not hoisted or rendered in the tree', async () => {
    const view = render(
      <ThemeProvider nonce={NONCE}>
        <Components />
      </ThemeProvider>
    );
    await act(async () => {});
    for (const id of COMPONENT_SHEETS) {
      const el = requireSheet(document, id);
      expect(el.parentElement, id).toBe(document.head);
      expect(el.hasAttribute('data-precedence'), id).toBe(false);
      expect(document.querySelectorAll(`style[id="${id}"], style[data-href~="${id}"]`), id).toHaveLength(1);
      expect(view.container.querySelector(`style[id="${id}"]`), id).toBeNull();
    }
    view.unmount();
  });
});
