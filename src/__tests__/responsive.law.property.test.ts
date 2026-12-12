/**
 * LAWS.md T34 (issue #1126): a responsive mode config takes effect exactly at
 * its breakpoints. At viewport width `w`, a variable resolves to the value of
 * the widest configured tier whose breakpoint is at most `w`, else `base`; a
 * family with no tier at a breakpoint keeps the next-narrower value; families
 * are independent of each other.
 *
 * Sources outside the code (the oracles):
 *  - CSS Media Queries 4: `(min-width: N)` is inclusive (matches at exactly N,
 *    not at N-1). Evaluator below implements that.
 *  - CSS Cascade 4: at equal specificity the later rule wins. The evaluator
 *    applies every matching block in source order, last write wins.
 *  - Design contract (responsive.ts docs, TAILWIND.md): sm 640, md 768, lg 1024,
 *    xl 1280. Pinned here as literals, NOT read from BREAKPOINTS.
 *  - Per-mode variable values: the exported `getPaddingVariables` /
 *    `getMarginVariables` / `getRadiusVariables` of the *mode* the law selects
 *    (the law says which mode applies at w; those functions say what that mode is).
 *
 * The cascade evaluator is an independent mini-parser written in this file.
 * Generated configs use fast-check with seed 20261204 (every family
 * present/absent, every base, every tier present/absent with any mode).
 * Widths: bp-1, bp, bp+1 for every breakpoint, plus 0 and 5000.
 */
import { describe, it, expect, afterEach } from 'vitest';
import fc from 'fast-check';
import React from 'react';
import { render } from '@testing-library/react';
import {
  BREAKPOINTS,
  BREAKPOINT_ORDER,
  generateResponsiveCSS,
  getResponsiveVariableKeys,
  type ResponsiveModeConfig,
  type ResponsiveThemeInput,
} from '../theme/responsive';
import { getPaddingVariables, type PaddingMode } from '../theme/padding';
import { getMarginVariables, type MarginMode } from '../theme/margin';
import { getRadiusVariables, type CornerRadiusMode } from '../theme/radius';
import { ThemeProvider, TOOLCRIB_RESPONSIVE_STYLE_ID } from '../theme/themeContext';
import { rootDeclarations } from './testUtils/documentStyles';

fc.configureGlobal({ seed: 20261204 });

// Design contract, pinned literally.
const CONTRACT: Record<string, number> = { sm: 640, md: 768, lg: 1024, xl: 1280 };
const TIERS = ['sm', 'md', 'lg', 'xl'] as const;

// ---------------------------------------------------------------------------
// Independent cascade evaluator
// ---------------------------------------------------------------------------

type Block = { minWidth: number | null; decls: Array<[string, string]> };

function parseDecls(body: string): Array<[string, string]> {
  const out: Array<[string, string]> = [];
  for (const part of body.split(';')) {
    const i = part.indexOf(':');
    if (i < 0) continue;
    const name = part.slice(0, i).trim();
    const value = part.slice(i + 1).trim();
    if (name) out.push([name, value]);
  }
  return out;
}

/** Parses `:where(:root) {}` and `@media (min-width: Npx) { :where(:root) {} }` blocks, in source order. */
function parseCSS(css: string): Block[] {
  const blocks: Block[] = [];
  let i = 0;
  while (i < css.length) {
    const open = css.indexOf('{', i);
    if (open < 0) break;
    const header = css.slice(i, open).trim();
    if (header === ':where(:root)') {
      const close = css.indexOf('}', open);
      blocks.push({ minWidth: null, decls: parseDecls(css.slice(open + 1, close)) });
      i = close + 1;
    } else {
      const m = /^@media\s*\(\s*min-width\s*:\s*(\d+)px\s*\)$/.exec(header);
      if (!m) throw new Error(`unexpected CSS header: ${JSON.stringify(header)}`);
      const innerOpen = css.indexOf('{', open + 1);
      const innerHeader = css.slice(open + 1, innerOpen).trim();
      if (innerHeader !== ':where(:root)') throw new Error(`unexpected inner header: ${innerHeader}`);
      const innerClose = css.indexOf('}', innerOpen);
      const outerClose = css.indexOf('}', innerClose + 1);
      blocks.push({ minWidth: Number(m[1]), decls: parseDecls(css.slice(innerOpen + 1, innerClose)) });
      i = outerClose + 1;
    }
  }
  return blocks;
}

/** Resolved variables at viewport width `w`: matching blocks in source order, last write wins. */
function evaluateAt(blocks: Block[], w: number): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const b of blocks) {
    if (b.minWidth === null || w >= b.minWidth) for (const [k, v] of b.decls) vars[k] = v;
  }
  return vars;
}

// ---------------------------------------------------------------------------
// Law oracle: widest configured tier with bp <= w, else base
// ---------------------------------------------------------------------------

function pickMode<T extends string>(cfg: ResponsiveModeConfig<T>, w: number): T {
  let mode = cfg.base;
  for (const t of TIERS) {
    const tierMode = cfg[t];
    if (tierMode !== undefined && CONTRACT[t] <= w) mode = tierMode; // ascending, so widest wins
  }
  return mode;
}

function expectedAt(input: ResponsiveThemeInput, w: number): Record<string, string> {
  return {
    ...(input.padding ? getPaddingVariables(pickMode(input.padding, w)) : {}),
    ...(input.margin ? getMarginVariables(pickMode(input.margin, w)) : {}),
    ...(input.radius ? getRadiusVariables(pickMode(input.radius, w)) : {}),
  };
}

const widths = [0, 5000, ...Object.values(CONTRACT).flatMap(bp => [bp - 1, bp, bp + 1])];

// ---------------------------------------------------------------------------
// Generators
// ---------------------------------------------------------------------------

function configArb<T extends string>(modes: readonly T[]): fc.Arbitrary<ResponsiveModeConfig<T>> {
  const mode = fc.constantFrom(...modes);
  const tier = fc.option(mode, { nil: undefined });
  return fc
    .record({ base: mode, sm: tier, md: tier, lg: tier, xl: tier })
    .map(r => {
      const c: ResponsiveModeConfig<T> = { base: r.base };
      for (const t of TIERS) if (r[t] !== undefined) c[t] = r[t];
      return c;
    });
}

const inputArb: fc.Arbitrary<ResponsiveThemeInput> = fc
  .record({
    padding: fc.option(configArb<PaddingMode>(['xs', 'md', 'xl']), { nil: undefined }),
    margin: fc.option(configArb<MarginMode>(['xs', 'md', 'xl']), { nil: undefined }),
    radius: fc.option(configArb<CornerRadiusMode>(['none', 'xs', 'md', 'xl']), { nil: undefined }),
  })
  .map(r => {
    const i: ResponsiveThemeInput = {};
    if (r.padding) i.padding = r.padding;
    if (r.margin) i.margin = r.margin;
    if (r.radius) i.radius = r.radius;
    return i;
  });

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('T34: responsive tiers take effect exactly at their breakpoints', () => {
  it('pins the breakpoint contract values (sm 640, md 768, lg 1024, xl 1280)', () => {
    expect({ ...BREAKPOINTS }).toEqual(CONTRACT);
    expect([...BREAKPOINT_ORDER]).toEqual(['sm', 'md', 'lg', 'xl']);
  });

  it('every variable at width w is the widest configured tier with bp <= w, else base (padding, margin, radius)', () => {
    fc.assert(
      fc.property(inputArb, input => {
        const blocks = parseCSS(generateResponsiveCSS(input));
        for (const w of widths) {
          expect(evaluateAt(blocks, w), `width ${w}, input ${JSON.stringify(input)}`).toEqual(expectedAt(input, w));
        }
      }),
      { numRuns: 400 }
    );
  });

  it('min-width is inclusive: a tier applies at exactly its breakpoint and not at bp-1', () => {
    // Direct example per breakpoint, independent of the generated sweep:
    // padding base xs, one tier set to xl.
    const compact = getPaddingVariables('xs');
    const spacious = getPaddingVariables('xl');
    for (const t of TIERS) {
      const blocks = parseCSS(generateResponsiveCSS({ padding: { base: 'xs', [t]: 'xl' } }));
      expect(evaluateAt(blocks, CONTRACT[t] - 1), `${t} at bp-1`).toEqual(compact);
      expect(evaluateAt(blocks, CONTRACT[t]), `${t} at bp`).toEqual(spacious);
      expect(evaluateAt(blocks, CONTRACT[t] + 1), `${t} at bp+1`).toEqual(spacious);
    }
  });

  it('a tier set by one family leaves the other families on their next-narrower value', () => {
    fc.assert(
      fc.property(inputArb, fc.constantFrom(...TIERS), (input, t) => {
        // Strip tier t from margin and radius; padding keeps whatever it had.
        const stripped: ResponsiveThemeInput = { ...input };
        if (stripped.margin) { const { [t]: _drop, ...rest } = stripped.margin; stripped.margin = rest; }
        if (stripped.radius) { const { [t]: _drop, ...rest } = stripped.radius; stripped.radius = rest; }
        const blocks = parseCSS(generateResponsiveCSS(stripped));
        const bp = CONTRACT[t];
        // Independence: margin/radius at bp equal their value at bp-1 when they have no tier t,
        // unless a narrower tier... which is already covered, since bp-1 includes all narrower tiers.
        const at = evaluateAt(blocks, bp);
        const before = evaluateAt(blocks, bp - 1);
        const fams: Array<[string, Record<string, string> | undefined]> = [
          ['margin', stripped.margin ? getMarginVariables(stripped.margin.base) : undefined],
          ['radius', stripped.radius ? getRadiusVariables(stripped.radius.base) : undefined],
        ];
        for (const [name, vars] of fams) {
          if (!vars) continue;
          for (const key of Object.keys(vars)) {
            expect(at[key], `${name} ${key} at ${bp}`).toBe(before[key]);
          }
        }
      }),
      { numRuns: 300 }
    );
  });
});

describe('T34: provider path (the base root rule must never shadow a responsive @media rule)', () => {
  const clear = () => {
    document.documentElement.removeAttribute('style');
  };
  afterEach(clear);

  it('responsive keys are absent from the root sheet and inline style while the responsive sheet carries the tier rules', () => {
    clear();
    const paddingMode = { base: 'xs', md: 'md', xl: 'xl' } as const;
    const marginMode = { base: 'xl', lg: 'xs' } as const;
    const cornerRadiusMode = { base: 'none', sm: 'md', xl: 'xl' } as const;
    const input: ResponsiveThemeInput = { padding: paddingMode, margin: marginMode, radius: cornerRadiusMode };

    render(
      React.createElement(
        ThemeProvider,
        {
          initialParameters: { paddingMode, marginMode, cornerRadiusMode },
          children: React.createElement('div', null, 'content'),
        }
      )
    );

    const keys = getResponsiveVariableKeys(input);
    expect(keys.size).toBeGreaterThan(0);
    const root = rootDeclarations();
    for (const key of keys) {
      expect(root, `root sheet ${key}`).not.toHaveProperty(key);
      expect(document.documentElement.style.getPropertyValue(key), `inline ${key}`).toBe('');
    }

    const el = document.getElementById(TOOLCRIB_RESPONSIVE_STYLE_ID);
    expect(el, 'responsive <style> element').not.toBeNull();
    const blocks = parseCSS(el!.textContent ?? '');
    expect(blocks.some(b => b.minWidth === 640)).toBe(true);
    expect(blocks.some(b => b.minWidth === 768)).toBe(true);
    expect(blocks.some(b => b.minWidth === 1024)).toBe(true);
    expect(blocks.some(b => b.minWidth === 1280)).toBe(true);
    for (const w of widths) {
      expect(evaluateAt(blocks, w), `stylesheet at width ${w}`).toEqual(expectedAt(input, w));
    }
  });
});
