/**
 * #1308 step 7, batch 9a (typography, viewport, livingColor): the three hand-written global slices become grouped.
 *
 * Contract (#1308 step 7 comment, "Contract for every batch", items 1-3, and the batch 9a brief). Oracle for every expected
 * value: `fixtures/slicesPre1308s7i.json`, the emission of the three flat slices at 83b2e19, the brief's kinds, LAWS T29 and the
 * independent pure function `fontSizeVariables` (`scale.ts`, tested on its own in `scaleFontSize.law`):
 *   - typography: `fontFamily` and `monoFamily` are `choiceGroup`s (field `family`), `masterFontSize` and `baseLineHeight` are
 *     `numberGroup`s (value `{ value }`); `masterFontSize` drives NINE variables (the base size, the three control sizes, the
 *     five ladder sizes), which no single-variable `numberGroup` can: the kind gets a multi-variable form (below).
 *   - viewport: ONE group `inset`, a `sumGroup` with tag `mode` over `auto | manual | none`; `auto` and `manual` carry four bare
 *     numbers (`numberGroup` through `leafGroup`, rem), `none` carries nothing and writes `0rem`.
 *   - livingColor: ONE group `loop`, a `sumGroup` with tag `enabled` over `on | off`; `on` carries a bare duration number
 *     (seconds), `off` nothing; `off` writes `0s` / `linear`.
 *   - none of the three uses the spacing scale, so none moves under `densityShift`.
 * The comparison ignores `var()` fallbacks and rounds a decimal to nine places; see the baseline test.
 *
 * Nothing here is read from the grouped code. The group names, the choice field `family`, the tags `mode` and `enabled`, the
 * `<id>Grouped` exports and the numeric bounds (`testUtils/slicesBatch9a.ts`) are the test author's API choices.
 *
 * THE ONE CHANGE TO AN EXISTING KIND (smallest that serves the brief): `numberGroup` accepts
 *   `numberGroup({ vars: { '--a': 'length', '--b': 'ratio' }, min, max, default, render: (n) => ({ '--a': css.length(..), '--b': css.ratio(..) }) })`
 * beside the single-variable form (`var`, `kind`, `render` returning ONE value), which is unchanged (VuMeter keeps it, batch 6
 * tests untouched). The value, the clamp, the default rule, `-0`, the strict schema and the absence of a chain are the same for
 * both forms; `vars` is the owned variables, `render` the one place a number becomes CSS. A `sumGroup` needs NO change: the
 * four insets and the duration nest as `leafGroup(numberGroup(..), 'value')`, a bare number in the sum's value, as Avatar's radius
 * nests a step (`AvatarSlice.tsx`). If the implementer finds either claim false, it stops and reports the proof.
 *
 * SAVED STATES (persistence). A theme saved before this change holds the FLAT state of each slice (`typography: { fontFamily:
 * 'serif', masterFontSize: 20 }`, `viewport: { mode: 'manual', top: 2 }`, `livingColor: { enabled: 'off' }`). The strict patch
 * schema REJECTS every such key (`isThemeSnapshotLike` is false), exactly as ruled for the other slices (contract item 3, "saved
 * themes with flat keys are rejected by the strict patch schema"); a flat key in a patch writes nothing. Tested below.
 *
 * BEHAVIOUR THAT CHANGES (each decided by the arbiter; the baseline excludes it): (1) a number outside its bounds is clamped
 * (the flat code passed a master font size, line height, inset or duration through unbounded; T29 already made an inset
 * non-negative); (2) a viewport state of an unknown mode is the default, whole (zero insets), where the flat code read it as
 * auto WITH its insets; (3) a switch from `auto` or `manual` to `none` forgets the insets, as the sum's `none` fiber has none
 * (the flat state kept them across modes); the editor carries the insets between `auto` and `manual`, tested below.
 *
 * CALL SITES the implementer must move (the tests that built flat states or patches are updated in this commit, the source is not):
 *  - `theme/typography.tsx`, `theme/viewport.ts`, `theme/livingColor.tsx`: the three `*ThemeSlice` object literals STAY exported
 *    (the docs generator and `registerThemeSlices.ts:33,34,51,120,121,138` read them); `defaultTypographyState`,
 *    `getTypographyVariables`, `defaultViewportState`, `getViewportVariables`, `defaultLivingColorState`,
 *    `getLivingColorVariables` STAY exported with the grouped state and the same emission; `TypographyCSSVariables`,
 *    `ViewportCSSVariables`, `LivingColorCSSVariables` GO (the `XCSSVariables` interfaces); `FONT_MONO_FALLBACK`, `FontFamilyPreset`,
 *    `MonoFamilyPreset`, `ViewportMode`, `LivingColorEnabled`, `VIEWPORT_INSET_VARS`, `VIEWPORT_INSET`, `VIEWPORT_EDGES` STAY.
 *    The types `TypographySliceState`, `ViewportSliceState`, `LivingColorSliceState` stay named (the ladder scan reads them) but
 *    become `SliceState<typeof xGrouped.groups>`; the `ToolcribSliceStateMap` entries become `ToolcribSlicePatchMap` ones.
 *  - `ThemeEditor/sliceEditorControls.tsx:79-81,646-680,1163-1249`: the `viewport`, `livingColor` and `typography` controls move
 *    to patches through the moves (`onChange({ ...state, mode })`, `{ ...state, [edge]: val / 4 }`, `{ ...state, duration }`,
 *    `{ ...state, fontFamily }`, `monoFamily`, `masterFontSize`, `baseLineHeight`), and read `state.inset.top`, `state.loop.duration`,
 *    `state.masterFontSize.value` and so on; their labels, aria names and slider ranges do not change.
 *  - `ThemeEditor/ThemeEditor.tsx:128-131,528-531`: `typographyContent` calls `SLICE_EDITOR_CONTROLS.typography(sliceStates.typography,
 *    patch => setSliceState('typography', patch))`; with a grouped slice `patch` is a patch (unchanged call, new type).
 *  - `demo/App.tsx:839,3057,3358`: `const typographyState = sliceStates.typography` is read as `typographyState.masterFontSize`
 *    (a number) in `fontDegrees(...)` and in a label; it becomes `typographyState.masterFontSize.value`. Checked below by a scan.
 *    `demo/` writes no flat typography, viewport or livingColor override or patch. `ai-docs/*.md` and `e2e/` name none of the keys;
 *    `ai-docs/component-manifest.json` is generated (`slices.typography`, `viewport`, `livingColor` entries).
 *  - `e2e/typography.spec.ts` (comments name `TypographyThemeSlice`; the specs drive the Theme Designer's labels 'Typography (Font
 *    Family, Size & Line Height)', 'System (Inter / system-ui)', 'Monospace (SF Mono / Consolas)', 'Master Font Size (rem Base)' and
 *    read `--ai-font-sans`, `--ai-font-size-base` on :root; 16 -> 24 needs eight ArrowRight presses): NO change of behaviour, the
 *    implementer only checks it still passes and may reword the comment. `e2e/living-color.spec.ts` does not read the slice state.
 *  - `src/index.ts` and the manifest are generated.
 *  - `theme/viewport.ts` keeps exactly FOUR `0rem` literals (the `scaleLadderScan` allowlist entry 'theme/viewport.ts 0rem x4' is
 *    unchanged: the `none` fiber writes one `0rem` per inset); `theme/typography.tsx` holds none of 0.75, 0.8125, 0.875 (Law D).
 *  - Tests moved in this commit: `typography.test`, `scaleFontSize.law` (the derived-map assertions, `ownedVars` since 9c), `viewportSlice.test`,
 *    `livingColor.test`, `controlSize.test`, `scaleFontSizeSites` and `scaleTextFollowsMaster.law` (initial and runtime
 *    typography patches), `testUtils/themeEmission` (the typography states and the server override), `scaleLadderScan.law`
 *    (three register entries), the pinning lists (`groupedSlice.law`, `fold.slices.law`, `moves.law`, `themeSnapshot.schema.law`,
 *    `closedTerm.law`, `groupedSliceArbs`). `unionMirrors.law:107-115` asserts a property of every slice's `ownedVars` keys against
 *    its default state; the grouped slices keep a derived `ownedVars` map (9c) keyed by the group names, so it holds
 *    (the derived map is asserted below). `themeSliceRegistration` holds (the three `*ThemeSlice` names stay registered).
 *    `ThemeEditor.test` drives the real editor by label and holds unchanged.
 *
 * Laws: the patch algebra of a grouped slice (set / strict schema; no shift on any of the three), the number group (clamp, default,
 * `-0`, schema agreement), the sum (normalize per fiber, a union schema, an unknown tag is the default whole, a fiberwise patch acts
 * on one fiber), the group emission contract, the step axis (no density move), the choice normalize rule. These tests fail until the
 * slices are grouped; the baseline test passes before and after.
 *
 * DOUBTS (rulings assumed; the arbiter confirms or amends `testUtils/slicesBatch9a.ts`):
 *  D1 the numeric bounds are unsourced (tier U): master 6..72, line height 1..3, inset 0..24 rem, duration 1..60 s; inset min 0 is
 *     LAWS T29. A stored value beyond a bound used to pass through unclamped.
 *  D2 the group names (`inset`, `loop`, `family`) and bare leaves (not `{ value }`) for the sum's numbers are API choices.
 *  D3 the editor carries the four insets between `auto` and `manual` (the flat control kept them); not stated by the brief.
 *  D4 a `{ mode: 'none' }` state forgets the insets; going back to `auto` or `manual` starts at zeros (a fiber's default).
 *  D5 no test of `getViewportVariables()` argument types; its flat-state callers were `viewportSlice.test` only.
 *
 * MUTATION RUN (against the grouped implementation at 20bb686, src reverted after each; the six files typography, viewport,
 * livingColor, scaleFontSize.law, baseline and this law file): all 24 caught, 36 plants. One gap found and closed: M6 "render called
 * with the unclamped input" passed until "emit alone clamps a raw stored value" was added. A sum-level plant that only disabled
 * the `noShift` guard stayed green because `apply` and the strict schema refuse a bare shift on their own (an equivalent mutant);
 * M14 is proved by giving a number group, then a sum group, a chain. M17 "kind not used" is caught as a failed collection (the
 * file no longer compiles), not by the scan itself.
 *
 * MUTATION PROOFS (plausible misreadings, and the test that catches each):
 *  M1  a font or mono stack mapped to another preset's, or the two choice groups swapped -> the baseline, "set <option>: only the
 *      group variables, equal to the frozen values".
 *  M2  a ladder variable left off the master group (eight or fewer of the nine) -> "owns exactly its variables", "the master drives
 *      the nine variables".
 *  M3  control sm, md, lg not the ladder xs, md, lg (the old `ratio` of the master) -> "the master drives the nine variables".
 *  M4  the base size without `px`, or a line height with a unit -> the baseline, "emits the frozen value for every grid value".
 *  M5  a number clamp off by one at either bound, or a non-finite input sent to a bound -> "clamps", "normalize of a number".
 *  M6  the multi-variable `numberGroup` writing only its first variable, or calling `render` with the unclamped input -> "the
 *      multi-variable number group".
 *  M7  viewport auto without the `env()` terms, or the top without the title bar term -> the baseline, "auto keeps the numbers as a
 *      minimum under the platform value".
 *  M8  viewport manual in another unit, or none writing the numbers -> the baseline, "manual writes the numbers, none writes 0rem".
 *  M9  normalize not per fiber: none keeping the numbers, manual losing them, an extra key kept -> "normalize is per fiber".
 *  M10 an unknown tag not the default whole (kept as auto with its numbers) -> "an unknown tag is the default, whole".
 *  M11 a schema looser than normalize (none with numbers, a number out of range, a missing inset) -> "the strict schema is a union".
 *  M12 livingColor off writing the on terms, on writing 0s, or the easing swapped -> the baseline, "off is 0s and linear".
 *  M13 the factor not rounded to three decimals or measured against another slow tier -> the baseline, "on is a multiple of the slow tier".
 *  M14 a shift defined on a number or on a sum -> "no shift".
 *  M15 a fiberwise patch of `manual` acting on `auto` (a leak across fibers), or turning the tag -> "a fiberwise patch acts on its own fiber".
 *  M16 a flat key still accepted by the patch schema or a saved theme -> "flat keys are rejected".
 *  M17 a hand-written `getCSSVariables` / `fieldVars` / `XCSSVariables` left in a slice file, or a kind not used -> the construction scans.
 *  M18 a group writing a sibling's variable (a font patch writing the master, a duration patch writing the easing) -> "the groups are independent".
 *  M19 the editor writing a flat key, one control changing two leaves, or the mode switch dropping the carried insets -> "Theme Editor".
 *  M20 a density patch naming one of the three -> "none of the three moves under densityShift".
 *  M21 a flat state honoured by the provider (or the default not at :root) -> "the theme provider writes the variables at the root".
 *  M22 `demo/App.tsx` reading the master as a number -> "the demo reads the grouped master".
 *  M23 a corrupted font, mono family or switch not the default -> the baseline's corrupted cases.
 *  M24 the grouped export, the default state or an exported `get<Name>Variables` helper missing -> "keeps the exported helpers".
 */
import { describe, it, expect, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import fc from 'fast-check';
import { render, renderHook, act, cleanup, screen, fireEvent, within } from '@testing-library/react';
import { useState, type ReactNode } from 'react';
import { z } from 'zod';
import baseline from './fixtures/slicesPre1308s7i.json';
import { ThemeProvider, useTheme } from '../theme/themeContext';
import { densityShift, applyDensityShift } from '../theme/densityShift';
import { setTo, shift } from '../theme/patchAlgebra';
import { isThemeSnapshotLike } from '../theme/themePersistence';
import { fontSizeVariables } from '../theme/scale';
import { css } from '../theme/cssKinds';
import { numberGroup } from '../theme/groups/numberGroup';
import type { GroupedSlice, GroupDefs, Group } from '../theme/groupedSlice';
import type { ThemeSliceContext } from '../theme/slice';
import { rootVar } from './testUtils/documentStyles';
import { SLICE_EDITOR_CONTROLS } from '../components/ThemeEditor/sliceEditorControls';
import { landEditorChange } from './testUtils/landEditorChange';
import { checkGroup } from './testUtils/groupLaws';
import {
  DEFAULTS, DEFAULT_KEY, DURATION, DURATION_GRID, FONT_FAMILIES, INSET, LINE_HEIGHT, LINE_HEIGHT_GRID, LIVING_SPEC, LIVING_VARS, MASTER, MASTER_GRID,
  MASTER_VARS, MODES, MONO_FAMILIES, INSET_VARS, SLICES9A, TUPLES, TYPOGRAPHY_SPEC, VIEWPORT_SPEC, livingKey, sliceOf, viewportKey, type Bounds,
  type SliceSpec9a,
} from './testUtils/slicesBatch9a';
import * as TypographyMod from '../theme/typography';
import * as ViewportMod from '../theme/viewport';
import * as LivingMod from '../theme/livingColor';

afterEach(() => {
  cleanup();
  document.documentElement.removeAttribute('style');
});

interface Frozen { slices: Record<string, { states: Record<string, { vars: Record<string, string> }> }> }
const FROZEN = baseline as unknown as Frozen;
/** `var(--x, fallback)` -> `var(--x)`, and a decimal rounded to nine places (see the baseline test). */
const canon = (v: string): string => v.replace(/var\((--[\w-]+),[^()]*\)/g, 'var($1)').replace(/\d+\.\d+/g, (n) => String(Number(Number(n).toFixed(9))));
const sorted = (xs: readonly string[]): string[] => [...xs].sort();
const frozenVars = (id: string, key: string): Record<string, string> => FROZEN.slices[id].states[key].vars;

function expectValue(actual: unknown, expected: string, label: string): void {
  expect(actual, `${label}: is written`).toBeDefined();
  expect(canon(String(actual)), label).toBe(canon(expected));
}
/** Every variable of `vars` listed in `names` equals the frozen value of state `key` of slice `id`. */
function expectFrozen(vars: Record<string, unknown>, id: string, key: string, names: readonly string[], label: string): void {
  for (const v of names) expectValue(vars[v], frozenVars(id, key)[v], `${label} ${v}`);
}

const MODS: Record<string, Record<string, unknown>> = { typography: TypographyMod, viewport: ViewportMod, livingColor: LivingMod };
const groupedOf = (s: SliceSpec9a): GroupedSlice<GroupDefs> => MODS[s.id][s.groupedExport] as GroupedSlice<GroupDefs>;

const SRC = path.join(__dirname, '..');
/** The file with comments stripped (a scan sees only executable text). */
const stripComments = (src: string): string => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:\\'"`])\/\/.*$/gm, '$1');
const read = (file: string): string => stripComments(fs.readFileSync(path.join(SRC, file), 'utf8'));
const readRaw = (file: string): string => fs.readFileSync(path.join(SRC, '..', file), 'utf8');

const ctxWith = (s: SliceSpec9a, state: unknown): ThemeSliceContext => ({ sliceStates: { [s.id]: state } }) as unknown as ThemeSliceContext;
const defaultState = (s: SliceSpec9a): Record<string, unknown> => sliceOf(s.id).defaultState as Record<string, unknown>;
const lastOf = <T,>(xs: readonly T[]): T => xs[xs.length - 1];
/** A slice state with one group's value replaced. */
const stateWith = (s: SliceSpec9a, group: string, value: unknown): Record<string, unknown> => ({ ...defaultState(s), [group]: value });

interface GroupLike {
  vars: readonly string[]; defaultValue: unknown; chain?: unknown;
  normalize: (x: unknown) => unknown;
  schema: (z: unknown) => { safeParse: (x: unknown) => { success: boolean } };
  tag?: string; cases?: Array<{ tag: unknown }>; patches?: { chainFields: unknown[] };
}
const groupLike = (s: SliceSpec9a, name: string): GroupLike => groupedOf(s).groups[name] as unknown as GroupLike;
const emitOf = (s: SliceSpec9a, state: unknown): Record<string, string> => groupedOf(s).emit(state as never) as Record<string, string>;

// ------------------------------------------------------------------------------------------------ construction
describe.each(SLICES9A)('$id: the slice is built by defineGroupedSlice', (s) => {
  it('exports its grouped slice, its groups in order, with the defaults the flat slice had', () => {
    const g = groupedOf(s);
    expect(g, `${s.groupedExport} must be exported from ${s.sliceFile}`).toBeDefined();
    expect(g.id).toBe(s.id);
    expect(Object.keys(g.groups)).toEqual(s.groups);
    expect(g.defaultState).toEqual(DEFAULTS[s.id]);
  });

  it('the groups own exactly the slice\'s variables, each variable once', () => {
    const owned = Object.values(groupedOf(s).groups).flatMap((grp) => [...grp.vars]);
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

  it('the slice file holds no hand-written getCSSVariables, no fieldVars, no XCSSVariables interface, and exports the ThemeSlice object literal (M17)', () => {
    const src = read(s.sliceFile);
    expect(src).toMatch(/defineGroupedSlice\s*\(/);
    expect(src).not.toMatch(/\bfieldVars\s*:/);
    expect(src).not.toMatch(/\bgetCSSVariables\s*:\s*(?!\w+\.theme)/);
    expect(src).not.toMatch(/interface\s+\w*CSSVariables\b/);
    expect(src).toMatch(new RegExp(`export const ${s.themeExport}\\b`));
    expect(src).toMatch(new RegExp(`id:\\s*'${s.id}'`));
  });

  it('keeps the exported helpers a component and a test call: the default state and the variable getter (M24)', () => {
    const mod = MODS[s.id];
    expect(mod[`default${s.name}State`], `default${s.name}State`).toEqual(DEFAULTS[s.id]);
    const getter = mod[`get${s.name}Variables`] as (state?: unknown) => Record<string, string>;
    for (const out of [getter(), getter(DEFAULTS[s.id])]) {
      expect(sorted(Object.keys(out))).toEqual(sorted(s.variables));
      for (const [name, raw] of Object.entries(frozenVars(s.id, DEFAULT_KEY[s.id]))) expect(canon(out[name]), name).toBe(canon(raw));
    }
  });
});

describe('the kinds are used where the brief names them (M17)', () => {
  it('typography builds its families with choiceGroup and its two numbers with numberGroup', () => {
    const src = read('theme/typography.tsx');
    expect(src).toMatch(/from\s+'\.\/groups\/choiceGroup'/);
    expect(src).toMatch(/choiceGroup\s*\(/);
    expect(src).toMatch(/from\s+'\.\/groups\/numberGroup'/);
    expect(src).toMatch(/numberGroup\s*\(/);
  });

  it.each([['theme/viewport.ts', 'inset insets'], ['theme/livingColor.tsx', 'duration']])('%s builds its mode with sumGroup and its numbers (%s) with numberGroup', (file) => {
    const src = read(file);
    expect(src).toMatch(/from\s+'\.\/groups\/sumGroup'/);
    expect(src).toMatch(/sumGroup\s*\(/);
    expect(src).toMatch(/from\s+'\.\/groups\/numberGroup'/);
    expect(src).toMatch(/numberGroup\s*\(/);
  });
});

// ------------------------------------------------------------------------------------------------ the number group, multi-variable form
const numberGroupMulti = numberGroup as unknown as (o: unknown) => Group<{ value: number }, string, false>;
const MULTI = { min: 2, max: 10, def: 4 };
const multi = ((): Group<{ value: number }, string, false> | undefined => {
  try {
    return numberGroupMulti({
      vars: { '--x-a': 'length', '--x-b': 'length', '--x-c': 'ratio' },
      min: MULTI.min, max: MULTI.max, default: MULTI.def,
      render: (n: number) => ({ '--x-a': css.length(`${n}px`), '--x-b': css.length(`${n * 2}px`), '--x-c': css.ratio(String(n)) }),
    });
  } catch {
    return undefined;
  }
})();
const multiValid = fc.double({ min: MULTI.min, max: MULTI.max, noNaN: true, noDefaultInfinity: true }).map((x) => ({ value: Object.is(x, -0) ? 0 : x }));
const multiJunk = fc.record(
  { value: fc.oneof(fc.double(), fc.string(), fc.constantFrom(null, undefined, true, '1', [], {}, Infinity, -Infinity, NaN)), extra: fc.boolean() },
  { requiredKeys: [] },
);
if (multi) checkGroup('numberGroup, multi-variable form (2..10)', multi, multiValid, multiJunk);

describe('numberGroup: the multi-variable form (M6)', () => {
  const g = () => multi!;
  const row = (n: number) => ({ '--x-a': `${n}px`, '--x-b': `${n * 2}px`, '--x-c': String(n) });

  it('builds, owns exactly the three variables, has the value { value } and the default, and no chain', () => {
    expect(multi, 'numberGroup({ vars, ... }) must build').toBeDefined();
    expect(sorted([...g().vars])).toEqual(['--x-a', '--x-b', '--x-c']);
    expect(g().defaultValue).toEqual({ value: MULTI.def });
    expect(g().chain).toBeUndefined();
  });

  it('emit writes ALL the variables through render of the clamped number: the unit lives in render only', () => {
    expect(g().emit({ value: 5 })).toEqual(row(5));
    expect(g().emit({ value: MULTI.min })).toEqual(row(MULTI.min));
    expect(g().emit({ value: MULTI.max })).toEqual(row(MULTI.max));
    expect(g().emit(g().defaultValue)).toEqual(row(MULTI.def));
  });

  it('emit alone clamps a raw stored value, with no normalize before it: render never sees the unclamped input (M6)', () => {
    expect(g().emit({ value: 99 }), 'above max').toEqual(row(MULTI.max));
    expect(g().emit({ value: -99 }), 'below min').toEqual(row(MULTI.min));
    for (const bad of [NaN, Infinity, -Infinity, '5', null, undefined]) {
      expect(g().emit({ value: bad as never }), String(bad)).toEqual(row(MULTI.def));
    }
  });

  it('what a stored value emits is the render of its normalization: a bound, or the default for a non-finite input, never the raw input', () => {
    expect(g().emit(g().normalize({ value: 99 }))).toEqual(row(MULTI.max));
    expect(g().emit(g().normalize({ value: -99 }))).toEqual(row(MULTI.min));
    for (const bad of [NaN, Infinity, '5', null, undefined]) expect(g().emit(g().normalize({ value: bad })), String(bad)).toEqual(row(MULTI.def));
  });

  it('the strict schema takes exactly the finite numbers of the range, in a record with the one key `value`', () => {
    const schema = g().schema(z);
    for (const x of [MULTI.min, 5, MULTI.max]) expect(schema.safeParse({ value: x }).success, String(x)).toBe(true);
    for (const x of [MULTI.min - 1e-9, MULTI.max + 1e-9, NaN, Infinity, '5', null]) expect(schema.safeParse({ value: x }).success, String(x)).toBe(false);
    expect(schema.safeParse({ value: 5, extra: 1 }).success).toBe(false);
    expect(schema.safeParse(5).success).toBe(false);
  });

  it('negative zero is not a value: normalize and emit turn -0 into 0, and the strict schema refuses a stored -0 (both forms, a range that holds 0)', () => {
    const single = numberGroup({ var: '--z', kind: 'length', min: -1, max: 1, default: 0, render: (n: number) => css.length(`${n}px`) });
    const multiZ = numberGroupMulti({ vars: { '--z': 'length' }, min: -1, max: 1, default: 0, render: (n: number) => ({ '--z': css.length(`${n}px`) }) });
    for (const [name, gz] of [['single', single], ['multi', multiZ]] as const) {
      const n = gz.normalize({ value: -0 }) as { value: number };
      expect(Object.is(n.value, 0), `${name}: normalize -0 -> +0`).toBe(true);
      expect(gz.emit({ value: -0 }), `${name}: emit`).toEqual({ '--z': '0px' });
      const schema = gz.schema(z);
      expect(schema.safeParse({ value: 0 }).success, `${name}: +0 accepted`).toBe(true);
      expect(schema.safeParse({ value: -0 }).success, `${name}: -0 refused`).toBe(false);
    }
  });
});

// ------------------------------------------------------------------------------------------------ typography: the choice groups
interface ChoiceRow { group: string; field: string; flatField: string; options: readonly string[]; def: string; variables: string[]; title: string; frozenKey: (option: string) => string }
const CHOICE_ROWS: ChoiceRow[] = [
  { group: 'fontFamily', field: 'family', flatField: 'fontFamily', options: FONT_FAMILIES, def: 'system', variables: ['--ai-font-sans'], title: 'typography.fontFamily', frozenKey: (o) => `fam:${o}:system` },
  { group: 'monoFamily', field: 'family', flatField: 'monoFamily', options: MONO_FAMILIES, def: 'system', variables: ['--ai-font-mono'], title: 'typography.monoFamily', frozenKey: (o) => `fam:system:${o}` },
];
const choiceValue = (row: ChoiceRow, option: string): Record<string, string> => ({ [row.field]: option });
const otherOption = (row: ChoiceRow): string => row.options.find((o) => o !== row.def)!;
const typoSlice = () => sliceOf('typography');

describe.each(CHOICE_ROWS)('$title: a choice group', (row) => {
  const g = () => groupedOf(TYPOGRAPHY_SPEC);
  const grp = () => groupLike(TYPOGRAPHY_SPEC, row.group);
  const state = (option: string) => stateWith(TYPOGRAPHY_SPEC, row.group, choiceValue(row, option));

  it('owns exactly its variable and emits the frozen value of it, for every option (M1)', () => {
    expect(sorted([...grp().vars])).toEqual(sorted(row.variables));
    expect(grp().defaultValue).toEqual(choiceValue(row, row.def));
    for (const option of row.options) {
      const emitted = g().emit(state(option) as never) as Record<string, string>;
      expect(sorted(Object.keys(emitted)), option).toEqual(sorted(TYPOGRAPHY_SPEC.variables));
      expectFrozen(emitted, 'typography', row.frozenKey(option), row.variables, `${row.title}=${option}`);
    }
  });

  it('normalize of a choice: the options stand, anything else (a number, a case change, a word, a non-record) is the default option (M23)', () => {
    for (const option of row.options) expect(grp().normalize(choiceValue(row, option)), option).toEqual(choiceValue(row, option));
    for (const bad of [{ [row.field]: 7 }, { [row.field]: row.def.toUpperCase() }, { [row.field]: 'comic-sans' }, { [row.field]: undefined }, { [row.field]: null }, {}, row.def, null, undefined, 7, []]) {
      expect(grp().normalize(bad), JSON.stringify(bad)).toEqual(choiceValue(row, row.def));
    }
  });

  it('the strict schema takes the options only', () => {
    const schema = grp().schema(z);
    for (const option of row.options) expect(schema.safeParse(choiceValue(row, option)).success, option).toBe(true);
    for (const bad of [{ [row.field]: 'comic-sans' }, { [row.field]: row.def.toUpperCase() }, { [row.field]: 7 }, { ...choiceValue(row, row.def), extra: 1 }, {}, row.def, null]) {
      expect(schema.safeParse(bad).success, JSON.stringify(bad)).toBe(false);
    }
  });

  it.each(row.options)('set %s: only the group variable, equal to the frozen value, whatever the theme holds (M18)', (option) => {
    for (const themed of row.options) {
      const vars = typoSlice().sparseVariables!({ [row.group]: setTo(choiceValue(row, option)) } as never, ctxWith(TYPOGRAPHY_SPEC, state(themed)));
      expect(sorted(Object.keys(vars)), `${option} over ${themed}`).toEqual(sorted(row.variables));
      expectFrozen(vars, 'typography', row.frozenKey(option), row.variables, `set ${option} over ${themed}`);
    }
    expect(g().compile([g().moves.set(row.group, choiceValue(row, option) as never)])).toEqual({ [row.group]: setTo(choiceValue(row, option)) });
    expect(g().compile([g().moves.set(row.group, choiceValue(row, option) as never), g().moves.reset(row.group)])).toEqual({});
  });

  it('no shift on a choice: it has no chain, a bare shift throws and the strict schema refuses it (M14)', () => {
    expect(grp().chain).toBeUndefined();
    expect(() => g().apply(g().defaultState as never, { [row.group]: shift(1) } as never)).toThrow();
    expect(typoSlice().patchSchema!(z).safeParse({ [row.group]: shift(1) }).success).toBe(false);
  });
});

// ------------------------------------------------------------------------------------------------ typography: the number groups
interface NumRow { group: string; flatField: string; variables: string[]; grid: number[]; frozenKey: (v: number) => string; bounds: Bounds; title: string; render: (v: number) => string }
const NUM_ROWS: NumRow[] = [
  { group: 'masterFontSize', flatField: 'masterFontSize', variables: MASTER_VARS, grid: MASTER_GRID, frozenKey: (v) => `master:${v}`, bounds: MASTER, title: 'typography.masterFontSize', render: (v) => `${v}px` },
  { group: 'baseLineHeight', flatField: 'baseLineHeight', variables: ['--ai-line-height'], grid: LINE_HEIGHT_GRID, frozenKey: (v) => `lh:${v}`, bounds: LINE_HEIGHT, title: 'typography.baseLineHeight', render: (v) => String(v) },
];
const numState = (row: NumRow, value: unknown) => stateWith(TYPOGRAPHY_SPEC, row.group, { value });
const clamp = (b: Bounds, x: number): number => Math.min(b.max, Math.max(b.min, x));

describe.each(NUM_ROWS)('$title: a clamped number group', (row) => {
  const g = () => groupedOf(TYPOGRAPHY_SPEC);
  const grp = () => groupLike(TYPOGRAPHY_SPEC, row.group);
  const b = row.bounds;

  it('owns exactly its variables, the default is the flat default, and every grid value emits the frozen values (M2, M3, M4)', () => {
    expect(sorted([...grp().vars])).toEqual(sorted(row.variables));
    expect(grp().defaultValue).toEqual({ value: b.def });
    for (const value of row.grid) {
      const emitted = g().emit(numState(row, value) as never) as Record<string, string>;
      expect(sorted(Object.keys(emitted)), String(value)).toEqual(sorted(TYPOGRAPHY_SPEC.variables));
      expectFrozen(emitted, 'typography', row.frozenKey(value), row.variables, `${row.title}=${value}`);
    }
  });

  it('is a number with no order: no chain, so no shift, and a bare shift is refused (M14)', () => {
    expect(grp().chain).toBeUndefined();
    expect(() => g().apply(g().defaultState as never, { [row.group]: shift(1) } as never)).toThrow();
    expect(typoSlice().patchSchema!(z).safeParse({ [row.group]: shift(1) }).success).toBe(false);
  });

  it('normalize of a number: a finite number is clamped to the bounds, anything else is the default, never a bound (M5)', () => {
    for (const x of [b.min, b.max, (b.min + b.max) / 2, b.min - 1e-9, b.max + 1e-9, b.min - 1, b.max + 1, -1e300, 1e300]) {
      expect(grp().normalize({ value: x }), String(x)).toEqual({ value: clamp(b, x) });
    }
    for (const bad of [NaN, Infinity, -Infinity, '16', null, undefined, true, [], {}]) expect(grp().normalize({ value: bad }), String(bad)).toEqual({ value: b.def });
    for (const bad of [undefined, null, 7, 'x', [], true]) expect(grp().normalize(bad), String(bad)).toEqual({ value: b.def });
    expect(grp().normalize({ value: b.min + 1, extra: 1 })).toEqual({ value: b.min + 1 });
  });

  it('the strict schema takes the finite numbers of the bounds in { value } only', () => {
    const schema = grp().schema(z);
    for (const x of [b.min, b.max, b.def]) expect(schema.safeParse({ value: x }).success, String(x)).toBe(true);
    for (const x of [b.min - 1e-9, b.max + 1e-9, NaN, Infinity, '16', null]) expect(schema.safeParse({ value: x }).success, String(x)).toBe(false);
    expect(schema.safeParse({ value: b.def, extra: 1 }).success).toBe(false);
    expect(schema.safeParse(b.def).success, 'a bare number').toBe(false);
  });

  it.each(row.grid)('set %s: only the group variables, equal to the frozen values', (value) => {
    const vars = typoSlice().sparseVariables!({ [row.group]: setTo({ value }) } as never, ctxWith(TYPOGRAPHY_SPEC, defaultState(TYPOGRAPHY_SPEC)));
    expect(sorted(Object.keys(vars))).toEqual(sorted(row.variables));
    expectFrozen(vars, 'typography', row.frozenKey(value), row.variables, `set ${value}`);
    expect(g().compile([g().moves.set(row.group, { value } as never)])).toEqual({ [row.group]: setTo({ value }) });
    expect(g().compile([g().moves.set(row.group, { value } as never), g().moves.reset(row.group)])).toEqual({});
  });

  it('set clamps: a move or a patch of an out-of-range value is the bound, of a non-finite value the default (M5)', () => {
    for (const [value, want] of [[b.max + 5, b.max], [b.min - 5, b.min], [NaN, b.def], [Infinity, b.def]] as const) {
      expect(g().compile([g().moves.set(row.group, { value } as never)]), String(value)).toEqual({ [row.group]: setTo({ value: want }) });
      expect(typoSlice().normalizePatch!({ [row.group]: setTo({ value }) } as never), String(value)).toEqual({ [row.group]: setTo({ value: want }) });
    }
  });

  it('a constant ignores the theme: the same value over any state of the group', () => {
    const target = lastOf(row.grid);
    for (const themed of row.grid) {
      const vars = typoSlice().sparseVariables!({ [row.group]: setTo({ value: target }) } as never, ctxWith(TYPOGRAPHY_SPEC, numState(row, themed)));
      expectFrozen(vars, 'typography', row.frozenKey(target), row.variables, `over ${themed}`);
    }
    expect(typoSlice().sparseVariables!({} as never, ctxWith(TYPOGRAPHY_SPEC, defaultState(TYPOGRAPHY_SPEC)))).toEqual({});
  });
});

describe('typography: the master drives the nine variables (M2, M3)', () => {
  it('for every master the base size, the five ladder sizes and the three control sizes follow it: control sm, md, lg are the ladder xs, md, lg', () => {
    for (const master of [...MASTER_GRID, MASTER.min, MASTER.max]) {
      const e = emitOf(TYPOGRAPHY_SPEC, stateWith(TYPOGRAPHY_SPEC, 'masterFontSize', { value: master }));
      const ladder = fontSizeVariables(master);
      expect(e['--ai-font-size-base'], `${master}`).toBe(`${master}px`);
      for (const [name, value] of Object.entries(ladder)) expect(e[name], `${master} ${name}`).toBe(value);
      expect(e['--ai-font-size-control-sm'], `${master}`).toBe(ladder['--ai-font-size-xs']);
      expect(e['--ai-font-size-control-md'], `${master}`).toBe(ladder['--ai-font-size-md']);
      expect(e['--ai-font-size-control-lg'], `${master}`).toBe(ladder['--ai-font-size-lg']);
    }
  });

  it('the other three groups never write one of the nine, and the master writes none of theirs (M18)', () => {
    const ctx = ctxWith(TYPOGRAPHY_SPEC, defaultState(TYPOGRAPHY_SPEC));
    const own = (group: string, value: unknown) => sorted(Object.keys(typoSlice().sparseVariables!({ [group]: setTo(value) } as never, ctx)));
    expect(own('fontFamily', { family: 'serif' })).toEqual(['--ai-font-sans']);
    expect(own('monoFamily', { family: 'fira' })).toEqual(['--ai-font-mono']);
    expect(own('baseLineHeight', { value: 1.8 })).toEqual(['--ai-line-height']);
    expect(own('masterFontSize', { value: 20 })).toEqual(sorted(MASTER_VARS));
  });

  it('all four together write the twelve variables, each the frozen value of the combined state', () => {
    const both = typoSlice().sparseVariables!(
      { fontFamily: setTo({ family: 'serif' }), monoFamily: setTo({ family: 'courier' }), masterFontSize: setTo({ value: 20 }), baseLineHeight: setTo({ value: 1.8 }) } as never,
      ctxWith(TYPOGRAPHY_SPEC, defaultState(TYPOGRAPHY_SPEC)),
    );
    expect(sorted(Object.keys(both))).toEqual(sorted(TYPOGRAPHY_SPEC.variables));
    expectFrozen(both, 'typography', 'custom', TYPOGRAPHY_SPEC.variables, 'custom');
  });
});

// ------------------------------------------------------------------------------------------------ viewport: the inset sum
type Tuple = readonly [number, number, number, number];
const SIDES = ['top', 'right', 'bottom', 'left'] as const;
/** The grouped value of an inset state: `none` carries nothing. */
const inset = (mode: string, t: Tuple = [0, 0, 0, 0]): Record<string, unknown> =>
  mode === 'none' ? { mode } : { mode, top: t[0], right: t[1], bottom: t[2], left: t[3] };
const vState = (value: unknown) => stateWith(VIEWPORT_SPEC, 'inset', value);
const vSlice = () => sliceOf('viewport');
const vGroup = () => groupLike(VIEWPORT_SPEC, 'inset');
const vKey = (mode: string, t: Tuple = [0, 0, 0, 0]): string => viewportKey(mode, t);
/** A fiberwise patch of one field of one fiber, in canonical form (the slice's own normalizer fills it in). */
const fiberPatch = (fibers: Record<string, Record<string, unknown>>) => vSlice().normalizePatch!({ inset: { kind: 'fiber', fibers } } as never) as never;

describe('viewport: the inset is a sum over `auto | manual | none`', () => {
  it('is a sumGroup: tag `mode`, the three cases in order, a patch algebra of its own, default auto with zero insets', () => {
    expect(vGroup().tag).toBe('mode');
    expect(vGroup().cases!.map((c) => c.tag)).toEqual(['auto', 'manual', 'none']);
    expect(vGroup().patches).toBeDefined();
    expect(vGroup().defaultValue).toEqual(inset('auto'));
    expect(sorted([...vGroup().vars])).toEqual(sorted(INSET_VARS));
  });

  it.each(MODES.flatMap((mode) => TUPLES.map((t) => [mode, t] as const)))('%s %j emits exactly the four variables, equal to the frozen values (M7, M8)', (mode, t) => {
    const e = emitOf(VIEWPORT_SPEC, vState(inset(mode, t)));
    expect(sorted(Object.keys(e))).toEqual(sorted(INSET_VARS));
    expectFrozen(e, 'viewport', vKey(mode, t), INSET_VARS, `${mode} ${t}`);
  });

  it('manual writes the numbers in rem, none writes 0rem whatever the numbers, auto keeps the numbers as a minimum under the platform value (M7, M8)', () => {
    const t: Tuple = [2.5, 0.25, 1, 0.75];
    expect(Object.values(emitOf(VIEWPORT_SPEC, vState(inset('manual', t))))).toEqual(['2.5rem', '0.25rem', '1rem', '0.75rem']);
    expect(Object.values(emitOf(VIEWPORT_SPEC, vState({ mode: 'none', top: 9 })))).toEqual(['0rem', '0rem', '0rem', '0rem']);
    const a = emitOf(VIEWPORT_SPEC, vState(inset('auto', t)));
    expect(a['--ai-viewport-inset-top']).toBe('max(env(titlebar-area-height, 0px), env(safe-area-inset-top, 0px), 2.5rem)');
    expect(a['--ai-viewport-inset-right']).toBe('max(env(safe-area-inset-right, 0px), 0.25rem)');
    expect(a['--ai-viewport-inset-bottom']).toBe('max(env(safe-area-inset-bottom, 0px), 1rem)');
    expect(a['--ai-viewport-inset-left']).toBe('max(env(safe-area-inset-left, 0px), 0.75rem)');
  });

  it('normalize is per fiber: none has no numbers, auto and manual always have four, an extra key is dropped, a bad number is 0 and one beyond the bound is the bound (M9)', () => {
    expect(vGroup().normalize({ mode: 'none', top: 3, extra: 1 })).toEqual({ mode: 'none' });
    expect(vGroup().normalize({ mode: 'manual', top: 2.5 })).toEqual(inset('manual', [2.5, 0, 0, 0]));
    expect(vGroup().normalize({ mode: 'auto', left: 1, extra: 1 })).toEqual(inset('auto', [0, 0, 0, 1]));
    expect(vGroup().normalize({ mode: 'manual' })).toEqual(inset('manual'));
    for (const mode of ['auto', 'manual']) {
      for (const side of SIDES) {
        for (const [bad, want] of [[-3, INSET.min], [NaN, INSET.def], [Infinity, INSET.def], ['2', INSET.def], [null, INSET.def], [undefined, INSET.def], [INSET.max + 1, INSET.max], [-0, 0]] as const) {
          const out = vGroup().normalize({ mode, top: 0, right: 0, bottom: 0, left: 0, [side]: bad }) as Record<string, number>;
          expect(out[side], `${mode} ${side} ${String(bad)}`).toBe(want);
        }
      }
    }
  });

  it('an unknown tag, a flat state without a tag, junk and a non-record are the default value, whole (M10)', () => {
    for (const bad of [{ mode: 'bogus', top: 2 }, { mode: true, top: 2 }, { mode: undefined, top: 2 }, { top: 2, right: 1 }, {}, null, undefined, 'auto', 7, [], [{ mode: 'manual' }]]) {
      expect(vGroup().normalize(bad), JSON.stringify(bad)).toEqual(inset('auto'));
    }
  });

  it('the strict schema is a union of the three cases: four numbers in range for auto and manual, nothing for none (M11)', () => {
    const schema = vGroup().schema(z);
    for (const mode of ['auto', 'manual']) {
      for (const t of TUPLES) expect(schema.safeParse(inset(mode, t)).success, `${mode} ${t}`).toBe(true);
      expect(schema.safeParse(inset(mode, [INSET.max, INSET.max, INSET.max, INSET.max])).success, `${mode} at the bound`).toBe(true);
      for (const bad of [
        { mode }, { mode, top: 0, right: 0, bottom: 0 }, { ...inset(mode), top: -1 }, { ...inset(mode), left: INSET.max + 1 }, { ...inset(mode), right: NaN },
        { ...inset(mode), bottom: '1' }, { ...inset(mode), extra: 1 }, { ...inset(mode), top: Infinity },
      ]) expect(schema.safeParse(bad).success, JSON.stringify(bad)).toBe(false);
    }
    expect(schema.safeParse({ mode: 'none' }).success).toBe(true);
    for (const bad of [{ mode: 'none', top: 0 }, { mode: 'none', top: 0, right: 0, bottom: 0, left: 0 }, { mode: 'bogus' }, { mode: true }, { top: 0, right: 0, bottom: 0, left: 0 }, {}, 'auto', null]) {
      expect(schema.safeParse(bad).success, JSON.stringify(bad)).toBe(false);
    }
  });

  it('the insets are no chain: no field of the sum can be shifted, and a bare shift is not defined on a sum (M14)', () => {
    expect(vGroup().patches!.chainFields).toEqual([]);
    expect(vGroup().chain).toBeUndefined();
    expect(() => groupedOf(VIEWPORT_SPEC).apply(groupedOf(VIEWPORT_SPEC).defaultState as never, { inset: shift(1) } as never)).toThrow();
    expect(vSlice().patchSchema!(z).safeParse({ inset: shift(1) }).success).toBe(false);
    expect(vSlice().patchSchema!(z).safeParse({ inset: { kind: 'fiber', fibers: { manual: { top: shift(1) } } } }).success, 'a fiberwise shift of an inset').toBe(false);
  });
});

describe('viewport: a constant override (set) writes the four variables', () => {
  const g = groupedOf(VIEWPORT_SPEC);

  it.each(MODES.flatMap((mode) => TUPLES.map((t) => [mode, t] as const)))('set %s %j: only the four variables, equal to the frozen values', (mode, t) => {
    const vars = vSlice().sparseVariables!({ inset: setTo(inset(mode, t)) } as never, ctxWith(VIEWPORT_SPEC, defaultState(VIEWPORT_SPEC)));
    expect(sorted(Object.keys(vars))).toEqual(sorted(INSET_VARS));
    expectFrozen(vars, 'viewport', vKey(mode, t), INSET_VARS, `set ${mode} ${t}`);
  });

  it('a constant ignores the theme, the empty override writes nothing, and the moves `set` and `reset` agree with the patches', () => {
    for (const themed of MODES) {
      const vars = vSlice().sparseVariables!({ inset: setTo(inset('manual', [1, 2, 3, 4])) } as never, ctxWith(VIEWPORT_SPEC, vState(inset(themed, [5, 5, 5, 5]))));
      expect(Object.values(vars), `over ${themed}`).toEqual(['1rem', '2rem', '3rem', '4rem']);
    }
    expect(vSlice().sparseVariables!({} as never, ctxWith(VIEWPORT_SPEC, defaultState(VIEWPORT_SPEC)))).toEqual({});
    const v = inset('manual', [2.5, 0.25, 1, 0]);
    expect(g.compile([g.moves.set('inset', v as never)])).toEqual({ inset: setTo(v) });
    expect(g.compile([g.moves.set('inset', v as never), g.moves.reset('inset')])).toEqual({});
  });

  it('a `set` of an invalid value is normalized: junk insets are 0 (or the bound), an unknown mode is auto', () => {
    expect(g.compile([g.moves.set('inset', { mode: 'manual', top: -3, right: NaN } as never)])).toEqual({ inset: setTo(inset('manual')) });
    expect(g.compile([g.moves.set('inset', { mode: 'manual', top: INSET.max + 9 } as never)])).toEqual({ inset: setTo(inset('manual', [INSET.max, 0, 0, 0])) });
    expect(g.compile([g.moves.set('inset', { mode: 'bogus', top: 2 } as never)])).toEqual({ inset: setTo(inset('auto')) });
  });
});

describe('viewport: a fiberwise patch acts on its own fiber (M15)', () => {
  const apply = (from: unknown, fibers: Record<string, Record<string, unknown>>) => (vSlice().applyPatch!(vState(from) as never, fiberPatch(fibers)) as Record<string, unknown>).inset;

  it('a constant on one inset of `manual` changes that inset of a manual state and nothing else, and clamps', () => {
    expect(apply(inset('manual'), { manual: { top: setTo(2.5) } })).toEqual(inset('manual', [2.5, 0, 0, 0]));
    expect(apply(inset('manual', [1, 1, 1, 1]), { manual: { left: setTo(0.5) } })).toEqual(inset('manual', [1, 1, 1, 0.5]));
    expect(apply(inset('manual'), { manual: { bottom: setTo(INSET.max + 5) } })).toEqual(inset('manual', [0, 0, INSET.max, 0]));
  });

  it('it never leaks to another fiber and never changes the tag: the same patch is the identity on an auto and on a none state', () => {
    expect(apply(inset('auto', [1, 1, 1, 1]), { manual: { top: setTo(2.5) } })).toEqual(inset('auto', [1, 1, 1, 1]));
    expect(apply(inset('none'), { manual: { top: setTo(2.5) } })).toEqual(inset('none'));
    expect(apply(inset('auto', [1, 1, 1, 1]), { auto: { top: setTo(2.5) } })).toEqual(inset('auto', [2.5, 1, 1, 1]));
    expect(apply(inset('manual', [1, 1, 1, 1]), { auto: { top: setTo(2.5) } })).toEqual(inset('manual', [1, 1, 1, 1]));
  });

  it('the sparse variables of a fiberwise patch are the four variables resolved against the state the context carries', () => {
    const vars = vSlice().sparseVariables!(fiberPatch({ manual: { top: setTo(2.5) } }), ctxWith(VIEWPORT_SPEC, vState(inset('manual', [1, 2, 3, 4]))));
    expect(Object.values(vars)).toEqual(['2.5rem', '2rem', '3rem', '4rem']);
  });
});

// ------------------------------------------------------------------------------------------------ livingColor: the loop sum
const lSlice = () => sliceOf('livingColor');
const lGroup = () => groupLike(LIVING_SPEC, 'loop');
const loop = (enabled: string, duration = 6): Record<string, unknown> => (enabled === 'off' ? { enabled } : { enabled, duration });
const lState = (value: unknown) => stateWith(LIVING_SPEC, 'loop', value);
const lPatch = (fibers: Record<string, Record<string, unknown>>) => lSlice().normalizePatch!({ loop: { kind: 'fiber', fibers } } as never) as never;

describe('livingColor: the loop is a sum over `on | off`', () => {
  it('is a sumGroup: tag `enabled`, the two cases in order, a patch algebra of its own, default on at 6 seconds', () => {
    expect(lGroup().tag).toBe('enabled');
    expect(lGroup().cases!.map((c) => c.tag)).toEqual(['on', 'off']);
    expect(lGroup().patches).toBeDefined();
    expect(lGroup().defaultValue).toEqual(loop('on', 6));
    expect(sorted([...lGroup().vars])).toEqual(sorted(LIVING_VARS));
  });

  it.each([...DURATION_GRID.map((d) => ['on', d] as const), ['off', 6] as const, ['off', 8] as const])('%s %s emits exactly the two variables, equal to the frozen values (M12, M13)', (enabled, d) => {
    const e = emitOf(LIVING_SPEC, lState(loop(enabled, d)));
    expect(sorted(Object.keys(e))).toEqual(sorted(LIVING_VARS));
    expectFrozen(e, 'livingColor', livingKey(enabled, d), LIVING_VARS, `${enabled} ${d}`);
  });

  it('off is 0s and linear whatever the duration; on is a multiple of the slow tier and the theme easing (M12, M13)', () => {
    expect(emitOf(LIVING_SPEC, lState({ enabled: 'off', duration: 20 }))).toEqual({ '--ai-living-color-duration': '0s', '--ai-living-color-easing': 'linear' });
    for (const d of DURATION_GRID) {
      const e = emitOf(LIVING_SPEC, lState(loop('on', d)));
      const term = /^calc\(var\(--ai-duration-slow\) \* (\d+(?:\.\d+)?)\)$/.exec(e['--ai-living-color-duration']);
      expect(term, e['--ai-living-color-duration']).not.toBeNull();
      // the factor is rounded to three decimals, so the product is within half a millisecond at the default slow tier (380 ms)
      expect(Math.abs(Number(term![1]) * 380 - d * 1000), `${d}`).toBeLessThan(0.5);
      expect(Number(term![1]), `${d} is rounded to three decimals`).toBe(Math.round(Number(term![1]) * 1000) / 1000);
      expect(e['--ai-living-color-easing']).toBe('var(--ai-easing)');
    }
  });

  it('normalize is per fiber: off has no duration, on always has one, an extra key is dropped, a bad duration is the default and one beyond a bound is the bound (M9)', () => {
    expect(lGroup().normalize({ enabled: 'off', duration: 8, extra: 1 })).toEqual({ enabled: 'off' });
    expect(lGroup().normalize({ enabled: 'on' })).toEqual(loop('on', DURATION.def));
    expect(lGroup().normalize({ enabled: 'on', duration: 8, extra: 1 })).toEqual(loop('on', 8));
    for (const [bad, want] of [[DURATION.min - 1, DURATION.min], [0, DURATION.min], [-5, DURATION.min], [DURATION.max + 1, DURATION.max], [NaN, DURATION.def], [Infinity, DURATION.def], ['8', DURATION.def], [null, DURATION.def], [undefined, DURATION.def]] as const) {
      expect(lGroup().normalize({ enabled: 'on', duration: bad }), String(bad)).toEqual(loop('on', want));
    }
    for (const x of [DURATION.min, DURATION.max, 6, 7.5]) expect(lGroup().normalize({ enabled: 'on', duration: x })).toEqual(loop('on', x));
  });

  it('an unknown tag, a flat state, junk and a non-record are the default value, whole (M10)', () => {
    for (const bad of [{ enabled: 'maybe', duration: 9 }, { enabled: true, duration: 9 }, { enabled: undefined, duration: 9 }, { duration: 9 }, {}, null, undefined, 'on', 7, [], [{ enabled: 'off' }]]) {
      expect(lGroup().normalize(bad), JSON.stringify(bad)).toEqual(loop('on', 6));
    }
  });

  it('the strict schema is a union of the two cases: on with a duration in range, off with nothing (M11)', () => {
    const schema = lGroup().schema(z);
    for (const d of [DURATION.min, 6, DURATION.max]) expect(schema.safeParse(loop('on', d)).success, String(d)).toBe(true);
    expect(schema.safeParse({ enabled: 'off' }).success).toBe(true);
    for (const bad of [
      { enabled: 'on' }, { enabled: 'on', duration: DURATION.min - 0.5 }, { enabled: 'on', duration: DURATION.max + 1 }, { enabled: 'on', duration: NaN }, { enabled: 'on', duration: '6' },
      { enabled: 'on', duration: 6, extra: 1 }, { enabled: 'off', duration: 6 }, { enabled: 'maybe' }, { enabled: true }, { duration: 6 }, {}, 'on', null,
    ]) expect(schema.safeParse(bad).success, JSON.stringify(bad)).toBe(false);
  });

  it('the duration is no chain: nothing can be shifted, and a bare shift is not defined on a sum (M14)', () => {
    expect(lGroup().patches!.chainFields).toEqual([]);
    expect(lGroup().chain).toBeUndefined();
    expect(() => groupedOf(LIVING_SPEC).apply(groupedOf(LIVING_SPEC).defaultState as never, { loop: shift(1) } as never)).toThrow();
    expect(lSlice().patchSchema!(z).safeParse({ loop: shift(1) }).success).toBe(false);
    expect(lSlice().patchSchema!(z).safeParse({ loop: { kind: 'fiber', fibers: { on: { duration: shift(1) } } } }).success, 'a fiberwise shift of the duration').toBe(false);
  });
});

describe('livingColor: a constant override (set) writes the two variables', () => {
  const g = groupedOf(LIVING_SPEC);

  it.each([...DURATION_GRID.map((d) => ['on', d] as const), ['off', 6] as const])('set %s %s: only the two variables, equal to the frozen values', (enabled, d) => {
    const vars = lSlice().sparseVariables!({ loop: setTo(loop(enabled, d)) } as never, ctxWith(LIVING_SPEC, defaultState(LIVING_SPEC)));
    expect(sorted(Object.keys(vars))).toEqual(sorted(LIVING_VARS));
    expectFrozen(vars, 'livingColor', livingKey(enabled, d), LIVING_VARS, `set ${enabled} ${d}`);
  });

  it('a constant ignores the theme, the empty override writes nothing, and the moves `set` and `reset` agree with the patches', () => {
    for (const themed of [loop('on', 2), loop('off')]) {
      const vars = lSlice().sparseVariables!({ loop: setTo(loop('on', 12)) } as never, ctxWith(LIVING_SPEC, lState(themed)));
      expectFrozen(vars, 'livingColor', livingKey('on', 12), LIVING_VARS, 'over a theme');
    }
    expect(lSlice().sparseVariables!({} as never, ctxWith(LIVING_SPEC, defaultState(LIVING_SPEC)))).toEqual({});
    expect(g.compile([g.moves.set('loop', loop('on', 8) as never)])).toEqual({ loop: setTo(loop('on', 8)) });
    expect(g.compile([g.moves.set('loop', loop('on', 8) as never), g.moves.reset('loop')])).toEqual({});
  });

  it('a `set` of an invalid value is normalized: a duration beyond a bound is the bound, an unknown switch is the default', () => {
    expect(g.compile([g.moves.set('loop', { enabled: 'on', duration: DURATION.max + 9 } as never)])).toEqual({ loop: setTo(loop('on', DURATION.max)) });
    expect(g.compile([g.moves.set('loop', { enabled: 'maybe', duration: 9 } as never)])).toEqual({ loop: setTo(loop('on', 6)) });
  });

  it('a fiberwise constant on the duration acts on the `on` fiber only, clamps, and never changes the tag (M15)', () => {
    const apply = (from: unknown, fibers: Record<string, Record<string, unknown>>) => (lSlice().applyPatch!(lState(from) as never, lPatch(fibers)) as Record<string, unknown>).loop;
    expect(apply(loop('on', 6), { on: { duration: setTo(12) } })).toEqual(loop('on', 12));
    expect(apply(loop('on', 6), { on: { duration: setTo(DURATION.max + 5) } })).toEqual(loop('on', DURATION.max));
    expect(apply(loop('off'), { on: { duration: setTo(12) } })).toEqual(loop('off'));
    const vars = lSlice().sparseVariables!(lPatch({ on: { duration: setTo(12) } }), ctxWith(LIVING_SPEC, lState(loop('on', 6))));
    expectFrozen(vars, 'livingColor', livingKey('on', 12), LIVING_VARS, 'fiberwise 12');
    expect(sorted(Object.keys(vars))).toEqual(sorted(LIVING_VARS));
  });
});

// ------------------------------------------------------------------------------------------------ independence
describe('the groups of typography are independent (M18)', () => {
  it('a patch of one group writes that group\'s variables and no sibling\'s, whatever the others hold', () => {
    const ctx = ctxWith(TYPOGRAPHY_SPEC, { ...defaultState(TYPOGRAPHY_SPEC), fontFamily: { family: 'serif' }, masterFontSize: { value: 20 } });
    for (const row of CHOICE_ROWS) {
      expect(sorted(Object.keys(typoSlice().sparseVariables!({ [row.group]: setTo(choiceValue(row, otherOption(row))) } as never, ctx)))).toEqual(sorted(row.variables));
    }
    for (const row of NUM_ROWS) {
      expect(sorted(Object.keys(typoSlice().sparseVariables!({ [row.group]: setTo({ value: row.grid[0] }) } as never, ctx)))).toEqual(sorted(row.variables));
    }
  });
});

// ------------------------------------------------------------------------------------------------ flat keys rejected
interface FlatRow { spec: SliceSpec9a; flat: unknown[]; group: string; value: unknown; bareState: unknown }
const FLAT_ROWS: FlatRow[] = [
  {
    spec: TYPOGRAPHY_SPEC, group: 'masterFontSize', value: setTo({ value: 20 }), bareState: { value: 20 },
    flat: [{ fontFamily: 'serif' }, { monoFamily: 'fira' }, { masterFontSize: 20 }, { baseLineHeight: 1.8 }, { fontFamily: 'serif', masterFontSize: 20, baseLineHeight: 1.8, monoFamily: 'courier' }],
  },
  {
    spec: VIEWPORT_SPEC, group: 'inset', value: setTo(inset('manual', [2, 0, 0, 0])), bareState: inset('manual', [2, 0, 0, 0]),
    flat: [{ mode: 'manual' }, { mode: 'manual', top: 2 }, { top: 2 }, { left: 1 }, { mode: 'none', top: 0, right: 0, bottom: 0, left: 0 }],
  },
  {
    spec: LIVING_SPEC, group: 'loop', value: setTo(loop('off')), bareState: loop('off'),
    flat: [{ enabled: 'off' }, { duration: 8 }, { enabled: 'on', duration: 8 }],
  },
];

describe.each(FLAT_ROWS)('$spec.id: flat keys are rejected (M16)', ({ spec, flat, group, value, bareState }) => {
  const slice = () => sliceOf(spec.id);
  const snap = (x: unknown) => ({ schemaVersion: 1, sliceStates: { [spec.id]: x } });

  it('the strict patch schema accepts a constant patch of a group and rejects every old flat key, a bare state in place of a patch, and a stranger key', () => {
    const schema = slice().patchSchema!(z);
    expect(schema.safeParse({ [group]: value }).success).toBe(true);
    for (const f of flat) expect(schema.safeParse(f).success, JSON.stringify(f)).toBe(false);
    expect(schema.safeParse({ [group]: bareState }).success, 'a bare state in place of a patch').toBe(false);
    expect(schema.safeParse({ nonsense: value }).success).toBe(false);
  });

  it('a saved theme with the flat keys is rejected, one with the group patch is accepted', () => {
    for (const f of flat) expect(isThemeSnapshotLike(snap(f)), JSON.stringify(f)).toBe(false);
    expect(isThemeSnapshotLike(snap({ [group]: value }))).toBe(true);
    expect(isThemeSnapshotLike(snap({ [group]: bareState }))).toBe(false);
  });

  it('the flat keys write nothing: normalizePatch drops them, the sparse variables are empty', () => {
    for (const f of flat) {
      expect(slice().normalizePatch!(f as never), JSON.stringify(f)).toEqual({});
      expect(slice().sparseVariables!(f as never, ctxWith(spec, defaultState(spec))), JSON.stringify(f)).toEqual({});
    }
  });
});

// ------------------------------------------------------------------------------------------------ the provider writes the root
describe('the theme provider writes the variables at the root (M21)', () => {
  const wrapper = ({ children }: { children: ReactNode }) => <ThemeProvider>{children}</ThemeProvider>;
  const expectRoot = (id: string, key: string, names: readonly string[], label: string) => {
    for (const v of names) expectValue(rootVar(v), frozenVars(id, key)[v], `${label} ${v}`);
  };

  it('typography: an initial patch, the default, a runtime patch, a flat state not honoured', () => {
    render(<ThemeProvider initialSliceStates={{ typography: { fontFamily: setTo({ family: 'serif' }), masterFontSize: setTo({ value: 20 }), baseLineHeight: setTo({ value: 1.8 }) } } as never}><div>x</div></ThemeProvider>);
    expectRoot('typography', 'master:20', MASTER_VARS, 'initial master');
    expectRoot('typography', 'fam:serif:system', ['--ai-font-sans'], 'initial font');
    expectRoot('typography', 'lh:1.8', ['--ai-line-height'], 'initial line height');
    cleanup();
    document.documentElement.removeAttribute('style');
    const { result } = renderHook(() => useTheme(), { wrapper });
    expectRoot('typography', DEFAULT_KEY.typography, TYPOGRAPHY_SPEC.variables, 'default');
    act(() => result.current.setSliceState('typography' as never, { masterFontSize: setTo({ value: 24 }), monoFamily: setTo({ family: 'fira' }) } as never));
    expectRoot('typography', 'master:24', MASTER_VARS, 'patched master');
    expectRoot('typography', 'fam:system:fira', ['--ai-font-mono'], 'patched mono');
    act(() => result.current.setSliceState('typography' as never, { masterFontSize: 12, fontFamily: 'monospace' } as never));
    expectRoot('typography', 'master:24', MASTER_VARS, 'a flat patch changes nothing');
    expectRoot('typography', DEFAULT_KEY.typography, ['--ai-font-sans'], 'a flat font changes nothing');
  });

  it('viewport: an initial patch, the default, a runtime patch, a flat state not honoured', () => {
    const t: Tuple = [2.5, 0.25, 1, 0];
    render(<ThemeProvider initialSliceStates={{ viewport: { inset: setTo(inset('manual', t)) } } as never}><div>x</div></ThemeProvider>);
    expectRoot('viewport', vKey('manual', t), INSET_VARS, 'initial');
    cleanup();
    document.documentElement.removeAttribute('style');
    const { result } = renderHook(() => useTheme(), { wrapper });
    expectRoot('viewport', DEFAULT_KEY.viewport, INSET_VARS, 'default');
    act(() => result.current.setSliceState('viewport' as never, { inset: setTo(inset('none')) } as never));
    expectRoot('viewport', vKey('none', [0, 0, 0, 0]), INSET_VARS, 'patched none');
    act(() => result.current.setSliceState('viewport' as never, { mode: 'manual', top: 3 } as never));
    expectRoot('viewport', vKey('none', [0, 0, 0, 0]), INSET_VARS, 'a flat patch changes nothing');
  });

  it('livingColor: an initial patch, the default, a runtime patch, a flat state not honoured', () => {
    render(<ThemeProvider initialSliceStates={{ livingColor: { loop: setTo(loop('on', 12)) } } as never}><div>x</div></ThemeProvider>);
    expectRoot('livingColor', livingKey('on', 12), LIVING_VARS, 'initial');
    cleanup();
    document.documentElement.removeAttribute('style');
    const { result } = renderHook(() => useTheme(), { wrapper });
    expectRoot('livingColor', DEFAULT_KEY.livingColor, LIVING_VARS, 'default');
    act(() => result.current.setSliceState('livingColor' as never, { loop: setTo(loop('off')) } as never));
    expectRoot('livingColor', livingKey('off', 6), LIVING_VARS, 'patched off');
    act(() => result.current.setSliceState('livingColor' as never, { enabled: 'on', duration: 8 } as never));
    expectRoot('livingColor', livingKey('off', 6), LIVING_VARS, 'a flat patch changes nothing');
  });
});

// ------------------------------------------------------------------------------------------------ densityShift
describe('none of the three moves under densityShift: no spacing site, no chain (M20)', () => {
  it('densityShift names none of them, at any amount', () => {
    for (const by of [-9, -2, -1, 0, 1, 2, 9]) {
      const d = densityShift(by) as Record<string, unknown>;
      for (const s of SLICES9A) expect(d[s.id], `${s.id} by ${by}`).toBeUndefined();
    }
  });

  it('applyDensityShift on a live theme leaves the three slices at their defaults and their variables at :root unchanged', () => {
    const wrapper = ({ children }: { children: ReactNode }) => <ThemeProvider>{children}</ThemeProvider>;
    const { result } = renderHook(() => useTheme(), { wrapper });
    const states = () => result.current.sliceStates as unknown as Record<string, Record<string, unknown>>;
    for (const by of [1, -9, 9]) {
      act(() => applyDensityShift(result.current.setSliceState as never, by));
      for (const s of SLICES9A) expect(states()[s.id], `${s.id} by ${by}`).toEqual(DEFAULTS[s.id]);
    }
    for (const s of SLICES9A) for (const v of s.variables) expectValue(rootVar(v), frozenVars(s.id, DEFAULT_KEY[s.id])[v], `${s.id} root ${v}`);
  });
});

// ------------------------------------------------------------------------------------------------ the demo
describe('the demo reads the grouped master (M22)', () => {
  it('demo/App.tsx reads the master font size as the group\'s `value`, never as a number of the state', () => {
    const app = readRaw('demo/App.tsx');
    expect(app).toMatch(/typographyState\.masterFontSize\.value/);
    expect(app).not.toMatch(/typographyState\.masterFontSize(?!\.value)/);
  });

  it('the demo writes no flat typography, viewport or livingColor override', () => {
    const app = readRaw('demo/App.tsx');
    expect(app).not.toMatch(/overrides=\{\{[^}]*\b(masterFontSize|baseLineHeight|monoFamily)\b/);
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
/** Opens every Select of a slice's editor control, clicks each option, and records which leaves each Select changes. */
function probeSelects(id: string, initial?: Rec) {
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
/** Presses ArrowRight on the named slider of a control and returns the one call it made. */
function stepSlider(id: string, name: string, initial?: Rec): Call {
  const log: Call[] = [];
  render(<Host id={id} log={log} initial={initial} />);
  const slider = screen.getByRole('slider', { name });
  act(() => { slider.focus(); });
  fireEvent.keyDown(slider, { key: 'ArrowRight' });
  expect(log.length, `${name}: one change`).toBe(1);
  return log[0];
}
const sortedValues = (set: Set<unknown>): unknown[] => [...set].filter((v) => v !== undefined).sort();

describe('Theme Editor: the three controls write grouped patches (M19)', () => {
  it('Typography: one Select per family, each changing only its own leaf, over the presets of the flat control', () => {
    const { result } = probeSelects('typography');
    expect(result.map((r) => r.keys.join('|')).sort()).toEqual(['fontFamily.family', 'monoFamily.family']);
    expect(sortedValues(result.find((r) => r.keys[0] === 'fontFamily.family')!.values)).toEqual([...FONT_FAMILIES].sort());
    expect(sortedValues(result.find((r) => r.keys[0] === 'monoFamily.family')!.values)).toEqual([...MONO_FAMILIES].sort());
  });

  it('Typography: the master slider changes only `masterFontSize.value` by one step, the line height slider only `baseLineHeight.value`, each landing as the frozen or computed emission', () => {
    const m = stepSlider('typography', 'Master Font Size');
    expect(changedLeaves(m.prev, m.next)).toEqual(['masterFontSize.value']);
    const master = leafAt(m.next, 'masterFontSize.value') as number;
    expect(master).toBe(17);
    const e = sliceOf('typography').getCSSVariables(m.next as never) as Record<string, string>;
    expect(e['--ai-font-size-base']).toBe(`${master}px`);
    for (const [name, value] of Object.entries(fontSizeVariables(master))) expect(e[name], name).toBe(value);
    cleanup();
    const l = stepSlider('typography', 'Line Height');
    expect(changedLeaves(l.prev, l.next)).toEqual(['baseLineHeight.value']);
    const lh = leafAt(l.next, 'baseLineHeight.value') as number;
    expect(lh).toBeCloseTo(1.6, 9);
    expect((sliceOf('typography').getCSSVariables(l.next as never) as Record<string, string>)['--ai-line-height']).toBe(String(lh));
  });

  it('Viewport: one Select for the mode (auto, manual, none); each inset slider changes only its own inset by a quarter rem and lands as the frozen emission', () => {
    const { result } = probeSelects('viewport');
    expect(result).toHaveLength(1);
    expect(result[0].keys).toContain('inset.mode');
    expect(sortedValues(new Set([...result[0].values].filter((v) => typeof v === 'string')))).toEqual([...MODES].sort());
    for (const side of SIDES) {
      cleanup();
      const c = stepSlider('viewport', `Viewport ${side} inset`);
      expect(changedLeaves(c.prev, c.next), side).toEqual([`inset.${side}`]);
      expect(leafAt(c.next, `inset.${side}`), side).toBe(0.25);
      const e = sliceOf('viewport').getCSSVariables(c.next as never) as Record<string, string>;
      // the state with that one side at a quarter rem is in the baseline
      const tuple = SIDES.map((x) => (x === side ? 0.25 : 0)) as unknown as Tuple;
      expectFrozen(e, 'viewport', vKey('auto', tuple), INSET_VARS, `${side} emission`);
    }
  });

  it('Viewport: a switch between auto and manual keeps the four insets, as the flat control did (M19)', () => {
    const t: Tuple = [2.5, 0.25, 1, 0.75];
    const log: Call[] = [];
    render(<Host id="viewport" log={log} initial={{ inset: inset('auto', t) }} />);
    fireEvent.click(screen.getByRole('combobox'));
    const manual = within(screen.getByRole('listbox')).getAllByRole('option').find((o) => /Manual/.test(o.textContent ?? ''))!;
    fireEvent.click(manual);
    expect(leafAt(log[log.length - 1].next, 'inset')).toEqual(inset('manual', t));
    fireEvent.click(screen.getByRole('combobox'));
    const auto = within(screen.getByRole('listbox')).getAllByRole('option').find((o) => /Auto/.test(o.textContent ?? ''))!;
    fireEvent.click(auto);
    expect(leafAt(log[log.length - 1].next, 'inset')).toEqual(inset('auto', t));
  });

  it('LivingColor: one Select for the switch (on, off) changing only `loop.enabled`; the duration slider changes only `loop.duration` by a second and lands as the frozen emission', () => {
    const { result } = probeSelects('livingColor');
    expect(result).toHaveLength(1);
    expect(result[0].keys).toContain('loop.enabled');
    expect(sortedValues(new Set([...result[0].values].filter((v) => typeof v === 'string')))).toEqual(['off', 'on']);
    cleanup();
    const c = stepSlider('livingColor', 'Breathe Duration');
    expect(changedLeaves(c.prev, c.next)).toEqual(['loop.duration']);
    expect(leafAt(c.next, 'loop.duration')).toBe(7);
    expectFrozen(sliceOf('livingColor').getCSSVariables(c.next as never) as Record<string, string>, 'livingColor', livingKey('on', 7), LIVING_VARS, 'editor 7');
  });

  it('every Select change lands as the frozen emission of the chosen state', () => {
    for (const c of probeSelects('typography').log) {
      const s = c.next as { fontFamily: { family: string }; monoFamily: { family: string } };
      const e = sliceOf('typography').getCSSVariables(c.next as never) as Record<string, string>;
      expectValue(e['--ai-font-sans'], frozenVars('typography', `fam:${s.fontFamily.family}:system`)['--ai-font-sans'], 'font');
      expectValue(e['--ai-font-mono'], frozenVars('typography', `fam:system:${s.monoFamily.family}`)['--ai-font-mono'], 'mono');
    }
  });
});
