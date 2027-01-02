/**
 * LAWS.md C12 (issue #1086): for any input, a `<Splitter>`'s split lies in
 * [min, 100 - min], where min is the `minSize` prop (documented default 15).
 *
 * Sources outside the code:
 *  - WAI-ARIA APG Window Splitter pattern: the separator carries
 *    `aria-valuemin`, `aria-valuemax` and `aria-valuenow` (the first pane's
 *    size), and valuemin <= valuenow <= valuemax. Home/End move to the
 *    min/max, arrows step the split. Enter (collapse/restore) is optional in
 *    APG and deliberately not tested.
 *  - Clamp math: clamp(x) = min(max(x, lo), hi) is idempotent, lands in
 *    [lo, hi], and the second pane is 100 - first, so the two sum to 100.
 *  - `SplitterProps` JSDoc: `minSize` default 15, `initialSplit` default 70;
 *    a `splitter:split_changed` event whose `id` matches commands the split.
 *
 * Observation is through the rendered separator's ARIA values only. The
 * panels' size styles (flex percentages) are not documented outside the
 * implementation, so "the two panels sum to 100" is asserted as the
 * complement of aria-valuenow within [min, 100-min] (the second pane is
 * 100 - first by construction of a two-pane split), not by reading panel CSS.
 *
 * Inputs: initialSplit and bus `split` values mix NaN, +-Infinity, huge,
 * negative and fractional numbers explicitly with generated doubles; pointer
 * drags use degenerate container rects (zero size -> 0/0 and x/0).
 * Fixed seed; the bus is untrusted input.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react';
import * as fc from 'fast-check';
import { Splitter } from '../components/Splitter/Splitter';
import { aiBus } from '../eventBus/eventBus';

const SEED = 20261204;
const RUNS = 150;

afterEach(cleanup);

const special = fc.constantFrom(
  NaN, Infinity, -Infinity, 0, -0, 1e308, -1e308, Number.MAX_VALUE, -Number.MAX_VALUE,
  Number.MIN_VALUE, 5e-324, -1, -100, 100, 101, 1e9, 49.999999, 0.1, 99.9, 14.9999, 85.0001,
);
const anyNumber = fc.oneof(
  { weight: 2, arbitrary: special },
  { weight: 2, arbitrary: fc.double({ noNaN: false }) },
  { weight: 2, arbitrary: fc.double({ min: -300, max: 400, noNaN: true }) },
  { weight: 1, arbitrary: fc.integer({ min: -1000, max: 1000 }) },
);
const minSizeArb = fc.oneof(
  fc.constant(undefined),
  fc.constantFrom(0, 5, 10, 15, 25, 49, 50),
  fc.double({ min: 0, max: 50, noNaN: true }),
);

function resolveMin(minSize: number | undefined): number {
  return minSize === undefined ? 15 : minSize; // documented default
}

function readAria(handle: HTMLElement) {
  return {
    now: Number(handle.getAttribute('aria-valuenow')),
    min: Number(handle.getAttribute('aria-valuemin')),
    max: Number(handle.getAttribute('aria-valuemax')),
    raw: handle.getAttribute('aria-valuenow'),
  };
}

/** The law, plus APG's valuemin <= valuenow <= valuemax. */
function expectLawful(handle: HTMLElement, minSize: number | undefined, ctx: string) {
  const min = resolveMin(minSize);
  const { now, min: vmin, max: vmax, raw } = readAria(handle);
  // aria-valuenow is displayed rounded to a whole number (observed), so allow half a unit.
  const eps = 0.5 + 1e-9;
  expect(Number.isFinite(now), `${ctx}: aria-valuenow is not finite (${raw})`).toBe(true);
  expect(now, `${ctx}: valuenow ${now} < min ${min}`).toBeGreaterThanOrEqual(min - eps);
  expect(now, `${ctx}: valuenow ${now} > ${100 - min}`).toBeLessThanOrEqual(100 - min + eps);
  expect(vmin, `${ctx}: aria-valuemin`).toBeCloseTo(min, 6);
  expect(vmax, `${ctx}: aria-valuemax`).toBeCloseTo(100 - min, 6);
  expect(now).toBeGreaterThanOrEqual(vmin - eps);
  expect(now).toBeLessThanOrEqual(vmax + eps);
  // Two panes: second = 100 - first, so the pair sums to 100 and is in range too.
  const second = 100 - now;
  expect(now + second).toBeCloseTo(100, 9);
  expect(second).toBeGreaterThanOrEqual(min - eps);
  expect(second).toBeLessThanOrEqual(100 - min + eps);
}

function mount(opts: { id?: string; initialSplit?: number; minSize?: number; orientation?: 'vertical' | 'horizontal' }) {
  const props: Record<string, unknown> = {};
  if (opts.id !== undefined) props.id = opts.id;
  if (opts.initialSplit !== undefined) props.initialSplit = opts.initialSplit;
  if (opts.minSize !== undefined) props.minSize = opts.minSize;
  const r = render(
    <Splitter orientation={opts.orientation ?? 'vertical'} {...props}>
      <div>A</div>
      <div>B</div>
    </Splitter>,
  );
  return { ...r, handle: screen.getByRole('separator'), outer: r.container.firstElementChild as HTMLElement };
}

const params = { seed: SEED, numRuns: RUNS };

describe('LAWS.md C12: Splitter split stays in [min, 100-min] (APG Window Splitter)', () => {
  it('initialSplit prop: any value lands in range', async () => {
    await fc.assert(
      fc.property(anyNumber, minSizeArb, (initialSplit, minSize) => {
        const { handle, unmount } = mount({ initialSplit, minSize });
        try {
          expectLawful(handle, minSize, `initialSplit=${initialSplit} minSize=${minSize}`);
        } finally {
          unmount();
        }
      }),
      params,
    );
  });

  it('bus splitter:split_changed (untrusted): any value lands in range and clamping is idempotent', async () => {
    await fc.assert(
      fc.property(anyNumber, anyNumber, minSizeArb, (initialSplit, busValue, minSize) => {
        const { handle, unmount } = mount({ id: 'law-splitter', initialSplit: Number.isFinite(initialSplit) ? initialSplit : 50, minSize });
        try {
          act(() => { aiBus.emit('splitter:split_changed', { id: 'law-splitter', split: busValue }); });
          expectLawful(handle, minSize, `bus=${busValue} minSize=${minSize}`);
          const first = readAria(handle).now;
          // Idempotence: feeding the already-clamped value back changes nothing.
          act(() => { aiBus.emit('splitter:split_changed', { id: 'law-splitter', split: first }); });
          expect(readAria(handle).now).toBeCloseTo(first, 6);
          // And clamping twice from the raw value gives the same answer.
          act(() => { aiBus.emit('splitter:split_changed', { id: 'law-splitter', split: busValue }); });
          expect(readAria(handle).now).toBeCloseTo(first, 6);
        } finally {
          unmount();
        }
      }),
      params,
    );
  });

  it('a hostile bus value never leaves a later valid command stuck (state not poisoned)', async () => {
    await fc.assert(
      fc.property(special, fc.double({ min: 20, max: 80, noNaN: true }), (bad, good) => {
        const { handle, unmount } = mount({ id: 'law-splitter', initialSplit: 50, minSize: 15 });
        try {
          act(() => { aiBus.emit('splitter:split_changed', { id: 'law-splitter', split: bad }); });
          act(() => { aiBus.emit('splitter:split_changed', { id: 'law-splitter', split: good }); });
          expectLawful(handle, 15, `bad=${bad} then good=${good}`);
          expect(readAria(handle).now).toBeCloseTo(good, 0);
        } finally {
          unmount();
        }
      }),
      params,
    );
  });

  it('keyboard: any sequence of arrows/Home/End/Page keys from a valid start stays in range', async () => {
    const keys = fc.array(
      fc.constantFrom('ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown'),
      { minLength: 1, maxLength: 60 },
    );
    await fc.assert(
      fc.property(fc.double({ min: 0, max: 1, noNaN: true }), minSizeArb, keys, fc.constantFrom<"vertical" | "horizontal">("vertical", "horizontal"), (frac, minSize, seq, orientation) => {
        const min0 = resolveMin(minSize);
        const initialSplit = min0 + frac * (100 - 2 * min0); // a valid start, so only key handling is under test
        const { handle, unmount } = mount({ initialSplit, minSize, orientation });
        try {
          seq.forEach((key, i) => {
            fireEvent.keyDown(handle, { key });
            expectLawful(handle, minSize, `initialSplit=${initialSplit} after ${seq.slice(0, i + 1).join(',')}`);
          });
        } finally {
          unmount();
        }
      }),
      params,
    );
  });

  it('keyboard Home/End hit exactly min and 100-min (APG)', async () => {
    await fc.assert(
      fc.property(minSizeArb, (minSize) => {
        const { handle, unmount } = mount({ initialSplit: 50, minSize });
        try {
          const min = resolveMin(minSize);
          fireEvent.keyDown(handle, { key: 'Home' });
          expect(Math.abs(readAria(handle).now - min)).toBeLessThanOrEqual(0.5 + 1e-9);
          fireEvent.keyDown(handle, { key: 'End' });
          expect(Math.abs(readAria(handle).now - (100 - min))).toBeLessThanOrEqual(0.5 + 1e-9);
        } finally {
          unmount();
        }
      }),
      params,
    );
  });

  it('pointer drag: any pointer position and any (incl. degenerate) container rect stays in range', async () => {
    const dim = fc.oneof(fc.constantFrom(0, -0, 1e-9, 1, 200, 1e9), fc.double({ min: 0, max: 5000, noNaN: true }));
    const coord = fc.oneof(fc.constantFrom(0, -0, -1e9, 1e9, 1e300, -1e300, 150), fc.double({ min: -1e4, max: 1e4, noNaN: true }));
    await fc.assert(
      fc.property(
        minSizeArb, dim, dim, coord, coord, fc.constantFrom<'vertical' | 'horizontal'>('vertical', 'horizontal'),
        (minSize, w, h, cx, cy, orientation) => {
          const { handle, outer, unmount } = mount({ initialSplit: 50, minSize, orientation });
          try {
            outer.getBoundingClientRect = () => ({
              top: 0, left: 0, right: w, bottom: h, width: w, height: h, x: 0, y: 0, toJSON: () => {},
            });
            fireEvent.pointerDown(handle);
            fireEvent.pointerMove(window, { clientX: cx, clientY: cy });
            expectLawful(handle, minSize, `drag rect=${w}x${h} at (${cx},${cy}) ${orientation}`);
            fireEvent.pointerUp(window);
            expectLawful(handle, minSize, `after pointerup`);
          } finally {
            unmount();
          }
        },
      ),
      params,
    );
  });
});
