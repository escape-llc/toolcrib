/**
 * #1308 step 7, batch 5 (Carousel, Chart, ScrollArea, DatePicker, ToggleControl): the frozen baseline.
 *
 * Contract (the #1308 step 7 comment, "Contract for every batch", item 1): the emitted variable NAMES and VALUES of each
 * slice are unchanged by the conversion, for every value of every field, proven against `fixtures/slicesPre1308s7e.json`
 * (captured at 23b3b7d, the five slices still flat; see its generator for provenance). The one change the owner allows:
 * the literal `var(--ai-color-x, #hex)` fallbacks of Carousel's dot colour go (this file compares with `var()` fallbacks
 * ignored, so names and values are what it pins). None of the five uses the spacing scale, so nothing about them moves under
 * `densityShift` and the baseline records no slice of the five under it.
 *
 * This file passes before AND after the conversion: the state is built in whichever shape the registered slice has
 * (`stateFor`), the oracle is the fixture.
 */
import { describe, it, expect } from 'vitest';
import baseline from './fixtures/slicesPre1308s7e.json';
import { densityShift } from '../theme/densityShift';
import { evalTokens, sliceOf } from './testUtils/spacingFields';
import { ROWS, SLICES5, defaultEmitted, emittedFor, stateFor } from './testUtils/slicesBatch5';

interface Entry { vars: Record<string, string>; evaluated: Record<string, Record<string, number[] | null>> }
interface Frozen {
  scales: number[];
  densityShiftNames: string[];
  slices: Record<string, { fields: Record<string, { field: string; states: Record<string, Entry> }> }>;
}
const FROZEN = baseline as unknown as Frozen;

/** `var(--x, fallback)` -> `var(--x)`: the baseline pins names and values, not the fallbacks a reader writes. */
const noFallback = (v: string): string => v.replace(/var\((--[\w-]+),[^()]*\)/g, 'var($1)');
const allVariables = (id: string): string[] => SLICES5.find((s) => s.id === id)!.fields.flatMap((f) => f.variables).sort();

/** The emission of a state compared with the frozen one: every variable by whole name, then by value with fallbacks ignored. */
function expectSame(now: Record<string, string>, frozen: Entry, label: string): void {
  expect(Object.keys(now).sort(), label).toEqual(Object.keys(frozen.vars).sort());
  for (const [name, raw] of Object.entries(frozen.vars)) expect(noFallback(now[name]), `${label} ${name}`).toBe(noFallback(raw));
}

describe('the baseline fixture is not vacuous', () => {
  it('holds every value of every field of the five slices, each slice emitting exactly its variables', () => {
    expect(Object.keys(FROZEN.slices).sort()).toEqual(SLICES5.map((s) => s.id).sort());
    for (const slice of SLICES5) {
      const fields = FROZEN.slices[slice.id].fields;
      expect(Object.keys(fields).sort(), slice.id).toEqual(slice.fields.map((f) => f.group).sort());
      for (const f of slice.fields) {
        expect(Object.keys(fields[f.group].states).sort(), `${slice.id}.${f.group}`).toEqual([...f.values].sort());
        for (const e of Object.values(fields[f.group].states)) expect(Object.keys(e.vars).sort(), slice.id).toEqual(allVariables(slice.id));
      }
    }
  });

  it('pins the facts the audit names: the dot colours, the grid switch, none as a bare zero', () => {
    const car = FROZEN.slices.carousel.fields.dotActive.states;
    expect(noFallback(car.primary.vars['--ai-carousel-dot-active-color'])).toBe('var(--ai-color-primary)');
    expect(noFallback(car.secondary.vars['--ai-carousel-dot-active-color'])).toBe('var(--ai-color-secondary)');
    expect(noFallback(car.success.vars['--ai-carousel-dot-active-color'])).toBe('var(--ai-color-success)');
    expect(noFallback(car.info.vars['--ai-carousel-dot-active-color'])).toBe('var(--ai-color-info)');
    const grid = FROZEN.slices.chart.fields.grid.states;
    expect(grid.visible.vars['--ai-chart-grid-opacity']).toBe('1');
    expect(grid.hidden.vars['--ai-chart-grid-opacity']).toBe('0');
    expect(FROZEN.slices.chart.fields.tooltip.states.none.vars['--ai-chart-tooltip-shadow']).toBe('none');
    expect(FROZEN.slices.scrollArea.fields.fade.states.none.vars['--ai-scrollarea-fade-size']).toBe('0');
  });

  it('pins the ToggleControl geometry: width = thumb + 2 x inset + travel at every step', () => {
    for (const step of ['sm', 'md', 'lg']) {
      const ev = FROZEN.slices.togglecontrol.fields.size.states[step].evaluated['1'];
      const n = (k: string) => ev[`--ai-togglecontrol-switch-${k}`]![0];
      expect(n('thumb-size') + 2 * n('thumb-inset') + n('thumb-travel'), step).toBeCloseTo(n('width'), 9);
    }
  });

  it('records no slice of the five under densityShift before the change (they were flat, and none uses spacing)', () => {
    expect(FROZEN.densityShiftNames).toEqual([]);
  });
});

describe.each(SLICES5)('$id: the emission of every field value is the frozen one', (slice) => {
  const rows = ROWS.filter((r) => r.slice.id === slice.id);

  describe.each(rows)('$group', (row) => {
    it.each(row.values)('%s: the same variable names and the same values (the other fields at their defaults)', (value) => {
      expectSame(emittedFor(row, value), FROZEN.slices[slice.id].fields[row.group].states[value], `${slice.id}.${row.group}=${value}`);
    });

    it.each(FROZEN.scales)('at scale %s every value evaluates to the frozen token numbers', (scale) => {
      for (const value of row.values) {
        const frozen = FROZEN.slices[slice.id].fields[row.group].states[value].evaluated[String(scale)];
        const now = emittedFor(row, value);
        for (const [name, nums] of Object.entries(frozen)) {
          if (nums === null) continue;
          expect(evalTokens(noFallback(now[name]), scale), `${slice.id}.${row.group}=${value} ${name} @ scale ${scale}`).toEqual(nums);
        }
      }
    });

    // The flat slices fell back to the default for an unknown value; so does a group (normalize). A state with a stranger
    // inside is not a throw.
    it('a corrupted value falls back to the default of the field, as it did', () => {
      const s = sliceOf(slice.id);
      const bad = stateFor(row, '__not-a-value__');
      expect(() => s.getCSSVariables(bad as never)).not.toThrow();
      expectSame(s.getCSSVariables(bad as never) as Record<string, string>, FROZEN.slices[slice.id].fields[row.group].states[row.def], `${row.title} corrupted`);
    });
  });

  it('the default state emits the frozen default', () => {
    for (const row of rows) {
      expectSame(defaultEmitted(slice), FROZEN.slices[slice.id].fields[row.group].states[row.def], `${slice.id}.${row.group} default`);
    }
  });
});

describe('density: none of the five uses the spacing scale, so a density shift leaves them as they were', () => {
  it('densityShift names none of the five slices, at any amount', () => {
    for (const by of [-3, -1, 1, 3]) {
      const d = densityShift(by) as Record<string, unknown>;
      for (const slice of SLICES5) expect(d[slice.id], `${slice.id} by ${by}`).toBeUndefined();
    }
  });
});
