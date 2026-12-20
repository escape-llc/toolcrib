/**
 * Issue #1228: the five hairline literal sites in slices become four border-width fields
 * that opt in to the 'hairline' sentinel and default to it.
 *
 * Oracles: the issue's step-0b amendments. Five literal sites, four new fields:
 *   Accordion ITEM border (`--ai-accordion-border`)         AccordionSliceState.frame.edge.width
 *   Card header border (`--ai-card-header-border`)           CardSliceState.headerEdge.width
 *   DataTable borders x2 (`--ai-table-border`, one string)   TableSliceState rowLines/columnLines
 *   Tab ACTIVE border, `cards` variant (`--ai-tab-active-border`)  TabSliceState.active.edge.width
 * The default state emits exactly `thin solid var(--ai-color-border)` (colour half
 * unchanged); a thickness step emits the thickness calc in place of `thin`; an unknown or
 * legacy stored value is the field default (`hairline`). Each field is an `Edge` (#1307,
 * #1308 step 5): a zero width is the no-line variant, never a width. var() fallbacks are not
 * part of the contract (#1308 step 5, B1), so they are dropped before comparing. The
 * thickness calc is the one InputSlice's `borderWidth` emits (`resolveSize('thickness', step)`
 * at factor 1), the model the contract names.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { render } from '@testing-library/react';
import { ThemeProvider } from '../theme/themeContext';
import { rootVar as declared } from './testUtils/documentStyles';
import { getSparseVariables } from '../theme/slice';
import { setTo } from '../theme/patchAlgebra';
import { SIZE5_STEPS, resolveSize } from '../theme/scale';
import { AccordionThemeSlice } from '../components/Accordion/AccordionSlice';
import { CardThemeSlice } from '../components/Card/CardSlice';
import { DataTableThemeSlice } from '../components/DataTable/DataTableSlice';
import { TabThemeSlice } from '../components/TabStrip/TabSlice';
import { InputThemeSlice, getInputVariables } from '../components/Form/InputSlice';

const bare = (value: string) => value.replace(/var\((--[\w-]+),[^()]*\)/g, 'var($1)');
const rootVar = (name: string) => bare(declared(name));

const TOKEN = 'var(--ai-color-border)';
const THIN = `thin solid ${TOKEN}`;
const calcFor = (step: string) => `calc(var(--ai-unit-thickness) * var(--ai-scale) * var(--ai-scale-${step}) * 1) solid ${TOKEN}`;

interface Site {
  name: string;
  slice: { id: string; defaultState: any; getCSSVariables: (s: any) => Record<string, string>; ownedVars?: Readonly<Record<string, readonly string[]>> };
  /** The group that holds the width field. */
  group: string;
  /** Set when the group is a sum whose variant holds the edge: the key of the edge within the group's value. */
  inner?: string;
  cssVar: string;
  /** Every variable the site's group owns: what a sparse override of the width field emits. */
  sparseVars: string[];
  /** The variant/style fields that make the site's border present. */
  shown: Record<string, unknown>;
  /** Variants in which the site emits no border at all, whatever the width field says. */
  absent: Array<Record<string, unknown>>;
  /** Set when the slice's default variant has no edge, so the default width shows only once the edged variant is chosen. */
  defaultHasNoEdge?: boolean;
}

const SITES: Site[] = [
  { name: 'Accordion item border', slice: AccordionThemeSlice as never, group: 'frame', inner: 'edge', cssVar: '--ai-accordion-border', sparseVars: ['--ai-accordion-border-radius', '--ai-accordion-border'], shown: { variant: 'cards' }, absent: [{ variant: 'ghost' }] },
  { name: 'Card header border', slice: CardThemeSlice as never, group: 'headerEdge', cssVar: '--ai-card-header-border', sparseVars: ['--ai-card-header-border'], shown: { line: 'solid' }, absent: [{ line: 'none' }] },
  { name: 'DataTable row border', slice: DataTableThemeSlice as never, group: 'rowLines', cssVar: '--ai-table-row-border', sparseVars: ['--ai-table-row-border'], shown: { line: 'solid' }, absent: [{ line: 'none' }] },
  { name: 'Tab active border (cards variant)', slice: TabThemeSlice as never, group: 'active', inner: 'edge', cssVar: '--ai-tab-active-border', sparseVars: ['--ai-tab-border-radius', '--ai-tab-active-bg', '--ai-tab-active-color', '--ai-tab-active-border'], shown: { variant: 'cards', subtheme: 'primary' }, absent: [{ variant: 'pills', subtheme: 'primary' }, { variant: 'segment', subtheme: 'primary' }], defaultHasNoEdge: true },
];

const MISSING = Symbol('field key absent');
/** The site group's value for this variant and width. */
const groupValue = (s: Site, width: unknown, variant: Record<string, unknown>) => {
  const widthPart = width === MISSING ? {} : { width };
  return s.inner ? { ...variant, [s.inner]: { line: 'solid', ...widthPart } } : { ...variant, ...widthPart };
};
const stateFor = (s: Site, width: unknown, variant: Record<string, unknown> = s.shown) => ({ ...s.slice.defaultState, [s.group]: groupValue(s, width, variant) });
const emit = (s: Site, width: unknown, variant?: Record<string, unknown>) => bare(s.slice.getCSSVariables(stateFor(s, width, variant))[s.cssVar]);
const fieldName = (s: Site) => `${s.group}.${s.inner ? `${s.inner}.` : ''}width`;

describe.each(SITES)('$name', (site) => {
  it(`the field ${'`'}${site.slice.id}.${fieldName(site)}${'`'} defaults to 'hairline'`, () => {
    if (site.defaultHasNoEdge) {
      expect(bare(site.slice.getCSSVariables({ ...site.slice.defaultState, [site.group]: site.shown })[site.cssVar])).toBe(THIN);
    } else {
      const value = site.slice.defaultState[site.group];
      expect((site.inner ? value[site.inner] : value).width).toBe('hairline');
    }
  });

  it('the default state emits exactly `thin solid <colour>` (the keyword, not the word hairline, not 0.0625rem)', () => {
    expect(emit(site, MISSING)).toBe(THIN);
    expect(emit(site, 'hairline')).toBe(THIN);
  });

  it.each(SIZE5_STEPS)('step %s emits the thickness calc in place of `thin`, colour half unchanged', (step) => {
    expect(emit(site, step)).toBe(calcFor(step));
  });

  it('a step never leaks `thin` or the word hairline, and the hairline never leaks a calc', () => {
    for (const step of SIZE5_STEPS) expect(emit(site, step)).not.toMatch(/\bthin\b|hairline/);
    expect(emit(site, 'hairline')).not.toMatch(/calc|hairline|0\.0625rem|\*/);
  });

  it("'none' is not a width of an edge: it resolves to the field default, the hairline", () => {
    expect(emit(site, 'none')).toBe(THIN);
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

  it('the field drives exactly its group\'s variables: a sparse override emits those and nothing else', () => {
    const patch = { [site.group]: setTo(groupValue(site, 'lg', site.shown)) };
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
    const v = (variant: string, w: string) => {
      const active = { variant, subtheme: 'primary', edge: w === 'none' ? { line: 'none' } : { line: 'solid', width: w } };
      return bare((TabThemeSlice.getCSSVariables as (s: unknown) => Record<string, string>)({ ...TabThemeSlice.defaultState, active })['--ai-tab-active-border']);
    };
    const underline = `${resolveSize('thickness', 'md')} solid var(--ai-color-primary)`;
    expect(v('underline', 'hairline')).toBe(underline);
    expect(v('underline', 'lg')).toBe(underline);
    expect(v('pills', 'lg')).toBe('none');
    expect(v('segment', 'none')).toBe('none');
  });

  it('DataTable: grid is both edges solid, horizontal is rows only, none is neither (the former single --ai-table-border is now two edge groups)', () => {
    const solid = { line: 'solid', width: 'hairline' };
    const none = { line: 'none' };
    const v = (rowLines: unknown, columnLines: unknown) => DataTableThemeSlice.getCSSVariables({ ...DataTableThemeSlice.defaultState, rowLines, columnLines } as never);
    expect(v(solid, solid)['--ai-table-row-border']).toBe(THIN);
    expect(v(solid, solid)['--ai-table-column-border']).toBe(THIN);
    expect(v(solid, none)['--ai-table-row-border']).toBe(THIN);
    expect(v(solid, none)['--ai-table-column-border']).toBe('none');
    expect(v(none, none)['--ai-table-row-border']).toBe('none');
    expect(v(none, none)['--ai-table-column-border']).toBe('none');
    // An unknown edge normalizes to that group's default (rows: hairline; columns: no line).
    expect(v('anything else', 'anything else')['--ai-table-row-border']).toBe(THIN);
    expect(v('anything else', 'anything else')['--ai-table-column-border']).toBe('none');
  });

  it('Card: a tinted header keeps its bottom line, and the hairline too (fill and line are independent groups)', () => {
    const state = { ...CardThemeSlice.defaultState, headerPaint: { paint: 'tone' } } as never;
    expect(CardThemeSlice.getCSSVariables(state)['--ai-card-header-border']).toBe(THIN);
    expect(CardThemeSlice.getCSSVariables(state)['--ai-card-header-bg']).toContain('surface-container');
  });

  it("Input's borderWidth is unchanged and does NOT opt in: xs default, none is 0, a stored 'hairline' falls back to xs", () => {
    const xs = 'calc(var(--ai-unit-thickness) * var(--ai-scale) * var(--ai-scale-xs) * 1)';
    // #1308 step 7 batch 3: Input is grouped; the border width is the `{ step }` of the group `borderWidth`
    expect(InputThemeSlice.defaultState.borderWidth).toEqual({ step: 'xs' });
    expect(getInputVariables()['--ai-input-border-width']).toBe(xs);
    expect(getInputVariables({ ...InputThemeSlice.defaultState, borderWidth: { step: 'none' } })['--ai-input-border-width']).toBe('0');
    expect(getInputVariables({ ...InputThemeSlice.defaultState, borderWidth: { step: 'hairline' } } as never)['--ai-input-border-width']).toBe(xs);
  });
});

describe('rendered through the ThemeProvider: the variable the components read is the keyword', () => {
  afterEach(() => document.documentElement.removeAttribute('style'));

  it('the default theme sets each border variable to `thin solid ...` on :root', () => {
    render(<ThemeProvider><div>x</div></ThemeProvider>);
    expect(rootVar('--ai-accordion-border')).toBe(THIN);
    expect(rootVar('--ai-card-header-border')).toBe(THIN);
    expect(rootVar('--ai-table-row-border')).toBe(THIN);
    // Tab's default variant is pills (no active border); the cards variant is covered above
    expect(rootVar('--ai-tab-active-border')).toBe('none');
  });

  it('a stored thickness step and `none` reach :root', () => {
    render(
      <ThemeProvider initialSliceStates={{ accordion: { frame: setTo({ variant: 'cards', edge: { line: 'solid', width: 'lg' } }) }, card: { headerEdge: setTo({ line: 'none' }) }, table: { rowLines: setTo({ line: 'solid', width: 'sm' }) } } as never}>
        <div>x</div>
      </ThemeProvider>,
    );
    expect(rootVar('--ai-accordion-border')).toBe(calcFor('lg'));
    expect(rootVar('--ai-card-header-border')).toBe('none');
    expect(rootVar('--ai-table-row-border')).toBe(calcFor('sm'));
  });

  it('a tab cards-variant theme emits the keyword for the active border', () => {
    render(<ThemeProvider initialSliceStates={{ tab: { active: setTo({ variant: 'cards', subtheme: 'primary', edge: { line: 'solid', width: 'hairline' } }) } } as never}><div>x</div></ThemeProvider>);
    expect(rootVar('--ai-tab-active-border')).toBe(THIN);
  });
});
