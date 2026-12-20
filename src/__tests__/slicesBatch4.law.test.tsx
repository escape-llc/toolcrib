/**
 * #1308 step 7, batch 4 (Select, Combobox, Tree, Rating, CommandPalette): the five slices become grouped.
 *
 * Contract (#1308 step 7 comment, "Contract for every batch", items 1-3; owner rulings D1 and D4). Oracle for every expected
 * value: `fixtures/slicesPre1308s7d.json`, the emission of the flat slices at 3bc527b, and the owner rulings:
 *
 *   D1 (the rule these tests state): all five slices use the spacing scale, so Select (`padding`, `item`), Combobox
 *   (`padding`, `item`), Tree (`indent`, `itemGap`), Rating (`gap`) and CommandPalette (`item`) move one ladder step per
 *   `densityShift` step, each by those groups only, and nothing else about the slices does. Rating's `iconSize` is the
 *   control domain on the step axis (an icon is sized like a control): it is never named by `densityShift`. A deliberate
 *   zero (Tree's `none`: its indent, and its row gap, whose default it is) is a fixed point of the shift. At density
 *   `normal` (no shift) every emitted value is the frozen one.
 *
 *   D4 (the rule these tests state): CommandPalette's free CSS string `maxListHeight` is gone. It is the size ladder `list`,
 *   the four steps `sm | md | lg | xl` of the SPACE domain (the domain that already holds the sizes of panels and lists:
 *   AppShell's sidebar width and Table's row height), on the spacing axis. Its default `md` is today's `21.875rem` at scale
 *   1; the other steps are that value times the ladder's own multiplier. Anything that is not one of the four steps (a CSS
 *   length, `xs`, `none`, an injection attempt) is rejected by the strict patch schema and falls back to the default when
 *   it is a stored value. Because the old literal did not follow `--ai-scale` and the ladder does, the old height is pinned
 *   at scale 1 only.
 *
 * Nothing here is read from the grouped code. The group names and the `<id>Grouped` exports are the test author's API
 * choices; see `testUtils/slicesBatch4.ts` (which also states the D4 domain choice). The group kinds are the audit's: every
 * group is a `{ step }` group; the spacing ones are spacing groups (Select and Combobox: Size5 padding, Size3 item; Tree: both
 * with `none`; Rating's gap; CommandPalette's item), Rating's icon size is a `stepGroup` of the control domain, and the list
 * height is a four-step ladder of the space domain (no existing ladder has four steps: the implementer adds one).
 *
 * CALL SITES the implementer must move (they build flat patches or read the old flat state; the tests that did are
 * updated in this commit, the source is not; `demo/` and `ai-docs/` hold no flat override of these slices, checked by grep):
 *  - `src/components/Form/Select.tsx:83` and `:121` (`overrides?: Partial<SelectSliceState> & { subtheme }`,
 *    `useSliceOverrides(SelectThemeSlice, overrides)`), `Form/Combobox.tsx:172` and `:219`
 *    (`Partial<ComboboxSliceState>`, `getSparseVariables(ComboboxThemeSlice, overrides ?? {})`), `Tree/Tree.tsx:72` and
 *    `:102`, `Rating/Rating.tsx:56` and `:104`, `CommandPalette/CommandPalette.tsx:88` and `:114`: the `overrides` prop types
 *    (`Partial<XSliceState>`) become the slice patch type; `Select.tsx:121` and `CommandPalette.tsx:114` carry a `subtheme`
 *    key mixed into the slice patch, which must not swallow or invalidate the grouped patch.
 *  - `Form/Combobox.tsx:219` and `Rating/Rating.tsx:104` read their overrides with `getSparseVariables`, which resolves a
 *    `shift` against the slice DEFAULT, not against the theme provider's state: they must move to the instance-scoped hook
 *    (`useInstanceScopedOverrides(<slice>Grouped, overrides)`, as `ToggleGroup.tsx` does), or "a shift override of a size
 *    group is relative to the theme provider's state" fails for Combobox and Rating.
 *  - `src/components/CommandPalette/CommandPalette.tsx:248` (`maxHeight: 'var(--ai-commandpalette-max-list-height,
 *    21.875rem)'`): the literal fallback goes; the default comes from the slice.
 *  - `src/components/ThemeEditor/sliceEditorControls.tsx` (`select`, `combobox`, `tree`, `rating`, `commandpalette`: flat
 *    `onChange({...})`; the CommandPalette free-form `maxListHeight` preset row becomes a ladder control) and the imports of
 *    the old exported types (`SelectPadding`, `SelectItemDensity`, `ComboboxPadding`, `ComboboxItemDensity`, `TreeIndent`,
 *    `TreeItemGap`, `RatingIconSize`, `RatingGap`, `CommandPaletteItemDensity`, which the scale tests also import: they
 *    stay exported with the same members).
 *  - `src/theme/registerThemeSlices.ts` (imports of the old `*ThemeSlice` objects stay valid: the object literals remain
 *    exported) and the manifest (`Partial<XSliceState>` prop types are regenerated).
 *
 * Select and Combobox are in the frozen `borderModePre1289.json` (the keys `control:Select` and `control:Combobox`: the
 * rendered inline style of the trigger and the input, at their defaults, with no slice variable named in them). That
 * fixture and its tests are untouched: the grouped slices must keep those renderings byte for byte, and the variable
 * names (`--ai-select-trigger-padding`, `--ai-select-item-padding`, `--ai-combobox-input-padding`,
 * `--ai-combobox-item-padding`) must not change, which the baseline here pins.
 *
 * Laws: T-step (a spacing group moves one ladder step per `shift`, clamped, `none` a fixed point), the patch algebra of a
 * grouped slice (set / shift / strict schema), and the group emission contract. These tests fail until the slices are
 * grouped (they build grouped overrides and read the grouped exports); the baseline test passes before and after.
 *
 * MUTATION PROOFS (plausible misreadings, and the test that catches each; the planted ones are run against the
 * implementation once it exists):
 *  M1 a field mapped to the wrong variable (Select's item padding written to `--ai-select-trigger-padding`; Combobox's input
 *     padding to the item name; Tree's indent and row gap swapped; Rating's icon size to `--ai-rating-gap`) -> the group owns
 *     exactly its variables (`groups[g].vars`), "a constant writes only its own variables", "every value of the field emits
 *     the frozen value".
 *  M2 a site left off the scale (a padding written with a literal rem, not `--ai-unit-space`; Rating's icon size on the space
 *     unit instead of the control unit; the list height on the control or thickness unit instead of space) -> the baseline
 *     test's evaluated values at scale 1.5, "the domain of each group" (the unit each site reads), "densityShift moves the sites".
 *  M3 a density shift missing or wrong (Rating's icon size on the spacing axis so it moves; Tree's row gap or Select's item on
 *     the step axis so it does not; the list height on the step axis) -> "densityShift names each slice by its spacing groups
 *     only" and "a shift of by lands on the baseline step", "the spacing groups are on the spacing axis".
 *  M4 an override that writes the wrong site (a constant patch of one group writing the sibling group's variable too) ->
 *     "a constant writes only its own variables", "the groups are independent", the instance test "no other variable of the
 *     slice is written" (Select padding vs item, Rating icon size vs gap).
 *  M5 `none` mishandled: Tree's `none` shifted up to a real step (a fixed point broken) or a shift stopping at `sm` instead of
 *     staying at none; Tree's row gap default not `none` -> "none is a fixed point", "the default of Tree's row gap is none",
 *     "a Tree at its default shifts its indent only".
 *  M6 a hand-written `getCSSVariables` / `fieldVars` / `XCSSVariables` left in the slice file -> the construction scan.
 *  M7 a flat key still accepted by the patch schema or by a saved theme (`{ itemDensity: 'lg' }`, `{ maxListHeight: '30rem' }`)
 *     -> "flat keys are rejected".
 *  M8 the component keeps reading a renamed variable, ignores the instance override, or lets `subtheme` swallow it (Select,
 *     CommandPalette) -> "the component reads the group variables", "a subtheme prop does not swallow the override".
 *  M9 a clamp off by one at the top of a chain (`xl` + 1 lands past the end) or at the bottom -> "a shift clamps"; for the
 *     list, an `xs` step that sneaks into the ladder (a five-step chain) -> "the list ladder is exactly sm, md, lg, xl".
 *  M10 a value changed in the move (the list default not `21.875rem` at scale 1; a step multiplied twice; Tree's indent factor
 *      2.5 changed) -> the baseline test (every state pinned), "the list height is the old value times the ladder multiplier".
 *  M11 the free CSS string still accepted for the list height (a validated string kept beside the ladder, or `normalize`
 *      passing a CSS value through to the variable) -> "D4: the free string is rejected" (schema, saved theme, injection).
 *  M12 a corrupted stored value no longer falls back to the group's default -> the baseline test's fallback case.
 *  M13 the list ladder has `none` (a zero-height list) or `xs` -> "the list ladder is exactly sm, md, lg, xl".
 *  M14 the CommandPalette component keeps its `21.875rem` fallback -> "the component holds no 21.875rem literal".
 *
 * MUTATIONS RUN against c15ab45 (planted one at a time, law + baseline files, then restored); failing tests per mutation:
 *  M1 36, M2 31, M3 35, M4 10, M5 21, M6 1 (construction scan), M7 4, M8 6, M9 4, M10 29, M11 6, M12 16, M13 1, M14 1. All 14 caught.
 */
import { describe, it, expect, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { render, renderHook, act, cleanup } from '@testing-library/react';
import type { ReactElement, ReactNode } from 'react';
import { z } from 'zod';
import baseline from './fixtures/slicesPre1308s7d.json';
import { ThemeProvider, useTheme } from '../theme/themeContext';
import { densityShift, applyDensityShift } from '../theme/densityShift';
import { setTo, shift } from '../theme/patchAlgebra';
import { isThemeSnapshotLike } from '../theme/themePersistence';
import type { GroupedSlice, GroupDefs } from '../theme/groupedSlice';
import type { ThemeSliceContext } from '../theme/slice';
import { sliceOf, evalTokens } from './testUtils/spacingFields';
import { rootVar } from './testUtils/documentStyles';
import { ROWS, SLICES4, SPACING_IDS, LIST_STEPS, chainOf, groupValue, groupedState, listRem, type FieldRow, type SliceSpec } from './testUtils/slicesBatch4';
import * as SelectMod from '../components/Form/SelectSlice';
import * as ComboboxMod from '../components/Form/ComboboxSlice';
import * as TreeMod from '../components/Tree/TreeSlice';
import * as RatingMod from '../components/Rating/RatingSlice';
import * as CommandPaletteMod from '../components/CommandPalette/CommandPaletteSlice';
import { Select } from '../components/Form/Select';
import { Combobox } from '../components/Form/Combobox';
import { Tree } from '../components/Tree/Tree';
import { Rating } from '../components/Rating/Rating';
import { CommandPalette } from '../components/CommandPalette/CommandPalette';

if (typeof window !== 'undefined' && !window.ResizeObserver) {
  class ResizeObserverMock {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  window.ResizeObserver = ResizeObserverMock as never;
  (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = ResizeObserverMock;
}

afterEach(() => {
  cleanup();
  document.documentElement.removeAttribute('style');
});

interface Frozen { slices: Record<string, { fields: Record<string, { states: Record<string, { vars: Record<string, string> }> }> }> }
const FROZEN = baseline as unknown as Frozen;
/** `var(--x, fallback)` -> `var(--x)`: the baseline pins names and values, not the fallbacks a reader writes. */
const noFallback = (v: string): string => v.replace(/var\((--[\w-]+),[^()]*\)/g, 'var($1)');
/** The frozen value of one variable of a field, for one field value (only the baselined values; never the list). */
const frozenOf = (row: FieldRow, value: string, variable: string): string => noFallback(FROZEN.slices[row.slice.id].fields[row.group].states[value].vars[variable]);
const sorted = (xs: readonly string[]): string[] => [...xs].sort();

/**
 * One emitted value of one field value is the right one: the frozen string for a baselined field; for the list height, the
 * token number at scale 1 (the old `21.875rem` at the step `md`, times the ladder multiplier at the others). A list value
 * is a `calc` over the SPACE unit, so the evaluator needs no variable beyond the scale ones.
 */
function expectValue(row: FieldRow, value: string, variable: string, actual: string | undefined, label: string): void {
  expect(actual, `${label}: ${variable} is written`).toBeDefined();
  if (row.numeric) {
    const [n] = evalTokens(noFallback(String(actual)), 1);
    expect(n, `${label} ${variable}`).toBeCloseTo(listRem(value), 9);
  } else {
    expect(noFallback(String(actual)), `${label} ${variable}`).toBe(frozenOf(row, value, variable));
  }
}
/** Every variable of the group, in `vars`, is the right one for the field value. */
function expectRow(vars: Record<string, unknown>, row: FieldRow, value: string, label: string): void {
  for (const v of row.variables) expectValue(row, value, v, vars[v] as string | undefined, label);
}

const MODS: Record<string, Record<string, unknown>> = {
  select: SelectMod, combobox: ComboboxMod, tree: TreeMod, rating: RatingMod, commandpalette: CommandPaletteMod,
};
const groupedOf = (s: SliceSpec): GroupedSlice<GroupDefs> | undefined => MODS[s.id][s.groupedExport] as GroupedSlice<GroupDefs> | undefined;

const SRC = path.join(__dirname, '..');
/** The slice file with comments stripped (a scan sees only executable text). */
const stripComments = (src: string): string => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:\\'"`])\/\/.*$/gm, '$1');
const sliceSource = (s: SliceSpec): string => stripComments(fs.readFileSync(path.join(SRC, 'components', s.sliceFile), 'utf8'));

const ctxWith = (s: SliceSpec, state: unknown): ThemeSliceContext => ({ sliceStates: { [s.id]: state } }) as unknown as ThemeSliceContext;
const defaultState = (s: SliceSpec): Record<string, unknown> => sliceOf(s.id).defaultState as Record<string, unknown>;
/** A value of the field other than its default (the last one, or the first when the last is the default). */
const other = (row: FieldRow): string => (row.values[row.values.length - 1] === row.def ? row.values[0] : row.values[row.values.length - 1]);
const spacingRows = ROWS.filter((r) => r.spacing);
const allVariables = (s: SliceSpec): string[] => s.fields.flatMap((f) => f.variables);
const rowOf = (id: string, group: string): FieldRow => ROWS.find((r) => r.slice.id === id && r.group === group)!;
/** The group's default as a state record. */
const defaultsOf = (s: SliceSpec) => Object.fromEntries(s.fields.map((f) => [f.group, groupValue(f as never, f.def)]));
/** Where a shift by `by` lands from `from` on a row's chain: clamped, `none` a fixed point of a spacing row. */
function shifted(row: FieldRow, from: string, by: number): string {
  if (row.spacing && from === 'none') return 'none';
  const chain = chainOf(row);
  return chain[Math.max(0, Math.min(chain.length - 1, chain.indexOf(from) + by))];
}

// ------------------------------------------------------------------------------------------------ construction
describe.each(SLICES4)('$id: the slice is built by defineGroupedSlice', (s) => {
  const defaults = defaultsOf(s);

  it('exports its grouped slice, one group per old field', () => {
    const g = groupedOf(s);
    expect(g, `${s.groupedExport} must be exported from ${s.sliceFile}`).toBeDefined();
    expect(g!.id).toBe(s.id);
    expect(Object.keys(g!.groups)).toEqual(s.fields.map((f) => f.group));
    expect(g!.defaultState).toEqual(defaults);
  });

  it('each group owns exactly its variables, and every value of the field emits the right value of each', () => {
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
    const src = sliceSource(s);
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

describe('the domain and axis each group follows (M2, M3)', () => {
  it('the spacing groups are on the spacing axis (they move with densityShift), Rating\'s icon size is not (M3)', () => {
    for (const row of ROWS) {
      const chain = groupedOf(row.slice)!.groups[row.group].chain;
      if (row.spacing) expect(chain?.axis, row.title).toBe('spacing');
      else expect(chain?.axis, row.title).not.toBe('spacing');
    }
  });

  it('every spacing site reads the space unit, Rating\'s icon size reads the control unit (M2)', () => {
    for (const row of ROWS) {
      const emitted = groupedOf(row.slice)!.emit(groupedState(row, row.def) as never) as Record<string, string>;
      for (const v of row.variables) {
        // `none` is a bare 0 and reads no unit: Tree's row gap defaults to it, so test the next step
        const value = emitted[v] === '0' ? groupedOf(row.slice)!.emit(groupedState(row, chainOf(row)[0]) as never)[v as never] as string : emitted[v];
        expect(value, `${row.title} ${v}`).toContain(row.spacing ? 'var(--ai-unit-space)' : 'var(--ai-unit-control)');
        expect(value, `${row.title} ${v}`).not.toContain(row.spacing ? 'var(--ai-unit-control)' : 'var(--ai-unit-space)');
      }
    }
  });

  it('Tree: `none` is the bare 0 of both groups, and the row gap defaults to it while the indent defaults to md', () => {
    const g = groupedOf(SLICES4.find((x) => x.id === 'tree')!)!;
    expect(g.defaultState).toEqual({ indent: { step: 'md' }, itemGap: { step: 'none' } });
    expect((g.emit({ indent: { step: 'none' }, itemGap: { step: 'none' } } as never) as Record<string, string>)['--ai-tree-indent']).toBe('0');
    expect((g.emit({ indent: { step: 'md' }, itemGap: { step: 'none' } } as never) as Record<string, string>)['--ai-tree-item-gap']).toBe('0');
  });

  it('Rating: the gap defaults to sm, the icon size to md', () => {
    const g = groupedOf(SLICES4.find((x) => x.id === 'rating')!)!;
    expect(g.defaultState).toEqual({ iconSize: { step: 'md' }, gap: { step: 'sm' } });
  });
});

describe('D4: the CommandPalette list height is a four-step ladder of the space domain, not a free string', () => {
  const list = rowOf('commandpalette', 'list');
  const slice = () => sliceOf('commandpalette');

  it('the list ladder is exactly sm, md, lg, xl, and the default md (M9, M13)', () => {
    expect(LIST_STEPS).toEqual(['sm', 'md', 'lg', 'xl']);
    const schema = slice().patchSchema!(z);
    for (const step of LIST_STEPS) expect(schema.safeParse({ list: setTo({ step }) }).success, step).toBe(true);
    for (const step of ['xs', 'none', 'hairline']) expect(schema.safeParse({ list: setTo({ step }) }).success, step).toBe(false);
    expect(defaultState(list.slice).list).toEqual({ step: 'md' });
  });

  it('the list height is the old value times the ladder multiplier: md is 21.875rem at scale 1, and it follows --ai-scale (M10)', () => {
    const g = groupedOf(list.slice)!;
    for (const step of LIST_STEPS) {
      const v = (g.emit(groupedState(list, step) as never) as Record<string, string>)[list.variable];
      expect(evalTokens(noFallback(v), 1)[0], `${step} @ 1`).toBeCloseTo(listRem(step), 9);
      // the ladder follows the scale (the old literal did not): at scale 1.5 the list is 1.5 times taller
      expect(evalTokens(noFallback(v), 1.5)[0], `${step} @ 1.5`).toBeCloseTo(listRem(step) * 1.5, 9);
    }
    expect(listRem('md')).toBe(21.875);
    // the four steps are four different heights, ascending
    const heights = LIST_STEPS.map(listRem);
    expect([...heights].sort((a, b) => a - b)).toEqual(heights);
    expect(new Set(heights).size).toBe(4);
  });

  it('the free string is rejected: a CSS length, an expression or an injection attempt is not a patch, a theme, or a state (M11)', () => {
    const schema = slice().patchSchema!(z);
    const strings = ['30rem', '50vh', 'calc(100vh - 2rem)', 'var(--x)', 'url(javascript:alert(1))', '21.875rem', '1px; color: red', ''];
    for (const free of strings) {
      // the old flat key
      expect(schema.safeParse({ maxListHeight: free }).success, `flat maxListHeight '${free}'`).toBe(false);
      // a group patch carrying the string as the step
      expect(schema.safeParse({ list: setTo({ step: free }) }).success, `step '${free}'`).toBe(false);
      // the string in place of the group
      expect(schema.safeParse({ list: free }).success, `list '${free}'`).toBe(false);
      // a saved theme
      expect(isThemeSnapshotLike({ schemaVersion: 1, sliceStates: { commandpalette: { maxListHeight: free } } }), `saved '${free}'`).toBe(false);
      expect(isThemeSnapshotLike({ schemaVersion: 1, sliceStates: { commandpalette: { list: setTo({ step: free }) } } }), `saved step '${free}'`).toBe(false);
    }
  });

  it('a stored free string falls back to the default step, and no part of it reaches a variable (the injection stays out)', () => {
    const def = (slice().getCSSVariables(defaultState(list.slice) as never) as Record<string, string>)[list.variable];
    for (const bad of ['30rem', '1px; color: red', 'url(x)', '</style><script>']) {
      const vars = slice().getCSSVariables({ ...defaultState(list.slice), list: { step: bad } } as never) as Record<string, string>;
      expect(vars[list.variable], bad).toBe(def);
      expect(JSON.stringify(vars)).not.toContain(bad);
    }
    expect(slice().normalizePatch!({ maxListHeight: '30rem' } as never)).toEqual({});
  });

  it('the component holds no 21.875rem literal: the default height comes from the slice (M14)', () => {
    const comp = stripComments(fs.readFileSync(path.join(SRC, 'components', list.slice.compFile), 'utf8'));
    expect(comp).not.toMatch(/21\.875/);
    expect(comp).toMatch(/--ai-commandpalette-max-list-height/);
  });
});

// ------------------------------------------------------------------------------------------------ overrides: set
describe.each(ROWS)('$title: a constant override (set) writes the right variables', (row) => {
  it.each(row.values)('set %s: only the group variables, equal to the right values', (value) => {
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

describe.each(SLICES4)('$id: the groups are independent', (s) => {
  it('a patch of one group writes only that group\'s variables; both together write both, each right', () => {
    const slice = sliceOf(s.id);
    const [a, b] = s.fields;
    const ra = rowOf(s.id, a.group);
    const rb = rowOf(s.id, b.group);
    const va = other(ra);
    const vb = other(rb);
    const onlyA = slice.sparseVariables!({ [a.group]: setTo(groupValue(a as never, va)) } as never, ctxWith(s, defaultState(s)));
    expect(Object.keys(onlyA).sort(), `only ${a.group}`).toEqual(sorted(a.variables));
    const both = slice.sparseVariables!(
      { [a.group]: setTo(groupValue(a as never, va)), [b.group]: setTo(groupValue(b as never, vb)) } as never,
      ctxWith(s, defaultState(s)),
    );
    expect(Object.keys(both).sort()).toEqual(sorted([...a.variables, ...b.variables]));
    expectRow(both, ra, va, a.group);
    expectRow(both, rb, vb, b.group);
  });
});

// ------------------------------------------------------------------------------------------------ overrides: shift
describe.each(ROWS)('$title: a relative override (shift) moves the theme one position along the chain, clamped', (row) => {
  // The groups walk their steps and `none` (Tree) is a fixed point outside the chain (D1); the list is the four steps.
  const chain = chainOf(row);
  const slice = () => sliceOf(row.slice.id);
  const land = (from: string, by: number): string => {
    const out = slice().applyPatch!(groupedState(row, from) as never, { [row.group]: shift(by) } as never) as Record<string, Record<string, string>>;
    return out[row.group][row.leaf];
  };

  it('shift(by) from each position lands on the position by places along, as the value of that step says', () => {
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

  it('a shift clamps at the bottom of the chain (the smallest step; `none` is not part of it)', () => {
    for (const from of chain) expect(land(from, -99), `${row.title} ${from}`).toBe(chain[0]);
  });

  it.skipIf(!row.values.includes('none'))('`none` is a fixed point of a relative move on the spacing scale (a deliberate zero) (M5)', () => {
    for (const by of [-3, -1, 1, 3]) expect(land('none', by), `${row.title} none ${by}`).toBe('none');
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
interface Instance {
  /** A rendering of the component with the given `overrides` prop. */
  ui: (overrides: unknown) => ReactElement;
}
const OPTIONS = [{ value: 'a', label: 'Alpha' }, { value: 'b', label: 'Beta' }];
const TREE_ITEMS = [{ id: 'root', label: 'Root', children: [{ id: 'leaf', label: 'Leaf' }] }];
const PALETTE_ITEMS = [{ value: 'a', label: 'Alpha' }, { value: 'b', label: 'Beta' }];
const INSTANCES: Record<string, { name: string } & Instance> = {
  select: { name: 'Select', ui: (o) => <Select aria-label="Pick" options={OPTIONS} overrides={o as never} /> },
  combobox: { name: 'Combobox', ui: (o) => <Combobox aria-label="Role" options={OPTIONS} onChange={() => {}} overrides={o as never} /> },
  tree: { name: 'Tree', ui: (o) => <Tree aria-label="Files" items={TREE_ITEMS} defaultExpandedIds={['root']} overrides={o as never} /> },
  rating: { name: 'Rating', ui: (o) => <Rating defaultValue={2} overrides={o as never} /> },
  // the palette is a portalled modal: it is open, so the element carrying the variables is in the document
  commandpalette: { name: 'CommandPalette', ui: (o) => <CommandPalette isOpen onOpenChange={() => {}} items={PALETTE_ITEMS} overrides={o as never} /> },
};

const all = (): HTMLElement[] => [...document.body.querySelectorAll<HTMLElement>('*')];
/** The elements whose own inline style carries the variable. */
const carriersOf = (variable: string): HTMLElement[] => all().filter((el) => el.style.getPropertyValue(variable) !== '');
/** The elements whose own inline style names `var(<variable>`, and the nearest holder of the variable at or above each. */
function readersOf(variable: string): Array<{ reader: HTMLElement; holder: HTMLElement | null }> {
  // `var(--x` followed by `,` or `)`: a longer name (`--x-y`) is another variable, not a reader of this one
  const reads = new RegExp(`var\\(${variable}[,)]`);
  const readers = all().filter((el) => reads.test(el.getAttribute('style') ?? ''));
  return readers.map((reader) => {
    let holder: HTMLElement | null = reader;
    while (holder && holder.style.getPropertyValue(variable) === '') holder = holder.parentElement;
    return { reader, holder };
  });
}

const INSTANCE_CASES = ROWS.map((row) => ({ row, inst: INSTANCES[row.slice.id], title: `${row.title} in <${INSTANCES[row.slice.id].name}>` }));

describe.each(INSTANCE_CASES)('$title: the component reads the group variables (instance scope)', ({ row, inst }) => {
  const otherVars = row.slice.fields.filter((f) => f.group !== row.group).flatMap((f) => f.variables);

  it('an instance override of the group lands on the element the component styles from, as the right values, and writes no other variable of the slice (M4)', () => {
    const value = other(row);
    render(inst.ui({ [row.group]: setTo(groupValue(row as never, value)) }));
    for (const v of row.variables) {
      const carriers = carriersOf(v);
      expect(carriers.length, `an element carrying ${v}`).toBeGreaterThan(0);
      for (const el of carriers) expectValue(row, value, v, el.style.getPropertyValue(v), `${row.title} ${v}`);
    }
    for (const v of otherVars) expect(carriersOf(v), `${v} is not written by an override of ${row.group}`).toHaveLength(0);
  });

  it('the component\'s own style reads that variable, and the override reaches it through the cascade', () => {
    const value = other(row);
    render(inst.ui({ [row.group]: setTo(groupValue(row as never, value)) }));
    for (const v of row.variables) {
      const readers = readersOf(v);
      // a variable read only inside a closed popup, or by a jsdom that drops a property it does not know, leaves no reader
      // to find: fall back to the source
      if (readers.length === 0) {
        const comp = fs.readFileSync(path.join(SRC, 'components', row.slice.compFile), 'utf8');
        expect(comp, `${row.slice.compFile} reads ${v}`).toMatch(new RegExp(`${v}(?![\\w-])`));
        continue;
      }
      for (const { holder } of readers) {
        expect(holder, `a holder of ${v} at or above the reader`).not.toBeNull();
        expectValue(row, value, v, holder!.style.getPropertyValue(v), `${row.title} ${v} holder`);
      }
    }
  });

  // from the position below the top (never the default), one position up is the top
  it('a shift override of a size group is relative to the theme provider\'s state', () => {
    const chain = chainOf(row);
    const from = chain[chain.length - 2];
    render(
      <ThemeProvider initialSliceStates={{ [row.slice.id]: { [row.group]: setTo(groupValue(row as never, from)) } } as never}>
        {inst.ui({ [row.group]: shift(1) })}
      </ThemeProvider>,
    );
    for (const v of row.variables) {
      const carrier = carriersOf(v)[0];
      expect(carrier, `an element carrying ${v}`).toBeDefined();
      expectValue(row, chain[chain.length - 1], v, carrier!.style.getPropertyValue(v), `${row.title} ${v} shifted`);
    }
  });

  it('the old flat override writes nothing', () => {
    render(inst.ui({ [row.flatField]: row.values[row.values.length - 1] }));
    for (const v of row.variables) expect(carriersOf(v), v).toHaveLength(0);
  });
});

describe('a subtheme prop does not swallow the group override (M8)', () => {
  it.each([
    ['Select', 'select', 'padding', (o: unknown) => <Select aria-label="Pick" options={OPTIONS} overrides={{ subtheme: 'info', ...(o as object) } as never} />],
    ['CommandPalette', 'commandpalette', 'list', (o: unknown) => <CommandPalette isOpen onOpenChange={() => {}} items={PALETTE_ITEMS} overrides={{ subtheme: 'info', ...(o as object) } as never} />],
  ] as const)('<%s overrides={{ subtheme, <group> }}> still lands the group patch', (_name, id, group, ui) => {
    const row = rowOf(id, group);
    const value = other(row);
    render(ui({ [group]: setTo(groupValue(row as never, value)) }));
    for (const v of row.variables) {
      const carrier = carriersOf(v)[0];
      expect(carrier, `an element carrying ${v}`).toBeDefined();
      expectValue(row, value, v, carrier!.style.getPropertyValue(v), `${id}.${group}`);
    }
  });
});

// ------------------------------------------------------------------------------------------------ the provider writes the root
describe.each(ROWS)('$title: the theme provider writes the group variables at the root', (row) => {
  it('an initial state of the group reaches :root as the right values, and the default as the defaults', () => {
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

// ------------------------------------------------------------------------------------------------ D1: densityShift
describe('D1: densityShift moves the five slices by their spacing groups, and not Rating\'s icon size', () => {
  it('names each slice by its spacing groups only, as shift patches (M3)', () => {
    const d = densityShift(1) as Record<string, Record<string, { kind: string }>>;
    expect(SPACING_IDS).toEqual(['select', 'combobox', 'tree', 'rating', 'commandpalette']);
    for (const s of SLICES4) {
      expect(Object.keys(d[s.id] ?? {}), s.id).toEqual(s.fields.filter((f) => f.spacing).map((f) => f.group));
      for (const g of Object.keys(d[s.id])) expect(d[s.id][g].kind, `${s.id}.${g}`).toBe('shift');
    }
    expect(d.rating.iconSize, 'the rating icon size does not move').toBeUndefined();
  });

  it.each(spacingRows)('$title: densityShift(by) lands the default one step by along the ladder, clamped, as the right values of that step', (row) => {
    const slice = sliceOf(row.slice.id);
    for (const by of [-99, -2, -1, 1, 2, 99]) {
      const patch = (densityShift(by) as Record<string, unknown>)[row.slice.id];
      const landed = slice.applyPatch!(slice.defaultState as never, patch as never);
      const vars = slice.getCSSVariables(landed as never) as Record<string, string>;
      expectRow(vars, row, shifted(row, row.def, by), `${row.title} by ${by}`);
    }
  });

  it('Tree at its defaults shifts its indent only: the row gap is none, a fixed point (M5)', () => {
    const slice = sliceOf('tree');
    for (const by of [-2, 1, 3]) {
      const landed = slice.applyPatch!(slice.defaultState as never, (densityShift(by) as Record<string, unknown>).tree as never) as { itemGap: { step: string } };
      expect(landed.itemGap.step, `by ${by}`).toBe('none');
    }
    const down = slice.applyPatch!(slice.defaultState as never, (densityShift(-1) as Record<string, unknown>).tree as never) as { indent: { step: string } };
    expect(down.indent.step).toBe('sm');
  });

  it('the rating icon size and nothing but the spacing groups change under a shift', () => {
    const slice = sliceOf('rating');
    const landed = slice.applyPatch!(slice.defaultState as never, (densityShift(2) as Record<string, unknown>).rating as never) as Record<string, unknown>;
    expect(landed.iconSize).toEqual((slice.defaultState as Record<string, unknown>).iconSize);
    expect(landed.gap).toEqual({ step: 'lg' });
  });

  it('applyDensityShift lands on a live theme through setSliceState, relative to the live state, on the spacing groups only', () => {
    const wrapper = ({ children }: { children: ReactNode }) => <ThemeProvider>{children}</ThemeProvider>;
    const { result } = renderHook(() => useTheme(), { wrapper });
    const states = () => result.current.sliceStates as unknown as Record<string, Record<string, unknown>>;
    for (const by of [1, -2, -9]) {
      const expectedStep = (row: FieldRow, byTotal: number) => shifted(row, row.def, byTotal);
      // the live theme is cumulative: +1, then -2 (net -1), then -9 (net -10, clamped)
      const net = by === 1 ? 1 : by === -2 ? -1 : -10;
      act(() => applyDensityShift(result.current.setSliceState as never, by));
      for (const row of spacingRows) expect(states()[row.slice.id][row.group], `${row.title} net ${net}`).toEqual({ step: expectedStep(row, net) });
    }
    for (const row of ROWS.filter((r) => !r.spacing)) expect(states()[row.slice.id][row.group], `${row.title} untouched`).toEqual(groupValue(row as never, row.def));
  });

  it('the shifted theme reaches :root: one step roomier is the value of the next step, on every site of every spacing group', () => {
    const wrapper = ({ children }: { children: ReactNode }) => <ThemeProvider>{children}</ThemeProvider>;
    const { result } = renderHook(() => useTheme(), { wrapper });
    act(() => applyDensityShift(result.current.setSliceState as never, 1));
    for (const row of spacingRows) for (const v of row.variables) expectValue(row, shifted(row, row.def, 1), v, rootVar(v), `${row.title} ${v}`);
  });
});
