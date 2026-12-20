import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, renderHook, act } from '@testing-library/react';
import { useEffect } from 'react';
import { renderToString } from 'react-dom/server';
import { hydrateRoot, type Root } from 'react-dom/client';
import { rootVar } from './testUtils/documentStyles';
import {
  ThemeProvider,
  useTheme,
  type ThemeProviderProps,
  TOOLCRIB_TYPOGRAPHY_BASE_STYLE_ID,
  TOOLCRIB_LINK_STYLE_ID,
  TOOLCRIB_ROOT_STYLE_ID,
  TOOLCRIB_THEME_TRANSITIONS_STYLE_ID,
  TOOLCRIB_SCROLLBAR_STYLE_ID,
} from '../theme/themeContext';
import { computeServerThemeCSS } from '../theme/serverThemeCSS';
import { TOOLCRIB_SHARED_KEYFRAMES_STYLE_ID } from '../theme/animationKeyframes';
import { generateHarmonyPalette } from '../theme/harmonies';
import { setTo } from '../theme/patchAlgebra';
import { hsvToCSS } from '../theme/hsv';

describe('ThemeProvider targetDocument', () => {
  afterEach(() => {
    document.documentElement.removeAttribute('style');
  });

  it('injects CSS variables onto the global document by default', () => {
    render(
      <ThemeProvider>
        <div>content</div>
      </ThemeProvider>
    );

    expect(rootVar('--ai-font-size-base')).not.toBe('');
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

    expect(rootVar('--ai-font-size-base', otherDoc)).not.toBe('');
    expect(document.querySelectorAll('style')).toHaveLength(0);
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
        <ThemeProvider initialSliceStates={{ drawer: { size: setTo({ fill: false, extent: 'lg' }) }, accordion: { frame: setTo({ variant: 'bordered', edge: { line: 'solid', width: 'hairline' } }) } } as never}>
          {children}
        </ThemeProvider>
      ),
    });

    expect(result.current.sliceStates.drawer.size).toEqual({ fill: false, extent: 'lg' });
    // Groups not named in the override still fall back to the slice's own default.
    expect(result.current.sliceStates.drawer.placement.position).toBe('right');
    expect((result.current.sliceStates.accordion as unknown as { frame: { variant: string } }).frame.variant).toBe('bordered');
  });

  it('leaves every slice at its own default when initialSliceStates is omitted', () => {
    const { result } = renderHook(() => useTheme(), { wrapper: ThemeProvider });

    expect(result.current.sliceStates.drawer.size).toEqual({ fill: false, extent: 'md' });
    expect((result.current.sliceStates.accordion as unknown as { frame: { variant: string } }).frame.variant).toBe('cards');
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
      result.current.setSliceState('drawer', { size: setTo({ fill: false, extent: 'lg' }) });
    });

    expect(result.current.sliceStates.drawer.size).toEqual({ fill: false, extent: 'lg' });
    // Untouched groups on the same slice survive the patch.
    expect(result.current.sliceStates.drawer.placement.position).toBe('right');
    // A different slice is completely unaffected.
    expect((result.current.sliceStates.accordion as unknown as { frame: { variant: string } }).frame.variant).toBe('cards');
  });
});

// SSR-safe theme injection: computeServerThemeCSS mirrors ThemeProvider's
// own computation (same private defaults, same pure helpers) so a
// consumer's SSR framework can render the same CSS synchronously, before
// hydration — closing the flash-of-unstyled-content gap the client-only
// injection effects leave otherwise.

// #1308 A10: the tiers are `@media` blocks of rootVariablesCSS itself, after its base rule.
const tierBlocks = (css: string) =>
  [...css.matchAll(/@media \(min-width: (\d+)px\) \{\s*:where\(:root\) \{([^}]*)\}/g)].map((m) => ({ width: m[1], body: m[2] }));
const paddingTiers = (css: string) => tierBlocks(css).filter((b) => /^\s*--ai-padding-\w+:/m.test(b.body));

describe('computeServerThemeCSS', () => {
  it('produces the same --ai-font-size-base a real mounted ThemeProvider injects, for default parameters', () => {
    const { rootVariablesCSS } = computeServerThemeCSS();

    render(
      <ThemeProvider>
        <div>content</div>
      </ThemeProvider>
    );
    const mounted = rootVar('--ai-font-size-base');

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

  it('emits a real @media block in rootVariablesCSS, after the base rule, for a responsive paddingMode', () => {
    const { rootVariablesCSS } = computeServerThemeCSS({
      paddingMode: { base: 'xs', lg: 'xl' },
    });

    expect(paddingTiers(rootVariablesCSS).map((b) => b.width)).toEqual(['1024']);
    // The base tier is declared too, before any @media block, so the block wins at its width.
    expect(rootVariablesCSS.slice(0, rootVariablesCSS.indexOf('@media'))).toMatch(/^\s*--ai-padding-md:/m);
  });

  it('emits no padding @media block when nothing is under responsive control', () => {
    const { rootVariablesCSS } = computeServerThemeCSS();
    // The extent tiers are always there, so this is not vacuous.
    expect(tierBlocks(rootVariablesCSS).length).toBeGreaterThan(0);
    expect(paddingTiers(rootVariablesCSS)).toEqual([]);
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
  // The provider's own sheets are in the server HTML (#1303), so the elements a
  // client mount must recognize are the ones renderToString put there.
  let root: Root | undefined;
  let container: HTMLDivElement | undefined;
  let theme: ReturnType<typeof useTheme> | undefined;

  const Probe = () => {
    const value = useTheme();
    useEffect(() => {
      theme = value;
    });
    return <div>content</div>;
  };

  afterEach(() => {
    act(() => root?.unmount());
    container?.remove();
    root = container = theme = undefined;
    document.documentElement.removeAttribute('style');
  });

  /** Server-renders the provider into the document, lets the test alter the markup, then hydrates it. */
  function hydrate(props: Omit<ThemeProviderProps, 'children'> = {}, beforeHydration?: (server: HTMLDivElement) => void) {
    const make = () => (
      <ThemeProvider {...props}>
        <Probe />
      </ThemeProvider>
    );
    const host = document.createElement('div');
    host.innerHTML = renderToString(make());
    document.body.appendChild(host);
    container = host;
    beforeHydration?.(host);
    const serverElement = (id: string) => host.querySelector(`style[id="${id}"]`);
    const before = new Map([...host.querySelectorAll('style')].map((s) => [s.id, s]));
    act(() => {
      root = hydrateRoot(host, make());
    });
    return { before, element: serverElement };
  }

  const only = (id: string) => {
    const found = document.querySelectorAll(`#${id}`);
    expect(found.length, id).toBe(1);
    return found[0];
  };

  it('does not duplicate SSR-rendered <style> tags on client mount', () => {
    const ssr = computeServerThemeCSS();
    const { before } = hydrate();

    for (const id of [
      TOOLCRIB_TYPOGRAPHY_BASE_STYLE_ID,
      TOOLCRIB_LINK_STYLE_ID,
      TOOLCRIB_SHARED_KEYFRAMES_STYLE_ID,
      TOOLCRIB_THEME_TRANSITIONS_STYLE_ID,
      TOOLCRIB_SCROLLBAR_STYLE_ID,
    ]) {
      expect(before.get(id), `${id} in the server HTML`).toBeDefined();
      expect(only(id), `${id} is the server's element`).toBe(before.get(id));
    }
    expect(only(TOOLCRIB_TYPOGRAPHY_BASE_STYLE_ID).textContent).toBe(ssr.typographyCSS);
    expect(only(TOOLCRIB_LINK_STYLE_ID).textContent).toBe(ssr.linkCSS);
    expect(only(TOOLCRIB_SCROLLBAR_STYLE_ID).textContent).toBe(ssr.scrollbarCSS);
  });

  it('#1262: recognizes the server-rendered contrast-domains <style> tag on mount (one tag, the server text)', () => {
    const ssr = computeServerThemeCSS();
    expect(ssr.contrastDomainsCSS.length).toBeGreaterThan(0);
    const { before } = hydrate();

    const el = only(CONTRAST_DOMAINS_STYLE_ID);
    expect(el).toBe(before.get(CONTRAST_DOMAINS_STYLE_ID));
    expect(el.textContent).toBe(ssr.contrastDomainsCSS);
  });

  it('#1262: a stale pre-existing contrast-domains <style> tag is updated in place to the current text, not duplicated', () => {
    const ssr = computeServerThemeCSS({ isDarkMode: true });
    // React reports the server text it did not expect; the writer assigns the
    // current text anyway, which is what is asserted below.
    const reported = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { before } = hydrate({ initialParameters: { isDarkMode: true } }, (server) => {
      server.querySelector(`#${CONTRAST_DOMAINS_STYLE_ID}`)!.textContent = '/* stale */';
    });
    expect(reported.mock.calls.map((call) => String(call[0]))).toEqual([expect.stringContaining('A tree hydrated')]);
    reported.mockRestore();

    const el = only(CONTRAST_DOMAINS_STYLE_ID);
    expect(el).toBe(before.get(CONTRAST_DOMAINS_STYLE_ID));
    expect(el.textContent).toBe(ssr.contrastDomainsCSS);
  });

  it('recognizes the pre-existing root <style> tag with its responsive tier on mount (no duplicate), then drops the tier once a live setter switches away from responsive control', () => {
    const paddingMode = { base: 'xs' as const, lg: 'xl' as const };
    const { before } = hydrate({ initialParameters: { paddingMode } });

    expect(before.get(TOOLCRIB_ROOT_STYLE_ID)).toBeDefined();
    expect(only(TOOLCRIB_ROOT_STYLE_ID)).toBe(before.get(TOOLCRIB_ROOT_STYLE_ID));
    expect(paddingTiers(only(TOOLCRIB_ROOT_STYLE_ID).textContent!).map((b) => b.width)).toEqual(['1024']);

    // A real, typed live update: switching paddingMode away from responsive
    // control must remove the tier, not leave the server's copy behind.
    act(() => {
      theme!.setPaddingMode('md');
    });

    expect(paddingTiers(only(TOOLCRIB_ROOT_STYLE_ID).textContent!)).toEqual([]);
  });
});
