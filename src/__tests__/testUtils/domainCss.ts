// Issue #1262 (part 2a of #1252): the pure half of the contrast-domain test helpers (no import of the
// module under test), so it can be self-tested before the implementation exists.
//
// Everything here is written from the contract and the definitions, never from src/theme internals:
//  - WCAG 2.2 relative luminance and contrast ratio (SC 1.4.3, 1.4.11) on painted 8-bit sRGB channels
//    (cssEval.ts: wcagLuminance8 / wcagRatio8),
//  - the sRGB painting model (CSS Color 4: gamut clip, gamma encode, round to 8 bits),
//  - CSS Color 5 `color-mix()` in gamma sRGB, written out as plain arithmetic,
//  - Y* = sqrt(1.05 * 0.05) - 0.05, where white and black contrast equally (WCAG),
//  - the contract text of #1262 (domain table, declared properties).

import { paintCss, wcagLuminance8, wcagRatio8, type RGB8 } from './cssEval';

export { wcagLuminance8, wcagRatio8 };
export type { RGB8 };

/** The crossover luminance: black and white text contrast equally on a fill of this luminance (WCAG 2.2). */
export const Y_STAR = Math.sqrt(1.05 * 0.05) - 0.05;

/** Neutral domains: name -> the root token that is the domain's background. */
export const NEUTRAL_DOMAINS: Record<string, string> = {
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
};

/** Filled domains: name -> the root token that is the fill. */
export const FILLED_DOMAINS: Record<string, string> = Object.fromEntries(
  ['primary', 'secondary', 'accent', 'quaternary', 'error', 'success', 'warning', 'info'].map((n) => [n, `--ai-color-${n}`])
);

export const ALL_DOMAINS: string[] = [...Object.keys(NEUTRAL_DOMAINS), ...Object.keys(FILLED_DOMAINS)];
export const BACKGROUND_TOKEN: Record<string, string> = { ...NEUTRAL_DOMAINS, ...FILLED_DOMAINS };

/** Text roles (T50: 4.5:1 on background and highlight). */
export const TEXT_ROLES = [
  '--ai-color-text',
  '--ai-color-text-muted',
  '--ai-color-link',
  '--ai-color-link-visited',
  '--ai-color-placeholder',
  '--ai-color-primary-readable',
  '--ai-color-secondary-readable',
  '--ai-color-error-text',
  '--ai-color-success-text',
  '--ai-color-warning-text',
  '--ai-color-info-text',
] as const;
/** Non-text roles solved at 3:1 in neutral domains (T51). */
export const BORDER_ROLES = ['--ai-color-input-border', '--ai-color-focus-ring'] as const;
/** The four theme-wide selected tokens (T52). */
export const SELECTED_ROLES = [
  '--ai-color-selected',
  '--ai-color-secondary-selected',
  '--ai-color-accent-selected',
  '--ai-color-quaternary-selected',
] as const;
export const HOVER = '--ai-color-hover-bg';
export const BG = '--ai-color-bg';
/** Every custom property a domain rule declares, per the contract. */
export const DOMAIN_CUSTOM_PROPERTIES: string[] = [BG, ...TEXT_ROLES, ...BORDER_ROLES, HOVER, ...SELECTED_ROLES];
/** The nine tokens the root map gains. */
export const NEW_ROOT_TOKENS = [
  '--ai-color-link',
  '--ai-color-link-visited',
  '--ai-color-placeholder',
  '--ai-color-input-border',
  '--ai-color-hover-bg',
  '--ai-color-selected',
  '--ai-color-secondary-selected',
  '--ai-color-accent-selected',
  '--ai-color-quaternary-selected',
] as const;

// ---- parsing the stylesheet --------------------------------------------------------

export interface Decl { name: string; value: string }
const RULE_RE = /\[\s*data-ai-domain\s*=\s*["']?([\w-]+)["']?\s*\]\s*\{([^{}]*)\}/g;

/** Parse every `[data-ai-domain="x"] { ... }` rule. Throws when the text holds none (no vacuous pass). */
export function parseDomainRules(css: string): Map<string, Decl[]> {
  const rules = new Map<string, Decl[]>();
  for (const m of css.matchAll(RULE_RE)) {
    const decls: Decl[] = [];
    for (const d of m[2].split(';')) {
      const t = d.trim();
      if (!t) continue;
      const i = t.indexOf(':');
      if (i < 0) throw new Error(`declaration without a colon in rule ${m[1]}: ${t}`);
      decls.push({ name: t.slice(0, i).trim(), value: t.slice(i + 1).trim() });
    }
    if (rules.has(m[1])) throw new Error(`domain ${m[1]} has more than one rule`);
    rules.set(m[1], decls);
  }
  if (rules.size === 0) throw new Error('no [data-ai-domain="..."] rule found in the stylesheet text');
  return rules;
}

/**
 * The one wrapper the domain rules may sit in (#1289 law N3, owner ruling 2026-12-11 #3: no domain rule applies when
 * forced colors are active). A6 allows "or equivalent", so `(forced-colors: none)` is accepted as well.
 */
const FORCED_COLORS_WRAPPER = /^@media\s+(?:not\s*\(\s*forced-colors\s*:\s*active\s*\)|\(\s*forced-colors\s*:\s*none\s*\))\s*\{([\s\S]*)\}$/i;

/**
 * The stylesheet text left after removing comments, the forced-colors wrapper (its prelude and its closing brace,
 * when the whole text is that one block) and every recognised domain rule (should be only whitespace). Text outside
 * the wrapper, a different at-rule or a second block is still reported.
 */
export function strayText(css: string): string {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '').trim();
  const wrapped = FORCED_COLORS_WRAPPER.exec(text);
  return (wrapped ? wrapped[1] : text).replace(RULE_RE, '').trim();
}

// ---- painting --------------------------------------------------------------------

const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
const lin = (v8: number) => toLinear(v8 / 255).toFixed(12);

/**
 * Rewrites `#rrggbb`, `#rgb` and `rgb(r g b)` / `rgb(r, g, b)` (integers) as a
 * `color(from white srgb-linear ...)` with the exact linear channels, so the existing
 * CSS evaluator (which has no rgb()) paints them; CSS Color 4 section 5.
 */
export function rgbLiteralsToColorFrom(s: string): string {
  const fromChannels = (r: number, g: number, b: number) => `color(from white srgb-linear ${lin(r)} ${lin(g)} ${lin(b)})`;
  return s
    .replace(/rgb\(\s*(\d+)\s*[\s,]\s*(\d+)\s*[\s,]\s*(\d+)\s*\)/g, (_, r: string, g: string, b: string) => fromChannels(+r, +g, +b))
    .replace(/#([0-9a-fA-F]{6})\b/g, (_, h: string) => fromChannels(parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)))
    .replace(/#([0-9a-fA-F]{3})\b/g, (_, h: string) => fromChannels(parseInt(h[0] + h[0], 16), parseInt(h[1] + h[1], 16), parseInt(h[2] + h[2], 16)));
}

/** Rewrite the rgb()/hex literals inside a variable map once, so `paintValue(..., vars, true)` can skip it. */
export function prepareVars(vars: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(vars)) out[k] = rgbLiteralsToColorFrom(v);
  return out;
}

const literalCache = new Map<string, RGB8>();

/**
 * Paint a CSS color value to 8-bit sRGB. `vars` resolves `var()`; a cycle or an unset variable throws
 * (CSS Custom Properties 1: a cycle computes to the guaranteed-invalid value, i.e. nothing paints).
 * `prepared` says `vars` came from `prepareVars`.
 */
export function paintValue(value: string, vars: Record<string, string> = {}, prepared = false): RGB8 {
  if (!value.includes('var(')) {
    const hit = literalCache.get(value);
    if (hit) return hit;
    const p = paintCss(rgbLiteralsToColorFrom(value));
    literalCache.set(value, p);
    return p;
  }
  return paintCss(rgbLiteralsToColorFrom(value), prepared ? vars : prepareVars(vars));
}

/** CSS Color 5 `color-mix(in srgb, c, target p)`: gamma-encoded channels mixed linearly, rounded to 8 bits. */
export function mixToward(c: RGB8, target: 0 | 255, p = 0.12): RGB8 {
  return c.map((v) => Math.round(v * (1 - p) + target * p)) as RGB8;
}

export const isGray = (c: RGB8, g: 0 | 255) => c[0] === g && c[1] === g && c[2] === g;

/** Within 1e-4 of Y* the 4-decimal luminance rounding the contract inlines may flip a choice; skip direction checks there only. */
export const nearYStar = (lum: number) => Math.abs(lum - Y_STAR) < 1e-4;

/** First `n` failures, joined, for a readable assertion message. */
export function report(failures: string[], n = 12): string {
  return `${failures.length} failure(s); first ${Math.min(n, failures.length)}:\n${failures.slice(0, n).join('\n')}`;
}
