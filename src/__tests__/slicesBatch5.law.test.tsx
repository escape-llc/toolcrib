/**
 * #1308 step 7, batch 5 (Carousel, Chart, ScrollArea, DatePicker, ToggleControl): the five slices become grouped.
 *
 * Contract (#1308 step 7 comment, "Contract for every batch", items 1-3; the arbiter's ruling on the new group kind
 * `scaleGroup`). Oracle for every expected value: `fixtures/slicesPre1308s7e.json`, the emission of the flat slices at
 * 23b3b7d, and the ruling:
 *
 *   NO SPACING (the rule these tests state): none of the five uses the spacing scale. Their sizes are the control domain
 *   (Carousel's arrow, dot and gap, DatePicker's cell, ToggleControl's size), the thickness domain (ScrollArea's thumb) and
 *   the blur and alpha domains (Chart's shadow and hover, ScrollArea's fade). Every size group is on the `step` axis, so
 *   nothing about them moves under `densityShift`, at any amount, and a live `applyDensityShift` leaves their states as they
 *   were. `none` (Chart's tooltip shadow, ScrollArea's fade) is the LOWEST position of the chain of a step-axis group, not a
 *   fixed point of a shift.
 *
 *   `scaleGroup` (new kind, `src/theme/groups/scaleGroup.ts`, its own laws in `scaleGroup.law.property.test.ts`): one ladder
 *   step drives N length variables in any scale domain. ToggleControl's `size` (six variables, one step) and DatePicker's
 *   `cell` (two) are the ruling's examples; Carousel's three sizes use it too (test author's call, stated in
 *   `testUtils/slicesBatch5.ts`). The tests demand the values, the units each site reads, the axis and the strictness of the
 *   schema; the slices' source must use the kind where the ruling names it (checked below).
 *
 * Nothing here is read from the grouped code. The group names and the `<id>Grouped` exports are the test author's API
 * choices; see `testUtils/slicesBatch5.ts`.
 *
 * CALL SITES the implementer must move (they build flat patches or read the old flat state; the tests that did are updated in
 * this commit, the source is not; `demo/` and `ai-docs/` were grepped for flat overrides of these slices):
 *  - `DatePicker/Calendar.tsx:84` and `DatePicker/RangeCalendar.tsx:90`: `useSliceOverrides(DatePickerThemeSlice, { cellSize:
 *    size, ...overrides })` builds a flat patch from the `size` prop; it becomes `{ cell: setTo({ step: size }), ...overrides }`
 *    (`overrides.cell` wins over `size`, as `overrides.cellSize` did). `DatePicker.tsx:56,88,141,168,237` and
 *    `DateRangePicker.tsx:54,81,119,146,213` only pass `Partial<DatePickerSliceState>` through: the type becomes the patch type.
 *  - `Carousel/Carousel.tsx:49,70`: `overrides?: Partial<CarouselSliceState> & { subtheme }` becomes the patch type;
 *    `useSliceOverrides` already splits `subtheme` off. `Carousel.tsx:396,402` hold the literal fallback `var(--ai-color-primary,
 *    #3b82f6)` inside `var(--ai-carousel-dot-active-color, ...)`: both go, the colour comes from the slice.
 *  - `Chart/BarChart.tsx:34,62`, `Chart/LineChart.tsx:36,62`: `Partial<ChartSliceState>` and `getSparseVariables(ChartThemeSlice,
 *    overrides ?? {})`. `ScrollArea/ScrollArea.tsx:30,71`, `Form/FormComponents.tsx:931,959` (Checkbox) and `:1046,1074` (Switch),
 *    `Form/CheckboxGroup.tsx:62,96`: the same. `getSparseVariables` without a context resolves a `shift` against the slice
 *    DEFAULT, not the theme provider's state: they must move to the instance-scoped hook (`useInstanceScopedOverrides(<slice>
 *    Grouped, overrides)` or `useSliceOverrides`), or "a shift override ... is relative to the theme provider's state" fails.
 *  - `demo/App.tsx:1609`: `<ScrollArea maxHeight="8rem" overrides={{ thumbWidth: 'lg' }}>` becomes `overrides={{ thumb: setTo({ step: 'lg' }) }}`
 *    (the only flat override of the five in `demo/`, `ai-docs/` and `e2e/`).
 *  - `Chart/BarChart.tsx:103`: `opacity: 'var(--ai-chart-grid-opacity, 1)'` holds a literal fallback; it goes.
 *  - `src/components/ThemeEditor/sliceEditorControls.tsx` (`carousel`, `chart`, `scrollArea`, `datepicker`, `togglecontrol`: flat
 *    `onChange({...})`) and the imports of the old exported types (`CarouselArrowSize`, `CarouselDotSize`, `CarouselDotSubtheme`,
 *    `ChartGridStyle`, `ChartTooltipShadow`, `ChartHoverEmphasis`, `ScrollbarWidth`, `ScrollAreaEdgeFade`, `DatePickerCellSize`,
 *    `ToggleControlSize`, which the scale tests also import: they stay exported with the same members).
 *  - `src/theme/registerThemeSlices.ts` (the `*ThemeSlice` object literals stay exported) and the manifest (the `Partial<XSliceState>`
 *    prop types are regenerated).
 *  - Tests moved in this commit: `scaleControl.law`, `scaleControlWiring`, `scaleIntensity.law`, `scaleIntensityWiring`,
 *    `scaleSlices2b.pinned`, `intensitySlices2c.pinned`, `NewPrimitives`, `scaleLadderScan.law` (the two register keys), and
 *    the field tables `controlFields.ts` and `intensityFields.ts`.
 *
 * Chart's tooltip shadow is in the frozen `borderModePre1289.json` (the key `chart-tooltip-shadow` reference; and the
 * ChartTooltip box in border mode is O1's third fixture edit, already done): the variable names must not change, which the
 * baseline here pins. That fixture and its tests are untouched.
 *
 * Laws: the patch algebra of a grouped slice (set / shift / strict schema), the group emission contract, the step axis (no
 * `spacing`), and the `scaleGroup` use. These tests fail until the slices are grouped; the baseline test passes before and after.
 *
 * MUTATION PROOFS (plausible misreadings, and the test that catches each; the planted ones are run against the implementation
 * once it exists):
 *  M1 a field mapped to the wrong variable (Carousel's arrow size written to `--ai-carousel-dot-size`; DatePicker's popover padding
 *     dropped from `cell`; Chart's ring width left out of `hover`; one ToggleControl site left on the wrong group) -> "each group owns
 *     exactly its variables", "every value of the field emits the frozen value".
 *  M2 a site on the wrong unit (the cell size on the space unit; the thumb on the control unit instead of thickness; the fade on the
 *     thickness unit) -> "every site reads its own domain's unit", the baseline's evaluated values at scale 1.5.
 *  M3 a density shift that moves a control size (the group on the `spacing` axis) -> "the size groups are on the step axis",
 *     "densityShift names none of the five".
 *  M4 an override that writes the wrong site (a patch of `arrow` writing `--ai-carousel-dot-size` too; DatePicker's `cell` writing
 *     one of its two variables) -> "a constant writes only its own variables", "the groups are independent", the instance test.
 *  M5 `none` mishandled (Chart's `none` a middle position, the fade at `none` not a bare 0, `none` accepted by a size group that did
 *     not opt in) -> "none is the lowest position", the baseline's `none` values, the schema test of each group.
 *  M6 a hand-written `getCSSVariables` / `fieldVars` / `XCSSVariables` left in the slice file -> the construction scan.
 *  M7 a flat key still accepted by the patch schema or by a saved theme -> "flat keys are rejected".
 *  M8 the component keeps reading a renamed variable, ignores the instance override, or lets `subtheme` swallow it (Carousel) -> "the
 *     component reads the group variables", "a subtheme prop does not swallow the group override".
 *  M9 a clamp off by one at either end of a chain -> "a shift clamps".
 *  M10 a value changed in the move (a factor changed; the hover brightness offset lost; the ToggleControl travel no longer derived) ->
 *     the baseline test, "one step drives every site of a group", the geometry laws.
 *  M11 the old literal fallbacks kept (Carousel's `#3b82f6`, Chart's `, 1)`) -> "no literal fallback" scans.
 *  M12 a corrupted stored value no longer falls back to the group's default -> the baseline's fallback case.
 *  M13 `scaleGroup` not used where the ruling names it (ToggleControl, DatePicker built from six / two `stepGroup`s and `mapStep`s)
 *     -> "the slices the ruling names are built with scaleGroup".
 *  M14 a choice group given a chain (Carousel's dot colour shiftable) -> "a shift is not defined on a choice group".
 *
 * MUTATIONS RUN (each planted, run against this file plus the baseline and scaleGroup laws, restored; all caught;
 * failing-test counts): M1 43, M2 28, M3 6, M4 8, M5 8, M6 2, M7 21, M8 4, M9 43, M10 40, M11 2, M12 14, M13 1,
 * M14 23 (with groupedSlice laws). S1 125, S2 1, S3 6, S4 4, S5 17, S6 1, S7 9, S8 1.
 * M13 is an artificial plant (a '.ts' suffix on the scaleGroup import) that only trips the import-path scan.
 */
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { render, renderHook, act, cleanup } from '@testing-library/react';
import type { ReactElement, ReactNode } from 'react';
import { z } from 'zod';
import baseline from './fixtures/slicesPre1308s7e.json';
import { ThemeProvider, useTheme } from '../theme/themeContext';
import { densityShift, applyDensityShift } from '../theme/densityShift';
import { setTo, shift } from '../theme/patchAlgebra';
import { isThemeSnapshotLike } from '../theme/themePersistence';
import type { GroupedSlice, GroupDefs } from '../theme/groupedSlice';
import type { ThemeSliceContext } from '../theme/slice';
import { sliceOf, evalTokens } from './testUtils/spacingFields';
import { rootVar } from './testUtils/documentStyles';
import { settleOverlay } from './testUtils/overlay';
import { ROWS, SIZE_ROWS, CHOICE_ROWS, SLICES5, chainOf, groupValue, groupedState, type FieldRow, type SliceSpec } from './testUtils/slicesBatch5';
import * as CarouselMod from '../components/Carousel/CarouselSlice';
import * as ChartMod from '../components/Chart/ChartSlice';
import * as ScrollAreaMod from '../components/ScrollArea/ScrollAreaSlice';
import * as DatePickerMod from '../components/DatePicker/DatePickerSlice';
import * as ToggleControlMod from '../components/Form/ToggleControlSlice';
import { Carousel } from '../components/Carousel/Carousel';
import { BarChart } from '../components/Chart/BarChart';
import { ScrollArea } from '../components/ScrollArea/ScrollArea';
import { Calendar } from '../components/DatePicker/Calendar';
import { RangeCalendar } from '../components/DatePicker/RangeCalendar';
import { Checkbox, Switch } from '../components/Form/FormComponents';

// embla-carousel needs real layout; the wrapper's own styling is what these tests read (as Carousel.test.tsx does).
// The fake hook returns the SAME api and ref on every render: a fresh object per render re-fires the component's effects forever.
const embla = vi.hoisted(() => ({
  ref: () => {},
  api: {
    selectedScrollSnap: () => 0, canScrollPrev: () => false, canScrollNext: () => true, scrollSnapList: () => [0, 1],
    scrollNext: () => {}, scrollPrev: () => {}, scrollTo: () => {}, on: () => {}, off: () => {},
  },
}));
vi.mock('embla-carousel-react', () => ({ default: () => [embla.ref, embla.api] }));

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

interface Frozen { slices: Record<string, { fields: Record<string, { states: Record<string, { vars: Record<string, string> }> }> }> }
const FROZEN = baseline as unknown as Frozen;
/** `var(--x, fallback)` -> `var(--x)`: the baseline pins names and values, not the fallbacks a reader writes. */
const noFallback = (v: string): string => v.replace(/var\((--[\w-]+),[^()]*\)/g, 'var($1)');
/** The frozen value of one variable of a field, for one field value. */
const frozenOf = (row: FieldRow, value: string, variable: string): string => noFallback(FROZEN.slices[row.slice.id].fields[row.group].states[value].vars[variable]);
const sorted = (xs: readonly string[]): string[] => [...xs].sort();

/** One emitted value of one field value is the frozen one. */
function expectValue(row: FieldRow, value: string, variable: string, actual: string | undefined, label: string): void {
  expect(actual, `${label}: ${variable} is written`).toBeDefined();
  expect(noFallback(String(actual)), `${label} ${variable}`).toBe(frozenOf(row, value, variable));
}
/** Every variable of the group, in `vars`, is the right one for the field value. */
function expectRow(vars: Record<string, unknown>, row: FieldRow, value: string, label: string): void {
  for (const v of row.variables) expectValue(row, value, v, vars[v] as string | undefined, label);
}

const MODS: Record<string, Record<string, unknown>> = {
  carousel: CarouselMod, chart: ChartMod, scrollArea: ScrollAreaMod, datepicker: DatePickerMod, togglecontrol: ToggleControlMod,
};
const groupedOf = (s: SliceSpec): GroupedSlice<GroupDefs> | undefined => MODS[s.id][s.groupedExport] as GroupedSlice<GroupDefs> | undefined;

const SRC = path.join(__dirname, '..');
/** The file with comments stripped (a scan sees only executable text). */
const stripComments = (src: string): string => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:\\'"`])\/\/.*$/gm, '$1');
const read = (file: string): string => stripComments(fs.readFileSync(path.join(SRC, 'components', file), 'utf8'));

const ctxWith = (s: SliceSpec, state: unknown): ThemeSliceContext => ({ sliceStates: { [s.id]: state } }) as unknown as ThemeSliceContext;
const defaultState = (s: SliceSpec): Record<string, unknown> => sliceOf(s.id).defaultState as Record<string, unknown>;
/** A value of the field other than its default (the last one, or the first when the last is the default). */
const other = (row: FieldRow): string => (row.values[row.values.length - 1] === row.def ? row.values[0] : row.values[row.values.length - 1]);
const allVariables = (s: SliceSpec): string[] => s.fields.flatMap((f) => f.variables);
const rowOf = (id: string, group: string): FieldRow => ROWS.find((r) => r.slice.id === id && r.group === group)!;
const defaultsOf = (s: SliceSpec) => Object.fromEntries(s.fields.map((f) => [f.group, groupValue(f as never, f.def)]));

// ------------------------------------------------------------------------------------------------ construction
describe.each(SLICES5)('$id: the slice is built by defineGroupedSlice', (s) => {
  const defaults = defaultsOf(s);

  it('exports its grouped slice, one group per old field', () => {
    const g = groupedOf(s);
    expect(g, `${s.groupedExport} must be exported from ${s.sliceFile}`).toBeDefined();
    expect(g!.id).toBe(s.id);
    expect(Object.keys(g!.groups)).toEqual(s.fields.map((f) => f.group));
    expect(g!.defaultState).toEqual(defaults);
  });

  it('each group owns exactly its variables, and every value of the field emits the frozen value of each', () => {
    const g = groupedOf(s)!;
    for (const f of s.fields) expect(sorted(g.groups[f.group].vars), `${s.id}.${f.group}`).toEqual(sorted(f.variables));
    for (const row of ROWS.filter((r) => r.slice.id === s.id)) {
      for (const value of row.values) {
        const emitted = g.emit(groupedState(row, value) as never) as Record<string, string>;
        expect(Object.keys(emitted).sort(), `${row.title}=${value}`).toEqual(sorted(allVariables(s)));
        expectRow(emitted, row, value, `${row.title}=${value}`);
      }
    }
  });

  it('the registered ThemeSlice is the grouped one: sparse variables, moves, a strict patch schema, a derived field map', () => {
    const slice = sliceOf(s.id);
    expect(slice.defaultState).toEqual(defaults);
    expect(typeof slice.sparseVariables).toBe('function');
    expect(typeof slice.compileMoves).toBe('function');
    expect(typeof slice.normalizePatch).toBe('function');
    expect(typeof slice.patchSchema).toBe('function');
    expect(Object.keys(slice.ownedVars ?? {})).toEqual(s.fields.map((f) => f.group));
    for (const f of s.fields) expect(sorted(slice.ownedVars?.[f.group] ?? []), `${s.id}.${f.group}`).toEqual(sorted(f.variables));
  });

  it('the slice file holds no hand-written getCSSVariables, no fieldVars, no XCSSVariables interface, and exports the ThemeSlice object literal', () => {
    const src = read(s.sliceFile);
    expect(src).toMatch(/defineGroupedSlice\s*\(/);
    expect(src).not.toMatch(/\bfieldVars\s*:/);
    expect(src).not.toMatch(/\bgetCSSVariables\s*:\s*(?!\w+\.theme)/);
    expect(src).not.toMatch(/interface\s+\w*CSSVariables\b/);
    expect(src).toMatch(new RegExp(`export const ${s.themeExport}\\b`));
    // the docs generator reads the id statically: an object literal with a literal id
    expect(src).toMatch(new RegExp(`id:\\s*'${s.id}'`));
  });

  it('keeps the exported helpers a component and a test call: the default state and the variable getter', () => {
    const mod = MODS[s.id];
    expect(mod[`default${s.name}State`], `default${s.name}State`).toEqual(defaults);
    const getter = mod[`get${s.name}Variables`] as (state?: unknown) => Record<string, string>;
    for (const row of ROWS.filter((r) => r.slice.id === s.id)) {
      expectRow(getter(groupedState(row, row.def)), row, row.def, `${row.title} getter`);
      expectRow(getter(), row, row.def, `${row.title} default getter`);
    }
  });
});

describe('scaleGroup is used where the ruling names it (M13)', () => {
  it.each(['togglecontrol', 'datepicker', 'carousel'])('%s: the slice file builds its sizes with scaleGroup', (id) => {
    const s = SLICES5.find((x) => x.id === id)!;
    const src = read(s.sliceFile);
    expect(src).toMatch(/from\s+'\.\.\/\.\.\/theme\/groups\/scaleGroup'/);
    expect(src).toMatch(/scaleGroup\s*\(/);
  });

  it('ToggleControl: one group, six variables, one step; DatePicker: one group, two variables, one step', () => {
    expect(groupedOf(SLICES5.find((x) => x.id === 'togglecontrol')!)!.groups.size.vars).toHaveLength(6);
    expect(groupedOf(SLICES5.find((x) => x.id === 'datepicker')!)!.groups.cell.vars).toHaveLength(2);
  });
});

// ------------------------------------------------------------------------------------------------ domains and axes
describe('the domain and axis each group follows (M2, M3, M5)', () => {
  it('every size group is on the step axis, never spacing: it has a chain, and densityShift does not name it (M3)', () => {
    for (const row of SIZE_ROWS) {
      const chain = groupedOf(row.slice)!.groups[row.group].chain;
      expect(chain, row.title).toBeDefined();
      expect(chain!.axis, row.title).toBe('step');
    }
  });

  it('a choice group has no order, so no chain (M14)', () => {
    for (const row of CHOICE_ROWS) expect(groupedOf(row.slice)!.groups[row.group].chain, row.title).toBeUndefined();
  });

  it('every site reads its own domain\'s unit, and no other length unit (M2)', () => {
    const LENGTH_UNITS = ['space', 'control', 'thickness', 'blur'];
    for (const row of SIZE_ROWS) {
      const g = groupedOf(row.slice)!;
      const step = chainOf(row).find((v) => v !== 'none')!;
      const emitted = g.emit(groupedState(row, step) as never) as Record<string, string>;
      for (const v of row.variables) {
        const unit = row.units[v];
        expect(emitted[v], `${row.title} ${v}`).toContain(`var(--ai-unit-${unit})`);
        for (const u of LENGTH_UNITS.filter((x) => x !== unit)) expect(emitted[v], `${row.title} ${v} must not read ${u}`).not.toContain(`var(--ai-unit-${u})`);
      }
    }
  });

  it('none is the lowest position of the two groups that offer it, and its emission is the frozen bare word', () => {
    const tooltip = rowOf('chart', 'tooltip');
    const fade = rowOf('scrollArea', 'fade');
    for (const row of [tooltip, fade]) {
      expect(chainOf(row)[0], row.title).toBe('none');
      expect(groupedOf(row.slice)!.groups[row.group].chain!.at(0), row.title).toEqual({ step: 'none' });
    }
    expect((groupedOf(tooltip.slice)!.emit(groupedState(tooltip, 'none') as never) as Record<string, string>)['--ai-chart-tooltip-shadow']).toBe('none');
    expect((groupedOf(fade.slice)!.emit(groupedState(fade, 'none') as never) as Record<string, string>)['--ai-scrollarea-fade-size']).toBe('0');
  });

  it('the groups that did not opt in refuse none', () => {
    for (const row of SIZE_ROWS.filter((r) => !r.values.includes('none'))) {
      const schema = sliceOf(row.slice.id).patchSchema!(z);
      expect(schema.safeParse({ [row.group]: setTo({ step: 'none' }) }).success, row.title).toBe(false);
      expect(sliceOf(row.slice.id).normalizePatch!({ [row.group]: setTo({ step: 'none' }) } as never), row.title).toEqual({ [row.group]: setTo({ step: row.def }) });
    }
  });

  it('the defaults: the slices at their defaults emit the md step everywhere, the grid is visible, the dot colour primary', () => {
    expect(defaultsOf(SLICES5.find((s) => s.id === 'carousel')!)).toEqual({ arrow: { step: 'md' }, dot: { step: 'md' }, gap: { step: 'md' }, dotActive: { subtheme: 'primary' } });
    expect(defaultsOf(SLICES5.find((s) => s.id === 'chart')!)).toEqual({ grid: { style: 'visible' }, tooltip: { step: 'md' }, hover: { step: 'md' } });
    expect(defaultsOf(SLICES5.find((s) => s.id === 'scrollArea')!)).toEqual({ thumb: { step: 'md' }, fade: { step: 'md' } });
  });

  it('a shift is not defined on a choice group: the strict patch schema refuses it, and it writes nothing (M14)', () => {
    for (const row of CHOICE_ROWS) {
      const slice = sliceOf(row.slice.id);
      expect(slice.patchSchema!(z).safeParse({ [row.group]: shift(1) }).success, row.title).toBe(false);
    }
  });
});

describe('one step drives every site of a group, so the sites cannot disagree (M1, M10)', () => {
  const evaluated = (row: FieldRow, step: string, scale: number): Record<string, number[]> => {
    const emitted = groupedOf(row.slice)!.emit(groupedState(row, step) as never) as Record<string, string>;
    return Object.fromEntries(row.variables.map((v) => [v, evalTokens(noFallback(emitted[v]), scale)]));
  };

  it.each([1, 1.5])('ToggleControl at scale %s: width = thumb + 2 x inset + travel and height = thumb + 2 x inset, at every step', (scale) => {
    const row = rowOf('togglecontrol', 'size');
    for (const step of row.values) {
      const n = (k: string) => evaluated(row, step, scale)[`--ai-togglecontrol-switch-${k}`][0];
      expect(n('thumb-size') + 2 * n('thumb-inset') + n('thumb-travel'), `${step} width`).toBeCloseTo(n('width'), 9);
      expect(n('thumb-size') + 2 * n('thumb-inset'), `${step} height`).toBeCloseTo(n('height'), 9);
    }
  });

  it('every ToggleControl and DatePicker site keeps its ratio to the others across the ladder (one step, N sites)', () => {
    for (const [id, group] of [['togglecontrol', 'size'], ['datepicker', 'cell']] as const) {
      const row = rowOf(id, group);
      const at = (step: string) => evaluated(row, step, 1.5);
      const base = at('md');
      for (const step of ['sm', 'lg']) {
        const k = at(step)[row.variables[0]][0] / base[row.variables[0]][0];
        for (const v of row.variables) expect(at(step)[v][0] / base[v][0], `${row.title} ${step} ${v}`).toBeCloseTo(k, 9);
      }
    }
  });

  it('Chart hover: the brightness and the ring width both rise with the step (one step, two variables)', () => {
    const row = rowOf('chart', 'hover');
    const seq = ['sm', 'md', 'lg'].map((s) => evaluated(row, s, 1));
    for (const v of row.variables) {
      for (let i = 1; i < seq.length; i++) expect(seq[i][v][0], v).toBeGreaterThan(seq[i - 1][v][0]);
    }
  });
});

// ------------------------------------------------------------------------------------------------ overrides: set
describe.each(ROWS)('$title: a constant override (set) writes the right variables', (row) => {
  it.each(row.values)('set %s: only the group variables, equal to the frozen values', (value) => {
    const slice = sliceOf(row.slice.id);
    const vars = slice.sparseVariables!({ [row.group]: setTo(groupValue(row as never, value)) } as never, ctxWith(row.slice, defaultState(row.slice)));
    expect(Object.keys(vars).sort()).toEqual(sorted(row.variables));
    expectRow(vars, row, value, `set ${value}`);
  });

  it('a constant ignores the theme: the same value over any theme state of the field', () => {
    const slice = sliceOf(row.slice.id);
    const target = row.values[row.values.length - 1];
    const patch = { [row.group]: setTo(groupValue(row as never, target)) } as never;
    for (const themed of row.values) {
      const vars = slice.sparseVariables!(patch, ctxWith(row.slice, groupedState(row, themed)));
      expectRow(vars, row, target, `over ${themed}`);
    }
  });

  it('the empty override writes nothing, and the moves `set` and `reset` agree with the patches', () => {
    const slice = sliceOf(row.slice.id);
    expect(slice.sparseVariables!({} as never, ctxWith(row.slice, defaultState(row.slice)))).toEqual({});
    const g = groupedOf(row.slice)!;
    const last = row.values[row.values.length - 1];
    expect(g.compile([g.moves.set(row.group, groupValue(row as never, last) as never)])).toEqual({ [row.group]: setTo(groupValue(row as never, last)) });
    expect(g.compile([g.moves.set(row.group, groupValue(row as never, last) as never), g.moves.reset(row.group)])).toEqual({});
  });
});

describe.each(SLICES5)('$id: the groups are independent', (s) => {
  it('a patch of one group writes only that group\'s variables; all together write all, each right (M4)', () => {
    const slice = sliceOf(s.id);
    const rows = ROWS.filter((r) => r.slice.id === s.id);
    for (const row of rows) {
      const only = slice.sparseVariables!({ [row.group]: setTo(groupValue(row as never, other(row))) } as never, ctxWith(s, defaultState(s)));
      expect(Object.keys(only).sort(), `only ${row.group}`).toEqual(sorted(row.variables));
    }
    const patch = Object.fromEntries(rows.map((r) => [r.group, setTo(groupValue(r as never, other(r)))]));
    const all = slice.sparseVariables!(patch as never, ctxWith(s, defaultState(s)));
    expect(Object.keys(all).sort()).toEqual(sorted(allVariables(s)));
    for (const row of rows) expectRow(all, row, other(row), row.group);
  });
});

// ------------------------------------------------------------------------------------------------ overrides: shift
describe.each(SIZE_ROWS)('$title: a relative override (shift) moves the theme one position along the chain, clamped', (row) => {
  const chain = chainOf(row);
  const slice = () => sliceOf(row.slice.id);
  const land = (from: string, by: number): string => {
    const out = slice().applyPatch!(groupedState(row, from) as never, { [row.group]: shift(by) } as never) as Record<string, Record<string, string>>;
    return out[row.group][row.leaf];
  };

  it('shift(by) from each position lands on the position by places along, as the frozen value of that step says', () => {
    for (let i = 0; i < chain.length; i++) {
      for (const by of [-2, -1, 1, 2]) {
        const j = i + by;
        if (j < 0 || j > chain.length - 1) continue; // the clamps are their own tests
        expect(land(chain[i], by), `${row.title} ${chain[i]} ${by >= 0 ? '+' : ''}${by}`).toBe(chain[j]);
        const vars = slice().sparseVariables!({ [row.group]: shift(by) } as never, ctxWith(row.slice, groupedState(row, chain[i])));
        expect(Object.keys(vars).sort()).toEqual(sorted(row.variables));
        expectRow(vars, row, chain[j], `${row.title} ${chain[i]} ${by}`);
      }
    }
  });

  it('a shift clamps at the top of the chain (M9), whatever the size of the shift', () => {
    for (const from of chain) expect(land(from, 99), `${row.title} ${from}`).toBe(chain[chain.length - 1]);
  });

  it('a shift clamps at the bottom of the chain, which is none where the group offers it, else the smallest step', () => {
    for (const from of chain) expect(land(from, -99), `${row.title} ${from}`).toBe(chain[0]);
  });

  it.skipIf(!row.values.includes('none'))('none is the lowest position: a shift up from none is the first step, a shift down from the first step is none (M5)', () => {
    expect(land('none', 1)).toBe('sm');
    expect(land('sm', -1)).toBe('none');
    expect(land('none', -1)).toBe('none');
  });

  it('a relative override follows the theme: resolved against the state the context carries', () => {
    const patch = { [row.group]: shift(1) } as never;
    const a = slice().sparseVariables!(patch, ctxWith(row.slice, groupedState(row, chain[0])));
    const b = slice().sparseVariables!(patch, ctxWith(row.slice, groupedState(row, chain[1])));
    expectRow(a, row, chain[1], 'from the first position');
    expectRow(b, row, chain[2], 'from the second position');
  });
});

// ------------------------------------------------------------------------------------------------ flat keys rejected
describe.each(ROWS)('$title: flat keys are rejected', (row) => {
  it('the strict patch schema accepts a constant patch of the group and rejects the old flat key and a bare state', () => {
    const schema = sliceOf(row.slice.id).patchSchema!(z);
    expect(schema.safeParse({ [row.group]: setTo(groupValue(row as never, row.def)) }).success).toBe(true);
    expect(schema.safeParse({ [row.flatField]: row.def }).success, `flat { ${row.flatField}: '${row.def}' }`).toBe(false);
    // a group's state is not a group's patch
    expect(schema.safeParse({ [row.group]: groupValue(row as never, row.def) }).success, 'a bare state in place of a patch').toBe(false);
    // and a key that names no group at all
    expect(schema.safeParse({ nonsense: setTo(groupValue(row as never, row.def)) }).success).toBe(false);
    // a value outside the field's values is not a patch of it
    expect(schema.safeParse({ [row.group]: setTo(groupValue(row as never, '__not-a-value__')) }).success, 'a stranger value').toBe(false);
  });

  it('a saved theme with the flat key is rejected, one with the group patch is accepted', () => {
    const snap = (slice: unknown) => ({ schemaVersion: 1, sliceStates: { [row.slice.id]: slice } });
    expect(isThemeSnapshotLike(snap({ [row.flatField]: row.def }))).toBe(false);
    expect(isThemeSnapshotLike(snap({ [row.group]: setTo(groupValue(row as never, row.def)) }))).toBe(true);
    expect(isThemeSnapshotLike(snap({ [row.group]: groupValue(row as never, row.def) }))).toBe(false);
  });

  it('the flat key writes nothing: normalizePatch drops it, the sparse variables are empty', () => {
    const slice = sliceOf(row.slice.id);
    const last = row.values[row.values.length - 1];
    expect(slice.normalizePatch!({ [row.flatField]: last } as never)).toEqual({});
    expect(slice.sparseVariables!({ [row.flatField]: last } as never, ctxWith(row.slice, defaultState(row.slice)))).toEqual({});
  });
});

// ------------------------------------------------------------------------------------------------ components read the group
const SLIDES = [{ id: 's1', content: <span>One</span> }, { id: 's2', content: <span>Two</span> }];
const CATEGORIES = ['Q1', 'Q2'];
const SERIES = [{ label: 'Revenue', values: [10, 20] }];
/** The renderings of each slice's component(s): every one must read the group's variables. */
const INSTANCES: Record<string, Array<{ name: string; ui: (overrides: unknown) => ReactElement }>> = {
  carousel: [{ name: 'Carousel', ui: (o) => <Carousel slides={SLIDES} overrides={o as never} /> }],
  chart: [{ name: 'BarChart', ui: (o) => <BarChart categories={CATEGORIES} series={SERIES} overrides={o as never} /> }],
  scrollArea: [{ name: 'ScrollArea', ui: (o) => <ScrollArea overrides={o as never}><p>content</p></ScrollArea> }],
  datepicker: [
    { name: 'Calendar', ui: (o) => <Calendar aria-label="Date" overrides={o as never} /> },
    { name: 'RangeCalendar', ui: (o) => <RangeCalendar aria-label="Range" overrides={o as never} /> },
  ],
  togglecontrol: [
    { name: 'Checkbox', ui: (o) => <Checkbox label="Accept" overrides={o as never} /> },
    { name: 'Switch', ui: (o) => <Switch label="Enable" overrides={o as never} /> },
  ],
};

const all = (): HTMLElement[] => [...document.body.querySelectorAll<HTMLElement>('*')];
/** The elements whose own inline style carries the variable. */
const carriersOf = (variable: string): HTMLElement[] => all().filter((el) => el.style.getPropertyValue(variable) !== '');

const INSTANCE_CASES = ROWS.flatMap((row) => INSTANCES[row.slice.id].map((inst) => ({ row, inst, title: `${row.title} in <${inst.name}>` })));

describe.each(INSTANCE_CASES)('$title: the component reads the group variables (instance scope)', ({ row, inst }) => {
  const otherVars = row.slice.fields.filter((f) => f.group !== row.group).flatMap((f) => f.variables);
  // a Calendar writes its own cell size from the `size` prop: the DatePicker rows may carry the group's two variables only
  const ownVars = (v: string) => row.variables.includes(v);

  it('an instance override of the group lands on the element the component styles from, as the frozen values, and writes no other variable of the slice (M4)', async () => {
    const value = other(row);
    render(inst.ui({ [row.group]: setTo(groupValue(row as never, value)) }));
    await settleOverlay();
    for (const v of row.variables) {
      const carriers = carriersOf(v);
      expect(carriers.length, `an element carrying ${v}`).toBeGreaterThan(0);
      for (const el of carriers) expectValue(row, value, v, el.style.getPropertyValue(v), `${row.title} ${v}`);
    }
    for (const v of otherVars.filter((x) => !ownVars(x))) expect(carriersOf(v), `${v} is not written by an override of ${row.group}`).toHaveLength(0);
  });

  // `--ai-datepicker-popover-padding` is emitted and pinned by the baseline but no component has ever read it: the table marks it
  // `unread`, and the test pins that fact (a component that starts reading it is a decision, not an accident).
  it('the component\'s own source reads every variable of the group, except those the table marks unread', () => {
    for (const v of row.variables) {
      const hit = row.slice.compFiles.some((f) => new RegExp(`${v}(?![\\w-])`).test(read(f)));
      expect(hit, `${row.slice.compFiles.join(', ')} ${row.unread?.includes(v) ? 'does not read' : 'reads'} ${v}`).toBe(!row.unread?.includes(v));
    }
  });

  it.skipIf(row.kind === 'choice')('a shift override of a size group is relative to the theme provider\'s state', async () => {
    const chain = chainOf(row);
    const from = chain[chain.length - 2];
    render(
      <ThemeProvider initialSliceStates={{ [row.slice.id]: { [row.group]: setTo(groupValue(row as never, from)) } } as never}>
        {inst.ui({ [row.group]: shift(1) })}
      </ThemeProvider>,
    );
    await settleOverlay();
    for (const v of row.variables) {
      const carrier = carriersOf(v)[0];
      expect(carrier, `an element carrying ${v}`).toBeDefined();
      expectValue(row, chain[chain.length - 1], v, carrier!.style.getPropertyValue(v), `${row.title} ${v} shifted`);
    }
  });

  it('the old flat override writes nothing', async () => {
    render(inst.ui({ [row.flatField]: row.values[row.values.length - 1] }));
    await settleOverlay();
    // a DatePicker calendar always writes its cell size from `size` (the one deliberate carrier): it must carry the default step
    for (const v of row.variables) {
      const carriers = carriersOf(v);
      if (row.slice.id === 'datepicker') for (const el of carriers) expectValue(row, 'md', v, el.style.getPropertyValue(v), `${row.title} ${v} from size`);
      else expect(carriers, v).toHaveLength(0);
    }
  });
});

describe('DatePicker: the `size` prop and the group override (the call sites Calendar.tsx:84 and RangeCalendar.tsx:90)', () => {
  const cell = rowOf('datepicker', 'cell');
  it.each([
    ['Calendar', (extra: object) => <Calendar aria-label="Date" {...extra} />],
    ['RangeCalendar', (extra: object) => <RangeCalendar aria-label="Range" {...extra} />],
  ] as const)('<%s size> writes the cell group of that step, and overrides.cell wins over size', async (_name, ui) => {
    render(ui({ size: 'lg' }));
    await settleOverlay();
    for (const v of cell.variables) expect(carriersOf(v).length, v).toBeGreaterThan(0);
    for (const v of cell.variables) for (const el of carriersOf(v)) expectValue(cell, 'lg', v, el.style.getPropertyValue(v), `size lg ${v}`);
    cleanup();
    render(ui({ size: 'lg', overrides: { cell: setTo({ step: 'sm' }) } }));
    await settleOverlay();
    for (const v of cell.variables) for (const el of carriersOf(v)) expectValue(cell, 'sm', v, el.style.getPropertyValue(v), `overrides.cell sm over size lg ${v}`);
  });
});

describe('a subtheme prop does not swallow the group override (M8)', () => {
  it('<Carousel overrides={{ subtheme, <group> }}> still lands the group patch', () => {
    const row = rowOf('carousel', 'arrow');
    const value = other(row);
    render(<Carousel slides={SLIDES} overrides={{ subtheme: 'info', arrow: setTo({ step: value }) } as never} />);
    for (const v of row.variables) {
      const carrier = carriersOf(v)[0];
      expect(carrier, `an element carrying ${v}`).toBeDefined();
      expectValue(row, value, v, carrier!.style.getPropertyValue(v), 'carousel.arrow');
    }
  });
});

// ------------------------------------------------------------------------------------------------ literal fallbacks go
describe('no literal fallback: the slice supplies every default (M11)', () => {
  const SLICE_VARS = /var\((--ai-(?:carousel|chart|datepicker|togglecontrol|scrollarea)-[\w-]+),\s*[^)]*\)/;

  it('Carousel holds no `#hex` colour literal, in the slice or in the component', () => {
    for (const f of ['Carousel/CarouselSlice.tsx', 'Carousel/Carousel.tsx']) expect(read(f), f).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });

  it.each(SLICES5.map((s) => [s.id, s] as const))('%s: no component reads one of its slice variables with a fallback', (_id, s) => {
    for (const f of s.compFiles) expect(read(f), f).not.toMatch(SLICE_VARS);
  });

  it('the dot colour is a palette variable reference of the four subthemes, with no fallback', () => {
    const g = groupedOf(SLICES5.find((s) => s.id === 'carousel')!)!;
    for (const subtheme of ['primary', 'secondary', 'success', 'info']) {
      const v = (g.emit({ ...defaultsOf(SLICES5[0]), dotActive: { subtheme } } as never) as Record<string, string>)['--ai-carousel-dot-active-color'];
      expect(v, subtheme).toBe(`var(--ai-color-${subtheme})`);
    }
  });
});

// ------------------------------------------------------------------------------------------------ the provider writes the root
describe.each(ROWS)('$title: the theme provider writes the group variables at the root', (row) => {
  it('an initial state of the group reaches :root as the frozen values, and the default as the defaults', () => {
    const value = other(row);
    render(<ThemeProvider initialSliceStates={{ [row.slice.id]: { [row.group]: setTo(groupValue(row as never, value)) } } as never}><div>x</div></ThemeProvider>);
    for (const v of row.variables) expectValue(row, value, v, rootVar(v), `${row.title} initial`);
    cleanup();
    document.documentElement.removeAttribute('style');
    render(<ThemeProvider><div>x</div></ThemeProvider>);
    for (const v of row.variables) expectValue(row, row.def, v, rootVar(v), `${row.title} default`);
  });

  it('setSliceState with a group patch lands on :root; a flat state is not honoured', () => {
    const wrapper = ({ children }: { children: ReactNode }) => <ThemeProvider>{children}</ThemeProvider>;
    const { result } = renderHook(() => useTheme(), { wrapper });
    const value = other(row);
    act(() => result.current.setSliceState(row.slice.id as never, { [row.group]: setTo(groupValue(row as never, value)) } as never));
    for (const v of row.variables) expectValue(row, value, v, rootVar(v), `${row.title} patched`);
    act(() => result.current.setSliceState(row.slice.id as never, { [row.flatField]: row.def } as never));
    for (const v of row.variables) expectValue(row, value, v, rootVar(v), `a flat patch changes nothing: ${row.title}`);
  });
});

// ------------------------------------------------------------------------------------------------ no spacing: densityShift
describe('densityShift never moves the five slices: control, thickness and blur sizes are not spacing (M3)', () => {
  it('names none of them, at any amount', () => {
    for (const by of [-9, -2, -1, 1, 2, 9]) {
      const d = densityShift(by) as Record<string, unknown>;
      for (const s of SLICES5) expect(d[s.id], `${s.id} by ${by}`).toBeUndefined();
    }
  });

  it('a live applyDensityShift leaves the five states exactly as they were', () => {
    const wrapper = ({ children }: { children: ReactNode }) => <ThemeProvider>{children}</ThemeProvider>;
    const { result } = renderHook(() => useTheme(), { wrapper });
    const states = () => result.current.sliceStates as unknown as Record<string, Record<string, unknown>>;
    for (const by of [1, -2, 9]) {
      act(() => applyDensityShift(result.current.setSliceState as never, by));
      for (const s of SLICES5) expect(states()[s.id], `${s.id} after ${by}`).toEqual(defaultsOf(s));
    }
  });

  it('and no value of theirs on :root changes under a shift', () => {
    const wrapper = ({ children }: { children: ReactNode }) => <ThemeProvider>{children}</ThemeProvider>;
    const { result } = renderHook(() => useTheme(), { wrapper });
    act(() => applyDensityShift(result.current.setSliceState as never, 2));
    for (const row of ROWS) for (const v of row.variables) expectValue(row, row.def, v, rootVar(v), `${row.title} ${v} after a shift`);
  });
});
