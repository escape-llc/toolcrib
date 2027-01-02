import { describe, it } from 'vitest';
import * as fc from 'fast-check';
import { renderHook, act } from '@testing-library/react';
import { usePagination } from '../components/shared/usePagination';

// LAWS.md C07 integer law (issue #1127): the current page is always an integer.
//
// Oracle, written in this file from the owner ruling and arbiter ruling on
// issue #1127 (not from the implementation):
//  - A page request x resolves to: NaN -> 1; otherwise clamp(floor(x), 1, totalPages).
//    So 1.5 -> 1, 2.999999 -> 2, 0.5 -> floor 0 -> clamp 1, totalPages + 0.5 ->
//    totalPages, +Infinity -> totalPages, -Infinity -> 1.
//  - The result is always Number.isInteger and inside [1, totalPages].
//  - An in-range integer is unchanged; an in-range fraction floors to the
//    integer below it.
//  - totalPages = max(1, ceil(N / size)) (ceiling-division definition).
// The ruling applies to every page source: controlled `page`, `defaultPage`,
// `goToPage`, and the sync after `totalItems` shrinks.
//
// Generators are edge-biased and include fractions, negatives, NaN, +-Infinity
// and values beyond totalPages. Fixed seed, set globally as in
// pagination.law.property.test.ts.

const SEED = 20261204;
const RUNS = 300;
fc.configureGlobal({ seed: SEED, numRuns: RUNS });

const refTotalPages = (n: number, size: number) => Math.max(1, Math.ceil(n / size));
const refResolve = (x: number, tp: number) =>
  Number.isNaN(x) ? 1 : Math.min(tp, Math.max(1, Math.floor(x)));
const wellFormed = (cur: number, tp: number) => Number.isInteger(cur) && cur >= 1 && cur <= tp;

const itemsArb = fc.oneof(
  { arbitrary: fc.integer({ min: 0, max: 5000 }), weight: 4 },
  { arbitrary: fc.constantFrom(0, 1, 2, 9, 10, 11, 99, 100, 101), weight: 1 },
);
const sizeArb = fc.oneof(
  { arbitrary: fc.integer({ min: 1, max: 200 }), weight: 4 },
  { arbitrary: fc.constantFrom(1, 2, 5, 10, 25, 50, 100), weight: 1 },
);
// Any number a caller might hand over, fractions strongly represented.
const requestArb = fc.oneof(
  { arbitrary: fc.integer({ min: -100, max: 6000 }), weight: 2 },
  { arbitrary: fc.double({ min: -100, max: 6000, noNaN: true, noDefaultInfinity: true }), weight: 4 },
  {
    arbitrary: fc.constantFrom(
      0, -0, -1, 1, NaN, Infinity, -Infinity, 0.5, 1.5, 2.999999, -0.5, 0.999999,
      Number.MAX_SAFE_INTEGER, -Number.MAX_SAFE_INTEGER, 1e308, -1e308, 5e-324, -5e-324,
    ),
    weight: 2,
  },
);
// Pure fractions strictly between two integers, with an integer part we pick.
const fractionOf = (base: number, frac: number) => base + frac;
const fracArb = fc.double({ min: 0.000001, max: 0.999999, noNaN: true });

describe('usePagination integer law (LAWS.md C07, #1127)', () => {
  it('controlled `page`: currentPage is an integer in [1, totalPages] and equals floor-then-clamp', async () => {
    await fc.assert(
      fc.property(itemsArb, sizeArb, requestArb, (n, size, page) => {
        const { result, unmount } = renderHook(() => usePagination({ totalItems: n, pageSize: size, page }));
        const tp = refTotalPages(n, size);
        const cur = result.current.currentPage;
        unmount();
        return wellFormed(cur, tp) && cur === refResolve(page, tp);
      }),
    );
  });

  it('defaultPage: initial currentPage is an integer in [1, totalPages] and equals floor-then-clamp', async () => {
    await fc.assert(
      fc.property(itemsArb, sizeArb, requestArb, (n, size, dp) => {
        const { result, unmount } = renderHook(() =>
          usePagination({ totalItems: n, pageSize: size, defaultPage: dp }),
        );
        const tp = refTotalPages(n, size);
        const cur = result.current.currentPage;
        unmount();
        return wellFormed(cur, tp) && cur === refResolve(dp, tp);
      }),
    );
  });

  it('goToPage: currentPage is an integer in [1, totalPages] and equals floor-then-clamp after every request', async () => {
    await fc.assert(
      fc.property(itemsArb, sizeArb, fc.array(requestArb, { minLength: 1, maxLength: 4 }), (n, size, reqs) => {
        const { result, unmount } = renderHook(() => usePagination({ totalItems: n, pageSize: size }));
        const tp = refTotalPages(n, size);
        let ok = true;
        for (const r of reqs) {
          act(() => result.current.goToPage(r));
          const cur = result.current.currentPage;
          ok = ok && wellFormed(cur, tp) && cur === refResolve(r, tp);
        }
        unmount();
        return ok;
      }),
    );
  });

  it('an in-range fraction floors to the integer below, via every source', async () => {
    await fc.assert(
      fc.property(itemsArb, sizeArb, fc.double({ min: 0, max: 1, noNaN: true }), fracArb, (n, size, pos, frac) => {
        const tp = refTotalPages(n, size);
        const base = 1 + Math.floor(pos * (tp - 1)); // integer in [1, tp]
        if (base >= tp) return true; // base + frac would be out of range
        const x = fractionOf(base, frac);
        if (!(x > base && x < base + 1)) return true; // float rounding collapsed it
        const controlled = renderHook(() => usePagination({ totalItems: n, pageSize: size, page: x }));
        const dflt = renderHook(() => usePagination({ totalItems: n, pageSize: size, defaultPage: x }));
        const go = renderHook(() => usePagination({ totalItems: n, pageSize: size }));
        act(() => go.result.current.goToPage(x));
        const got = [controlled.result.current.currentPage, dflt.result.current.currentPage, go.result.current.currentPage];
        controlled.unmount();
        dflt.unmount();
        go.unmount();
        return got.every((c) => c === base);
      }),
    );
  });

  it('an in-range integer is unchanged, via every source', async () => {
    await fc.assert(
      fc.property(itemsArb, sizeArb, fc.double({ min: 0, max: 1, noNaN: true }), (n, size, pos) => {
        const tp = refTotalPages(n, size);
        const x = 1 + Math.floor(pos * (tp - 1));
        const controlled = renderHook(() => usePagination({ totalItems: n, pageSize: size, page: x }));
        const dflt = renderHook(() => usePagination({ totalItems: n, pageSize: size, defaultPage: x }));
        const go = renderHook(() => usePagination({ totalItems: n, pageSize: size }));
        act(() => go.result.current.goToPage(x));
        const got = [controlled.result.current.currentPage, dflt.result.current.currentPage, go.result.current.currentPage];
        controlled.unmount();
        dflt.unmount();
        go.unmount();
        return got.every((c) => c === x);
      }),
    );
  });

  it('out-of-range fractions: floor then clamp (0.5 -> 1, totalPages + 0.5 -> totalPages, Infinity -> totalPages, NaN -> 1)', async () => {
    await fc.assert(
      fc.property(itemsArb, sizeArb, (n, size) => {
        const tp = refTotalPages(n, size);
        const cases: Array<[number, number]> = [
          [0.5, 1],
          [-0.5, 1],
          [tp + 0.5, tp],
          [tp + 0.999999, tp],
          [Infinity, tp],
          [-Infinity, 1],
          [NaN, 1],
        ];
        let ok = true;
        for (const [x, want] of cases) {
          const c = renderHook(() => usePagination({ totalItems: n, pageSize: size, page: x }));
          const d = renderHook(() => usePagination({ totalItems: n, pageSize: size, defaultPage: x }));
          const g = renderHook(() => usePagination({ totalItems: n, pageSize: size }));
          act(() => g.result.current.goToPage(x));
          ok =
            ok &&
            c.result.current.currentPage === want &&
            d.result.current.currentPage === want &&
            g.result.current.currentPage === want;
          c.unmount();
          d.unmount();
          g.unmount();
        }
        return ok;
      }),
    );
  });

  it('shrink-sync: after totalItems drops, an uncontrolled page that started from any request is an integer in range', async () => {
    await fc.assert(
      fc.property(itemsArb, sizeArb, itemsArb, requestArb, (bigN, size, smallN, dp) => {
        const { result, rerender, unmount } = renderHook(
          (p: { totalItems: number }) => usePagination({ totalItems: p.totalItems, pageSize: size, defaultPage: dp }),
          { initialProps: { totalItems: bigN } },
        );
        const bigTp = refTotalPages(bigN, size);
        const smallTp = refTotalPages(smallN, size);
        const initial = result.current.currentPage;
        rerender({ totalItems: smallN });
        const afterShrink = result.current.currentPage;
        rerender({ totalItems: bigN });
        const afterGrow = result.current.currentPage;
        unmount();
        return (
          // Only the integer law is asserted after a shrink/grow. Whether a
          // clamped defaultPage stays clamped when the total grows again is the
          // separate shrink-then-grow law, deliberately not encoded here.
          wellFormed(initial, bigTp) &&
          initial === refResolve(dp, bigTp) &&
          wellFormed(afterShrink, smallTp) &&
          wellFormed(afterGrow, bigTp)
        );
      }),
    );
  });

  it('shrink-sync after a fractional goToPage keeps the page an integer', async () => {
    await fc.assert(
      fc.property(itemsArb, sizeArb, itemsArb, requestArb, (bigN, size, smallN, r) => {
        const { result, rerender, unmount } = renderHook(
          (p: { totalItems: number }) => usePagination({ totalItems: p.totalItems, pageSize: size }),
          { initialProps: { totalItems: bigN } },
        );
        const bigTp = refTotalPages(bigN, size);
        const smallTp = refTotalPages(smallN, size);
        act(() => result.current.goToPage(r));
        const landed = refResolve(r, bigTp);
        rerender({ totalItems: smallN });
        const cur = result.current.currentPage;
        unmount();
        return wellFormed(cur, smallTp) && cur === Math.min(smallTp, landed);
      }),
    );
  });
});
