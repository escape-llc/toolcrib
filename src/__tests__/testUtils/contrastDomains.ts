// Issue #1262 (part 2a of #1252): test helpers for the contrast-domain laws T50-T56. The pure half
// (parsing, painting, constants, WCAG helpers) is `domainCss.ts`; this file adds what needs the
// code under test: `buildContrastDomainsCSS` (the API being designed) evaluated for a theme.
// The expected values never come from it: backgrounds are painted from the existing root map
// (`paletteToCSSVariables`, an input), everything else from the definitions in `domainCss.ts`.

import { buildContrastDomainsCSS } from '../../theme/contrastDomains';
import {
  ALL_DOMAINS,
  BACKGROUND_TOKEN,
  NEUTRAL_DOMAINS,
  HOVER,
  parseDomainRules,
  paintValue,
  prepareVars,
  wcagLuminance8,
  type Decl,
  type RGB8,
} from './domainCss';
import { type Theme } from './themeGrid';

export * from './domainCss';
export { gridThemes, gridBaseColors, makeTheme, GRID_SIZE, type Theme, type BaseColor } from './themeGrid';

export interface DomainView {
  name: string;
  neutral: boolean;
  decls: Decl[];
  byName: Map<string, string>;
  /** The domain's own background, painted from the root map. */
  bg: RGB8;
  bgLum: number;
  /** Paint any declared custom property of this rule. */
  paint: (token: string) => RGB8;
  hover: RGB8;
}

export interface ThemeView {
  theme: Theme;
  css: string;
  domains: Map<string, DomainView>;
}

const viewCache = new Map<string, ThemeView>();

/**
 * Build the stylesheet for a theme and evaluate every domain. Throws unless all 19 domains are present.
 * Cached per theme id within a test file (the grid is walked by several laws), so each stylesheet is built and
 * painted once per file.
 */
export function viewTheme(theme: Theme): ThemeView {
  const hit = viewCache.get(theme.id);
  if (hit) return hit;
  const view = buildView(theme);
  viewCache.set(theme.id, view);
  return view;
}

function buildView(theme: Theme): ThemeView {
  const css = buildContrastDomainsCSS(theme.palette, theme.isDarkMode, theme.surfaceContrast);
  const rules = parseDomainRules(css);
  const missing = ALL_DOMAINS.filter((d) => !rules.has(d));
  if (missing.length > 0) throw new Error(`${theme.id}: domains missing from the stylesheet: ${missing.join(', ')}`);
  const rootPrepared = prepareVars(theme.root);
  const domains = new Map<string, DomainView>();
  for (const name of ALL_DOMAINS) {
    const decls = rules.get(name)!;
    const byName = new Map(decls.map((d) => [d.name, d.value]));
    const vars = { ...rootPrepared, ...prepareVars(Object.fromEntries(decls.filter((d) => d.name.startsWith('--')).map((d) => [d.name, d.value]))) };
    const bgTokenValue = rootPrepared[BACKGROUND_TOKEN[name]];
    if (bgTokenValue === undefined) throw new Error(`root map has no ${BACKGROUND_TOKEN[name]}`);
    const bg = paintValue(bgTokenValue, rootPrepared, true);
    const painted = new Map<string, RGB8>();
    const paint = (token: string): RGB8 => {
      const hit = painted.get(token);
      if (hit) return hit;
      const v = byName.get(token);
      if (v === undefined) throw new Error(`${theme.id} [${name}]: ${token} is not declared`);
      const p = paintValue(v, vars, true);
      painted.set(token, p);
      return p;
    };
    domains.set(name, {
      name,
      neutral: name in NEUTRAL_DOMAINS,
      decls,
      byName,
      bg,
      bgLum: wcagLuminance8(bg),
      paint,
      hover: paint(HOVER),
    });
  }
  return { theme, css, domains };
}
