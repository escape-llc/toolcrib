import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import { render, renderHook, act } from '@testing-library/react';
import {
  ThemeProvider,
  useTheme,
  TOOLCRIB_TYPOGRAPHY_BASE_STYLE_ID,
  TOOLCRIB_LINK_STYLE_ID,
  TOOLCRIB_RESPONSIVE_STYLE_ID,
  TOOLCRIB_THEME_TRANSITIONS_STYLE_ID,
  TOOLCRIB_SCROLLBAR_STYLE_ID,
} from '../theme/themeContext';
import { computeServerThemeCSS } from '../theme/serverThemeCSS';
import { TOOLCRIB_SHARED_KEYFRAMES_STYLE_ID } from '../theme/animationKeyframes';
import { generateHarmonyPalette } from '../theme/harmonies';
import { hsvToCSS } from '../theme/hsv';

describe('ThemeProvider targetDocument', () => {
  afterEach(() => {
    // Provider effects only ever set custom properties (--ai-*), never
    // remove them — clean the real document between tests so one test's
    // injected values can't leak into another's assertions.
    document.documentElement.removeAttribute('style');
  });

  it('injects CSS variables onto the global document by default', () => {
    render(
      <ThemeProvider>
        <div>content</div>
      </ThemeProvider>
    );

    expect(document.documentElement.style.getPropertyValue('--ai-font-size-base')).not.toBe('');
  });

  // Regression: targetDocument didn't exist — the effect always wrote to
  // the bare global `document`, so a second ThemeProvider instance
  // portaled into a different Document (e.g. an <iframe>'s own
  // contentDocument, for a "live" embedded demo) would inject its CSS
  // variables onto the *outer* page's <html> instead of its own, fighting
  // with whichever ThemeProvider already owns that outer page.
  it('injects CSS variables onto targetDocument instead, leaving the global document untouched', () => {
    const otherDoc = document.implementation.createHTMLDocument('other');

    render(
      <ThemeProvider targetDocument={otherDoc}>
        <div>content</div>
      </ThemeProvider>
    );

    expect(otherDoc.documentElement.style.getPropertyValue('--ai-font-size-base')).not.toBe('');
    expect(document.documentElement.style.getPropertyValue('--ai-font-size-base')).toBe('');
  });
});

// Issue #625: react-aria-components injects its own <style> and reads its
// nonce only from a <meta name="csp-nonce"> in the document head. React
// Aria skips that injection under NODE_ENV=test, so the end-to-end proof
// is e2e/csp-nonce.spec.ts's enforced production-build test; this covers
// the provider's half of the contract.
describe('ThemeProvider csp-nonce meta for react-aria (issue #625)', () => {
  const metas = (doc: Document = document) => doc.head.querySelectorAll('meta[name="csp-nonce"]');
  afterEach(() => metas().forEach(m => m.remove()));

  it('publishes the configured nonce as <meta name="csp-nonce"> and removes it on unmount', () => {
    const { unmount } = render(
      <ThemeProvider nonce="nonce-625">
        <div>content</div>
      </ThemeProvider>
    );
    expect(metas()).toHaveLength(1);
    expect(metas()[0].getAttribute('content')).toBe('nonce-625');
    unmount();
    expect(metas()).toHaveLength(0);
  });

  it('adds nothing when no nonce is configured', () => {
    render(
      <ThemeProvider>
        <div>content</div>
      </ThemeProvider>
    );
    expect(metas()).toHaveLength(0);
  });

  it("leaves a consumer's own csp-nonce meta alone rather than adding a second one", () => {
    const own = document.createElement('meta');
    own.setAttribute('name', 'csp-nonce');
    own.setAttribute('content', 'consumer-nonce');
    document.head.appendChild(own);
    const { unmount } = render(
      <ThemeProvider nonce="nonce-625">
        <div>content</div>
      </ThemeProvider>
    );
    expect(metas()).toHaveLength(1);
    expect(metas()[0].getAttribute('content')).toBe('consumer-nonce');
    unmount();
    expect(metas()).toHaveLength(1);
  });

  it('publishes into targetDocument, not the global document', () => {
    const otherDoc = document.implementation.createHTMLDocument('other');
    render(
      <ThemeProvider nonce="nonce-625" targetDocument={otherDoc}>
        <div>content</div>
      </ThemeProvider>
    );
    expect(metas(otherDoc)).toHaveLength(1);
    expect(metas()).toHaveLength(0);
  });
});

// Regression coverage for the slice-state consolidation: ThemeProviderProps
// used to expose 28 separate `initial<X>State` props, one per registered
// slice. This verifies the single `initialSliceStates` prop that replaced
// them actually seeds each named slice's state, merged with that slice's
// own defaults for any field the override didn't specify.
describe('ThemeProvider initialSliceStates', () => {
  it('seeds multiple slices from one prop, merging each with its own defaults', () => {
    const { result } = renderHook(() => useTheme(), {
      wrapper: ({ children }) => (
        <ThemeProvider initialSliceStates={{ drawer: { extent: 'lg' }, accordion: { variant: 'bordered' } }}>
          {children}
        </ThemeProvider>
      ),
    });

    expect(result.current.sliceStates.drawer.extent).toBe('lg');
    // Fields not named in the override still fall back to the slice's own default.
    expect(result.current.sliceStates.drawer.position).toBe('right');
    expect(result.current.sliceStates.accordion.variant).toBe('bordered');
  });

  it('leaves every slice at its own default when initialSliceStates is omitted', () => {
    const { result } = renderHook(() => useTheme(), { wrapper: ThemeProvider });

    expect(result.current.sliceStates.drawer.extent).toBe('md');
    expect(result.current.sliceStates.accordion.variant).toBe('cards');
  });
});

// Phase 2 regression coverage: ThemeContextType used to expose 28
// separately-named fields (tableState, drawerState, ...) each with its own
// hand-written setter. Both collapsed into one sliceStates record + one
// generic setSliceState -- this verifies the generic setter actually
// updates the right slice, merges with (rather than replacing) that
// slice's other fields, and leaves every other slice untouched.
describe('ThemeProvider setSliceState', () => {
  it('patches one named slice, merging with its other fields, without touching any other slice', () => {
    const { result } = renderHook(() => useTheme(), { wrapper: ThemeProvider });

    act(() => {
      result.current.setSliceState('drawer', { extent: 'lg' });
    });

    expect(result.current.sliceStates.drawer.extent).toBe('lg');
    // Untouched fields on the same slice survive the patch.
    expect(result.current.sliceStates.drawer.position).toBe('right');
    // A different slice is completely unaffected.
    expect(result.current.sliceStates.accordion.variant).toBe('cards');
  });
});

// SSR-safe theme injection: computeServerThemeCSS mirrors ThemeProvider's
// own computation (same private defaults, same pure helpers) so a
// consumer's SSR framework can render the same CSS synchronously, before
// hydration — closing the flash-of-unstyled-content gap the client-only
// injection effects leave otherwise.
describe('computeServerThemeCSS', () => {
  it('produces the same --ai-font-size-base a real mounted ThemeProvider injects, for default parameters', () => {
    const { rootVariablesCSS } = computeServerThemeCSS();

    render(
      <ThemeProvider>
        <div>content</div>
      </ThemeProvider>
    );
    const mounted = document.documentElement.style.getPropertyValue('--ai-font-size-base');
    document.documentElement.removeAttribute('style');

    expect(mounted).not.toBe('');
    expect(rootVariablesCSS).toContain(`--ai-font-size-base: ${mounted};`);
  });

  it('reflects a custom baseColor, matching generateHarmonyPalette called directly', () => {
    const baseColor = { h: 30, s: 80, v: 90 };
    const { rootVariablesCSS } = computeServerThemeCSS({ baseColor });

    const expectedPrimary = hsvToCSS(generateHarmonyPalette({
      baseColor,
      harmonyMode: 'analogous',
      hueSpread: 30,
      darkenLightenFactor: 1.0,
      saturationFactor: 1.0,
      paddingMode: 'md',
      marginMode: 'md',
      cornerRadiusMode: 'md',
      isDarkMode: false,
    }).primary);

    expect(rootVariablesCSS).toContain(`--ai-color-primary: ${expectedPrimary};`);
    expect(rootVariablesCSS).not.toContain(hsvToCSS(generateHarmonyPalette({
      baseColor: { h: 217, s: 76, v: 96 },
      harmonyMode: 'analogous',
      hueSpread: 30,
      darkenLightenFactor: 1.0,
      saturationFactor: 1.0,
      paddingMode: 'md',
      marginMode: 'md',
      cornerRadiusMode: 'md',
      isDarkMode: false,
    }).primary));
  });

  it('emits a non-null responsiveCSS with a real @media block, and excludes those keys from rootVariablesCSS, for a responsive paddingMode', () => {
    const { rootVariablesCSS, responsiveCSS } = computeServerThemeCSS({
      paddingMode: { base: 'xs', lg: 'xl' },
    });

    expect(responsiveCSS).not.toBeNull();
    expect(responsiveCSS).toContain('@media (min-width: 1024px)');
    // Padding-owned keys must not be *declared* in rootVariablesCSS — an
    // inline value there would permanently win the cascade over any
    // @media rule, same reasoning as the provider's own injection effect.
    // Anchored to a real declaration (line start, before the colon), not a
    // blind substring match: other slices legitimately *reference*
    // --ai-padding-sm as a var() fallback (e.g. --ai-table-cell-padding),
    // which isn't the same thing as padding's own key being declared here.
    expect(rootVariablesCSS).not.toMatch(/^\s*--ai-padding-\w+:/m);
  });

  it('returns responsiveCSS: null when nothing is under responsive control', () => {
    const { responsiveCSS } = computeServerThemeCSS();
    expect(responsiveCSS).toBeNull();
  });

  it('does not crash when initialParameters omits marginMode entirely, and behaves as "md"', () => {
    const withoutMargin = computeServerThemeCSS({ baseColor: { h: 200, s: 50, v: 80 } });
    const explicitMd = computeServerThemeCSS({ baseColor: { h: 200, s: 50, v: 80 }, marginMode: 'md' });

    expect(withoutMargin.rootVariablesCSS).toBe(explicitMd.rootVariablesCSS);
  });

  // Issue #353: scrollbarCSS applies the modern scrollbar-color property
  // ambiently at :root, referencing the palette-derived
  // --ai-color-scrollbar-thumb/--ai-color-scrollbar-track variables (both already
  // present in rootVariablesCSS, same as every other palette variable).
  // Deliberately does NOT also set scrollbar-width -- Gemini's PR review
  // correctly flagged an earlier `scrollbar-width: thin` here as a real,
  // global WCAG Target Size regression with no opt-out (see
  // TOOLCRIB_SCROLLBAR_CSS's own doc comment); scrollbar-color alone
  // already closes the "default light scrollbar in a dark UI" gap this
  // issue exists for.
  it('includes scrollbarCSS applying scrollbar-color at :root, without shrinking scrollbar-width', () => {
    const { rootVariablesCSS, scrollbarCSS } = computeServerThemeCSS();

    expect(scrollbarCSS).toContain(':root');
    expect(scrollbarCSS).toContain('scrollbar-color: var(--ai-color-scrollbar-thumb');
    expect(scrollbarCSS).not.toContain('scrollbar-width');
    expect(rootVariablesCSS).toMatch(/--ai-color-scrollbar-thumb:/);
    expect(rootVariablesCSS).toMatch(/--ai-color-scrollbar-track:/);
  });
});

// The id the #1262 contrast-domain sheet is injected under (e2e/csp-nonce.spec.ts allowlists the same literal;
// contrastDomains.delivery.test.tsx checks the exported constant equals it).
const CONTRAST_DOMAINS_STYLE_ID = 'toolcrib-contrast-domains';

describe('computeServerThemeCSS hydration safety', () => {
  // Also a beforeEach, not just afterEach: earlier tests in this file mount
  // a real <ThemeProvider>, whose own effects inject these same ids and
  // (correctly, by design — injectGlobalStyle is "create once, ever") never
  // remove them. Without clearing first, a test here would seed its "SSR"
  // element alongside an already-real leftover one from a prior test,
  // making every assertion below count stale pollution as a false failure.
  const clearInjectedStyles = () => {
    document.getElementById(TOOLCRIB_TYPOGRAPHY_BASE_STYLE_ID)?.remove();
    document.getElementById(TOOLCRIB_LINK_STYLE_ID)?.remove();
    document.getElementById(TOOLCRIB_SHARED_KEYFRAMES_STYLE_ID)?.remove();
    document.getElementById(TOOLCRIB_RESPONSIVE_STYLE_ID)?.remove();
    document.getElementById(TOOLCRIB_THEME_TRANSITIONS_STYLE_ID)?.remove();
    document.getElementById(TOOLCRIB_SCROLLBAR_STYLE_ID)?.remove();
    document.getElementById(CONTRAST_DOMAINS_STYLE_ID)?.remove();
    document.documentElement.removeAttribute('style');
  };
  beforeEach(clearInjectedStyles);
  afterEach(clearInjectedStyles);

  it('does not duplicate SSR-rendered <style> tags on client mount', () => {
    const ssr = computeServerThemeCSS();

    const typographyEl = document.createElement('style');
    typographyEl.id = TOOLCRIB_TYPOGRAPHY_BASE_STYLE_ID;
    typographyEl.textContent = ssr.typographyCSS;
    document.head.appendChild(typographyEl);

    const linkEl = document.createElement('style');
    linkEl.id = TOOLCRIB_LINK_STYLE_ID;
    linkEl.textContent = ssr.linkCSS;
    document.head.appendChild(linkEl);

    const keyframesEl = document.createElement('style');
    keyframesEl.id = TOOLCRIB_SHARED_KEYFRAMES_STYLE_ID;
    keyframesEl.textContent = ssr.keyframesCSS;
    document.head.appendChild(keyframesEl);

    const transitionsEl = document.createElement('style');
    transitionsEl.id = TOOLCRIB_THEME_TRANSITIONS_STYLE_ID;
    transitionsEl.textContent = ssr.transitionsCSS;
    document.head.appendChild(transitionsEl);

    const scrollbarEl = document.createElement('style');
    scrollbarEl.id = TOOLCRIB_SCROLLBAR_STYLE_ID;
    scrollbarEl.textContent = ssr.scrollbarCSS;
    document.head.appendChild(scrollbarEl);

    render(
      <ThemeProvider>
        <div>content</div>
      </ThemeProvider>
    );

    expect(document.querySelectorAll(`#${TOOLCRIB_TYPOGRAPHY_BASE_STYLE_ID}`).length).toBe(1);
    expect(document.querySelectorAll(`#${TOOLCRIB_SHARED_KEYFRAMES_STYLE_ID}`).length).toBe(1);
    expect(document.querySelectorAll(`#${TOOLCRIB_THEME_TRANSITIONS_STYLE_ID}`).length).toBe(1);
    expect(document.querySelectorAll(`#${TOOLCRIB_SCROLLBAR_STYLE_ID}`).length).toBe(1);
    // injectGlobalStyle no-op'd against the pre-existing element rather
    // than re-creating it — content is exactly what was seeded, untouched.
    expect(document.getElementById(TOOLCRIB_TYPOGRAPHY_BASE_STYLE_ID)!.textContent).toBe(ssr.typographyCSS);
    expect(document.getElementById(TOOLCRIB_LINK_STYLE_ID)!.textContent).toBe(ssr.linkCSS);
    expect(document.getElementById(TOOLCRIB_SCROLLBAR_STYLE_ID)!.textContent).toBe(ssr.scrollbarCSS);
  });

  // #1262: the contrast-domain sheet is injected with upsertGlobalStyle, so a server-rendered tag is
  // recognized (one tag, server text) and a stale one is brought up to date rather than duplicated.
  it('#1262: recognizes the server-rendered contrast-domains <style> tag on mount (one tag, the server text)', () => {
    const ssr = computeServerThemeCSS() as unknown as { contrastDomainsCSS: string };
    expect(typeof ssr.contrastDomainsCSS).toBe('string');
    expect(ssr.contrastDomainsCSS.length).toBeGreaterThan(0);

    const el = document.createElement('style');
    el.id = CONTRAST_DOMAINS_STYLE_ID;
    el.textContent = ssr.contrastDomainsCSS;
    document.head.appendChild(el);

    render(
      <ThemeProvider>
        <div>content</div>
      </ThemeProvider>
    );

    expect(document.querySelectorAll(`#${CONTRAST_DOMAINS_STYLE_ID}`).length).toBe(1);
    expect(document.getElementById(CONTRAST_DOMAINS_STYLE_ID)).toBe(el);
    expect(el.textContent).toBe(ssr.contrastDomainsCSS);
  });

  it('#1262: a stale pre-existing contrast-domains <style> tag is updated in place to the current text, not duplicated', () => {
    const ssr = computeServerThemeCSS({ isDarkMode: true }) as unknown as { contrastDomainsCSS: string };
    const el = document.createElement('style');
    el.id = CONTRAST_DOMAINS_STYLE_ID;
    el.textContent = '/* stale */';
    document.head.appendChild(el);

    render(
      <ThemeProvider initialParameters={{ isDarkMode: true }}>
        <div>content</div>
      </ThemeProvider>
    );

    expect(document.querySelectorAll(`#${CONTRAST_DOMAINS_STYLE_ID}`).length).toBe(1);
    expect(document.getElementById(CONTRAST_DOMAINS_STYLE_ID)!.textContent).toBe(ssr.contrastDomainsCSS);
  });

  it('recognizes the pre-existing responsive <style> tag on mount (no duplicate), then removes it once a live setter switches away from responsive control', () => {
    const responsiveConfig = { base: 'xs' as const, lg: 'xl' as const };
    const ssr = computeServerThemeCSS({ paddingMode: responsiveConfig });

    const el = document.createElement('style');
    el.id = TOOLCRIB_RESPONSIVE_STYLE_ID;
    el.textContent = ssr.responsiveCSS!;
    document.head.appendChild(el);

    const { result } = renderHook(() => useTheme(), {
      wrapper: ({ children }) => (
        <ThemeProvider initialParameters={{ paddingMode: responsiveConfig }}>{children}</ThemeProvider>
      ),
    });

    // upsertGlobalStyle found the pre-existing (SSR-rendered) element and
    // left it as the one tag, rather than inserting a second copy.
    expect(document.querySelectorAll(`#${TOOLCRIB_RESPONSIVE_STYLE_ID}`).length).toBe(1);

    // A real, typed live update — switching paddingMode away from
    // responsive control entirely — must clean up the tag it owned
    // (removeGlobalStyle's branch), not leave a stale SSR copy behind.
    act(() => {
      result.current.setPaddingMode('md');
    });

    expect(document.getElementById(TOOLCRIB_RESPONSIVE_STYLE_ID)).toBeNull();
  });
});
