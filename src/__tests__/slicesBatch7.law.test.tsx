/**
 * #1308 step 7, batch 7 (RadioGroup, Slider): the two slices become grouped. The highest-risk batch: Slider couples the thumb's
 * shape and size in one sum, and both slices have the most consumers.
 *
 * Contract (#1308 step 7 comment, "Contract for every batch", items 1-3, and the batch 7 brief). Oracle for every expected value:
 * `fixtures/slicesPre1308s7g.json`, the emission of the flat slices at 6660b33, and the rulings:
 *   - RadioGroup: `gap` is a spacing group of two sites (D1: it moves with `densityShift`), `dotSize` a `scaleGroup` of the control
 *     domain with two sites (dot and inner dot) on the `step` axis (no density move).
 *   - Slider: `trackHeight` a thickness-domain step group; the thumb ONE coupled `sumGroup` tagged by the shape (`round | cap`),
 *     each case carrying the size ladder, owning thumb-size, -width, -height, -radius, -face and -face-vertical; `detents` a
 *     `choiceGroup` off | on. No spacing site, so nothing of Slider moves under `densityShift`.
 *
 *   NEW COMBINATOR? NO. The sum carries it: each case holds `size` as a bare step, a `leafGroup` of a control-domain `scaleGroup`
 *   (sites thumb-size, -width, -height, factors 0.5625 for the round case and 0.5625, 0.5625 x 0.6, 0.5625 x 1.2 for the cap),
 *   plus a `constGroup` for radius / face / face-vertical. These are the pieces Avatar and Progress already use.
 *
 *   THE SUM (the rule these tests state): `thumb` = `{ shape: 'round', size }` | `{ shape: 'cap', size }`. Both cases carry a
 *   size, so a shift of `size` acts on both fibers, clamped by the Size3 chain, and NEVER changes the tag; a `set` is the whole
 *   value, so a flip carries the size with it (the editor builds `{ shape, size }`: checked below). An unknown tag is the default
 *   value whole, `{ shape: 'round', size: 'md' }` (a deliberate change: the flat slice treated every shape but `cap` as round and
 *   kept the size; a stored flat state is rejected by the strict schema anyway, so only a corrupted grouped value reaches it).
 *
 * The comparison ignores `var()` fallbacks and rounds a decimal to nine places (`0.5625 * 0.6` in floating point is
 * `0.33749999999999997`; the same length written `0.3375` is the same value); see the baseline test.
 *
 * Nothing here is read from the grouped code. The group names, the tag key, the leaves and the `<id>Grouped` exports are the test
 * author's API choices; see `testUtils/slicesBatch7.ts`.
 *
 * CALL SITES the implementer must move (they build flat patches, read the old flat state or import the old exports; the tests that
 * did are updated in this commit, the source is not):
 *  - `Form/RadioGroup.tsx:15,54,110`: `overrides?: Partial<RadioGroupSliceState>` becomes the patch type, and
 *    `getSparseVariables(RadioGroupThemeSlice, { dotSize: size, ...overrides })` becomes `{ dotSize: setTo({ step: size }),
 *    ...overrides }` through `useInstanceScopedOverrides(radioGroupGrouped, ...)` (a shift of `gap` or `dotSize` is relative to the
 *    theme provider's state; the prop `size` is the constant the instance writes first, and `overrides.dotSize` wins over it).
 *  - `Form/Slider.tsx:14,90,174` and `Form/RangeSlider.tsx:14,75,139`: the `overrides` prop type (`Partial<SliderSliceState>`) and
 *    `getSparseVariables(SliderThemeSlice, overrides ?? {})` -> the patch type and the instance-scoped hook.
 *  - `Form/sliderStyles.ts:48,94,96`: `var(--ai-slider-detents, transparent)`, `var(--ai-slider-thumb-face..., var(--ai-color-surface,
 *    #ffffff))`, `var(--ai-slider-thumb-radius, 50%)` hold literal fallbacks of slice variables; they go (checked below). The other
 *    hex literals of that file (`#d1d5db`, `#3b82f6` for the track and the thumb border) are palette fallbacks, not slice
 *    variables, and are not part of this step's scan.
 *  - `ThemeEditor/sliceEditorControls.tsx:69-72,917-1006`: `radiogroup` (flat `onChange({ ...state, gap })`, `dotSize`) and `slider`
 *    (`trackHeight`, `thumbSize`, `thumbShape`, `detents: val === 'on'`) emit patches through the moves; the imports of
 *    `RadioGroupSliceState`, `SliderSliceState`. The five exported types `RadioGroupGap`, `RadioGroupDotSize`, `SliderTrackHeight`,
 *    `SliderThumbSize`, `SliderThumbShape` STAY exported with the same members (the scale tests import them).
 *  - `theme/registerThemeSlices.ts:17,18,104,105` (the two `*ThemeSlice` object literals stay exported), `src/index.ts:120,125`, the
 *    manifest (`Partial<XSliceState>` prop types are regenerated, `ai-docs/manifest/form-controls.json`).
 *  - `demo/App.tsx`: `overrides={{ detents: true }}` (:2813), `overrides={{ thumbShape: 'cap', detents: true }}` (:2932),
 *    `overrides={{ thumbShape: 'cap' }}` (:2936), `overrides={{ thumbShape: 'cap', detents: true }}` (:2939) become grouped patches
 *    (`{ detents: setTo({ mode: 'on' }), thumb: setTo({ shape: 'cap', size: 'md' }) }`); the two prose labels (:2811, :2931) quote
 *    the old shape and follow. `demo/demoSources.generated.json` is regenerated.
 *  - Tests moved in this commit: `sliderShapeOrientation.test` (the slice half), `scaleThickness.law` (Slider face, `fieldVars`),
 *    `scaleSlices2b.pinned` (x6), `scaleLadderScan.law` (three register entries), `scaleControl.law` (the sparse-key case),
 *    `scaleControlWiring` (the CSP initial state), `testUtils/controlFields` (three rows; a row's `base` now nests per group),
 *    `testUtils/spacingFields` (RadioGroup gap), and the pinning lists (`groupedSlice.law`, `fold.slices.law`, `moves.law`,
 *    `themeSnapshot.schema.law`, `closedTerm.law`, `groupedSliceArbs`). The frozen `borderModePre1289.json` (references to
 *    `--ai-slider-detents`, `-thumb-face`, `-thumb-radius`) is untouched: those names must not change.
 *
 * Laws: the patch algebra of a grouped slice (set / shift / strict schema), the group emission contract, the step axis and the
 * spacing axis (D1), the sum's per-fiber algebra. These tests fail until the slices are grouped; the baseline test passes before
 * and after.
 *
 * MUTATION PROOFS (plausible misreadings, and the test that catches each; planted against the implementation once it exists and
 * recorded here by the run):
 *  M1  RadioGroup's two gap sites swapped or a factor changed (2.5 / 1.25), or the dot and inner dot swapped -> the baseline, "every
 *      value emits the frozen value".
 *  M2  the gap on the control unit, or the dot size on the space unit -> "every site reads its unit".
 *  M3  the gap on the step axis (it would not move), or the dot size on the spacing axis (it would) -> "the axis of each group",
 *      "densityShift names RadioGroup by its gap only".
 *  M4  a density shift that moves Slider (a spacing site slipped in) -> "densityShift names no Slider group".
 *  M5  an override of one group writes a sibling's variables (the gap patch writing the dot, a thumb patch writing the track) ->
 *      "a constant writes only its own variables", "the groups are independent".
 *  M6  RadioGroup's `size` prop no longer drives the dot, or `overrides.dotSize` no longer wins over it -> "RadioGroup: size and
 *      overrides.dotSize".
 *  M7  a shift override resolved against the slice default, not the theme provider's state (`getSparseVariables` kept) -> "a shift
 *      override is relative to the theme provider's state" (RadioGroup, Slider, RangeSlider).
 *  M8  the cap not narrower and taller than the round thumb, or width and height read from size alone -> the baseline's thumb states.
 *  M9  the tag moved by a shift (a shift of the size turns round into cap, or the reverse) -> "a shift never changes the tag".
 *  M10 a shift reaching only one fiber (the cap's size does not shift) -> "a shift of the size acts on both shapes".
 *  M11 normalize not per fiber (a stray key kept, the size lost across a flip, a bad size not the default) -> "normalize is per fiber".
 *  M12 an unknown tag not the default whole (a `square` shape becoming cap, or keeping its size) -> "an unknown tag is the default".
 *  M13 the cap's size on a different ladder (Size5) or `none` allowed -> "the strict schema is a union of the two shapes".
 *  M14 a case owning other variables than the other (the cap without a radius or a face) -> "both shapes own the six thumb variables".
 *  M15 detents `on` writes transparent, `off` writes the tick colour, or junk (`true`, `'yes'`) reads as on -> "detents".
 *  M16 a shift defined on detents or a bare shift on the thumb sum -> "no shift on a choice, none on the whole sum".
 *  M17 the track height on the control unit (or the thumb on the thickness unit) -> "every site reads its unit".
 *  M18 a flat key still accepted by the patch schema or a saved theme (`thumbShape`, `detents: true`, `trackHeight: 'lg'`, `gap:
 *      'lg'`) -> "flat keys are rejected".
 *  M19 a hand-written `getCSSVariables` / `fieldVars` / `XCSSVariables` left in a slice file, or `sumGroup` / `choiceGroup` /
 *      `scaleGroup` / `spacingGroup` not used where the ruling names them -> the construction scans.
 *  M20 the literal fallbacks kept (`#3b82f6`, `#ffffff` in the slice, `var(--ai-slider-detents, transparent)` in the styles) -> "no
 *      literal fallback".
 *  M21 a component keeping the flat override type or reading the old keys (Slider, RangeSlider, RadioGroup) -> "the component reads
 *      the group variables", "the old flat override writes nothing".
 *  M22 the editor flipping the shape back to the default size, or writing a flat key -> "Theme Editor".
 *  M23 a clamp off by one at either end of the size chain, or a chain with `none` -> "a shift clamps".
 *  M24 a corrupted stored value not the default (an unknown size under a cap, an unknown track height) -> the baseline's corrupted
 *      cases and "normalize is per fiber".
 *  M25 the grouped export, the default state or the exported `get<Name>Variables` helper missing -> "keeps the exported helpers".
 *
 * MUTATION RUN (against f61b5cb, this file plus slicesBatch7.baseline.test.ts, each mutation planted in src and reverted; failed
 * tests in brackets): M1 [42] M2 [41] M3 [6] M4 [2] M5 [9] M6 [2] M7 [3] M8 [36] M9 [7] M10 [6] M11 [1] M12 [6] M13 [4]
 * M14 [suite fails to build] M15 [52] M16 [1] M17 [64] M18 [5] M19 [1] M20 [1] M21 [4] M22 [2] M23 [5] M24 [2] M25 [1]. All 25 caught.
 * Three first plantings were equivalent mutants or unreachable, and were re-aimed: M10 as a guard on `shiftField` only (no test
 * reached it, so the move test "the move `shift` of the size field" was added; planted there it fails 1), M16 as a disabled
 * `noShift` (the same refusal lives in the strict schema and the chain-less patch ops, so the real fault is a sum that has a chain)
 * and M23 as one of the two clamps (`patchOps` and `stepChain.at` both clamp, so both are planted together).
 */
import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { render, renderHook, act, cleanup, screen, fireEvent, within } from '@testing-library/react';
import { useState, type ReactElement, type ReactNode } from 'react';
import { z } from 'zod';
import baseline from './fixtures/slicesPre1308s7g.json';
import { ThemeProvider, useTheme } from '../theme/themeContext';
import { densityShift, applyDensityShift } from '../theme/densityShift';
import { setTo, shift } from '../theme/patchAlgebra';
import { isThemeSnapshotLike } from '../theme/themePersistence';
import type { GroupedSlice, GroupDefs } from '../theme/groupedSlice';
import type { ThemeSliceContext } from '../theme/slice';
import { rootVar } from './testUtils/documentStyles';
import { SLICE_EDITOR_CONTROLS } from '../components/ThemeEditor/sliceEditorControls';
import { landEditorChange } from './testUtils/landEditorChange';
import {
  DETENT_MODES, RADIOGROUP_SPEC, S3, S5, SHAPES, SLICES7, SLIDER_SPEC, STEP_ROWS, THUMB_TAG, THUMB_VARS, groupedState, radioKey, rowOf,
  sliceOf, sliderKey, stepValue, thumbValue, type SliceSpec7, type StepRow,
} from './testUtils/slicesBatch7';
import * as RadioGroupMod from '../components/Form/RadioGroupSlice';
import * as SliderMod from '../components/Form/SliderSlice';
import { RadioGroup } from '../components/Form/RadioGroup';
import { Slider } from '../components/Form/Slider';
import { RangeSlider } from '../components/Form/RangeSlider';

if (typeof window !== 'undefined' && !window.ResizeObserver) {
  class ResizeObserverMock {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  window.ResizeObserver = ResizeObserverMock as never;
  (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = ResizeObserverMock;
}

const proto = HTMLElement.prototype as { getAnimations?: () => Animation[] };
const originalGetAnimations = proto.getAnimations;
beforeEach(() => { proto.getAnimations = () => []; });
afterEach(() => {
  cleanup();
  document.documentElement.removeAttribute('style');
  if (originalGetAnimations) proto.getAnimations = originalGetAnimations;
  else delete proto.getAnimations;
});

interface Frozen { slices: Record<string, { states: Record<string, { vars: Record<string, string> }> }> }
const FROZEN = baseline as unknown as Frozen;
/** `var(--x, fallback)` -> `var(--x)`, and a decimal rounded to nine places (see the baseline test). */
const canon = (v: string): string => v.replace(/var\((--[\w-]+),[^()]*\)/g, 'var($1)').replace(/\d+\.\d+/g, (n) => String(Number(Number(n).toFixed(9))));
const sorted = (xs: readonly string[]): string[] => [...xs].sort();
const frozenState = (id: string, key: string): Record<string, string> => FROZEN.slices[id].states[key].vars;
/** The frozen value of one variable of a single-step row, for one value of the row's field. */
const frozenOf = (row: StepRow, value: string, variable: string): string => canon(frozenState(row.slice.id, row.frozenKey(value))[variable]);
/** The frozen value of a thumb variable, for a shape and a size. */
const frozenThumb = (shape: string, size: string, variable: string): string => canon(frozenState('slider', sliderKey('md', shape, size, 'off'))[variable]);
const frozenDetents = (mode: string): string => canon(frozenState('slider', sliderKey('md', 'round', 'md', mode))['--ai-slider-detents']);

function expectValue(actual: unknown, expected: string, label: string): void {
  expect(actual, `${label}: is written`).toBeDefined();
  expect(canon(String(actual)), label).toBe(expected);
}
function expectRow(vars: Record<string, unknown>, row: StepRow, value: string, label: string): void {
  for (const v of row.variables) expectValue(vars[v], frozenOf(row, value, v), `${label} ${v}`);
}
function expectThumb(vars: Record<string, unknown>, shape: string, size: string, label: string): void {
  for (const v of THUMB_VARS) expectValue(vars[v], frozenThumb(shape, size, v), `${label} ${v}`);
}

const MODS: Record<string, Record<string, unknown>> = { radiogroup: RadioGroupMod, slider: SliderMod };
const groupedOf = (s: SliceSpec7): GroupedSlice<GroupDefs> => MODS[s.id][s.groupedExport] as GroupedSlice<GroupDefs>;

const SRC = path.join(__dirname, '..');
/** The file with comments stripped (a scan sees only executable text). */
const stripComments = (src: string): string => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:\\'"`])\/\/.*$/gm, '$1');
const read = (file: string): string => stripComments(fs.readFileSync(path.join(SRC, 'components', file), 'utf8'));

const ctxWith = (s: SliceSpec7, state: unknown): ThemeSliceContext => ({ sliceStates: { [s.id]: state } }) as unknown as ThemeSliceContext;
const defaultState = (s: SliceSpec7): Record<string, unknown> => sliceOf(s.id).defaultState as Record<string, unknown>;
const other = (row: StepRow): string => (row.values[row.values.length - 1] === row.def ? row.values[0] : row.values[row.values.length - 1]);
const DEFAULTS: Record<string, Record<string, unknown>> = {
  radiogroup: { gap: { step: 'md' }, dotSize: { step: 'md' } },
  slider: { trackHeight: { step: 'md' }, thumb: { shape: 'round', size: 'md' }, detents: { mode: 'off' } },
};

// ------------------------------------------------------------------------------------------------ construction
describe.each(SLICES7)('$id: the slice is built by defineGroupedSlice', (s) => {
  it('exports its grouped slice, its groups in order, with the defaults the flat slice had', () => {
    const g = groupedOf(s);
    expect(g, `${s.groupedExport} must be exported from ${s.sliceFile}`).toBeDefined();
    expect(g.id).toBe(s.id);
    expect(Object.keys(g.groups)).toEqual(s.groups);
    expect(g.defaultState).toEqual(DEFAULTS[s.id]);
  });

  it('the groups own exactly the slice\'s variables, each variable once', () => {
    const g = groupedOf(s);
    const owned = Object.values(g.groups).flatMap((grp) => [...grp.vars]);
    expect(sorted(owned)).toEqual(sorted(s.variables));
    expect(new Set(owned).size).toBe(owned.length);
  });

  it('the registered ThemeSlice is the grouped one: sparse variables, moves, a strict patch schema, a derived field map', () => {
    const slice = sliceOf(s.id);
    expect(slice.defaultState).toEqual(DEFAULTS[s.id]);
    expect(typeof slice.sparseVariables).toBe('function');
    expect(typeof slice.compileMoves).toBe('function');
    expect(typeof slice.normalizePatch).toBe('function');
    expect(typeof slice.patchSchema).toBe('function');
    expect(Object.keys(slice.fieldVars ?? {})).toEqual(s.groups);
    const g = groupedOf(s);
    for (const name of s.groups) expect(sorted(slice.fieldVars?.[name] ?? []), `${s.id}.${name}`).toEqual(sorted([...g.groups[name].vars]));
  });

  it('the slice file holds no hand-written getCSSVariables, no fieldVars, no XCSSVariables interface, and exports the ThemeSlice object literal (M19)', () => {
    const src = read(s.sliceFile);
    expect(src).toMatch(/defineGroupedSlice\s*\(/);
    expect(src).not.toMatch(/\bfieldVars\s*:/);
    expect(src).not.toMatch(/\bgetCSSVariables\s*:\s*(?!\w+\.theme)/);
    expect(src).not.toMatch(/interface\s+\w*CSSVariables\b/);
    expect(src).toMatch(new RegExp(`export const ${s.themeExport}\\b`));
    expect(src).toMatch(new RegExp(`id:\\s*'${s.id}'`));
  });

  it('keeps the exported helpers a component and a test call: the default state and the variable getter (M25)', () => {
    const mod = MODS[s.id];
    expect(mod[`default${s.name}State`], `default${s.name}State`).toEqual(DEFAULTS[s.id]);
    const getter = mod[`get${s.name}Variables`] as (state?: unknown) => Record<string, string>;
    const key = s.id === 'radiogroup' ? radioKey('md', 'md') : sliderKey('md', 'round', 'md', 'off');
    const want = FROZEN.slices[s.id].states[key].vars;
    for (const out of [getter(), getter(DEFAULTS[s.id])]) {
      expect(sorted(Object.keys(out))).toEqual(sorted(s.variables));
      for (const [name, raw] of Object.entries(want)) expect(canon(out[name]), name).toBe(canon(raw));
    }
  });
});

describe('the kinds are used where the ruling names them (M19)', () => {
  it('RadioGroupSlice builds its gap with spacingGroup and its dot size with scaleGroup', () => {
    const src = read('Form/RadioGroupSlice.tsx');
    expect(src).toMatch(/from\s+'\.\.\/\.\.\/theme\/groups\/spacingGroup'/);
    expect(src).toMatch(/spacingGroup\s*\(/);
    expect(src).toMatch(/from\s+'\.\.\/\.\.\/theme\/groups\/scaleGroup'/);
    expect(src).toMatch(/scaleGroup\s*\(/);
  });

  it('SliderSlice builds its thumb with sumGroup, its detents with choiceGroup and its track on the shared step kinds', () => {
    const src = read('Form/SliderSlice.tsx');
    expect(src).toMatch(/from\s+'\.\.\/\.\.\/theme\/groups\/sumGroup'/);
    expect(src).toMatch(/sumGroup\s*\(/);
    expect(src).toMatch(/from\s+'\.\.\/\.\.\/theme\/groups\/choiceGroup'/);
    expect(src).toMatch(/choiceGroup\s*\(/);
    expect(src).toMatch(/(stepGroup|scaleGroup)\s*\(/);
  });
});

// ------------------------------------------------------------------------------------------------ single-step groups
describe.each(STEP_ROWS)('$title: a size group of the ladder', (row) => {
  const g = () => groupedOf(row.slice);
  const slice = () => sliceOf(row.slice.id);

  it('owns exactly its variables and emits the frozen value of each, for every step (M1, M24)', () => {
    expect(sorted([...g().groups[row.group].vars])).toEqual(sorted(row.variables));
    for (const value of row.values) {
      const emitted = g().emit(groupedState(row, value) as never) as Record<string, string>;
      expect(sorted(Object.keys(emitted)), value).toEqual(sorted(row.slice.variables));
      expectRow(emitted, row, value, `${row.title}=${value}`);
    }
  });

  it('the ladder is exactly the steps, with no `none`, and the default is the flat default', () => {
    const schema = g().groups[row.group].schema(z) as unknown as { safeParse: (x: unknown) => { success: boolean } };
    for (const v of row.values) expect(schema.safeParse({ step: v }).success, v).toBe(true);
    for (const bad of ['none', 'hairline', '', 'MD', '30rem', ...(row.values.length === 3 ? ['xs', 'xl'] : [])]) expect(schema.safeParse({ step: bad }).success, bad).toBe(false);
    expect(schema.safeParse({ step: row.def, extra: 1 }).success).toBe(false);
    expect(g().groups[row.group].defaultValue).toEqual({ step: row.def });
  });

  it('every site reads its unit and no other (M2, M17)', () => {
    const emitted = g().emit(groupedState(row, row.def) as never) as Record<string, string>;
    for (const v of row.variables) {
      expect(emitted[v], v).toContain(`var(--ai-unit-${row.unit})`);
      for (const u of ['space', 'control', 'thickness', 'radius', 'blur', 'alpha'].filter((x) => x !== row.unit)) expect(emitted[v], `${v} ${u}`).not.toContain(`--ai-unit-${u}`);
    }
  });

  it('the axis: the gap is on the spacing axis (it moves with densityShift), the others on the step axis (M3)', () => {
    expect(g().groups[row.group].chain?.axis, row.title).toBe(row.spacing ? 'spacing' : 'step');
  });

  it.each(row.values)('set %s: only the group variables, equal to the frozen values', (value) => {
    const vars = slice().sparseVariables!({ [row.group]: setTo(stepValue(value)) } as never, ctxWith(row.slice, defaultState(row.slice)));
    expect(sorted(Object.keys(vars))).toEqual(sorted(row.variables));
    expectRow(vars, row, value, `set ${value}`);
  });

  it('a constant ignores the theme, the empty override writes nothing, and the moves `set` and `reset` agree with the patches', () => {
    const target = row.values[row.values.length - 1];
    for (const themed of row.values) {
      const vars = slice().sparseVariables!({ [row.group]: setTo(stepValue(target)) } as never, ctxWith(row.slice, groupedState(row, themed)));
      expectRow(vars, row, target, `over ${themed}`);
    }
    expect(slice().sparseVariables!({} as never, ctxWith(row.slice, defaultState(row.slice)))).toEqual({});
    expect(g().compile([g().moves.set(row.group, stepValue(target) as never)])).toEqual({ [row.group]: setTo(stepValue(target)) });
    expect(g().compile([g().moves.set(row.group, stepValue(target) as never), g().moves.reset(row.group)])).toEqual({});
  });

  describe('a relative override (shift) moves the theme one position along the chain, clamped (M23)', () => {
    const chain = row.values;
    const land = (from: string, by: number): string => {
      const out = slice().applyPatch!(groupedState(row, from) as never, { [row.group]: shift(by) } as never) as Record<string, { step: string }>;
      return out[row.group].step;
    };

    it('shift(by) from each position lands by places along, as the value of that step says', () => {
      for (let i = 0; i < chain.length; i++) {
        for (const by of [-2, -1, 1, 2]) {
          const j = i + by;
          if (j < 0 || j > chain.length - 1) continue;
          expect(land(chain[i], by), `${chain[i]} ${by}`).toBe(chain[j]);
          const vars = slice().sparseVariables!({ [row.group]: shift(by) } as never, ctxWith(row.slice, groupedState(row, chain[i])));
          expect(sorted(Object.keys(vars))).toEqual(sorted(row.variables));
          expectRow(vars, row, chain[j], `${chain[i]} ${by}`);
        }
      }
    });

    it('clamps at the top and the bottom whatever the size of the shift', () => {
      for (const from of chain) {
        expect(land(from, 99), `${from} +99`).toBe(chain[chain.length - 1]);
        expect(land(from, -99), `${from} -99`).toBe(chain[0]);
      }
    });

    it('is resolved against the state the context carries', () => {
      const patch = { [row.group]: shift(1) } as never;
      expectRow(slice().sparseVariables!(patch, ctxWith(row.slice, groupedState(row, chain[0]))), row, chain[1], 'from the first position');
      expectRow(slice().sparseVariables!(patch, ctxWith(row.slice, groupedState(row, chain[1]))), row, chain[2], 'from the second position');
    });
  });

  describe('flat keys are rejected (M18)', () => {
    it('the strict patch schema accepts a constant patch of the group and rejects the old flat key and a bare state', () => {
      const schema = slice().patchSchema!(z);
      expect(schema.safeParse({ [row.group]: setTo(stepValue(row.def)) }).success).toBe(true);
      expect(schema.safeParse({ [row.flatField]: row.def }).success, `flat { ${row.flatField}: '${row.def}' }`).toBe(false);
      expect(schema.safeParse({ [row.group]: stepValue(row.def) }).success, 'a bare state in place of a patch').toBe(false);
      expect(schema.safeParse({ nonsense: setTo(stepValue(row.def)) }).success).toBe(false);
    });

    it('a saved theme with the flat key is rejected, one with the group patch is accepted', () => {
      const snap = (x: unknown) => ({ schemaVersion: 1, sliceStates: { [row.slice.id]: x } });
      expect(isThemeSnapshotLike(snap({ [row.flatField]: row.def }))).toBe(false);
      expect(isThemeSnapshotLike(snap({ [row.group]: setTo(stepValue(row.def)) }))).toBe(true);
      expect(isThemeSnapshotLike(snap({ [row.group]: stepValue(row.def) }))).toBe(false);
    });

    it('the flat key writes nothing: normalizePatch drops it, the sparse variables are empty', () => {
      const last = row.values[row.values.length - 1];
      expect(slice().normalizePatch!({ [row.flatField]: last } as never)).toEqual({});
      expect(slice().sparseVariables!({ [row.flatField]: last } as never, ctxWith(row.slice, defaultState(row.slice)))).toEqual({});
    });
  });

  describe('the theme provider writes the group variables at the root', () => {
    it('an initial state of the group reaches :root as the frozen values, and the default as the defaults', () => {
      const value = other(row);
      render(<ThemeProvider initialSliceStates={{ [row.slice.id]: { [row.group]: setTo(stepValue(value)) } } as never}><div>x</div></ThemeProvider>);
      for (const v of row.variables) expectValue(rootVar(v), frozenOf(row, value, v), `${row.title} initial ${v}`);
      cleanup();
      document.documentElement.removeAttribute('style');
      render(<ThemeProvider><div>x</div></ThemeProvider>);
      for (const v of row.variables) expectValue(rootVar(v), frozenOf(row, row.def, v), `${row.title} default ${v}`);
    });

    it('setSliceState with a group patch lands on :root; a flat state is not honoured', () => {
      const wrapper = ({ children }: { children: ReactNode }) => <ThemeProvider>{children}</ThemeProvider>;
      const { result } = renderHook(() => useTheme(), { wrapper });
      const value = other(row);
      act(() => result.current.setSliceState(row.slice.id as never, { [row.group]: setTo(stepValue(value)) } as never));
      for (const v of row.variables) expectValue(rootVar(v), frozenOf(row, value, v), `${row.title} patched ${v}`);
      act(() => result.current.setSliceState(row.slice.id as never, { [row.flatField]: row.def } as never));
      for (const v of row.variables) expectValue(rootVar(v), frozenOf(row, value, v), `a flat patch changes nothing: ${row.title} ${v}`);
    });
  });
});

describe('RadioGroup: the two groups are independent', () => {
  it('a patch of the gap writes the two gap variables only, of the dot size the two dot variables only; both together write all four, each right', () => {
    const slice = sliceOf('radiogroup');
    const gap = rowOf('radiogroup', 'gap');
    const dot = rowOf('radiogroup', 'dotSize');
    const onlyGap = slice.sparseVariables!({ gap: setTo(stepValue('xl')) } as never, ctxWith(RADIOGROUP_SPEC, defaultState(RADIOGROUP_SPEC)));
    expect(sorted(Object.keys(onlyGap)), 'only the gap').toEqual(sorted(gap.variables));
    const onlyDot = slice.sparseVariables!({ dotSize: setTo(stepValue('lg')) } as never, ctxWith(RADIOGROUP_SPEC, defaultState(RADIOGROUP_SPEC)));
    expect(sorted(Object.keys(onlyDot)), 'only the dot').toEqual(sorted(dot.variables));
    const both = slice.sparseVariables!({ gap: setTo(stepValue('xl')), dotSize: setTo(stepValue('lg')) } as never, ctxWith(RADIOGROUP_SPEC, defaultState(RADIOGROUP_SPEC)));
    expect(sorted(Object.keys(both))).toEqual(sorted(RADIOGROUP_SPEC.variables));
    for (const v of RADIOGROUP_SPEC.variables) expectValue(both[v], canon(frozenState('radiogroup', radioKey('xl', 'lg'))[v]), v);
  });
});

// ------------------------------------------------------------------------------------------------ the thumb sum
describe('slider: the thumb is ONE sum over the shape, each case carrying the size ladder', () => {
  const g = groupedOf(SLIDER_SPEC);
  const slice = sliceOf('slider');
  interface SumLike {
    tag: string;
    cases: Array<{ tag: unknown }>;
    patches: { chainFields: Array<{ field: string; axis: string }> };
    normalize: (x: unknown) => unknown;
    schema: (z: unknown) => { safeParse: (x: unknown) => { success: boolean } };
    chain?: unknown;
  }
  const thumb = () => g.groups.thumb as unknown as SumLike & { vars: readonly string[]; defaultValue: unknown };
  const emitOf = (value: unknown) => g.emit({ ...defaultState(SLIDER_SPEC), thumb: value } as never) as Record<string, string>;
  const SIZES = S3;

  it('is a sumGroup: tag `shape`, the two cases in order, a patch algebra of its own, default the round thumb at md (M19)', () => {
    expect(thumb().tag).toBe(THUMB_TAG);
    expect(thumb().cases.map((c) => c.tag)).toEqual(['round', 'cap']);
    expect(thumb().patches).toBeDefined();
    expect(thumb().defaultValue).toEqual({ shape: 'round', size: 'md' });
  });

  it('both shapes own the same six thumb variables, and every (shape, size) emits exactly those, equal to the frozen values (M8, M14)', () => {
    expect(sorted([...thumb().vars])).toEqual(sorted(THUMB_VARS));
    for (const shape of SHAPES) {
      for (const size of SIZES) {
        const out = emitOf(thumbValue(shape, size));
        expect(sorted(Object.keys(out)), `${shape} ${size}`).toEqual(sorted(SLIDER_SPEC.variables));
        expectThumb(out, shape, size, `${shape} ${size}`);
      }
    }
  });

  it('every thumb dimension is on the control unit, the face on the thickness unit only when it is a cap; the radius is a palette step or 50% (M17)', () => {
    for (const size of SIZES) {
      for (const shape of SHAPES) {
        const out = emitOf(thumbValue(shape, size));
        for (const v of ['--ai-slider-thumb-size', '--ai-slider-thumb-width', '--ai-slider-thumb-height']) {
          expect(out[v], `${shape} ${size} ${v}`).toContain('var(--ai-unit-control)');
          expect(out[v], `${shape} ${size} ${v}`).not.toContain('--ai-unit-thickness');
        }
        for (const v of ['--ai-slider-thumb-face', '--ai-slider-thumb-face-vertical']) {
          if (shape === 'cap') expect(out[v], `${shape} ${size} ${v}`).toContain('var(--ai-unit-thickness)');
          else expect(out[v], `${shape} ${size} ${v}`).not.toContain('--ai-unit-thickness');
        }
      }
    }
    expect(emitOf(thumbValue('round', 'md'))['--ai-slider-thumb-radius']).toBe('50%');
    expect(canon(emitOf(thumbValue('cap', 'md'))['--ai-slider-thumb-radius'])).toBe('var(--ai-radius-sm)');
  });

  it('the cap is 0.6 x as wide and 1.2 x as tall as the round thumb at every step, and the size variable is the same in both shapes (M8)', () => {
    // each dimension is a plain `calc(unit x scale x step x factor)`: the factor is the last number, the rest is the same text
    const factor = (value: string): number => Number(/\* ([\d.]+(?:e-?\d+)?)\)$/.exec(canon(value))![1]);
    const head = (value: string): string => canon(value).replace(/\* [\d.]+(?:e-?\d+)?\)$/, '');
    for (const size of SIZES) {
      const r = emitOf(thumbValue('round', size));
      const c = emitOf(thumbValue('cap', size));
      expect(canon(c['--ai-slider-thumb-size']), size).toBe(canon(r['--ai-slider-thumb-size']));
      expect(head(c['--ai-slider-thumb-width']), `${size} cap w`).toBe(head(r['--ai-slider-thumb-width']));
      expect(factor(c['--ai-slider-thumb-width']), `${size} cap w`).toBeCloseTo(factor(r['--ai-slider-thumb-width']) * 0.6, 9);
      expect(head(c['--ai-slider-thumb-height']), `${size} cap h`).toBe(head(r['--ai-slider-thumb-height']));
      expect(factor(c['--ai-slider-thumb-height']), `${size} cap h`).toBeCloseTo(factor(r['--ai-slider-thumb-height']) * 1.2, 9);
      expect(canon(r['--ai-slider-thumb-width'])).toBe(canon(r['--ai-slider-thumb-size']));
      expect(canon(r['--ai-slider-thumb-height'])).toBe(canon(r['--ai-slider-thumb-size']));
    }
  });

  it('normalize is per fiber: a stray key is dropped, a bad size is the default size under the shape it came with, a missing size is md (M11, M24)', () => {
    for (const shape of SHAPES) {
      for (const size of SIZES) expect(thumb().normalize({ shape, size }), `${shape} ${size}`).toEqual({ shape, size });
      expect(thumb().normalize({ shape, size: 'lg', extra: 1 }), shape).toEqual({ shape, size: 'lg' });
      expect(thumb().normalize({ shape }), shape).toEqual({ shape, size: 'md' });
      for (const bad of ['xs', 'xl', 'none', 'huge', 'MD', '', 7, null, undefined, {}, [], true]) {
        expect(thumb().normalize({ shape, size: bad }), `${shape} ${String(bad)}`).toEqual({ shape, size: 'md' });
      }
    }
  });

  it('an unknown tag, a flat state, junk and a non-record are the default value, whole (M12)', () => {
    const d = { shape: 'round', size: 'md' };
    for (const bad of [
      { shape: 'square', size: 'lg' }, { shape: 'CAP', size: 'lg' }, { shape: true, size: 'lg' }, { shape: undefined, size: 'lg' },
      { thumbShape: 'cap', thumbSize: 'lg' }, { size: 'lg' }, {}, null, undefined, 'cap', 'round', 7, [], [{ shape: 'cap', size: 'lg' }],
    ]) expect(thumb().normalize(bad), JSON.stringify(bad)).toEqual(d);
  });

  it('the strict schema is a union of the two shapes: each with a size of the Size3 ladder and nothing else (M13)', () => {
    const schema = thumb().schema(z);
    for (const shape of SHAPES) for (const size of SIZES) expect(schema.safeParse({ shape, size }).success, `${shape} ${size}`).toBe(true);
    for (const bad of [
      { shape: 'round' }, { shape: 'cap' }, { size: 'md' }, { shape: 'round', size: 'xs' }, { shape: 'cap', size: 'xl' }, { shape: 'cap', size: 'none' },
      { shape: 'round', size: 'md', extra: 1 }, { shape: 'square', size: 'md' }, { shape: true, size: 'md' }, { thumbShape: 'cap', thumbSize: 'md' }, {}, 'cap', null,
    ]) expect(schema.safeParse(bad).success, JSON.stringify(bad)).toBe(false);
  });

  it('the size is the one chain field, on the step axis, never spacing (M3)', () => {
    expect(thumb().patches.chainFields).toEqual([{ field: 'size', axis: 'step' }]);
  });

  it('no shift on the whole sum or on the detents choice: a bare shift is not defined, and the strict schema refuses it (M16)', () => {
    expect(thumb().chain).toBeUndefined();
    expect(() => g.apply(g.defaultState as never, { thumb: shift(1) } as never)).toThrow();
    expect(slice.patchSchema!(z).safeParse({ thumb: shift(1) }).success).toBe(false);
    expect((g.groups.detents as unknown as { chain?: unknown }).chain).toBeUndefined();
    expect(() => g.apply(g.defaultState as never, { detents: shift(1) } as never)).toThrow();
    expect(slice.patchSchema!(z).safeParse({ detents: shift(1) }).success).toBe(false);
  });

  describe('a constant override (set) writes the six thumb variables, equal to the frozen values', () => {
    it.each(SHAPES.flatMap((shape) => SIZES.map((size) => [shape, size] as const)))('set %s %s: only the thumb variables, whatever the theme holds', (shape, size) => {
      for (const themed of [thumbValue('round', 'md'), thumbValue('cap', 'lg'), thumbValue('cap', 'sm')]) {
        const vars = slice.sparseVariables!({ thumb: setTo(thumbValue(shape, size)) } as never, ctxWith(SLIDER_SPEC, { ...defaultState(SLIDER_SPEC), thumb: themed }));
        expect(sorted(Object.keys(vars)), `${shape} ${size} over ${JSON.stringify(themed)}`).toEqual(sorted(THUMB_VARS));
        expectThumb(vars, shape, size, `set ${shape} ${size}`);
      }
    });

    it('the moves `set` and `reset` agree with the patches, and a set of an invalid value is normalized', () => {
      const v = thumbValue('cap', 'lg');
      expect(g.compile([g.moves.set('thumb', v as never)])).toEqual({ thumb: setTo(v) });
      expect(g.compile([g.moves.set('thumb', v as never), g.moves.reset('thumb')])).toEqual({});
      expect(g.compile([g.moves.set('thumb', { shape: 'cap', size: 'huge' } as never)])).toEqual({ thumb: setTo(thumbValue('cap', 'md')) });
      expect(g.compile([g.moves.set('thumb', { shape: 'square' } as never)])).toEqual({ thumb: setTo(thumbValue('round', 'md')) });
    });
  });

  describe('a relative override shifts the size on both shapes, clamped, and never the tag', () => {
    /** The size patch, written fiber by fiber (a sum has no bare shift), in canonical form. */
    const sizeShift = (by: number, shapes: readonly string[] = SHAPES) =>
      slice.normalizePatch!({ thumb: { kind: 'fiber', fibers: Object.fromEntries(shapes.map((sh) => [sh, { size: shift(by) }])) } } as never) as never;
    const after = (from: unknown, patch: unknown) => (slice.applyPatch!({ ...defaultState(SLIDER_SPEC), thumb: from } as never, patch as never) as Record<string, unknown>).thumb;

    it('from each size, shift(by) lands by places along the chain sm, md, lg, on round and on cap (M10, M23)', () => {
      for (const shape of SHAPES) {
        for (let i = 0; i < SIZES.length; i++) {
          for (const by of [-2, -1, 1, 2]) {
            const j = i + by;
            if (j < 0 || j > SIZES.length - 1) continue;
            expect(after(thumbValue(shape, SIZES[i]), sizeShift(by)), `${shape} ${SIZES[i]} ${by}`).toEqual(thumbValue(shape, SIZES[j]));
            const vars = slice.sparseVariables!(sizeShift(by), ctxWith(SLIDER_SPEC, { ...defaultState(SLIDER_SPEC), thumb: thumbValue(shape, SIZES[i]) }));
            expect(sorted(Object.keys(vars))).toEqual(sorted(THUMB_VARS));
            expectThumb(vars, shape, SIZES[j], `${shape} ${SIZES[i]} ${by}`);
          }
        }
      }
    });

    it('clamps at both ends whatever the size of the shift (M23)', () => {
      for (const shape of SHAPES) {
        for (const size of SIZES) {
          expect(after(thumbValue(shape, size), sizeShift(99)), `${shape} ${size} +99`).toEqual(thumbValue(shape, 'lg'));
          expect(after(thumbValue(shape, size), sizeShift(-99)), `${shape} ${size} -99`).toEqual(thumbValue(shape, 'sm'));
        }
      }
    });

    it('the move `shift` of the size field compiles to the size shift on both shapes (M10)', () => {
      for (const by of [-1, 1]) {
        expect(g.compile([{ kind: 'shift', group: 'thumb', by, field: 'size' } as never])).toEqual({ thumb: (sizeShift(by) as { thumb: unknown }).thumb });
      }
    });

    it('a shift never changes the tag, and a shift written for one shape is the identity on the other (M9)', () => {
      for (const by of [-99, -1, 1, 99]) {
        for (const shape of SHAPES) {
          const out = after(thumbValue(shape, 'md'), sizeShift(by)) as { shape: string };
          expect(out.shape, `${shape} ${by}`).toBe(shape);
        }
        const roundOnly = sizeShift(by, ['round']);
        expect(after(thumbValue('cap', 'md'), roundOnly), `round-only patch on a cap ${by}`).toEqual(thumbValue('cap', 'md'));
        expectThumb(slice.sparseVariables!(roundOnly, ctxWith(SLIDER_SPEC, { ...defaultState(SLIDER_SPEC), thumb: thumbValue('cap', 'md') })), 'cap', 'md', `round-only patch on a cap ${by}`);
      }
    });

    it('a constant size patch acts on the shape the theme holds and leaves the shape alone', () => {
      const constant = slice.normalizePatch!({ thumb: { kind: 'fiber', fibers: { round: { size: setTo('lg') }, cap: { size: setTo('lg') } } } } as never) as never;
      expect(after(thumbValue('round', 'sm'), constant)).toEqual(thumbValue('round', 'lg'));
      expect(after(thumbValue('cap', 'sm'), constant)).toEqual(thumbValue('cap', 'lg'));
    });

    it('a relative override follows the theme: resolved against the state the context carries', () => {
      const p = sizeShift(1);
      const a = slice.sparseVariables!(p, ctxWith(SLIDER_SPEC, { ...defaultState(SLIDER_SPEC), thumb: thumbValue('cap', 'sm') }));
      const b = slice.sparseVariables!(p, ctxWith(SLIDER_SPEC, { ...defaultState(SLIDER_SPEC), thumb: thumbValue('cap', 'md') }));
      expectThumb(a, 'cap', 'md', 'from sm');
      expectThumb(b, 'cap', 'lg', 'from md');
    });
  });

  describe('flat keys are rejected (M18)', () => {
    it('the strict patch schema takes a constant thumb patch and the canonical size shift, and rejects the old flat keys and a bare state', () => {
      const schema = slice.patchSchema!(z);
      for (const shape of SHAPES) for (const size of SIZES) expect(schema.safeParse({ thumb: setTo(thumbValue(shape, size)) }).success, `${shape} ${size}`).toBe(true);
      const canonicalShift = slice.normalizePatch!({ thumb: { kind: 'fiber', fibers: { round: { size: shift(1) }, cap: { size: shift(1) } } } } as never);
      expect(schema.safeParse(canonicalShift).success, 'a fiberwise shift (canonical)').toBe(true);
      for (const flat of [{ thumbShape: 'cap' }, { thumbSize: 'lg' }, { thumbShape: 'cap', thumbSize: 'lg' }, { trackHeight: 'lg' }, { detents: true }, { nonsense: setTo(thumbValue('cap', 'md')) }]) {
        expect(schema.safeParse(flat).success, JSON.stringify(flat)).toBe(false);
      }
      expect(schema.safeParse({ thumb: thumbValue('cap', 'md') }).success, 'a bare state in place of a patch').toBe(false);
      expect(schema.safeParse({ thumb: setTo({ shape: 'cap', size: 'xl' }) }).success, 'a stranger size').toBe(false);
      expect(schema.safeParse({ thumb: setTo({ thumbShape: 'cap' }) }).success, 'the old state as a value').toBe(false);
    });

    it('a saved theme with the flat keys is rejected, one with the grouped patches is accepted', () => {
      const snap = (x: unknown) => ({ schemaVersion: 1, sliceStates: { slider: x } });
      for (const flat of [{ thumbShape: 'cap' }, { thumbSize: 'lg', trackHeight: 'sm' }, { detents: true }]) expect(isThemeSnapshotLike(snap(flat)), JSON.stringify(flat)).toBe(false);
      expect(isThemeSnapshotLike(snap({ thumb: setTo(thumbValue('cap', 'lg')), trackHeight: setTo(stepValue('sm')), detents: setTo({ mode: 'on' }) }))).toBe(true);
      expect(isThemeSnapshotLike(snap({ thumb: thumbValue('cap', 'lg') }))).toBe(false);
    });

    it('the flat keys write nothing: normalizePatch drops them, the sparse variables are empty', () => {
      const flat = { thumbShape: 'cap', thumbSize: 'lg', trackHeight: 'lg', detents: true } as never;
      expect(slice.normalizePatch!(flat)).toEqual({});
      expect(slice.sparseVariables!(flat, ctxWith(SLIDER_SPEC, defaultState(SLIDER_SPEC)))).toEqual({});
    });
  });

  it('the provider writes the root: initial state, default, runtime patch, a flat state not honoured', () => {
    render(<ThemeProvider initialSliceStates={{ slider: { thumb: setTo(thumbValue('cap', 'lg')) } } as never}><div>x</div></ThemeProvider>);
    for (const v of THUMB_VARS) expectValue(rootVar(v), frozenThumb('cap', 'lg', v), `initial ${v}`);
    cleanup();
    document.documentElement.removeAttribute('style');
    const wrapper = ({ children }: { children: ReactNode }) => <ThemeProvider>{children}</ThemeProvider>;
    const { result } = renderHook(() => useTheme(), { wrapper });
    for (const v of THUMB_VARS) expectValue(rootVar(v), frozenThumb('round', 'md', v), `default ${v}`);
    act(() => result.current.setSliceState('slider' as never, { thumb: setTo(thumbValue('cap', 'sm')) } as never));
    for (const v of THUMB_VARS) expectValue(rootVar(v), frozenThumb('cap', 'sm', v), `patched ${v}`);
    act(() => result.current.setSliceState('slider' as never, { thumbShape: 'round' } as never));
    for (const v of THUMB_VARS) expectValue(rootVar(v), frozenThumb('cap', 'sm', v), `a flat state changes nothing ${v}`);
  });
});

// ------------------------------------------------------------------------------------------------ detents
describe('slider: detents is a choice, off | on (M15)', () => {
  const g = groupedOf(SLIDER_SPEC);
  const slice = sliceOf('slider');
  const detents = () => g.groups.detents as unknown as {
    defaultValue: unknown; normalize: (x: unknown) => unknown; schema: (z: unknown) => { safeParse: (x: unknown) => { success: boolean } }; vars: readonly string[];
  };

  it('owns the one variable; off is `transparent`, on is the frozen tick colour', () => {
    expect([...detents().vars]).toEqual(['--ai-slider-detents']);
    expect(detents().defaultValue).toEqual({ mode: 'off' });
    expect((g.emit({ ...defaultState(SLIDER_SPEC), detents: { mode: 'off' } } as never) as Record<string, string>)['--ai-slider-detents']).toBe('transparent');
    const on = (g.emit({ ...defaultState(SLIDER_SPEC), detents: { mode: 'on' } } as never) as Record<string, string>)['--ai-slider-detents'];
    expect(canon(on)).toBe(frozenDetents('on'));
    expect(on).toContain('color-mix');
    expect(frozenDetents('off')).toBe('transparent');
  });

  it('normalize: the two modes stand, anything else (a boolean, a word, junk) is off, as a non-record is', () => {
    for (const mode of DETENT_MODES) expect(detents().normalize({ mode })).toEqual({ mode });
    for (const bad of [{ mode: true }, { mode: 'yes' }, { mode: 'ON' }, { mode: 1 }, { mode: undefined }, {}, { detents: true }, true, 'on', null, undefined, 7, []]) {
      expect(detents().normalize(bad), JSON.stringify(bad)).toEqual({ mode: 'off' });
    }
  });

  it('the strict schema takes the two modes only', () => {
    const schema = detents().schema(z);
    for (const mode of DETENT_MODES) expect(schema.safeParse({ mode }).success, mode).toBe(true);
    for (const bad of [{ mode: 'yes' }, { mode: true }, { mode: 'on', extra: 1 }, {}, true, 'on']) expect(schema.safeParse(bad).success, JSON.stringify(bad)).toBe(false);
  });

  it('set: only the detents variable; the moves agree with the patch', () => {
    for (const mode of DETENT_MODES) {
      const vars = slice.sparseVariables!({ detents: setTo({ mode }) } as never, ctxWith(SLIDER_SPEC, defaultState(SLIDER_SPEC)));
      expect(Object.keys(vars)).toEqual(['--ai-slider-detents']);
      expectValue(vars['--ai-slider-detents'], frozenDetents(mode), mode);
      expect(g.compile([g.moves.set('detents', { mode } as never)])).toEqual({ detents: setTo({ mode }) });
    }
  });
});

describe('slider: the three groups are independent', () => {
  it('a patch of one group writes only that group\'s variables; all three together write all eight, each the frozen value (M5)', () => {
    const slice = sliceOf('slider');
    const ctx = ctxWith(SLIDER_SPEC, defaultState(SLIDER_SPEC));
    expect(sorted(Object.keys(slice.sparseVariables!({ trackHeight: setTo(stepValue('lg')) } as never, ctx)))).toEqual(['--ai-slider-track-height']);
    expect(sorted(Object.keys(slice.sparseVariables!({ thumb: setTo(thumbValue('cap', 'lg')) } as never, ctx)))).toEqual(sorted(THUMB_VARS));
    expect(Object.keys(slice.sparseVariables!({ detents: setTo({ mode: 'on' }) } as never, ctx))).toEqual(['--ai-slider-detents']);
    const all = slice.sparseVariables!(
      { trackHeight: setTo(stepValue('lg')), thumb: setTo(thumbValue('cap', 'lg')), detents: setTo({ mode: 'on' }) } as never, ctx,
    );
    expect(sorted(Object.keys(all))).toEqual(sorted(SLIDER_SPEC.variables));
    for (const v of SLIDER_SPEC.variables) expectValue(all[v], canon(frozenState('slider', sliderKey('lg', 'cap', 'lg', 'on'))[v]), v);
  });
});

// ------------------------------------------------------------------------------------------------ literal fallbacks go
describe('no literal fallback: the slice supplies every default (M20)', () => {
  it('SliderSlice.tsx holds no `#hex` colour literal, and no emitted Slider value holds one', () => {
    expect(read('Form/SliderSlice.tsx')).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    const g = groupedOf(SLIDER_SPEC);
    for (const shape of SHAPES) for (const mode of DETENT_MODES) {
      const out = g.emit({ trackHeight: { step: 'md' }, thumb: thumbValue(shape, 'md'), detents: { mode } } as never) as Record<string, string>;
      for (const [name, value] of Object.entries(out)) expect(value, `${shape} ${mode} ${name}`).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    }
  });

  it.each(SLICES7.map((s) => [s.id, s] as const))('%s: no component reads one of its slice variables with a fallback', (_id, s) => {
    const own = s.variables.map((v) => v.replace(/^--/, '')).join('|');
    const reads = new RegExp(`var\\(\\s*--(${own})\\s*,`);
    for (const f of s.compFiles) expect(read(f), f).not.toMatch(reads);
  });

  it('the thumb faces are palette variable references, with no fallback', () => {
    const g = groupedOf(SLIDER_SPEC);
    for (const size of S3) {
      const round = g.emit({ ...DEFAULTS.slider, thumb: thumbValue('round', size) } as never) as Record<string, string>;
      expect(round['--ai-slider-thumb-face']).toBe('var(--ai-color-surface)');
      expect(round['--ai-slider-thumb-face-vertical']).toBe('var(--ai-color-surface)');
      const cap = g.emit({ ...DEFAULTS.slider, thumb: thumbValue('cap', size) } as never) as Record<string, string>;
      expect(cap['--ai-slider-thumb-face']).not.toMatch(/var\(--[\w-]+,/);
      expect(cap['--ai-slider-thumb-face']).toContain('var(--ai-color-primary)');
    }
  });
});

// ------------------------------------------------------------------------------------------------ components read the groups
const all = (): HTMLElement[] => [...document.body.querySelectorAll<HTMLElement>('*')];
const carriersOf = (variable: string): HTMLElement[] => all().filter((el) => el.style.getPropertyValue(variable) !== '');
/** Every element carrying `variable` holds `expected` (and at least one does). */
function expectCarried(variable: string, expected: string, label: string): void {
  const carriers = carriersOf(variable);
  expect(carriers.length, `${label}: an element carrying ${variable}`).toBeGreaterThan(0);
  for (const el of carriers) expectValue(el.style.getPropertyValue(variable), expected, `${label} ${variable}`);
}
/** The elements whose own inline style names `var(<variable>`, and the nearest holder of the variable at or above each. */
function readersOf(variable: string): Array<{ reader: HTMLElement; holder: HTMLElement | null }> {
  const reads = new RegExp(`var\\(${variable}[,)]`);
  return all().filter((el) => reads.test(el.getAttribute('style') ?? '')).map((reader) => {
    let holder: HTMLElement | null = reader;
    while (holder && holder.style.getPropertyValue(variable) === '') holder = holder.parentElement;
    return { reader, holder };
  });
}

const OPTIONS = [{ value: 'a', label: 'Alpha' }, { value: 'b', label: 'Beta' }];
const sliderUi = (o: unknown): ReactElement => <Slider name="v" aria-label="V" defaultValue={3} min={0} max={10} step={1} overrides={o as never} />;
const rangeUi = (o: unknown): ReactElement => <RangeSlider name="r" aria-label="R" defaultValue={[2, 8]} min={0} max={10} step={1} overrides={o as never} />;
const radioUi = (o: unknown, size?: 'sm' | 'md' | 'lg'): ReactElement => <RadioGroup aria-label="Pick one" options={OPTIONS} {...(size ? { size } : {})} overrides={o as never} />;
const SLIDERS: Array<[string, (o: unknown) => ReactElement]> = [['Slider', sliderUi], ['RangeSlider', rangeUi]];

describe.each(SLIDERS)('%s: the component reads the group variables (instance scope)', (_name, ui) => {
  it('a thumb override lands on the element the component styles from, as the frozen values, and writes no other variable of the slice (M5, M21)', () => {
    render(ui({ thumb: setTo(thumbValue('cap', 'lg')) }));
    for (const v of THUMB_VARS) expectCarried(v, frozenThumb('cap', 'lg', v), 'thumb');
    for (const v of ['--ai-slider-track-height', '--ai-slider-detents']) expect(carriersOf(v), `${v} is not written by a thumb override`).toHaveLength(0);
  });

  it('a track height override and a detents override land as the frozen values, each alone', () => {
    render(ui({ trackHeight: setTo(stepValue('lg')) }));
    expectCarried('--ai-slider-track-height', frozenOf(rowOf('slider', 'trackHeight'), 'lg', '--ai-slider-track-height'), 'track');
    for (const v of [...THUMB_VARS, '--ai-slider-detents']) expect(carriersOf(v), v).toHaveLength(0);
    cleanup();
    render(ui({ detents: setTo({ mode: 'on' }) }));
    expectCarried('--ai-slider-detents', frozenDetents('on'), 'detents');
    for (const v of [...THUMB_VARS, '--ai-slider-track-height']) expect(carriersOf(v), v).toHaveLength(0);
  });

  it('the component\'s own style reads the variable, and the override reaches it through the cascade', () => {
    render(ui({ thumb: setTo(thumbValue('cap', 'lg')), trackHeight: setTo(stepValue('lg')) }));
    for (const v of ['--ai-slider-thumb-width', '--ai-slider-thumb-height', '--ai-slider-thumb-radius', '--ai-slider-track-height']) {
      const readers = readersOf(v);
      // a corner is painted through the sheet (step 3 of #1308), so its reader may not be an inline style: fall back to the source
      if (readers.length === 0) {
        const src = SLIDER_SPEC.compFiles.map(read).join('\n');
        expect(src, `a reader of ${v} in the component sources`).toMatch(new RegExp(`${v}(?![\\w-])`));
        continue;
      }
      for (const { holder } of readers) expect(holder, `a holder of ${v} at or above the reader`).not.toBeNull();
    }
  });

  it('a shift override is relative to the theme provider\'s state (M7)', () => {
    render(
      <ThemeProvider initialSliceStates={{ slider: { thumb: setTo(thumbValue('cap', 'sm')), trackHeight: setTo(stepValue('sm')) } } as never}>
        {ui({
          trackHeight: shift(1),
          thumb: sliceOf('slider').normalizePatch!({ thumb: { kind: 'fiber', fibers: { round: { size: shift(1) }, cap: { size: shift(1) } } } } as never).thumb,
        })}
      </ThemeProvider>,
    );
    for (const v of THUMB_VARS) expectCarried(v, frozenThumb('cap', 'md', v), 'shifted thumb');
    expectCarried('--ai-slider-track-height', frozenOf(rowOf('slider', 'trackHeight'), 'md', '--ai-slider-track-height'), 'shifted track');
  });

  it('with no override the element carries nothing of its own, and the old flat override writes nothing (M21)', () => {
    render(ui(undefined));
    for (const v of SLIDER_SPEC.variables) expect(carriersOf(v), v).toHaveLength(0);
    cleanup();
    render(ui({ thumbShape: 'cap', thumbSize: 'lg', trackHeight: 'lg', detents: true }));
    for (const v of SLIDER_SPEC.variables) expect(carriersOf(v), v).toHaveLength(0);
  });

  it('the component source holds no flat state type or key', () => {
    for (const f of ['Form/Slider.tsx', 'Form/RangeSlider.tsx']) {
      const src = read(f);
      expect(src, f).not.toMatch(/Partial<\w*SliderSliceState>/);
      expect(src, f).not.toMatch(/\bthumbShape\b|\bthumbSize\b/);
    }
  });
});

describe('RadioGroup: the component reads the group variables (instance scope)', () => {
  const dot = rowOf('radiogroup', 'dotSize');
  const gap = rowOf('radiogroup', 'gap');

  it('a gap override lands as the frozen values and writes no gap variable otherwise (M5, M21)', () => {
    render(radioUi(undefined));
    for (const v of gap.variables) expect(carriersOf(v), `${v} with no override`).toHaveLength(0);
    cleanup();
    render(radioUi({ gap: setTo(stepValue('xl')) }));
    for (const v of gap.variables) expectCarried(v, frozenOf(gap, 'xl', v), 'gap');
  });

  it('the readers of the gap variables hold the override above them (the cascade reaches the options)', () => {
    render(radioUi({ gap: setTo(stepValue('xl')) }));
    for (const v of gap.variables) {
      const readers = readersOf(v);
      if (readers.length === 0) continue; // a variable a closed part reads, or a property jsdom drops: the carriers test stands
      for (const { holder } of readers) expectValue(holder!.style.getPropertyValue(v), frozenOf(gap, 'xl', v), `${v} holder`);
    }
  });

  it('size and overrides.dotSize: the size prop drives the dot at every size, and overrides.dotSize wins over it (M6)', () => {
    for (const size of ['sm', 'md', 'lg'] as const) {
      render(radioUi(undefined, size));
      for (const v of dot.variables) expectCarried(v, frozenOf(dot, size, v), `size ${size}`);
      cleanup();
    }
    render(radioUi({ dotSize: setTo(stepValue('sm')) }, 'lg'));
    for (const v of dot.variables) expectCarried(v, frozenOf(dot, 'sm', v), 'overrides.dotSize over size lg');
    for (const v of gap.variables) expect(carriersOf(v), v).toHaveLength(0);
  });

  it('a shift of the dot size or of the gap is relative to the theme provider\'s state, and it replaces the constant `size` writes (M7)', () => {
    render(
      <ThemeProvider initialSliceStates={{ radiogroup: { dotSize: setTo(stepValue('sm')), gap: setTo(stepValue('sm')) } } as never}>
        {radioUi({ dotSize: shift(1), gap: shift(2) }, 'lg')}
      </ThemeProvider>,
    );
    for (const v of dot.variables) expectCarried(v, frozenOf(dot, 'md', v), 'shifted dot (sm + 1, not lg)');
    for (const v of gap.variables) expectCarried(v, frozenOf(gap, 'lg', v), 'shifted gap (sm + 2)');
  });

  it('the old flat override writes no gap and does not move the dot off `size` (M21)', () => {
    render(radioUi({ gap: 'xl', dotSize: 'sm' }, 'lg'));
    for (const v of gap.variables) expect(carriersOf(v), v).toHaveLength(0);
    for (const v of dot.variables) expectCarried(v, frozenOf(dot, 'lg', v), 'size alone');
    const src = read('Form/RadioGroup.tsx');
    expect(src).not.toMatch(/Partial<\w*RadioGroupSliceState>/);
  });
});

// ------------------------------------------------------------------------------------------------ densityShift (D1)
describe('D1: densityShift moves RadioGroup\'s gap and nothing else of the two slices (M3, M4)', () => {
  it('names RadioGroup by its gap only, as a shift patch, and Slider not at all, at any amount', () => {
    for (const by of [-9, -2, -1, 1, 2, 9]) {
      const d = densityShift(by) as Record<string, Record<string, { kind: string }> | undefined>;
      expect(Object.keys(d.radiogroup ?? {}), `by ${by}`).toEqual(['gap']);
      // a shift beyond the ladder's reach is canonicalized to the clamped constant, so the kind is shift or const
      expect(['shift', 'const']).toContain(d.radiogroup!.gap.kind);
      if (Math.abs(by) === 1) expect(d.radiogroup!.gap.kind).toBe('shift');
      expect(d.slider, `slider by ${by}`).toBeUndefined();
    }
  });

  it('densityShift(by) lands the default gap one step by along the ladder, clamped, as the frozen values of that step; the dot size stays', () => {
    const slice = sliceOf('radiogroup');
    const gap = rowOf('radiogroup', 'gap');
    const dot = rowOf('radiogroup', 'dotSize');
    for (const by of [-99, -2, -1, 1, 2, 99]) {
      const patch = (densityShift(by) as Record<string, unknown>).radiogroup;
      const landed = slice.applyPatch!(slice.defaultState as never, patch as never);
      const vars = slice.getCSSVariables(landed as never) as Record<string, string>;
      expectRow(vars, gap, S5[Math.max(0, Math.min(4, 2 + by))], `by ${by}`);
      for (const v of dot.variables) expectValue(vars[v], frozenOf(dot, 'md', v), `dot at by ${by}`);
    }
  });

  it('applyDensityShift lands on a live theme, relative to the live state, on the gap only, and reaches :root', () => {
    const wrapper = ({ children }: { children: ReactNode }) => <ThemeProvider>{children}</ThemeProvider>;
    const { result } = renderHook(() => useTheme(), { wrapper });
    const states = () => result.current.sliceStates as unknown as Record<string, Record<string, unknown>>;
    const gap = rowOf('radiogroup', 'gap');
    act(() => applyDensityShift(result.current.setSliceState as never, 1));
    expect(states().radiogroup).toEqual({ gap: { step: 'lg' }, dotSize: { step: 'md' } });
    for (const v of gap.variables) expectValue(rootVar(v), frozenOf(gap, 'lg', v), `root ${v}`);
    act(() => applyDensityShift(result.current.setSliceState as never, -9));
    expect(states().radiogroup).toEqual({ gap: { step: 'xs' }, dotSize: { step: 'md' } });
    expect(states().slider).toEqual(DEFAULTS.slider);
    for (const v of SLIDER_SPEC.variables) expectValue(rootVar(v), canon(frozenState('slider', sliderKey('md', 'round', 'md', 'off'))[v]), `slider root ${v}`);
  });
});

// ------------------------------------------------------------------------------------------------ the Theme Editor
type Rec = Record<string, unknown>;
interface Call { prev: Rec; next: Rec }
const isRec = (x: unknown): x is Rec => typeof x === 'object' && x !== null && !Array.isArray(x);
const leafAt = (o: unknown, p: string): unknown => p.split('.').reduce<unknown>((v, k) => (isRec(v) ? v[k] : undefined), o);
function changedLeaves(a: unknown, b: unknown, prefix = ''): string[] {
  if (isRec(a) && isRec(b)) return [...new Set([...Object.keys(a), ...Object.keys(b)])].flatMap((k) => changedLeaves(a[k], b[k], prefix ? `${prefix}.${k}` : k));
  return JSON.stringify(a) === JSON.stringify(b) ? [] : [prefix];
}
function Host({ id, log, initial }: { id: string; log: Call[]; initial?: Rec }): ReactNode {
  const [s, setS] = useState<Rec>({ ...(sliceOf(id).defaultState as Rec), ...initial });
  return <>{SLICE_EDITOR_CONTROLS[id](s, (change: Rec) => { const n = landEditorChange(id, s, change); log.push({ prev: s, next: n }); setS(n); })}</>;
}
/** Opens every Select of a slice's editor control, clicks each option, and records which leaf each Select changes and what it writes there. */
function probe(id: string, initial?: Rec) {
  const log: Call[] = [];
  const first = render(<Host id={id} log={log} initial={initial} />);
  const count = screen.getAllByRole('combobox').length;
  first.unmount();
  const result: Array<{ keys: string[]; values: Set<unknown> }> = [];
  for (let i = 0; i < count; i++) {
    // A fresh editor per Select: picking a sum's other variant may add or remove the sibling controls that follow it.
    const fresh = render(<Host id={id} log={log} initial={initial} />);
    const start = log.length;
    for (let j = 0; ; j++) {
      const combo = screen.getAllByRole('combobox')[i];
      if (!screen.queryByRole('listbox')) fireEvent.click(combo);
      const opts = within(screen.getByRole('listbox')).getAllByRole('option');
      if (j >= opts.length) {
        fireEvent.keyDown(screen.getByRole('listbox'), { key: 'Escape' });
        break;
      }
      fireEvent.click(opts[j]);
    }
    const calls = log.slice(start);
    const keys = [...new Set(calls.flatMap((c) => changedLeaves(c.prev, c.next)))].sort();
    const values = new Set<unknown>();
    for (const c of calls) for (const k of keys) { values.add(leafAt(c.next, k)); values.add(leafAt(c.prev, k)); }
    result.push({ keys, values });
    fresh.unmount();
  }
  return { result, log };
}
const sortedValues = (set: Set<unknown>): unknown[] => [...set].filter((v) => v !== undefined).sort();

describe('Theme Editor: the RadioGroup and Slider controls write grouped patches', () => {
  it('RadioGroup: one Select for the gap (xs..xl) and one for the dot size (sm..lg), each changing only its own leaf', () => {
    const { result } = probe('radiogroup');
    expect(result.map((r) => r.keys.join('|')).sort()).toEqual(['dotSize.step', 'gap.step']);
    expect(sortedValues(result.find((r) => r.keys[0] === 'gap.step')!.values)).toEqual([...S5].sort());
    expect(sortedValues(result.find((r) => r.keys[0] === 'dotSize.step')!.values)).toEqual([...S3].sort());
  });

  it('Slider: four Selects, one per leaf (track height, thumb size, thumb shape, detents), each changing only its own leaf (M22)', () => {
    const { result } = probe('slider', { thumb: thumbValue('cap', 'lg') });
    expect(result.map((r) => r.keys.join('|')).sort()).toEqual(['detents.mode', 'thumb.shape', 'thumb.size', 'trackHeight.step']);
    expect(sortedValues(result.find((r) => r.keys[0] === 'trackHeight.step')!.values)).toEqual([...S3].sort());
    expect(sortedValues(result.find((r) => r.keys[0] === 'thumb.size')!.values)).toEqual([...S3].sort());
    expect(sortedValues(result.find((r) => r.keys[0] === 'thumb.shape')!.values)).toEqual([...SHAPES].sort());
    expect(sortedValues(result.find((r) => r.keys[0] === 'detents.mode')!.values)).toEqual([...DETENT_MODES].sort());
  });

  it('flipping the shape carries the size across, and changing the size keeps the shape (a sum has no memory: the editor writes the whole value) (M22)', () => {
    const { log } = probe('slider', { thumb: thumbValue('cap', 'lg') });
    const flips = log.filter((c) => changedLeaves(c.prev, c.next).join() === 'thumb.shape');
    expect(flips.length).toBeGreaterThan(0);
    for (const c of flips) expect((c.next.thumb as Rec).size, 'the size survives a flip').toBe('lg');
    const resizes = log.filter((c) => changedLeaves(c.prev, c.next).join() === 'thumb.size');
    expect(resizes.length).toBeGreaterThan(0);
    for (const c of resizes) expect((c.next.thumb as Rec).shape, 'the shape survives a resize').toBe('cap');
  });
});
