/**
 * Step 2b of #1308 (amendment A10: `@media` is a factor of the theme model).
 *
 * The environment `E = W x R x F` (A10), pinned here as LITERALS (the oracle), never read from the code under test:
 *   W viewport      base < sm < md < lg < xl   media feature `min-width` (sm 640, md 768, lg 1024, xl 1280)
 *   R motion        no-preference, reduce      media feature `prefers-reduced-motion`
 *   F forced colours none, active              media feature `forced-colors`
 * |E| = 5 * 2 * 2 = 20 points.
 *
 * The cascade evaluator is written from CSS Media Queries 4 (`<media-condition>`: `not`, `and`, `or`-free here,
 * parenthesised features, `min-width` inclusive; comma = OR), CSS Cascade 4 (specificity, then source order, last
 * write wins; `!important` beats normal) and Selectors 4 section 17 (the specificity function lives in `motionScan.ts`).
 * It is a mini-parser that THROWS on anything it does not understand, so a rule it cannot evaluate can never be
 * silently ignored (no vacuous pass), and on an empty parse.
 */
import { parseStyleRules } from './documentStyles';
import { specificity, cmpSpec, splitTop, type Spec } from './motionScan';

export type Factor = 'W' | 'R' | 'F';
export const W_POINTS = ['base', 'sm', 'md', 'lg', 'xl'] as const;
export const R_POINTS = ['no-preference', 'reduce'] as const;
export const F_POINTS = ['none', 'active'] as const;
export type WPoint = (typeof W_POINTS)[number];
export type RPoint = (typeof R_POINTS)[number];
export type FPoint = (typeof F_POINTS)[number];
export interface Env {
  W: WPoint;
  R: RPoint;
  F: FPoint;
}

/** The viewport width (px) that is the point `w`: the breakpoint itself, so `min-width` inclusiveness is exercised. */
export const W_WIDTH: Record<WPoint, number> = { base: 0, sm: 640, md: 768, lg: 1024, xl: 1280 };

/** All 20 points of E, in W-major order. Throws unless there are exactly 20 distinct ones. */
export function environment(): Env[] {
  const out: Env[] = [];
  for (const W of W_POINTS) for (const R of R_POINTS) for (const F of F_POINTS) out.push({ W, R, F });
  if (new Set(out.map((e) => `${e.W}/${e.R}/${e.F}`)).size !== 20) throw new Error('environment() is not 20 distinct points');
  return out;
}
export const envLabel = (e: Env) => `W=${e.W} R=${e.R} F=${e.F}`;

/** What a browser would answer a media query with: a viewport width and the two preferences. */
export interface MediaContext {
  width: number;
  reduce: boolean;
  forced: boolean;
}
export const contextOf = (e: Env): MediaContext => ({ width: W_WIDTH[e.W], reduce: e.R === 'reduce', forced: e.F === 'active' });

// ---------------------------------------------------------------------------------------------------------------
// Media queries (Media Queries 4)
// ---------------------------------------------------------------------------------------------------------------

function evalFeature(name: string, value: string, ctx: MediaContext): boolean {
  if (name === 'min-width') {
    const m = /^(\d+(?:\.\d+)?)px$/.exec(value);
    if (!m) throw new Error(`unsupported min-width value: ${value}`);
    return ctx.width >= Number(m[1]);
  }
  if (name === 'prefers-reduced-motion') {
    if (value !== 'reduce' && value !== 'no-preference') throw new Error(`unsupported prefers-reduced-motion value: ${value}`);
    return (value === 'reduce') === ctx.reduce;
  }
  if (name === 'forced-colors') {
    if (value !== 'active' && value !== 'none') throw new Error(`unsupported forced-colors value: ${value}`);
    return (value === 'active') === ctx.forced;
  }
  throw new Error(`unsupported media feature: ${name}`);
}

/** The text between a `(` at `open` and its matching `)`. */
function balanced(s: string, open: number): { inner: string; end: number } {
  let depth = 0;
  for (let i = open; i < s.length; i++) {
    if (s[i] === '(') depth++;
    else if (s[i] === ')' && --depth === 0) return { inner: s.slice(open + 1, i), end: i + 1 };
  }
  throw new Error(`unbalanced parenthesis in media query ${JSON.stringify(s)}`);
}

/**
 * `<media-condition>` := `not <in-parens>` | `<in-parens> [and <in-parens>]*`; `<in-parens>` := `( <media-condition> )`
 * or `( <feature> : <value> )`. Per Media Queries 4, `not (a) and (b)` is NOT valid (not cannot mix with and), so it throws.
 */
function evalCondition(text: string, ctx: MediaContext): boolean {
  let s = text.trim();
  let negate = false;
  if (/^not\s*\(/.test(s)) {
    negate = true;
    s = s.slice(3).trim();
  }
  const operands: boolean[] = [];
  let first = true;
  while (s.length > 0) {
    if (!first) {
      const m = /^and\s*(?=\()/.exec(s);
      if (!m) throw new Error(`unsupported media query (expected "and"): ${JSON.stringify(text)}`);
      if (negate) throw new Error(`"not" cannot be combined with "and" without parentheses: ${JSON.stringify(text)}`);
      s = s.slice(m[0].length);
    }
    first = false;
    if (s[0] !== '(') throw new Error(`unsupported media query: ${JSON.stringify(text)}`);
    const { inner, end } = balanced(s, 0);
    s = s.slice(end).trim();
    const feature = /^\s*([a-z-]+)\s*:\s*([^()]+?)\s*$/.exec(inner);
    operands.push(feature ? evalFeature(feature[1], feature[2], ctx) : evalCondition(inner, ctx));
  }
  if (operands.length === 0) throw new Error(`empty media query: ${JSON.stringify(text)}`);
  const all = operands.every(Boolean);
  return negate ? !operands[0] : all;
}

/** A media query list: a comma is OR. Throws on any construct outside min-width / prefers-reduced-motion / forced-colors, `not`, `and`. */
export function matchesQuery(query: string, ctx: MediaContext): boolean {
  const q = query.trim().toLowerCase();
  if (q === '') throw new Error('empty media query');
  return splitTop(q).some((part) => evalCondition(part, ctx));
}

/** The factors a media query names, by feature (min-width -> W, prefers-reduced-motion -> R, forced-colors -> F). */
export function factorsNamed(query: string): Set<Factor> {
  const out = new Set<Factor>();
  for (const m of query.matchAll(/\(\s*([a-z-]+)\s*:/g)) {
    const f = ({ 'min-width': 'W', 'prefers-reduced-motion': 'R', 'forced-colors': 'F' } as Record<string, Factor>)[m[1]];
    if (!f) throw new Error(`media feature with no factor: ${m[1]}`);
    out.add(f);
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// The cascade (Cascade 4) over a sheet, for the root element
// ---------------------------------------------------------------------------------------------------------------

/** Selectors that match the root element, with their specificity computed by Selectors 4 (`:where()` is zero). */
export const ROOT_SELECTORS: ReadonlySet<string> = new Set([':where(:root)', ':root', 'html']);

/** The custom properties a sheet declares in rules that target the root element (none is not an error: a keyframes sheet has none). */
export function rootDeclaredVars(css: string): Set<string> {
  const out = new Set<string>();
  if (css.trim() === '') return out;
  for (const r of parseStyleRules(css)) {
    if (!splitTop(r.selector).some((s) => ROOT_SELECTORS.has(s))) continue;
    for (const [n] of r.declarations) if (n.startsWith('--')) out.add(n);
  }
  return out;
}

export interface RootRule {
  /** `@media` preludes enclosing the rule, outermost first, without the `@media` keyword. */
  queries: string[];
  /** Index in source order across the sheet's root-targeting rules. */
  order: number;
  specificity: Spec;
  decls: Array<[name: string, value: string, important: boolean]>;
}

/** The rules of `css` that target the root element, in source order. Throws when there is none. */
export function rootRules(css: string): RootRule[] {
  const out: RootRule[] = [];
  for (const r of parseStyleRules(css)) {
    const selectors = splitTop(r.selector).filter((s) => ROOT_SELECTORS.has(s));
    if (selectors.length === 0) continue;
    const best = selectors.map(specificity).sort(cmpSpec).pop()!;
    const queries = r.context.map((c) => {
      const m = /^@media\s+([\s\S]+)$/.exec(c);
      if (!m) throw new Error(`unsupported at-rule around a root rule: ${c}`);
      return m[1].trim();
    });
    out.push({
      queries,
      order: out.length,
      specificity: best,
      decls: r.declarations.filter(([n]) => n !== '').map(([n, v]) => {
        const imp = /\s*!important\s*$/.test(v);
        return [n, imp ? v.replace(/\s*!important\s*$/, '') : v, imp];
      }),
    });
  }
  if (out.length === 0) throw new Error(`no root-targeting rule in: ${css.slice(0, 80)}`);
  return out;
}

export const ruleMatches = (r: RootRule, ctx: MediaContext): boolean => r.queries.every((q) => matchesQuery(q, ctx));

/** The cascade's winner per property for the root element: `!important` first, then specificity, then later source order. */
export function resolve(rules: readonly RootRule[], ctx: MediaContext): Record<string, string> {
  const best = new Map<string, { value: string; imp: boolean; spec: Spec; order: number }>();
  for (const r of rules) {
    if (!ruleMatches(r, ctx)) continue;
    for (const [name, value, imp] of r.decls) {
      const prev = best.get(name);
      const wins = !prev || (imp !== prev.imp ? imp : cmpSpec(r.specificity, prev.spec) !== 0 ? cmpSpec(r.specificity, prev.spec) > 0 : r.order >= prev.order);
      if (wins) best.set(name, { value, imp, spec: r.specificity, order: r.order });
    }
  }
  return Object.fromEntries([...best].map(([k, v]) => [k, v.value]));
}

/** The root element's resolved properties after the sheet(s) `css`, in the environment `e`. Later sheets come later in source order. */
export function cascadeAt(css: string | readonly string[], e: Env): Record<string, string> {
  const sheets = typeof css === 'string' ? [css] : css;
  const rules: RootRule[] = [];
  for (const sheet of sheets) for (const r of rootRules(sheet)) rules.push({ ...r, order: rules.length });
  return resolve(rules, contextOf(e));
}

/** The values of `keys` in `got`; a missing key is `undefined` (so toEqual shows it). */
export const pick = (got: Record<string, string>, keys: readonly string[]): Record<string, string | undefined> =>
  Object.fromEntries(keys.map((k) => [k, got[k]]));
