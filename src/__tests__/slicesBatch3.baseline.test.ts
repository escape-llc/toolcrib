/**
 * #1308 step 7, batch 3 (Label, Button, Input, FileUpload, ToggleGroup, Text): the frozen baseline.
 *
 * Contract (the #1308 step 7 comment, "Contract for every batch", item 1): the emitted variable NAMES and VALUES of each
 * slice are unchanged by the conversion, for every value of every field, proven against `fixtures/slicesPre1308s7c.json`
 * (captured at b371099, the six slices still flat; see its generator for provenance). The only change the owner allows
 * is D1: Label (gap), Button (icon gap), Input (padding), FileUpload (density) and ToggleGroup (padding and gap), whose
 * sites are on the spacing scale, start moving under `densityShift`; at density `normal` (no shift) nothing about them
 * changes, and Text (a ramp of the font ladder) never moves.
 *
 * Values that had little coverage before are pinned here for EVERY state: Button's `fontWeight` (500, 600, 700: bare
 * numbers), Label's `weight` (the four `--ai-font-weight-*` variables) and Text's whole ramp (the ladder variable of each
 * step, times the scale factor 0.9 / 1 / 1.125), so a grouped version that changes one value is caught.
 *
 * This file passes before AND after the conversion: the state is built in whichever shape the registered slice has
 * (`stateFor`), the oracle is the fixture. Values compare with `var(--x, fallback)` fallbacks ignored (the literal
 * fallbacks of #1308 step 7 go; names and values are what the baseline pins).
 */
import { describe, it, expect } from 'vitest';
import baseline from './fixtures/slicesPre1308s7c.json';
import { densityShift } from '../theme/densityShift';
import { evalTokens, sliceOf } from './testUtils/spacingFields';
import { ROWS, SLICES3, NON_SPACING_IDS, SPACING_IDS, defaultEmitted, emittedFor, stateFor } from './testUtils/slicesBatch3';

interface Entry { vars: Record<string, string>; evaluated: Record<string, Record<string, number[] | null>> }
interface Frozen {
  scales: number[];
  densityShiftNames: string[];
  slices: Record<string, { fields: Record<string, { field: string; states: Record<string, Entry> }> }>;
}
const FROZEN = baseline as unknown as Frozen;

/** `var(--x, fallback)` -> `var(--x)`: the baseline pins names and values, not the fallbacks a reader writes. */
const noFallback = (v: string): string => v.replace(/var\((--[\w-]+),[^()]*\)/g, 'var($1)');
const stripAll = (vars: Record<string, string>): Record<string, string> => Object.fromEntries(Object.entries(vars).map(([k, v]) => [k, noFallback(v)]));
const allVariables = (id: string): string[] => SLICES3.find((s) => s.id === id)!.fields.flatMap((f) => f.variables).sort();

describe('the baseline fixture is not vacuous', () => {
  it('holds every value of every field of the six slices, each slice emitting exactly its variables', () => {
    expect(Object.keys(FROZEN.slices).sort()).toEqual(SLICES3.map((s) => s.id).sort());
    for (const slice of SLICES3) {
      const fields = FROZEN.slices[slice.id].fields;
      expect(Object.keys(fields).sort(), slice.id).toEqual(slice.fields.map((f) => f.group).sort());
      for (const f of slice.fields) {
        expect(Object.keys(fields[f.group].states).sort(), `${slice.id}.${f.group}`).toEqual([...f.values].sort());
        for (const e of Object.values(fields[f.group].states)) expect(Object.keys(e.vars).sort(), slice.id).toEqual(allVariables(slice.id));
      }
    }
  });

  it('pins the font weights for every state: Button 500 / 600 / 700, Label the four font-weight variables', () => {
    const button = FROZEN.slices.button.fields.weight.states;
    expect(Object.fromEntries(Object.entries(button).map(([k, e]) => [k, e.vars['--ai-button-font-weight']]))).toEqual({ normal: '500', semibold: '600', bold: '700' });
    const label = FROZEN.slices.label.fields.weight.states;
    expect(Object.fromEntries(Object.entries(label).map(([k, e]) => [k, noFallback(e.vars['--ai-label-weight'])]))).toEqual({
      normal: 'var(--ai-font-weight-normal)', medium: 'var(--ai-font-weight-medium)', semibold: 'var(--ai-font-weight-semibold)', bold: 'var(--ai-font-weight-bold)',
    });
  });

  it('pins the Text ramp for every scale: the ladder variable of each step, times 0.9 / nothing / 1.125', () => {
    const text = FROZEN.slices.text.fields.scale.states;
    const factor = { sm: ' * 0.9', md: '', lg: ' * 1.125' } as const;
    for (const [scale, e] of Object.entries(text)) {
      for (const step of ['xs', 'sm', 'md', 'lg', 'xl']) {
        const f = factor[scale as keyof typeof factor];
        expect(e.vars[`--ai-text-size-${step}`], `${scale} ${step}`).toBe(f === '' ? `var(--ai-font-size-${step})` : `calc(var(--ai-font-size-${step})${f})`);
      }
    }
  });

  it('records no slice of the six under densityShift before the change (they were flat)', () => {
    expect(FROZEN.densityShiftNames).toEqual([]);
  });
});

describe.each(SLICES3)('$id: the emission of every field value is the frozen one', (slice) => {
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
          if (nums === null) continue; // a font weight, a font-ladder variable: the raw comparison above covers it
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

describe('density: D1 moves the five spacing slices and not Text (the baseline at density normal is unchanged)', () => {
  it('at no shift, density `normal`, the spacing slices emit the frozen values (a zero shift is the identity)', () => {
    const d = densityShift(0) as Record<string, unknown>;
    for (const id of SPACING_IDS) {
      const slice = sliceOf(id);
      const spec = SLICES3.find((x) => x.id === id)!;
      const patch = d[id];
      const landed = patch === undefined ? slice.defaultState : slice.applyPatch!(slice.defaultState as never, patch as never);
      const frozen = FROZEN.slices[id].fields[spec.fields[0].group].states[spec.fields[0].def].vars;
      expect(stripAll(slice.getCSSVariables(landed as never) as Record<string, string>), id).toEqual(stripAll(frozen));
    }
  });

  it('a shift never names Text (its ramp follows the font ladder, not the spacing scale)', () => {
    for (const by of [-3, -1, 1, 3]) {
      const names = Object.keys(densityShift(by));
      for (const id of NON_SPACING_IDS) expect(names, `${id} @ ${by}`).not.toContain(id);
    }
  });
});
