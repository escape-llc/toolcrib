import { type ThemeParameters, generateHarmonyPalette } from './harmonies';
import { type ShadowMode } from './shadow';
import { defaultParameters } from './defaultParameters';
import { type ToolcribSlicePatches } from './sliceStateMap';
import { factorQuery } from './factors';
import { TOOLCRIB_SHARED_KEYFRAMES_CSS } from './animationKeyframes';
import { TOOLCRIB_LIVING_COLOR_CSS } from './livingColorStyles';
import { buildContrastDomainsCSS } from './contrastDomains';
import {
  resolveThemeParameters,
  initialSliceStatesFor,
  themeMediaBlocks,
  themeVariables,
  rootVariablesCSS,
  PARAMETER_DRIVEN_SLICE_IDS,
} from './themeVariables';

/**
 * `computeServerThemeCSS`'s return shape: the text of each sheet
 * `ThemeProvider` renders from a theme. The provider renders them itself, on
 * the server too, so an app does not render these strings.
 * @barrelExport
 */
export interface ServerThemeCSS {
  /**
   * A `:where(:root) { ... }` rule of every computed CSS custom property at the default point of the environment,
   * then one `@media` block per non-default point of each section (the responsive spacing modes, the extent units,
   * and motion under `prefers-reduced-motion`). Each variable is declared in this one sheet only.
   */
  rootVariablesCSS: string;
  /** The ambient typography rule. */
  typographyCSS: string;
  /** Link and visited-link colors. */
  linkCSS: string;
  /** The shared `@keyframes`. */
  keyframesCSS: string;
  /** The ambient theme-change transition. */
  transitionsCSS: string;
  /** The opt-in living-color classes. */
  livingColorCSS: string;
  /** The themed scrollbar color. */
  scrollbarCSS: string;
  /** The `[data-ai-domain]` rules. */
  contrastDomainsCSS: string;
  /** The one rule that zeroes a dropped container edge in surface mode, off under forced colors. A constant: it does not depend on any parameter. */
  edgeCSS: string;
}

/**
 * The ambient typography/color base rule applied to `:root` — a static
 * string (references only `var(--ai-*, fallback)`, no per-instance
 * computation) exported so `computeServerThemeCSS` can return the exact
 * same text for SSR rendering rather than a second, hand-copied literal
 * that could drift. `ThemeProvider` (`./themeContext`) renders it from here.
 * @barrelExport
 */
export const TOOLCRIB_TYPOGRAPHY_BASE_CSS = `:root { font-family: var(--ai-font-sans, Inter, system-ui, Avenir, Helvetica, Arial, sans-serif); font-size: var(--ai-font-size-base, 16px); line-height: var(--ai-line-height, 1.5); color: var(--ai-color-text, #111827); }`;

/**
 * Ambient link/`:visited` colouring for every `<a>` in a consumer's app —
 * not just toolcrib's own `<Link>` component. Before this, a plain
 * hand-authored `<a>` got zero theming (no rule anywhere set `a { color }`),
 * so it either inherited whatever `:root`'s own text color was (no visited
 * distinction, no "this is a link" affordance at all) or the browser's
 * hardcoded UA-stylesheet blue/purple, neither of which tracks the theme.
 *
 * Uses `--ai-color-primary-readable`/`--ai-color-secondary-readable`
 * (harmonies.ts) rather than the raw `--ai-color-primary`/`-secondary` —
 * those are already WCAG-AA-checked against the page background via
 * `ensureWCAGContrast` (hsv.ts), which only ever nudges Value/Saturation,
 * *never* Hue — so a link stays recognizably "the theme's own primary hue"
 * (blue, by default) rather than being neutralized toward grey or shifted
 * to a different color for contrast's sake. Same mechanism `resolveColorVariant`
 * already uses for Badge/Toast's own "identity color as safe text on a
 * neutral surface" case (colorVariant.ts) — reused here, not reinvented.
 *
 * `--ai-color-link`/`--ai-color-link-visited` are the per-instance escape
 * hatch `<Link>` itself sets *inline* (never the `color` property directly)
 * to override just this rule's resolved value — `:visited` can only ever be
 * styled from a real stylesheet rule (never inline `style`, never read back
 * via script, by long-standing browser privacy restriction on visited-link
 * history sniffing), so a per-instance override has to flow through a CSS
 * custom property referenced here, not a `style.color` write that would
 * permanently defeat the `:visited` rule below it once visited.
 *
 * `.ai-link` alongside the bare `a` selector: `<Link>` renders `className="ai-link"`
 * so this same rule (and its per-instance variable overrides) applies to it
 * too, without a second, duplicate rule. `ThemeProvider` (`./themeContext`)
 * renders it from here.
 * @barrelExport
 */
export const TOOLCRIB_LINK_CSS = `a, .ai-link { color: var(--ai-color-link, var(--ai-color-primary-readable, #1e3a8a)); text-decoration-line: underline; }
a:visited, .ai-link:visited { color: var(--ai-color-link-visited, var(--ai-color-secondary-readable, #334155)); }`;

/**
 * The interaction baseline and the swap rule. The baseline gives every element
 * a color fade (hover, focus and the like) over `--ai-duration-normal`. It is
 * NOT how a theme change animates: a theme swap (dark mode, a theme replace,
 * an editor edit) is instant, and the second rule below holds every transition
 * off for the frame in which the root sheet's text changes. `ThemeProvider`
 * sets `data-ai-theme-swap` on `<html>` in the same commit as that change and
 * removes it after the next frame has painted, so no element starts a
 * transition from the old theme's colors toward the new ones. The optional
 * cross-fade (`crossFade` in the motion group) is a separate, single root
 * transition (View Transitions), not these per-element ones.
 *
 * The swap selectors' specificity, (0,3,1), is above every other toolkit
 * `!important` transition rule ((0,3,0) at most), so it wins over inline
 * transitions too. The root element is named as well as its descendants,
 * because the baseline's `:where(*)` reaches it; `html:root` is the type
 * selector that keeps its specificity above the descendants' rules.
 *
 * `:where(*)` (zero specificity) rather than a bare `*`: any component that
 * already manages its own `transition`/`transition-property` inline (e.g.
 * `Button`'s own `transition-property` list) is completely unaffected —
 * inline `style` always wins the cascade over any external stylesheet rule
 * regardless of selector specificity, so this only ever supplies a baseline
 * for elements that don't already have one of their own.
 *
 * Longhand `transition-property`/`-duration`/`-timing-function`, not the
 * `transition` shorthand: a shorthand here would need its own full value on
 * one line, whereas the longhand form lets `--ai-theme-transition-properties`
 * be independently overridden (e.g. a consumer wanting `outline-color` added,
 * or `box-shadow` removed because it's already busy for a different purpose)
 * without having to restate the duration/easing too.
 *
 * Deliberately reuses `--ai-duration-normal`/`--ai-easing`
 * (`animation.tsx`) rather than inventing parallel variables — both are
 * already CSS-variable-driven, already user-configurable via the Theme
 * Editor's Motion/Physics preset, and already collapse to `0s`/`linear`
 * under `reducedMotion: 'always'` or `preset: 'none'`, so this gets that
 * same accessibility behavior for free instead of needing its own guard.
 *
 * Deliberately excludes layout-affecting properties (`transform`, `width`,
 * `height`, `top`/`left`, etc.) from the default list — this codebase has a
 * real history of subtle animation bugs from over-broad transitions (see
 * AGENTS.md's Toast/SlideOut/Splitter races and `tabstrip-jitter.spec.ts`),
 * so the default only ever covers purely visual/color-bearing properties,
 * never anything a layout/drag/resize mechanism elsewhere depends on.
 * `ThemeProvider` (`./themeContext`) renders it from here.
 * @barrelExport
 */
export const TOOLCRIB_THEME_TRANSITIONS_CSS = `:where(*) {
  transition-property: var(--ai-theme-transition-properties);
  transition-duration: var(--ai-duration-normal);
  transition-timing-function: var(--ai-easing);
}
html:root[data-ai-theme-swap][data-ai-theme-swap],
:root[data-ai-theme-swap][data-ai-theme-swap] :is(*, *::before, *::after) {
  transition: none !important;
}`;

/**
 * Themed scrollbars via the modern, cross-browser-standard `scrollbar-color`
 * property (issue #353) -- an AI generating fresh CSS rarely thinks to style
 * scrollbars at all, so a themed dark UI commonly ships with the browser's
 * default light native scrollbar, a visible, common tell for "uncontrolled
 * generation." `--ai-color-scrollbar-thumb`/`--ai-color-scrollbar-track` (`harmonies.ts`)
 * already react to light/dark mode automatically, the same as every other
 * palette-derived variable.
 *
 * Applied to `:root` (not a bare `*`/`html`): `scrollbar-color` is an
 * inherited property, per spec, so setting it once at the root already
 * themes every scrollable element in the document (the root `<html>`
 * scrollbar included) without needing a universal selector -- and unlike
 * `TOOLCRIB_THEME_TRANSITIONS_CSS` above, there's no inline-style collision
 * risk to guard against here, since no toolcrib component (or realistic
 * consumer markup) sets `scrollbar-color` inline.
 *
 * Deliberately does NOT also set `scrollbar-width: thin` -- an earlier
 * version of this rule did, and Gemini's review on the PR that introduced
 * this file correctly flagged it as a real accessibility regression, not a
 * style nitpick: shrinking the scrollbar thumb globally, with no opt-out,
 * reduces a frequently-used drag target's size across the *entire*
 * document (WCAG Target Size, SC 2.5.5/2.5.8) purely as a side effect of a
 * feature whose actual goal is matching the scrollbar's *color* to the
 * theme, not its size -- the two are unrelated and shouldn't have been
 * bundled. `scrollbar-color` alone already fully closes the "default light
 * scrollbar in a dark UI" gap this issue exists for; the width was never
 * load-bearing for that goal.
 *
 * Deliberately excludes `::-webkit-scrollbar` pseudo-elements (rounded
 * thumb, hover state, finer per-axis control) -- vendor-prefixed, no
 * Firefox equivalent, real browser-specific CSS surface area this toolkit
 * has generally avoided elsewhere. A deliberate, separate follow-up if
 * ever wanted, not part of this first pass.
 * @barrelExport
 */
export const TOOLCRIB_SCROLLBAR_CSS = `:root {
  scrollbar-color: var(--ai-color-scrollbar-thumb, #9ca3af) var(--ai-color-scrollbar-track, #f3f4f6);
}`;

/**
 * Surface mode drops a container's edge by writing its width as `var(--ai-edge-width, <normal width>)` and
 * marking the element `data-ai-edge="drop"`. This rule sets the variable to `0` for those elements, and only
 * when forced colors are off: under forced colors the variable stays unset, so the border returns at its
 * normal width and stays visible (the same condition that turns the contrast domains off). A constant, the
 * same on the server and the client, and independent of the separation: the attribute is what asks for it.
 * `ThemeProvider` (`./themeContext`) renders it from here.
 * @barrelExport
 */
export const TOOLCRIB_EDGE_CSS = `@media not ${/* @__PURE__ */ factorQuery('F', 'active')} {
  [data-ai-edge="drop"] { --ai-edge-width: 0; }
}`;

// Defined in ./defaultParameters (so harmonies.ts can use it without an
// import cycle) and ./themeVariables; re-exported here, where they have
// always been importable.
export { defaultParameters, PARAMETER_DRIVEN_SLICE_IDS };

/**
 * The text of every theme sheet `ThemeProvider` renders for these arguments,
 * as a pure, DOM-free function. It is the builder behind the provider's own
 * sheets: the provider renders them itself, on the server too, so an app does
 * not call this to style its server HTML.
 *
 * Deliberately kept in its own module without a `'use client'` directive
 * (unlike `./themeContext`, where `ThemeProvider` lives): a file-level
 * `'use client'` directive marks *every* export as a client reference to
 * Next.js's RSC analysis, including a plain function like this one, which
 * makes it impossible to call from a Server Component at all ("attempted
 * to call a client function from the server") — confirmed for real
 * building `cli/integration-test/run-nextjs-fixture.mjs`. This module (and
 * its imports) has to stay reachable without ever importing `./themeContext`.
 * @barrelExport
 */
export function computeServerThemeCSS(
  initialParameters?: Partial<ThemeParameters & { shadowMode?: ShadowMode }>,
  initialSliceStates?: ToolcribSlicePatches
): ServerThemeCSS {
  const parameters = resolveThemeParameters(initialParameters);
  const sliceStates = initialSliceStatesFor(initialSliceStates);
  const palette = generateHarmonyPalette(parameters);
  const blocks = themeMediaBlocks(parameters, sliceStates, palette, parameters.isDarkMode, parameters.separation);

  return {
    rootVariablesCSS: rootVariablesCSS(themeVariables(parameters, sliceStates, palette), blocks),
    typographyCSS: TOOLCRIB_TYPOGRAPHY_BASE_CSS,
    linkCSS: TOOLCRIB_LINK_CSS,
    keyframesCSS: TOOLCRIB_SHARED_KEYFRAMES_CSS,
    transitionsCSS: TOOLCRIB_THEME_TRANSITIONS_CSS,
    livingColorCSS: TOOLCRIB_LIVING_COLOR_CSS,
    scrollbarCSS: TOOLCRIB_SCROLLBAR_CSS,
    contrastDomainsCSS: buildContrastDomainsCSS(palette, parameters.isDarkMode, parameters.surfaceContrast),
    edgeCSS: TOOLCRIB_EDGE_CSS,
  };
}
