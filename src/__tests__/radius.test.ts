import { describe, it, expect } from 'vitest';
import { getRadiusVariables, resolveRadius } from '../theme/radius';

// value = unit x scale x step x factor (issue #1206 ruling 3/4); md's factor is 1
// (the old `rounded` 0.375rem is the radius unit itself).
const radius = (step: string, factor: number) =>
  `calc(var(--ai-unit-radius) * var(--ai-scale) * var(--ai-scale-${step}) * ${factor})`;

describe('CornerRadiusMode Engine', () => {
  it('generates correct CSS radius variables for none, xs, md, and xl modes', () => {
    const none = getRadiusVariables('none');
    const xs = getRadiusVariables('xs');
    const md = getRadiusVariables('md');
    const xl = getRadiusVariables('xl');

    expect(none['--ai-radius-md']).toBe('0');
    expect(xs['--ai-radius-md']).toBe(radius('xs', 1));
    expect(md['--ai-radius-md']).toBe(radius('md', 1));
    expect(xl['--ai-radius-md']).toBe(radius('xl', 1));
  });

  it('an unknown or legacy mode (including pill) resolves to md', () => {
    expect(getRadiusVariables('pill' as never)).toEqual(getRadiusVariables('md'));
    expect(getRadiusVariables('rounded' as never)).toEqual(getRadiusVariables('md'));
  });

  it('returns CSS variable when no component cornerRadiusMode prop is passed', () => {
    expect(resolveRadius(undefined, 'md')).toBe('var(--ai-radius-md)');
  });

  it('returns explicit scale radius string when component cornerRadiusMode prop is passed', () => {
    expect(resolveRadius('none', 'md')).toBe('0');
    expect(resolveRadius('xl', 'md')).toBe(radius('xl', 1));
  });
});
