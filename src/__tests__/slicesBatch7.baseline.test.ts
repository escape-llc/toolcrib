/**
 * #1308 step 7, batch 7 (RadioGroup, Slider): the frozen baseline.
 *
 * Contract (the #1308 step 7 comment, "Contract for every batch", item 1, and the batch 7 brief): the emitted variable NAMES and
 * VALUES of each slice are unchanged by the conversion, for every state, proven against `fixtures/slicesPre1308s7g.json`
 * (captured at 6660b33, the two slices still flat; see its generator for provenance). The one change the owner allows is D1:
 * RadioGroup's `gap` is on the spacing scale, so it starts moving under `densityShift`; at density `normal` (no shift) nothing
 * about the slices changes. Slider uses no spacing site, so nothing of it moves.
 *
 * This file passes before AND after the conversion: the state is built in whichever shape the registered slice has
 * (`stateOfKey`), the oracle is the fixture. Values compare with `var(--x, fallback)` fallbacks ignored (the literal fallbacks
 * of Slider's gradients go in step 7; names and values are what the baseline pins) and with a decimal literal rounded to nine
 * places (the flat code multiplied `0.5625 * 0.6` in floating point and wrote `0.33749999999999997`; the same length written
 * `0.3375` is the same value, and the evaluated token numbers below are compared to the same tolerance).
 */
import { describe, it, expect } from 'vitest';
import baseline from './fixtures/slicesPre1308s7g.json';
import { densityShift } from '../theme/densityShift';
import { evalTokens, sliceOf } from './testUtils/spacingFields';
import {
  RADIOGROUP_SPEC, RADIO_BAD, RADIO_STATES, SLICES7, SLIDER_BAD, SLIDER_SPEC, SLIDER_STATES, STEP_ROWS, THUMB_VARS,
  defaultEmitted, emit, emitKey, sliderKey, radioKey,
  type SliceSpec7,
} from './testUtils/slicesBatch7';

interface Entry { vars: Record<string, string>; evaluated: Record<string, Record<string, number[] | null>> }
interface Frozen {
  scales: number[];
  densityShiftNames: string[];
  slices: Record<string, { states: Record<string, Entry> }>;
}
const FROZEN = baseline as unknown as Frozen;

/** `var(--x, fallback)` -> `var(--x)`, and a decimal rounded to nine places: names and values, not the fallbacks or the float noise. */
const canon = (v: string): string => v.replace(/var\((--[\w-]+),[^()]*\)/g, 'var($1)').replace(/\d+\.\d+/g, (n) => String(Number(Number(n).toFixed(9))));

/** The emission of a state compared with the frozen one: every variable by whole name, then by value. */
function expectSame(now: Record<string, string>, frozen: Entry, label: string): void {
  expect(Object.keys(now).sort(), label).toEqual(Object.keys(frozen.vars).sort());
  for (const [name, raw] of Object.entries(frozen.vars)) expect(canon(now[name]), `${label} ${name}`).toBe(canon(raw));
}
const near = (a: number[], b: number[], label: string): void => {
  expect(a, label).toHaveLength(b.length);
  a.forEach((x, i) => expect(x, label).toBeCloseTo(b[i], 9));
};

describe('the baseline fixture is not vacuous', () => {
  it('holds every state of the two slices, each emitting exactly the slice\'s variables', () => {
    expect(Object.keys(FROZEN.slices).sort()).toEqual(['radiogroup', 'slider']);
    expect(Object.keys(FROZEN.slices.radiogroup.states).sort()).toEqual([...RADIO_STATES.map((s) => s.key), ...RADIO_BAD].sort());
    expect(Object.keys(FROZEN.slices.slider.states).sort()).toEqual([...SLIDER_STATES.map((s) => s.key), ...SLIDER_BAD].sort());
    expect(RADIO_STATES).toHaveLength(15);
    expect(SLIDER_STATES).toHaveLength(36);
    for (const spec of SLICES7) {
      for (const [key, e] of Object.entries(FROZEN.slices[spec.id].states)) expect(Object.keys(e.vars).sort(), `${spec.id} ${key}`).toEqual([...spec.variables].sort());
    }
  });

  it('pins the facts the audit names: the sites and factors, the round and cap thumbs, the detent tick', () => {
    const rg = FROZEN.slices.radiogroup.states['md|md'].vars;
    expect(rg['--ai-radiogroup-gap-horizontal']).toBe('calc(var(--ai-unit-space) * var(--ai-scale) * var(--ai-scale-md) * 2.5)');
    expect(rg['--ai-radiogroup-gap-vertical']).toBe('calc(var(--ai-unit-space) * var(--ai-scale) * var(--ai-scale-md) * 1.25)');
    expect(rg['--ai-radiogroup-dot-size']).toBe('calc(var(--ai-unit-control) * var(--ai-scale) * var(--ai-scale-md) * 0.5625)');
    expect(rg['--ai-radiogroup-dot-inner-size']).toBe('calc(var(--ai-unit-control) * var(--ai-scale) * var(--ai-scale-md) * 0.25)');
    const round = FROZEN.slices.slider.states[sliderKey('md', 'round', 'md', 'off')].vars;
    const cap = FROZEN.slices.slider.states[sliderKey('md', 'cap', 'md', 'on')].vars;
    expect(round['--ai-slider-track-height']).toBe('calc(var(--ai-unit-thickness) * var(--ai-scale) * var(--ai-scale-md) * 3)');
    expect(round['--ai-slider-thumb-radius']).toBe('50%');
    expect(canon(round['--ai-slider-thumb-face'])).toBe('var(--ai-color-surface)');
    expect(round['--ai-slider-detents']).toBe('transparent');
    expect(cap['--ai-slider-thumb-radius']).toBe('var(--ai-radius-sm)');
    expect(cap['--ai-slider-detents']).toContain('color-mix');
    // the round thumb is size x size, the cap is 0.6 x wide and 1.2 x tall, every dimension its own scaled length
    const r1 = FROZEN.slices.slider.states[sliderKey('md', 'round', 'md', 'off')].evaluated['1'];
    const c1 = FROZEN.slices.slider.states[sliderKey('md', 'cap', 'md', 'off')].evaluated['1'];
    expect(r1['--ai-slider-thumb-size']![0]).toBeCloseTo(1.125, 9);
    expect(r1['--ai-slider-thumb-width']![0]).toBeCloseTo(1.125, 9);
    expect(c1['--ai-slider-thumb-width']![0]).toBeCloseTo(0.675, 9);
    expect(c1['--ai-slider-thumb-height']![0]).toBeCloseTo(1.35, 9);
    expect(c1['--ai-slider-thumb-size']![0]).toBeCloseTo(1.125, 9);
  });

  it('records no slice of the two under densityShift before the change (they were flat)', () => {
    expect(FROZEN.densityShiftNames).toEqual([]);
  });
});

describe.each(SLICES7)('$id: the emission of every state is the frozen one', (spec) => {
  const keys = Object.keys(FROZEN.slices[spec.id].states);

  it.each(keys)('%s: the same variable names and the same values', (key) => {
    expectSame(emitKey(spec, key), FROZEN.slices[spec.id].states[key], `${spec.id} ${key}`);
  });

  it.each(FROZEN.scales)('at scale %s every state evaluates to the frozen token numbers', (scale) => {
    for (const key of keys) {
      const frozen = FROZEN.slices[spec.id].states[key].evaluated[String(scale)];
      const now = emitKey(spec, key);
      for (const [name, nums] of Object.entries(frozen)) {
        if (nums === null) continue;
        near(evalTokens(canon(now[name]), scale), nums, `${spec.id} ${key} ${name} @ scale ${scale}`);
      }
    }
  });

  it('the default state is the frozen all-defaults state', () => {
    const key = spec.id === 'radiogroup' ? radioKey('md', 'md') : sliderKey('md', 'round', 'md', 'off');
    expectSame(defaultEmitted(spec), FROZEN.slices[spec.id].states[key], `${spec.id} default`);
  });

  it('a state with nothing in it is the default', () => {
    const key = spec.id === 'radiogroup' ? radioKey('md', 'md') : sliderKey('md', 'round', 'md', 'off');
    expectSame(emit(spec, {}), FROZEN.slices[spec.id].states[key], `${spec.id} empty state`);
  });
});

// The flat slices fell back to the default for an unknown value; so does a group (normalize). A state with a stranger inside is
// not a throw.
describe('a corrupted value falls back to the default of the field, as it did', () => {
  it.each([...RADIO_BAD])('radiogroup %s', (key) => {
    expect(() => emitKey(RADIOGROUP_SPEC, key)).not.toThrow();
    expectSame(emitKey(RADIOGROUP_SPEC, key), FROZEN.slices.radiogroup.states[key], key);
    // and it is the all-defaults emission
    expectSame(emitKey(RADIOGROUP_SPEC, key), FROZEN.slices.radiogroup.states['md|md'], `${key} is the default`);
  });

  it('slider: a corrupted track height is the default track height, a corrupted size under a cap is a cap at the default size', () => {
    for (const key of SLIDER_BAD) expect(() => emitKey(SLIDER_SPEC, key), key).not.toThrow();
    expectSame(emitKey(SLIDER_SPEC, 'bad-track'), FROZEN.slices.slider.states[sliderKey('md', 'round', 'md', 'off')], 'bad-track');
    expectSame(emitKey(SLIDER_SPEC, 'bad-size-under-cap'), FROZEN.slices.slider.states[sliderKey('md', 'cap', 'md', 'off')], 'bad-size-under-cap');
  });

  // The flat code treated any shape other than `cap` as round. A grouped thumb with an unknown tag is the default whole (the
  // round thumb at the default size), which is that same state here because the probe leaves the size at its default.
  it('slider: an unknown shape is the round thumb', () => {
    expectSame(emitKey(SLIDER_SPEC, 'bad-shape'), FROZEN.slices.slider.states[sliderKey('md', 'round', 'md', 'off')], 'bad-shape');
  });

  it('every single-step row falls back to its default step for a value of no step, in every shape of stored state', () => {
    for (const row of STEP_ROWS) {
      const s = sliceOf(row.slice.id);
      for (const bad of ['__not-a-value__', 'huge', 'MD', 7, null, undefined, {}]) {
        const state = { ...(s.defaultState as Record<string, unknown>) };
        const grouped = typeof state[row.slice.groups[0]] === 'object';
        const patched = { ...state, [row.group]: grouped ? { step: bad } : bad };
        expectSame(s.getCSSVariables(patched as never) as Record<string, string>, FROZEN.slices[row.slice.id].states[row.frozenKey(row.def)], `${row.title} ${String(bad)}`);
      }
    }
  });
});

describe('the frozen values of a field do not depend on the other fields of the slice', () => {
  it('RadioGroup: the gap variables of a state are those of its gap alone, the dot variables those of its dot size alone', () => {
    for (const { key, gap, dot } of RADIO_STATES) {
      const e = FROZEN.slices.radiogroup.states[key].vars;
      const gapOnly = FROZEN.slices.radiogroup.states[radioKey(gap, 'md')].vars;
      const dotOnly = FROZEN.slices.radiogroup.states[radioKey('md', dot)].vars;
      for (const v of STEP_ROWS[0].variables) expect(e[v], `${key} ${v}`).toBe(gapOnly[v]);
      for (const v of STEP_ROWS[1].variables) expect(e[v], `${key} ${v}`).toBe(dotOnly[v]);
    }
  });

  it('Slider: track height, thumb and detents are independent; the thumb variables follow the shape and the size only', () => {
    for (const { key, track, shape, size, detents } of SLIDER_STATES) {
      const e = FROZEN.slices.slider.states[key].vars;
      expect(e['--ai-slider-track-height'], key).toBe(FROZEN.slices.slider.states[sliderKey(track, 'round', 'md', 'off')].vars['--ai-slider-track-height']);
      expect(e['--ai-slider-detents'], key).toBe(FROZEN.slices.slider.states[sliderKey('md', 'round', 'md', detents)].vars['--ai-slider-detents']);
      for (const v of THUMB_VARS) expect(e[v], `${key} ${v}`).toBe(FROZEN.slices.slider.states[sliderKey('md', shape, size, 'off')].vars[v]);
    }
  });
});

describe('density: D1 moves RadioGroup\'s gap by its spacing group (the baseline at density normal is unchanged)', () => {
  it('at no shift, density `normal`, the two slices emit the frozen values (a zero shift is the identity)', () => {
    const d = densityShift(0) as Record<string, unknown>;
    for (const spec of [RADIOGROUP_SPEC, SLIDER_SPEC] as SliceSpec7[]) {
      const slice = sliceOf(spec.id);
      const patch = d[spec.id];
      const landed = patch === undefined ? slice.defaultState : slice.applyPatch!(slice.defaultState as never, patch as never);
      const key = spec.id === 'radiogroup' ? radioKey('md', 'md') : sliderKey('md', 'round', 'md', 'off');
      expectSame(slice.getCSSVariables(landed as never) as Record<string, string>, FROZEN.slices[spec.id].states[key], `${spec.id} at density normal`);
    }
  });
});
