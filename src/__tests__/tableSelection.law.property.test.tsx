/**
 * LAWS.md C10 (issue #1085): `useTableSelection`'s `handleRowSelectClick`
 * follows the conventional multi-select pointer model.
 *
 * Source outside the code: WAI-ARIA Authoring Practices, Listbox pattern,
 * multi-select conventions (Shift+click selects the contiguous range between
 * the anchor and the clicked option, inclusive of both ends; Ctrl/Cmd+click
 * toggles one option without changing others; a plain click selects only the
 * clicked option), plus the law text in LAWS.md C10. The expected sets below
 * are computed by a tiny reference model written from those statements.
 *
 * Interpretation of the law's wording (not of the code):
 *  - "range contains both ends and every row between, in display order" =
 *    the page rows with display index in [min(A,B), max(A,B)].
 *  - "within the current page, the range replaces the selection" = after the
 *    Shift-click, the selected rows ON THIS PAGE are exactly the range.
 *  - "keys on other pages are left untouched" = keys not on this page are
 *    identical before and after the Shift-click.
 *  - The anchor is established with Ctrl/Meta-click or a plain click (both
 *    are "acting on" the row). Whether a Shift-click MOVES the anchor is not
 *    stated by the law, so it is deliberately not asserted; the last test
 *    only logs where it sits.
 *
 * Generators: page sizes / row counts / anchor-target pairs (forward and
 * reverse), via fast-check with a fixed seed. Integers only.
 */
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { renderHook, act } from '@testing-library/react';
import { useTableSelection } from '../components/DataTable/useTableSelection';

const SEED = 20261204;
const NUM_RUNS = 150;

interface Rec { id: string }
type Mods = { shiftKey: boolean; ctrlKey: boolean; metaKey: boolean };
const PLAIN: Mods = { shiftKey: false, ctrlKey: false, metaKey: false };
const CTRL: Mods = { shiftKey: false, ctrlKey: true, metaKey: false };
const META: Mods = { shiftKey: false, ctrlKey: false, metaKey: true };
const SHIFT: Mods = { shiftKey: true, ctrlKey: false, metaKey: false };

interface Scenario {
  pageSize: number;
  pageIndex: number; // which page of a larger dataset is displayed
  a: number; // page-relative indices
  b: number;
  /** Which page rows are pre-selected (booleans per row). */
  preOnPage: boolean[];
  /** Number of selected keys that live on other pages. */
  offPageCount: number;
}

const scenario: fc.Arbitrary<Scenario> = fc
  .record({
    pageSize: fc.integer({ min: 1, max: 25 }),
    pageIndex: fc.integer({ min: 0, max: 3 }),
    offPageCount: fc.integer({ min: 0, max: 6 }),
  })
  .chain(({ pageSize, pageIndex, offPageCount }) =>
    fc.record({
      pageSize: fc.constant(pageSize),
      pageIndex: fc.constant(pageIndex),
      offPageCount: fc.constant(offPageCount),
      a: fc.integer({ min: 0, max: pageSize - 1 }),
      b: fc.integer({ min: 0, max: pageSize - 1 }),
      preOnPage: fc.array(fc.boolean(), { minLength: pageSize, maxLength: pageSize }),
    })
  );

function setup(s: Scenario, pre: Set<string> | null = null) {
  const offset = s.pageIndex * s.pageSize;
  const records: Rec[] = Array.from({ length: s.pageSize }, (_, i) => ({ id: `row-${offset + i}` }));
  const pageKeys = records.map(r => r.id);
  const offKeys = Array.from({ length: s.offPageCount }, (_, i) => `other-${i}`);
  const initial = pre ?? new Set<string>([...offKeys, ...pageKeys.filter((_, i) => s.preOnPage[i])]);
  const hook = renderHook(() =>
    useTableSelection<Rec>({
      selectable: true,
      selectionMode: 'multiple',
      defaultSelectedKeys: Array.from(initial),
      tableId: 'law-c10',
      rowKey: r => r.id,
      pageOffset: offset,
      currentPageRecords: records,
    })
  );
  const click = (i: number, mods: Mods) =>
    act(() => {
      hook.result.current.handleRowSelectClick(pageKeys[i], i, mods);
    });
  const selected = () => new Set(hook.result.current.selectedKeySet);
  return { hook, click, selected, pageKeys, offKeys, initial };
}

const sorted = (set: Set<string>) => Array.from(set).sort();

describe('C10 handleRowSelectClick (APG multi-select model)', () => {
  it('Shift range is symmetric in anchor/target, contains both ends and the rows between, replaces on-page selection, leaves other pages alone', async () => {
    await fc.assert(
      fc.property(scenario, s => {
        // Anchors are set by a Ctrl/Meta toggle, which keeps the other keys. To make the
        // toggle select the anchor (not deselect it), neither end may be pre-selected.
        const pre = { ...s, preOnPage: s.preOnPage.map((v, i) => (i === s.a || i === s.b ? false : v)) };
        const lo = Math.min(s.a, s.b);
        const hi = Math.max(s.a, s.b);

        const run = (anchor: number, target: number) => {
          const t = setup(pre);
          t.click(anchor, CTRL);
          t.click(target, SHIFT);
          const result = t.selected();
          t.hook.unmount();
          return { result, ...t };
        };
        const fwd = run(s.a, s.b);
        const rev = run(s.b, s.a);

        // Reference model, from the law text.
        const range = new Set(fwd.pageKeys.slice(lo, hi + 1));
        const expected = new Set<string>([...fwd.offKeys, ...range]);

        expect(sorted(fwd.result)).toEqual(sorted(expected));
        expect(sorted(rev.result)).toEqual(sorted(expected)); // symmetry
        // explicit on-page / off-page statements
        for (let i = 0; i < pre.pageSize; i++) {
          expect(fwd.result.has(fwd.pageKeys[i])).toBe(i >= lo && i <= hi);
        }
        for (const k of fwd.offKeys) expect(fwd.result.has(k)).toBe(true);
      }),
      { seed: SEED, numRuns: NUM_RUNS }
    );
  });

  it('Shift range symmetry holds when the anchor is set by a plain click', async () => {
    await fc.assert(
      fc.property(scenario, s => {
        const lo = Math.min(s.a, s.b);
        const hi = Math.max(s.a, s.b);
        const run = (anchor: number, target: number) => {
          const t = setup(s);
          t.click(anchor, PLAIN);
          t.click(target, SHIFT);
          const r = t.selected();
          const keys = t.pageKeys;
          t.hook.unmount();
          return { r, keys };
        };
        const f = run(s.a, s.b);
        const r = run(s.b, s.a);
        const expected = f.keys.slice(lo, hi + 1);
        expect(sorted(f.r)).toEqual(sorted(new Set(expected)));
        expect(sorted(r.r)).toEqual(sorted(new Set(expected)));
      }),
      { seed: SEED, numRuns: NUM_RUNS }
    );
  });

  it('Ctrl-click and Meta-click toggle exactly one row and leave every other key as it was', async () => {
    await fc.assert(
      fc.property(scenario, fc.boolean(), (s, useMeta) => {
        const t = setup(s);
        const before = t.selected();
        t.click(s.a, useMeta ? META : CTRL);
        const after = t.selected();
        const expected = new Set(before);
        if (expected.has(t.pageKeys[s.a])) expected.delete(t.pageKeys[s.a]);
        else expected.add(t.pageKeys[s.a]);
        expect(sorted(after)).toEqual(sorted(expected));
        t.hook.unmount();
      }),
      { seed: SEED, numRuns: NUM_RUNS }
    );
  });

  it('a plain click replaces the whole selection with just that row', async () => {
    await fc.assert(
      fc.property(scenario, s => {
        const t = setup(s);
        t.click(s.a, PLAIN);
        expect(sorted(t.selected())).toEqual([t.pageKeys[s.a]]);
        t.hook.unmount();
      }),
      { seed: SEED, numRuns: NUM_RUNS }
    );
  });

  it('INFO ONLY (no assertion): where the anchor sits after a Shift-click', () => {
    // Click row 2, Shift row 5, then Shift row 8. If the anchor stayed at 2 the on-page
    // selection is 2..8; if it moved to 5 it is 5..8. The law does not say; we only log it.
    const s: Scenario = { pageSize: 10, pageIndex: 0, a: 2, b: 5, preOnPage: Array(10).fill(false), offPageCount: 0 };
    const t = setup(s);
    t.click(2, PLAIN);
    t.click(5, SHIFT);
    t.click(8, SHIFT);
    const idx = t.pageKeys.map((k, i) => (t.selected().has(k) ? i : -1)).filter(i => i >= 0);
    console.log(`[C10 anchor info] after click(2), shift(5), shift(8) selected indices = ${JSON.stringify(idx)}`);
    t.hook.unmount();
    expect(true).toBe(true);
  });
});
