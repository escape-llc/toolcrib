import { describe, it, expect } from 'vitest';
import { isResponsiveConfig, resolveBaseMode } from '../theme/responsive';
import { computeServerThemeCSS } from '../theme/serverThemeCSS';
import { getPaddingVariables } from '../theme/padding';
import { getMarginVariables } from '../theme/margin';

/** The root sheet: the base rule, then the `@media` blocks of every section (#1308 A10). */
const rootSheet = (params: Parameters<typeof computeServerThemeCSS>[0] = {}) => computeServerThemeCSS(params).rootVariablesCSS;

/** The `min-width` blocks of a sheet, in source order. */
const tierBlocks = (css: string) =>
  [...css.matchAll(/@media \(min-width: (\d+)px\) \{\s*:where\(:root\) \{([^}]*)\}/g)].map(m => ({ width: Number(m[1]), body: m[2] }));

const SPACING = /--ai-(padding|margin|radius)-/;

describe('isResponsiveConfig / resolveBaseMode', () => {
  it('distinguishes a bare mode string from a ResponsiveModeConfig object', () => {
    expect(isResponsiveConfig('xs')).toBe(false);
    expect(isResponsiveConfig(undefined)).toBe(false);
    expect(isResponsiveConfig({ base: 'xs' })).toBe(true);
    expect(isResponsiveConfig({ base: 'xs', lg: 'xl' })).toBe(true);
  });

  it('resolves a bare string to itself, and a config object to its base tier', () => {
    expect(resolveBaseMode('xs')).toBe('xs');
    expect(resolveBaseMode({ base: 'xl', lg: 'xs' })).toBe('xl');
  });
});

describe('responsive modes in the root sheet', () => {
  it('emits the base tier as an unconditional :where(:root) block, before any @media block', () => {
    const css = rootSheet({ paddingMode: { base: 'xs', lg: 'xl' } });
    const rootIndex = css.indexOf(':where(:root) {');
    const mediaIndex = css.indexOf('@media');
    expect(rootIndex).toBe(0);
    expect(mediaIndex).toBeGreaterThan(rootIndex);
    expect(css.slice(0, mediaIndex)).toContain(`--ai-padding-md: ${getPaddingVariables('xs')['--ai-padding-md']};`); // xs, base tier
  });

  it('emits @media blocks in ascending breakpoint order, since later-in-source wins the cascade at equal specificity', () => {
    const css = rootSheet({ paddingMode: { base: 'xs', sm: 'md', xl: 'xl' } });
    const widths = tierBlocks(css).filter(b => b.body.includes('--ai-padding-')).map(b => b.width);
    expect(widths).toEqual([640, 1280]);
    const all = tierBlocks(css).map(b => b.width);
    expect(all).toEqual([...all].sort((a, b) => a - b));
  });

  it('only emits a tier a family actually configured -- an unset tier for one family carries no block content for it', () => {
    // padding sets 'lg', margin doesn't set anything at 'lg' -- no 'lg'
    // block carries margin's variables, so margin keeps inheriting whatever
    // the last-applicable margin rule established (the base tier here).
    const css = rootSheet({ paddingMode: { base: 'xs', lg: 'xl' }, marginMode: { base: 'md' } });
    const lg = tierBlocks(css).filter(b => b.width === 1024);
    expect(lg.some(b => b.body.includes('--ai-padding-md'))).toBe(true);
    for (const b of lg) expect(b.body).not.toContain('--ai-margin-');
  });

  it('sets no spacing variable at a breakpoint nothing configured', () => {
    const blocks = tierBlocks(rootSheet({ paddingMode: { base: 'xs', xl: 'xl' } }));
    expect(blocks.filter(b => SPACING.test(b.body)).map(b => b.width)).toEqual([1280]);
  });

  it('sets no spacing variable in any @media block when no mode is responsive', () => {
    const blocks = tierBlocks(rootSheet());
    // The extent tiers are always there, so this is not vacuous.
    expect(blocks.length).toBeGreaterThan(0);
    expect(blocks.filter(b => SPACING.test(b.body))).toEqual([]);
  });

  it('carries every simultaneously-configured family at its breakpoint', () => {
    const lg = tierBlocks(rootSheet({ paddingMode: { base: 'xs', lg: 'xl' }, marginMode: { base: 'xs', lg: 'xl' } })).filter(b => b.width === 1024);
    const bodies = lg.map(b => b.body).join('\n');
    expect(bodies).toContain(`--ai-padding-md: ${getPaddingVariables('xl')['--ai-padding-md']};`);
    expect(bodies).toContain(`--ai-margin-md: ${getMarginVariables('xl')['--ai-margin-md']};`);
  });
});
