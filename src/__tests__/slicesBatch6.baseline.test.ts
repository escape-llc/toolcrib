/**
 * #1308 step 7, batch 6 (Avatar, Progress, VuMeter): the frozen baseline.
 *
 * Contract (the #1308 step 7 comment, "Contract for every batch", item 1): the emitted variable NAMES and VALUES of each slice
 * are unchanged by the conversion, proven against `fixtures/slicesPre1308s7f.json` (captured at 66b2c11, the three slices
 * still flat; see its generator for provenance). None of the three uses the spacing scale, so nothing about them moves under
 * `densityShift` and the baseline records none of them under it. The `var()` fallbacks are ignored (none of the three holds one
 * in its value; the comparison is the same as the other batches').
 *
 * This file passes before AND after the conversion: the state is built in whichever shape the registered slice has
 * (`cornerStateFor`, `vuStateFor`), the oracle is the fixture.
 */
import { describe, it, expect } from 'vitest';
import baseline from './fixtures/slicesPre1308s7f.json';
import { densityShift } from '../theme/densityShift';
import { evalTokens, sliceOf } from './testUtils/spacingFields';
import {
  CORNERS, CORNER_STATES, RADII, SLICES6, VU_INPUTS, VU_VALID, VUMETER_SPEC, AVATAR_SPEC, PROGRESS_SPEC,
  cornerEmitted, cornerStateFor, defaultEmitted, emit, vuEmitted, vuExpected, radiusOfKey,
} from './testUtils/slicesBatch6';

interface Entry { vars: Record<string, string>; evaluated: Record<string, Record<string, number[] | null>> }
interface Frozen {
  scales: number[];
  densityShiftNames: string[];
  slices: Record<string, { states: Record<string, Entry> }>;
}
const FROZEN = baseline as unknown as Frozen;

/** `var(--x, fallback)` -> `var(--x)`: the baseline pins names and values, not the fallbacks a reader writes. */
const noFallback = (v: string): string => v.replace(/var\((--[\w-]+),[^()]*\)/g, 'var($1)');

/** The emission of a state compared with the frozen one: every variable by whole name, then by value. */
function expectSame(now: Record<string, string>, frozen: Entry, label: string): void {
  expect(Object.keys(now).sort(), label).toEqual(Object.keys(frozen.vars).sort());
  for (const [name, raw] of Object.entries(frozen.vars)) expect(noFallback(now[name]), `${label} ${name}`).toBe(noFallback(raw));
}

describe('the baseline fixture is not vacuous', () => {
  it('holds the round state and the six radii of Avatar and Progress, and every thickness input of VuMeter, each emitting its one variable', () => {
    expect(Object.keys(FROZEN.slices).sort()).toEqual(['avatar', 'progress', 'vumeter']);
    for (const spec of CORNERS) {
      expect(Object.keys(FROZEN.slices[spec.id].states).sort(), spec.id).toEqual([...CORNER_STATES].sort());
      for (const e of Object.values(FROZEN.slices[spec.id].states)) expect(Object.keys(e.vars), spec.id).toEqual([spec.variable]);
    }
    expect(Object.keys(FROZEN.slices.vumeter.states).sort()).toEqual(VU_INPUTS.map((i) => i.key).sort());
    for (const e of Object.values(FROZEN.slices.vumeter.states)) expect(Object.keys(e.vars)).toEqual(['--ai-vumeter-thickness']);
  });

  it('pins the facts the audit names: the Avatar circle, the Progress pill, none as a bare zero, the VuMeter default and clamps', () => {
    const av = FROZEN.slices.avatar.states;
    expect(av.round.vars['--ai-avatar-radius']).toBe('50%');
    expect(av['rounded:none'].vars['--ai-avatar-radius']).toBe('0');
    // Progress's round is the radius unit at the md step times 0.625 / 0.375, i.e. the old `0.625rem` pill at scale 1
    const pr = FROZEN.slices.progress.states;
    expect(pr['rounded:none'].vars['--ai-progress-radius']).toBe('0');
    expect(pr.round.evaluated['1']['--ai-progress-radius']![0]).toBeCloseTo(0.625, 9);
    expect(pr.round.evaluated['1.5']['--ai-progress-radius']![0]).toBeCloseTo(0.625 * 1.5, 9);
    expect(pr.round.vars['--ai-progress-radius']).toContain('var(--ai-unit-radius)');
    expect(pr.round.vars['--ai-progress-radius']).toContain('var(--ai-scale-md)');
    const vu = FROZEN.slices.vumeter.states;
    expect(vu.undefined.vars['--ai-vumeter-thickness']).toBe('1.75');
    expect(vu['99'].vars['--ai-vumeter-thickness']).toBe('3');
    expect(vu['0'].vars['--ai-vumeter-thickness']).toBe('1');
    expect(vu.NaN.vars['--ai-vumeter-thickness']).toBe('1.75');
    expect(vu['1.25'].vars['--ai-vumeter-thickness']).toBe('1.25');
  });

  it('records no slice of the three under densityShift before the change (they were flat, and none uses spacing)', () => {
    expect(FROZEN.densityShiftNames).toEqual([]);
  });
});

describe.each(CORNERS)('$id: the emission of every corner state is the frozen one', (spec) => {
  it.each(CORNER_STATES)('%s: the same variable name and value (the radius step the ladder gives, else the round value)', (key) => {
    expectSame(cornerEmitted(spec, key), FROZEN.slices[spec.id].states[key], `${spec.id} ${key}`);
  });

  it.each(FROZEN.scales)('at scale %s every rounded state evaluates to the frozen token numbers', (scale) => {
    for (const key of CORNER_STATES) {
      const frozen = FROZEN.slices[spec.id].states[key].evaluated[String(scale)];
      const now = cornerEmitted(spec, key);
      for (const [name, nums] of Object.entries(frozen)) {
        if (nums === null) continue;
        expect(evalTokens(noFallback(now[name]), scale), `${spec.id} ${key} ${name} @ scale ${scale}`).toEqual(nums);
      }
    }
  });

  it('the default state is the round one, as the flat `round: true` default was', () => {
    expectSame(defaultEmitted(spec), FROZEN.slices[spec.id].states.round, `${spec.id} default`);
  });

  // The flat slice fell back to the default radius `md` for an unknown radius under `round: false`, and to the round value
  // for a state with no `round`. A grouped corner does the same by normalize: a stranger inside is not a throw.
  it('a corrupted radius under rounded falls back to the md radius, and a corrupted state emits the default (round)', () => {
    const s = sliceOf(spec.id);
    for (const bad of ['__not-a-value__', 'sharp', 'pill', 'MD', 7, null, undefined, {}]) {
      const state = cornerStateFor(spec, 'rounded:md');
      const patched = { ...state, ...(isGroupedKey(spec.id) ? { corner: { kind: 'rounded', radius: bad } } : { round: false, [spec.flatRadiusKey]: bad }) };
      expect(() => s.getCSSVariables(patched as never)).not.toThrow();
      expectSame(s.getCSSVariables(patched as never) as Record<string, string>, FROZEN.slices[spec.id].states['rounded:md'], `${spec.id} bad radius ${String(bad)}`);
    }
    expectSame(emit(spec, {}), FROZEN.slices[spec.id].states.round, `${spec.id} empty state`);
  });

  it('no emitted value carries a rem literal or leaves the root block (a closed term of the scale, or 0, or 50%)', () => {
    for (const key of CORNER_STATES) {
      const v = cornerEmitted(spec, key)[spec.variable];
      expect(v, key).toMatch(/^(0|50%|calc\(var\(--ai-unit-radius\) \* var\(--ai-scale\) \* var\(--ai-scale-(xs|sm|md|lg|xl)\) \* [\d.]+\))$/);
    }
  });
});

/** True once the registered slice is grouped (the corrupted-state test builds the matching shape). */
function isGroupedKey(id: string): boolean {
  const d = sliceOf(id).defaultState as Record<string, unknown>;
  return typeof d.corner === 'object' && d.corner !== null;
}

describe('radius ladder: every rounded step reads the radius unit once, and none is a bare zero', () => {
  it.each(CORNERS)('$id: the six rounded states are none, then the five steps of the radius domain at factor 1', (spec) => {
    for (const r of RADII) {
      const v = cornerEmitted(spec, `rounded:${r}`)[spec.variable];
      if (r === 'none') expect(v).toBe('0');
      else expect(v).toBe(`calc(var(--ai-unit-radius) * var(--ai-scale) * var(--ai-scale-${r}) * 1)`);
      expect(radiusOfKey(`rounded:${r}`)).toBe(r);
    }
  });

  it('Avatar and Progress share the ladder: the rounded states emit the same value in both slices', () => {
    for (const r of RADII) expect(cornerEmitted(AVATAR_SPEC, `rounded:${r}`)['--ai-avatar-radius']).toBe(cornerEmitted(PROGRESS_SPEC, `rounded:${r}`)['--ai-progress-radius']);
  });
});

describe('vumeter: the emission of every thickness input is the frozen one', () => {
  it.each(VU_INPUTS.map((i) => [i.key, i.value] as const))('%s: the same variable and value as the flat slice gave', (key, value) => {
    expectSame(vuEmitted(VUMETER_SPEC, value), FROZEN.slices.vumeter.states[key], `vumeter ${key}`);
  });

  it('the frozen value is the clamp of a finite number to [1, 3], and 1.75 for anything else (the old rule, written out)', () => {
    for (const { key, value } of VU_INPUTS) expect(FROZEN.slices.vumeter.states[key].vars['--ai-vumeter-thickness'], key).toBe(String(vuExpected(value)));
  });

  it('every in-range input is emitted as its own number, unitless', () => {
    for (const { key, value } of VU_VALID) expect(vuEmitted(VUMETER_SPEC, value)['--ai-vumeter-thickness'], key).toBe(String(value));
  });

  it('the default state emits the frozen default, 1.75', () => {
    expectSame(defaultEmitted(VUMETER_SPEC), FROZEN.slices.vumeter.states.undefined, 'vumeter default');
    expect(defaultEmitted(VUMETER_SPEC)['--ai-vumeter-thickness']).toBe('1.75');
  });

  it('a state with no thickness key emits the default', () => {
    expectSame(emit(VUMETER_SPEC, {}), FROZEN.slices.vumeter.states.undefined, 'vumeter empty state');
  });
});

describe('density: none of the three uses the spacing scale, so a density shift leaves them as they were', () => {
  it('densityShift names none of the three slices, at any amount', () => {
    for (const by of [-3, -1, 1, 3]) {
      const d = densityShift(by) as Record<string, unknown>;
      for (const spec of SLICES6) expect(d[spec.id], `${spec.id} by ${by}`).toBeUndefined();
    }
  });
});
