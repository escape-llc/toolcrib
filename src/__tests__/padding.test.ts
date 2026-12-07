import { describe, it, expect } from 'vitest';
import { getPaddingVariables, resolvePadding } from '../theme/padding';

// value = unit x scale x step x factor (issue #1206 ruling 3/4); two-value paddings
// carry the block value then block x --ai-space-x-ratio.
const block = (step: string, factor: number) =>
  `calc(var(--ai-unit-space) * var(--ai-scale) * var(--ai-scale-${step}) * ${factor})`;
const pair = (step: string, factor: number) => `${block(step, factor)} calc(${block(step, factor)} * var(--ai-space-x-ratio))`;

describe('PaddingMode & scale Padding Resolver', () => {
  it('generates correct scale padding variables for xs, md, and xl modes', () => {
    const xs = getPaddingVariables('xs');
    const md = getPaddingVariables('md');
    const xl = getPaddingVariables('xl');

    expect(xs['--ai-padding-md']).toBe(pair('xs', 1));
    expect(md['--ai-padding-md']).toBe(pair('md', 1));
    expect(xl['--ai-padding-md']).toBe(pair('xl', 1));
    expect(md['--ai-padding-xs']).toBe(block('md', 0.5));
  });

  it('none is zero and an unknown or legacy mode resolves to md', () => {
    expect(getPaddingVariables('none')['--ai-padding-md']).toBe('0 0');
    expect(getPaddingVariables('none')['--ai-padding-xs']).toBe('0');
    expect(getPaddingVariables('spacious' as never)).toEqual(getPaddingVariables('md'));
    expect(getPaddingVariables()).toEqual(getPaddingVariables('md'));
  });

  it('returns CSS variable when no component paddingMode prop is passed', () => {
    expect(resolvePadding(undefined, 'md')).toBe('var(--ai-padding-md)');
  });

  it('returns explicit scale padding string when component paddingMode prop is passed', () => {
    expect(resolvePadding('xs', 'md')).toBe(pair('xs', 1));
    expect(resolvePadding('xl', 'lg')).toBe(pair('xl', 1.5));
  });
});
