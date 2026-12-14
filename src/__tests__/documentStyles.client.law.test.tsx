/**
 * Issue #1303, the client half of the document-style laws on the default path
 * (no nonce, no targetDocument).
 *  - T72 (N2): when a layout effect in the provider's subtree runs, the root
 *    variables and every mounted component's rules are in the document.
 *  - C2: a theme change after mount reaches every dynamic sheet (the
 *    responsive `@media` blocks of the root sheet go and come back; there is
 *    no separate responsive sheet, #1308 A10), nothing is written inline on
 *    <html>, and after a server/client parameter mismatch the client's text
 *    stands.
 *  - C3, C4: the error boundary writes no style; component sheets are hoisted
 *    `<style href precedence="toolcrib">`.
 *  - C4 (amendment 1): the old writers are no longer exported.
 *
 * Sources outside the code: React's effect order (`useInsertionEffect` and
 * commit-phase style insertion precede layout effects); React 19 hydration
 * keeps server text on a mismatch unless it is assigned; owner rulings and
 * contract amendment 1 on #1303.
 */
import { describe, it, expect, vi } from 'vitest';
import { useLayoutEffect } from 'react';
import { render, renderHook, act } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { hydrateRoot } from 'react-dom/client';
import * as toolcrib from '../index';
import { aiBus } from '../eventBus/eventBus';
import { ThemeProvider, useTheme } from '../theme/themeContext';
import { computeServerThemeCSS } from '../theme/serverThemeCSS';
import { AIErrorBoundary } from '../components/ErrorBoundary/AIErrorBoundary';
import { Stepper } from '../components/Stepper/Stepper';
import { Modal } from '../components/Overlay/Modal';
import { Tooltip } from '../components/Tooltip/Tooltip';
import {
  PROVIDER_SHEETS,
  FIRST_PAINT_SHEETS,
  SERVER_FIELD_BY_SHEET,
  findSheet,
  parseStyleRules,
  requireSheet,
} from './testUtils/documentStyles';

const Thrower = (): never => {
  throw new Error('boom-1303');
};

// First in the file: nothing has written a style into this document yet.
describe('C3: an error boundary writes no style of its own', () => {
  it('catching an error outside a ThemeProvider adds no style element', () => {
    expect(document.querySelectorAll('style')).toHaveLength(0);
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const { getByText, unmount } = render(
        <AIErrorBoundary fallback={() => <p>fallback-1303</p>}>
          <Thrower />
        </AIErrorBoundary>
      );
      expect(getByText('fallback-1303')).toBeInTheDocument();
      expect(document.querySelectorAll('style')).toHaveLength(0);
      unmount();
    } finally {
      spy.mockRestore();
    }
  });
});

describe('C4: the document writers are no longer public', () => {
  it('the barrel exports none of injectGlobalStyle, injectLivingColorStyles, injectSharedAnimationKeyframes', () => {
    const exported = Object.keys(toolcrib);
    for (const name of ['injectGlobalStyle', 'injectLivingColorStyles', 'injectSharedAnimationKeyframes']) {
      expect(exported, name).not.toContain(name);
    }
    for (const name of ['TOOLCRIB_LIVING_COLOR_STYLE_ID', 'TOOLCRIB_SHARED_KEYFRAMES_STYLE_ID']) {
      expect(exported, name).toContain(name);
    }
  });
});

const COMPONENT_SHEETS = [
  'toolcrib-stepper-styles',
  'toolcrib-modal-nested-recede',
  'toolcrib-modal-animations-baseui',
  'toolcrib-tooltip-instant',
];

const Components = () => (
  <>
    <Stepper steps={[{ id: 'a', label: 'A', content: 'a' }]} />
    <Modal isOpen aria-label="host" onOpenChange={() => {}}>
      body
    </Modal>
    <Tooltip content="tip">
      <button type="button">tip</button>
    </Tooltip>
  </>
);

describe('T72: styles are in the document before any layout effect runs', () => {
  it('root variables, every provider sheet and every mounted component sheet', async () => {
    const seen: Record<string, string> = {};
    const Probe = () => {
      useLayoutEffect(() => {
        for (const id of [...PROVIDER_SHEETS, ...FIRST_PAINT_SHEETS, ...COMPONENT_SHEETS]) {
          seen[id] = findSheet(document, id)?.textContent ?? '';
        }
      }, []);
      return null;
    };
    const view = render(
      <ThemeProvider initialParameters={{ paddingMode: { base: 'sm', lg: 'lg' } } as never}>
        <Probe />
        <Components />
      </ThemeProvider>
    );
    await act(async () => {});
    const absent = [...PROVIDER_SHEETS, ...FIRST_PAINT_SHEETS, ...COMPONENT_SHEETS].filter(id => !seen[id]);
    expect(absent, 'missing when the layout effect ran').toEqual([]);
    expect(seen['toolcrib-root-variables']).toContain('--ai-color-primary:');
    view.unmount();
  });

  it('a component sheet is a toolcrib-precedence hoisted sheet, once however many instances', () => {
    const view = render(
      <ThemeProvider>
        <Stepper steps={[{ id: 'a', label: 'A', content: 'a' }]} />
        <Stepper steps={[{ id: 'b', label: 'B', content: 'b' }]} />
      </ThemeProvider>
    );
    const sheet = requireSheet(document, 'toolcrib-stepper-styles');
    expect(sheet.getAttribute('data-precedence')).toBe('toolcrib');
    expect(sheet.parentElement).toBe(document.head);
    expect(document.querySelectorAll('style[data-href~="toolcrib-stepper-styles"], style[id="toolcrib-stepper-styles"]')).toHaveLength(1);
    view.unmount();
  });
});

type Params = Record<string, unknown>;

/** Renders a provider and hands out its live context. */
function renderWithTheme(initialParameters: Params) {
  const view = renderHook(() => useTheme(), {
    wrapper: ({ children }) => <ThemeProvider initialParameters={initialParameters as never}>{children}</ThemeProvider>,
  });
  return { view, theme: () => view.result.current };
}

/** Every dynamic sheet's text must be the server builder's for these parameters. */
function expectDynamicSheets(params: Params, step: string) {
  const server = computeServerThemeCSS(params as never) as unknown as Record<string, string>;
  for (const id of ['toolcrib-root-variables', 'toolcrib-contrast-domains']) {
    expect(requireSheet(document, id).textContent, `${step}: ${id}`).toBe(server[SERVER_FIELD_BY_SHEET[id]]);
  }
  // L-one-sheet (#1308 A10): the tiers are @media blocks of the root sheet, present exactly when a mode is responsive.
  const tiered = parseStyleRules(requireSheet(document, 'toolcrib-root-variables').textContent!).filter(
    r => r.context.length > 0 && r.declarations.some(([p]) => p.startsWith('--ai-padding-')),
  );
  if (typeof params.paddingMode === 'object') expect(tiered.length, `${step}: padding tiers`).toBeGreaterThan(0);
  else expect(tiered, `${step}: no padding tier`).toEqual([]);
  expect(findSheet(document, 'toolcrib-responsive-theme'), `${step}: no responsive sheet`).toBeNull();
}

describe('C2: a theme change after mount reaches every dynamic sheet', () => {
  it('root variables and contrast domains follow; the responsive tiers go and come back', () => {
    const responsive = { base: 'sm', lg: 'lg' };
    let params: Params = { paddingMode: responsive };
    const { view, theme } = renderWithTheme(params);
    expectDynamicSheets(params, 'initial');

    params = { ...params, baseColor: { h: 10, s: 80, v: 70 } };
    act(() => theme().setBaseColor({ h: 10, s: 80, v: 70 }));
    expectDynamicSheets(params, 'base color');

    params = { ...params, isDarkMode: true, paddingMode: 'md' };
    act(() => {
      theme().setDarkMode(true);
      theme().setPaddingMode('md');
    });
    expectDynamicSheets(params, 'dark, padding no longer responsive');

    params = { ...params, paddingMode: responsive };
    act(() => theme().setPaddingMode(responsive as never));
    expectDynamicSheets(params, 'responsive again');

    // A dynamic sheet is a plain element, never a hoisted (immutable) one.
    for (const id of ['toolcrib-root-variables', 'toolcrib-contrast-domains']) {
      const el = requireSheet(document, id);
      expect(el.hasAttribute('data-href') || el.hasAttribute('data-precedence'), id).toBe(false);
    }
    view.unmount();
  });

  it('emits theme:changed with the live parameters, palette and variables, on mount and on a change', async () => {
    type Payload = { parameters: unknown; palette: unknown; cssVariables: Record<string, string> };
    const events: Array<{ payload: Payload; sheet: string }> = [];
    // The sheet is read inside the listener: the new text is already in the document.
    const off = aiBus.on('theme:changed', payload => {
      events.push({ payload, sheet: findSheet(document, 'toolcrib-root-variables')?.textContent ?? '' });
    });
    try {
      const { view, theme } = renderWithTheme({});
      await act(async () => {});
      const expectLast = (step: string) => {
        expect(events.length, step).toBeGreaterThan(0);
        const { payload, sheet } = events[events.length - 1];
        expect(payload.parameters, step).toEqual(theme().parameters);
        expect(payload.palette, step).toEqual(theme().palette);
        expect(payload.cssVariables, step).toEqual(theme().cssVariables);
        expect(sheet, step).toContain(`--ai-color-primary: ${payload.cssVariables['--ai-color-primary']};`);
      };
      expectLast('mount');
      const mounted = events.length;
      act(() => theme().setBaseColor({ h: 10, s: 80, v: 70 }));
      await act(async () => {});
      expect(events.length).toBeGreaterThan(mounted);
      expectLast('after a change');
      view.unmount();
    } finally {
      off();
    }
  });

  it('writes no theme variable inline on <html>', async () => {
    document.documentElement.removeAttribute('style');
    const { view, theme } = renderWithTheme({});
    act(() => theme().setBaseColor({ h: 10, s: 80, v: 70 }));
    await act(async () => {});
    expect(document.documentElement.getAttribute('style') ?? '').not.toContain('--ai-');
    view.unmount();
  });
});

describe("C2: after a server/client parameter mismatch the client's text stands", () => {
  const SERVER = { baseColor: { h: 150, s: 70, v: 40 }, isDarkMode: false, paddingMode: { base: 'sm', lg: 'lg' } };

  it('with matching parameters hydration assigns nothing: the server text nodes stay', async () => {
    const element = (
      <ThemeProvider initialParameters={SERVER as never}>
        <p>child</p>
      </ThemeProvider>
    );
    const container = document.createElement('div');
    container.innerHTML = renderToString(element);
    document.body.appendChild(container);
    const ids = [...PROVIDER_SHEETS, ...FIRST_PAINT_SHEETS];
    const nodes = ids.map(id => requireSheet(container, id).firstChild);
    let root: ReturnType<typeof hydrateRoot> | undefined;
    await act(async () => {
      root = hydrateRoot(container, element);
    });
    ids.forEach((id, i) => expect(requireSheet(container, id).firstChild === nodes[i], id).toBe(true));
    act(() => root!.unmount());
    container.remove();
  });

  it.each([
    ['another color and mode', { baseColor: { h: 10, s: 80, v: 70 }, isDarkMode: true, paddingMode: { base: 'md', xl: 'xl' } }],
    ['no responsive tier on the client', { baseColor: { h: 10, s: 80, v: 70 }, isDarkMode: true, paddingMode: 'md' }],
  ])('%s', async (_name, client) => {
    const make = (params: Params) => (
      <ThemeProvider initialParameters={params as never}>
        <p>child</p>
      </ThemeProvider>
    );
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const container = document.createElement('div');
    let root: ReturnType<typeof hydrateRoot> | undefined;
    try {
      container.innerHTML = renderToString(make(SERVER));
      document.body.appendChild(container);
      // The premise: the server HTML itself carries the server's root variables.
      expect(requireSheet(container, 'toolcrib-root-variables').textContent).toBe(computeServerThemeCSS(SERVER as never).rootVariablesCSS);
      await act(async () => {
        root = hydrateRoot(container, make(client), { onRecoverableError: () => {} });
      });
    } finally {
      spy.mockRestore();
    }
    expectDynamicSheets(client, 'after hydration');
    act(() => root!.unmount());
    container.remove();
  });
});
