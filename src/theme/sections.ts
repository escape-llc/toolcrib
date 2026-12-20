import type { ThemeSliceContext } from './slice';
import { FACTOR_DEFAULT, FACTOR_ORDER, FACTOR_POINTS, defaultEnv, factorQuery, type Env, type Factor } from './factors';

/**
 * Sections (#1308, amendment A10). A group's themed value is a section `f : E -> S_g` over a declared support, a
 * subset of the factors `{W, R, F}` (`factors.ts`). The emitter turns it into rules: the default point's variables go
 * in the root `:where(:root)` rule, and every non-default point gets one `@media <query>` block carrying only the
 * variables that differ from the point below it (along `W`, a chain) or from the default point (along `R` and `F`).
 * That is the normal form: a tier equal to its predecessor produces no block.
 *
 * The one law (L-media): evaluating the emitted rules at any point `e` of `E` gives `emitAt(value, e)`.
 */

/** One `@media` block of the root sheet: the variables that change at `point` of `factor`. */
export interface MediaBlock {
  readonly factor: Factor;
  readonly point: string;
  /** The media query text, from the factor table. */
  readonly query: string;
  readonly vars: Readonly<Record<string, string>>;
}

/** The part of a group the emitter reads. */
export interface Sectioned<G> {
  readonly support: readonly Factor[];
  readonly emitAt: (value: G, e: Env, ctx?: ThemeSliceContext) => Record<string, string | null>;
}

const clean = (vars: Record<string, string | null>): Record<string, string> => {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(vars)) if (v !== null) out[k] = v;
  return out;
};

/**
 * The `@media` blocks of one group's section, in rule order. A group with an empty support has none. A support of
 * more than one factor needs the nested products of the factors; no group has one yet, so it is refused rather
 * than emitted wrongly.
 */
export function groupBlocks<G>(group: Sectioned<G>, value: G, ctx?: ThemeSliceContext): MediaBlock[] {
  if (group.support.length === 0) return [];
  if (group.support.length > 1) throw new Error(`a section over ${group.support.join(' x ')} is not supported yet`);
  const factor = group.support[0];
  const base = clean(group.emitAt(value, defaultEnv(), ctx));
  let below = base;
  const blocks: MediaBlock[] = [];
  for (const point of FACTOR_POINTS[factor]) {
    if (point === FACTOR_DEFAULT[factor]) continue;
    const here = clean(group.emitAt(value, { ...defaultEnv(), [factor]: point }, ctx));
    // Along the chain `W` the point below is the previous tier; along `R` and `F` (no order) it is the default point.
    const against = factor === 'W' ? below : base;
    const vars = Object.fromEntries(Object.entries(here).filter(([k, v]) => against[k] !== v));
    if (Object.keys(vars).length > 0) blocks.push({ factor, point, query: factorQuery(factor, point)!, vars });
    below = here;
  }
  return blocks;
}

/** Rule order across groups: the `W` tiers ascending first, then `R`, then `F`; the sort is stable. */
export function sortBlocks(blocks: readonly MediaBlock[]): MediaBlock[] {
  const rank = (b: MediaBlock) => FACTOR_ORDER.indexOf(b.factor) * 10 + (FACTOR_POINTS[b.factor] as readonly string[]).indexOf(b.point);
  return [...blocks].sort((a, b) => rank(a) - rank(b));
}
