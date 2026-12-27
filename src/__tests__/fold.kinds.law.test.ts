/**
 * LAWS.md T95 (a variable accepts only values of its kind, checked by `tsc`) and T98 (the fold's kinds).
 * Spike #1307: phantom kinds on CSS values. A group declares `vars` as `{ [var]: kind }`, and `emit` must give
 * each variable a value of its kind. Applied to Card and DataTable. The type errors are the test: this file
 * fails `tsc` if a `@ts-expect-error` below stops being an error. At runtime a kind is only a cast, so the
 * emitted strings are unchanged.
 */
import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import { defineKindedGroup, type KindedVars } from '../theme/groupedSlice';
import { css, type Css } from '../theme/cssKinds';
import { spaceTokens, sizeTokens, resolveSize, unitlessValue, shadowValue } from '../theme/scale';
import { cardGrouped } from '../components/Card/CardSlice';
import { tableGrouped } from '../components/DataTable/DataTableSlice';

// Every fixture carries a schema, so each `@ts-expect-error` below fails for its stated reason only.
const schema = () => z.number();
const padding = css.length('1rem');
const bg = css.color('transparent');

// A correct group compiles.
export const ok = defineKindedGroup({
  vars: { '--x-pad': 'length', '--x-bg': 'color' },
  defaultValue: 0,
  emit: () => ({ '--x-pad': padding, '--x-bg': bg }),
  normalize: () => 0,
  schema,
});

// The error the design is for: a color written to a length variable.
export const colorInLength = defineKindedGroup({
  vars: { '--x-pad': 'length' },
  defaultValue: 0,
  // @ts-expect-error Css<'color'> is not assignable to Css<'length'>
  emit: () => ({ '--x-pad': bg }),
  normalize: () => 0,
  schema,
});

// A bare string is not a kinded value either: the kind has to be chosen where the value is built.
export const bareString = defineKindedGroup({
  vars: { '--x-pad': 'length' },
  defaultValue: 0,
  // @ts-expect-error a plain string carries no kind
  emit: () => ({ '--x-pad': '1rem' }),
  normalize: () => 0,
  schema,
});

// A declared variable that emit forgets is still an error (the totality the plain group already had).
export const missingVar = defineKindedGroup({
  vars: { '--x-pad': 'length', '--x-bg': 'color' },
  defaultValue: 0,
  // @ts-expect-error '--x-bg' is declared but not emitted
  emit: () => ({ '--x-pad': padding }),
  normalize: () => 0,
  schema,
});

// `null` ("deliberately not written") stays allowed at any kind.
export const nullOk: KindedVars<{ '--a': 'length' }> = { '--a': null };
// And a kinded value is still a string for everything downstream.
export const asString: string = padding;
export const kindOf: Css<'length'> = padding;

describe('fold.kinds: phantom kinds are a cast, not a transform', () => {
  it('Card and DataTable emit exactly the strings they did before the kinds', () => {
    const card = cardGrouped.emit(cardGrouped.defaultState);
    expect(card['--ai-card-header-bg']).toBe('transparent');
    expect(card['--ai-card-header-border']).toMatch(/solid var\(--ai-color-border/);
    expect(card['--ai-card-padding']).toBe(card['--ai-card-header-padding']);
    // #1308 step 6: `--ai-card-padding` stays; the inset is an added site on the same group, one factor (the inline one).
    const inset = (card as Record<string, string>)['--ai-card-inset'];
    expect(inset).toBeTypeOf('string');
    expect(card['--ai-card-padding']?.endsWith(` ${inset}`), `${card['--ai-card-padding']} ends with ${inset}`).toBe(true);
    const table = tableGrouped.emit(tableGrouped.defaultState);
    expect(table['--ai-table-row-height']).toMatch(/^calc\(var\(--ai-unit-space\)/);
    expect(table['--ai-table-column-border']).toBe('none');
  });

  it('a kinded group lists its variables from the declaration', () => {
    expect(ok.vars).toEqual(['--x-pad', '--x-bg']);
    expect(cardGrouped.groups.headerPaint.vars).toEqual(['--ai-card-header-bg']);
    expect(cardGrouped.groups.headerEdge.vars).toEqual(['--ai-card-header-border']);
  });
});

// The scale tokens return kinded values, so a token can be written to a variable of its kind without a wrapper,
// and a length cannot be written to a color variable.
export const spaceIsLength: Css<'length'> = spaceTokens('md', [1]);
export const sizeIsLength: Css<'length'> = sizeTokens('thickness', 'hairline', [1]);
export const blurIsLength: Css<'length'> = resolveSize('blur', 'md', 0.5);
export const alphaIsAlpha: Css<'alpha'> = resolveSize('alpha', 'md', 1);
export const recedeIsRatio: Css<'ratio'> = unitlessValue('md', 0.08);
export const shadowIsShadow: Css<'shadow'> = shadowValue('md', [[1, 2, 3, 0.1]]);
// @ts-expect-error a length token is not a color
export const lengthAsColor: Css<'color'> = spaceTokens('md', [1]);
// @ts-expect-error an alpha token is an alpha, not a length
export const alphaAsLength: Css<'length'> = resolveSize('alpha', 'md', 1);

describe('fold.kinds: the scale tokens are kinded', () => {
  it('a kinded token is the same string it always was', () => {
    expect(spaceTokens('none', [1, 2])).toBe('0 0');
    expect(sizeTokens('thickness', 'hairline', [1])).toBe('thin');
    expect(resolveSize('alpha', 'none')).toBe('0');
    expect(unitlessValue('none', 0.08)).toBe('0');
    expect(shadowValue('none', [])).toBe('none');
  });
});
