/**
 * #1308 step 7, batch 3 (Label, Button, Input, FileUpload, ToggleGroup (id `toggle`), Text): the six slices become grouped.
 *
 * Contract (#1308 step 7 comment, "Contract for every batch", items 1-3; owner ruling D1). Oracle for every expected
 * value: `fixtures/slicesPre1308s7c.json`, the emission of the flat slices at b371099, and the owner ruling D1:
 *
 *   D1 (the rule these tests state): Label (`gap`), Button (`iconGap`), Input (`padding`), FileUpload (`density`) and
 *   ToggleGroup (`padding`, which drives both its padding and its gap) use the spacing scale, so those groups move one
 *   ladder step per `densityShift` step and nothing else about the slices does (a weight is not a size; Input's border
 *   width is a thickness, not a spacing). Text uses no spacing: its ramp follows the font ladder, so it is never named
 *   by `densityShift`. At density `normal` (no shift) every emitted value is the frozen one. A deliberate zero (Button's
 *   `iconGap: none`) is a fixed point of the shift.
 *
 * Nothing here is read from the grouped code. The group names and the `<id>Grouped` exports are the test author's API
 * choices; see `testUtils/slicesBatch3.ts`. The group kinds are the audit's: the sizes are Size5 spacing groups (Button's
 * icon gap with `none`); Input's border width is a `stepGroup` of the thickness domain with `none` (not an `edgeGroup`:
 * that emits a `border` shorthand); the two weights and Text's `scale` are choice groups (no order, so no shift), Text's
 * choice driving all five ramp variables.
 *
 * CALL SITES the implementer must move (they build flat patches or read the old flat state; the tests that did are
 * updated in this commit, the source is not):
 *  - `src/components/Form/FormComponents.tsx:100` (`<Label overrides={{ weight: 'semibold' }}>` in FormField) and `:1106`
 *    (`<Label overrides={{ gap: 'lg' }}>` in Switch): `weight: setTo({ weight: 'semibold' })`, `gap: setTo({ step: 'lg' })`.
 *  - `src/components/Form/FileUpload.tsx:126` (`{ density: SIZE_TO_DENSITY[size], ...overrides }`): the size-derived default
 *    becomes the group patch `density: setTo({ step })`; an instance `overrides.density` still wins over it.
 *  - `src/components/Text/Text.tsx:86` (`useSliceOverrides(TextThemeSlice, { ...overrides, subtheme })`): the `subtheme`
 *    key mixed into the slice patch must not swallow or invalidate the grouped `scale` patch.
 *  - `src/components/Form/FormComponents.tsx:399, 611, 1269` (`getSparseVariables(ButtonThemeSlice, ...)`,
 *    `useSliceOverrides(InputThemeSlice, ...)` x2) and `src/components/ToggleGroup/ToggleGroup.tsx:107, 250`
 *    (`getSparseVariables(ToggleThemeSlice, ...)`): the `overrides` prop types (`Partial<XSliceState>`) become the slice
 *    patch type.
 *  - `src/components/ThemeEditor/sliceEditorControls.tsx` (`text`, `button`, `toggle`, `fileUpload`, `input`, `label`:
 *    flat `onChange({...})`), `src/theme/registerThemeSlices.ts` (imports of the old `*ThemeSlice` objects stay valid:
 *    the object literals remain exported). `demo/` and `ai-docs/` hold no flat override of these slices (checked by grep).
 *  - BUNDLE BUDGET: Button is the "Button only" budget slice (23100 bytes). This commit adds no import to a component;
 *    the implementer must run `npm run test-bundle-size` after converting `ButtonSlice.tsx`.
 *
 * Input is in the frozen `borderModePre1289.json` (variable-name REFERENCES for `input`): its names
 * (`--ai-input-padding`, `--ai-input-border-width`) must not change; that fixture and its tests are untouched.
 *
 * Laws: T-step (a spacing group moves one ladder step per `shift`, clamped, `none` a fixed point; a step group of the
 * thickness domain moves along its chain with `none` the lowest position), the patch algebra of a grouped slice (set /
 * shift / strict schema), and the group emission contract. These tests fail until the slices are grouped (they build
 * grouped overrides and read the grouped exports); the baseline test passes before and after.
 *
 * MUTATION PROOFS (plausible misreadings, and the test that catches each; the planted ones are run against the
 * implementation once it exists):
 *  M1 a field mapped to the wrong variable (Label's weight written to `--ai-label-gap`; Button's `iconGap` to a new name;
 *     Toggle's gap dropped from the padding group; one Text ramp variable renamed) -> the group owns exactly its
 *     variables (`groups[g].vars`), "a constant writes only its own variables", and "every value of the field emits the
 *     frozen value of each".
 *  M2 a site left off the scale (a padding or gap written with a literal rem, not `--ai-unit-space`; Toggle's gap left
 *     at a literal) -> the baseline test's evaluated values at scale 1.5; "densityShift moves the sites" (a literal does
 *     not move).
 *  M3 a density shift missing or wrong (Label's gap built from `stepGroup`, which has no spacing axis, so `densityShift`
 *     skips it; Input's border width built from `spacingGroup`, so it moves; Text built with a chain) -> "densityShift
 *     names exactly the five slices, each by its spacing group only" and "a shift of by lands on the baseline step".
 *  M4 an override that writes the wrong site (a constant patch of one group writing the sibling group's variable too, or
 *     the default's) -> "a constant writes only its own variables", the instance test "no other variable of the slice is
 *     written" (Label weight vs gap, Button weight vs iconGap, Input padding vs borderWidth).
 *  M5 `none` mishandled: on a spacing group a +1 shift from `none` leaves zero (Button's iconGap) -> "none is a fixed
 *     point"; on Input's border width a shift stops at `xs` instead of reaching `none`, or `none` shifts up to a sixth
 *     value -> "shift moves one position along the chain".
 *  M6 a hand-written `getCSSVariables` / `fieldVars` / `XCSSVariables` left in the slice file -> the construction scan.
 *  M7 a flat key still accepted by the patch schema or by a saved theme (`{ fontWeight: 'bold' }`, `{ density: 'lg' }`)
 *     -> "flat keys are rejected".
 *  M8 the component keeps reading a renamed variable, or ignores the instance override (FileUpload still spreading
 *     `{ density: 'md' }` flat; Text's `subtheme` swallowing the scale patch; Switch's Label still given `gap: 'lg'`)
 *     -> "the component reads the group variable", "FileUpload: size maps onto the step and an instance override wins",
 *     "Text: a subtheme prop does not swallow the scale override" and "Switch's label keeps its wider gap".
 *  M9 a clamp off by one at the top of a chain (`xl` + 1 lands past the end) or at the bottom -> "a shift clamps".
 *  M10 a value changed in the move (Button's weights 500 / 600 / 700 as keywords or the Label weights without their
 *      `--ai-font-weight-*` variables; Text's factor 0.9 / 1.125 applied twice, or the ladder variable of another step)
 *      -> the baseline test (every state pinned), and "every value of the field emits the frozen value".
 *  M11 Input's border width built by `edgeGroup` (a `border` shorthand with a line, a hairline option) instead of a
 *      thickness step: `none` not the bare `0` -> the construction scan (no `edgeGroup`) and the baseline raw comparison.
 *  M12 a corrupted stored value no longer falls back to the group's default -> the baseline test's fallback case.
 */
import { describe, it, expect, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { render, renderHook, act, cleanup } from '@testing-library/react';
import type { ReactElement, ReactNode } from 'react';
import { z } from 'zod';
import baseline from './fixtures/slicesPre1308s7c.json';
import { ThemeProvider, useTheme } from '../theme/themeContext';
import { densityShift, applyDensityShift } from '../theme/densityShift';
import { setTo, shift } from '../theme/patchAlgebra';
import { isThemeSnapshotLike } from '../theme/themePersistence';
import type { GroupedSlice, GroupDefs } from '../theme/groupedSlice';
import type { ThemeSliceContext } from '../theme/slice';
import { sliceOf } from './testUtils/spacingFields';
import { rootVar } from './testUtils/documentStyles';
import { ROWS, SLICES3, SPACING_IDS, NON_SPACING_IDS, chainOf, groupValue, groupedState, type FieldRow, type SliceSpec } from './testUtils/slicesBatch3';
import * as LabelMod from '../components/Form/LabelSlice';
import * as ButtonMod from '../components/Form/ButtonSlice';
import * as InputMod from '../components/Form/InputSlice';
import * as FileUploadMod from '../components/Form/FileUploadSlice';
import * as ToggleMod from '../components/ToggleGroup/ToggleSlice';
import * as TextMod from '../components/Text/TextSlice';
import { Label } from '../components/Form/Label';
import { Button, Input, FormField, Switch, Checkbox } from '../components/Form/FormComponents';
import { FileUpload } from '../components/Form/FileUpload';
import { Toggle, ToggleGroup } from '../components/ToggleGroup/ToggleGroup';
import { Text } from '../components/Text/Text';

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
/** The frozen value of one variable of a field, for one field value. */
const frozenOf = (row: FieldRow, value: string, variable: string): string => noFallback(FROZEN.slices[row.slice.id].fields[row.group].states[value].vars[variable]);
/** The frozen value of the field's first variable. */
const frozen = (row: FieldRow, value: string): string => frozenOf(row, value, row.variable);
/** The frozen values of every variable the field's group owns. */
const frozenGroup = (row: FieldRow, value: string): Record<string, string> => Object.fromEntries(row.variables.map((v) => [v, frozenOf(row, value, v)]));
const sorted = (xs: readonly string[]): string[] => [...xs].sort();
/** A stripped copy of the vars of a slice, restricted to one group's variables. */
const pick = (vars: Record<string, unknown>, names: string[]): Record<string, string> => Object.fromEntries(names.map((n) => [n, noFallback(String(vars[n]))]));

const MODS: Record<string, Record<string, unknown>> = {
  label: LabelMod, button: ButtonMod, input: InputMod, fileUpload: FileUploadMod, toggle: ToggleMod, text: TextMod,
};
const groupedOf = (s: SliceSpec): GroupedSlice<GroupDefs> | undefined => MODS[s.id][s.groupedExport] as GroupedSlice<GroupDefs> | undefined;

const SRC = path.join(__dirname, '..');
/** The slice file with comments stripped (a scan sees only executable text). */
const sliceSource = (s: SliceSpec): string =>
  fs.readFileSync(path.join(SRC, 'components', s.sliceFile), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:\\'"`])\/\/.*$/gm, '$1');

const ctxWith = (s: SliceSpec, state: unknown): ThemeSliceContext => ({ sliceStates: { [s.id]: state } }) as unknown as ThemeSliceContext;
const defaultState = (s: SliceSpec): Record<string, unknown> => sliceOf(s.id).defaultState as Record<string, unknown>;
/** A value of the field other than its default (the last one, or the first when the last is the default). */
const other = (row: FieldRow): string => (row.values[row.values.length - 1] === row.def ? row.values[0] : row.values[row.values.length - 1]);
const sizeRows = ROWS.filter((r) => r.kind === 'size');
const spacingRows = ROWS.filter((r) => r.spacing);
const choiceRows = ROWS.filter((r) => r.kind === 'choice');
const allVariables = (s: SliceSpec): string[] => s.fields.flatMap((f) => f.variables);

// ------------------------------------------------------------------------------------------------ construction
describe.each(SLICES3)('$id: the slice is built by defineGroupedSlice', (s) => {
  const defaults = Object.fromEntries(s.fields.map((f) => [f.group, groupValue(f as never, f.def)]));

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
        expect(pick(emitted, row.variables), `${row.title}=${value}`).toEqual(frozenGroup(row, value));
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
      expect(pick(getter(groupedState(row, row.def)), row.variables)).toEqual(frozenGroup(row, row.def));
      expect(pick(getter(), row.variables)).toEqual(frozenGroup(row, row.def));
    }
  });
});

describe('the group kinds the audit assigns', () => {
  it('Input: the border width is a thickness step of its own, not an edge group (a `border` shorthand), and `none` is the bare 0 (M11)', () => {
    const spec = SLICES3.find((x) => x.id === 'input')!;
    expect(sliceSource(spec)).not.toMatch(/\bedgeGroup\b/);
    const row = ROWS.find((r) => r.slice.id === 'input' && r.group === 'borderWidth')!;
    expect(sliceOf('input').getCSSVariables(groupedState(row, 'none') as never)[row.variable]).toBe('0');
    expect(groupedOf(spec)!.groups.borderWidth.chain?.axis).not.toBe('spacing');
  });

  it('the spacing groups are on the spacing axis (they move with densityShift), the others are not (M3)', () => {
    for (const row of ROWS) {
      const chain = groupedOf(row.slice)!.groups[row.group].chain;
      if (row.spacing) expect(chain?.axis, row.title).toBe('spacing');
      else expect(chain?.axis, row.title).not.toBe('spacing');
    }
  });

  it('Toggle: one step drives both the padding and the gap (the group owns two variables)', () => {
    const row = ROWS.find((r) => r.slice.id === 'toggle')!;
    const g = groupedOf(row.slice)!;
    expect(row.variables).toEqual(['--ai-toggle-padding', '--ai-toggle-gap']);
    // not vacuous: the steps differ, so agreeing at each step is agreeing on a real value
    const at = (v: string) => g.emit(groupedState(row, v) as never) as Record<string, string>;
    expect(new Set(row.values.map((v) => at(v)['--ai-toggle-gap'])).size).toBe(row.values.length);
    for (const v of row.values) {
      expect(pick(at(v), row.variables)).toEqual(frozenGroup(row, v));
    }
  });

  it('Text: one choice drives the whole five-variable ramp, each variable reading its own ladder step (no master read)', () => {
    const row = ROWS.find((r) => r.slice.id === 'text')!;
    const g = groupedOf(row.slice)!;
    expect(g.groups.scale.chain).toBeUndefined();
    expect(row.variables).toHaveLength(5);
    for (const v of row.values) {
      const e = g.emit(groupedState(row, v) as never) as Record<string, string>;
      for (const step of ['xs', 'sm', 'md', 'lg', 'xl']) expect(e[`--ai-text-size-${step}`], `${v} ${step}`).toContain(`var(--ai-font-size-${step})`);
    }
  });
});

// ------------------------------------------------------------------------------------------------ overrides: set
describe.each(ROWS)('$title: a constant override (set) writes the right variables', (row) => {
  it.each(row.values)('set %s: only the group variables, equal to the frozen values', (value) => {
    const slice = sliceOf(row.slice.id);
    const vars = slice.sparseVariables!({ [row.group]: setTo(groupValue(row as never, value)) } as never, ctxWith(row.slice, defaultState(row.slice)));
    expect(Object.keys(vars).sort()).toEqual(sorted(row.variables));
    expect(pick(vars, row.variables)).toEqual(frozenGroup(row, value));
  });

  it('a constant ignores the theme: the same value over any theme state of the field', () => {
    const slice = sliceOf(row.slice.id);
    const target = row.values[row.values.length - 1];
    const patch = { [row.group]: setTo(groupValue(row as never, target)) } as never;
    for (const themed of row.values) {
      const vars = slice.sparseVariables!(patch, ctxWith(row.slice, groupedState(row, themed)));
      expect(pick(vars, row.variables), `over ${themed}`).toEqual(frozenGroup(row, target));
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

describe.each(SLICES3.filter((s) => s.fields.length > 1))('$id: the groups are independent', (s) => {
  it('a patch of one group writes only that group\'s variables; both together write both, each frozen', () => {
    const slice = sliceOf(s.id);
    const [a, b] = s.fields;
    const ra = ROWS.find((r) => r.slice.id === s.id && r.group === a.group)!;
    const rb = ROWS.find((r) => r.slice.id === s.id && r.group === b.group)!;
    const va = other(ra);
    const vb = other(rb);
    const onlyA = slice.sparseVariables!({ [a.group]: setTo(groupValue(a as never, va)) } as never, ctxWith(s, defaultState(s)));
    expect(Object.keys(onlyA).sort(), `only ${a.group}`).toEqual(sorted(a.variables));
    const both = slice.sparseVariables!(
      { [a.group]: setTo(groupValue(a as never, va)), [b.group]: setTo(groupValue(b as never, vb)) } as never,
      ctxWith(s, defaultState(s)),
    );
    expect(Object.keys(both).sort()).toEqual(sorted([...a.variables, ...b.variables]));
    expect(pick(both, a.variables)).toEqual(frozenGroup(ra, va));
    expect(pick(both, b.variables)).toEqual(frozenGroup(rb, vb));
  });
});

// ------------------------------------------------------------------------------------------------ overrides: shift
describe.each(sizeRows)('$title: a relative override (shift) moves the theme one position along the chain, clamped', (row) => {
  // A spacing group walks the five steps and `none` is a fixed point outside the chain (D1); Input's border width is a step
  // group whose chain has `none` below the smallest step (the thickness domain has no fixed-point rule).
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
        expect(pick(vars, row.variables)).toEqual(frozenGroup(row, chain[j]));
      }
    }
  });

  it('a shift clamps at the top of the chain (M9), whatever the size of the shift', () => {
    for (const from of chain) expect(land(from, 99), `${row.title} ${from}`).toBe(chain[chain.length - 1]);
  });

  it('a shift clamps at the bottom of the chain (the smallest step on the spacing scale, `none` on a step group that opts in)', () => {
    for (const from of chain) expect(land(from, -99), `${row.title} ${from}`).toBe(chain[0]);
  });

  it.skipIf(!(row.spacing && row.values.includes('none')))('`none` is a fixed point of a relative move on the spacing scale (a deliberate zero) (M5)', () => {
    for (const by of [-3, -1, 1, 3]) expect(land('none', by), `${row.title} none ${by}`).toBe('none');
  });

  it('a relative override follows the theme: resolved against the state the context carries', () => {
    const patch = { [row.group]: shift(1) } as never;
    const a = slice().sparseVariables!(patch, ctxWith(row.slice, groupedState(row, chain[0])));
    const b = slice().sparseVariables!(patch, ctxWith(row.slice, groupedState(row, chain[1])));
    expect(pick(a, row.variables)).toEqual(frozenGroup(row, chain[1]));
    expect(pick(b, row.variables)).toEqual(frozenGroup(row, chain[2]));
  });
});

describe.each(choiceRows)('$title: a choice group has no order, so no shift', (row) => {
  it('a shift move is not offered, and a shift patch is not a valid patch', () => {
    const g = groupedOf(row.slice)!;
    expect(g.groups[row.group].chain).toBeUndefined();
    expect(sliceOf(row.slice.id).patchSchema!(z).safeParse({ [row.group]: shift(1) }).success).toBe(false);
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
  /** The variables of the group the component's own style names (default: every variable of the group). */
  reads?: (row: FieldRow) => string[];
}
const SIZED_OPTIONS = [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }];
/** Renderings of each component with an `overrides` prop; the toggle slice has two components (`Toggle`, `ToggleGroup`). */
const INSTANCES: Record<string, Array<{ name: string } & Instance>> = {
  label: [{ name: 'Label', ui: (o) => <Label htmlFor="n" overrides={o as never}>Name</Label> }],
  button: [{ name: 'Button', ui: (o) => <Button overrides={o as never}>Go</Button> }],
  input: [{ name: 'Input', ui: (o) => <Input aria-label="Name" overrides={o as never} /> }],
  fileUpload: [{ name: 'FileUpload', ui: (o) => <FileUpload aria-label="Attachments" overrides={o as never} /> }],
  toggle: [
    { name: 'Toggle', ui: (o) => <Toggle name="bold" overrides={o as never}>Bold</Toggle> },
    { name: 'ToggleGroup', ui: (o) => <ToggleGroup type="single" aria-label="Align" options={SIZED_OPTIONS} overrides={o as never} /> },
  ],
  // `<Text size="md">` reads only the md step of its ramp, but the group writes all five
  text: [{ name: 'Text', ui: (o) => <Text size="md" overrides={o as never}>x</Text>, reads: () => ['--ai-text-size-md'] }],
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

const INSTANCE_CASES = ROWS.flatMap((row) => INSTANCES[row.slice.id].map((inst) => ({ row, inst, title: `${row.title} in <${inst.name}>` })));

describe.each(INSTANCE_CASES)('$title: the component reads the group variables (instance scope)', ({ row, inst }) => {
  const otherVars = row.slice.fields.filter((f) => f.group !== row.group).flatMap((f) => f.variables);

  it('an instance override of the group lands on the element the component styles from, as the frozen values, and writes no other variable of the slice (M4)', () => {
    const value = other(row);
    render(inst.ui({ [row.group]: setTo(groupValue(row as never, value)) }));
    for (const v of row.variables) {
      const carriers = carriersOf(v);
      expect(carriers.length, `an element carrying ${v}`).toBeGreaterThan(0);
      for (const el of carriers) expect(noFallback(el.style.getPropertyValue(v)), `${row.title} ${v}`).toBe(frozenOf(row, value, v));
    }
    // FileUpload always writes its dropzone padding (the `size` default): its only group is the one overridden
    for (const v of otherVars) expect(carriersOf(v), `${v} is not written by an override of ${row.group}`).toHaveLength(0);
  });

  it('the component\'s own style reads that variable, and the override reaches it through the cascade', () => {
    const value = other(row);
    render(inst.ui({ [row.group]: setTo(groupValue(row as never, value)) }));
    for (const v of inst.reads?.(row) ?? row.variables) {
      const readers = readersOf(v);
      // a jsdom that drops a property it does not know leaves no reader to find: fall back to the source
      if (readers.length === 0) {
        const comp = fs.readFileSync(path.join(SRC, 'components', row.slice.compFile), 'utf8');
        expect(comp, `${row.slice.compFile} reads ${v}`).toMatch(new RegExp(`${v}(?![\\w-])`));
        continue;
      }
      for (const { holder } of readers) {
        expect(holder, `a holder of ${v} at or above the reader`).not.toBeNull();
        expect(noFallback(holder!.style.getPropertyValue(v))).toBe(frozenOf(row, value, v));
      }
    }
  });

  // from the position below the top (never the default), one position up is the top
  it.skipIf(row.kind !== 'size')('a shift override of a size group is relative to the theme provider\'s state', () => {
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
      expect(noFallback(carrier!.style.getPropertyValue(v))).toBe(frozenOf(row, chain[chain.length - 1], v));
    }
    expect(frozen(row, chain[chain.length - 1])).not.toBe(frozen(row, row.def));
  });

  it('the old flat override writes nothing (FileUpload keeps only the `size` default step)', () => {
    render(inst.ui({ [row.flatField]: row.values[row.values.length - 1] }));
    if (row.slice.id === 'fileUpload') {
      // the dropzone padding is always written from `size` (md here), whatever the flat key says
      for (const v of row.variables) for (const el of carriersOf(v)) expect(noFallback(el.style.getPropertyValue(v))).toBe(frozenOf(row, 'md', v));
      return;
    }
    for (const v of row.variables) expect(carriersOf(v), v).toHaveLength(0);
  });
});

describe('FileUpload: size maps onto the step and an instance override wins (M8)', () => {
  const row = ROWS.find((r) => r.slice.id === 'fileUpload')!;
  const padding = () => noFallback(carriersOf(row.variable)[0].style.getPropertyValue(row.variable));

  it.each(['sm', 'md', 'lg'] as const)('size %s alone: the dropzone padding is the frozen value of the step of the same name', (size) => {
    render(<FileUpload aria-label="Attachments" size={size} />);
    expect(padding()).toBe(frozen(row, size));
  });

  it('an `overrides.density` wins over `size`, a constant or a shift (a shift is relative to the theme, not to the size)', () => {
    render(<FileUpload aria-label="Attachments" size="lg" overrides={{ density: setTo({ step: 'xs' }) } as never} />);
    expect(padding()).toBe(frozen(row, 'xs'));
    cleanup();
    render(<FileUpload aria-label="Attachments" size="sm" overrides={{ density: shift(1) } as never} />);
    expect(padding()).toBe(frozen(row, 'lg')); // md (the theme) + 1, not sm + 1
  });
});

describe('Text: a subtheme prop does not swallow the scale override (M8)', () => {
  it('both the scale patch lands (the five variables of the chosen scale) and the subtheme still colors the text', () => {
    const row = ROWS.find((r) => r.slice.id === 'text')!;
    render(<Text data-testid="t" size="md" subtheme="info" overrides={{ scale: setTo({ scale: 'lg' }) } as never}>x</Text>);
    const el = document.querySelector<HTMLElement>('[data-testid="t"]')!;
    for (const v of row.variables) expect(noFallback(el.style.getPropertyValue(v)), v).toBe(frozenOf(row, 'lg', v));
    expect(el.style.color, 'the subtheme colors the text').not.toBe('');
  });
});

describe('Label call sites: FormField labels are semibold, Switch\'s label keeps its wider gap, Checkbox the default (M8)', () => {
  const weight = ROWS.find((r) => r.slice.id === 'label' && r.group === 'weight')!;
  const gap = ROWS.find((r) => r.slice.id === 'label' && r.group === 'gap')!;

  it('<FormField label> writes the semibold weight on its label, and only the weight', () => {
    render(<FormField name="n" label="Field name"><input aria-label="n" /></FormField>);
    const label = document.querySelector<HTMLElement>('label')!;
    expect(noFallback(label.style.getPropertyValue(weight.variable))).toBe(frozen(weight, 'semibold'));
    expect(label.style.getPropertyValue(gap.variable)).toBe('');
  });

  it('<Switch label> writes the lg gap on its wrapping label, <Checkbox label> writes none (the slice default md applies)', () => {
    render(<><Checkbox name="cb" label="Checkbox label" /><Switch name="sw" label="Switch label" /></>);
    const checkboxLabel = document.evaluate('//label[contains(., "Checkbox label")]', document, null, XPathResult.FIRST_ORDERED_NODE_TYPE, null).singleNodeValue as HTMLElement;
    const switchLabel = document.evaluate('//label[contains(., "Switch label")]', document, null, XPathResult.FIRST_ORDERED_NODE_TYPE, null).singleNodeValue as HTMLElement;
    expect(noFallback(switchLabel.style.getPropertyValue(gap.variable))).toBe(frozen(gap, 'lg'));
    expect(checkboxLabel.style.getPropertyValue(gap.variable)).toBe('');
  });
});

// ------------------------------------------------------------------------------------------------ the provider writes the root
describe.each(ROWS)('$title: the theme provider writes the group variables at the root', (row) => {
  it('an initial state of the group reaches :root as the frozen values, and the default as the frozen defaults', () => {
    const value = other(row);
    render(<ThemeProvider initialSliceStates={{ [row.slice.id]: { [row.group]: setTo(groupValue(row as never, value)) } } as never}><div>x</div></ThemeProvider>);
    for (const v of row.variables) expect(noFallback(rootVar(v)), v).toBe(frozenOf(row, value, v));
    cleanup();
    document.documentElement.removeAttribute('style');
    render(<ThemeProvider><div>x</div></ThemeProvider>);
    for (const v of row.variables) expect(noFallback(rootVar(v)), v).toBe(frozenOf(row, row.def, v));
  });

  it('setSliceState with a group patch lands on :root; a flat state is not honoured', () => {
    const wrapper = ({ children }: { children: ReactNode }) => <ThemeProvider>{children}</ThemeProvider>;
    const { result } = renderHook(() => useTheme(), { wrapper });
    const value = other(row);
    act(() => result.current.setSliceState(row.slice.id as never, { [row.group]: setTo(groupValue(row as never, value)) } as never));
    for (const v of row.variables) expect(noFallback(rootVar(v)), v).toBe(frozenOf(row, value, v));
    act(() => result.current.setSliceState(row.slice.id as never, { [row.flatField]: row.def } as never));
    for (const v of row.variables) expect(noFallback(rootVar(v)), `a flat patch changes nothing: ${v}`).toBe(frozenOf(row, value, v));
  });
});

// ------------------------------------------------------------------------------------------------ D1: densityShift
describe('D1: densityShift moves the five spacing slices by their spacing group, and neither the weights, the border width nor Text', () => {
  const rowOf = (id: string, group: string) => ROWS.find((r) => r.slice.id === id && r.group === group)!;

  it('names each slice by its spacing group only, as a shift patch; Text is not named', () => {
    const d = densityShift(1) as Record<string, Record<string, { kind: string }>>;
    expect(SPACING_IDS).toEqual(['label', 'button', 'input', 'fileUpload', 'toggle']);
    expect(NON_SPACING_IDS).toEqual(['text']);
    for (const row of spacingRows) {
      expect(Object.keys(d[row.slice.id] ?? {}), row.slice.id).toEqual([row.group]);
      expect(d[row.slice.id][row.group].kind).toBe('shift');
    }
    expect(d.text, 'text does not move').toBeUndefined();
  });

  it.each(spacingRows)('$title: densityShift(by) lands the default one step by along the five steps, clamped, as the frozen values of that step', (row) => {
    const chain = chainOf(row);
    const i = chain.indexOf(row.def);
    const slice = sliceOf(row.slice.id);
    for (const by of [-99, -2, -1, 1, 2, 99]) {
      const patch = (densityShift(by) as Record<string, unknown>)[row.slice.id];
      const landed = slice.applyPatch!(slice.defaultState as never, patch as never);
      const j = Math.max(0, Math.min(chain.length - 1, i + by));
      const vars = slice.getCSSVariables(landed as never) as Record<string, string>;
      expect(pick(vars, row.variables), `${row.title} by ${by}`).toEqual(frozenGroup(row, chain[j]));
    }
  });

  it.each(['label.weight', 'button.weight', 'input.borderWidth'])('%s: a density shift leaves it untouched (a weight is not a size, a border width is a thickness)', (title) => {
    const [id, group] = title.split('.');
    const slice = sliceOf(id);
    const landed = slice.applyPatch!(slice.defaultState as never, (densityShift(2) as Record<string, unknown>)[id] as never) as Record<string, unknown>;
    expect(landed[group]).toEqual((slice.defaultState as Record<string, unknown>)[group]);
    expect(rowOf(id, group)).toBeDefined();
  });

  it('applyDensityShift lands on a live theme through setSliceState, relative to the live state, on the five slices only', () => {
    const wrapper = ({ children }: { children: ReactNode }) => <ThemeProvider>{children}</ThemeProvider>;
    const { result } = renderHook(() => useTheme(), { wrapper });
    const states = () => result.current.sliceStates as unknown as Record<string, Record<string, unknown>>;
    act(() => applyDensityShift(result.current.setSliceState as never, 1));
    for (const row of spacingRows) expect(states()[row.slice.id][row.group], row.title).toEqual({ step: 'lg' });
    for (const s of SLICES3) {
      for (const f of s.fields.filter((x) => !x.spacing)) expect(states()[s.id][f.group], `${s.id}.${f.group} untouched`).toEqual(groupValue(f as never, f.def));
    }
    act(() => applyDensityShift(result.current.setSliceState as never, -1));
    for (const row of spacingRows) expect(states()[row.slice.id][row.group], row.title).toEqual({ step: 'md' });
    act(() => applyDensityShift(result.current.setSliceState as never, -9));
    for (const row of spacingRows) expect(states()[row.slice.id][row.group], row.title).toEqual({ step: 'xs' });
  });

  it('a Button whose icon gap is `none` stays at zero under any density shift (a deliberate zero)', () => {
    const slice = sliceOf('button');
    for (const by of [-2, 1, 3]) {
      const landed = slice.applyPatch!({ ...defaultState(SLICES3[1]), iconGap: { step: 'none' } } as never, (densityShift(by) as Record<string, unknown>).button as never) as { iconGap: { step: string } };
      expect(landed.iconGap.step).toBe('none');
    }
  });

  it('the shifted theme reaches :root: one step roomier is the frozen value of the next step, on every site of every spacing slice', () => {
    const wrapper = ({ children }: { children: ReactNode }) => <ThemeProvider>{children}</ThemeProvider>;
    const { result } = renderHook(() => useTheme(), { wrapper });
    act(() => applyDensityShift(result.current.setSliceState as never, 1));
    for (const row of spacingRows) for (const v of row.variables) expect(noFallback(rootVar(v)), `${row.title} ${v}`).toBe(frozenOf(row, 'lg', v));
  });
});
