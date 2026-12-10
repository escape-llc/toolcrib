import { describe, it, expect } from 'vitest';
import { resolveSubtheme, type SubthemeName } from '../theme/subtheme';

describe('resolveSubtheme', () => {
  it('resolves the full variable family for a subtheme name', () => {
    expect(resolveSubtheme('error')).toEqual({
      main: 'var(--ai-color-error)',
      background: 'var(--ai-color-error-bg)',
      border: 'var(--ai-color-error-border)',
      color: 'var(--ai-color-error-text)',
      onMain: 'var(--ai-color-on-error)',
    });
  });

  it('resolves each of the four supported names', () => {
    const names: SubthemeName[] = ['error', 'success', 'warning', 'info'];
    for (const name of names) {
      const colors = resolveSubtheme(name);
      expect(colors.main).toBe(`var(--ai-color-${name})`);
      expect(colors.background).toBe(`var(--ai-color-${name}-bg)`);
      expect(colors.border).toBe(`var(--ai-color-${name}-border)`);
      expect(colors.color).toBe(`var(--ai-color-${name}-text)`);
      expect(colors.onMain).toBe(`var(--ai-color-on-${name})`);
    }
  });
});
