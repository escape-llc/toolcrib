import { describe, it, expect } from 'vitest';
import { getTableVariables, DataTableThemeSlice, DENSITY_ROW_HEIGHT_PX, DENSITY_HEADER_HEIGHT_PX, DENSITY_SELECTION_HEADER_PADDING_V_PX, type TableDensity } from '../components/DataTable/DataTableSlice';
import { SIZE5_STEPS, scaleVariables } from '../theme/scale';
import { evalCss } from './testUtils/cssCalc';

// Density is a Size5 step now (#1208): old normal = md, compact = sm,
// spacious = lg. Values are CSS calc() expressions over the scale variables,
// so they are evaluated with the independent cssCalc evaluator (rem numbers)
// and compared in px at the 16px root the slice itself assumes.
const VARS = scaleVariables();
const px = (expr: string) => evalCss(expr, VARS) * 16;
const pxTokens = (value: string) => value.split(/ (?=calc\()/).map(px);

describe('DataTable Theme Slice Engine', () => {
  it('generates correct CSS variables for md table density (the old normal)', () => {
    const vars = getTableVariables({
      density: { step: 'md' },
      rowLines: { line: 'solid', width: 'hairline' },
      columnLines: { line: 'none' },
      stripes: { on: true },
    });

    // Pre-change normal: cell 0.375rem 0.75rem, header 0.5rem 1rem (6/12, 8/16 px).
    expect(pxTokens(vars['--ai-table-cell-padding'])).toEqual([6, 12]);
    expect(pxTokens(vars['--ai-table-header-padding'])).toEqual([8, 16]);
    expect(vars['--ai-table-stripe-bg']).toBe('var(--ai-color-surface-container, #f9fafb)');
  });

  it('generates correct CSS variables for sm table density (the old compact)', () => {
    const vars = getTableVariables({
      density: { step: 'sm' },
      rowLines: { line: 'solid', width: 'hairline' },
      columnLines: { line: 'solid', width: 'hairline' },
      stripes: { on: false },
    });

    // sm is 0.75x the md padding on the ladder.
    expect(pxTokens(vars['--ai-table-cell-padding'])).toEqual([4.5, 9]);
    expect(vars['--ai-table-stripe-bg']).toBe('transparent');
  });

  it('exports correct ThemeSlice metadata', () => {
    expect(DataTableThemeSlice.id).toBe('table');
    expect(DataTableThemeSlice.defaultState.density).toEqual({ step: 'md' });
  });

  // Regression for issue #339: --ai-table-row-height (CSS) and
  // DataTable.tsx's own itemHeight default (a JS px number) must derive
  // from the exact same source, or the real virtualization math and the
  // CSS row height it's supposed to match can silently drift apart again.
  it('--ai-table-row-height equals DENSITY_ROW_HEIGHT_PX for every density, at scale 1 and a 16px root font-size', () => {
    SIZE5_STEPS.forEach((density: TableDensity) => {
      const vars = getTableVariables({ density: { step: density }, rowLines: { line: 'solid', width: 'hairline' }, columnLines: { line: 'none' }, stripes: { on: true } });
      expect(px(vars['--ai-table-row-height'])).toBeCloseTo(DENSITY_ROW_HEIGHT_PX[density], 9);
    });
  });

  // md is the old normal row height (44px, issue ruling 2); the other steps
  // follow the ladder, so the five heights are strictly increasing.
  it('DENSITY_ROW_HEIGHT_PX has the old normal 44px at md and strictly increases up the ladder', () => {
    expect(DENSITY_ROW_HEIGHT_PX.md).toBe(44);
    const seq = SIZE5_STEPS.map((s) => DENSITY_ROW_HEIGHT_PX[s]);
    for (let i = 1; i < seq.length; i++) expect(seq[i]).toBeGreaterThan(seq[i - 1]);
  });

  // md keeps main's real header: 45px estimate (21px line + 2 x 12px) and the
  // 12px selection-column header padding that renders the 42.5px header row.
  it('md header height is 45px and its selection-column vertical padding is 12px, as on main', () => {
    expect(DENSITY_HEADER_HEIGHT_PX.md).toBe(45);
    expect(DENSITY_SELECTION_HEADER_PADDING_V_PX.md).toBe(12);
  });

  // Direct regression for the Gemini-caught clipping bug: proves the
  // INVARIANT via the actual public CSS output (not the internal
  // constants), so a future retune that reintroduces the same mistake --
  // shrinking row height and padding in a way that clips a 14px/1.5
  // line-height cell -- fails this test regardless of the numbers it picks.
  it('every density\'s row height comfortably fits a 14px/1.5-line-height cell plus its own vertical padding', () => {
    const TEXT_LINE_HEIGHT_PX = 21; // 14px font-size * 1.5 default --ai-line-height
    SIZE5_STEPS.forEach((density: TableDensity) => {
      const vars = getTableVariables({ density: { step: density }, rowLines: { line: 'solid', width: 'hairline' }, columnLines: { line: 'none' }, stripes: { on: true } });
      const rowHeightPx = px(vars['--ai-table-row-height']);
      const verticalPaddingPx = pxTokens(vars['--ai-table-cell-padding'])[0];
      expect(rowHeightPx, density).toBeGreaterThanOrEqual(TEXT_LINE_HEIGHT_PX + 2 * verticalPaddingPx);
    });
  });
});
