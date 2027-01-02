import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { compareValues, sortRows } from '../components/DataTable/tableQuery';
import type { Column } from '../components/DataTable/DataTable';

// LAWS.md C01, C02, C03 (issue #1082). Oracles, all written here from outside
// the code under test:
//  - C01 sortRows: ECMA-262 §23.1.3.30 (Array.prototype.sort is stable, and its
//    result is a permutation of the input). The expected order is computed by
//    a reference stable sort written in this file (decorate with input index,
//    order by the documented rules, break ties by index), not by compareValues.
//    Ordering rules come from the JSDoc: numbers numerically, other present
//    values as case-insensitive strings, null/undefined/NaN absent and last in
//    both directions. Row columns are homogeneous (a number column, a string
//    column) so the reference never has to rule on number-vs-string order.
//  - C02 compareValues: ECMA-262 SortCompare requires a consistent comparator:
//    sign anticommutative, reflexive, transitive. "Absent last in both
//    directions" is the JSDoc contract.
//  - C03: the dual order: for present values desc(a,b) = asc(b,a).
// Fixed seed; the strings are ASCII alphanumerics so a case-insensitive
// compare is unambiguous (no locale/accent questions).

const SEED = 20261204;
const RUNS = 400;

const sign = (x: number) => Math.sign(x) + 0; // + 0 turns -0 into 0
const isAbsent = (v: unknown) => v === null || v === undefined || (typeof v === 'number' && Number.isNaN(v));

const alnum = fc.stringMatching(/^[a-zA-Z0-9]{1,3}$/);
const presentValue = fc.oneof(
  fc.integer({ min: -5, max: 5 }),
  fc.double({ noNaN: true, noDefaultInfinity: true }),
  alnum
);
const anyValue = fc.oneof(presentValue, fc.constant(null), fc.constant(undefined), fc.constant(NaN));

describe('LAWS.md C02: compareValues is a consistent comparator', () => {
  const dirs = ['asc', 'desc'] as const;

  it('is reflexive: cmp(a, a) = 0 (including NaN, null, undefined)', async () => {
    await fc.assert(
      fc.property(anyValue, fc.constantFrom(...dirs), (a, d) => {
        expect(sign(compareValues(a, a, d))).toBe(0);
      }),
      { seed: SEED, numRuns: RUNS }
    );
  });

  it('is sign-anticommutative: sign(cmp(a,b)) = -sign(cmp(b,a))', async () => {
    await fc.assert(
      fc.property(anyValue, anyValue, fc.constantFrom(...dirs), (a, b, d) => {
        expect(sign(compareValues(a, b, d))).toBe(-sign(compareValues(b, a, d)) + 0);
      }),
      { seed: SEED, numRuns: RUNS * 4 }
    );
  });

  it('is transitive: cmp(a,b)<=0 and cmp(b,c)<=0 implies cmp(a,c)<=0', async () => {
    await fc.assert(
      fc.property(anyValue, anyValue, anyValue, fc.constantFrom(...dirs), (a, b, c, d) => {
        if (compareValues(a, b, d) <= 0 && compareValues(b, c, d) <= 0) {
          expect(compareValues(a, c, d)).toBeLessThanOrEqual(0);
        }
      }),
      { seed: SEED, numRuns: RUNS * 10 }
    );
  });

  it('puts an absent value (null, undefined, NaN) after any present value, in both directions', async () => {
    await fc.assert(
      fc.property(
        presentValue,
        fc.constantFrom<unknown>(null, undefined, NaN),
        fc.constantFrom(...dirs),
        (p, x, d) => {
          expect(isAbsent(x)).toBe(true);
          expect(sign(compareValues(p, x, d))).toBe(-1);
          expect(sign(compareValues(x, p, d))).toBe(1);
        }
      ),
      { seed: SEED, numRuns: RUNS }
    );
  });
});

describe('LAWS.md C03: desc is the dual of asc for present values', () => {
  it('sign(desc(a,b)) = sign(asc(b,a))', async () => {
    await fc.assert(
      fc.property(presentValue, presentValue, (a, b) => {
        expect(sign(compareValues(a, b, 'desc'))).toBe(sign(compareValues(b, a, 'asc')));
      }),
      { seed: SEED, numRuns: RUNS * 4 }
    );
  });
});

describe('LAWS.md C01: sortRows is a stable permutation that does not mutate its input', () => {
  type Row = { id: number; n: number | null | undefined; s: string | null | undefined };
  const columns: Column<Row>[] = [
    { key: 'n', title: 'N', sortable: true },
    { key: 's', title: 'S', sortable: true },
    // computed column: sorts through accessorFn, not record[key]
    { key: 'negN', title: 'NegN', sortable: true, accessorFn: (r: Row) => (r.n == null || Number.isNaN(r.n) ? r.n : -r.n) },
  ];
  const colKeys = columns.map(c => c.key as string);

  // Few distinct values so equal keys are common.
  // Only one kind of absent value (null) per column: the law says absent values
  // sort last, but does not say how two different absent kinds (null vs NaN)
  // order among themselves, so the reference must not assume it. Absent-vs-
  // absent is covered by C02's sign-anticommutative/transitive checks instead.
  const nVal = fc.oneof(fc.integer({ min: -2, max: 2 }), fc.constant(null));
  const sVal = fc.oneof(fc.constantFrom('a', 'A', 'b', 'B', 'ab', 'Ab', 'c1'), fc.constant(null));
  const rowsArb = fc
    .array(fc.record({ n: nVal, s: sVal }), { maxLength: 25 })
    .map(rs => rs.map((r, id) => ({ id, ...r }) as Row));
  const sortByArb = fc.array(
    fc.record({ key: fc.constantFrom(...colKeys), direction: fc.constantFrom('asc' as const, 'desc' as const) }),
    { maxLength: 3 }
  );

  const resolve = (r: Row, key: string): unknown => {
    if (key === 'negN') return r.n == null || Number.isNaN(r.n) ? r.n : -r.n;
    return (r as Record<string, unknown>)[key];
  };
  // Reference order for one key, written from the JSDoc rules.
  const refCmp = (a: unknown, b: unknown, dir: 'asc' | 'desc'): number => {
    const aa = isAbsent(a);
    const ba = isAbsent(b);
    if (aa || ba) return aa && ba ? 0 : aa ? 1 : -1; // absent last, both directions
    let c: number;
    if (typeof a === 'number' && typeof b === 'number') c = a - b;
    else {
      const x = String(a).toLowerCase();
      const y = String(b).toLowerCase();
      c = x < y ? -1 : x > y ? 1 : 0;
    }
    return dir === 'asc' ? c : -c;
  };
  const referenceSort = (rows: Row[], sortBy: { key: string; direction: 'asc' | 'desc' }[]): Row[] =>
    rows
      .map((row, i) => ({ row, i }))
      .sort((p, q) => {
        for (const { key, direction } of sortBy) {
          const c = refCmp(resolve(p.row, key), resolve(q.row, key), direction);
          if (c !== 0) return c;
        }
        return p.i - q.i; // stability: ties keep input order
      })
      .map(x => x.row);

  it('returns a permutation, in the reference stable order, leaving the input untouched', async () => {
    await fc.assert(
      fc.property(rowsArb, sortByArb, (rows, sortBy) => {
        const before = rows.slice();
        const out = sortRows(rows, columns, sortBy);
        // input not mutated (same elements, same order)
        expect(rows).toHaveLength(before.length);
        rows.forEach((r, i) => expect(r).toBe(before[i]));
        // permutation: same multiset of row identities
        expect(out).toHaveLength(rows.length);
        expect(out.map(r => r.id).sort((a, b) => a - b)).toEqual(rows.map(r => r.id).sort((a, b) => a - b));
        out.forEach(r => expect(rows).toContain(r));
        // order and stability, against the reference
        expect(out.map(r => r.id)).toEqual(referenceSort(rows, sortBy).map(r => r.id));
      }),
      { seed: SEED, numRuns: RUNS }
    );
  });
});
