/**
 * #1308 step 7, batch 4 (Select, Combobox, Tree, Rating, CommandPalette): the frozen baseline.
 *
 * Contract (the #1308 step 7 comment, "Contract for every batch", item 1): the emitted variable NAMES and VALUES of each
 * slice are unchanged by the conversion, for every value of every field, proven against `fixtures/slicesPre1308s7d.json`
 * (captured at 3bc527b, the five slices still flat; see its generator for provenance). The changes the owner allows are
 *  - D1: all five slices use the spacing scale, so their spacing groups start moving under `densityShift`; at density
 *    `normal` (no shift) nothing about them changes;
 *  - D4: CommandPalette's free `maxListHeight` string becomes the size ladder `list` (`sm | md | lg | xl`, the space
 *    domain). The default step `md` is today's `21.875rem` at scale 1; the literal did not follow `--ai-scale`, the ladder
 *    does, so the old height is pinned at scale 1 only (at scale 1.5 the list is 1.5 times taller: the one deliberate value
 *    change of the batch). The other three steps have no flat value to pin; the law test checks them against the ladder.
 *
 * This file passes before AND after the conversion: the state is built in whichever shape the registered slice has
 * (`stateFor`), the oracle is the fixture. Values compare with `var(--x, fallback)` fallbacks ignored (the literal
 * fallbacks of #1308 step 7 go; names and values are what the baseline pins). The list height is compared by its
 * evaluated token number (`21.875rem` before, a `calc` over the space unit after), at scale 1.
 */
import { describe, it, expect } from 'vitest';
import baseline from './fixtures/slicesPre1308s7d.json';
import { densityShift } from '../theme/densityShift';
import { evalTokens, sliceOf } from './testUtils/spacingFields';
import { ROWS, SLICES4, SPACING_IDS, OLD_LIST_REM, defaultEmitted, emittedFor, stateFor } from './testUtils/slicesBatch4';

interface Entry { vars: Record<string, string>; evaluated: Record<string, Record<string, number[] | null>> }
interface Frozen {
  scales: number[];
  densityShiftNames: string[];
  slices: Record<string, { fields: Record<string, { field: string; states: Record<string, Entry> }> }>;
}
const FROZEN = baseline as unknown as Frozen;

/** `var(--x, fallback)` -> `var(--x)`: the baseline pins names and values, not the fallbacks a reader writes. */
const noFallback = (v: string): string => v.replace(/var\((--[\w-]+),[^()]*\)/g, 'var($1)');
const allVariables = (id: string): string[] => SLICES4.find((s) => s.id === id)!.fields.flatMap((f) => f.variables).sort();
const LIST_VAR = '--ai-commandpalette-max-list-height';

/**
 * The emission of a state compared with the frozen one: every variable by whole name; the list height by its token number
 * at scale 1 (a `21.875rem` literal and a `calc` over the space unit are the same length), the others as strings.
 */
function expectSame(now: Record<string, string>, frozen: Entry, label: string): void {
  expect(Object.keys(now).sort(), label).toEqual(Object.keys(frozen.vars).sort());
  for (const [name, raw] of Object.entries(frozen.vars)) {
    if (name === LIST_VAR) expect(evalTokens(noFallback(now[name]), 1), `${label} ${name}`).toEqual(frozen.evaluated['1'][name]);
    else expect(noFallback(now[name]), `${label} ${name}`).toBe(noFallback(raw));
  }
}

describe('the baseline fixture is not vacuous', () => {
  it('holds every value of every field of the five slices, each slice emitting exactly its variables', () => {
    expect(Object.keys(FROZEN.slices).sort()).toEqual(SLICES4.map((s) => s.id).sort());
    for (const slice of SLICES4) {
      const fields = FROZEN.slices[slice.id].fields;
      expect(Object.keys(fields).sort(), slice.id).toEqual(slice.fields.map((f) => f.group).sort());
      for (const f of slice.fields) {
        expect(Object.keys(fields[f.group].states).sort(), `${slice.id}.${f.group}`).toEqual([...f.baselined].sort());
        for (const e of Object.values(fields[f.group].states)) expect(Object.keys(e.vars).sort(), slice.id).toEqual(allVariables(slice.id));
      }
    }
  });

  it('pins today\'s list height: 21.875rem, the same number at every scale (the literal did not follow --ai-scale)', () => {
    const md = FROZEN.slices.commandpalette.fields.list.states.md;
    expect(md.vars[LIST_VAR]).toBe('21.875rem');
    expect(md.evaluated['1'][LIST_VAR]).toEqual([OLD_LIST_REM]);
    expect(md.evaluated['1.5'][LIST_VAR]).toEqual([OLD_LIST_REM]);
  });

  it('pins the defaults the ruling names: Tree\'s row gap is none (bare 0) and Rating\'s gap is sm', () => {
    expect(FROZEN.slices.tree.fields.itemGap.states.none.vars['--ai-tree-item-gap']).toBe('0');
    expect(FROZEN.slices.tree.fields.indent.states.none.vars['--ai-tree-indent']).toBe('0');
    expect(noFallback(FROZEN.slices.rating.fields.gap.states.sm.vars['--ai-rating-gap'])).toContain('var(--ai-scale-sm)');
  });

  it('records no slice of the five under densityShift before the change (they were flat)', () => {
    expect(FROZEN.densityShiftNames).toEqual([]);
  });
});

describe.each(SLICES4)('$id: the emission of every field value is the frozen one', (slice) => {
  const rows = ROWS.filter((r) => r.slice.id === slice.id);

  describe.each(rows)('$group', (row) => {
    it.each(row.baselined)('%s: the same variable names and the same values (the other fields at their defaults)', (value) => {
      expectSame(emittedFor(row, value), FROZEN.slices[slice.id].fields[row.group].states[value], `${slice.id}.${row.group}=${value}`);
    });

    // the list height is pinned at scale 1 only (see the header): every other variable at both scales
    it.each(FROZEN.scales)('at scale %s every value evaluates to the frozen token numbers', (scale) => {
      for (const value of row.baselined) {
        const frozen = FROZEN.slices[slice.id].fields[row.group].states[value].evaluated[String(scale)];
        const now = emittedFor(row, value);
        for (const [name, nums] of Object.entries(frozen)) {
          if (nums === null || (name === LIST_VAR && scale !== 1)) continue;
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

describe('density: D1 moves the five slices by their spacing groups (the baseline at density normal is unchanged)', () => {
  it('at no shift, density `normal`, the slices emit the frozen values (a zero shift is the identity)', () => {
    const d = densityShift(0) as Record<string, unknown>;
    for (const id of SPACING_IDS) {
      const slice = sliceOf(id);
      const spec = SLICES4.find((x) => x.id === id)!;
      const patch = d[id];
      const landed = patch === undefined ? slice.defaultState : slice.applyPatch!(slice.defaultState as never, patch as never);
      expectSame(slice.getCSSVariables(landed as never) as Record<string, string>, FROZEN.slices[id].fields[spec.fields[0].group].states[spec.fields[0].def], `${id} at density normal`);
    }
  });
});
