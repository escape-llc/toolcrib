/**
 * LAWS.md Z06 (an extent is `min(100vw or 100vh, unit x scale x step)` on its own axis; the stylesheet picks the
 * breakpoint tier).
 * Issue #1240 (campaign #1202): the extent domain, a viewport-relative sibling of the
 * rem scale domains. Laws of `scale.ts`'s extent API.
 *
 * Oracles: the issue body and the "Step 0b rulings" comment (the arbiter's frozen
 * misreadings). The numbers are data in two tables (`EXTENT_UNITS`, vw; `EXTENT_UNITS_BLOCK`, vh);
 * the laws below assert structure from those exports, and ONE test pins the ruled numbers so
 * changing them is deliberate. Expected values are computed here from the tables and
 * `Math.min`, never from the code under test. The CSS is parsed by test helpers written from
 * the ruling's shape (a `:root` block, then one `@media (min-width: Npx)` block per tier in
 * BREAKPOINT_ORDER), and those helpers are proven with seeded counter-examples.
 *
 * Interfaces assumed (exported from src/theme/scale.ts): EXTENT_UNITS, EXTENT_UNITS_BLOCK
 * (Record<'base' | Breakpoint, number>), resolveExtent(step, axis).
 *
 * #1308 amendment A10: there is no separate extent stylesheet. The extent units are a section over
 * the viewport factor, emitted into the root sheet (base row in the root rule, one `@media
 * (min-width)` block per tier). The structure laws are checked on the root sheet's extent part.
 */
import { describe, it, expect } from 'vitest';
import {
  EXTENT_UNITS, EXTENT_UNITS_BLOCK, resolveExtent, scaleVariables, scaleInitialValuesCSS,
  SCALE_DOMAINS, SCALE_UNITS, SIZE5_STEPS, STEP_MULTIPLIERS, type Size5,
} from '../theme/scale';
import { computeServerThemeCSS } from '../theme/serverThemeCSS';
import { BREAKPOINTS, BREAKPOINT_ORDER } from '../theme/responsive';
import { evalCss } from './testUtils/cssCalc';

type Tier = 'base' | (typeof BREAKPOINT_ORDER)[number];
const TIERS: readonly Tier[] = ['base', ...BREAKPOINT_ORDER];
const INLINE_VAR = '--ai-unit-extent';
const BLOCK_VAR = '--ai-unit-extent-block';

// ------------------------------------------------------------------ CSS helpers

type Decls = Record<string, string>;
interface Parsed { base: Decls; tiers: Array<{ width: number; vars: Decls }>; mediaCount: number }

function decls(body: string): Decls {
  const out: Decls = {};
  for (const m of body.matchAll(/(--[\w-]+)\s*:\s*([^;}]+);?/g)) out[m[1]] = m[2].trim();
  return out;
}

function parseExtentCSS(css: string): Parsed {
  const at = css.indexOf('@media');
  const baseText = at < 0 ? css : css.slice(0, at);
  const rootBody = /:where\(:root\)\s*\{([^}]*)\}/.exec(baseText);
  const tiers: Parsed['tiers'] = [];
  for (const m of css.matchAll(/@media\s*\(\s*min-width:\s*(\d+)px\s*\)\s*\{\s*:where\(:root\)\s*\{([^}]*)\}\s*\}/g)) {
    tiers.push({ width: Number(m[1]), vars: decls(m[2]) });
  }
  return { base: rootBody ? decls(rootBody[1]) : {}, tiers, mediaCount: (css.match(/@media/g) ?? []).length };
}

function renderExtentCSS(p: Parsed): string {
  const body = (d: Decls) => Object.entries(d).map(([k, v]) => `    ${k}: ${v};`).join('\n');
  const media = p.tiers.map((t) => `@media (min-width: ${t.width}px) {\n  :where(:root) {\n${body(t.vars)}\n  }\n}`);
  return [`:where(:root) {\n${body(p.base)}\n}`, ...media].join('\n');
}

const row = (tier: Tier): Decls => ({ [INLINE_VAR]: `${EXTENT_UNITS[tier]}vw`, [BLOCK_VAR]: `${EXTENT_UNITS_BLOCK[tier]}vh` });

/** Every way the emitted CSS disagrees with the ruled structure; empty means it holds. */
function checkExtentCSS(css: string): string[] {
  const problems: string[] = [];
  const p = parseExtentCSS(css);
  const same = (a: Decls, b: Decls) => JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort());
  if (!same(p.base, row('base'))) problems.push(`base :root block is ${JSON.stringify(p.base)}`);
  if (p.mediaCount !== BREAKPOINT_ORDER.length || p.tiers.length !== BREAKPOINT_ORDER.length) problems.push(`media block count ${p.mediaCount}/${p.tiers.length}`);
  BREAKPOINT_ORDER.forEach((bp, i) => {
    const t = p.tiers[i];
    if (!t) return;
    if (t.width !== BREAKPOINTS[bp]) problems.push(`block ${i} is min-width ${t.width}px, expected ${bp} ${BREAKPOINTS[bp]}px`);
    if (!same(t.vars, row(bp))) problems.push(`block ${i} (${bp}) declares ${JSON.stringify(t.vars)}`);
  });
  if (/max-width/.test(css)) problems.push('uses max-width');
  return problems;
}

/** The value a browser would compute for `resolveExtent` at one tier and scale. */
function evaluate(expr: string, tier: Tier, scale: number): number {
  return evalCss(expr, { ...scaleVariables(scale), ...row(tier) });
}

// ------------------------------------------------------------------ tables

describe('the extent tables are two data tables on the base and four breakpoint tiers', () => {
  it('both tables have exactly the keys base, sm, md, lg, xl, each a positive finite number', () => {
    for (const t of [EXTENT_UNITS, EXTENT_UNITS_BLOCK]) {
      expect(Object.keys(t).sort()).toEqual([...TIERS].sort());
      for (const k of TIERS) expect(Number.isFinite(t[k]) && t[k] > 0, k).toBe(true);
    }
  });

  it('the md row is monotone non-increasing across tiers, in both tables (a wider screen asks for a smaller share)', () => {
    for (const t of [EXTENT_UNITS, EXTENT_UNITS_BLOCK]) {
      const vals = TIERS.map((k) => t[k]);
      for (let i = 1; i < vals.length; i++) expect(vals[i], `${TIERS[i]} <= ${TIERS[i - 1]}`).toBeLessThanOrEqual(vals[i - 1]);
    }
  });

  it('ruled numbers, pinned in one place so changing them is deliberate: vw 85/60/45/35/30, vh 50/45/40/35/30', () => {
    expect(EXTENT_UNITS).toEqual({ base: 85, sm: 60, md: 45, lg: 35, xl: 30 });
    expect(EXTENT_UNITS_BLOCK).toEqual({ base: 50, sm: 45, md: 40, lg: 35, xl: 30 });
  });

  it('extent is not a member of SCALE_DOMAINS or SCALE_UNITS (it is a sibling domain)', () => {
    expect(SCALE_DOMAINS as readonly string[]).not.toContain('extent');
    expect(Object.keys(SCALE_UNITS).some((k) => /extent/.test(k))).toBe(false);
  });
});

// ------------------------------------------------------------------ resolveExtent

describe('resolveExtent: min(100vw|100vh, calc(unit * scale * step))', () => {
  const inline = (s: Size5) => resolveExtent(s, 'inline');
  const block = (s: Size5) => resolveExtent(s, 'block');

  it('the cap is the outer min() with the viewport length FIRST and the calc() as the right operand', () => {
    for (const s of SIZE5_STEPS) {
      expect(inline(s).startsWith('min(100vw, calc(')).toBe(true);
      expect(inline(s).endsWith('))')).toBe(true);
      expect(block(s).startsWith('min(100vh, calc(')).toBe(true);
      expect(block(s).endsWith('))')).toBe(true);
    }
  });

  it('the calc is exactly unit * scale * step, each variable once, in the right axis (scale applied once)', () => {
    for (const s of SIZE5_STEPS) {
      const i = inline(s);
      const b = block(s);
      expect(i).toBe(`min(100vw, calc(var(${INLINE_VAR}) * var(--ai-scale) * var(--ai-scale-${s})))`);
      expect(b).toBe(`min(100vh, calc(var(${BLOCK_VAR}) * var(--ai-scale) * var(--ai-scale-${s})))`);
      for (const text of [i, b]) {
        expect(text.split('var(--ai-scale)').length - 1, 'scale once').toBe(1);
        expect(text.split(`var(--ai-scale-${s})`).length - 1, 'step once').toBe(1);
      }
    }
  });

  it('the viewport units are not mixed: the inline axis never mentions vh or the block unit, the block axis never vw or the inline unit', () => {
    for (const s of SIZE5_STEPS) {
      expect(inline(s)).not.toMatch(/vh|--ai-unit-extent-block/);
      expect(block(s)).not.toMatch(/vw/);
      expect(block(s)).not.toContain(`var(${INLINE_VAR})`);
    }
  });

  it('evaluates to min(100, unit * scale * multiplier) at every tier, step and scale, in both axes (independent arithmetic)', () => {
    for (const tier of TIERS) {
      for (const s of SIZE5_STEPS) {
        for (const scale of [0.5, 0.8, 1, 1.25, 2, 3]) {
          const mult = STEP_MULTIPLIERS[s];
          expect(evaluate(inline(s), tier, scale), `${tier} ${s} x${scale} inline`).toBeCloseTo(Math.min(100, EXTENT_UNITS[tier] * scale * mult), 9);
          expect(evaluate(block(s), tier, scale), `${tier} ${s} x${scale} block`).toBeCloseTo(Math.min(100, EXTENT_UNITS_BLOCK[tier] * scale * mult), 9);
        }
      }
    }
  });

  it('never exceeds the viewport: 100 at most, however large the scale (a cap on the wrong operand would fail this)', () => {
    for (const tier of TIERS) {
      for (const s of SIZE5_STEPS) {
        expect(evaluate(inline(s), tier, 100)).toBe(100);
        expect(evaluate(block(s), tier, 100)).toBe(100);
        expect(evaluate(inline(s), tier, 1)).toBeLessThanOrEqual(100);
      }
    }
    // base xl at scale 2 is 85 * 2 * 2 = 340, so it is clipped to the viewport
    expect(evaluate(inline('xl'), 'base', 2)).toBe(100);
  });

  it('scale applies once: doubling the scale doubles an uncapped value, not quadruples it', () => {
    const one = evaluate(inline('xs'), 'xl', 1);
    expect(evaluate(inline('xs'), 'xl', 2)).toBeCloseTo(one * 2, 9);
    const oneB = evaluate(block('xs'), 'xl', 1);
    expect(evaluate(block('xs'), 'xl', 2)).toBeCloseTo(oneB * 2, 9);
  });

  it('the step multiplier comes from --ai-scale-<step>: md at scale 1 is the bare unit', () => {
    expect(evaluate(inline('md'), 'md', 1)).toBe(EXTENT_UNITS.md);
    expect(evaluate(block('md'), 'md', 1)).toBe(EXTENT_UNITS_BLOCK.md);
  });

  it('the md width at scale 1 is monotone non-increasing from the base to the xl tier', () => {
    for (const axis of ['inline', 'block'] as const) {
      const vals = TIERS.map((t) => evaluate(resolveExtent('md', axis), t, 1));
      for (let i = 1; i < vals.length; i++) expect(vals[i]).toBeLessThanOrEqual(vals[i - 1]);
    }
  });
});

// ------------------------------------------------------------------ the root sheet's extent part

/**
 * The extent part of a root sheet: the extent declarations of the base rule, then every `@media` block that
 * declares an extent variable, whole (so a block that mixes in another group's variable is still seen).
 */
function extentPart(sheet: string): string {
  const at = sheet.indexOf('@media');
  const base = decls(sheet.slice(0, at < 0 ? sheet.length : at));
  const tiers = [...sheet.matchAll(/@media\s*\([^)]*\)\s*\{\s*:where\(:root\)\s*\{[^}]*\}\s*\}/g)]
    .map((m) => m[0])
    .filter((block) => block.includes(INLINE_VAR));
  const rootBody = Object.entries(base).filter(([k]) => k.startsWith(INLINE_VAR)).map(([k, v]) => `  ${k}: ${v};`).join('\n');
  return [`:where(:root) {\n${rootBody}\n}`, ...tiers].join('\n');
}

describe('the root sheet owns the extent tiers, with or without a responsive mode (the browser, not JS, picks a tier)', () => {
  const sheet = computeServerThemeCSS().rootVariablesCSS;
  const css = extentPart(sheet);

  it('holds the ruled structure: a :root base block, then one min-width block per tier in BREAKPOINT_ORDER, each tier from its own row', () => {
    expect(checkExtentCSS(css)).toEqual([]);
  });

  it('the base row is unconditional (before any @media) and the tiers are mobile-first', () => {
    expect(sheet.startsWith(':where(:root)')).toBe(true);
    expect(sheet.indexOf(`${INLINE_VAR}:`)).toBeLessThan(sheet.indexOf('@media'));
    const widths = parseExtentCSS(css).tiers.map((t) => t.width);
    expect(widths).toEqual(BREAKPOINT_ORDER.map((bp) => BREAKPOINTS[bp]));
    expect(widths).toEqual([...widths].sort((a, b) => a - b));
  });

  it('the block variable is overridden in every tier, from the vh table, not the vw one (both axes per tier)', () => {
    for (const t of parseExtentCSS(css).tiers) {
      expect(Object.keys(t.vars).sort()).toEqual([INLINE_VAR, BLOCK_VAR]);
      expect(t.vars[INLINE_VAR]).toMatch(/^\d+(\.\d+)?vw$/);
      expect(t.vars[BLOCK_VAR]).toMatch(/^\d+(\.\d+)?vh$/);
    }
  });

  it('its tier blocks declare nothing else: no custom property from JS-only state (no scale, no step, no drawer variable)', () => {
    const all = css.match(/--[\w-]+(?=\s*:)/g) ?? [];
    expect([...new Set(all)].sort()).toEqual([INLINE_VAR, BLOCK_VAR]);
  });

  // The checker must discriminate: each frozen misreading, seeded into the real output, is caught.
  describe('the checker catches each seeded misreading', () => {
    const real = parseExtentCSS(css);
    const clone = (): Parsed => JSON.parse(JSON.stringify(real));
    const caught = (p: Parsed) => checkExtentCSS(renderExtentCSS(p)).length > 0;

    it('the unmutated output re-renders clean (the round trip is faithful)', () => {
      expect(checkExtentCSS(renderExtentCSS(clone()))).toEqual([]);
    });
    it('tier blocks out of order', () => {
      const p = clone(); p.tiers.reverse();
      expect(caught(p)).toBe(true);
    });
    it('a tier block missing', () => {
      const p = clone(); p.tiers.pop();
      expect(caught(p)).toBe(true);
    });
    it('a wrong breakpoint width', () => {
      const p = clone(); p.tiers[1].width += 1;
      expect(caught(p)).toBe(true);
    });
    it('the block variable not overridden in a tier', () => {
      const p = clone(); delete p.tiers[2].vars[BLOCK_VAR];
      expect(caught(p)).toBe(true);
    });
    it('the vw table reused for the block variable', () => {
      const p = clone(); p.tiers[0].vars[BLOCK_VAR] = `${EXTENT_UNITS.sm}vh`;
      expect(caught(p)).toBe(true);
    });
    it('vw and vh swapped', () => {
      const p = clone(); p.base[INLINE_VAR] = p.base[INLINE_VAR].replace('vw', 'vh'); p.base[BLOCK_VAR] = p.base[BLOCK_VAR].replace('vh', 'vw');
      expect(caught(p)).toBe(true);
    });
    it('a max-width (desktop-first) query', () => {
      expect(checkExtentCSS(css.replace('min-width', 'max-width')).length).toBeGreaterThan(0);
    });
    it('no base block', () => {
      const p = clone(); p.base = {};
      expect(caught(p)).toBe(true);
    });
  });
});

// ------------------------------------------------------------------ not inline

describe('the extent variables are NOT part of scaleVariables (an inline root value would beat every media block)', () => {
  it('scaleVariables emits no --ai-unit-extent* key at any scale', () => {
    for (const scale of [undefined, 1, 2, 0.5]) {
      expect(Object.keys(scaleVariables(scale)).filter((k) => k.startsWith('--ai-unit-extent'))).toEqual([]);
    }
  });
});

// ------------------------------------------------------------------ @property

describe('scaleInitialValuesCSS registers the extent variables as <length> from the BASE rows', () => {
  const rules = scaleInitialValuesCSS().split('\n');
  const rule = (name: string) => rules.find((l) => l.startsWith(`@property ${name} {`));

  it('--ai-unit-extent is a <length> whose initial value is the base vw row', () => {
    const r = rule(INLINE_VAR);
    expect(r, 'rule present').toBeTruthy();
    expect(r).toContain("syntax: '<length>'");
    expect(r).toContain('inherits: true');
    expect(r).toContain(`initial-value: ${EXTENT_UNITS.base}vw;`);
  });

  it('--ai-unit-extent-block is a <length> whose initial value is the base vh row, not a vw value and not a later tier', () => {
    const r = rule(BLOCK_VAR);
    expect(r, 'rule present').toBeTruthy();
    expect(r).toContain("syntax: '<length>'");
    expect(r).toContain(`initial-value: ${EXTENT_UNITS_BLOCK.base}vh;`);
    expect(r).not.toContain('vw');
  });

  it('each is registered exactly once, and no rule for either is a <number>', () => {
    expect(rules.filter((l) => l.startsWith(`@property ${INLINE_VAR} {`))).toHaveLength(1);
    expect(rules.filter((l) => l.startsWith(`@property ${BLOCK_VAR} {`))).toHaveLength(1);
  });
});
