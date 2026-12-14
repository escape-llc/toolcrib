/**
 * Issue #1303, the `targetDocument` path (contract C2, C4; laws T72, T76):
 * the same text is written into that document by the writer, nothing is
 * rendered in the tree or written into the outer document, component sheets go
 * to that document's head once per id, and a theme change updates the text in
 * place.
 *
 * Sources outside the code: contract C2 and C4 (with amendment 1: a write
 * replaces the text when it changes for an id); React's effect order; CSP
 * Level 3.
 */
import { describe, it, expect } from 'vitest';
import { useLayoutEffect } from 'react';
import { render, renderHook, act } from '@testing-library/react';
import { ThemeProvider, useTheme } from '../theme/themeContext';
import { computeServerThemeCSS } from '../theme/serverThemeCSS';
import { Stepper } from '../components/Stepper/Stepper';
import {
  PROVIDER_SHEETS,
  FIRST_PAINT_SHEETS,
  SERVER_FIELD_BY_SHEET,
  findSheet,
  parseStyleRules,
  requireSheet,
  toolkitStyles,
} from './testUtils/documentStyles';

const PARAMS = { paddingMode: { base: 'sm', lg: 'lg' } };
const ALL = [...PROVIDER_SHEETS, ...FIRST_PAINT_SHEETS, 'toolcrib-stepper-styles'];

const steps = () => <Stepper steps={[{ id: 'a', label: 'A', content: 'a' }]} />;

const newDoc = () => document.implementation.createHTMLDocument('other');

describe('targetDocument path', () => {
  it('T72: every sheet is in that document before any layout effect', () => {
    const doc = newDoc();
    const absent: string[] = ['probe did not run'];
    const Probe = () => {
      useLayoutEffect(() => {
        absent.length = 0;
        absent.push(...ALL.filter(id => !findSheet(doc, id)?.textContent));
      }, []);
      return null;
    };
    const view = render(
      <ThemeProvider targetDocument={doc} initialParameters={PARAMS as never}>
        <Probe />
        {steps()}
      </ThemeProvider>
    );
    expect(absent).toEqual([]);
    view.unmount();
  });

  it('the same text goes into that document; nothing into the tree or the outer document', () => {
    const doc = newDoc();
    const view = render(
      <ThemeProvider targetDocument={doc} initialParameters={PARAMS as never}>
        {steps()}
        {steps()}
      </ThemeProvider>
    );
    const server = computeServerThemeCSS(PARAMS as never) as unknown as Record<string, string>;
    for (const [id, field] of Object.entries(SERVER_FIELD_BY_SHEET)) {
      expect(requireSheet(doc, id).textContent, id).toBe(server[field]);
      expect(requireSheet(doc, id).parentElement, id).toBe(doc.head);
    }
    for (const id of ALL) expect(doc.querySelectorAll(`style[id="${id}"], style[data-href~="${id}"]`), id).toHaveLength(1);
    expect(toolkitStyles(view.container)).toEqual([]);
    expect(ALL.filter(id => findSheet(document, id))).toEqual([]);
    expect(doc.documentElement.getAttribute('style') ?? '').not.toContain('--ai-');
    view.unmount();
  });

  it('a second document gets its own component sheet (once per id is per document)', () => {
    const first = newDoc();
    const second = newDoc();
    const view = render(
      <>
        <ThemeProvider targetDocument={first}>{steps()}</ThemeProvider>
        <ThemeProvider targetDocument={second}>{steps()}</ThemeProvider>
      </>
    );
    requireSheet(first, 'toolcrib-stepper-styles');
    requireSheet(second, 'toolcrib-stepper-styles');
    view.unmount();
  });

  it('with a nonce every style element written there carries it', () => {
    const doc = newDoc();
    const view = render(
      <ThemeProvider targetDocument={doc} nonce="n-1303">
        {steps()}
      </ThemeProvider>
    );
    requireSheet(doc, 'toolcrib-root-variables');
    requireSheet(doc, 'toolcrib-stepper-styles');
    expect(toolkitStyles(doc).filter(s => s.nonce !== 'n-1303').map(s => s.id)).toEqual([]);
    view.unmount();
  });

  it.each([
    ['no nonce', undefined],
    ['an empty nonce', ''],
  ])('with %s no style element written there has one', (_name, nonce) => {
    const doc = newDoc();
    const view = render(
      <ThemeProvider targetDocument={doc} nonce={nonce}>
        {steps()}
      </ThemeProvider>
    );
    requireSheet(doc, 'toolcrib-root-variables');
    requireSheet(doc, 'toolcrib-stepper-styles');
    expect(toolkitStyles(doc).filter(s => s.nonce || s.getAttribute('nonce')).map(s => s.id)).toEqual([]);
    view.unmount();
  });

  it('a theme change updates the dynamic sheets in place; the responsive tiers leave and re-enter the root sheet', () => {
    const doc = newDoc();
    const view = renderHook(() => useTheme(), {
      wrapper: ({ children }) => (
        <ThemeProvider targetDocument={doc} initialParameters={PARAMS as never}>
          {children}
        </ThemeProvider>
      ),
    });
    const theme = () => view.result.current;
    const rootEl = requireSheet(doc, 'toolcrib-root-variables');

    const expectSheets = (params: Record<string, unknown>, step: string) => {
      const server = computeServerThemeCSS(params as never) as unknown as Record<string, string | null>;
      expect(requireSheet(doc, 'toolcrib-root-variables').textContent, step).toBe(server.rootVariablesCSS);
      expect(requireSheet(doc, 'toolcrib-contrast-domains').textContent, step).toBe(server.contrastDomainsCSS);
      // L-one-sheet (#1308 A10): no separate responsive sheet; the tiers are @media blocks of the root sheet.
      expect(findSheet(doc, 'toolcrib-responsive-theme'), step).toBeNull();
      const tiered = parseStyleRules(requireSheet(doc, 'toolcrib-root-variables').textContent!).filter(
        r => r.context.length > 0 && r.declarations.some(([p]) => p.startsWith('--ai-padding-')),
      );
      if (typeof params.paddingMode === 'object') expect(tiered.length, step).toBeGreaterThan(0);
      else expect(tiered, step).toEqual([]);
    };

    let params: Record<string, unknown> = { ...PARAMS, baseColor: { h: 10, s: 80, v: 70 }, paddingMode: 'md' };
    act(() => {
      theme().setBaseColor({ h: 10, s: 80, v: 70 });
      theme().setPaddingMode('md');
    });
    expectSheets(params, 'changed, not responsive');
    expect(requireSheet(doc, 'toolcrib-root-variables')).toBe(rootEl);

    params = { ...params, paddingMode: PARAMS.paddingMode };
    act(() => theme().setPaddingMode(PARAMS.paddingMode as never));
    expectSheets(params, 'responsive again');
    view.unmount();
  });
});
