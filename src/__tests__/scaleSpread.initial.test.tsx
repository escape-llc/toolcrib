/**
 * Issue #1242, step 0b rulings 2 and 4: every `stepFactors` that reaches
 * `useTheme().parameters.stepFactors` is the four normalized keys (in-band, on the 0.05 grid,
 * per-factor fallback to the default kit), including the one handed to
 * `<ThemeProvider initialParameters>`; never the raw input.
 *
 * Oracles: the ruling text (band check on the raw value first, inclusive; fall back per factor,
 * never clamp; round half up on the 0.05 grid; numeric strings fall back; non-object input gives
 * the default kit). Expected literals are derived by hand from the ruled bands and default kit
 * (xs 0.5, sm 0.75, lg 1.5, xl 2; xs band 0.3-0.5 -> see per-case notes).
 */
import { describe, it, expect } from 'vitest';
import { renderHook } from '@testing-library/react';
import { ThemeProvider, useTheme } from '../theme/themeContext';
import { normalizeStepFactors } from '../theme/scale';

const four = (n: Record<string, number>) => ({ xs: n.xs, sm: n.sm, lg: n.lg, xl: n.xl });
const initialFactors = (stepFactors: unknown) =>
  renderHook(() => useTheme(), {
    wrapper: ({ children }) => <ThemeProvider initialParameters={{ stepFactors } as never}>{children}</ThemeProvider>,
  }).result.current.parameters.stepFactors;

const DEFAULT = { xs: 0.5, sm: 0.75, lg: 1.5, xl: 2 };

describe('ThemeProvider initialParameters.stepFactors is normalized before it reaches useTheme()', () => {
  it.each([
    ['a string', 'x'],
    ['a number', 7],
    ['null', null],
    ['an array', [0.4, 0.8, 1.2, 2.5]],
  ])('garbage (%s) gives the default kit', (_n, input) => {
    expect(initialFactors(input)).toEqual(DEFAULT);
    expect(initialFactors(input)).toEqual(four(normalizeStepFactors(input)));
  });

  it('a partial object fills the missing keys per factor from the default kit', () => {
    const got = initialFactors({ xs: 0.4 });
    expect(got).toEqual({ xs: 0.4, sm: 0.75, lg: 1.5, xl: 2 });
    expect(got).toEqual(four(normalizeStepFactors({ xs: 0.4 })));
  });

  it('an out-of-band value falls back for that factor only (never clamped)', () => {
    const got = initialFactors({ xl: 9 });
    expect(got).toEqual(DEFAULT);
    expect(got).toEqual(four(normalizeStepFactors({ xl: 9 })));
  });

  it('an off-grid in-band value is rounded onto the 0.05 grid (1.23 gives 1.25)', () => {
    const got = initialFactors({ lg: 1.23 });
    expect(got).toEqual({ xs: 0.5, sm: 0.75, lg: 1.25, xl: 2 });
    expect(got).toEqual(four(normalizeStepFactors({ lg: 1.23 })));
  });

  it('a numeric string falls back for that factor (not accepted)', () => {
    const got = initialFactors({ sm: '0.8' });
    expect(got).toEqual(DEFAULT);
    expect(got).toEqual(four(normalizeStepFactors({ sm: '0.8' })));
  });

  it('the stored object has exactly the four keys (md is never stored)', () => {
    expect(Object.keys(initialFactors({ xs: 0.4, md: 5 } as never)).sort()).toEqual(['lg', 'sm', 'xl', 'xs']);
  });
});
