import { describe, it, expect } from 'vitest';
import {
  isResponsiveConfig,
  resolveBaseMode,
  getResponsiveVariableKeys,
  generateResponsiveCSS,
} from '../theme/responsive';
import { getPaddingVariables } from '../theme/padding';
import { getMarginVariables } from '../theme/margin';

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

describe('getResponsiveVariableKeys', () => {
  it('returns every variable a configured family owns, regardless of which tiers are set', () => {
    const keys = getResponsiveVariableKeys({ padding: { base: 'xs', lg: 'xl' } });
    expect(keys).toEqual(new Set(Object.keys(getPaddingVariables('xs'))));
  });

  it('returns an empty set when nothing is configured', () => {
    expect(getResponsiveVariableKeys({})).toEqual(new Set());
  });

  it('unions keys across multiple configured families', () => {
    const keys = getResponsiveVariableKeys({
      padding: { base: 'md' },
      margin: { base: 'md' },
    });
    for (const key of Object.keys(getPaddingVariables('md'))) expect(keys.has(key)).toBe(true);
    for (const key of Object.keys(getMarginVariables('md'))) expect(keys.has(key)).toBe(true);
  });
});

describe('generateResponsiveCSS', () => {
  it('emits the base tier as an unconditional :where(:root) block, before any @media block', () => {
    const css = generateResponsiveCSS({ padding: { base: 'xs', lg: 'xl' } });
    const rootIndex = css.indexOf(':where(:root) {');
    const mediaIndex = css.indexOf('@media');
    expect(rootIndex).toBeGreaterThanOrEqual(0);
    expect(mediaIndex).toBeGreaterThan(rootIndex);
    expect(css).toContain(`--ai-padding-md: ${getPaddingVariables('xs')['--ai-padding-md']};`); // xs, base tier
  });

  it('emits @media blocks in ascending breakpoint order, since later-in-source wins the cascade at equal specificity', () => {
    const css = generateResponsiveCSS({
      padding: { base: 'xs', sm: 'md', xl: 'xl' },
    });
    const smIndex = css.indexOf('@media (min-width: 640px)');
    const xlIndex = css.indexOf('@media (min-width: 1280px)');
    expect(smIndex).toBeGreaterThanOrEqual(0);
    expect(xlIndex).toBeGreaterThan(smIndex);
  });

  it('only emits a tier a family actually configured -- an unset tier for one family carries no block content for it', () => {
    // padding sets 'lg', margin doesn't set anything at 'lg' -- the 'lg'
    // block should carry only padding's variables, not margin's, so
    // margin keeps inheriting whatever the last-applicable margin rule
    // established (the base tier here, since margin sets no other tier).
    const css = generateResponsiveCSS({
      padding: { base: 'xs', lg: 'xl' },
      margin: { base: 'md' },
    });
    const lgBlockStart = css.indexOf('@media (min-width: 1024px)');
    const lgBlockEnd = css.indexOf('}', css.indexOf('}', lgBlockStart) + 1) + 1;
    const lgBlock = css.slice(lgBlockStart, lgBlockEnd);
    expect(lgBlock).toContain('--ai-padding-md');
    expect(lgBlock).not.toContain('--ai-margin-');
  });

  it('emits no @media block at all for a tier nothing configured', () => {
    const css = generateResponsiveCSS({ padding: { base: 'xs', xl: 'xl' } });
    expect(css).not.toContain('min-width: 640px');
    expect(css).not.toContain('min-width: 768px');
    expect(css).not.toContain('min-width: 1024px');
    expect(css).toContain('min-width: 1280px');
  });

  it('returns an empty string when nothing is configured', () => {
    expect(generateResponsiveCSS({})).toBe('');
  });

  it('merges multiple simultaneously-configured families into one combined block per breakpoint', () => {
    const css = generateResponsiveCSS({
      padding: { base: 'xs', lg: 'xl' },
      margin: { base: 'xs', lg: 'xl' },
    });
    const lgBlockStart = css.indexOf('@media (min-width: 1024px)');
    const lgBlockEnd = css.indexOf('}', css.indexOf('}', lgBlockStart) + 1) + 1;
    const lgBlock = css.slice(lgBlockStart, lgBlockEnd);
    expect(lgBlock).toContain('--ai-padding-md');
    expect(lgBlock).toContain('--ai-margin-md');
  });
});
