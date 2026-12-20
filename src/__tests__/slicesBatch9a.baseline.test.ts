/**
 * #1308 step 7, batch 9a (typography, viewport, livingColor): the frozen baseline.
 *
 * Contract (the #1308 step 7 comment, "Contract for every batch", item 1, and the batch 9a brief): the emitted variable NAMES and
 * VALUES of each slice are unchanged by the conversion to a grouped slice, for every state, proven against
 * `fixtures/slicesPre1308s7i.json` (captured at 83b2e19, the three slices still hand-written and flat; see its generator for
 * provenance). None of the three uses the spacing scale, so nothing about them moves under `densityShift`.
 *
 * This file passes before AND after the conversion: the state is built in whichever shape the registered slice has
 * (`stateOfKey`), the oracle is the fixture. Values compare with `var(--x, fallback)` fallbacks ignored and a decimal literal
 * rounded to nine places (the same number written two ways in floating point is the same value).
 *
 * Out of the baseline on purpose (the flat slices had no rule, or a rule the conversion changes, see the law test header): a
 * master font size, line height, inset or duration OUTSIDE the bounds (the flat code passed them through; the number group
 * clamps), a non-numeric master or line height (the flat code wrote `NaNpx`), and a viewport state whose mode is unknown but
 * whose insets are not zero (the flat code read it as auto with its insets; a sum reads an unknown tag as the default, whole).
 */
import { describe, it, expect } from 'vitest';
import baseline from './fixtures/slicesPre1308s7i.json';
import { densityShift } from '../theme/densityShift';
import { fontSizeVariables } from '../theme/scale';
import {
  BAD_KEYS, DEFAULT_KEY, DURATION_GRID, LIVING_SPEC, LIVING_STATES, MASTER_GRID, MASTER_VARS, MODES, SLICES9A, STATES, TUPLES, TYPOGRAPHY_SPEC,
  TYPOGRAPHY_STATES, VIEWPORT_SPEC, VIEWPORT_STATES, defaultEmitted, emit, emitKey, livingKey, stateOfKey, viewportKey, type SliceSpec9a,
} from './testUtils/slicesBatch9a';

interface Entry { vars: Record<string, string> }
interface Frozen { densityShiftNames: string[]; slices: Record<string, { states: Record<string, Entry> }> }
const FROZEN = baseline as unknown as Frozen;

/** `var(--x, fallback)` -> `var(--x)`, and a decimal rounded to nine places: names and values, not the fallbacks or the float noise. */
const canon = (v: string): string => v.replace(/var\((--[\w-]+),[^()]*\)/g, 'var($1)').replace(/\d+\.\d+/g, (n) => String(Number(Number(n).toFixed(9))));

/** The emission of a state compared with the frozen one: every variable by whole name, then by value. */
function expectSame(now: Record<string, string>, frozen: Entry, label: string): void {
  expect(Object.keys(now).sort(), label).toEqual(Object.keys(frozen.vars).sort());
  for (const [name, raw] of Object.entries(frozen.vars)) expect(canon(now[name]), `${label} ${name}`).toBe(canon(raw));
}
const frozenVars = (id: string, key: string): Record<string, string> => FROZEN.slices[id].states[key].vars;

describe('the baseline fixture is not vacuous', () => {
  it('holds every state of the three slices, each emitting exactly the slice\'s variables', () => {
    expect(Object.keys(FROZEN.slices).sort()).toEqual(['livingColor', 'typography', 'viewport']);
    for (const spec of SLICES9A) {
      expect(Object.keys(FROZEN.slices[spec.id].states).sort(), spec.id).toEqual(STATES[spec.id].map((s) => s.key).sort());
      for (const [key, e] of Object.entries(FROZEN.slices[spec.id].states)) expect(Object.keys(e.vars).sort(), `${spec.id} ${key}`).toEqual([...spec.variables].sort());
    }
    expect(TYPOGRAPHY_STATES).toHaveLength(29);
    expect(VIEWPORT_STATES).toHaveLength(MODES.length * TUPLES.length + 4);
    expect(LIVING_STATES).toHaveLength(DURATION_GRID.length + 3);
  });

  it('pins the facts the audit names: the master drives nine variables, the control sizes are the ladder xs, md, lg, the viewport forms, the living color terms', () => {
    const t = (key: string) => frozenVars('typography', key);
    expect(Object.keys(t(DEFAULT_KEY.typography)).filter((v) => v.startsWith('--ai-font-size-')).sort()).toEqual([...MASTER_VARS].sort());
    expect(t('fam:system:system')['--ai-font-sans']).toBe('Inter, system-ui, Avenir, Helvetica, Arial, sans-serif');
    expect(t('fam:serif:system')['--ai-font-sans']).toContain('Georgia');
    expect(t('fam:monospace:system')['--ai-font-sans']).toBe(t('fam:system:system')['--ai-font-mono']);
    expect(t('fam:system:courier')['--ai-font-mono']).toBe('"Courier New", Courier, monospace');
    expect(t('master:20')['--ai-font-size-base']).toBe('20px');
    expect(t('master:20')['--ai-font-size-control-md']).toBe('17.5px');
    expect(t('lh:1.8')['--ai-line-height']).toBe('1.8');
    const v = (key: string) => frozenVars('viewport', key);
    expect(v(viewportKey('auto', [2.5, 0, 0, 0]))['--ai-viewport-inset-top']).toBe('max(env(titlebar-area-height, 0px), env(safe-area-inset-top, 0px), 2.5rem)');
    expect(v(viewportKey('auto', [2.5, 0, 0, 0]))['--ai-viewport-inset-left']).toBe('max(env(safe-area-inset-left, 0px), 0rem)');
    expect(v(viewportKey('manual', [2.5, 0.25, 1, 0]))).toEqual({
      '--ai-viewport-inset-top': '2.5rem', '--ai-viewport-inset-right': '0.25rem', '--ai-viewport-inset-bottom': '1rem', '--ai-viewport-inset-left': '0rem',
    });
    expect(Object.values(v(viewportKey('none', [3, 3, 3, 3])))).toEqual(['0rem', '0rem', '0rem', '0rem']);
    const l = (key: string) => frozenVars('livingColor', key);
    expect(l(livingKey('on', 6))).toEqual({ '--ai-living-color-duration': 'calc(var(--ai-duration-slow) * 15.789)', '--ai-living-color-easing': 'var(--ai-easing)' });
    expect(l(livingKey('off', 6))).toEqual({ '--ai-living-color-duration': '0s', '--ai-living-color-easing': 'linear' });
  });

  it('records none of the three under densityShift before the change (they were flat)', () => {
    expect(FROZEN.densityShiftNames).toEqual([]);
  });
});

describe.each(SLICES9A)('$id: the emission of every state is the frozen one', (spec) => {
  const keys = Object.keys(FROZEN.slices[spec.id].states);

  it.each(keys)('%s: the same variable names and the same values', (key) => {
    expectSame(emitKey(spec, key), FROZEN.slices[spec.id].states[key], `${spec.id} ${key}`);
  });

  it('the default state is the frozen all-defaults state', () => {
    expectSame(defaultEmitted(spec), FROZEN.slices[spec.id].states[DEFAULT_KEY[spec.id]], `${spec.id} default`);
  });
});

// A flat slice fell back to the default for an unknown value; so does a group (normalize). A state with a stranger inside is not
// a throw, and it is the clean emission (the default's, or manual's zero insets for junk insets in manual).
describe('a corrupted value falls back to the default of the field, as it did', () => {
  it.each(SLICES9A.flatMap((s) => BAD_KEYS[s.id].map((key) => [s.id, key, s] as const)))('%s %s is the all-defaults emission', (_id, key, spec: SliceSpec9a) => {
    expect(() => emitKey(spec, key)).not.toThrow();
    expectSame(emitKey(spec, key), FROZEN.slices[spec.id].states[key], key);
    // junk insets in manual are the zero insets of manual, not of auto; every other corrupted state is the default emission
    const clean = key === 'bad-manual' ? viewportKey('manual', [0, 0, 0, 0]) : DEFAULT_KEY[spec.id];
    expectSame(emitKey(spec, key), FROZEN.slices[spec.id].states[clean], `${key} is the clean emission`);
  });
});

describe('typography: the frozen values of a field do not depend on the other fields', () => {
  it('the families, the master and the line height each write their own variables only', () => {
    const base = frozenVars('typography', TYPOGRAPHY_STATES[0].key);
    for (const s of TYPOGRAPHY_STATES.filter((x) => !(BAD_KEYS.typography as readonly string[]).includes(x.key) && x.key !== 'custom' && x.key !== 'mono')) {
      const e = frozenVars('typography', s.key);
      const changed = Object.keys(e).filter((v) => e[v] !== base[v]);
      const own = [
        ...(s.font !== 'system' ? ['--ai-font-sans'] : []),
        ...(s.mono !== 'system' ? ['--ai-font-mono'] : []),
        ...(s.master !== 16 ? MASTER_VARS.filter((v) => e[v] !== base[v]) : []),
        ...(s.lh !== 1.5 ? ['--ai-line-height'] : []),
      ];
      expect(changed.sort(), s.key).toEqual([...new Set(own)].sort());
    }
  });

  it('the master drives the ladder: for every master the five ladder variables are fontSizeVariables(master), and control sm, md, lg are the ladder xs, md, lg', () => {
    for (const master of MASTER_GRID) {
      const e = frozenVars('typography', `master:${master}`);
      expect(e['--ai-font-size-base'], `${master}`).toBe(`${master}px`);
      const ladder = fontSizeVariables(master);
      for (const [name, value] of Object.entries(ladder)) expect(e[name], `${master} ${name}`).toBe(value);
      expect(e['--ai-font-size-control-sm'], `${master}`).toBe(ladder['--ai-font-size-xs']);
      expect(e['--ai-font-size-control-md'], `${master}`).toBe(ladder['--ai-font-size-md']);
      expect(e['--ai-font-size-control-lg'], `${master}`).toBe(ladder['--ai-font-size-lg']);
      // and the live emission, in the shape the slice has now
      expect(emitKey(TYPOGRAPHY_SPEC, `master:${master}`)['--ai-font-size-base']).toBe(`${master}px`);
    }
  });
});

describe('viewport: the frozen forms', () => {
  it('none ignores the numbers, manual writes them as they are, auto keeps them as a minimum under the platform value', () => {
    for (const t of TUPLES) {
      expectSame(emitKey(VIEWPORT_SPEC, viewportKey('none', t)), FROZEN.slices.viewport.states[viewportKey('none', [0, 0, 0, 0])], `none ${t}`);
      const manual = emitKey(VIEWPORT_SPEC, viewportKey('manual', t));
      expect(Object.values(manual), `manual ${t}`).toEqual(t.map((n) => `${n}rem`));
      const auto = emitKey(VIEWPORT_SPEC, viewportKey('auto', t));
      expect(auto['--ai-viewport-inset-right'], `auto ${t}`).toBe(`max(env(safe-area-inset-right, 0px), ${t[1]}rem)`);
      expect(auto['--ai-viewport-inset-top'], `auto ${t}`).toBe(`max(env(titlebar-area-height, 0px), env(safe-area-inset-top, 0px), ${t[0]}rem)`);
    }
  });

  it('junk insets (a negative, a NaN, an Infinity, a missing number) are zero in auto and in manual, as the flat slice clamped them', () => {
    expect(Object.values(emitKey(VIEWPORT_SPEC, 'bad-manual'))).toEqual(['0rem', '0rem', '0rem', '0rem']);
    expect(emitKey(VIEWPORT_SPEC, 'bad-auto')['--ai-viewport-inset-top']).toContain(', 0rem)');
    expect(emit(VIEWPORT_SPEC, stateOfKey(VIEWPORT_SPEC, 'no-mode'))['--ai-viewport-inset-right']).toContain('env(safe-area-inset-right');
  });
});

describe('livingColor: the frozen terms', () => {
  it('off is 0s and linear whatever the duration; on is a multiple of the slow tier, the loop easing the theme easing', () => {
    for (const d of [6, 8]) expect(emitKey(LIVING_SPEC, livingKey('off', d))).toEqual({ '--ai-living-color-duration': '0s', '--ai-living-color-easing': 'linear' });
    for (const d of DURATION_GRID) {
      const e = emitKey(LIVING_SPEC, livingKey('on', d));
      const term = /^calc\(var\(--ai-duration-slow\) \* (\d+(?:\.\d+)?)\)$/.exec(e['--ai-living-color-duration']);
      expect(term, e['--ai-living-color-duration']).not.toBeNull();
      // the factor is rounded to 3 decimals; at the default slow tier (380 ms) the loop lasts `duration` seconds
      expect(Math.abs(Number(term![1]) * 380 - d * 1000)).toBeLessThan(0.5);
      expect(e['--ai-living-color-easing']).toBe('var(--ai-easing)');
    }
  });
});

describe('density: none of the three uses the spacing scale, so a density shift never names them', () => {
  it('at no shift, density `normal`, the three slices emit the frozen values (a zero shift is the identity)', () => {
    const d = densityShift(0) as Record<string, unknown>;
    for (const spec of SLICES9A) {
      expectSame(defaultEmitted(spec), FROZEN.slices[spec.id].states[DEFAULT_KEY[spec.id]], `${spec.id} at density normal`);
      expect(d[spec.id], `${spec.id} names no density patch`).toBeUndefined();
    }
  });
});
