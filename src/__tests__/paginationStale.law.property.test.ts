import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { renderHook, act } from '@testing-library/react';
import { usePagination } from '../components/shared/usePagination';

// LAWS.md C07 stale-page law (issue #1129): "shrink-then-grow doesn't restore a
// stale page", for the initial page too, not only pages reached via goToPage.
//
// Oracle, written here from the law and the arbiter ruling on issue #1129 (not
// from the implementation): the page the user last effectively had is the one
// displayed. A request that was clamped is forgotten; the clamp leaves no latent
// target that revives later. So, with totalPages_k the total pages after the
// k-th change of totalItems, and e_0 = floor-then-clamp(request, totalPages_0):
//     e_k = min(e_{k-1}, totalPages_k)
// i.e. shrinking can only lower the page, growing never raises it.
// totalPages = max(1, ceil(N / size)) (ceiling-division definition).
//
// Integers only (floor-then-clamp of fractions is the separate #1127 law).
// A controlled `page` is owned by the parent and is explicitly out of scope: the
// parent may legitimately ask for page 2 again, and the hook must follow it.
//
// Fixed seed, set globally as in paginationInteger.law.property.test.ts.

const SEED = 20261204;
fc.configureGlobal({ seed: SEED, numRuns: 300 });

const refTotalPages = (n: number, size: number) => Math.max(1, Math.ceil(n / size));
const clamp = (x: number, tp: number) => Math.min(tp, Math.max(1, x));

const sizeArb = fc.integer({ min: 1, max: 20 });
const totalsArb = fc.array(fc.integer({ min: 0, max: 200 }), { minLength: 1, maxLength: 6 });
const pageReqArb = fc.integer({ min: -3, max: 60 });

describe('usePagination stale-page law (LAWS.md C07, #1129)', () => {
  it('the issue example: defaultPage 2, totalItems 0 shows 1, and stays 1 after growing to 2 items', () => {
    const { result, rerender } = renderHook(
      (p: { totalItems: number }) => usePagination({ totalItems: p.totalItems, pageSize: 1, defaultPage: 2 }),
      { initialProps: { totalItems: 0 } },
    );
    expect(result.current.currentPage).toBe(1);
    rerender({ totalItems: 2 });
    expect(result.current.totalPages).toBe(2);
    expect(result.current.currentPage).toBe(1);
  });

  it('uncontrolled defaultPage: across any sequence of totals, page follows e_k = min(e_{k-1}, totalPages_k)', async () => {
    await fc.assert(
      fc.property(sizeArb, pageReqArb, totalsArb, (size, dp, totals) => {
        const { result, rerender, unmount } = renderHook(
          (p: { totalItems: number }) => usePagination({ totalItems: p.totalItems, pageSize: size, defaultPage: dp }),
          { initialProps: { totalItems: totals[0] } },
        );
        let e = clamp(dp, refTotalPages(totals[0], size));
        let ok = result.current.currentPage === e;
        for (const n of totals.slice(1)) {
          rerender({ totalItems: n });
          e = Math.min(e, refTotalPages(n, size));
          ok = ok && result.current.currentPage === e;
        }
        unmount();
        return ok;
      }),
    );
  });

  it('a defaultPage clamped at mount does not revive when totalItems grows', async () => {
    await fc.assert(
      fc.property(
        sizeArb,
        fc.integer({ min: 0, max: 100 }),
        fc.integer({ min: 1, max: 40 }),
        fc.integer({ min: 0, max: 400 }),
        (size, smallN, extra, bigN) => {
          const smallTp = refTotalPages(smallN, size);
          const dp = smallTp + extra; // strictly beyond the mount-time page count
          const { result, rerender, unmount } = renderHook(
            (p: { totalItems: number }) => usePagination({ totalItems: p.totalItems, pageSize: size, defaultPage: dp }),
            { initialProps: { totalItems: smallN } },
          );
          const mounted = result.current.currentPage; // = smallTp by the clamp law
          rerender({ totalItems: smallN + bigN });
          const grown = result.current.currentPage;
          unmount();
          return mounted === smallTp && grown === smallTp;
        },
      ),
    );
  });

  it('goToPage then shrink then grow: stays at the effective (clamped) page', async () => {
    await fc.assert(
      fc.property(sizeArb, pageReqArb, totalsArb, (size, req, totals) => {
        const { result, rerender, unmount } = renderHook(
          (p: { totalItems: number }) => usePagination({ totalItems: p.totalItems, pageSize: size }),
          { initialProps: { totalItems: totals[0] } },
        );
        act(() => result.current.goToPage(req));
        let e = clamp(req, refTotalPages(totals[0], size));
        let ok = result.current.currentPage === e;
        for (const n of totals.slice(1)) {
          rerender({ totalItems: n });
          e = Math.min(e, refTotalPages(n, size));
          ok = ok && result.current.currentPage === e;
        }
        unmount();
        return ok;
      }),
    );
  });

  it('a goToPage after a shrink is a fresh choice and is honored after later growth', () => {
    // big (page 5 of 5) -> shrink to 1 page -> user picks page 1 -> grow: still 1;
    // then user picks 4 explicitly: shows 4.
    const { result, rerender } = renderHook(
      (p: { totalItems: number }) => usePagination({ totalItems: p.totalItems, pageSize: 1 }),
      { initialProps: { totalItems: 5 } },
    );
    act(() => result.current.goToPage(5));
    expect(result.current.currentPage).toBe(5);
    rerender({ totalItems: 1 });
    expect(result.current.currentPage).toBe(1);
    rerender({ totalItems: 5 });
    expect(result.current.currentPage).toBe(1);
    act(() => result.current.goToPage(4));
    expect(result.current.currentPage).toBe(4);
  });

  it('out of scope: a controlled `page` is owned by the parent, so it is shown as given whenever in range', () => {
    // The parent asks for 2 while the total is too small (clamped to 1), then the
    // total grows. The parent never stopped asking for 2, so 2 is correct here;
    // this is deliberately NOT the stale-page law, which covers uncontrolled state.
    const { result, rerender } = renderHook(
      (p: { totalItems: number }) => usePagination({ totalItems: p.totalItems, pageSize: 1, page: 2 }),
      { initialProps: { totalItems: 0 } },
    );
    expect(result.current.currentPage).toBe(1);
    rerender({ totalItems: 2 });
    expect(result.current.currentPage).toBe(2);
  });
});
