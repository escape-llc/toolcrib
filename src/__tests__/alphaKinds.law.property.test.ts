/**
 * LAWS.md T95 (a variable accepts only values of its kind, checked by `tsc`) for the `alpha` and `ratio` kinds.
 * Spike #1307, trouble spot 3: `alpha` (0..1) and `ratio` (any unitless factor) are phantom kinds distinct from
 * `color` and from each other. The `@ts-expect-error` lines are the type-level laws (this file fails `tsc` if one
 * stops being an error); the property tests check what `withAlpha` writes, and that the Modal sites use it.
 */
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { z } from 'zod';
import { css, withAlpha, type Css } from '../theme/cssKinds';
import { defineKindedGroup } from '../theme/groupedSlice';
import { resolveSize, unitlessValue, SIZE5_STEPS } from '../theme/scale';
import { modalGrouped } from '../components/Overlay/ModalSlice';

const schema = () => z.number();
const black = css.color('black');
const half = css.alpha('0.5');

// Well-typed uses compile.
export const tinted: Css<'color'> = withAlpha(black, half);
export const fromScale: Css<'color'> = withAlpha(black, resolveSize('alpha', 'md', 1));
export const recede: Css<'ratio'> = unitlessValue('md', 0.08);

// An alpha cannot be emitted where a color is expected, and a color not where an alpha is.
// @ts-expect-error an alpha is not a color
export const alphaAsColor: Css<'color'> = half;
// @ts-expect-error a color is not an alpha
export const colorAsAlpha: Css<'alpha'> = black;
// @ts-expect-error withAlpha takes a color first
export const swapped = withAlpha(half, black);
// @ts-expect-error a ratio is not an alpha (a scale factor is not an opacity)
export const ratioAsAlpha: Css<'alpha'> = recede;
// @ts-expect-error an alpha is not a ratio
export const alphaAsRatio: Css<'ratio'> = half;
// @ts-expect-error a plain string is not an alpha
export const bareAlpha = withAlpha(black, '0.5');
// @ts-expect-error a plain string is not a color
export const bareColor = withAlpha('black', half);

// Through a group: an alpha written to a color variable (and the reverse) is an error.
export const colorVarGetsAlpha = defineKindedGroup({
  vars: { '--x-bg': 'color' },
  defaultValue: 0,
  // @ts-expect-error Css<'alpha'> is not assignable to Css<'color'>
  emit: () => ({ '--x-bg': half }),
  normalize: () => 0,
  schema,
});
export const alphaVarGetsColor = defineKindedGroup({
  vars: { '--x-a': 'alpha' },
  defaultValue: 0,
  // @ts-expect-error Css<'color'> is not assignable to Css<'alpha'>
  emit: () => ({ '--x-a': black }),
  normalize: () => 0,
  schema,
});
export const okAlphaAndRatio = defineKindedGroup({
  vars: { '--x-a': 'alpha', '--x-r': 'ratio' },
  defaultValue: 0,
  emit: () => ({ '--x-a': half, '--x-r': css.ratio('1.5') }),
  normalize: () => 0,
  schema,
});

const cfg = { seed: 20261214, numRuns: 200 } as const;
const alphaArb = fc.double({ min: 0, max: 1, noNaN: true }).map((n) => css.alpha(String(n)));
const colorArb = fc.constantFrom('black', 'white', '#336699', 'var(--ai-color-primary)', 'hsl(var(--ai-hue-base) 10% 50%)').map(css.color);

describe('withAlpha', () => {
  it('writes one color-mix of the color with transparent at the alpha as a percentage, for any color and alpha', async () => {
    await fc.assert(
      fc.property(colorArb, alphaArb, (c, a) => {
        const out = withAlpha(c, a);
        expect(out).toBe(`color-mix(in srgb, ${c} calc(${a} * 100%), transparent)`);
        expect(out).not.toMatch(/rgba?\(/);
      }),
      cfg,
    );
  });

  it('is injective in each argument (nothing is lost writing a color at an alpha)', async () => {
    await fc.assert(
      fc.property(colorArb, colorArb, alphaArb, alphaArb, (c1, c2, a1, a2) => {
        expect(withAlpha(c1, a1) === withAlpha(c2, a2)).toBe(c1 === c2 && a1 === a2);
      }),
      cfg,
    );
  });
});

describe('the Modal sites use the kinds', () => {
  it('the overlay is a color-mix of black at the step alpha; the recede is a bare ratio', () => {
    for (const step of SIZE5_STEPS.filter((s) => s === 'sm' || s === 'md' || s === 'lg')) {
      const vars = modalGrouped.emit({ ...modalGrouped.defaultState, overlay: { step: step as 'sm' | 'md' | 'lg' } });
      expect(vars['--ai-modal-overlay-bg']).toBe(withAlpha(black, resolveSize('alpha', step, 1)));
      expect(vars['--ai-modal-overlay-bg']).not.toMatch(/rgba/);
    }
    expect(modalGrouped.emit(modalGrouped.defaultState)['--ai-modal-nested-scale-step']).toBe(unitlessValue('md', 0.08));
  });
});
