/**
 * #1308 step 7, batch 8 (Tooltip, Viewer): the two slices become grouped.
 *
 * Contract (#1308 step 7 comment, "Contract for every batch", items 1-3, the batch 8 brief and the owner ruling of 2026-12-18,
 * "keep the literals, group the choice"). Oracle for every expected value: `fixtures/slicesPre1308s7h.json`, the emission of the
 * flat slices at f6a9ff7, and the rulings:
 *   - Tooltip: `theme` (dark | light | accent) is a `choiceGroup` owning bg and color; `size` (Size3) is a control-domain
 *     `scaleGroup` (axis `step`) driving the padding (two factors, .1875 and .3125) and a mapped font size (sm -> xs, else sm);
 *     the border radius is a `constGroup`. `dark` stays `#111827` / `#ffffff`, `light` is `--ai-color-surface` / `--ai-color-text`,
 *     `accent` is `--ai-color-accent` / `--ai-color-on-accent`. Only the `var()` literal fallbacks go.
 *   - Viewer: `navButtonSize` (Size3) is a control-domain step group (factor 1.375); `captionStyle` (plain | contrast) is a
 *     `choiceGroup` emitting caption-bg and caption-color. `contrast` stays `rgba(0, 0, 0, 0.75)` / `#ffffff`, `plain` stays
 *     `transparent` / `--ai-color-text`.
 *   - Neither slice uses the spacing scale, so neither moves under `densityShift` (axis `step`). Colour pairing (#1290) is a
 *     separate item and not tested here.
 *
 * The comparison ignores `var()` fallbacks and rounds a decimal to nine places; see the baseline test.
 *
 * Nothing here is read from the grouped code. The group names (`theme`, `size`, `corner`; `navButtonSize`, `captionStyle`), the
 * choice fields (`theme`; `style`) and the `<id>Grouped` exports are the test author's API choices; see `testUtils/slicesBatch8.ts`.
 *
 * CALL SITES the implementer must move (they build flat patches, read the old flat state or import the old exports; the tests that
 * did are updated in this commit, the source is not):
 *  - `Tooltip/Tooltip.tsx:17,93,111`: `overrides?: Partial<TooltipSliceState> & { subtheme }` becomes the patch type and
 *    `useSliceOverrides(TooltipThemeSlice, overrides)` becomes the instance-scoped hook over `tooltipGrouped` (a shift of `size` is
 *    relative to the theme provider's state). Its reads `var(--ai-tooltip-padding)`, `var(--ai-tooltip-font-size, 0.75rem)`,
 *    `var(--ai-tooltip-border-radius, var(--ai-radius-md))`, `var(--ai-tooltip-bg, var(--ai-color-text, #111827))`,
 *    `var(--ai-tooltip-color, ...)` (:168-173) and the arrow's `--ai-arrow-bg` (:186) hold fallbacks of slice variables; they go
 *    (checked below, as batch 7 did for the Slider reads).
 *  - `Viewer/ViewerContent.tsx:10,55,77`: `overrides?: Partial<ViewerSliceState> & { subtheme }` and `useSliceOverrides(ViewerThemeSlice,
 *    overrides)` likewise; the reads `var(--ai-viewer-caption-bg, transparent)` and `var(--ai-viewer-caption-color, var(--ai-color-text,
 *    #111827))` (:332,333) lose their fallbacks. `Viewer/Viewer.tsx` passes through only.
 *  - `ThemeEditor/sliceEditorControls.tsx:77,1033-1060,1088-1106`: the `viewer` control (`onChange({ ...state, navButtonSize })`,
 *    `captionStyle`) and the `tooltip` control (`theme`, `size`) emit patches through the moves; the imports of `ViewerSliceState`
 *    and `TooltipSliceState` follow. The exported types `TooltipTheme`, `TooltipSize`, `ViewerNavButtonSize` and `ViewerCaptionStyle`
 *    STAY exported with the same members (`scaleControl.law` and the control field table import them).
 *  - `theme/registerThemeSlices.ts` (the two `*ThemeSlice` object literals stay exported), `src/index.ts`, the manifest
 *    (`Partial<XSliceState>` prop types are regenerated, `ai-docs/component-manifest.json`, `ai-docs/manifest/overlays.json`).
 *  - `demo/`: no flat Tooltip or Viewer override is written there (`demo/harness/overlay-exit.tsx:77` passes `SUB`, a subtheme, which
 *    is not a slice key); `ai-docs/*.md` names none. Nothing to move.
 *  - Tests moved in this commit: `componentSlices.test` (Tooltip accent + sm), `scaleSlices2b.pinned` (x4 Tooltip: fallback,
 *    theme/font size), `scaleFontSizeSites` (Tooltip), `scaleLadderScan.law` (two register entries, two ladder rows),
 *    `domainAttribution.law` (Tooltip `overrides={{ theme }}`), `testUtils/controlFields` (two rows nest per group), and the pinning
 *    lists (`groupedSlice.law`, `fold.slices.law`, `moves.law`, `themeSnapshot.schema.law`, `closedTerm.law`, `groupedSliceArbs`
 *    with `UNIT_GROUPS.tooltip = ['corner']`). `scaleControl.law` keeps its type-level rows (the four types stay exported).
 *    The frozen `borderModePre1289.json` names neither slice and is untouched.
 *
 * Laws: the patch algebra of a grouped slice (set / strict schema; shift on the two step groups only), the group emission contract,
 * the step axis (no density move), the choice normalize rule. These tests fail until the slices are grouped; the baseline test
 * passes before and after.
 *
 * MUTATION PROOFS (plausible misreadings, and the test that catches each). They are PLANTED against the implementation once it
 * exists; at the commit of this file there is no grouped code, so the run is recorded by the implementer's review, not here:
 *  M1  a tooltip theme mapped to another theme's pair (light writing the accent pair, or bg and color swapped) -> the baseline,
 *      "set <option>: only the group variables, equal to the frozen values".
 *  M2  `dark` rewritten to a palette variable (the owner ruling keeps `#111827` / `#ffffff`), or `contrast` to a palette variable ->
 *      the baseline, "the literals the ruling keeps".
 *  M3  the padding's two factors swapped or one dropped (.1875 / .3125) -> the baseline, "every step emits the frozen value".
 *  M4  the font size mapped wrongly (lg -> xs, sm -> sm, or md -> xs) -> the baseline, "the font size is xs at sm, sm above".
 *  M5  the size group on the space unit or the thickness unit, or on the spacing axis (so densityShift would move it) -> "every site
 *      reads the control unit", "the axis is step", "densityShift names neither slice".
 *  M6  a ladder with `xs` or `none`, or a default other than `md` -> "the ladder is exactly the three steps".
 *  M7  the radius no longer constant (varying with the theme or the size) or a `choiceGroup` / editor control for it -> "the corner is
 *      a unit group".
 *  M8  an override of one group writes a sibling's variables (the theme patch writing the padding, a caption patch writing the nav
 *      size) -> "the groups are independent", "a constant writes only its own variables".
 *  M9  a shift resolved against the slice default, not the theme provider's state (`getSparseVariables` kept) -> "a shift override is
 *      relative to the theme provider's state".
 *  M10 a shift defined on a choice group (theme or caption style) -> "no shift on a choice".
 *  M11 normalize of a choice keeping a stranger (a number, `DARK`) or throwing -> "normalize of a choice", the baseline's corrupted
 *      cases.
 *  M12 the strict schema accepting a fourth theme, a third caption style or a stray key -> "the strict schema takes the options only".
 *  M13 a flat key still accepted by the patch schema or a saved theme (`theme: 'light'`, `size: 'lg'`, `captionStyle: 'contrast'`,
 *      `navButtonSize: 'lg'`) -> "flat keys are rejected".
 *  M14 a hand-written `getCSSVariables` / `fieldVars` / `XCSSVariables` left in a slice file, or `choiceGroup` / `scaleGroup` /
 *      `constGroup` not used where the ruling names them -> the construction scans.
 *  M15 the `var()` literal fallbacks kept (`#ffffff`, `#8b5cf6`, `#111827` as a fallback) -> "no literal fallback".
 *  M16 a component keeping the flat override type or reading the old keys -> "the component reads the group variables", "the old flat
 *      override writes nothing".
 *  M17 the editor writing a flat key, or one control changing two leaves -> "Theme Editor".
 *  M18 the nav button factor wrong (1.375) or on a different unit -> the baseline, "every site reads the control unit".
 *  M19 the clamp off by one at either end of the Size3 chain, or a chain with `none` -> "a relative override moves one position,
 *      clamped".
 *  M20 a corrupted stored value not the default (an unknown size, an unknown theme) -> the baseline's corrupted cases.
 *  M21 the grouped export, the default state or the exported `get<Name>Variables` helper missing -> "keeps the exported helpers".
 *  M22 the contrast caption losing its translucent background (`rgba(0, 0, 0, 0.75)`) or the plain caption not transparent -> the
 *      baseline, "set <option>" for the viewer.
 *
 * MUTATION RUN (against 0bf3972, this file plus slicesBatch8.baseline.test.ts, each mutation planted in src and reverted; failed
 * tests in brackets): M1 [8] M2 [19] M3 [36] M4 [26] M5 [37] M6 [2] M7 [24] M8 [2] M9 [2] M10 [2] M11 [2] M12 [2] M13 [2] M14 [2]
 * M15 [2] M16 [1] M17 [1] M18 [32] M19 [2] M20 [9] M21 [1] M22 [10]. All 22 caught. Two re-aims: M9 was first planted as
 * `useSliceOverrides` in Tooltip (which already resolves against the provider, so equivalent) and then as `getSparseVariables`
 * without the context; it survived until a test defect was fixed: the shift tests used sm + 2 = lg, which is also md + 2, so they
 * could not tell the provider's state from the slice default; they now use sm + 1 (md against the default's lg). M19 plants both
 * clamps (`stepChain.at` and `patchOps`); the first alone is equivalent.
 */
import { describe, it, expect, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { render, renderHook, act, cleanup, screen, fireEvent, within, waitFor } from '@testing-library/react';
import { useState, type ReactElement, type ReactNode } from 'react';
import { z } from 'zod';
import baseline from './fixtures/slicesPre1308s7h.json';
import { ThemeProvider, useTheme } from '../theme/themeContext';
import { densityShift, applyDensityShift } from '../theme/densityShift';
import { setTo, shift } from '../theme/patchAlgebra';
import { isThemeSnapshotLike } from '../theme/themePersistence';
import type { GroupedSlice, GroupDefs } from '../theme/groupedSlice';
import type { ThemeSliceContext } from '../theme/slice';
import { editableGroupNames, isUnitGroup } from '../theme/groups/constGroup';
import { rootVar } from './testUtils/documentStyles';
import { SLICE_EDITOR_CONTROLS } from '../components/ThemeEditor/sliceEditorControls';
import { landEditorChange } from './testUtils/landEditorChange';
import {
  CHOICE_ROWS, DEFAULTS, DEFAULT_KEY, S3, SLICES8, STEP_ROWS, TOOLTIP_SPEC, VIEWER_SPEC, choiceOf, choiceState, choiceValue, groupedState, rowOf,
  sliceOf, stepValue, tooltipKey, viewerKey, type ChoiceRow, type SliceSpec8, type StepRow,
} from './testUtils/slicesBatch8';
import * as TooltipMod from '../components/Tooltip/TooltipSlice';
import * as ViewerMod from '../components/Viewer/ViewerSlice';
import { Tooltip } from '../components/Tooltip/Tooltip';
import { ViewerContent } from '../components/Viewer/ViewerContent';

afterEach(() => {
  cleanup();
  document.documentElement.removeAttribute('style');
});

interface Frozen { slices: Record<string, { states: Record<string, { vars: Record<string, string> }> }> }
const FROZEN = baseline as unknown as Frozen;
/** `var(--x, fallback)` -> `var(--x)`, and a decimal rounded to nine places (see the baseline test). */
const canon = (v: string): string => v.replace(/var\((--[\w-]+),[^()]*\)/g, 'var($1)').replace(/\d+\.\d+/g, (n) => String(Number(Number(n).toFixed(9))));
const sorted = (xs: readonly string[]): string[] => [...xs].sort();
const frozenState = (id: string, key: string): Record<string, string> => FROZEN.slices[id].states[key].vars;
const frozenOf = (row: StepRow, value: string, variable: string): string => canon(frozenState(row.slice.id, row.frozenKey(value))[variable]);
const frozenChoice = (row: ChoiceRow, option: string, variable: string): string => canon(frozenState(row.slice.id, row.frozenKey(option))[variable]);

function expectValue(actual: unknown, expected: string, label: string): void {
  expect(actual, `${label}: is written`).toBeDefined();
  expect(canon(String(actual)), label).toBe(expected);
}
function expectRow(vars: Record<string, unknown>, row: StepRow, value: string, label: string): void {
  for (const v of row.variables) expectValue(vars[v], frozenOf(row, value, v), `${label} ${v}`);
}
function expectChoice(vars: Record<string, unknown>, row: ChoiceRow, option: string, label: string): void {
  for (const v of row.variables) expectValue(vars[v], frozenChoice(row, option, v), `${label} ${v}`);
}

const MODS: Record<string, Record<string, unknown>> = { tooltip: TooltipMod, viewer: ViewerMod };
const groupedOf = (s: SliceSpec8): GroupedSlice<GroupDefs> => MODS[s.id][s.groupedExport] as GroupedSlice<GroupDefs>;

const SRC = path.join(__dirname, '..');
/** The file with comments stripped (a scan sees only executable text). */
const stripComments = (src: string): string => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:\\'"`])\/\/.*$/gm, '$1');
const read = (file: string): string => stripComments(fs.readFileSync(path.join(SRC, 'components', file), 'utf8'));

const ctxWith = (s: SliceSpec8, state: unknown): ThemeSliceContext => ({ sliceStates: { [s.id]: state } }) as unknown as ThemeSliceContext;
const defaultState = (s: SliceSpec8): Record<string, unknown> => sliceOf(s.id).defaultState as Record<string, unknown>;
const lastOf = (xs: readonly string[]): string => xs[xs.length - 1];
const otherOption = (row: ChoiceRow): string => row.options.find((o) => o !== row.def)!;

// ------------------------------------------------------------------------------------------------ construction
describe.each(SLICES8)('$id: the slice is built by defineGroupedSlice', (s) => {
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
    expect(Object.keys(slice.ownedVars ?? {})).toEqual(s.groups);
    const g = groupedOf(s);
    for (const name of s.groups) expect(sorted(slice.ownedVars?.[name] ?? []), `${s.id}.${name}`).toEqual(sorted([...g.groups[name].vars]));
  });

  it('the slice file holds no hand-written getCSSVariables, no fieldVars, no XCSSVariables interface, and exports the ThemeSlice object literal (M14)', () => {
    const src = read(s.sliceFile);
    expect(src).toMatch(/defineGroupedSlice\s*\(/);
    expect(src).not.toMatch(/\bfieldVars\s*:/);
    expect(src).not.toMatch(/\bgetCSSVariables\s*:\s*(?!\w+\.theme)/);
    expect(src).not.toMatch(/interface\s+\w*CSSVariables\b/);
    expect(src).toMatch(new RegExp(`export const ${s.themeExport}\\b`));
    expect(src).toMatch(new RegExp(`id:\\s*'${s.id}'`));
  });

  it('keeps the exported helpers a component and a test call: the default state and the variable getter (M21)', () => {
    const mod = MODS[s.id];
    expect(mod[`default${s.name}State`], `default${s.name}State`).toEqual(DEFAULTS[s.id]);
    const getter = mod[`get${s.name}Variables`] as (state?: unknown) => Record<string, string>;
    const want = FROZEN.slices[s.id].states[DEFAULT_KEY[s.id]].vars;
    for (const out of [getter(), getter(DEFAULTS[s.id])]) {
      expect(sorted(Object.keys(out))).toEqual(sorted(s.variables));
      for (const [name, raw] of Object.entries(want)) expect(canon(out[name]), name).toBe(canon(raw));
    }
  });
});

describe('the kinds are used where the ruling names them (M14)', () => {
  it('TooltipSlice builds its theme with choiceGroup, its size with scaleGroup and its radius with constGroup', () => {
    const src = read('Tooltip/TooltipSlice.tsx');
    expect(src).toMatch(/from\s+'\.\.\/\.\.\/theme\/groups\/choiceGroup'/);
    expect(src).toMatch(/choiceGroup\s*\(/);
    expect(src).toMatch(/from\s+'\.\.\/\.\.\/theme\/groups\/scaleGroup'/);
    expect(src).toMatch(/scaleGroup\s*\(/);
    expect(src).toMatch(/from\s+'\.\.\/\.\.\/theme\/groups\/constGroup'/);
    expect(src).toMatch(/constGroup\s*\(/);
  });

  it('ViewerSlice builds its caption style with choiceGroup and its nav button size on a shared step kind', () => {
    const src = read('Viewer/ViewerSlice.tsx');
    expect(src).toMatch(/from\s+'\.\.\/\.\.\/theme\/groups\/choiceGroup'/);
    expect(src).toMatch(/choiceGroup\s*\(/);
    expect(src).toMatch(/(stepGroup|scaleGroup)\s*\(/);
  });
});

// ------------------------------------------------------------------------------------------------ the size groups
describe.each(STEP_ROWS)('$title: a size group of the Size3 ladder', (row) => {
  const g = () => groupedOf(row.slice);
  const slice = () => sliceOf(row.slice.id);

  it('owns exactly its variables and emits the frozen value of each, for every step (M3, M18, M20)', () => {
    expect(sorted([...g().groups[row.group].vars])).toEqual(sorted(row.variables));
    for (const value of row.values) {
      const emitted = g().emit(groupedState(row, value) as never) as Record<string, string>;
      expect(sorted(Object.keys(emitted)), value).toEqual(sorted(row.slice.variables));
      expectRow(emitted, row, value, `${row.title}=${value}`);
    }
  });

  it('the ladder is exactly the three steps, with no `none`, and the default is the flat default (M6)', () => {
    const schema = g().groups[row.group].schema(z) as unknown as { safeParse: (x: unknown) => { success: boolean } };
    for (const v of row.values) expect(schema.safeParse({ step: v }).success, v).toBe(true);
    for (const bad of ['none', 'xs', 'xl', 'hairline', '', 'MD', '30rem']) expect(schema.safeParse({ step: bad }).success, bad).toBe(false);
    expect(schema.safeParse({ step: row.def, extra: 1 }).success).toBe(false);
    expect(g().groups[row.group].defaultValue).toEqual({ step: row.def });
  });

  it('every length site reads the control unit and no other (M5, M18)', () => {
    const emitted = g().emit(groupedState(row, row.def) as never) as Record<string, string>;
    // the tooltip font size is a typography step, not a length of the unit
    const lengths = row.variables.filter((v) => !v.endsWith('font-size'));
    expect(lengths.length).toBeGreaterThan(0);
    for (const v of lengths) {
      expect(emitted[v], v).toContain('var(--ai-unit-control)');
      for (const u of ['space', 'thickness', 'radius', 'blur', 'alpha']) expect(emitted[v], `${v} ${u}`).not.toContain(`--ai-unit-${u}`);
    }
  });

  it('the axis is `step`: the size never moves with densityShift (M5)', () => {
    expect(g().groups[row.group].chain?.axis, row.title).toBe('step');
  });

  it.each(row.values)('set %s: only the group variables, equal to the frozen values', (value) => {
    const vars = slice().sparseVariables!({ [row.group]: setTo(stepValue(value)) } as never, ctxWith(row.slice, defaultState(row.slice)));
    expect(sorted(Object.keys(vars))).toEqual(sorted(row.variables));
    expectRow(vars, row, value, `set ${value}`);
  });

  it('a constant ignores the theme, the empty override writes nothing, and the moves `set` and `reset` agree with the patches (M8)', () => {
    const target = lastOf(row.values);
    for (const themed of row.values) {
      const vars = slice().sparseVariables!({ [row.group]: setTo(stepValue(target)) } as never, ctxWith(row.slice, groupedState(row, themed)));
      expectRow(vars, row, target, `over ${themed}`);
    }
    expect(slice().sparseVariables!({} as never, ctxWith(row.slice, defaultState(row.slice)))).toEqual({});
    expect(g().compile([g().moves.set(row.group, stepValue(target) as never)])).toEqual({ [row.group]: setTo(stepValue(target)) });
    expect(g().compile([g().moves.set(row.group, stepValue(target) as never), g().moves.reset(row.group)])).toEqual({});
  });

  describe('a relative override (shift) moves the theme one position along the chain, clamped (M19)', () => {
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
        expect(land(from, 99), `${from} +99`).toBe(lastOf(chain));
        expect(land(from, -99), `${from} -99`).toBe(chain[0]);
      }
    });

    it('is resolved against the state the context carries (M9)', () => {
      const patch = { [row.group]: shift(1) } as never;
      expectRow(slice().sparseVariables!(patch, ctxWith(row.slice, groupedState(row, chain[0]))), row, chain[1], 'from the first position');
      expectRow(slice().sparseVariables!(patch, ctxWith(row.slice, groupedState(row, chain[1]))), row, chain[2], 'from the second position');
    });
  });

  describe('flat keys are rejected (M13)', () => {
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
      const last = lastOf(row.values);
      expect(slice().normalizePatch!({ [row.flatField]: last } as never)).toEqual({});
      expect(slice().sparseVariables!({ [row.flatField]: last } as never, ctxWith(row.slice, defaultState(row.slice)))).toEqual({});
    });
  });

  describe('the theme provider writes the group variables at the root', () => {
    it('an initial state of the group reaches :root as the frozen values, and the default as the defaults', () => {
      const value = row.values.find((v) => v !== row.def)!;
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
      const value = row.values.find((v) => v !== row.def)!;
      act(() => result.current.setSliceState(row.slice.id as never, { [row.group]: setTo(stepValue(value)) } as never));
      for (const v of row.variables) expectValue(rootVar(v), frozenOf(row, value, v), `${row.title} patched ${v}`);
      act(() => result.current.setSliceState(row.slice.id as never, { [row.flatField]: row.def } as never));
      for (const v of row.variables) expectValue(rootVar(v), frozenOf(row, value, v), `a flat patch changes nothing: ${row.title} ${v}`);
    });
  });
});

describe('Tooltip: the size drives the padding and a mapped font size (M3, M4)', () => {
  const g = groupedOf(TOOLTIP_SPEC);
  const emitAt = (step: string) => g.emit(groupedState(rowOf('tooltip'), step) as never) as Record<string, string>;

  it('the font size is xs at sm and sm at md and lg (lg keeps the md face, so only the box grows)', () => {
    expect(emitAt('sm')['--ai-tooltip-font-size']).toBe('var(--ai-font-size-xs)');
    expect(emitAt('md')['--ai-tooltip-font-size']).toBe('var(--ai-font-size-sm)');
    expect(emitAt('lg')['--ai-tooltip-font-size']).toBe('var(--ai-font-size-sm)');
  });

  it('the padding is two control-unit lengths with the factors .1875 and .3125, at every step', () => {
    for (const step of S3) {
      const padding = canon(emitAt(step)['--ai-tooltip-padding']);
      // two `calc(unit * scale * step * factor)` lengths, side by side: the factor is the last number of each
      const factors = [...padding.matchAll(/\* ([\d.]+)\)/g)].map((m) => Number(m[1]));
      expect(factors, step).toHaveLength(2);
      expect(factors[0], step).toBeCloseTo(0.1875, 9);
      expect(factors[1], step).toBeCloseTo(0.3125, 9);
      expect(padding.match(/var\(--ai-unit-control\)/g) ?? [], step).toHaveLength(2);
      expect(padding.match(new RegExp(`var\\(--ai-scale-${step}\\)`, 'g')) ?? [], step).toHaveLength(2);
    }
  });
});

// ------------------------------------------------------------------------------------------------ the choice groups
describe.each(CHOICE_ROWS)('$title: a choice group', (row) => {
  const g = () => groupedOf(row.slice);
  const slice = () => sliceOf(row.slice.id);
  const group = () => g().groups[row.group] as unknown as {
    defaultValue: unknown; normalize: (x: unknown) => unknown; schema: (z: unknown) => { safeParse: (x: unknown) => { success: boolean } };
    vars: readonly string[]; chain?: unknown;
  };

  it('owns exactly its variables and emits the frozen value of each, for every option (M1, M22)', () => {
    expect(sorted([...group().vars])).toEqual(sorted(row.variables));
    expect(group().defaultValue).toEqual(choiceValue(row, row.def));
    for (const option of row.options) {
      const emitted = g().emit(choiceState(row, option) as never) as Record<string, string>;
      expect(sorted(Object.keys(emitted)), option).toEqual(sorted(row.slice.variables));
      expectChoice(emitted, row, option, `${row.title}=${option}`);
    }
  });

  it('normalize of a choice: the options stand, anything else (a number, a case change, a word, a non-record) is the default option (M11)', () => {
    for (const option of row.options) expect(group().normalize(choiceValue(row, option)), option).toEqual(choiceValue(row, option));
    for (const bad of [{ [row.field]: 7 }, { [row.field]: row.def.toUpperCase() }, { [row.field]: 'other' }, { [row.field]: undefined }, { [row.field]: null }, {}, { [row.flatField === row.field ? 'x' : row.flatField]: otherOption(row) }, row.def, null, undefined, 7, []]) {
      expect(group().normalize(bad), JSON.stringify(bad)).toEqual(choiceValue(row, row.def));
    }
  });

  it('the strict schema takes the options only (M12)', () => {
    const schema = group().schema(z);
    for (const option of row.options) expect(schema.safeParse(choiceValue(row, option)).success, option).toBe(true);
    for (const bad of [{ [row.field]: 'other' }, { [row.field]: row.def.toUpperCase() }, { [row.field]: 7 }, { ...choiceValue(row, row.def), extra: 1 }, {}, row.def, null]) {
      expect(schema.safeParse(bad).success, JSON.stringify(bad)).toBe(false);
    }
  });

  it.each(row.options)('set %s: only the group variables, equal to the frozen values, whatever the theme holds (M8)', (option) => {
    for (const themed of row.options) {
      const vars = slice().sparseVariables!({ [row.group]: setTo(choiceValue(row, option)) } as never, ctxWith(row.slice, choiceState(row, themed)));
      expect(sorted(Object.keys(vars)), `${option} over ${themed}`).toEqual(sorted(row.variables));
      expectChoice(vars, row, option, `set ${option} over ${themed}`);
    }
    expect(g().compile([g().moves.set(row.group, choiceValue(row, option) as never)])).toEqual({ [row.group]: setTo(choiceValue(row, option)) });
    expect(g().compile([g().moves.set(row.group, choiceValue(row, option) as never), g().moves.reset(row.group)])).toEqual({});
  });

  it('no shift on a choice: it has no chain, a bare shift throws and the strict schema refuses it (M10)', () => {
    expect(group().chain).toBeUndefined();
    expect(() => g().apply(g().defaultState as never, { [row.group]: shift(1) } as never)).toThrow();
    expect(slice().patchSchema!(z).safeParse({ [row.group]: shift(1) }).success).toBe(false);
  });

  describe('flat keys are rejected (M13)', () => {
    it('the strict patch schema accepts a constant patch of the group and rejects the old flat key, a bare state and a stranger option', () => {
      const schema = slice().patchSchema!(z);
      for (const option of row.options) expect(schema.safeParse({ [row.group]: setTo(choiceValue(row, option)) }).success, option).toBe(true);
      expect(schema.safeParse({ [row.flatField]: otherOption(row) }).success, `flat { ${row.flatField} }`).toBe(false);
      expect(schema.safeParse({ [row.group]: choiceValue(row, row.def) }).success, 'a bare state in place of a patch').toBe(false);
      expect(schema.safeParse({ [row.group]: setTo({ [row.field]: 'other' }) }).success, 'a stranger option').toBe(false);
    });

    it('a saved theme with the flat key is rejected, one with the group patch is accepted', () => {
      const snap = (x: unknown) => ({ schemaVersion: 1, sliceStates: { [row.slice.id]: x } });
      expect(isThemeSnapshotLike(snap({ [row.flatField]: otherOption(row) }))).toBe(false);
      expect(isThemeSnapshotLike(snap({ [row.group]: setTo(choiceValue(row, otherOption(row))) }))).toBe(true);
      expect(isThemeSnapshotLike(snap({ [row.group]: choiceValue(row, otherOption(row)) }))).toBe(false);
    });

    it('the flat key writes nothing: normalizePatch drops it, the sparse variables are empty', () => {
      const flat = { [row.flatField]: otherOption(row) } as never;
      expect(slice().normalizePatch!(flat)).toEqual({});
      expect(slice().sparseVariables!(flat, ctxWith(row.slice, defaultState(row.slice)))).toEqual({});
    });
  });

  it('the theme provider writes the options at the root: initial state, default, runtime patch, a flat state not honoured', () => {
    const option = otherOption(row);
    render(<ThemeProvider initialSliceStates={{ [row.slice.id]: { [row.group]: setTo(choiceValue(row, option)) } } as never}><div>x</div></ThemeProvider>);
    for (const v of row.variables) expectValue(rootVar(v), frozenChoice(row, option, v), `${row.title} initial ${v}`);
    cleanup();
    document.documentElement.removeAttribute('style');
    const wrapper = ({ children }: { children: ReactNode }) => <ThemeProvider>{children}</ThemeProvider>;
    const { result } = renderHook(() => useTheme(), { wrapper });
    for (const v of row.variables) expectValue(rootVar(v), frozenChoice(row, row.def, v), `${row.title} default ${v}`);
    act(() => result.current.setSliceState(row.slice.id as never, { [row.group]: setTo(choiceValue(row, option)) } as never));
    for (const v of row.variables) expectValue(rootVar(v), frozenChoice(row, option, v), `${row.title} patched ${v}`);
    act(() => result.current.setSliceState(row.slice.id as never, { [row.flatField]: row.def } as never));
    for (const v of row.variables) expectValue(rootVar(v), frozenChoice(row, option, v), `a flat state changes nothing ${v}`);
  });
});

describe('the literals the owner ruling keeps, and the palette variables it names (M1, M2, M22)', () => {
  const tg = groupedOf(TOOLTIP_SPEC);
  const vg = groupedOf(VIEWER_SPEC);
  const theme = (t: string) => tg.emit({ ...DEFAULTS.tooltip, theme: { theme: t } } as never) as Record<string, string>;
  const caption = (s: string) => vg.emit({ ...DEFAULTS.viewer, captionStyle: { style: s } } as never) as Record<string, string>;

  it('Tooltip dark is #111827 on #ffffff exactly; light and accent are palette variable references with no fallback', () => {
    expect(theme('dark')['--ai-tooltip-bg']).toBe('#111827');
    expect(theme('dark')['--ai-tooltip-color']).toBe('#ffffff');
    expect(theme('light')['--ai-tooltip-bg']).toBe('var(--ai-color-surface)');
    expect(theme('light')['--ai-tooltip-color']).toBe('var(--ai-color-text)');
    expect(theme('accent')['--ai-tooltip-bg']).toBe('var(--ai-color-accent)');
    expect(theme('accent')['--ai-tooltip-color']).toBe('var(--ai-color-on-accent)');
  });

  it('Viewer contrast is rgba(0, 0, 0, 0.75) on #ffffff exactly; plain is transparent on the text colour variable, with no fallback', () => {
    expect(caption('contrast')['--ai-viewer-caption-bg']).toBe('rgba(0, 0, 0, 0.75)');
    expect(caption('contrast')['--ai-viewer-caption-color']).toBe('#ffffff');
    expect(caption('plain')['--ai-viewer-caption-bg']).toBe('transparent');
    expect(caption('plain')['--ai-viewer-caption-color']).toBe('var(--ai-color-text)');
  });
});

// ------------------------------------------------------------------------------------------------ the tooltip's corner
describe('Tooltip: the corner is a unit group (M7)', () => {
  const g = groupedOf(TOOLTIP_SPEC);
  const slice = sliceOf('tooltip');

  it('is a constGroup owning the one radius variable, with the unit value, and an editor has nothing to control there', () => {
    const corner = g.groups.corner;
    expect(isUnitGroup(corner as never)).toBe(true);
    expect([...corner.vars]).toEqual(['--ai-tooltip-border-radius']);
    expect(corner.defaultValue).toEqual({});
    expect(editableGroupNames(g.groups as never)).toEqual(['theme', 'size']);
  });

  it('writes the palette radius step for every theme and every size', () => {
    for (const t of ['dark', 'light', 'accent']) {
      for (const size of S3) {
        const vars = g.emit({ theme: { theme: t }, size: { step: size }, corner: {} } as never) as Record<string, string>;
        expect(vars['--ai-tooltip-border-radius'], `${t} ${size}`).toBe('var(--ai-radius-sm)');
      }
    }
  });

  it('is written by no override: a patch of the theme or the size never names the radius', () => {
    const ctx = ctxWith(TOOLTIP_SPEC, defaultState(TOOLTIP_SPEC));
    expect(Object.keys(slice.sparseVariables!({ theme: setTo({ theme: 'light' }) } as never, ctx))).not.toContain('--ai-tooltip-border-radius');
    expect(Object.keys(slice.sparseVariables!({ size: setTo({ step: 'lg' }) } as never, ctx))).not.toContain('--ai-tooltip-border-radius');
  });
});

// ------------------------------------------------------------------------------------------------ independence
describe('the groups are independent (M8)', () => {
  it('Tooltip: a theme patch writes bg and color, a size patch the padding and font size; both together write the four, each the frozen value', () => {
    const slice = sliceOf('tooltip');
    const ctx = ctxWith(TOOLTIP_SPEC, defaultState(TOOLTIP_SPEC));
    expect(sorted(Object.keys(slice.sparseVariables!({ theme: setTo({ theme: 'accent' }) } as never, ctx)))).toEqual(['--ai-tooltip-bg', '--ai-tooltip-color']);
    expect(sorted(Object.keys(slice.sparseVariables!({ size: setTo({ step: 'lg' }) } as never, ctx)))).toEqual(['--ai-tooltip-font-size', '--ai-tooltip-padding']);
    const both = slice.sparseVariables!({ theme: setTo({ theme: 'accent' }), size: setTo({ step: 'lg' }) } as never, ctx);
    expect(sorted(Object.keys(both))).toEqual(['--ai-tooltip-bg', '--ai-tooltip-color', '--ai-tooltip-font-size', '--ai-tooltip-padding']);
    for (const v of Object.keys(both)) expectValue(both[v], canon(frozenState('tooltip', tooltipKey('accent', 'lg'))[v]), v);
  });

  it('Viewer: a nav size patch writes the one size variable, a caption patch the two caption variables; both together write the three, each the frozen value', () => {
    const slice = sliceOf('viewer');
    const ctx = ctxWith(VIEWER_SPEC, defaultState(VIEWER_SPEC));
    expect(Object.keys(slice.sparseVariables!({ navButtonSize: setTo({ step: 'lg' }) } as never, ctx))).toEqual(['--ai-viewer-nav-button-size']);
    expect(sorted(Object.keys(slice.sparseVariables!({ captionStyle: setTo({ style: 'contrast' }) } as never, ctx)))).toEqual(['--ai-viewer-caption-bg', '--ai-viewer-caption-color']);
    const both = slice.sparseVariables!({ navButtonSize: setTo({ step: 'lg' }), captionStyle: setTo({ style: 'contrast' }) } as never, ctx);
    expect(sorted(Object.keys(both))).toEqual(sorted(VIEWER_SPEC.variables));
    for (const v of VIEWER_SPEC.variables) expectValue(both[v], canon(frozenState('viewer', viewerKey('lg', 'contrast'))[v]), v);
  });
});

// ------------------------------------------------------------------------------------------------ literal fallbacks go
describe('no literal fallback: the slice supplies every default (M15)', () => {
  it.each(SLICES8.map((s) => [s.id, s] as const))('%s: the slice file holds no `var(--x, ...)` fallback and no emitted value holds one', (_id, s) => {
    expect(read(s.sliceFile)).not.toMatch(/var\(\s*--[\w-]+\s*,/);
    const g = groupedOf(s);
    const states: Array<Record<string, unknown>> = s.id === 'tooltip'
      ? ['dark', 'light', 'accent'].flatMap((t) => S3.map((size) => ({ ...DEFAULTS.tooltip, theme: { theme: t }, size: { step: size } })))
      : S3.flatMap((nav) => ['plain', 'contrast'].map((style) => ({ ...DEFAULTS.viewer, navButtonSize: { step: nav }, captionStyle: { style } })));
    for (const state of states) {
      const out = g.emit(state as never) as Record<string, string>;
      for (const [name, value] of Object.entries(out)) expect(value, `${JSON.stringify(state)} ${name}`).not.toMatch(/var\(\s*--[\w-]+\s*,/);
    }
  });

  it.each(SLICES8.map((s) => [s.id, s] as const))('%s: no component reads one of its slice variables with a fallback', (_id, s) => {
    const own = s.variables.map((v) => v.replace(/^--/, '')).join('|');
    const reads = new RegExp(`var\\(\\s*--(${own})\\s*,`);
    for (const f of s.compFiles) expect(read(f), f).not.toMatch(reads);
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

const tooltipUi = (o: unknown): ReactElement => (
  <Tooltip content="Help text" delayDuration={0} overrides={o as never}>
    <button>Hover target</button>
  </Tooltip>
);
async function open(): Promise<void> {
  const target = screen.getByText('Hover target');
  fireEvent.mouseEnter(target);
  fireEvent.mouseMove(target);
  await waitFor(() => screen.getByRole('tooltip'));
}
const viewerUi = (o: unknown): ReactElement => (
  <ViewerContent items={[{ id: 'a', src: '/a.jpg', alt: 'Photo A', caption: 'Caption A' }, { id: 'b', src: '/b.jpg', alt: 'Photo B' }]} defaultActiveIndex={0} overrides={o as never} />
);

describe('Tooltip: the component reads the group variables (instance scope)', () => {
  const theme = choiceOf('tooltip');
  const size = rowOf('tooltip');

  it('a theme override lands on the element the component styles from, as the frozen values, and writes no other variable of the slice (M8, M16)', async () => {
    render(tooltipUi({ theme: setTo({ theme: 'accent' }) }));
    await open();
    for (const v of theme.variables) expectCarried(v, frozenChoice(theme, 'accent', v), 'theme');
    for (const v of [...size.variables, '--ai-tooltip-border-radius']) expect(carriersOf(v), `${v} is not written by a theme override`).toHaveLength(0);
  });

  it('a size override lands as the frozen values, each alone', async () => {
    render(tooltipUi({ size: setTo({ step: 'lg' }) }));
    await open();
    for (const v of size.variables) expectCarried(v, frozenOf(size, 'lg', v), 'size');
    for (const v of [...theme.variables, '--ai-tooltip-border-radius']) expect(carriersOf(v), v).toHaveLength(0);
  });

  it('a shift override is relative to the theme provider\'s state (M9)', async () => {
    render(
      <ThemeProvider initialSliceStates={{ tooltip: { size: setTo({ step: 'sm' }) } } as never}>
        {tooltipUi({ size: shift(2) })}
      </ThemeProvider>,
    );
    await open();
    // sm + 2 is lg, which is neither the slice default (md) nor the theme's own step (sm)
    for (const v of size.variables) expectCarried(v, frozenOf(size, 'lg', v), 'shifted size (sm + 2)');
  });

  it('with no override the element carries nothing of its own, and the old flat override writes nothing (M16)', async () => {
    render(tooltipUi(undefined));
    await open();
    for (const v of TOOLTIP_SPEC.variables) expect(carriersOf(v), v).toHaveLength(0);
    cleanup();
    render(tooltipUi({ theme: 'accent', size: 'lg' }));
    await open();
    for (const v of TOOLTIP_SPEC.variables) expect(carriersOf(v), v).toHaveLength(0);
  });

  it('the component source holds no flat state type', () => {
    expect(read('Tooltip/Tooltip.tsx')).not.toMatch(/Partial<\w*TooltipSliceState>/);
  });
});

describe('ViewerContent: the component reads the group variables (instance scope)', () => {
  const nav = rowOf('viewer');
  const caption = choiceOf('viewer');

  it('a caption override lands as the frozen values and writes no other variable of the slice (M8, M16)', () => {
    render(viewerUi({ captionStyle: setTo({ style: 'contrast' }) }));
    for (const v of caption.variables) expectCarried(v, frozenChoice(caption, 'contrast', v), 'caption');
    for (const v of nav.variables) expect(carriersOf(v), `${v} is not written by a caption override`).toHaveLength(0);
  });

  it('a nav button size override lands as the frozen values, alone', () => {
    render(viewerUi({ navButtonSize: setTo({ step: 'lg' }) }));
    for (const v of nav.variables) expectCarried(v, frozenOf(nav, 'lg', v), 'nav');
    for (const v of caption.variables) expect(carriersOf(v), v).toHaveLength(0);
  });

  it('a shift override is relative to the theme provider\'s state (M9)', () => {
    render(
      <ThemeProvider initialSliceStates={{ viewer: { navButtonSize: setTo({ step: 'sm' }) } } as never}>
        {viewerUi({ navButtonSize: shift(2) })}
      </ThemeProvider>,
    );
    for (const v of nav.variables) expectCarried(v, frozenOf(nav, 'lg', v), 'shifted nav (sm + 2)');
  });

  it('with no override the element carries nothing of its own, and the old flat override writes nothing (M16)', () => {
    render(viewerUi(undefined));
    for (const v of VIEWER_SPEC.variables) expect(carriersOf(v), v).toHaveLength(0);
    cleanup();
    render(viewerUi({ navButtonSize: 'lg', captionStyle: 'contrast' }));
    for (const v of VIEWER_SPEC.variables) expect(carriersOf(v), v).toHaveLength(0);
  });

  it('the component source holds no flat state type', () => {
    expect(read('Viewer/ViewerContent.tsx')).not.toMatch(/Partial<\w*ViewerSliceState>/);
  });
});

// ------------------------------------------------------------------------------------------------ densityShift
describe('neither slice moves under densityShift: both are on the step axis (M5)', () => {
  it('densityShift names neither slice, at any amount', () => {
    for (const by of [-9, -2, -1, 0, 1, 2, 9]) {
      const d = densityShift(by) as Record<string, unknown>;
      expect(d.tooltip, `tooltip by ${by}`).toBeUndefined();
      expect(d.viewer, `viewer by ${by}`).toBeUndefined();
    }
  });

  it('applyDensityShift on a live theme leaves both slices at their defaults and their variables at :root unchanged', () => {
    const wrapper = ({ children }: { children: ReactNode }) => <ThemeProvider>{children}</ThemeProvider>;
    const { result } = renderHook(() => useTheme(), { wrapper });
    const states = () => result.current.sliceStates as unknown as Record<string, Record<string, unknown>>;
    for (const by of [1, -9, 9]) {
      act(() => applyDensityShift(result.current.setSliceState as never, by));
      expect(states().tooltip).toEqual(DEFAULTS.tooltip);
      expect(states().viewer).toEqual(DEFAULTS.viewer);
    }
    for (const s of SLICES8) for (const v of s.variables) expectValue(rootVar(v), canon(frozenState(s.id, DEFAULT_KEY[s.id])[v]), `${s.id} root ${v}`);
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

describe('Theme Editor: the Tooltip and Viewer controls write grouped patches (M17)', () => {
  it('Tooltip: one Select for the theme (dark, light, accent) and one for the size (sm..lg), each changing only its own leaf, none for the radius', () => {
    const { result } = probe('tooltip');
    expect(result.map((r) => r.keys.join('|')).sort()).toEqual(['size.step', 'theme.theme']);
    expect(sortedValues(result.find((r) => r.keys[0] === 'theme.theme')!.values)).toEqual(['accent', 'dark', 'light']);
    expect(sortedValues(result.find((r) => r.keys[0] === 'size.step')!.values)).toEqual([...S3].sort());
  });

  it('Viewer: one Select for the nav button size (sm..lg) and one for the caption style (plain, contrast), each changing only its own leaf', () => {
    const { result } = probe('viewer');
    expect(result.map((r) => r.keys.join('|')).sort()).toEqual(['captionStyle.style', 'navButtonSize.step']);
    expect(sortedValues(result.find((r) => r.keys[0] === 'navButtonSize.step')!.values)).toEqual([...S3].sort());
    expect(sortedValues(result.find((r) => r.keys[0] === 'captionStyle.style')!.values)).toEqual(['contrast', 'plain']);
  });

  it('every editor change lands as the frozen emission of the chosen state', () => {
    const t = probe('tooltip').log;
    for (const c of t) {
      const state = c.next as { theme: { theme: string }; size: { step: string } };
      const vars = sliceOf('tooltip').getCSSVariables(c.next as never) as Record<string, string>;
      for (const v of TOOLTIP_SPEC.variables) expectValue(vars[v], canon(frozenState('tooltip', tooltipKey(state.theme.theme, state.size.step))[v]), `tooltip ${JSON.stringify(c.next)} ${v}`);
    }
    const w = probe('viewer').log;
    for (const c of w) {
      const state = c.next as { navButtonSize: { step: string }; captionStyle: { style: string } };
      const vars = sliceOf('viewer').getCSSVariables(c.next as never) as Record<string, string>;
      for (const v of VIEWER_SPEC.variables) expectValue(vars[v], canon(frozenState('viewer', viewerKey(state.navButtonSize.step, state.captionStyle.style))[v]), `viewer ${JSON.stringify(c.next)} ${v}`);
    }
  });
});
