import { describe, it, expect } from 'vitest';
import { getMarginVariables, resolveMargin } from '../theme/margin';

// value = unit x scale x step x factor (issue #1206 ruling 3/4). Factors are the
// old md-mode rem values over the 0.5rem space unit: sm 0.5rem = 1, md/gap 0.875rem = 1.75.
const space = (step: string, factor: number) =>
  `calc(var(--ai-unit-space) * var(--ai-scale) * var(--ai-scale-${step}) * ${factor})`;

describe('Margin & Spacing Mode System', () => {
  it('generates correct CSS variables for md margin mode (the identity step)', () => {
    const vars = getMarginVariables('md');
    expect(vars['--ai-margin-sm']).toBe(space('md', 1));
    expect(vars['--ai-margin-md']).toBe(space('md', 1.75));
    expect(vars['--ai-margin-gap']).toBe(space('md', 1.75));
  });

  it('generates correct CSS variables for xs margin mode', () => {
    const vars = getMarginVariables('xs');
    expect(vars['--ai-margin-sm']).toBe(space('xs', 1));
    expect(vars['--ai-margin-md']).toBe(space('xs', 1.75));
    expect(vars['--ai-margin-gap']).toBe(space('xs', 1.75));
  });

  it('generates correct CSS variables for xl margin mode', () => {
    const vars = getMarginVariables('xl');
    expect(vars['--ai-margin-sm']).toBe(space('xl', 1));
    expect(vars['--ai-margin-md']).toBe(space('xl', 1.75));
    expect(vars['--ai-margin-gap']).toBe(space('xl', 1.75));
  });

  it('none is zero and an unknown or legacy mode resolves to md', () => {
    for (const v of Object.values(getMarginVariables('none'))) expect(v).toBe('0');
    expect(getMarginVariables('compact' as never)).toEqual(getMarginVariables('md'));
    expect(getMarginVariables()).toEqual(getMarginVariables('md'));
  });

  it('resolves component margins correctly', () => {
    expect(resolveMargin(undefined, 'md')).toBe('var(--ai-margin-md)');
    expect(resolveMargin('xs', 'gap')).toBe(space('xs', 1.75));
  });
});
