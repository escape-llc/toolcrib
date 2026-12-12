/**
 * #1262 (part 2a of #1252): delivery of the contrast-domain stylesheet.
 *
 * Contract (#1262, "Delivery"):
 *  - a new module without `'use client'` (like `livingColorStyles.ts`) exports the style id and a pure builder, tagged
 *    `@barrelExport`, with no module-scope side effects;
 *  - `computeServerThemeCSS` returns the text as a new string field `contrastDomainsCSS`, identical to the client's;
 *  - `ThemeProvider` injects the text with `upsertGlobalStyle` (provider `nonce`, `targetDocument`) whenever the theme
 *    changes, the same way the responsive sheet is injected.
 * Sources outside the code: HTML Standard (a nonce is carried by the element's `nonce` IDL property); the contract above.
 * (The dedupe against a server-rendered tag is in `themeContext.test.tsx`; the e2e allowlist is `e2e/csp-nonce.spec.ts`;
 * the no-`@property` rule is in `scaleCspSsr.test.tsx`.)
 *
 * API designed by these tests: `src/theme/contrastDomains.ts` exports `TOOLCRIB_CONTRAST_DOMAINS_STYLE_ID`
 * (`'toolcrib-contrast-domains'`), `buildContrastDomainsCSS(palette, isDarkMode, surfaceContrast?)` and
 * `contrastDomainRule(domain, background, palette, isDarkMode, surfaceContrast?)`.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { render, renderHook, act } from '@testing-library/react';
import { ThemeProvider, useTheme } from '../theme/themeContext';
import { computeServerThemeCSS } from '../theme/serverThemeCSS';
import { generateHarmonyPalette } from '../theme/harmonies';
import { defaultParameters } from '../theme/defaultParameters';
import * as contrastDomains from '../theme/contrastDomains';

const ID = 'toolcrib-contrast-domains';
const serverText = (p: object) => (computeServerThemeCSS(p) as unknown as { contrastDomainsCSS: string }).contrastDomainsCSS;

const INITIAL = { baseColor: { h: 150, s: 80, v: 70 }, harmonyMode: 'triadic' as const, isDarkMode: true, surfaceContrast: 'lg' as const };

function reset() {
  document.documentElement.removeAttribute('style');
}

describe('module: no side effects at import, no directive, tagged for the barrel', () => {
  it('importing the module put no <style> in the document', () => {
    // `contrastDomains` is imported at the top of this file; nothing may have run at import time.
    expect(document.getElementById(ID)).toBeNull();
    expect(document.head.querySelectorAll('style')).toHaveLength(0);
  });

  it('exports the style id and the two builders', () => {
    expect(contrastDomains.TOOLCRIB_CONTRAST_DOMAINS_STYLE_ID).toBe(ID);
    expect(typeof contrastDomains.buildContrastDomainsCSS).toBe('function');
    expect(typeof contrastDomains.contrastDomainRule).toBe('function');
  });

  it('the builder is pure: same inputs, same text, and no document access needed', () => {
    const palette = generateHarmonyPalette(defaultParameters);
    const a = contrastDomains.buildContrastDomainsCSS(palette, false, 'md');
    const b = contrastDomains.buildContrastDomainsCSS(palette, false, 'md');
    expect(a).toBe(b);
    expect(a.length).toBeGreaterThan(1000);
    expect(document.getElementById(ID)).toBeNull();
  });

  it('the source file has no \'use client\' line and carries @barrelExport; the barrel re-exports it', () => {
    const src = readFileSync(join(import.meta.dirname, '..', 'theme', 'contrastDomains.ts'), 'utf8');
    expect(/^\s*['"]use client['"];?\s*$/m.test(src), "a 'use client' directive line").toBe(false);
    expect(src).toContain('@barrelExport');
    const barrel = readFileSync(join(import.meta.dirname, '..', 'index.ts'), 'utf8');
    expect(barrel).toContain("./theme/contrastDomains'");
  });
});

describe('server field', () => {
  it('computeServerThemeCSS has a contrastDomainsCSS string equal to the builder\'s text for the same input', () => {
    const params = { ...defaultParameters };
    const out = computeServerThemeCSS(params) as unknown as Record<string, unknown>;
    expect(typeof out.contrastDomainsCSS).toBe('string');
    expect(out.contrastDomainsCSS).toBe(
      contrastDomains.buildContrastDomainsCSS(generateHarmonyPalette(params), params.isDarkMode, params.surfaceContrast)
    );
  });
});

describe('ThemeProvider injects the stylesheet (nonce, targetDocument, upsert on theme change)', () => {
  beforeEach(reset);
  afterEach(reset);

  it('creates one <style id="toolcrib-contrast-domains"> with the provider nonce and exactly the server text', () => {
    render(<ThemeProvider nonce="n-1262" initialParameters={INITIAL}><div>x</div></ThemeProvider>);
    const el = document.getElementById(ID) as HTMLStyleElement | null;
    expect(el, `#${ID}`).not.toBeNull();
    expect(el!.tagName).toBe('STYLE');
    expect(el!.nonce).toBe('n-1262');
    expect(el!.textContent).toBe(serverText(INITIAL));
    expect(document.querySelectorAll(`#${ID}`)).toHaveLength(1);
  });

  it('has no nonce when the provider has none', () => {
    render(<ThemeProvider initialParameters={INITIAL}><div>x</div></ThemeProvider>);
    const el = document.getElementById(ID) as HTMLStyleElement;
    expect(el).not.toBeNull();
    expect(el.nonce || '').toBe('');
  });

  it('goes into targetDocument, not the global document', () => {
    const other = document.implementation.createHTMLDocument('other');
    render(<ThemeProvider nonce="n-1262" targetDocument={other} initialParameters={INITIAL}><div>x</div></ThemeProvider>);
    const el = other.getElementById(ID) as HTMLStyleElement | null;
    expect(el, 'style in targetDocument').not.toBeNull();
    expect(el!.nonce).toBe('n-1262');
    expect(el!.textContent).toBe(serverText(INITIAL));
    expect(document.getElementById(ID)).toBeNull();
  });

  // Two providers on one document is unsupported (#1303 contract C2): each
  // renders its own sheets, so the count is per provider.
  it('a re-render still leaves one tag', () => {
    const a = render(<ThemeProvider initialParameters={INITIAL}><div>a</div></ThemeProvider>);
    a.rerender(<ThemeProvider initialParameters={INITIAL}><div>b</div></ThemeProvider>);
    a.rerender(<ThemeProvider initialParameters={INITIAL}><div>c</div></ThemeProvider>);
    expect(document.querySelectorAll(`#${ID}`)).toHaveLength(1);
  });

  it('every theme change updates the same tag to the server text of the new parameters', () => {
    const { result } = renderHook(() => useTheme(), {
      wrapper: ({ children }) => <ThemeProvider nonce="n-1262" initialParameters={INITIAL}>{children}</ThemeProvider>,
    });
    const el = document.getElementById(ID) as HTMLStyleElement;
    expect(el).not.toBeNull();
    const seen = new Set<string>([el.textContent ?? '']);
    let params: Record<string, unknown> = { ...INITIAL };

    const step = (label: string, change: () => void, patch: Record<string, unknown>) => {
      act(change);
      params = { ...params, ...patch };
      const now = document.getElementById(ID) as HTMLStyleElement;
      expect(document.querySelectorAll(`#${ID}`), label).toHaveLength(1);
      expect(now, `${label}: same element is updated in place`).toBe(el);
      expect(now.nonce, label).toBe('n-1262');
      expect(now.textContent, label).toBe(serverText(params));
      seen.add(now.textContent ?? '');
    };

    step('light mode', () => result.current.setDarkMode(false), { isDarkMode: false });
    step('base color', () => result.current.setBaseColor({ h: 20, s: 90, v: 60 }), { baseColor: { h: 20, s: 90, v: 60 } });
    step('harmony', () => result.current.setHarmonyMode('tetradic'), { harmonyMode: 'tetradic' });
    step('surface contrast', () => result.current.setSurfaceContrast('sm'), { surfaceContrast: 'sm' });
    // Each of the four changes really changed the text (the checks above would otherwise be vacuous).
    expect(seen.size).toBe(5);
  });
});
