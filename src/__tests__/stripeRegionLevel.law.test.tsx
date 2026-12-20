/**
 * #1295 (follow-up to #1293): a DataTable that has a surface level decides its stripe fill in JS.
 *
 * Contract: issue #1295, "Step 0: contract" (owner ruling 2026-12-11) and "Step 0 amendment" (arbiter; wins on
 * conflict). Let L = the level the table sits at (null with no level), T = nextLevel(L) = min(L + 1, 3):
 *  - L !== null and striped: stripe rows paint levelBackground(T) directly (no `--ai-table-stripe-bg` read at all),
 *    each with `data-ai-domain="surface-T"`. Neither the `:root` value, a wrapper's value, nor the instance-root
 *    value that `overrides` writes can change it. This holds in surface mode and in a
 *    `<SurfaceProvider separation="surface">` region inside a border-mode theme;
 *  - L !== null and not striped: stripe rows paint `transparent` and carry no domain;
 *  - L === null (border mode, no region): unchanged, the row reads `var(--ai-table-stripe-bg, <container tone>)`
 *    and a consumer's value wins;
 *  - `overrides={{ striped: true }}` under a theme with `striped: false` in surface mode paints the toned level.
 *
 * Law T70 (changed by #1295: "a consumer value wins" now holds only when the table has no level). Expected values
 * come from the theme module's `levelBackground` and `nextLevel` and from the `data-ai-domain` attribute, never
 * from the component under test. Elements are found by public attributes only.
 *
 * Misreadings caught (frozen on #1295, amendment): (a) still reading the variable at a level; (b) dropping the
 * variable in border mode with no level; (c) applying the JS fill when striped is false; (d) fixing only theme-level
 * surface mode, not the region; (e) fixing the fill but not the domain attribute, or the reverse.
 */
import type { CSSProperties, ReactElement } from 'react';
import { stripColorFallbacks } from './testUtils/slicesBatch9c';
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import { DataTable, type Column, type DataTableProps } from '../components/DataTable/DataTable';
import { ThemeProvider } from '../theme/themeContext';
import { setTo } from '../theme/patchAlgebra';
import { levelBackground, nextLevel } from '../theme/SurfaceContext';
import { levelAt, nestCards, region, subject, subjectRoot } from './testUtils/surfaceMode';
import { bodyRows, fillOf, isSticky, resolveFill } from './testUtils/tableFills';
import './testUtils/surfaceCases';

afterEach(() => {
  cleanup();
  document.documentElement.removeAttribute('style');
});

interface Row { id: number; name: string; city: string }
const ROWS: Row[] = [1, 2, 3, 4, 5, 6].map((i) => ({ id: i, name: `Name ${i}`, city: `City ${i}` }));
const PINNED: Column<Row>[] = [
  { key: 'id', title: 'ID', pinned: 'left', width: 80 },
  { key: 'name', title: 'Name', width: 120 },
  { key: 'city', title: 'City', pinned: 'right', width: 120 },
];
const PLAIN: Column<Row>[] = [
  { key: 'id', title: 'ID' },
  { key: 'name', title: 'Name' },
  { key: 'city', title: 'City' },
];

type Extra = Pick<DataTableProps<Row>, 'overrides'>;
interface Config { name: string; ui: (extra?: Extra) => ReactElement }
const CONFIGS: Config[] = [
  { name: 'pinned left and right, selectable', ui: (x) => <DataTable<Row> data={ROWS} columns={PINNED} defaultPageSize={4} rowKey={(r) => r.id} selectable {...x} /> },
  { name: 'plain', ui: (x) => <DataTable<Row> data={ROWS} columns={PLAIN} defaultPageSize={4} rowKey={(r) => r.id} {...x} /> },
];
const cases = CONFIGS.map((c) => [c.name, c] as const);

const DEPTHS = [0, 1, 2, 3] as const; // levels 1, 2, 3, 3 (the cap)
const withVar = (ui: ReactElement, value: string) => <div style={{ '--ai-table-stripe-bg': value } as CSSProperties}>{ui}</div>;

/** How the table gets its level. */
type Setup = 'border theme + surface region' | 'surface theme (no region)' | 'surface theme + region';
const SETUPS: Setup[] = ['border theme + surface region', 'surface theme (no region)', 'surface theme + region'];

function mountAt(ui: ReactElement, depth: number, setup: Setup, themeInit?: object): HTMLElement {
  const inner = nestCards(depth, subject(ui));
  const sep = setup.startsWith('border') ? 'border' : 'surface';
  const tree = setup === 'surface theme (no region)' ? inner : region(inner);
  const { container } = render(
    <ThemeProvider initialParameters={{ separation: sep } as never} {...(themeInit as object)}>{tree}</ThemeProvider>,
  );
  return subjectRoot(container);
}

/** Every violation of "stripe rows paint the toned level" for a table at level `L`. */
function tonedStripeFailures(root: HTMLElement, L: number): string[] {
  const f: string[] = [];
  const T = nextLevel(L as 1 | 2 | 3);
  const want = resolveFill(levelBackground(T), root); // the oracle: `--ai-color-surface-T`
  const rows = bodyRows(root).filter((r) => r.stripe);
  if (rows.length < 2) f.push(`only ${rows.length} stripe rows found: the check would be vacuous`);
  for (const { tr, index } of rows) {
    const label = `stripe row ${index}`;
    const fl = fillOf(tr);
    if (!fl || fl.flat !== want) f.push(`${label}: paints ${fl?.flat}, want ${want}`);
    if (tr.getAttribute('data-ai-domain') !== `surface-${T}`) f.push(`${label}: domain ${tr.getAttribute('data-ai-domain')}, want surface-${T}`);
    if ((tr.getAttribute('style') ?? '').includes('--ai-table-stripe-bg')) f.push(`${label}: still reads --ai-table-stripe-bg at a level`);
    for (const td of Array.from(tr.querySelectorAll<HTMLElement>('td')).filter(isSticky)) {
      const cf = fillOf(td);
      if (!cf || cf.overlay !== want) f.push(`${label} pinned cell: overlay ${cf?.overlay}, want ${want}`);
      if ((td.getAttribute('style') ?? '').includes('--ai-table-stripe-bg')) f.push(`${label} pinned cell: still reads --ai-table-stripe-bg at a level`);
    }
  }
  return f;
}

/** Every violation of "stripe rows are off": transparent and no domain. */
function offStripeFailures(root: HTMLElement): string[] {
  const f: string[] = [];
  const rows = bodyRows(root).filter((r) => r.stripe);
  if (rows.length < 2) f.push(`only ${rows.length} stripe-position rows found: the check would be vacuous`);
  for (const { tr, index } of rows) {
    const fl = fillOf(tr);
    if (fl && fl.flat !== 'transparent') f.push(`row ${index}: paints ${fl.flat}, want transparent`);
    if (tr.hasAttribute('data-ai-domain')) f.push(`row ${index}: carries domain ${tr.getAttribute('data-ai-domain')}`);
  }
  return f;
}

const run = (check: (d: number, setup: Setup) => string[], setups: Setup[], depths: readonly number[] = DEPTHS) => {
  const failures: string[] = [];
  for (const setup of setups) {
    for (const d of depths) {
      for (const m of check(d, setup)) failures.push(`${setup}, depth ${d} (L = ${levelAt(d)}): ${m}`);
      cleanup();
      document.documentElement.removeAttribute('style');
    }
  }
  expect(failures, failures.slice(0, 12).join('\n')).toEqual([]);
};

describe('T70 (#1295): a table with a level paints its stripes from the level, in a border-mode theme region and in surface mode', () => {
  it.each(cases)('%s: striped stripe rows paint levelBackground(nextLevel(L)) with that domain, at levels 1, 2, 3 and the cap', (_n, cfg) => {
    run((d, setup) => tonedStripeFailures(mountAt(cfg.ui(), d, setup), levelAt(d)), SETUPS);
  });

  it('the cap: at L = 3 the stripe rows paint surface-3 and carry surface-3 (nextLevel never exceeds 3)', () => {
    const root = mountAt(CONFIGS[0].ui(), 2, 'border theme + surface region');
    expect(nextLevel(3)).toBe(3);
    const rows = bodyRows(root).filter((r) => r.stripe);
    expect(rows.length).toBeGreaterThanOrEqual(2);
    for (const { tr } of rows) {
      expect(fillOf(tr)?.flat).toBe('--ai-color-surface-3');
      expect(tr.getAttribute('data-ai-domain')).toBe('surface-3');
    }
  });

  it.each(cases)('%s: overrides striped true paints the level in a border-mode theme region (the instance-root variable overrides writes cannot defeat it)', (_n, cfg) => {
    run((d, setup) => tonedStripeFailures(mountAt(cfg.ui({ overrides: { stripes: setTo({ on: true }) } }), d, setup), levelAt(d)), SETUPS);
  });

  it.each(cases)('%s: a consumer --ai-table-stripe-bg on a wrapper is ignored at a level (T70 changed)', (_n, cfg) => {
    run((d, setup) => tonedStripeFailures(mountAt(withVar(cfg.ui(), 'rgb(10, 20, 30)'), d, setup), levelAt(d)), SETUPS, [0, 3]);
  });

  it.each(cases)('%s: a consumer variable plus overrides striped true is still ignored at a level', (_n, cfg) => {
    run((d, setup) => tonedStripeFailures(mountAt(withVar(cfg.ui({ overrides: { stripes: setTo({ on: true }) } }), 'rgb(10, 20, 30)'), d, setup), levelAt(d)), SETUPS, [0, 3]);
  });
});

describe('T70 (#1295): striped true under a theme with striped false, in surface mode', () => {
  it.each(cases)('%s: overrides striped true paints the toned level, not transparent', (_n, cfg) => {
    run(
      (d, setup) => tonedStripeFailures(mountAt(cfg.ui({ overrides: { stripes: setTo({ on: true }) } }), d, setup, { initialSliceStates: { table: { stripes: setTo({ on: false }) } } }), levelAt(d)),
      ['surface theme (no region)', 'surface theme + region'],
    );
  });

  it.each(cases)('%s: and without the override the theme striped false still gives no stripes', (_n, cfg) => {
    run((d, setup) => offStripeFailures(mountAt(cfg.ui(), d, setup, { initialSliceStates: { table: { stripes: setTo({ on: false }) } } })), SETUPS, [0, 1, 2]);
  });
});

describe('T70 (#1295): striped false gives transparent and no domain at a level (M c)', () => {
  it.each(cases)('%s: overrides striped false, in every way of having a level', (_n, cfg) => {
    run((d, setup) => offStripeFailures(mountAt(cfg.ui({ overrides: { stripes: setTo({ on: false }) } }), d, setup)), SETUPS, [0, 1, 2]);
  });

  it.each(cases)('%s: overrides striped false beats a consumer variable at a level', (_n, cfg) => {
    run((d, setup) => offStripeFailures(mountAt(withVar(cfg.ui({ overrides: { stripes: setTo({ on: false }) } }), 'rgb(10, 20, 30)'), d, setup)), SETUPS, [0, 3]);
  });
});

describe('T70 (#1295): border mode with no level is unchanged (M b)', () => {
  const ways: Array<[string, (ui: ReactElement) => ReactElement]> = [
    ['no provider', (ui) => ui],
    ['ThemeProvider at the default', (ui) => <ThemeProvider>{ui}</ThemeProvider>],
    ['ThemeProvider border', (ui) => <ThemeProvider initialParameters={{ separation: 'border' } as never}>{ui}</ThemeProvider>],
    ['SurfaceProvider border', (ui) => region(ui, 'border')],
    ['ThemeProvider border + SurfaceProvider border', (ui) => <ThemeProvider initialParameters={{ separation: 'border' } as never}>{region(ui, 'border')}</ThemeProvider>],
  ];
  // #1308 step 7, batch 9c: literal colour fallbacks are stripped from what is read
  const READS = 'background-color: var(--ai-table-stripe-bg, var(--ai-color-surface-container))';

  it.each(cases)('%s: stripe rows still read the variable with the container-tone fallback and carry no domain', (_n, cfg) => {
    const failures: string[] = [];
    for (const [name, wrap] of ways) {
      for (const overrides of [undefined, { stripes: setTo({ on: true }) }] as const) {
        const { container } = render(wrap(subject(cfg.ui(overrides ? { overrides } : undefined))));
        const root = subjectRoot(container);
        const rows = bodyRows(root).filter((r) => r.stripe);
        if (rows.length < 2) failures.push(`${name}: vacuous, ${rows.length} stripe rows`);
        for (const { tr, index } of rows) {
          if (!stripColorFallbacks(tr.getAttribute('style') ?? '').includes(READS)) failures.push(`${name}${overrides ? ' + overrides striped' : ''}: row ${index} style lost "${READS}": ${tr.getAttribute('style')}`);
          if (tr.hasAttribute('data-ai-domain')) failures.push(`${name}: row ${index} carries a domain`);
        }
        cleanup();
        document.documentElement.removeAttribute('style');
      }
    }
    expect(failures, failures.slice(0, 8).join('\n')).toEqual([]);
  });

  it.each(cases)('%s: a consumer --ai-table-stripe-bg on a wrapper still wins with no level', (_n, cfg) => {
    const custom = 'rgb(10, 20, 30)';
    const failures: string[] = [];
    for (const [name, wrap] of ways) {
      const { container } = render(wrap(subject(withVar(cfg.ui(), custom))));
      const root = subjectRoot(container);
      for (const { tr, index } of bodyRows(root).filter((r) => r.stripe)) {
        const fl = fillOf(tr);
        if (!fl || fl.flat !== custom) failures.push(`${name}: row ${index} paints ${fl?.flat}, want ${custom}`);
      }
      cleanup();
      document.documentElement.removeAttribute('style');
    }
    expect(failures, failures.slice(0, 8).join('\n')).toEqual([]);
  });
});
