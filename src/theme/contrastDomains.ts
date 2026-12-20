import { type GeneratedPalette, paletteToCSSVariables, TEXT_TONE_SECONDARY } from './harmonies';
import { hsvToCSS, hsvToHslPercents } from './hsv';
import { solveRatio } from './cssContrast';
import { resolveSurfaceContrast } from './defaultParameters';
import { type Size3 } from './scale';
import type { ContrastDomainName } from './contrastDomainName';
import { factorQuery } from './factors';

/**
 * The id of the contrast-domain `<style>` element (`ThemeProvider` injects it,
 * and `computeServerThemeCSS` returns its text as `contrastDomainsCSS`).
 * @barrelExport
 */
export const TOOLCRIB_CONTRAST_DOMAINS_STYLE_ID = 'toolcrib-contrast-domains';

/**
 * Contrast domains (#1262, part 2a of #1252): one rule per background,
 * `[data-ai-domain="<name>"] { ... }`, that redeclares the text, link,
 * placeholder, border, focus ring, highlight and selected colors so each one
 * clears its WCAG ratio against that background and against its highlight.
 * There is no `@scope` or `@layer`: a rule declares its properties on the
 * domain element itself, so the nearest domain wins by inheritance, and the
 * rule also sets `color` so inherited text follows the domain. The rule never
 * paints a background; the component that sets the attribute does.
 *
 * Put the attribute on descendants of `<html>`, not on `<html>` itself.
 *
 * Every value is an `rgb()` literal solved here from the palette (see
 * `solveLiteral`), never a relative-color expression and never a `var()` of a
 * property the same rule declares (a custom property defined from its own
 * previous value is a cycle and computes to nothing). Whether the text lightens
 * or darkens is decided in JavaScript from the background's painted luminance
 * against Y*, the luminance where black and white text tie, never from the
 * theme's dark-mode flag.
 *
 * The module has no `'use client'` directive and no module-scope side effects,
 * so `computeServerThemeCSS` can import it.
 * @barrelExport
 */
export function buildContrastDomainsCSS(
  palette: GeneratedPalette,
  isDarkMode: boolean,
  surfaceContrast?: Size3
): string {
  const ctx = buildContext(palette, isDarkMode, surfaceContrast);
  const rules = domainNames().map((name) => ruleText(name, domainDeclarations(name, ctx.backgrounds[name], ctx))).join('\n');
  // Under forced colors no domain rule applies (system colors win): every declaration, `color` and
  // `color-scheme` included, sits inside the one condition.
  return `@media not ${factorQuery('F', 'active')} {\n${rules}\n}`;
}

/**
 * The one rule for a single domain, given its background as a CSS color
 * literal (`rgb(r g b)`, `rgb(r, g, b)` or `hsl(...)`) and that color's WCAG
 * relative luminance (unrounded). `buildContrastDomainsCSS` is made of it.
 * @barrelExport
 */
export function contrastDomainRule(
  domain: ContrastDomainName,
  background: { color: string; luminance: number },
  palette: GeneratedPalette,
  isDarkMode: boolean,
  surfaceContrast?: Size3
): string {
  if (!(domain in DOMAIN_BACKGROUND_TOKEN)) throw new Error(`unknown contrast domain: ${domain}`);
  const ctx = buildContext(palette, isDarkMode, surfaceContrast);
  return ruleText(domain, domainDeclarations(domain, background, ctx));
}

/**
 * The nine tokens the root map gains: the `page` domain's values, except
 * `--ai-color-link` and `-link-visited`, which equal the readable colors the
 * link rule already falls back to, so existing links do not change.
 * @barrelExport
 */
export function contrastRootVariables(
  palette: GeneratedPalette,
  isDarkMode: boolean,
  surfaceContrast?: Size3
): Record<string, string> {
  const ctx = buildContext(palette, isDarkMode, surfaceContrast);
  const page = new Map(domainDeclarations('page', ctx.backgrounds.page, ctx));
  const take = (name: string): string => {
    const v = page.get(name);
    if (v === undefined) throw new Error(`page domain does not declare ${name}`);
    return v;
  };
  // Static string literals on purpose: the manifest scanner reads names from source text.
  return {
    '--ai-color-link': hsvToCSS(palette.primaryReadable),
    '--ai-color-link-visited': hsvToCSS(palette.secondaryReadable),
    '--ai-color-placeholder': take('--ai-color-placeholder'),
    '--ai-color-input-border': take('--ai-color-input-border'),
    '--ai-color-hover-bg': take('--ai-color-hover-bg'),
    '--ai-color-selected': take('--ai-color-selected'),
    '--ai-color-secondary-selected': take('--ai-color-secondary-selected'),
    '--ai-color-accent-selected': take('--ai-color-accent-selected'),
    '--ai-color-quaternary-selected': take('--ai-color-quaternary-selected'),
  };
}

// ---- domains ------------------------------------------------------------------------

/** Domain name to the root token that is its background. Neutral first, then filled. */
const DOMAIN_BACKGROUND_TOKEN = {
  page: '--ai-color-bg',
  surface: '--ai-color-surface',
  'surface-container': '--ai-color-surface-container',
  'surface-0': '--ai-color-surface-0',
  'surface-1': '--ai-color-surface-1',
  'surface-2': '--ai-color-surface-2',
  'surface-3': '--ai-color-surface-3',
  'error-bg': '--ai-color-error-bg',
  'success-bg': '--ai-color-success-bg',
  'warning-bg': '--ai-color-warning-bg',
  'info-bg': '--ai-color-info-bg',
  primary: '--ai-color-primary',
  secondary: '--ai-color-secondary',
  accent: '--ai-color-accent',
  quaternary: '--ai-color-quaternary',
  error: '--ai-color-error',
  success: '--ai-color-success',
  warning: '--ai-color-warning',
  info: '--ai-color-info',
} satisfies Record<ContrastDomainName, string>;
/** The names this table has a rule for (a type-level equality with `ContrastDomainName` is asserted in a test). */
export type ContrastDomainKeys = keyof typeof DOMAIN_BACKGROUND_TOKEN;
// Computed on use, not at module scope: a call here would survive tree-shaking.
const NEUTRAL_COUNT = 11;
const domainNames = () => Object.keys(DOMAIN_BACKGROUND_TOKEN) as ContrastDomainName[];
const neutralNames = () => domainNames().slice(0, NEUTRAL_COUNT);
const isNeutral = (domain: string) => (neutralNames() as string[]).includes(domain);

// ---- color helpers (painted 8-bit sRGB) ---------------------------------------------

type RGB8 = [number, number, number];

/** WCAG relative luminance below which white text beats black: sqrt(1.05 * 0.05) - 0.05. */
const Y_STAR = Math.sqrt(1.05 * 0.05) - 0.05;
const HIGHLIGHT_MIX = 0.12;

const linearize = (c: number) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
const lum8 = ([r, g, b]: RGB8) => 0.2126 * linearize(r / 255) + 0.7152 * linearize(g / 255) + 0.0722 * linearize(b / 255);

/** CSS Color 4 HSL to gamma sRGB channels in 0..1 (unrounded). */
function hslToRgb01(h: number, s: number, l: number): RGB8 {
  const hh = ((h % 360) + 360) % 360;
  const f = (n: number) => {
    const k = (n + hh / 30) % 12;
    const a = s * Math.min(l, 1 - l);
    return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return [f(0), f(8), f(4)];
}

/** A literal's gamma sRGB channels in 0..1, unrounded (an `rgb()` literal is already whole 8-bit values). */
function parseColor01(color: string): RGB8 {
  const c = color.trim();
  const rgb = /^rgb\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)\s*\)$/.exec(c);
  if (rgb) return [Number(rgb[1]) / 255, Number(rgb[2]) / 255, Number(rgb[3]) / 255];
  const hsl = /^hsl\(\s*(-?[\d.]+)(?:deg)?[\s,]+([\d.]+)%[\s,]+([\d.]+)%\s*\)$/.exec(c);
  if (hsl) return hslToRgb01(Number(hsl[1]), Number(hsl[2]) / 100, Number(hsl[3]) / 100);
  throw new Error(`contrastDomains: cannot read color ${color}`);
}

const to8 = (x: number) => Math.round(Math.min(1, Math.max(0, x)) * 255);

/** The color as a browser paints it: clipped and rounded to 8 bits. */
function parseColor(color: string, hue: number): RGB8 {
  const [r, g, b] = parseColor01(color.replace('var(--ai-hue-base)', String(hue)));
  return [to8(r), to8(g), to8(b)];
}

const gammaEncode = (c: number) => (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/**
 * `seed` moved (luminance only) until it reaches `solveRatio(guarantee)`:1 against a background of luminance `y`,
 * returned as an `rgb()` literal. The same arithmetic as `darken`/`lighten` in `cssContrast.ts`, evaluated here
 * because the reference luminance is known at theme time: a relative-color expression is about 500 to 1000
 * characters, and 19 rules of them made an 86 KB stylesheet that every page and every theme change re-parses.
 * The 0.06 margin in `solveRatio` is what holds the guarantee through the 8-bit rounding done here.
 */
function solveLiteral(seed: string, lightens: boolean, y: number, guarantee: number): string {
  const ratio = solveRatio(guarantee);
  const [sr, sg, sb] = parseColor01(seed).map((c) => linearize(c));
  const L = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
  let out: [number, number, number];
  if (!lightens) {
    const T = clamp01((y + 0.05) / ratio - 0.05);
    const k = Math.min(1, T / Math.max(L(sr, sg, sb), 0.0001));
    out = [sr * k, sg * k, sb * k];
  } else {
    const T = clamp01(ratio * (y + 0.05) - 0.05);
    const k = Math.min(Math.max(1, T / Math.max(L(sr, sg, sb), 0.0001)), 1 / Math.max(sr, sg, sb, 0.0001));
    const [r, g, b] = [sr * k, sg * k, sb * k];
    const t = Math.max(0, (T - L(r, g, b)) / Math.max(1 - L(r, g, b), 0.0001));
    out = [r + (1 - r) * t, g + (1 - g) * t, b + (1 - b) * t];
  }
  return rgbLiteral([to8(gammaEncode(out[0])), to8(gammaEncode(out[1])), to8(gammaEncode(out[2]))]);
}

/** The painted channels mixed 12% toward `target` in gamma sRGB (CSS Color 5 `color-mix(in srgb)`), rounded. */
const mixToward = (c: RGB8, target: 0 | 255): RGB8 =>
  c.map((v) => Math.round(v * (1 - HIGHLIGHT_MIX) + target * HIGHLIGHT_MIX)) as RGB8;
const rgbLiteral = (c: RGB8) => `rgb(${c[0]} ${c[1]} ${c[2]})`;
const BLACK = 'rgb(0 0 0)';
const WHITE = 'rgb(255 255 255)';

// ---- the per-theme context ----------------------------------------------------------

interface Background { color: string; luminance: number }

interface Context {
  /** Seeds: the colors the solves start from, as literals. */
  seeds: {
    text: string;
    muted: string;
    primaryReadable: string;
    secondaryReadable: string;
    border: string;
    focusRing: string;
    errorText: string;
    successText: string;
    warningText: string;
    infoText: string;
  };
  /** Each domain's own background as painted. */
  backgrounds: Record<string, Background>;
  /** The four theme-wide selected colors, solved once against every neutral background and highlight. */
  selected: { primary: string; secondary: string; accent: string; quaternary: string };
}

// The provider asks for the same theme's context three times per change (root
// variables, stylesheet text, and the server mirror); keep the last one. A pure
// function of its arguments, so a hit is indistinguishable from a rebuild.
let lastContext: { palette: GeneratedPalette; isDarkMode: boolean; sc: Size3; value: Context } | undefined;

function buildContext(palette: GeneratedPalette, isDarkMode: boolean, surfaceContrast?: Size3): Context {
  const sc = resolveSurfaceContrast(surfaceContrast);
  if (lastContext && lastContext.palette === palette && lastContext.isDarkMode === isDarkMode && lastContext.sc === sc) {
    return lastContext.value;
  }
  const value = computeContext(palette, isDarkMode, sc);
  lastContext = { palette, isDarkMode, sc, value };
  return value;
}

function computeContext(palette: GeneratedPalette, isDarkMode: boolean, sc: Size3): Context {
  const root = paletteToCSSVariables(palette, 'md', 'md', 'md', isDarkMode, sc);
  const hue = Math.round(palette.base.h);
  const lit = (s: string) => s.replace('var(--ai-hue-base)', String(hue));
  const mutedTone = TEXT_TONE_SECONDARY[isDarkMode ? 'dark' : 'light'];
  const muted = hsvToHslPercents({ h: palette.base.h, ...mutedTone });

  const backgrounds: Record<string, Background> = {};
  for (const name of domainNames()) {
    const painted = parseColor(root[DOMAIN_BACKGROUND_TOKEN[name]], hue);
    backgrounds[name] = { color: rgbLiteral(painted), luminance: lum8(painted) };
  }

  // Extreme luminance over every neutral background and its highlight.
  let lowest = Infinity;
  let highest = -Infinity;
  for (const name of neutralNames()) {
    const bg = parseColor(backgrounds[name].color, hue);
    const y = backgrounds[name].luminance;
    const hl = lum8(mixToward(bg, y < Y_STAR ? 255 : 0));
    lowest = Math.min(lowest, y, hl);
    highest = Math.max(highest, y, hl);
  }
  const solveSelected = (fill: string) =>
    isDarkMode ? solveLiteral(fill, true, highest, 3) : solveLiteral(fill, false, lowest, 3);

  return {
    seeds: {
      text: lit(root['--ai-color-text']),
      muted: `hsl(${muted.h} ${muted.s}% ${muted.l}%)`,
      primaryReadable: hsvToCSS(palette.primaryReadable),
      secondaryReadable: hsvToCSS(palette.secondaryReadable),
      border: lit(root['--ai-color-border']),
      focusRing: lit(root['--ai-color-focus-ring']),
      errorText: hsvToCSS(palette.subThemes.error.textSeed),
      successText: hsvToCSS(palette.subThemes.success.textSeed),
      warningText: hsvToCSS(palette.subThemes.warning.textSeed),
      infoText: hsvToCSS(palette.subThemes.info.textSeed),
    },
    backgrounds,
    selected: {
      primary: solveSelected(lit(root['--ai-color-primary'])),
      secondary: solveSelected(lit(root['--ai-color-secondary'])),
      accent: solveSelected(lit(root['--ai-color-accent'])),
      quaternary: solveSelected(lit(root['--ai-color-quaternary'])),
    },
  };
}

// ---- one rule -----------------------------------------------------------------------

function ruleText(domain: string, decls: Array<[string, string]>): string {
  return `[data-ai-domain="${domain}"] {\n${decls.map(([k, v]) => `  ${k}: ${v};`).join('\n')}\n}`;
}

function domainDeclarations(domain: string, bg: Background, ctx: Context): Array<[string, string]> {
  // Strictly below Y* the text lightens (white); at or above it darkens (black). Unrounded luminance.
  const lightens = bg.luminance < Y_STAR;
  const base = parseColor(bg.color, 0);
  const scheme: [string, string] = ['color-scheme', lightens ? 'dark' : 'light'];
  const colorDecl: [string, string] = ['color', 'var(--ai-color-text)'];

  // Names are static string literals on purpose: the manifest scanner reads them from source text.
  if (!isNeutral(domain)) {
    const fg = lightens ? WHITE : BLACK;
    // Mixed away from the text, so contrast on the highlight is at least that on the fill.
    const highlight = rgbLiteral(mixToward(base, lightens ? 0 : 255));
    return [
      ['--ai-color-bg', bg.color],
      ['--ai-color-text', fg],
      ['--ai-color-text-muted', fg],
      ['--ai-color-link', fg],
      ['--ai-color-link-visited', fg],
      ['--ai-color-placeholder', fg],
      ['--ai-color-input-border', fg],
      ['--ai-color-focus-ring', fg],
      ['--ai-color-hover-bg', highlight],
      ['--ai-color-selected', fg],
      ['--ai-color-secondary-selected', fg],
      ['--ai-color-accent-selected', fg],
      ['--ai-color-quaternary-selected', fg],
      ['--ai-color-primary-readable', fg],
      ['--ai-color-secondary-readable', fg],
      ['--ai-color-error-text', fg],
      ['--ai-color-success-text', fg],
      ['--ai-color-warning-text', fg],
      ['--ai-color-info-text', fg],
      colorDecl,
      scheme,
    ];
  }

  const hl = mixToward(base, lightens ? 255 : 0);
  // One reference luminance that passes on both the background and the highlight.
  const hlLum = lum8(hl);
  const ref = lightens ? Math.max(bg.luminance, hlLum) : Math.min(bg.luminance, hlLum);
  const solve = (seed: string, guarantee: number) => solveLiteral(seed, lightens, ref, guarantee);
  const s = ctx.seeds;
  return [
    ['--ai-color-bg', bg.color],
    ['--ai-color-text', solve(s.text, 4.5)],
    ['--ai-color-text-muted', solve(s.muted, 4.5)],
    ['--ai-color-link', solve(s.primaryReadable, 4.5)],
    ['--ai-color-link-visited', solve(s.secondaryReadable, 4.5)],
    ['--ai-color-placeholder', solve(s.muted, 4.5)],
    ['--ai-color-input-border', solve(s.border, 3)],
    ['--ai-color-focus-ring', solve(s.focusRing, 3)],
    ['--ai-color-hover-bg', rgbLiteral(hl)],
    ['--ai-color-selected', ctx.selected.primary],
    ['--ai-color-secondary-selected', ctx.selected.secondary],
    ['--ai-color-accent-selected', ctx.selected.accent],
    ['--ai-color-quaternary-selected', ctx.selected.quaternary],
    ['--ai-color-primary-readable', solve(s.primaryReadable, 4.5)],
    ['--ai-color-secondary-readable', solve(s.secondaryReadable, 4.5)],
    ['--ai-color-error-text', solve(s.errorText, 4.5)],
    ['--ai-color-success-text', solve(s.successText, 4.5)],
    ['--ai-color-warning-text', solve(s.warningText, 4.5)],
    ['--ai-color-info-text', solve(s.infoText, 4.5)],
    colorDecl,
    scheme,
  ];
}
