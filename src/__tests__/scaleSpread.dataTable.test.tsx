/**
 * Issue #1242, step 0b ruling 5: DataTable's JS px metrics (virtualization item height, header
 * height, selection padding) are a pure function of the normalized factors, and
 * `DataTable.tsx` reads the live factors from the theme context (no provider: the default kit).
 *
 * Oracles:
 *  - the ruling text ("a non-default kit changes DataTable item height, header height and
 *    selection padding by the ratio law", "nothing in DataTable.tsx may read [the module-level
 *    default-kit constants] for a live value");
 *  - the slice's own documented contract that the JS row height IS the number
 *    `--ai-table-row-height` evaluates to (tableSlice.test.ts, issue #339), taken here as
 *    `8px x (2.5 + 3 x factor)` evaluated by the independent CSS evaluator at a 16px root;
 *  - the auto page-size fallback `floor((350 - headerHeight) / itemHeight)` that the existing
 *    DataTable tests pin at 6 rows for md (jsdom has no layout, so the fallback is the observable).
 *    Worked by hand: xl at the wide kit (factor 3) is row 92px, header 93px -> 2 rows; xl at the
 *    default kit (factor 2) is row 68px, header 69px -> 4 rows.
 *
 * API choices (the contract names the function, not its result shape; for the arbiter to confirm):
 *  `densityMetrics(factors)` returns `{ rowHeightPx, headerHeightPx, selectionCellPaddingVPx,
 *  selectionHeaderPaddingVPx, rowCommandButtonPx }`, each a `Record<TableDensity, number>`,
 *  mirroring the existing `DENSITY_*_PX` export names. It accepts the normalized factors
 *  (`{xs,sm,md,lg,xl}` or the four-key object; both are passed in below).
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { render, screen, act } from '@testing-library/react';
import { DataTable, type Column } from '../components/DataTable/DataTable';
import {
  densityMetrics, getTableVariables, DENSITY_ROW_HEIGHT_PX, DENSITY_HEADER_HEIGHT_PX, DENSITY_SELECTION_CELL_PADDING_V_PX,
  DENSITY_SELECTION_HEADER_PADDING_V_PX, DENSITY_ROW_COMMAND_BUTTON_PX,
} from '../components/DataTable/DataTableSlice';
import { ThemeProvider, useTheme } from '../theme/themeContext';
import { setTo } from '../theme/patchAlgebra';
import { STEP_KITS, normalizeStepFactors, scaleVariables, SIZE5_STEPS } from '../theme/scale';
import { evalCss, stripComments } from './testUtils/cssCalc';

interface Item { id: number; name: string }
const data: Item[] = Array.from({ length: 50 }, (_, i) => ({ id: i + 1, name: `Item ${i + 1}` }));
const columns: Column<Item>[] = [
  { key: 'id', title: 'ID', sortable: true },
  { key: 'name', title: 'Name', sortable: true },
];

type Kit = { xs: number; sm: number; lg: number; xl: number };
/** Resolved inside a test, so a missing table fails that test and not the file's collection. */
const kits = (): Array<[string, Kit]> => Object.entries(STEP_KITS) as Array<[string, Kit]>;
const KIT_NAMES = ['default', 'tight', 'wide', 'linear', 'min', 'max'];
const kitOf = (name: string): Kit => (STEP_KITS as Record<string, Kit>)[name];
const factorOf = (kit: Kit, s: string) => (s === 'md' ? 1 : (kit as unknown as Record<string, number>)[s]);

describe('densityMetrics: a pure function of the normalized factors', () => {
  it('for the default kit it equals the module-level default-kit exports, density by density', () => {
    const m = densityMetrics(normalizeStepFactors(STEP_KITS.default));
    for (const s of SIZE5_STEPS) {
      expect(m.rowHeightPx[s], `row ${s}`).toBe(DENSITY_ROW_HEIGHT_PX[s]);
      expect(m.headerHeightPx[s], `header ${s}`).toBe(DENSITY_HEADER_HEIGHT_PX[s]);
      expect(m.selectionCellPaddingVPx[s], `sel cell ${s}`).toBe(DENSITY_SELECTION_CELL_PADDING_V_PX[s]);
      expect(m.selectionHeaderPaddingVPx[s], `sel header ${s}`).toBe(DENSITY_SELECTION_HEADER_PADDING_V_PX[s]);
      expect(m.rowCommandButtonPx[s], `command ${s}`).toBe(DENSITY_ROW_COMMAND_BUTTON_PX[s]);
    }
  });

  it('the default-kit exports keep their documented md values (44px row, 45px header, 12px selection header padding)', () => {
    expect(DENSITY_ROW_HEIGHT_PX.md).toBe(44);
    expect(DENSITY_HEADER_HEIGHT_PX.md).toBe(45);
    expect(DENSITY_SELECTION_HEADER_PADDING_V_PX.md).toBe(12);
  });

  it('is pure: the same factors give the same result, and the input is not mutated', () => {
    const input = normalizeStepFactors(STEP_KITS.wide);
    const before = JSON.stringify(input);
    const a = densityMetrics(input);
    expect(densityMetrics(normalizeStepFactors(STEP_KITS.wide))).toEqual(a);
    expect(JSON.stringify(input)).toBe(before);
  });

  it('md is unaffected by the kit (its factor is always 1)', () => {
    const base = densityMetrics(normalizeStepFactors(STEP_KITS.default));
    for (const [name, kit] of kits()) {
      const m = densityMetrics(normalizeStepFactors(kit));
      expect(m.rowHeightPx.md, name).toBe(base.rowHeightPx.md);
      expect(m.headerHeightPx.md, name).toBe(base.headerHeightPx.md);
      expect(m.selectionCellPaddingVPx.md, name).toBe(base.selectionCellPaddingVPx.md);
    }
  });

  // The ratio law on the slice's formula: row height 8px x (2.5 + 3 x factor), header 21px + 2 x
  // (12px x factor). The px values are whole pixels, so they sit within half a pixel (row) and one
  // pixel (header, two rounded paddings) of the unrounded CSS number. xs is excluded: the table
  // raises it to a content floor (a 21px line plus padding) the plain formula does not have.
  for (const name of KIT_NAMES) {
    it(`${name}: row and header heights follow the factor (ratio law), sm through xl`, () => {
      const kit = kitOf(name);
      const m = densityMetrics(normalizeStepFactors(kit));
      const vars = scaleVariables(1, kit);
      for (const s of ['sm', 'md', 'lg', 'xl']) {
        const css = getTableVariables({ density: { step: s as never }, rowLines: { line: 'solid', width: 'hairline' }, columnLines: { line: 'none' }, stripes: { on: true } });
        const rowCss = evalCss(css['--ai-table-row-height'], vars) * 16;
        expect(Math.abs(m.rowHeightPx[s as 'md'] - rowCss), `row ${s} (css ${rowCss})`).toBeLessThanOrEqual(0.5 + 1e-9);
        expect(rowCss, `css row ${s}`).toBeCloseTo(8 * (2.5 + 3 * factorOf(kit, s)), 6);
        const headerCss = 21 + 2 * 12 * factorOf(kit, s);
        expect(Math.abs(m.headerHeightPx[s as 'md'] - headerCss), `header ${s}`).toBeLessThanOrEqual(1 + 1e-9);
      }
    });

    it(`${name}: the selection padding keeps the 18px checkbox inside the row and header (within a pixel)`, () => {
      const kit = kitOf(name);
      const m = densityMetrics(normalizeStepFactors(kit));
      for (const s of SIZE5_STEPS) {
        expect(m.selectionCellPaddingVPx[s], `cell ${s}`).toBeGreaterThanOrEqual(2);
        expect(Math.abs(m.selectionCellPaddingVPx[s] - ((m.rowHeightPx[s] - 18) / 2 - 1)), `cell ${s}`).toBeLessThanOrEqual(1);
        expect(Math.abs(m.selectionHeaderPaddingVPx[s] - ((m.headerHeightPx[s] - 18) / 2 - 1)), `header ${s}`).toBeLessThanOrEqual(1);
      }
    });
  }

  it('a non-default kit changes the heights of the steps it moves, and only those', () => {
    const base = densityMetrics(normalizeStepFactors(STEP_KITS.default));
    const wide = densityMetrics(normalizeStepFactors(STEP_KITS.wide));
    expect(wide.rowHeightPx.xl).toBeGreaterThan(base.rowHeightPx.xl);
    expect(wide.headerHeightPx.xl).toBeGreaterThan(base.headerHeightPx.xl);
    expect(wide.selectionCellPaddingVPx.xl).toBeGreaterThan(base.selectionCellPaddingVPx.xl);
    expect(wide.rowHeightPx.xs).toBeLessThan(base.rowHeightPx.xs);
    expect(wide.rowHeightPx.sm).toBe(base.rowHeightPx.sm); // wide keeps sm at 0.75
  });

  it('every density keeps its row command button inside the row (never taller than the row)', () => {
    for (const [name, kit] of kits()) {
      const m = densityMetrics(normalizeStepFactors(kit));
      for (const s of SIZE5_STEPS) expect(m.rowCommandButtonPx[s], `${name} ${s}`).toBeLessThanOrEqual(m.rowHeightPx[s]);
    }
  });

  it('heights increase strictly up the ladder for every kit', () => {
    for (const [name, kit] of kits()) {
      const m = densityMetrics(normalizeStepFactors(kit));
      for (let i = 1; i < SIZE5_STEPS.length; i++) {
        expect(m.rowHeightPx[SIZE5_STEPS[i]], `${name} row`).toBeGreaterThan(m.rowHeightPx[SIZE5_STEPS[i - 1]]);
        expect(m.headerHeightPx[SIZE5_STEPS[i]], `${name} header`).toBeGreaterThan(m.headerHeightPx[SIZE5_STEPS[i - 1]]);
      }
    }
  });
});

describe('<DataTable> reads the live factors from the theme context', () => {
  const showing = () => screen.getByText(/^Showing 1 to \d+ of 50 entries$/).textContent;

  it('no provider: the default kit (xl density shows 4 auto rows, md shows 6)', () => {
    render(<DataTable data={data} columns={columns} defaultPageSize="auto" overrides={{ density: setTo({ step: 'xl' }) }} />);
    expect(showing()).toBe('Showing 1 to 4 of 50 entries');
  });

  it('a provider with the default kit agrees with no provider', () => {
    render(
      <ThemeProvider initialParameters={{ stepFactors: STEP_KITS.default }}>
        <DataTable data={data} columns={columns} defaultPageSize="auto" overrides={{ density: setTo({ step: 'xl' }) }} />
      </ThemeProvider>,
    );
    expect(showing()).toBe('Showing 1 to 4 of 50 entries');
  });

  it('the wide kit (xl 3.00) makes xl rows taller, so the fixed auto height fits 2 rows, not 4', () => {
    render(
      <ThemeProvider initialParameters={{ stepFactors: STEP_KITS.wide }}>
        <DataTable data={data} columns={columns} defaultPageSize="auto" overrides={{ density: setTo({ step: 'xl' }) }} />
      </ThemeProvider>,
    );
    expect(showing()).toBe('Showing 1 to 2 of 50 entries');
  });

  it('a live kit change through setStepFactors re-lays the table out', () => {
    let setKit: (k: Kit) => void = () => {};
    const Probe = () => {
      setKit = useTheme().setStepFactors as (k: Kit) => void;
      return null;
    };
    render(
      <ThemeProvider>
        <Probe />
        <DataTable data={data} columns={columns} defaultPageSize="auto" overrides={{ density: setTo({ step: 'xl' }) }} />
      </ThemeProvider>,
    );
    expect(showing()).toBe('Showing 1 to 4 of 50 entries');
    act(() => setKit(STEP_KITS.wide));
    expect(showing()).toBe('Showing 1 to 2 of 50 entries');
    act(() => setKit(STEP_KITS.default));
    expect(showing()).toBe('Showing 1 to 4 of 50 entries');
  });

  it('md density is unaffected by the kit: 6 rows under the wide kit, as on main', () => {
    render(
      <ThemeProvider initialParameters={{ stepFactors: STEP_KITS.wide }}>
        <DataTable data={data} columns={columns} defaultPageSize="auto" />
      </ThemeProvider>,
    );
    expect(showing()).toBe('Showing 1 to 6 of 50 entries');
  });

  it("an explicit itemHeight still wins over the kit (the table's own override is not a theme value)", () => {
    render(
      <ThemeProvider initialParameters={{ stepFactors: STEP_KITS.wide }}>
        <DataTable data={data} columns={columns} defaultPageSize="auto" itemHeight={35} overrides={{ density: setTo({ step: 'xl' }) }} />
      </ThemeProvider>,
    );
    // header at xl under the wide kit is 93px: floor((350 - 93) / 35) = 7
    expect(showing()).toBe('Showing 1 to 7 of 50 entries');
  });
});

describe('DataTable.tsx does not read the default-kit constants for a live value', () => {
  const src = stripComments(fs.readFileSync(path.resolve(__dirname, '..', 'components', 'DataTable', 'DataTable.tsx'), 'utf8'));
  const LIVE = ['DENSITY_ROW_HEIGHT_PX', 'DENSITY_HEADER_HEIGHT_PX', 'DENSITY_SELECTION_CELL_PADDING_V_PX', 'DENSITY_ROW_COMMAND_BUTTON_PX', 'DENSITY_SELECTION_HEADER_PADDING_V_PX'];

  for (const id of LIVE) {
    it(`no reference to ${id} in executable code`, () => {
      expect(src.includes(id), id).toBe(false);
    });
  }

  it('it uses densityMetrics instead', () => {
    expect(src).toContain('densityMetrics');
  });
});
