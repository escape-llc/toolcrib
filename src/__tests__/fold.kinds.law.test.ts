/**
 * Spike #1307: phantom kinds on CSS values. A group declares `vars` as `{ [var]: kind }`, and `emit` must give
 * each variable a value of its kind. Applied to Card and DataTable. The type errors are the test: this file
 * fails `tsc` if a `@ts-expect-error` below stops being an error. At runtime a kind is only a cast, so the
 * emitted strings are unchanged.
 */
import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import { css, defineKindedGroup, type Css, type KindedVars } from '../theme/groupedSlice';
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
    const table = tableGrouped.emit(tableGrouped.defaultState);
    expect(table['--ai-table-row-height']).toMatch(/^calc\(var\(--ai-unit-space\)/);
    expect(table['--ai-table-column-border']).toBe('none');
  });

  it('a kinded group lists its variables from the declaration', () => {
    expect(ok.vars).toEqual(['--x-pad', '--x-bg']);
    expect(cardGrouped.groups.header.vars).toEqual(['--ai-card-header-bg', '--ai-card-header-border']);
  });
});
