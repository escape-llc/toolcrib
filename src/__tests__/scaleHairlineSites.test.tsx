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
import { getSparseVariables } from '../theme/slice';
import { SIZE5_STEPS, resolveSize } from '../theme/scale';
import { AccordionThemeSlice } from '../components/Accordion/AccordionSlice';
import { CardThemeSlice } from '../components/Card/CardSlice';
import { DataTableThemeSlice } from '../components/DataTable/DataTableSlice';
import { TabThemeSlice } from '../components/TabStrip/TabSlice';
import { InputThemeSlice, getInputVariables } from '../components/Form/InputSlice';

const COLOR = 'var(--ai-color-border, #e5e7eb)';
const THIN = `thin solid ${COLOR}`;
const ZERO = `0 solid ${COLOR}`;
const calcFor = (step: string) => `calc(var(--ai-unit-thickness) * var(--ai-scale) * var(--ai-scale-${step}) * 1) solid ${COLOR}`;

interface Site {
  name: string;
  slice: { id: string; defaultState: any; getCSSVariables: (s: any) => Record<string, string>; fieldVars?: Record<string, string[]> };
  field: string;
  cssVar: string;
  /** State that makes the site's border present (the variant/style that shows it). */
  shown: Record<string, unknown>;
  /** States in which the site emits no border at all, whatever the width field says. */
  absent: Array<Record<string, unknown>>;
}

const SITES: Site[] = [
  { name: 'Accordion item border', slice: AccordionThemeSlice as never, field: 'borderWidth', cssVar: '--ai-accordion-border', shown: { variant: 'cards' }, absent: [{ variant: 'ghost' }] },
  { name: 'Card header border', slice: CardThemeSlice as never, field: 'headerBorderWidth', cssVar: '--ai-card-header-border', shown: { headerStyle: 'bordered' }, absent: [{ headerStyle: 'flush' }] },
  { name: 'DataTable border (both sites, one field)', slice: DataTableThemeSlice as never, field: 'borderWidth', cssVar: '--ai-table-border', shown: { borderStyle: 'horizontal' }, absent: [{ borderStyle: 'none' }] },
  { name: 'Tab active border (cards variant)', slice: TabThemeSlice as never, field: 'activeBorderWidth', cssVar: '--ai-tab-active-border', shown: { variant: 'cards' }, absent: [{ variant: 'pills' }, { variant: 'segment' }] },
];

const emit = (s: Site, state: Record<string, unknown>) => s.slice.getCSSVariables({ ...s.slice.defaultState, ...state })[s.cssVar];

describe.each(SITES)('$name', (site) => {
  it(`the new field ${'`'}${site.slice.id}.${site.field}${'`'} defaults to 'hairline'`, () => {
    expect(site.slice.defaultState[site.field]).toBe('hairline');
  });

  it('the default state emits exactly `thin solid var(--ai-color-border, #e5e7eb)` (the keyword, not the word hairline, not 0.0625rem)', () => {
    expect(emit(site, site.shown)).toBe(THIN);
    expect(emit(site, { ...site.shown, [site.field]: 'hairline' })).toBe(THIN);
  });

  it.each(SIZE5_STEPS)('step %s emits the thickness calc in place of `thin`, colour half unchanged', (step) => {
    expect(emit(site, { ...site.shown, [site.field]: step })).toBe(calcFor(step));
  });

  it('a step never leaks `thin` or the word hairline, and the hairline never leaks a calc', () => {
    for (const step of SIZE5_STEPS) expect(emit(site, { ...site.shown, [site.field]: step })).not.toMatch(/\bthin\b|hairline/);
    expect(emit(site, { ...site.shown, [site.field]: 'hairline' })).not.toMatch(/calc|hairline|0\.0625rem|\*/);
  });

  it("'none' emits the zero width, as InputSlice's none does (`0`), colour half unchanged", () => {
    expect(emit(site, { ...site.shown, [site.field]: 'none' })).toBe(ZERO);
  });

  it('an unknown, legacy or non-string stored value resolves to the field default: the hairline', () => {
    for (const bad of ['banana', '', 'Hairline', 'thin', '0.0625rem', '1px', 'xxl', undefined, null, 3, {}]) {
      expect(emit(site, { ...site.shown, [site.field]: bad }), String(bad)).toBe(THIN);
    }
  });

  it('a state saved before the field existed (the key absent) renders the hairline', () => {
    const { [site.field]: _drop, ...legacy } = { ...site.slice.defaultState, ...site.shown } as Record<string, unknown>;
    expect(site.slice.getCSSVariables(legacy)[site.cssVar]).toBe(THIN);
  });

  it('where the variant shows no border, the width field changes nothing (and no thin/calc appears)', () => {
    for (const state of site.absent) {
      for (const w of ['hairline', 'none', 'lg']) {
        const v = emit(site, { ...state, [site.field]: w });
        expect(v, `${JSON.stringify(state)} ${w}`).toBe(emit(site, { ...state, [site.field]: 'hairline' }));
        expect(v).not.toMatch(/thin|calc/);
      }
    }
  });

  it('the field drives exactly its border variable: a sparse override emits that one variable and nothing else', () => {
    const sparse = getSparseVariables(site.slice as never, { [site.field]: 'lg' } as never);
    expect(Object.keys(sparse)).toEqual([site.cssVar]);
  });

  it('no emitted variable of the whole slice holds the literal 0.0625rem or the word hairline, at any width', () => {
    for (const w of ['hairline', 'none', ...SIZE5_STEPS]) {
      const vars = site.slice.getCSSVariables({ ...site.slice.defaultState, ...site.shown, [site.field]: w });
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

  it('DataTable: grid and horizontal both emit the same keyword string (both former literal sites converted), none emits none', () => {
    const v = (borderStyle: string) => DataTableThemeSlice.getCSSVariables({ ...DataTableThemeSlice.defaultState, borderStyle } as never)['--ai-table-border'];
    expect(v('grid')).toBe(THIN);
    expect(v('horizontal')).toBe(THIN);
    expect(v('none')).toBe('none');
    expect(v('anything else (the old default branch)')).toBe(THIN);
  });

  it("Card: the 'subtle-bg' header keeps a bottom border and it is a hairline too", () => {
    expect(emit(SITES[1], { headerStyle: 'subtle-bg' })).toBe(THIN);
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
  const rootVar = (n: string) => document.documentElement.style.getPropertyValue(n).trim();

  it('the default theme sets each border variable to `thin solid ...` on :root', () => {
    render(<ThemeProvider><div>x</div></ThemeProvider>);
    expect(rootVar('--ai-accordion-border')).toBe(THIN);
    expect(rootVar('--ai-card-header-border')).toBe(THIN);
    expect(rootVar('--ai-table-border')).toBe(THIN);
    // Tab's default variant is pills (no active border); the cards variant is covered above
    expect(rootVar('--ai-tab-active-border')).toBe('none');
  });

  it('a stored thickness step and `none` reach :root', () => {
    render(
      <ThemeProvider initialSliceStates={{ accordion: { borderWidth: 'lg' }, card: { headerBorderWidth: 'none' }, table: { borderWidth: 'sm' } } as never}>
        <div>x</div>
      </ThemeProvider>,
    );
    expect(rootVar('--ai-accordion-border')).toBe(calcFor('lg'));
    expect(rootVar('--ai-card-header-border')).toBe(ZERO);
    expect(rootVar('--ai-table-border')).toBe(calcFor('sm'));
  });

  it('a tab cards-variant theme emits the keyword for the active border', () => {
    render(<ThemeProvider initialSliceStates={{ tab: { variant: 'cards' } } as never}><div>x</div></ThemeProvider>);
    expect(rootVar('--ai-tab-active-border')).toBe(THIN);
  });
});
