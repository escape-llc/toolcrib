/**
 * #1308 step 7, batch 1 (Separator, Breadcrumb, Toolbar, UIGroup, Gallery, Kbd): the frozen baseline.
 *
 * Contract (the #1308 step 7 comment, "Contract for every batch", item 1): the emitted variable NAMES and VALUES of each
 * slice are unchanged by the conversion, for every value of every field, proven against `fixtures/slicesPre1308s7a.json`
 * (captured at cd645b8, the six slices still flat; see its generator for provenance). The only change the owner allows
 * is D1: Breadcrumb and Toolbar, whose one site is on the spacing scale, start moving under `densityShift`; at
 * density `normal` (no shift) nothing about them changes, and the other four never move.
 *
 * This file passes before AND after the conversion: the state is built in whichever shape the registered slice has
 * (`stateFor`), the oracle is the fixture. Values compare with `var(--x, fallback)` fallbacks ignored.
 */
import { describe, it, expect } from 'vitest';
import baseline from './fixtures/slicesPre1308s7a.json';
import { densityShift } from '../theme/densityShift';
import { evalTokens, sliceOf } from './testUtils/spacingFields';
import { BATCH, NON_SPACING_IDS, SPACING_IDS, emittedFor, stateFor } from './testUtils/slicesBatch1';

interface Entry { vars: Record<string, string>; evaluated: Record<string, Record<string, number[] | null>> }
interface Frozen { scales: number[]; densityShiftNames: string[]; slices: Record<string, { field: string; states: Record<string, Entry> }> }
const FROZEN = baseline as unknown as Frozen;

/** `var(--x, fallback)` -> `var(--x)`: the baseline pins names and values, not the fallbacks a reader writes. */
const noFallback = (v: string): string => v.replace(/var\((--[\w-]+),[^()]*\)/g, 'var($1)');
const stripAll = (vars: Record<string, string>): Record<string, string> => Object.fromEntries(Object.entries(vars).map(([k, v]) => [k, noFallback(v)]));

describe('the baseline fixture is not vacuous', () => {
  it('holds every value of every field of the six slices, each owning exactly one variable', () => {
    expect(Object.keys(FROZEN.slices).sort()).toEqual(BATCH.map((s) => s.id).sort());
    for (const s of BATCH) {
      const states = FROZEN.slices[s.id].states;
      expect(Object.keys(states).sort(), s.id).toEqual([...s.values].sort());
      for (const e of Object.values(states)) expect(Object.keys(e.vars), s.id).toEqual([s.variable]);
    }
  });

  it('records no slice of the six under densityShift before the change (they were flat)', () => {
    expect(FROZEN.densityShiftNames).toEqual([]);
  });
});

describe.each(BATCH)('$id: the emission of every field value is the frozen one', (s) => {
  it.each(s.values)('%s: the same variable name and the same value', (value) => {
    const frozen = FROZEN.slices[s.id].states[value];
    expect(stripAll(emittedFor(s, value))).toEqual(stripAll(frozen.vars));
  });

  it.each(FROZEN.scales)('at scale %s every value evaluates to the frozen token numbers', (scale) => {
    for (const value of s.values) {
      const frozen = FROZEN.slices[s.id].states[value].evaluated[String(scale)];
      const now = emittedFor(s, value);
      for (const [name, nums] of Object.entries(frozen)) {
        if (nums === null) continue; // a keyword (`thin`, `1 / 1`): the raw comparison above covers it
        expect(evalTokens(noFallback(now[name]), scale), `${s.id}=${value} ${name} @ scale ${scale}`).toEqual(nums);
      }
    }
  });

  it('the default state emits the frozen default', () => {
    const d = sliceOf(s.id).getCSSVariables(sliceOf(s.id).defaultState as never) as Record<string, string>;
    expect(stripAll(d)).toEqual(stripAll(FROZEN.slices[s.id].states[s.def].vars));
  });

  it('a corrupted value falls back to the default, as it did', () => {
    // the flat slices fell back for an unknown value; so does a group (normalize). A state with a stranger inside is not a throw.
    const slice = sliceOf(s.id);
    const bad = stateFor(s, '__not-a-value__');
    expect(() => slice.getCSSVariables(bad as never)).not.toThrow();
    expect(stripAll(slice.getCSSVariables(bad as never) as Record<string, string>)).toEqual(stripAll(FROZEN.slices[s.id].states[s.def].vars));
  });
});

describe('density: D1 moves the two spacing slices and no other (the baseline at density normal is unchanged)', () => {
  it('at no shift, density `normal`, the spacing slices emit the frozen values (a zero shift is the identity)', () => {
    const d = densityShift(0) as Record<string, unknown>;
    for (const id of SPACING_IDS) {
      const s = BATCH.find((x) => x.id === id)!;
      const slice = sliceOf(id);
      const patch = d[id];
      const landed = patch === undefined ? slice.defaultState : slice.applyPatch!(slice.defaultState as never, patch as never);
      expect(stripAll(slice.getCSSVariables(landed as never) as Record<string, string>), id).toEqual(stripAll(FROZEN.slices[id].states[s.def].vars));
    }
  });

  it('a shift never names Separator, UIGroup, Gallery or Kbd (they do not use the spacing scale)', () => {
    for (const by of [-3, -1, 1, 3]) {
      const names = Object.keys(densityShift(by));
      for (const id of NON_SPACING_IDS) expect(names, `${id} @ ${by}`).not.toContain(id);
    }
  });
});
