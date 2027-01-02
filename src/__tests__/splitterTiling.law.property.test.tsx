/**
 * LAWS.md C28 and C13 (issue #1140): a `<Splitter>`'s panels tile for ANY
 * sequence of drags, keyboard steps and bus events, and its keyboard follows
 * the WAI-ARIA APG Window Splitter pattern.
 *
 * Sources outside the code:
 *  - Interval partition: the two panes are [0, s] and [s, 100]; they tile when
 *    sizes sum to 100 with no gap or overlap, and each is at least `minSize`
 *    (`SplitterProps` JSDoc: default 15), i.e. s in [min, 100 - min].
 *  - WAI-ARIA APG Window Splitter: the separator exposes aria-valuenow (the
 *    first pane's size), aria-valuemin / aria-valuemax; Home moves to the
 *    minimum, End to the maximum; the arrow keys that run ALONG the splitter's
 *    movement axis move it, in the direction of the arrow (Up/Left shrink the
 *    first pane, Down/Right grow it); the perpendicular arrows do nothing.
 *    Enter (collapse) is optional in APG and not tested.
 *  - `SplitterProps` JSDoc: 'vertical' = top/bottom panels (moves on the Y
 *    axis: ArrowUp/ArrowDown); 'horizontal' = left/right panels (ArrowLeft/
 *    ArrowRight). A `splitter:split_changed` event whose `id` matches commands
 *    the split.
 *  - LAWS.md C13: aria-valuenow is the ROUNDED split, so it is an integer and
 *    within half a unit of the commanded value when that value is in range.
 *
 * Observation is through the rendered separators' ARIA values only (the panel
 * style strings are not documented outside the implementation). The second
 * pane is 100 - first by construction of a two-pane split, so tiling is
 * asserted as: aria-valuenow finite, an integer, within [min, 100-min] (half a
 * unit of rounding slack), and aria-valuemin/max equal min / 100-min.
 * Nested Splitters are checked per level, every step.
 *
 * Inputs: operation sequences mixing key presses, bus events with NaN,
 * +-Infinity, huge, negative, fractional values, and pointer drags against
 * degenerate (zero-size) container rects. Fixed seed 20261204.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react';
import * as fc from 'fast-check';
import { Splitter } from '../components/Splitter/Splitter';
import { aiBus } from '../eventBus/eventBus';

const SEED = 20261204;
fc.configureGlobal({ seed: SEED, numRuns: 120 });

afterEach(cleanup);

type Orientation = 'vertical' | 'horizontal';

const special = fc.constantFrom(
  NaN, Infinity, -Infinity, 0, -0, 1e308, -1e308, Number.MAX_VALUE, 5e-324, -1, -100, 100, 101, 1e9,
  49.999999, 0.1, 99.9, 14.9999, 85.0001, 33.5, 66.4,
);
const anyNumber = fc.oneof(
  { weight: 2, arbitrary: special },
  { weight: 2, arbitrary: fc.double({ noNaN: false }) },
  { weight: 3, arbitrary: fc.double({ min: -50, max: 150, noNaN: true }) },
);
const minSizeArb = fc.oneof(fc.constant(undefined), fc.constantFrom(0, 5, 10, 15, 25, 49), fc.double({ min: 0, max: 49, noNaN: true }));
const orientationArb = fc.constantFrom<Orientation>('vertical', 'horizontal');
const dim = fc.oneof(fc.constantFrom(0, -0, 1e-9, 1, 200), fc.double({ min: 0, max: 3000, noNaN: true }));
const coord = fc.oneof(fc.constantFrom(0, -1e9, 1e9, 150), fc.double({ min: -5000, max: 5000, noNaN: true }));

const KEYS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'] as const;
type Key = (typeof KEYS)[number];

type Op =
  | { kind: 'key'; key: Key; target: number }
  | { kind: 'bus'; value: number; target: number }
  | { kind: 'drag'; w: number; h: number; x: number; y: number; target: number };

const opArb = (levels: number): fc.Arbitrary<Op> => {
  const target = fc.integer({ min: 0, max: levels - 1 });
  return fc.oneof(
    { weight: 4, arbitrary: fc.record({ kind: fc.constant('key' as const), key: fc.constantFrom(...KEYS), target }) },
    { weight: 2, arbitrary: fc.record({ kind: fc.constant('bus' as const), value: anyNumber, target }) },
    { weight: 2, arbitrary: fc.record({ kind: fc.constant('drag' as const), w: dim, h: dim, x: coord, y: coord, target }) },
  );
};

function resolveMin(minSize: number | undefined): number {
  return minSize === undefined ? 15 : minSize; // documented default
}

function readAria(h: HTMLElement) {
  return {
    now: Number(h.getAttribute('aria-valuenow')),
    min: Number(h.getAttribute('aria-valuemin')),
    max: Number(h.getAttribute('aria-valuemax')),
    raw: h.getAttribute('aria-valuenow'),
  };
}

const EPS = 0.5 + 1e-9; // rounding to a whole number

/** Tiling law for one Splitter level. */
function expectTiles(h: HTMLElement, minSize: number | undefined, ctx: string) {
  const min = resolveMin(minSize);
  const { now, min: vmin, max: vmax, raw } = readAria(h);
  expect(Number.isFinite(now), `${ctx}: aria-valuenow not finite (${raw})`).toBe(true);
  expect(Number.isInteger(now), `${ctx}: aria-valuenow ${raw} is not the rounded (integer) split`).toBe(true);
  expect(now, `${ctx}: first pane ${now} < min ${min}`).toBeGreaterThanOrEqual(min - EPS);
  expect(now, `${ctx}: first pane ${now} > ${100 - min}`).toBeLessThanOrEqual(100 - min + EPS);
  const second = 100 - now;
  expect(now + second).toBe(100);
  expect(second, `${ctx}: second pane ${second} < min ${min}`).toBeGreaterThanOrEqual(min - EPS);
  expect(vmin, `${ctx}: aria-valuemin`).toBeCloseTo(min, 6);
  expect(vmax, `${ctx}: aria-valuemax`).toBeCloseTo(100 - min, 6);
}

function setRect(el: HTMLElement, w: number, h: number) {
  el.getBoundingClientRect = () => ({ top: 0, left: 0, right: w, bottom: h, width: w, height: h, x: 0, y: 0, toJSON: () => {} });
}

interface Level { id: string; minSize: number | undefined; orientation: Orientation }

/** Mounts `levels.length` nested Splitters (level 0 outermost, each inside the previous one's first panel). */
function mountNested(levels: Level[], initialSplits: number[]) {
  const build = (i: number): React.ReactNode => {
    const L = levels[i];
    const props: Record<string, unknown> = { id: L.id, initialSplit: initialSplits[i] };
    if (L.minSize !== undefined) props.minSize = L.minSize;
    return (
      <Splitter orientation={L.orientation} {...props}>
        {i + 1 < levels.length ? build(i + 1) : <div>A</div>}
        <div>B{i}</div>
      </Splitter>
    );
  };
  const r = render(<div>{build(0)}</div>);
  const handles = screen.getAllByRole('separator');
  // Outer separator appears after its first panel's content (which contains the inner one),
  // so identify each by its own splitter id order: DOM order is innermost first.
  return { ...r, handles: handles.length === levels.length ? [...handles].reverse() : handles };
}

function runOp(op: Op, levels: Level[], handles: HTMLElement[], container: HTMLElement) {
  const L = levels[op.target];
  const h = handles[op.target];
  if (op.kind === 'key') {
    fireEvent.keyDown(h, { key: op.key });
  } else if (op.kind === 'bus') {
    act(() => { aiBus.emit('splitter:split_changed', { id: L.id, split: op.value }); });
  } else {
    // The splitter's own container is the separator's parent element.
    setRect(h.parentElement ?? container, op.w, op.h);
    fireEvent.pointerDown(h);
    fireEvent.pointerMove(window, { clientX: op.x, clientY: op.y });
    fireEvent.pointerUp(window);
  }
}

describe('LAWS.md C28: Splitter panels tile for any event sequence (interval partition)', () => {
  it('single Splitter: any sequence of keys, bus events (NaN/Infinity/huge) and degenerate drags tiles after every step', async () => {
    await fc.assert(
      fc.property(
        minSizeArb, orientationArb, anyNumber, fc.array(opArb(1), { minLength: 1, maxLength: 25 }),
        (minSize, orientation, initialSplit, ops) => {
          const levels: Level[] = [{ id: 'tile-single', minSize, orientation }];
          const { handles, container, unmount } = mountNested(levels, [initialSplit]);
          try {
            expectTiles(handles[0], minSize, `initialSplit=${initialSplit}`);
            ops.forEach((op, i) => {
              runOp(op, levels, handles, container);
              expectTiles(handles[0], minSize, `step ${i} ${JSON.stringify(op)} (orientation=${orientation}, initialSplit=${initialSplit})`);
            });
          } finally {
            unmount();
          }
        },
      ),
    );
  });

  it('nested Splitters (2-3 levels): each level tiles independently after every step', async () => {
    const levelArb = fc.record({
      minSize: minSizeArb,
      orientation: orientationArb,
    });
    await fc.assert(
      fc.property(
        fc.array(levelArb, { minLength: 2, maxLength: 3 }),
        fc.array(anyNumber, { minLength: 3, maxLength: 3 }),
        fc.array(opArb(3), { minLength: 1, maxLength: 25 }),
        (lv, splits, rawOps) => {
          const levels: Level[] = lv.map((l, i) => ({ id: `tile-nest-${i}`, ...l }));
          const ops = rawOps.map((o) => ({ ...o, target: o.target % levels.length }));
          const { handles, container, unmount } = mountNested(levels, splits.slice(0, levels.length));
          try {
            expect(handles.length).toBe(levels.length);
            levels.forEach((L, i) => expectTiles(handles[i], L.minSize, `level ${i} initial`));
            ops.forEach((op, s) => {
              runOp(op, levels, handles, container);
              levels.forEach((L, i) => expectTiles(handles[i], L.minSize, `level ${i} after step ${s} ${JSON.stringify(op)}`));
            });
          } finally {
            unmount();
          }
        },
      ),
    );
  });

  it('a bus command to one level never changes another level (levels are independent)', async () => {
    await fc.assert(
      fc.property(fc.double({ min: 20, max: 80, noNaN: true }), anyNumber, (start, bus) => {
        const levels: Level[] = [
          { id: 'ind-0', minSize: 15, orientation: 'vertical' },
          { id: 'ind-1', minSize: 15, orientation: 'horizontal' },
        ];
        const { handles, unmount } = mountNested(levels, [start, start]);
        try {
          const before1 = readAria(handles[1]).now;
          act(() => { aiBus.emit('splitter:split_changed', { id: 'ind-0', split: bus }); });
          expect(readAria(handles[1]).now).toBe(before1);
        } finally {
          unmount();
        }
      }),
    );
  });
});

describe('LAWS.md C13: Splitter keyboard (APG Window Splitter)', () => {
  const validStart = (min: number, frac: number) => min + frac * (100 - 2 * min);

  it('Home goes to min and End to 100-min from any valid start, either orientation', async () => {
    await fc.assert(
      fc.property(minSizeArb, orientationArb, fc.double({ min: 0, max: 1, noNaN: true }), (minSize, orientation, frac) => {
        const min = resolveMin(minSize);
        const levels: Level[] = [{ id: 'kb-home', minSize, orientation }];
        const { handles, unmount } = mountNested(levels, [validStart(min, frac)]);
        try {
          fireEvent.keyDown(handles[0], { key: 'Home' });
          expect(Math.abs(readAria(handles[0]).now - min), `Home: ${readAria(handles[0]).raw} vs min ${min}`).toBeLessThanOrEqual(EPS);
          fireEvent.keyDown(handles[0], { key: 'End' });
          expect(Math.abs(readAria(handles[0]).now - (100 - min)), `End: ${readAria(handles[0]).raw} vs max ${100 - min}`).toBeLessThanOrEqual(EPS);
        } finally {
          unmount();
        }
      }),
    );
  });

  it('arrows on the movement axis move in the arrow direction; perpendicular arrows change nothing', async () => {
    // vertical (top/bottom panes) moves on Y: Up shrinks first pane, Down grows it.
    // horizontal (left/right panes) moves on X: Left shrinks, Right grows.
    const axis: Record<Orientation, { shrink: Key; grow: Key; across: [Key, Key] }> = {
      vertical: { shrink: 'ArrowUp', grow: 'ArrowDown', across: ['ArrowLeft', 'ArrowRight'] },
      horizontal: { shrink: 'ArrowLeft', grow: 'ArrowRight', across: ['ArrowUp', 'ArrowDown'] },
    };
    await fc.assert(
      fc.property(minSizeArb, orientationArb, fc.double({ min: 0.2, max: 0.8, noNaN: true }), (minSize, orientation, frac) => {
        const min = resolveMin(minSize);
        fc.pre(100 - 2 * min >= 20); // room to move
        const levels: Level[] = [{ id: 'kb-arrow', minSize, orientation }];
        const { handles, unmount } = mountNested(levels, [validStart(min, frac)]);
        try {
          const h = handles[0];
          const a = axis[orientation];
          for (const k of a.across) {
            const before = readAria(h).now;
            fireEvent.keyDown(h, { key: k });
            expect(readAria(h).now, `${orientation}: perpendicular ${k} moved the splitter`).toBe(before);
          }
          let before = readAria(h).now;
          fireEvent.keyDown(h, { key: a.grow });
          const afterGrow = readAria(h).now;
          expect(afterGrow, `${orientation}: ${a.grow} from ${before} did not grow the first pane`).toBeGreaterThan(before);
          before = afterGrow;
          fireEvent.keyDown(h, { key: a.shrink });
          expect(readAria(h).now, `${orientation}: ${a.shrink} from ${before} did not shrink the first pane`).toBeLessThan(before);
          expectTiles(h, minSize, 'after arrows');
        } finally {
          unmount();
        }
      }),
    );
  });

  it('aria-valuenow is the rounded commanded split for any in-range value', async () => {
    await fc.assert(
      fc.property(minSizeArb, orientationArb, fc.double({ min: 0, max: 1, noNaN: true }), (minSize, orientation, frac) => {
        const min = resolveMin(minSize);
        const v = validStart(min, frac);
        const levels: Level[] = [{ id: 'kb-round', minSize, orientation }];
        const { handles, unmount } = mountNested(levels, [50]);
        try {
          act(() => { aiBus.emit('splitter:split_changed', { id: 'kb-round', split: v }); });
          const { now } = readAria(handles[0]);
          expect(Number.isInteger(now), `valuenow ${now} not an integer`).toBe(true);
          expect(Math.abs(now - v), `valuenow ${now} not the rounded ${v}`).toBeLessThanOrEqual(EPS);
        } finally {
          unmount();
        }
      }),
    );
  });
});
