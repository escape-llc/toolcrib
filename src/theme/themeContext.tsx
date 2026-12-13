'use client';

import React, { createContext, useContext, useState, useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { type HSVColor } from './hsv';
import {
  type HarmonyMode,
  type ThemeParameters,
  type GeneratedPalette,
  generateHarmonyPalette,
} from './harmonies';
import { type PaddingMode } from './padding';
import { type MarginMode } from './margin';
import { type CornerRadiusMode } from './radius';
import { type ShadowMode } from './shadow';
import { type ToolcribSliceStateMap, type ToolcribSliceStates, type ToolcribSlicePatch, type ToolcribSlicePatches } from './sliceStateMap';
import { globalThemeSliceRegistry } from './slice';
import { aiBus } from '../eventBus/eventBus';
import { factorQuery } from './factors';
import { type MotionValue } from './animation';
import { TOOLCRIB_SHARED_KEYFRAMES_STYLE_ID, TOOLCRIB_SHARED_KEYFRAMES_CSS } from './animationKeyframes';
import { TOOLCRIB_LIVING_COLOR_STYLE_ID, TOOLCRIB_LIVING_COLOR_CSS } from './livingColorStyles';
import { TOOLCRIB_INTERACTION_STYLE_ID, TOOLCRIB_INTERACTION_CSS } from './interactionStyles';
import { TOOLCRIB_FIRST_PAINT_STYLE_ID, TOOLCRIB_FIRST_PAINT_CSS } from './firstPaintStyles';
import { ProviderSheets, type ProviderSheet } from './styleWriter';
import { TargetDocumentContext } from './targetDocumentContext';
import { NonceContext } from './nonceContext';
import { ThemeSliceContextContext } from './SliceContextContext';
// The sheet text and the variable computation below are shared with
// computeServerThemeCSS (./serverThemeCSS) so the two can never drift out of
// sync -- see that module's own comment for why computeServerThemeCSS cannot
// live in this ('use client') file.
import {
  defaultParameters,
  TOOLCRIB_TYPOGRAPHY_BASE_CSS,
  TOOLCRIB_LINK_CSS,
  TOOLCRIB_THEME_TRANSITIONS_CSS,
  TOOLCRIB_SCROLLBAR_CSS,
  TOOLCRIB_EDGE_CSS,
} from './serverThemeCSS';
import {
  resolveThemeParameters,
  initialSliceStatesFor,
  themeMediaBlocks,
  themeVariables,
  rootVariablesCSS,
} from './themeVariables';
import { ThemeSeparationProvider } from './SurfaceContext';
import { StepFactorsContext } from './stepFactorsContext';
import { scaleInitialValuesCSS, toStepFactors, type StepFactors, type Size3 } from './scale';
import { resolveSurfaceContrast, resolveSeparation, type Separation } from './defaultParameters';
import { TOOLCRIB_CONTRAST_DOMAINS_STYLE_ID, buildContrastDomainsCSS } from './contrastDomains';

// useLayoutEffect where a DOM exists, useEffect under server rendering
// (where neither runs, but useLayoutEffect warns) -- for the csp-nonce meta
// below, which must be in place before any child's passive effect.
const useIsomorphicLayoutEffect = typeof document !== 'undefined' ? useLayoutEffect : useEffect;

/** @barrelExport */
export interface ThemeContextType {
  parameters: ThemeParameters & { shadowMode?: ShadowMode; stepFactors: StepFactors; surfaceContrast: Size3; separation: Separation };
  /**
   * Every registered slice's live, complete state, keyed by the slice's own
   * `id` -- `sliceStates.drawer`, `sliceStates.accordion`, etc. Replaces
   * what used to be 28 separately-named fields (`tableState`, `drawerState`,
   * ...) on this interface, each with its own hand-written setter below.
   * Still fully typed per key via `ToolcribSliceStates` (`./sliceStateMap`,
   * itself derived from the same declaration-merged map `initialSliceStates`
   * uses) -- `theme.sliceStates.drawer.width` autocompletes and rejects a
   * wrong field name exactly as `theme.drawerState.width` used to.
   */
  sliceStates: ToolcribSliceStates;
  palette: GeneratedPalette;
  cssVariables: Record<string, string>;
  setBaseColor: (color: HSVColor) => void;
  setHarmonyMode: (mode: HarmonyMode) => void;
  setHueSpread: (spread: number) => void;
  setDarkenLightenFactor: (factor: number) => void;
  setSaturationFactor: (factor: number) => void;
  setPaddingMode: (mode: PaddingMode) => void;
  setMarginMode: (mode: MarginMode) => void;
  setCornerRadiusMode: (mode: CornerRadiusMode) => void;
  setShadowMode: (mode: ShadowMode) => void;
  /** Sets the global size multiplier (`--ai-scale`); an invalid value (non-finite, <= 0) resolves to the default. */
  setScale: (scale: number) => void;
  /** Sets the per-step size factors (xs, sm, lg, xl); the input is normalized (bad factors fall back per step to the default kit). */
  setStepFactors: (factors: StepFactors) => void;
  /** Sets the surface level contrast (`sm`, `md`, `lg`); an invalid value resolves to the default. */
  setSurfaceContrast: (contrast: Size3) => void;
  /** Sets how containers are told apart (`border` or `surface`); an invalid value resolves to the default. */
  setSeparation: (separation: Separation) => void;
  /**
   * Replaces the 28 separately-named `set<X>State` setters. Generic over
   * `id`, but not over `any`: `K` is inferred from the literal `id` passed
   * in, so `setSliceState('drawer', { width: 'lg' })` only accepts fields
   * that actually exist on `DrawerSliceState`, and a typo in either the id
   * or a field name is a compile error, same safety the 28 individual
   * setters used to provide. A grouped slice takes a product of group patches
   * (`ToolcribSlicePatch`: identity, constant or a clamped `shift`), applied to
   * the slice's current state; any other slice takes a partial state.
   */
  setSliceState: <K extends keyof ToolcribSliceStateMap>(id: K, patch: ToolcribSlicePatch<K>) => void;
  toggleDarkMode: () => void;
  setDarkMode: (isDark: boolean) => void;
}

/**
 * Element ids of the `<style>` elements `ThemeProvider` renders (or writes
 * into its `targetDocument`), in the order of the constants below.
 * @barrelExport
 */
export const TOOLCRIB_ROOT_STYLE_ID = 'toolcrib-root-variables';
/** @barrelExport */
export const TOOLCRIB_TYPOGRAPHY_BASE_STYLE_ID = 'toolcrib-typography-base';
/** @barrelExport */
export const TOOLCRIB_LINK_STYLE_ID = 'toolcrib-link-base';

/** @barrelExport */
export const TOOLCRIB_THEME_TRANSITIONS_STYLE_ID = 'toolcrib-theme-transitions';

/** @barrelExport */
export const TOOLCRIB_SCROLLBAR_STYLE_ID = 'toolcrib-scrollbar';

/** @barrelExport */
export const TOOLCRIB_EDGE_STYLE_ID = 'toolcrib-edge';

/** @barrelExport */
export const TOOLCRIB_SCALE_STYLE_ID = 'toolcrib-scale';

/** The attribute `ThemeProvider` puts on `<html>` for the frame(s) in which the root sheet's text changes. */
const THEME_SWAP_ATTRIBUTE = 'data-ai-theme-swap';

/** `document.startViewTransition`, which not every lib.dom has. */
type ViewTransitionDocument = Document & { startViewTransition?: (update: () => void) => unknown };

/**
 * May a theme swap run as a cross-fade? Only when the motion group turns `crossFade` on and motion is allowed:
 * not under `'always'` or preset `none`, and under `'auto'` not while the OS asks to reduce motion.
 */
function crossFadeAllowed(motion: MotionValue | undefined): boolean {
  if (!motion?.crossFade || motion.preset === 'none' || motion.reducedMotion === 'always') return false;
  if (motion.reducedMotion === 'never') return true;
  return !(typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(factorQuery('R', 'reduce')).matches);
}

const ThemeContext = /* @__PURE__ */ createContext<ThemeContextType | undefined>(undefined);

export interface ThemeProviderProps {
  children: ReactNode;
  initialParameters?: Partial<ThemeParameters & { shadowMode?: ShadowMode }>;
  /**
   * Per-slice initial overrides, keyed by each slice's own `id` (`table`,
   * `drawer`, `accordion`, ...). Replaces what used to be 28 separate
   * `initial<X>State` props — one per registered slice, hand-maintained on
   * this interface, on `ThemeProvider`'s destructured params, and on eight
   * other repetition sites throughout this file and `themePersistence.ts`.
   * `ToolcribSliceStateMap` (`./sliceStateMap`) is built via TypeScript
   * declaration merging: each slice's own file contributes its own entry
   * (see `DrawerSlice.ts` for the pattern), so a new component's slice file
   * is the only place that needs touching to plug into this prop — nothing
   * shared ever needs editing again. Excludes `padding`/`margin`/`radius`/
   * `shadow`, which stay driven by `initialParameters` above — a distinct,
   * pre-existing category (global HSV/spacing/corner-radius parameters),
   * not a per-component override slice.
   */
  initialSliceStates?: ToolcribSlicePatches;
  /**
   * The `Document` this provider's sheets are written into. Without it the
   * provider renders them as `<style>` elements before its children, so they
   * are part of server HTML. Pass a `Document` (e.g. an `<iframe>`'s own
   * `contentDocument`) when portaling a second, independent `ThemeProvider`
   * into another document: its sheets are then written into that document's
   * head and nothing is rendered in place.
   */
  targetDocument?: Document;
  /**
   * A Content-Security-Policy nonce, set on every `<style>` element toolcrib
   * creates under this provider, for a nonce-based `style-src` (no
   * `'unsafe-inline'`). The value has to come from your own server-rendered
   * nonce (unique per request) — this prop only threads it through. It does
   * not cover `style` attributes in server HTML: an app that server-renders
   * under such a policy also needs `style-src-attr 'unsafe-inline'`.
   */
  nonce?: string;
}

export const ThemeProvider: React.FC<ThemeProviderProps> = ({
  children,
  initialParameters,
  initialSliceStates,
  targetDocument,
  nonce,
}) => {
  const [parameters, setParameters] = useState<ThemeContextType['parameters']>(() =>
    resolveThemeParameters(initialParameters)
  );

  // One state object for every registered slice except the four
  // parameter-driven ones. The lazy initializer form means the registry is
  // only looped once, on mount.
  const [sliceStates, setSliceStatesInternal] = useState<ToolcribSliceStates>(() =>
    initialSliceStatesFor(initialSliceStates)
  );

  const palette = useMemo(() => {
    return generateHarmonyPalette(parameters);
  }, [parameters]);

  const cssVariables = useMemo(
    () => themeVariables(parameters, sliceStates, palette),
    [parameters, sliceStates, palette]
  );

  // The root sheet: every variable at the default point of the environment, then the `@media` block of each
  // non-default point of a section (responsive spacing, extent, motion). A live Theme Editor setter can change
  // any of them at any time, not just at mount.
  const rootCSS = useMemo(
    () =>
      rootVariablesCSS(
        cssVariables,
        themeMediaBlocks(parameters, sliceStates, palette, parameters.isDarkMode, parameters.separation)
      ),
    [cssVariables, parameters, sliceStates, palette]
  );

  // A change of the root sheet's text is a theme swap (dark mode, a theme replace, an editor edit). The swap is
  // instant: `data-ai-theme-swap` is set on <html> in the same commit, before paint, and the toolkit rule it
  // matches holds every transition off until a double requestAnimationFrame has painted. Hydration and the first
  // client render are not a swap: the reference starts at the first text.
  const swappedRoot = useRef(rootCSS);
  useIsomorphicLayoutEffect(() => {
    if (swappedRoot.current === rootCSS) return;
    swappedRoot.current = rootCSS;
    const root = (targetDocument ?? document).documentElement;
    root.setAttribute(THEME_SWAP_ATTRIBUTE, '');
    let inner: number | undefined;
    const outer = requestAnimationFrame(() => {
      inner = requestAnimationFrame(() => root.removeAttribute(THEME_SWAP_ATTRIBUTE));
    });
    // A second swap while one is pending restarts the double frame: only the latest removes the attribute.
    return () => {
      cancelAnimationFrame(outer);
      if (inner !== undefined) cancelAnimationFrame(inner);
    };
  }, [rootCSS, targetDocument]);
  useEffect(() => () => (targetDocument ?? document).documentElement.removeAttribute(THEME_SWAP_ATTRIBUTE), [targetDocument]);

  // Notify Event Bus of theme change
  useEffect(() => {
    aiBus.emit('theme:changed', { parameters, palette, cssVariables });
  }, [cssVariables, parameters, palette, targetDocument]);

  // The provider's sheets, in cascade order. They are rendered (or, for a
  // `targetDocument`, written) by styleWriter, so they are in server HTML.
  //
  // The typography sheet is what gives the font and colour variables a visible
  // effect: a custom property alone does nothing until a rule uses it. It sets
  // `font-family`, `font-size`, `line-height` and `color` on `:root`, so they
  // are ambient for a consumer's own plain markup too, and `rem` follows the
  // theme's base size.
  const sheets = useMemo<ProviderSheet[]>(
    () => [
      // `:where(:root)`, so a consumer's own unlayered `:root` rule wins.
      { id: TOOLCRIB_ROOT_STYLE_ID, css: rootCSS },
      // The [data-ai-domain] rules (#1262).
      {
        id: TOOLCRIB_CONTRAST_DOMAINS_STYLE_ID,
        css: buildContrastDomainsCSS(palette, parameters.isDarkMode, parameters.surfaceContrast),
      },
      { id: TOOLCRIB_TYPOGRAPHY_BASE_STYLE_ID, css: TOOLCRIB_TYPOGRAPHY_BASE_CSS },
      // Ambient: every plain `<a>`, not just `<Link>` (see TOOLCRIB_LINK_CSS).
      { id: TOOLCRIB_LINK_STYLE_ID, css: TOOLCRIB_LINK_CSS },
      { id: TOOLCRIB_THEME_TRANSITIONS_STYLE_ID, css: TOOLCRIB_THEME_TRANSITIONS_CSS },
      // Surface mode's dropped-edge rule: a constant, whatever the separation is.
      { id: TOOLCRIB_EDGE_STYLE_ID, css: TOOLCRIB_EDGE_CSS },
      { id: TOOLCRIB_SCROLLBAR_STYLE_ID, css: TOOLCRIB_SCROLLBAR_CSS },
      // The `@property` initial values for the scale variables (scale.ts).
      { id: TOOLCRIB_SCALE_STYLE_ID, css: scaleInitialValuesCSS() },
      { id: TOOLCRIB_SHARED_KEYFRAMES_STYLE_ID, css: TOOLCRIB_SHARED_KEYFRAMES_CSS },
      // Opt-in only (.ai-living-accent/.ai-living-glow).
      { id: TOOLCRIB_LIVING_COLOR_STYLE_ID, css: TOOLCRIB_LIVING_COLOR_CSS },
      { id: TOOLCRIB_INTERACTION_STYLE_ID, css: TOOLCRIB_INTERACTION_CSS },
      { id: TOOLCRIB_FIRST_PAINT_STYLE_ID, css: TOOLCRIB_FIRST_PAINT_CSS },
    ],
    [rootCSS, palette, parameters.isDarkMode, parameters.surfaceContrast]
  );

  // Issue #625: react-aria-components (DatePicker/Calendar/TimeField/
  // Breadcrumb) injects its own <style id="react-aria-pressable-style">, and
  // reads its nonce ONLY from a `<meta name="csp-nonce">` in the document
  // head (react-aria's getNonce/getMetaValue) -- never from React. Without
  // this, a strict nonce-based style-src blocks it even though toolcrib's
  // own nonce is configured. A layout effect, not a passive one: React Aria
  // injects from a child's useEffect, and every layout effect runs before
  // any passive effect, so the meta is in place first. An existing
  // csp-nonce meta (the consumer's own) is left alone; one this provider
  // created is removed again on unmount or nonce change.
  useIsomorphicLayoutEffect(() => {
    if (!nonce) return;
    const doc = targetDocument ?? document;
    if (!doc.head || doc.head.querySelector('meta[name="csp-nonce"], meta[property="csp-nonce"]')) return;
    const meta = doc.createElement('meta');
    meta.setAttribute('name', 'csp-nonce');
    meta.setAttribute('content', nonce);
    doc.head.appendChild(meta);
    return () => meta.remove();
  }, [targetDocument, nonce]);

  // Every change of the theme goes through `swap`: with the cross-fade on (and motion allowed) it commits inside
  // one root View Transition, otherwise it is the instant swap (the attribute effect above).
  const swap = (update: () => void) => {
    const doc = targetDocument ?? document;
    const start = (doc as ViewTransitionDocument).startViewTransition;
    if (typeof start === 'function' && crossFadeAllowed(sliceStates.animation?.motion)) start.call(doc, () => flushSync(update));
    else update();
  };
  const updateParameters: typeof setParameters = (update) => swap(() => setParameters(update));

  const setBaseColor = (baseColor: HSVColor) => updateParameters(p => ({ ...p, baseColor }));
  const setHarmonyMode = (harmonyMode: HarmonyMode) => updateParameters(p => ({ ...p, harmonyMode }));
  const setHueSpread = (hueSpread: number) => updateParameters(p => ({ ...p, hueSpread }));
  const setDarkenLightenFactor = (darkenLightenFactor: number) => updateParameters(p => ({ ...p, darkenLightenFactor }));
  const setSaturationFactor = (saturationFactor: number) => updateParameters(p => ({ ...p, saturationFactor }));
  const setPaddingMode = (paddingMode: PaddingMode) => updateParameters(p => ({ ...p, paddingMode }));
  const setMarginMode = (marginMode: MarginMode) => updateParameters(p => ({ ...p, marginMode }));
  const setCornerRadiusMode = (cornerRadiusMode: CornerRadiusMode) => updateParameters(p => ({ ...p, cornerRadiusMode }));
  const setShadowMode = (shadowMode: ShadowMode) => updateParameters(p => ({ ...p, shadowMode }));
  // A non-finite or non-positive value is ignored and resolves to the default.
  const setScale = (scale: number) =>
    updateParameters(p => ({
      ...p,
      scale: Number.isFinite(scale) && scale > 0 ? scale : defaultParameters.scale,
    }));
  const setStepFactors = (factors: StepFactors) => updateParameters(p => ({ ...p, stepFactors: toStepFactors(factors) }));
  const setSurfaceContrast = (contrast: Size3) =>
    updateParameters(p => ({ ...p, surfaceContrast: resolveSurfaceContrast(contrast) }));
  const setSeparation = (separation: Separation) =>
    updateParameters(p => ({ ...p, separation: resolveSeparation(separation) }));

  // Immutable by construction -- both the outer object and the touched
  // slice's own value are replaced, never mutated in place. This matters
  // more here than it did with 28 separate useState calls: cssVariables'
  // useMemo above now depends on this single `sliceStates` object by
  // reference, so an in-place mutation would silently stop triggering a
  // recompute instead of just one field lagging.
  const setSliceState = <K extends keyof ToolcribSliceStateMap>(id: K, patch: ToolcribSlicePatch<K>) => {
    const slice = globalThemeSliceRegistry.get(id);
    swap(() =>
      setSliceStatesInternal(prev => ({
        ...prev,
        // A grouped slice acts a patch on its state (a `shift` is relative to the state it lands on); another slice merges a partial state.
        [id]: slice?.applyPatch ? slice.applyPatch(prev[id], patch) : { ...prev[id], ...(patch as object) },
      }))
    );
  };

  const toggleDarkMode = () => updateParameters(p => ({ ...p, isDarkMode: !p.isDarkMode }));
  const setDarkMode = (isDarkMode: boolean) => updateParameters(p => ({ ...p, isDarkMode }));

  const sliceContextValue = useMemo(
    () => ({ palette, isDarkMode: parameters.isDarkMode, separation: parameters.separation, sliceStates: sliceStates as Record<string, unknown> }),
    [palette, parameters.isDarkMode, parameters.separation, sliceStates]
  );

  const value: ThemeContextType = {
    parameters,
    sliceStates,
    palette,
    cssVariables,
    setBaseColor,
    setHarmonyMode,
    setHueSpread,
    setDarkenLightenFactor,
    setSaturationFactor,
    setPaddingMode,
    setMarginMode,
    setCornerRadiusMode,
    setShadowMode,
    setScale,
    setStepFactors,
    setSurfaceContrast,
    setSeparation,
    setSliceState,
    toggleDarkMode,
    setDarkMode,
  };

  return (
    <ThemeContext.Provider value={value}>
      <TargetDocumentContext.Provider value={targetDocument}>
        <NonceContext.Provider value={nonce}>
          <ThemeSliceContextContext.Provider value={sliceContextValue}>
            <StepFactorsContext.Provider value={parameters.stepFactors}>
              {/* Before the children, so they are styled from the first paint. */}
              <ProviderSheets sheets={sheets} targetDocument={targetDocument} nonce={nonce} />
              <ThemeSeparationProvider separation={parameters.separation}>{children}</ThemeSeparationProvider>
            </StepFactorsContext.Provider>
          </ThemeSliceContextContext.Provider>
        </NonceContext.Provider>
      </TargetDocumentContext.Provider>
    </ThemeContext.Provider>
  );
};

export const useTheme = (): ThemeContextType => {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
};

// computeServerThemeCSS moved to ./serverThemeCSS -- see that module's
// header comment for why it can't live in this ('use client') file.
