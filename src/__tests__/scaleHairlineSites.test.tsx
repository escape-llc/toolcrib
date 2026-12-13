/**
 * Issue #1228: the five hairline literal sites in slices become four border-width fields
 * that opt in to the 'hairline' sentinel and default to it.
 *
 * Oracles: the issue's step-0b amendments. Five literal sites, four new fields:
 *   Accordion ITEM border (`--ai-accordion-border`)         AccordionSliceState.borderWidth
 *   Card header border (`--ai-card-header-border`)           CardSliceState.headerBorderWidth
 *   DataTable borders x2 (`--ai-table-border`, one string)   TableSliceState.borderWidth  (shared)
 *   Tab ACTIVE border, `cards` variant (`--ai-tab-active-border`)  TabSliceState.activeBorderWidth
 * The default state emits exactly `thin solid var(--ai-color-border, #e5e7eb)` (colour half
 * unchanged); a thickness step emits the thickness calc in place of `thin`; `none` emits the
 * zero width the way InputSlice's `none` does; an unknown or legacy stored value is the field
 * default (`hairline`). The field names are U (the contract's proposal); if one is renamed
 * only the SITES table below changes. The thickness calc is the one InputSlice's
 * `borderWidth` emits (`resolveSize('thickness', step)` at factor 1), the model the contract
 * names.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { render } from '@testing-library/react';
import { ThemeProvider } from '../theme/themeContext';
import { rootVar } from './testUtils/documentStyles';
import { getSparseVariables } from '../theme/slice';
import { setTo } from '../theme/patchAlgebra';
import { SIZE5_STEPS, resolveSize } from '../theme/scale';
import { AccordionThemeSlice } from '../components/Accordion/AccordionSlice';
import { CardThemeSlice } from '../components/Card/CardSlice';
import { DataTableThemeSlice } from '../components/DataTable/DataTableSlice';
import { TabThemeSlice } from '../components/TabStrip/TabSlice';
import { InputThemeSlice, getInputVariables } from '../components/Form/InputSlice';

// The colour half of each border. edgeGroup (#1307) emits the bare token, with no literal fallback (#1308 step 4).
// The Accordion item and Tab active border still emit their literal fallback until step 7 (#1308), so they keep it.
const TOKEN = 'var(--ai-color-border)';
const LITERAL = 'var(--ai-color-border, #e5e7eb)';
const thinOf = (color: string) => `thin solid ${color}`;
const zeroOf = (color: string) => `0 solid ${color}`;
const calcFor = (step: string, color: string) => `calc(var(--ai-unit-thickness) * var(--ai-scale) * var(--ai-scale-${step}) * 1) solid ${color}`;
const THIN_TOKEN = thinOf(TOKEN);
const THIN_LITERAL = thinOf(LITERAL);

interface Site {
  name: string;
  slice: { id: string; defaultState: any; getCSSVariables: (s: any) => Record<string, string>; fieldVars?: Record<string, string[]> };
  field: string;
  /** Set for a grouped slice: the group that holds the width field (its value is the variant record, e.g. `{ style: 'bordered', width }`). */
  group?: string;
  cssVar: string;
  /** What a sparse override of the width field emits: the field's own variable, or for a grouped slice every variable its group owns. */
  sparseVars: string[];
  /** The variant/style fields that make the site's border present. */
  shown: Record<string, unknown>;
  /** Variants in which the site emits no border at all, whatever the width field says. */
  absent: Array<Record<string, unknown>>;
  /** Whether a width of `none` is a zero-width border (false: the field is an `Edge`, whose zero width is the no-line variant). */
  zero?: boolean;
  /** The colour half of the emitted border: `TOKEN` for an edge group, `LITERAL` for a site that still emits its fallback. */
  color: string;
}

const SITES: Site[] = [
  { name: 'Accordion item border', slice: AccordionThemeSlice as never, field: 'borderWidth', cssVar: '--ai-accordion-border', sparseVars: ['--ai-accordion-border'], shown: { variant: 'cards' }, absent: [{ variant: 'ghost' }], color: LITERAL },
  // The shared `Edge` group (#1307): a zero width is the no-line variant, never a width, so these sites have no zero-width case.
  { name: 'Card header border', slice: CardThemeSlice as never, field: 'width', group: 'headerEdge', cssVar: '--ai-card-header-border', sparseVars: ['--ai-card-header-border'], shown: { line: 'solid' }, absent: [{ line: 'none' }], zero: false, color: TOKEN },
  { name: 'DataTable row border', slice: DataTableThemeSlice as never, field: 'width', group: 'rowLines', cssVar: '--ai-table-row-border', sparseVars: ['--ai-table-row-border'], shown: { line: 'solid' }, absent: [{ line: 'none' }], zero: false, color: TOKEN },
  { name: 'Tab active border (cards variant)', slice: TabThemeSlice as never, field: 'activeBorderWidth', cssVar: '--ai-tab-active-border', sparseVars: ['--ai-tab-active-border'], shown: { variant: 'cards' }, absent: [{ variant: 'pills' }, { variant: 'segment' }], color: LITERAL },
];

const MISSING = Symbol('field key absent');
/** The slice state (default plus this variant plus the width) for a site; a grouped site nests it under its group. */
const stateFor = (s: Site, width: unknown, variant: Record<string, unknown> = s.shown) => {
  const v = width === MISSING ? variant : { ...variant, [s.field]: width };
  return s.group ? { ...s.slice.defaultState, [s.group]: v } : { ...s.slice.defaultState, ...v };
};
const emit = (s: Site, width: unknown, variant?: Record<string, unknown>) => s.slice.getCSSVariables(stateFor(s, width, variant))[s.cssVar];
const defaultWidth = (s: Site) => (s.group ? s.slice.defaultState[s.group][s.field] : s.slice.defaultState[s.field]);

describe.each(SITES)('$name', (site) => {
  const THIN = thinOf(site.color);
  const ZERO = zeroOf(site.color);

  it(`the new field ${'`'}${site.slice.id}.${site.group ? `${site.group}.` : ''}${site.field}${'`'} defaults to 'hairline'`, () => {
    expect(defaultWidth(site)).toBe('hairline');
  });

  it('the default state emits exactly `thin solid <colour>` (the keyword, not the word hairline, not 0.0625rem)', () => {
    expect(emit(site, MISSING)).toBe(THIN);
    expect(emit(site, 'hairline')).toBe(THIN);
  });

  it.each(SIZE5_STEPS)('step %s emits the thickness calc in place of `thin`, colour half unchanged', (step) => {
    expect(emit(site, step)).toBe(calcFor(step, site.color));
  });

  it('a step never leaks `thin` or the word hairline, and the hairline never leaks a calc', () => {
    for (const step of SIZE5_STEPS) expect(emit(site, step)).not.toMatch(/\bthin\b|hairline/);
    expect(emit(site, 'hairline')).not.toMatch(/calc|hairline|0\.0625rem|\*/);
  });

  it("'none' emits the zero width, as InputSlice's none does (`0`), colour half unchanged", () => {
    // An edge has no zero width: `none` is not a width, so it is the field default (the hairline).
    expect(emit(site, 'none')).toBe(site.zero === false ? THIN : ZERO);
  });

  it('an unknown, legacy or non-string stored value resolves to the field default: the hairline', () => {
    for (const bad of ['banana', '', 'Hairline', 'thin', '0.0625rem', '1px', 'xxl', undefined, null, 3, {}]) {
      expect(emit(site, bad), String(bad)).toBe(THIN);
    }
  });

  it('a state saved before the field existed (the key absent) renders the hairline', () => {
    expect(emit(site, MISSING)).toBe(THIN);
  });

  it('where the variant shows no border, the width field changes nothing (and no thin/calc appears)', () => {
    for (const state of site.absent) {
      for (const w of ['hairline', 'none', 'lg']) {
        const v = emit(site, w, state);
        expect(v, `${JSON.stringify(state)} ${w}`).toBe(emit(site, 'hairline', state));
        expect(v).not.toMatch(/thin|calc/);
      }
    }
  });

  it('the field drives exactly its border variables: a sparse override emits those and nothing else', () => {
    const patch = site.group ? { [site.group]: setTo({ ...site.shown, [site.field]: 'lg' }) } : { [site.field]: 'lg' };
    const sparse = getSparseVariables(site.slice as never, patch as never);
    expect(Object.keys(sparse).sort()).toEqual([...site.sparseVars].sort());
  });

  it('no emitted variable of the whole slice holds the literal 0.0625rem or the word hairline, at any width', () => {
    for (const w of ['hairline', 'none', ...SIZE5_STEPS]) {
      const vars = site.slice.getCSSVariables(stateFor(site, w));
      expect(Object.values(vars).join('\n')).not.toMatch(/0\.0625rem|hairline/);
    }
  });
});

describe('the sites that must keep other behaviour are untouched', () => {
  it('Tab: the underline variant is the thickness md calc (#1232), independent of the field, and every non-cards variant ignores the field', () => {
    const v = (variant: string, w: string) => TabThemeSlice.getCSSVariables({ ...TabThemeSlice.defaultState, variant, activeSubtheme: 'primary', activeBorderWidth: w } as never)['--ai-tab-active-border'];
    const underline = `${resolveSize('thickness', 'md')} solid var(--ai-color-primary, #3b82f6)`;
    expect(v('underline', 'hairline')).toBe(underline);
    expect(v('underline', 'lg')).toBe(underline);
    expect(v('pills', 'lg')).toBe('none');
    expect(v('segment', 'none')).toBe('none');
  });

  it('DataTable: grid is both edges solid, horizontal is rows only, none is neither (the former single --ai-table-border is now two edge groups)', () => {
    const solid = { line: 'solid', width: 'hairline' };
    const none = { line: 'none' };
    const v = (rowLines: unknown, columnLines: unknown) => DataTableThemeSlice.getCSSVariables({ ...DataTableThemeSlice.defaultState, rowLines, columnLines } as never);
    expect(v(solid, solid)['--ai-table-row-border']).toBe(THIN_TOKEN);
    expect(v(solid, solid)['--ai-table-column-border']).toBe(THIN_TOKEN);
    expect(v(solid, none)['--ai-table-row-border']).toBe(THIN_TOKEN);
    expect(v(solid, none)['--ai-table-column-border']).toBe('none');
    expect(v(none, none)['--ai-table-row-border']).toBe('none');
    expect(v(none, none)['--ai-table-column-border']).toBe('none');
    // An unknown edge normalizes to that group's default (rows: hairline; columns: no line).
    expect(v('anything else', 'anything else')['--ai-table-row-border']).toBe(THIN_TOKEN);
    expect(v('anything else', 'anything else')['--ai-table-column-border']).toBe('none');
  });

  it('Card: a tinted header keeps its bottom line, and the hairline too (fill and line are independent groups)', () => {
    const state = { ...CardThemeSlice.defaultState, headerPaint: { paint: 'tone' } } as never;
    expect(CardThemeSlice.getCSSVariables(state)['--ai-card-header-border']).toBe(THIN_TOKEN);
    expect(CardThemeSlice.getCSSVariables(state)['--ai-card-header-bg']).toContain('surface-container');
  });

  it("Input's borderWidth is unchanged and does NOT opt in: xs default, none is 0, a stored 'hairline' falls back to xs", () => {
    const xs = 'calc(var(--ai-unit-thickness) * var(--ai-scale) * var(--ai-scale-xs) * 1)';
    expect(InputThemeSlice.defaultState.borderWidth).toBe('xs');
    expect(getInputVariables()['--ai-input-border-width']).toBe(xs);
    expect(getInputVariables({ ...InputThemeSlice.defaultState, borderWidth: 'none' })['--ai-input-border-width']).toBe('0');
    expect(getInputVariables({ ...InputThemeSlice.defaultState, borderWidth: 'hairline' } as never)['--ai-input-border-width']).toBe(xs);
  });
});

describe('rendered through the ThemeProvider: the variable the components read is the keyword', () => {
  afterEach(() => document.documentElement.removeAttribute('style'));

  it('the default theme sets each border variable to `thin solid ...` on :root', () => {
    render(<ThemeProvider><div>x</div></ThemeProvider>);
    expect(rootVar('--ai-accordion-border')).toBe(THIN_LITERAL);
    expect(rootVar('--ai-card-header-border')).toBe(THIN_TOKEN);
    expect(rootVar('--ai-table-row-border')).toBe(THIN_TOKEN);
    // Tab's default variant is pills (no active border); the cards variant is covered above
    expect(rootVar('--ai-tab-active-border')).toBe('none');
  });

  it('a stored thickness step and `none` reach :root', () => {
    render(
      <ThemeProvider initialSliceStates={{ accordion: { borderWidth: 'lg' }, card: { headerEdge: setTo({ line: 'none' }) }, table: { rowLines: setTo({ line: 'solid', width: 'sm' }) } } as never}>
        <div>x</div>
      </ThemeProvider>,
    );
    expect(rootVar('--ai-accordion-border')).toBe(calcFor('lg', LITERAL));
    expect(rootVar('--ai-card-header-border')).toBe('none');
    expect(rootVar('--ai-table-row-border')).toBe(calcFor('sm', TOKEN));
  });

  it('a tab cards-variant theme emits the keyword for the active border', () => {
    render(<ThemeProvider initialSliceStates={{ tab: { variant: 'cards' } } as never}><div>x</div></ThemeProvider>);
    expect(rootVar('--ai-tab-active-border')).toBe(THIN_LITERAL);
  });
});
