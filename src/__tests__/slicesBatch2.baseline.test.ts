/**
 * #1308 step 7, batch 2 (AlertDialog, Popup, HoverCard, DropdownMenu, ContextMenu, Toast): the frozen baseline.
 *
 * Contract (the #1308 step 7 comment, "Contract for every batch", item 1): the emitted variable NAMES and VALUES of each
 * slice are unchanged by the conversion, for every value of every field, proven against `fixtures/slicesPre1308s7b.json`
 * (captured at 277b03f, the six slices still flat; see its generator for provenance). The only change the owner allows
 * is D1: DropdownMenu and ContextMenu, whose item padding is on the spacing scale, start moving under `densityShift`; at
 * density `normal` (no shift) nothing about them changes, and the other four never move.
 *
 * This file passes before AND after the conversion: the state is built in whichever shape the registered slice has
 * (`stateFor`), the oracle is the fixture. Values compare with `var(--x, fallback)` fallbacks ignored (the literal
 * fallbacks of #1308 step 7 go; names and values are what the baseline pins).
 *
 * ONE value is compared by meaning, not by spelling: AlertDialog's `--ai-alertdialog-overlay-bg` was `rgba(0, 0, 0, A)`
 * and, as a copy of Modal's `overlay` group, becomes `color-mix(in srgb, black calc(A * 100%), transparent)` (Modal's
 * `withAlpha`). Both are black at the alpha A, A the same alpha-unit expression: `canon` reduces each to `black@A`.
 */
import { describe, it, expect } from 'vitest';
import baseline from './fixtures/slicesPre1308s7b.json';
import { densityShift } from '../theme/densityShift';
import { evalTokens, sliceOf } from './testUtils/spacingFields';
import { ROWS, SLICES2, NON_SPACING_IDS, SPACING_IDS, defaultEmitted, emittedFor, isGrouped, stateFor } from './testUtils/slicesBatch2';

interface Entry { vars: Record<string, string>; evaluated: Record<string, Record<string, number[] | null>> }
interface Frozen {
  scales: number[];
  densityShiftNames: string[];
  slices: Record<string, { fields: Record<string, { field: string; states: Record<string, Entry> }> }>;
}
const FROZEN = baseline as unknown as Frozen;

/** `var(--x, fallback)` -> `var(--x)`: the baseline pins names and values, not the fallbacks a reader writes. */
const noFallback = (v: string): string => v.replace(/var\((--[\w-]+),[^()]*\)/g, 'var($1)');
/** Black at an alpha, whichever way it is written (see the header). */
const canon = (v: string): string => {
  const rgba = /^rgba\(0, 0, 0, (.*)\)$/.exec(v);
  if (rgba) return `black@${rgba[1]}`;
  const mix = /^color-mix\(in srgb, black calc\((.*) \* 100%\), transparent\)$/.exec(v);
  if (mix) return `black@${mix[1]}`;
  return v;
};
const norm = (v: string): string => canon(noFallback(v));
const stripAll = (vars: Record<string, string>): Record<string, string> => Object.fromEntries(Object.entries(vars).map(([k, v]) => [k, norm(v)]));

describe('the baseline fixture is not vacuous', () => {
  it('holds every value of every field of the six slices, each slice emitting exactly its variables', () => {
    expect(Object.keys(FROZEN.slices).sort()).toEqual(SLICES2.map((s) => s.id).sort());
    for (const slice of SLICES2) {
      const fields = FROZEN.slices[slice.id].fields;
      expect(Object.keys(fields).sort(), slice.id).toEqual(slice.fields.map((f) => f.group).sort());
      for (const f of slice.fields) {
        expect(Object.keys(fields[f.group].states).sort(), `${slice.id}.${f.group}`).toEqual([...f.values].sort());
        for (const e of Object.values(fields[f.group].states)) {
          expect(Object.keys(e.vars).sort(), slice.id).toEqual(slice.fields.map((x) => x.variable).sort());
        }
      }
    }
  });

  it('records no slice of the six under densityShift before the change (they were flat)', () => {
    expect(FROZEN.densityShiftNames).toEqual([]);
  });
});

describe.each(SLICES2)('$id: the emission of every field value is the frozen one', (slice) => {
  const rows = ROWS.filter((r) => r.slice.id === slice.id);

  describe.each(rows)('$group', (row) => {
    it.each(row.values)('%s: the same variable names and the same values (the other fields at their defaults)', (value) => {
      const frozen = FROZEN.slices[slice.id].fields[row.group].states[value];
      expect(stripAll(emittedFor(row, value))).toEqual(stripAll(frozen.vars));
    });

    it.each(FROZEN.scales)('at scale %s every value evaluates to the frozen token numbers', (scale) => {
      for (const value of row.values) {
        const frozen = FROZEN.slices[slice.id].fields[row.group].states[value].evaluated[String(scale)];
        const now = emittedFor(row, value);
        for (const [name, nums] of Object.entries(frozen)) {
          if (nums === null) continue; // a shadow, a color, a border: the raw comparison above covers it
          expect(evalTokens(noFallback(now[name]), scale), `${slice.id}.${row.group}=${value} ${name} @ scale ${scale}`).toEqual(nums);
        }
      }
    });

    // The flat slices fell back to the default for an unknown value; so does a group (normalize). A state with a stranger
    // inside is not a throw. One exception, a doubt reported to the owner: the flat Toast read ANY value other than
    // `stripe` as `border-only`, whereas a choice group falls back to its default (`stripe`); that field's fallback is
    // asserted only once the slice is grouped.
    const flatToastAccent = row.slice.id === 'toast' && row.kind === 'choice';
    it.skipIf(flatToastAccent && !isGrouped(row))('a corrupted value falls back to the default of the field, as it did', () => {
      const s = sliceOf(slice.id);
      const bad = stateFor(row, '__not-a-value__');
      expect(() => s.getCSSVariables(bad as never)).not.toThrow();
      expect(stripAll(s.getCSSVariables(bad as never) as Record<string, string>)).toEqual(
        stripAll(FROZEN.slices[slice.id].fields[row.group].states[row.def].vars),
      );
    });
  });

  it('the default state emits the frozen default', () => {
    for (const row of rows) {
      expect(stripAll(defaultEmitted(slice)), `${slice.id}.${row.group}`).toEqual(stripAll(FROZEN.slices[slice.id].fields[row.group].states[row.def].vars));
    }
  });
});

describe('density: D1 moves the two menus and no other (the baseline at density normal is unchanged)', () => {
  it('at no shift, density `normal`, the menus emit the frozen values (a zero shift is the identity)', () => {
    const d = densityShift(0) as Record<string, unknown>;
    for (const id of SPACING_IDS) {
      const slice = sliceOf(id);
      const spec = SLICES2.find((x) => x.id === id)!;
      const patch = d[id];
      const landed = patch === undefined ? slice.defaultState : slice.applyPatch!(slice.defaultState as never, patch as never);
      const frozen = FROZEN.slices[id].fields[spec.fields[0].group].states[spec.fields[0].def].vars;
      expect(stripAll(slice.getCSSVariables(landed as never) as Record<string, string>), id).toEqual(stripAll(frozen));
    }
  });

  it('a shift never names AlertDialog, Popup, HoverCard or Toast (they do not use the spacing scale)', () => {
    for (const by of [-3, -1, 1, 3]) {
      const names = Object.keys(densityShift(by));
      for (const id of NON_SPACING_IDS) expect(names, `${id} @ ${by}`).not.toContain(id);
    }
  });
});
