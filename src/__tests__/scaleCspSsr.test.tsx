/**
 * #1204 -- the scale core under CSP and SSR (owner requirement).
 * Oracles: HTML Standard (a nonce is carried by the element's `nonce` IDL
 * property; `<style>` is raw text ended by the first `</style`), CSS Syntax L3
 * (`;` ends a declaration, `}` a block), React's documented hydration contract
 * (no recoverable error for matching markup), the arbiter rulings on #1204
 * (server output has the variables in rootVariablesCSS and NO scaleCSS field),
 * and the #1303 contract (the provider renders every sheet, the @property one
 * under `toolcrib-scale` included, so it is in server HTML).
 */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, act } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { hydrateRoot } from 'react-dom/client';
import { ThemeProvider, TOOLCRIB_SCALE_STYLE_ID } from '../theme/themeContext';
import { computeServerThemeCSS } from '../theme/serverThemeCSS';
import { scaleVariables, scaleInitialValuesCSS } from '../theme/scale';
import { rootVar, parseHTML, requireSheet } from './testUtils/documentStyles';

const STYLE_ID = 'toolcrib-scale';

function resetDocument() {
  document.documentElement.removeAttribute('style');
}

describe('scale style tag under CSP (jsdom)', () => {
  afterEach(resetDocument);

  it('the exported id is the literal the e2e CSP spec checks', () => {
    expect(TOOLCRIB_SCALE_STYLE_ID).toBe(STYLE_ID);
  });

  it('carries the provider nonce on the #toolcrib-scale style element', () => {
    resetDocument();
    render(<ThemeProvider nonce="n-1204"><div>x</div></ThemeProvider>);
    const el = document.getElementById(STYLE_ID) as HTMLStyleElement | null;
    expect(el).not.toBeNull();
    expect(el!.tagName).toBe('STYLE');
    expect(el!.nonce).toBe('n-1204');
    expect(el!.textContent).toContain('@property --ai-scale');
  });

  it('has no nonce when the provider has none', () => {
    resetDocument();
    render(<ThemeProvider><div>x</div></ThemeProvider>);
    const el = document.getElementById(STYLE_ID) as HTMLStyleElement;
    expect(el).not.toBeNull();
    expect(el.nonce || '').toBe('');
  });

  // Two providers on one document is unsupported (#1303 contract C2): each
  // renders its own sheets, so the count is per provider.
  it('rendering twice does not create a second tag', () => {
    resetDocument();
    const a = render(<ThemeProvider nonce="n-1204"><div>a</div></ThemeProvider>);
    a.rerender(<ThemeProvider nonce="n-1204"><div>b</div></ThemeProvider>);
    a.rerender(<ThemeProvider nonce="n-1204" initialParameters={{ scale: 2 }}><div>c</div></ThemeProvider>);
    expect(document.querySelectorAll(`#${STYLE_ID}`)).toHaveLength(1);
  });

  it('the scale path adds no inline style attribute to the provider tree or its style tag', () => {
    resetDocument();
    const { container } = render(<ThemeProvider nonce="n-1204" initialParameters={{ scale: 1.5 }}><div>x</div></ThemeProvider>);
    // CSP forbids style="" attributes without unsafe-inline; the variables go
    // in the nonced root sheet.
    expect(container.querySelectorAll('[style]')).toHaveLength(0);
    expect(document.getElementById(STYLE_ID)!.hasAttribute('style')).toBe(false);
  });
});

describe('scale under SSR', () => {
  afterEach(resetDocument);

  const STEPS_AND_UNITS = Object.keys(scaleVariables());

  it('renderToString with a scale parameter does not throw and emits the scale sheet', () => {
    // useLayoutEffect-style warnings are an SSR asymmetry, not a failure: scope
    // the spy to the server render only and restore it (AGENTS.md act()/SSR case 3).
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    let html = '';
    try {
      html = renderToString(
        <ThemeProvider initialParameters={{ scale: 1.25 }}><p>child-1204</p></ThemeProvider>
      );
    } finally {
      spy.mockRestore();
    }
    expect(html).toContain('child-1204');
    const server = parseHTML(html);
    expect(requireSheet(server, STYLE_ID).textContent).toBe(scaleInitialValuesCSS());
    expect(requireSheet(server, 'toolcrib-root-variables').textContent).toMatch(/--ai-scale:\s*1\.25;/);
  });

  it('computeServerThemeCSS carries --ai-scale and every step/unit variable, with no scaleCSS field', () => {
    const out = computeServerThemeCSS({ scale: 1.25 });
    expect(out.rootVariablesCSS).toMatch(/--ai-scale:\s*1\.25;/);
    expect(STEPS_AND_UNITS.length).toBeGreaterThan(10);
    for (const name of STEPS_AND_UNITS) {
      expect(out.rootVariablesCSS, name).toContain(`${name}:`);
    }
    expect(Object.keys(out)).not.toContain('scaleCSS');
    for (const v of Object.values(out)) {
      if (typeof v === 'string') expect(v).not.toContain('@property');
    }
  });

  // #1262 (T55): the contrast-domain stylesheet is a new string field and, like every
  // other server field, carries no @property rule (those are client-injected only).
  it('#1262: computeServerThemeCSS has a contrastDomainsCSS string with no @property rule', () => {
    const out = computeServerThemeCSS({ scale: 1.25 }) as unknown as Record<string, unknown>;
    expect(typeof out.contrastDomainsCSS, 'contrastDomainsCSS must be a string field').toBe('string');
    expect((out.contrastDomainsCSS as string).length).toBeGreaterThan(0);
    expect(out.contrastDomainsCSS).not.toContain('@property');
  });

  it.each([
    ['NaN', NaN],
    ['-1', -1],
    ['0', 0],
    ['Infinity', Infinity],
    ['hostile string', '1;}</style><script>x</script>' as unknown as number],
  ])('hostile scale %s resolves to the default and stays inert', (_n, bad) => {
    const css = computeServerThemeCSS({ scale: bad }).rootVariablesCSS;
    expect(css).toMatch(/--ai-scale:\s*1;/);
    expect(css).not.toContain('</style');
    expect(css).not.toContain('<script');
    // the whole output is exactly one root block; no `}` other than its closer,
    // and every declaration line ends with a single `;` and has none inside.
    const lines = css.split('\n');
    expect(lines[0]).toBe(':where(:root) {');
    expect(lines[lines.length - 1]).toBe('}');
    expect(css.indexOf('}')).toBe(css.length - 1);
    for (const line of lines.slice(1, -1)) {
      expect(line).toMatch(/^ {2}--[\w-]+: [^;{}<>]*;$/);
    }
  });
});

describe('scale hydration', () => {
  afterEach(resetDocument);

  it('hydrates server markup with no recoverable error and --ai-scale lands on :root', async () => {
    const make = () => (
      <ThemeProvider initialParameters={{ scale: 1.25 }}><p>child-1204</p></ThemeProvider>
    );
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    let html = '';
    try {
      html = renderToString(make());
    } finally {
      spy.mockRestore();
    }
    const container = document.createElement('div');
    container.innerHTML = html;
    document.body.appendChild(container);
    const complaints: string[] = [];
    const errSpy = vi.spyOn(console, 'error').mockImplementation((...a: unknown[]) => {
      complaints.push(a.map(String).join(' '));
    });
    let root: ReturnType<typeof hydrateRoot> | undefined;
    try {
      await act(async () => {
        root = hydrateRoot(container, make(), { onRecoverableError: e => complaints.push(String(e)) });
      });
      await act(async () => { await new Promise(r => setTimeout(r, 20)); });
    } finally {
      errSpy.mockRestore();
    }
    expect(complaints).toEqual([]);
    expect(container.textContent).toContain('child-1204');
    expect(rootVar('--ai-scale')).toBe('1.25');
    expect(document.querySelectorAll(`#${STYLE_ID}`)).toHaveLength(1);
    act(() => root!.unmount());
    container.remove();
  });
});
