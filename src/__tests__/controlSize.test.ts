import { describe, it, expect } from 'vitest';
import { CONTROL_FONT_SIZE_VAR, resolveControlPadding } from '../theme/controlSize';
import { getTypographyVariables, defaultTypographyState } from '../theme/typography';

describe('CONTROL_FONT_SIZE_VAR', () => {
  it('references the typography engine\'s CSS variables, with no literal fallback (the registered variable is the single source)', () => {
    expect(CONTROL_FONT_SIZE_VAR.sm).toBe('var(--ai-font-size-control-sm)');
    expect(CONTROL_FONT_SIZE_VAR.md).toBe('var(--ai-font-size-control-md)');
    expect(CONTROL_FONT_SIZE_VAR.lg).toBe('var(--ai-font-size-control-lg)');
  });

  it('fallbacks match what the typography engine actually emits at the default 16px master size', () => {
    // (#1308 step 7, batch 9a: the typography state is grouped; the default state is the one this reads)
    const vars = getTypographyVariables(defaultTypographyState);
    expect(vars['--ai-font-size-control-sm']).toBe('12px');
    expect(vars['--ai-font-size-control-md']).toBe('14px');
    expect(vars['--ai-font-size-control-lg']).toBe('16px');
  });
});

describe('resolveControlPadding', () => {
  it('defers to the component\'s own default at size="md", leaving existing (unsized) rendering unchanged', () => {
    expect(resolveControlPadding('md', 'var(--ai-input-padding, 0.5rem 0.75rem)')).toBe('var(--ai-input-padding, 0.5rem 0.75rem)');
  });

  it('resolves sm/lg through the shared global padding scale instead, matching <Button> at the same size', () => {
    expect(resolveControlPadding('sm', 'var(--ai-input-padding, 0.5rem 0.75rem)')).toBe('var(--ai-padding-sm)');
    expect(resolveControlPadding('lg', 'var(--ai-input-padding, 0.5rem 0.75rem)')).toBe('var(--ai-padding-lg)');
  });
});
