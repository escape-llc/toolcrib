import { describe, it } from 'vitest';
import * as fc from 'fast-check';
import { renderHook, act } from '@testing-library/react';
import { usePagination } from '../components/shared/usePagination';

// LAWS.md C07 (issue #1084): `usePagination`.
//
// Oracle, written in this file: the definition of a page count and clamping to
// an interval.
//  - totalPages = max(1, ceil(N / size))  (the ceiling-division definition of
//    "how many pages of `size` hold N items", with a floor of one page).
//  - clamp(x, lo, hi) = min(hi, max(lo, x)): the current page lies in
//    [1, totalPages] for every requested page, including 0, negatives,
//    non-integers, NaN and +-Infinity. For an integer request the result is
//    exactly clamp(request); for a non-integer request only the range bound is
//    asserted (the law does not say whether the result must be an integer).
//  - goToPage is idempotent: repeating the same request changes nothing.
//  - Shrink then grow: after a shrink clamps the page down, growing the total
//    again keeps the clamped page; the earlier, larger page is not restored.
//
// fast-check numeric arbitraries are edge-biased, so each generator mixes a
// uniform arbitrary (weight 4) with edge values (weight 1). Fixed seed.

const SEED = 20261204;
const RUNS = 300;

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const refTotalPages = (n: number, size: number) => Math.max(1, Math.ceil(n / size));

const itemsArb = fc.oneof(
  { arbitrary: fc.integer({ min: 0, max: 5000 }), weight: 4 },
  { arbitrary: fc.constantFrom(0, 1, 2, 9, 10, 11, 99, 100, 101), weight: 1 },
);
const sizeArb = fc.oneof(
  { arbitrary: fc.integer({ min: 1, max: 200 }), weight: 4 },
  { arbitrary: fc.constantFrom(1, 2, 5, 10, 25, 50, 100), weight: 1 },
);
// Any number a caller might hand to goToPage.
const requestArb = fc.oneof(
  { arbitrary: fc.integer({ min: -100, max: 6000 }), weight: 4 },
  { arbitrary: fc.double({ min: -100, max: 6000, noNaN: true, noDefaultInfinity: true }), weight: 2 },
  { arbitrary: fc.constantFrom(0, -0, -1, 1, NaN, Infinity, -Infinity, 0.5, 1.5, -0.5, Number.MAX_SAFE_INTEGER, -Number.MAX_SAFE_INTEGER, 1e308, -1e308), weight: 1 },
);

const isInteger = (x: number) => Number.isInteger(x);

function mount(totalItems: number, pageSize: number, defaultPage?: number) {
  return renderHook((p: { totalItems: number; pageSize: number }) => usePagination({ ...p, defaultPage }), {
    initialProps: { totalItems, pageSize },
  });
}

describe('usePagination laws (LAWS.md C07)', () => {
  it('totalPages = max(1, ceil(N/size)) and the initial page is in range for any defaultPage', async () => {
    await fc.assert(
      fc.property(itemsArb, sizeArb, requestArb, (n, size, dp) => {
        const { result, unmount } = mount(n, size, dp);
        const tp = refTotalPages(n, size);
        const ok =
          result.current.totalPages === tp &&
          result.current.currentPage >= 1 &&
          result.current.currentPage <= tp;
        unmount();
        return ok;
      }),
      { seed: SEED, numRuns: RUNS },
    );
  });

  it('currentPage stays in [1, totalPages] after goToPage(any request); integers land on clamp(request)', async () => {
    await fc.assert(
      fc.property(itemsArb, sizeArb, fc.array(requestArb, { minLength: 1, maxLength: 4 }), (n, size, reqs) => {
        const { result, unmount } = mount(n, size);
        const tp = refTotalPages(n, size);
        let ok = true;
        for (const r of reqs) {
          act(() => result.current.goToPage(r));
          const cur = result.current.currentPage;
          ok = ok && cur >= 1 && cur <= tp && !Number.isNaN(cur);
          if (isInteger(r)) ok = ok && cur === clamp(r, 1, tp);
        }
        unmount();
        return ok;
      }),
      { seed: SEED, numRuns: RUNS },
    );
  });

  it('controlled: currentPage is in range for any `page` prop', async () => {
    await fc.assert(
      fc.property(itemsArb, sizeArb, requestArb, (n, size, page) => {
        const { result, unmount } = renderHook(() => usePagination({ totalItems: n, pageSize: size, page }));
        const tp = refTotalPages(n, size);
        const cur = result.current.currentPage;
        const ok = cur >= 1 && cur <= tp && (!isInteger(page) || cur === clamp(page, 1, tp));
        unmount();
        return ok;
      }),
      { seed: SEED, numRuns: RUNS },
    );
  });

  it('goToPage is idempotent', async () => {
    await fc.assert(
      fc.property(itemsArb, sizeArb, requestArb, (n, size, r) => {
        const { result, unmount } = mount(n, size);
        act(() => result.current.goToPage(r));
        const once = result.current.currentPage;
        act(() => result.current.goToPage(r));
        const twice = result.current.currentPage;
        // re-requesting the page it already shows is also a no-op
        act(() => result.current.goToPage(once));
        const again = result.current.currentPage;
        unmount();
        return Object.is(once, twice) && Object.is(once, again);
      }),
      { seed: SEED, numRuns: RUNS },
    );
  });

  it('shrinking then growing the total does not restore a stale page', async () => {
    await fc.assert(
      fc.property(
        fc.integer({ min: 2, max: 3000 }), // big total, in items
        sizeArb,
        fc.integer({ min: 0, max: 3000 }), // small total
        fc.double({ min: 0, max: 1, noNaN: true }), // where in [1, bigPages] to sit
        (bigN, size, smallN, frac) => {
          const bigTp = refTotalPages(bigN, size);
          const smallTp = refTotalPages(smallN, size);
          const start = 1 + Math.floor(frac * (bigTp - 1));
          const { result, rerender, unmount } = mount(bigN, size);
          act(() => result.current.goToPage(start));
          if (result.current.currentPage !== start) {
            unmount();
            return false; // the in-range request must land exactly
          }
          rerender({ totalItems: smallN, pageSize: size });
          const shrunk = clamp(start, 1, smallTp);
          const afterShrink = result.current.currentPage;
          rerender({ totalItems: bigN, pageSize: size });
          const afterGrow = result.current.currentPage;
          unmount();
          // shrink clamps; grow keeps the clamped page (never restores `start`)
          return afterShrink === shrunk && afterGrow === shrunk;
        },
      ),
      { seed: SEED, numRuns: RUNS },
    );
  });
});
