/**
 * #1308 step 7, batch 8 (Tooltip, Viewer): the frozen baseline.
 *
 * Contract (the #1308 step 7 comment, "Contract for every batch", item 1, the batch 8 brief and the owner ruling of 2026-12-18,
 * "keep the literals, group the choice"): the emitted variable NAMES and VALUES of each slice are unchanged by the conversion,
 * for every state, proven against `fixtures/slicesPre1308s7h.json` (captured at f6a9ff7, the two slices still flat; see its
 * generator for provenance). Neither slice uses the spacing scale, so nothing about them moves under `densityShift`.
 *
 * This file passes before AND after the conversion: the state is built in whichever shape the registered slice has
 * (`stateOfKey`), the oracle is the fixture. Values compare with `var(--x, fallback)` fallbacks ignored (the literal fallbacks of
 * the `light`, `accent` and `plain` colours go in step 7; names and values are what the baseline pins) and with a decimal literal
 * rounded to nine places (the same length written two ways in floating point is the same value).
 */
import { describe, it, expect } from 'vitest';
import baseline from './fixtures/slicesPre1308s7h.json';
import { densityShift } from '../theme/densityShift';
import { evalTokens, sliceOf } from './testUtils/spacingFields';
import {
  DEFAULT_KEY, SLICES8, STEP_ROWS, TOOLTIP_BAD, TOOLTIP_SPEC, TOOLTIP_STATES, VIEWER_BAD, VIEWER_SPEC, VIEWER_STATES,
  defaultEmitted, emit, emitKey, tooltipKey, viewerKey,
} from './testUtils/slicesBatch8';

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
    expect(Object.keys(FROZEN.slices).sort()).toEqual(['tooltip', 'viewer']);
    expect(Object.keys(FROZEN.slices.tooltip.states).sort()).toEqual([...TOOLTIP_STATES.map((s) => s.key), ...TOOLTIP_BAD].sort());
    expect(Object.keys(FROZEN.slices.viewer.states).sort()).toEqual([...VIEWER_STATES.map((s) => s.key), ...VIEWER_BAD].sort());
    expect(TOOLTIP_STATES).toHaveLength(9);
    expect(VIEWER_STATES).toHaveLength(6);
    for (const spec of SLICES8) {
      for (const [key, e] of Object.entries(FROZEN.slices[spec.id].states)) expect(Object.keys(e.vars).sort(), `${spec.id} ${key}`).toEqual([...spec.variables].sort());
    }
  });

  it('pins the facts the audit and the owner ruling name: the three tooltip themes, the paddings, the font sizes, the viewer caption', () => {
    const t = (theme: string, size = 'md') => FROZEN.slices.tooltip.states[tooltipKey(theme, size)].vars;
    // dark keeps the literals
    expect(t('dark')['--ai-tooltip-bg']).toBe('#111827');
    expect(t('dark')['--ai-tooltip-color']).toBe('#ffffff');
    // light and accent are palette variables
    expect(canon(t('light')['--ai-tooltip-bg'])).toBe('var(--ai-color-surface)');
    expect(canon(t('light')['--ai-tooltip-color'])).toBe('var(--ai-color-text)');
    expect(canon(t('accent')['--ai-tooltip-bg'])).toBe('var(--ai-color-accent)');
    expect(canon(t('accent')['--ai-tooltip-color'])).toBe('var(--ai-color-on-accent)');
    // the padding is two control-unit lengths, the radius a palette step, the font size a typography step
    expect(t('dark')['--ai-tooltip-padding']).toBe(
      'calc(var(--ai-unit-control) * var(--ai-scale) * var(--ai-scale-md) * 0.1875) calc(var(--ai-unit-control) * var(--ai-scale) * var(--ai-scale-md) * 0.3125)',
    );
    expect(t('dark')['--ai-tooltip-border-radius']).toBe('var(--ai-radius-sm)');
    expect(t('dark', 'sm')['--ai-tooltip-font-size']).toBe('var(--ai-font-size-xs)');
    expect(t('dark', 'md')['--ai-tooltip-font-size']).toBe('var(--ai-font-size-sm)');
    expect(t('dark', 'lg')['--ai-tooltip-font-size']).toBe('var(--ai-font-size-sm)');
    const v = (nav: string, caption: string) => FROZEN.slices.viewer.states[viewerKey(nav, caption)].vars;
    expect(v('md', 'plain')['--ai-viewer-caption-bg']).toBe('transparent');
    expect(canon(v('md', 'plain')['--ai-viewer-caption-color'])).toBe('var(--ai-color-text)');
    expect(v('md', 'contrast')['--ai-viewer-caption-bg']).toBe('rgba(0, 0, 0, 0.75)');
    expect(v('md', 'contrast')['--ai-viewer-caption-color']).toBe('#ffffff');
    expect(v('md', 'plain')['--ai-viewer-nav-button-size']).toBe('calc(var(--ai-unit-control) * var(--ai-scale) * var(--ai-scale-md) * 1.375)');
    // at scale 1 the nav button is 2.75rem at md; the tooltip padding 0.375rem x 0.625rem
    expect(FROZEN.slices.viewer.states[viewerKey('md', 'plain')].evaluated['1']['--ai-viewer-nav-button-size']![0]).toBeCloseTo(2.75, 9);
    const pad = FROZEN.slices.tooltip.states[tooltipKey('dark', 'md')].evaluated['1']['--ai-tooltip-padding']!;
    expect(pad[0]).toBeCloseTo(0.375, 9);
    expect(pad[1]).toBeCloseTo(0.625, 9);
  });

  it('records neither slice under densityShift before the change (they were flat)', () => {
    expect(FROZEN.densityShiftNames).toEqual([]);
  });
});

describe.each(SLICES8)('$id: the emission of every state is the frozen one', (spec) => {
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
    expectSame(defaultEmitted(spec), FROZEN.slices[spec.id].states[DEFAULT_KEY[spec.id]], `${spec.id} default`);
  });

  it('a state with nothing in it is the default', () => {
    expectSame(emit(spec, {}), FROZEN.slices[spec.id].states[DEFAULT_KEY[spec.id]], `${spec.id} empty state`);
  });
});

// The flat slices fell back to the default for an unknown value; so does a group (normalize). A state with a stranger inside is
// not a throw.
describe('a corrupted value falls back to the default of the field, as it did', () => {
  it.each([...TOOLTIP_BAD])('tooltip %s is the all-defaults emission', (key) => {
    expect(() => emitKey(TOOLTIP_SPEC, key)).not.toThrow();
    expectSame(emitKey(TOOLTIP_SPEC, key), FROZEN.slices.tooltip.states[key], key);
    expectSame(emitKey(TOOLTIP_SPEC, key), FROZEN.slices.tooltip.states[DEFAULT_KEY.tooltip], `${key} is the default`);
  });

  it.each([...VIEWER_BAD])('viewer %s is the all-defaults emission', (key) => {
    expect(() => emitKey(VIEWER_SPEC, key)).not.toThrow();
    expectSame(emitKey(VIEWER_SPEC, key), FROZEN.slices.viewer.states[key], key);
    expectSame(emitKey(VIEWER_SPEC, key), FROZEN.slices.viewer.states[DEFAULT_KEY.viewer], `${key} is the default`);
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

  it('a choice with a stranger inside (a number, a case change, a word) is the default option', () => {
    for (const bad of [7, 'DARK', 'solid', null, undefined, {}]) {
      const d = sliceOf('tooltip').defaultState as Record<string, unknown>;
      const grouped = typeof d.theme === 'object';
      const state = { ...d, theme: grouped ? { theme: bad } : bad };
      expectSame(emit(TOOLTIP_SPEC, state), FROZEN.slices.tooltip.states[DEFAULT_KEY.tooltip], `tooltip theme ${String(bad)}`);
      const v = sliceOf('viewer').defaultState as Record<string, unknown>;
      const vGrouped = typeof v.captionStyle === 'object';
      const vState = { ...v, captionStyle: vGrouped ? { style: bad } : bad };
      expectSame(emit(VIEWER_SPEC, vState), FROZEN.slices.viewer.states[DEFAULT_KEY.viewer], `viewer caption ${String(bad)}`);
    }
  });
});

describe('the frozen values of a field do not depend on the other fields of the slice', () => {
  it('Tooltip: the colour variables are those of the theme alone, the padding and font size those of the size alone', () => {
    for (const { key, theme, size } of TOOLTIP_STATES) {
      const e = FROZEN.slices.tooltip.states[key].vars;
      const themeOnly = FROZEN.slices.tooltip.states[tooltipKey(theme, 'md')].vars;
      const sizeOnly = FROZEN.slices.tooltip.states[tooltipKey('dark', size)].vars;
      for (const v of ['--ai-tooltip-bg', '--ai-tooltip-color']) expect(e[v], `${key} ${v}`).toBe(themeOnly[v]);
      for (const v of ['--ai-tooltip-padding', '--ai-tooltip-font-size']) expect(e[v], `${key} ${v}`).toBe(sizeOnly[v]);
      expect(e['--ai-tooltip-border-radius'], key).toBe('var(--ai-radius-sm)');
    }
  });

  it('Viewer: the nav button size and the caption variables are independent', () => {
    for (const { key, nav, caption } of VIEWER_STATES) {
      const e = FROZEN.slices.viewer.states[key].vars;
      expect(e['--ai-viewer-nav-button-size'], key).toBe(FROZEN.slices.viewer.states[viewerKey(nav, 'plain')].vars['--ai-viewer-nav-button-size']);
      for (const v of ['--ai-viewer-caption-bg', '--ai-viewer-caption-color']) expect(e[v], `${key} ${v}`).toBe(FROZEN.slices.viewer.states[viewerKey('md', caption)].vars[v]);
    }
  });
});

describe('density: neither slice uses the spacing scale, so a density shift never names them', () => {
  it('at no shift, density `normal`, the two slices emit the frozen values (a zero shift is the identity)', () => {
    const d = densityShift(0) as Record<string, unknown>;
    for (const spec of SLICES8) {
      const slice = sliceOf(spec.id);
      const patch = d[spec.id];
      const landed = patch === undefined ? slice.defaultState : slice.applyPatch!(slice.defaultState as never, patch as never);
      expectSame(slice.getCSSVariables(landed as never) as Record<string, string>, FROZEN.slices[spec.id].states[DEFAULT_KEY[spec.id]], `${spec.id} at density normal`);
    }
  });
});
