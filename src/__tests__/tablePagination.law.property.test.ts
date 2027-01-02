import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { createArrayDataSource } from '../components/DataTable/dataSource';
import type { Column } from '../components/DataTable/DataTable';

// LAWS.md C05 (issue #1083): for createArrayDataSource(rows).getRows(query),
//  - totalCount = |filtered rows|, independent of the requested page;
//  - pages [k*n, (k+1)*n) for k = 0.. concatenate to exactly the sorted +
//    filtered list: no row lost, none repeated.
// Oracle: partition of an ordered set. The expected list is computed here by a
// reference filter + stable sort (not by calling compareValues or sortRows):
// filter = case-insensitive substring of the quick-filter text against the
// string column `s` (quickFilterFields restricts matching to it, so number
// stringification never enters); sort = number column ascending/descending with
// absent (null) last in both directions, ties by input order.
// The same source object is reused across every page of a run, so the
// documented sort/filter cache is exercised too.

const SEED = 20261204;

type Row = { id: number; n: number | null; s: string };
const columns: Column<Row>[] = [
  { key: 'n', title: 'N', sortable: true },
  { key: 's', title: 'S', sortable: true },
];

const rowsArb = fc
  .array(
    fc.record({
      n: fc.oneof(fc.integer({ min: -2, max: 2 }), fc.constant(null)), // few values: many equal keys
      s: fc.constantFrom('a', 'A', 'b', 'ab', 'Ba', 'c'),
    }),
    { maxLength: 40 }
  )
  .map(rs => rs.map((r, id) => ({ id, ...r }) as Row));

const sortByArb = fc.oneof(
  fc.constant<{ key: string; direction: 'asc' | 'desc' }[]>([]),
  fc.constantFrom('asc' as const, 'desc' as const).map(direction => [{ key: 'n', direction }])
);

describe('LAWS.md C05: getRows pages partition the sorted, filtered list', () => {
  it('totalCount = |filtered|, and walking every page returns each row exactly once, in order', async () => {
    await fc.assert(
      fc.property(
        rowsArb,
        sortByArb,
        fc.constantFrom('', 'a', 'b', 'ab', 'A', 'z'),
        fc.integer({ min: 1, max: 12 }),
        (rows, sortBy, quickFilter, pageSize) => {
          // reference: filter, then stable sort (absent last either direction)
          const filtered = rows.filter(r => r.s.toLowerCase().includes(quickFilter.toLowerCase()));
          const dir = sortBy.length ? sortBy[0].direction : null;
          const expected = filtered
            .map((row, i) => ({ row, i }))
            .sort((p, q) => {
              if (dir) {
                const a = p.row.n;
                const b = q.row.n;
                if (a === null || b === null) {
                  if (a !== b) return a === null ? 1 : -1;
                } else if (a !== b) return dir === 'asc' ? a - b : b - a;
              }
              return p.i - q.i;
            })
            .map(x => x.row.id);

          const source = createArrayDataSource(rows, { columns, quickFilterFields: ['s'] });
          const signal = new AbortController().signal;
          const collected: number[] = [];
          const pages = Math.ceil(expected.length / pageSize) + 1; // one extra, past-the-end page
          for (let k = 0; k < pages; k++) {
            const res = source.getRows({ start: k * pageSize, count: pageSize, sortBy, quickFilter, signal });
            expect(res.totalCount).toBe(expected.length);
            expect(res.rows.length).toBeLessThanOrEqual(pageSize);
            collected.push(...res.rows.map(r => r.id));
          }
          expect(collected).toEqual(expected);
          expect(new Set(collected).size).toBe(collected.length);
        }
      ),
      { seed: SEED, numRuns: 300 }
    );
  });
});
