import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { createArrayDataSource } from '../components/DataTable/dataSource';
import { filterRows, sortRows } from '../components/DataTable/tableQuery';
import type { Column, SortDescriptor } from '../components/DataTable/DataTable';

// LAWS.md C30 (issue #1141): the table query operations commute.
//  (1) sortRows(filterRows(rows, q)) == filterRows(sortRows(rows), q), as sequences of row identities;
//  (2) the pages from getRows concatenate to the sorted-filtered list, no gap or duplicate, any page size >= 1;
//  (3) totalCount == |filtered|;
//  (4) exportRows(query) is the whole sorted-filtered list, i.e. the projection of the same rows the pages show.
// Source: a commuting square of order-preserving maps (a stable sort and an order-preserving
// filter). Oracle: reference filter + reference stable sort written below from the definition
// (decorate with the original index, break ties by it); it never calls sortRows or
// compareValues. Reference semantics: filter = case-insensitive substring of the quick-filter
// text against string column `s` (fields: ['s'] restricts matching to it); sort = per-key
// comparison where null, undefined and NaN are "absent" and sort last in both directions,
// numbers compare numerically, strings compare case-insensitively (ASCII only here), keys in
// priority order, remaining ties keep input order. Seed 20261204.

const SEED = 20261204;
fc.configureGlobal({ seed: SEED, numRuns: 300 });

type Row = { id: number; n: number | null | undefined; t: string; s: string };
const columns: Column<Row>[] = [
  { key: 'n', title: 'N', sortable: true },
  { key: 't', title: 'T', sortable: true },
  { key: 's', title: 'S', sortable: true },
];

const rowsArb = fc
  .array(
    fc.record({
      n: fc.oneof(
        fc.integer({ min: -2, max: 2 }),
        fc.constant(null),
        fc.constant(undefined),
        fc.constant(NaN)
      ),
      t: fc.constantFrom('a', 'A', 'b', 'B', 'ab'),
      s: fc.constantFrom('a', 'A', 'b', 'ab', 'Ba', 'c', 'abc'),
    }),
    { maxLength: 40 }
  )
  .map(rs => rs.map((r, id) => ({ id, ...r }) as Row));

const sortByArb: fc.Arbitrary<SortDescriptor[]> = fc.array(
  fc.record({ key: fc.constantFrom('n', 't'), direction: fc.constantFrom('asc' as const, 'desc' as const) }),
  { maxLength: 2 }
);
const queryArb = fc.constantFrom('', '  ', 'a', 'b', 'ab', 'A', 'BA', 'z', ' a ');

const absent = (v: unknown) => v === null || v === undefined || (typeof v === 'number' && Number.isNaN(v));

function refFilter(rows: Row[], q: string): Row[] {
  const text = q.trim().toLowerCase();
  return rows.filter(r => r.s.toLowerCase().includes(text));
}

function refCompare(a: unknown, b: unknown, dir: 'asc' | 'desc'): number {
  if (absent(a) || absent(b)) return absent(a) === absent(b) ? 0 : absent(a) ? 1 : -1;
  let c: number;
  if (typeof a === 'number' && typeof b === 'number') c = a - b;
  else {
    const x = String(a).toLowerCase();
    const y = String(b).toLowerCase();
    c = x < y ? -1 : x > y ? 1 : 0;
  }
  return dir === 'asc' ? c : -c;
}

function refSort(rows: Row[], sortBy: SortDescriptor[]): Row[] {
  return rows
    .map((row, i) => ({ row, i }))
    .sort((p, q) => {
      for (const { key, direction } of sortBy) {
        const c = refCompare((p.row as any)[key], (q.row as any)[key], direction);
        if (c !== 0) return c;
      }
      return p.i - q.i;
    })
    .map(x => x.row);
}

const ids = (rs: Row[]) => rs.map(r => r.id);
const fields = ['s'];

describe('LAWS.md C30: filter, sort and paging commute', () => {
  it('(1) sort-then-filter and filter-then-sort give the same row sequence (by identity), matching the reference', async () => {
    await fc.assert(
      fc.property(rowsArb, sortByArb, queryArb, (rows, sortBy, q) => {
        const a = sortRows(filterRows(rows, columns, fields, q), columns, sortBy);
        const b = filterRows(sortRows(rows, columns, sortBy), columns, fields, q);
        expect(ids(a)).toEqual(ids(b));
        a.forEach((row, i) => expect(row).toBe(b[i]));
        expect(ids(a)).toEqual(ids(refSort(refFilter(rows, q), sortBy)));
      })
    );
  });

  it('(2)+(3) pages concatenate to the sorted-filtered list, and totalCount is the filtered length', async () => {
    await fc.assert(
      fc.property(rowsArb, sortByArb, queryArb, fc.integer({ min: 1, max: 15 }), (rows, sortBy, quickFilter, size) => {
        const expected = refSort(refFilter(rows, quickFilter), sortBy);
        const source = createArrayDataSource(rows, { columns, quickFilterFields: fields });
        const signal = new AbortController().signal;
        const got: Row[] = [];
        const pages = Math.ceil(expected.length / size) + 1; // plus one past-the-end page
        for (let k = 0; k < pages; k++) {
          const res = source.getRows({ start: k * size, count: size, sortBy, quickFilter, signal });
          expect(res.totalCount).toBe(expected.length);
          expect(res.rows.length).toBeLessThanOrEqual(size);
          got.push(...res.rows);
        }
        expect(ids(got)).toEqual(ids(expected));
        expect(new Set(ids(got)).size).toBe(got.length);
        got.forEach((row, i) => expect(row).toBe(expected[i]));
      })
    );
  });

  it('(4) exportRows is the projection of the same rows the pages show (and getAllKeys follows that order)', async () => {
    await fc.assert(
      fc.property(rowsArb, sortByArb, queryArb, fc.integer({ min: 1, max: 15 }), (rows, sortBy, quickFilter, size) => {
        const expected = refSort(refFilter(rows, quickFilter), sortBy);
        const source = createArrayDataSource(rows, { columns, quickFilterFields: fields, rowKey: r => String(r.id) });
        const signal = new AbortController().signal;
        const exported = source.exportRows({ sortBy, quickFilter, signal });
        expect(ids(exported)).toEqual(ids(expected));
        exported.forEach((row, i) => expect(row).toBe(expected[i]));
        expect(source.getAllKeys({ sortBy, quickFilter, signal })).toEqual(ids(expected).map(String));
        // every page equals the matching slice of the export
        for (let start = 0; start < expected.length; start += size) {
          const page = source.getRows({ start, count: size, sortBy, quickFilter, signal }).rows;
          expect(ids(page)).toEqual(ids(exported.slice(start, start + size)));
        }
      })
    );
  });
});
