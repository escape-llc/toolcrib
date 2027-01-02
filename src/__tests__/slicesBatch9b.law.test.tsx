/**
 * #1308 step 7, batch 9b (padding, margin, radius, shadow): the four parameter-driven slices become grouped, and the GROUP is the source.
 *
 * Contract (#1308 step 7 comment, "Contract for every batch", items 1-3, and the batch 9b brief). Oracle for every expected value:
 * `fixtures/slicesPre1308s7j.json`, the emission of the four hand-written families at ce5ab0f (the group `tierGroup` was built FROM
 * the getter; shadow had no group), the arbiter's goal ("the group is the source and the getters become derived; no `as never`; no
 * hand-written `getCSSVariables` / `fieldVars` for these four") and `rootTokensPre1262.json` (untouched, covers padding, margin and
 * radius through the whole theme). The tier (viewport) semantics are the existing `tierGroup` rules (`factors.ts`, `responsive.ts`):
 * a section is a base mode plus the tiers that differ from the tier below; the mode in force at a viewport point is the widest
 * configured tier at or below it.
 *
 * SPECIFIED SHAPE (the test author's API choices, listed in `testUtils/slicesBatch9b.ts`):
 *  - each family is ONE group named `mode` in a slice of its own id: state `{ mode }`. Padding, margin and radius hold a section over
 *    the viewport (`{ base, sm?, md?, lg?, xl? }`, normal form), default `{ mode: { base: 'md' } }`; shadow holds a bare depth step
 *    (`none | sm | md | lg`), default `{ mode: 'md' }`.
 *  - exports: `paddingGroup`, `marginGroup`, `radiusGroup` STAY and ARE the slices' `mode` groups; `shadowModeGroup` is new;
 *    `<id>Grouped` (`paddingGrouped`, ...) is the `defineGroupedSlice` result; `<Name>ThemeSlice` STAYS an object literal with the
 *    literal id and name (`{ ...grouped.theme, id, name }`, the docs generator reads it statically; same form as batch 9a);
 *    `get<Name>Variables(mode?)`, `resolve<Name>` and `resolveLgPaddingSides` STAY with their signatures and DERIVE from the group
 *    (`getXVariables(m)` is the group's emission of the normalized mode).
 *
 * DOES THE FAMILY JOIN `sliceStates`? NO, it stays parameter-driven. Reasons: (1) the live value is a theme PARAMETER (`paddingMode`,
 * `marginMode`, `cornerRadiusMode`, `shadowMode`) held in saved themes, URLs, `initialParameters`, the `setXMode` setters, the
 * Theme Editor and the server CSS; moving it into `sliceStates` would change every persisted theme and every consumer's provider
 * props with no change of output (the contract says the output is byte-identical), (2) it is not a per-component override: no
 * component takes an `overrides` patch of it, and a patch algebra (`shift`, instance scope) has no use for a family that every
 * component reads through `var(--ai-padding-*)`, (3) `PARAMETER_DRIVEN_SLICE_IDS` and the registry-wide snapshot laws
 * (`themeSnapshot.schema`, built from the provider's `sliceStates`) then stay as they are. What changes is how the slice is made
 * (a grouped slice over one group) and in which direction the dependency runs (group first, getter derived).
 *  - the registry still holds the four, first and in the same order, so `computeAllVariables` still writes their variables;
 *    `themeVariables` hands the registry `{ mode: <the parameter> }`; the group normalizes a bare mode string, so passing the
 *    parameter as it is works;
 *  - the registered slice carries a strict patch schema, so a saved `sliceStates.padding: 'xl'` (the old flat form) is now rejected
 *    by `isThemeSnapshotLike`, as ruled for the other slices (contract item 3); the provider still ignores `sliceStates` of these
 *    four (`initialSliceStatesFor` skips them), so a grouped patch there is accepted and has no effect. Saved PARAMETERS are unchanged.
 *
 * LITERAL FORM (docs generator and registry): all four keep `export const <Name>ThemeSlice = { ...<id>Grouped.theme, id: '<id>',
 * name: '<display name>' }` with a literal id and name, like batch 9a. Tested below by a scan.
 *
 * CALL SITES the implementer must move (the tests that built a bare mode state are updated in this commit, the source is not):
 *  - `theme/padding.ts`, `margin.ts`, `radius.ts`, `shadow.ts`: the group becomes the source (`tierGroup` is built from a typed
 *    per-mode render, not from the getter, so `as never` goes), `get<Name>Variables` derive from it, the `*ThemeSlice` literal and
 *    its hand-written `getCSSVariables` go in favour of `{ ...grouped.theme, id, name }`; `resolveX` and `resolveLgPaddingSides`
 *    keep their signatures.
 *  - `theme/themeVariables.ts:101-103`: `computeAllVariables({ padding, margin, radius, shadow: parameters.shadowMode, ...sliceStates })`
 *    passes bare modes today; it passes `{ mode: ... }` per slice. `themeVariables.ts:76-78` (`groupBlocks(paddingGroup, ...)`) and
 *    `themeMediaBlocks` stay (the registered slice also has `mediaBlocks`, but `sliceStates` holds none of the four, so the
 *    registry loop at `themeVariables.ts:82-86` never reaches them: no `@media` block is written twice; the baseline's exact
 *    block list pins it).
 *  - `theme/harmonies.ts:557-559`: `paletteToCSSVariables` calls the three derived getters (unchanged call, tested below).
 *  - `theme/registerThemeSlices.ts:2-5,89-92`: the four literals stay registered; `theme/defaultParameters.ts`, `themeContext.tsx`
 *    (`setPaddingMode`, ...), `serverThemeCSS.ts`, `themePersistence.ts`, `ThemeEditor.tsx`, `insetPart.ts`, `insetFirstPaint.ts`
 *    keep the parameters.
 *  - components reading `resolvePadding`, `resolveMargin`, `resolveRadius`, `resolveShadow`, `resolveLgPaddingSides`: `Alert`,
 *    `AppShell`, `Card`, `Fieldset`, `Form/FormComponents`, `Layout/Block`, `Content`, `Grid`, `Stack`, `Toolbar`,
 *    `theme/controlSize.ts` (signatures unchanged; nothing to move).
 *  - `src/index.ts` and `ai-docs/component-manifest.json` are generated (`slices.padding|margin|radius|shadow`). `demo/`,
 *    `e2e/`, `cli/` and `mcp/` name none of the old getters, the four `*ThemeSlice` literals or the four groups (searched: only the
 *    parameter names and the `setXMode` setters, which do not change).
 *  - Bundle budgets: `harmonies.ts` imports the three getters, so every consumer's graph holds the family files; build the
 *    slices with `/* @__PURE__ *\/ defineGroupedSlice(...)` and watch `npm run test-bundle-size`.
 *
 * EXISTING TESTS (every behavioural assertion kept):
 *  - re-pointed in this commit: `slice.test` (the registry computed `{ margin: 'xs', padding: 'xl', shadow: 'lg' }`, bare modes; it
 *    now hands the grouped state `{ mode: ... }`); the pinning lists `groupedSlice.law` (CASES and the exact id list),
 *    `fold.slices.law`, `moves.law`, `closedTerm.law` and `groupedSliceArbs` (the four join the grouped slices; their valid values
 *    are `BATCH9B_DOMAINS`; the lists that build a case from the module namespace skip a family that is not grouped yet, the exact
 *    id lists and `closedTerm.law`'s per-id tests fail for it). `testUtils/supportedGroups` is not extended (shadow's support is
 *    tested here).
 *  - untouched and expected to keep passing (they call the derived getters, the `resolveX` helpers or the groups): `padding.test`,
 *    `margin.test`, `radius.test`, `scaleModes.law(.property)`, `scaleModesWiring`, `scaleFallback.*`, `scaleSpread.emission.law`,
 *    `responsive.test`, `responsive.law.property`, `media.law.property`, `media.sheets.law`, `fold.sizing.law.property`,
 *    `testUtils/spacingFields`, `sliceCorruptedState` (a grouped state with a corrupted `mode` degrades to the default),
 *    `unionMirrors.law:107-115` (the derived `ownedVars` key `mode` is a key of the default state), `serverThemeCSS.law`,
 *    `themeSnapshot.schema.law` (built from the provider's `sliceStates`, which has none of the four), `rootTokensPre1262`.
 *  - `scaleLadderScan.law` (Law A scans the exported `*SliceState` types): an exported `PaddingSliceState` would resolve `mode.base`
 *    to the exact Size5 + none ladder and `ShadowSliceState.mode` to Size3 + none, so it needs no register entry; a new rem literal in
 *    these files would (Law B: `theme/radius.ts` keeps exactly one, `999rem`).
 *
 * Laws: the group contract (emit total and exact, normalize an idempotent retraction onto valid values, strict schema agreeing with
 * normalize, emitAt reads the tier at `e.W` and shadow is constant), the section algebra (normal form, widest tier at or below a
 * point), derivation (getter = group emission of the normalized mode), the patch algebra of the slice (set, reset, strict schema),
 * the parameter-driven wiring (provider, server CSS, saved themes), no density move. The baseline test passes before AND after;
 * this file fails until the slices are grouped, except the regression pins noted `pinned in the structure, true today`.
 *
 * DOUBTS (rulings assumed; the arbiter confirms or amends):
 *  D1 the four stay parameter-driven (reasons above); a ruling to join `sliceStates` would change `PARAMETER_DRIVEN_SLICE_IDS`, the
 *     provider and every saved theme, and is not what the brief's "observable contract" asks.
 *  D2 the group name `mode` for all four and the value shapes (a section for the three, a bare step for shadow) are API choices.
 *  D3 `shadowModeGroup` is the shadow group's export name; shadow's group is NOT specified as a chain (it may be a `stepGroup`
 *     or not): no test asserts a shift on shadow, and the baseline asserts it is on no spacing axis (`densityShift`).
 *  D4 the direction scans (group statement does not name the getter, the getter region names the group or the grouped slice) are
 *     source scans, the only way to see a dependency direction; they are written to accept any construction that is not circular.
 *  D5 a saved `sliceStates.padding` of any grouped patch is accepted and ignored (the provider skips it); only the old flat string
 *     is rejected. Ruling wanted if the arbiter prefers rejecting every `sliceStates` entry of these four.
 *  D6 `normalize` of a shadow value that is a section object (`{ base: 'lg' }`) is `md`, not `lg` (a shadow has no tiers).
 *
 * MUTATION RUN AT ce5ab0f (no grouped implementation exists yet, so only the mutants the baseline and the pinned structure can see
 * were planted, against the hand-written code, src reverted after each; this file and the baseline fail 80 tests before any mutation,
 * all in this file, and a caught mutant adds failures): M1 margin md factor 1.75 -> 1.5: +63; M2 `--ai-margin-gap` factor 1.5:
 * +63; M3 shadow ladder accepting `xs` and `xl`: +7; M4 radius full `99rem`: +65; M6 `emitAt` reading the base tier: +28; M13
 * `themeVariables` ignoring `paddingMode`: +15; M14 the radius `@media` blocks dropped: +7; M17 `getShadowVariables` default `lg`:
 * +1; M18 `resolveLgPaddingSides` at factor 1.25: +1. All nine caught. NOT RUN: M5 (a tier equal to the tier below kept in
 * `normalizeTiers`): the edit was refused by the permission classifier and was not retried by another route; the checkGroup laws
 * and "normalize is the section rule" cover it and need the arbiter's own run. M7-M12, M15, M16, M19, M20 need the grouped
 * implementation (the arbiter's run once it exists); the three structural ones (M7, M8, M9) fail today by construction.
 *
 * MUTATION RUN AT 52f4ece (against the grouped implementation, src reverted after each; this file and the baseline pass 379/380
 * unmutated, 1 skipped): M7 the padding group built from the getter (`getPaddingVariables(step) as never`): the file no longer
 * runs (infinite recursion at collection), caught; M8 `fieldVars: {}` on `MarginThemeSlice`: 2 fail; M9 the radius group key `m`
 * for `mode`: 35 fail; M11 `padding` dropped from `PARAMETER_DRIVEN_SLICE_IDS`: 17 fail; M15 shadow schema `z.string()`: 3 fail;
 * M20 `getPaddingVariables` default `lg`: 2 fail. All caught. M5 NOT re-run: the permission classifier refused its edit earlier,
 * and an agent message cannot lift that refusal, so it was not retried by another edit; the arbiter or the owner must plant it.
 * Second run, same head: M10 `normalizeTiers` reading a bare mode string as `md`: 83 fail; M12 `spacingGroups: ['mode']` on the padding
 * slice (a density move): 2 fail; M16 and M19 a patch schema of `z.any()` on radius and on margin: 3 fail each. All caught.
 * No test defect found.
 *
 * MUTATION PROOFS (plausible misreadings, and the test that catches each):
 *  M1  a spacing factor, a step or the unit domain changed in a getter (margin md 1.75 -> 1.5, padding lg 1.5 -> 1.25, radius xl 2
 *      -> 1.5, shadow lg layer) -> the baseline, "the getter for <mode>".
 *  M2  `--ai-margin-gap` not the md margin, or a variable dropped or added -> the baseline "exactly the family's variables", "owns
 *      exactly its variables".
 *  M3  shadow `none` writing a layer, or the off-ladder steps `xs`/`xl` not md -> the baseline (shadow xs and xl, shadow none).
 *  M4  `--ai-radius-full` not the constant `999rem`, or scaled by the mode -> the baseline (radius).
 *  M5  tiers: a tier equal to the tier below kept, a tier of no kind not `md`, a plain string not a section -> "normalize is the
 *      section rule", the checkGroup laws.
 *  M6  `emitAt` reading the base instead of the tier at `e.W`, or the widest tier ABOVE the point -> "emitAt reads the tier".
 *  M7  the getter hand-written again, and the group built from it (`emit: getX as never`) -> "no as never", "the group is the source".
 *  M8  a hand-written `getCSSVariables` or `fieldVars` left in a slice file, or the `*ThemeSlice` literal without a literal id and
 *      name -> "no hand-written getCSSVariables / fieldVars", "keeps the ThemeSlice literal".
 *  M9  the slice state not `{ mode }`, the `mode` group not the exported group, or a second group in the slice -> "construction".
 *  M10 the registered slice not normalizing a bare mode string (`{ mode: 'xl' }` read as the default) -> "a bare mode string".
 *  M11 a family joined to `sliceStates` (PARAMETER_DRIVEN ids changed, the provider holding a `padding` state) -> "stays
 *      parameter-driven".
 *  M12 a family on the spacing axis (a chain with axis `spacing`, so `densityShift` names it) -> the baseline "density".
 *  M13 `themeVariables` handing the registry the wrong shape (the family back to its default whatever the parameter) -> the baseline's
 *      theme paths and "the provider writes the root".
 *  M14 the `@media` blocks written twice (registry slice plus the explicit group) or not at all -> the baseline's exact block list.
 *  M15 a schema looser than `normalize` (a bare string, a non-normal tier, an extra key accepted) -> "the strict schema", checkGroup.
 *  M16 a shift accepted on a tiered family (a chain on the section) -> "no shift on a section".
 *  M17 `shadowMode` undefined not md in the theme -> the baseline `themeUndefined`.
 *  M18 `resolveLgPaddingSides` drifting from the lg padding variable -> "resolveLgPaddingSides".
 *  M19 the old flat saved state accepted by the snapshot schema -> "a saved flat state is rejected".
 *  M20 the derived getter with a default other than md, or not normalizing a mode of no kind -> the baseline (`getter()`, bad modes).
 */
import { describe, it, expect, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import * as fc from 'fast-check';
import { render, renderHook, act, cleanup } from '@testing-library/react';
import type { ReactNode } from 'react';
import { z } from 'zod';
import baseline from './fixtures/slicesPre1308s7j.json';
import { ThemeProvider, useTheme } from '../theme/themeContext';
import { setTo, shift } from '../theme/patchAlgebra';
import { isThemeSnapshotLike } from '../theme/themePersistence';
import { generateHarmonyPalette, paletteToCSSVariables } from '../theme/harmonies';
import { computeServerThemeCSS, defaultParameters, PARAMETER_DRIVEN_SLICE_IDS } from '../theme/serverThemeCSS';
import { initialSliceStatesFor } from '../theme/themeVariables';
import { FACTOR_POINTS } from '../theme/factors';
import { ensureThemeSlicesRegistered } from '../theme/registerThemeSlices';
import { globalThemeSliceRegistry, type ThemeSliceContext } from '../theme/slice';
import { resolveLgPaddingSides } from '../theme/padding';
import type { GroupedSlice, GroupDefs } from '../theme/groupedSlice';
import { checkGroup } from './testUtils/groupLaws';
import { rootVar } from './testUtils/documentStyles';
import { REPO_ROOT } from './testUtils/repoFiles';
import { stripComments } from './testUtils/cssCalc';
import {
  BAD_MODES, FAMILIES, GROUP_NAME, MARGIN_SPEC, PADDING_SPEC, RADIUS_SPEC, SHADOW_SPEC, TIER_CASES, badKey, defaultEmitted, exportOf, getterOf, sliceEmit,
  sliceOf, type FamilySpec,
} from './testUtils/slicesBatch9b';

afterEach(() => {
  cleanup();
  document.documentElement.removeAttribute('style');
});

interface FrozenFamily {
  getter: Record<string, Record<string, string>>;
  tiers?: Record<string, { vars: Record<string, string>; blocks: Array<{ factor: string; point: string; query: string; vars: Record<string, string> }> }>;
}
const FROZEN = (baseline as unknown as { families: Record<string, FrozenFamily> }).families;
const frozenMode = (spec: FamilySpec, mode: string): Record<string, string> => FROZEN[spec.id].getter[mode];
/** `var(--x, fallback)` -> `var(--x)`: names and values, not the fallbacks. */
const canon = (v: string): string => v.replace(/var\((--[\w-]+),[^()]*\)/g, 'var($1)');
const sorted = (xs: readonly string[]): string[] => [...xs].sort();
function expectSame(now: Record<string, unknown>, want: Record<string, string>, label: string): void {
  expect(sorted(Object.keys(now)), label).toEqual(sorted(Object.keys(want)));
  for (const [name, raw] of Object.entries(want)) expect(canon(String(now[name])), `${label} ${name}`).toBe(canon(raw));
}

const SRC = path.join(REPO_ROOT, 'src');
/** The file with comments stripped (a scan sees only executable text). */
const read = (file: string): string => stripComments(fs.readFileSync(path.join(SRC, file), 'utf8'));

interface GroupLike {
  vars: readonly string[]; defaultValue: unknown; chain?: unknown; support: readonly string[];
  emit: (v: unknown) => Record<string, string>;
  emitAt: (v: unknown, e: { W: string; R: string; F: string }) => Record<string, string>;
  normalize: (x: unknown) => unknown;
  schema: (z: unknown) => { safeParse: (x: unknown) => { success: boolean } };
}
const groupOf = (s: FamilySpec): GroupLike => exportOf(s, s.groupExport) as GroupLike;
const groupedOf = (s: FamilySpec): GroupedSlice<GroupDefs> => exportOf(s, s.groupedExport) as GroupedSlice<GroupDefs>;
const defaultValueOf = (s: FamilySpec): unknown => (s.tiered ? { base: 'md' } : 'md');
const DEFAULTS_9B = (s: FamilySpec): Record<string, unknown> => ({ [GROUP_NAME]: defaultValueOf(s) });
const ctx = (): ThemeSliceContext => ({ palette: generateHarmonyPalette(defaultParameters), isDarkMode: false, separation: 'border' }) as unknown as ThemeSliceContext;

// ------------------------------------------------------------------------------------------------ the section algebra (an oracle)
const ORDER = ['sm', 'md', 'lg', 'xl'] as const;
type Section = { base: string } & Partial<Record<(typeof ORDER)[number], string>>;
const coerce = (modes: readonly string[], x: unknown): string => (typeof x === 'string' && modes.includes(x) ? x : 'md');
/** The normal form of a section: a base and the tiers that differ from the tier below, in tier order. */
function normalForm(base: string, tiers: Partial<Record<(typeof ORDER)[number], string>>): Section {
  const out: Section = { base };
  let below = base;
  for (const t of ORDER) {
    const here = tiers[t] ?? below;
    if (here !== below) out[t] = here;
    below = here;
  }
  return out;
}
/** The mode in force at viewport point `w`: the widest configured tier at or below it, else the base. */
function modeAt(section: Section, w: string): string {
  const at = FACTOR_POINTS.W.indexOf(w as never);
  for (let i = at; i >= 1; i--) {
    const m = section[ORDER[i - 1]];
    if (m !== undefined) return m;
  }
  return section.base;
}
/** The test's reading of the families' rule for a value of any kind (the oracle of `normalize`). */
function normalizeOracle(modes: readonly string[], input: unknown): Section {
  if (typeof input === 'string') return { base: coerce(modes, input) };
  const r = typeof input === 'object' && input !== null && !Array.isArray(input) ? (input as Record<string, unknown>) : {};
  const tiers: Partial<Record<(typeof ORDER)[number], string>> = {};
  let below = coerce(modes, r.base);
  for (const t of ORDER) {
    const here = r[t] === undefined ? below : coerce(modes, r[t]);
    tiers[t] = here;
    below = here;
  }
  return normalForm(coerce(modes, r.base), tiers);
}

const sectionArb = (modes: readonly string[]): fc.Arbitrary<Section> =>
  fc.record(
    { base: fc.constantFrom(...modes), sm: fc.constantFrom(...modes), md: fc.constantFrom(...modes), lg: fc.constantFrom(...modes), xl: fc.constantFrom(...modes) },
    { requiredKeys: ['base'] },
  ).map(({ base, ...tiers }) => normalForm(base, tiers));
const cfg = { seed: 20261218, numRuns: 200 } as const;

// ------------------------------------------------------------------------------------------------ construction
describe.each(FAMILIES)('$id: the slice is built by defineGroupedSlice, one group `mode`', (s) => {
  it('exports its grouped slice, one group `mode` that IS the exported family group, and the default state the parameter had', () => {
    const g = groupedOf(s);
    expect(g, `${s.groupedExport} must be exported from ${s.sliceFile}`).toBeDefined();
    expect(g.id).toBe(s.id);
    expect(Object.keys(g.groups)).toEqual([GROUP_NAME]);
    expect(groupOf(s), `${s.groupExport} must be exported from ${s.sliceFile}`).toBeDefined();
    expect(g.groups[GROUP_NAME], 'the slice group is the exported group (one source)').toBe(groupOf(s));
    expect(g.defaultState).toEqual(DEFAULTS_9B(s));
  });

  it('the group owns exactly the family\'s variables, each once, and its default is md', () => {
    const grp = groupOf(s);
    expect(sorted([...grp.vars])).toEqual(sorted(s.variables));
    expect(new Set(grp.vars).size).toBe(grp.vars.length);
    expect(grp.defaultValue).toEqual(defaultValueOf(s));
    expect(Object.keys(grp.emit(defaultValueOf(s)))).toHaveLength(s.variables.length);
  });

  it('the registered ThemeSlice is the grouped one: the literal, sparse variables, moves, a strict patch schema, a derived field map', () => {
    const slice = sliceOf(s.id);
    expect(slice).toBe(exportOf(s, s.themeExport));
    expect(slice.id).toBe(s.id);
    expect(slice.name).toBe(s.displayName);
    expect(slice.category).toBe('Layout Primitives');
    expect(slice.defaultState).toEqual(DEFAULTS_9B(s));
    expect(typeof slice.sparseVariables).toBe('function');
    expect(typeof slice.compileMoves).toBe('function');
    expect(typeof slice.normalizePatch).toBe('function');
    expect(typeof slice.patchSchema).toBe('function');
    expect(Object.keys(slice.ownedVars ?? {})).toEqual([GROUP_NAME]);
    expect(sorted(slice.ownedVars?.[GROUP_NAME] ?? [])).toEqual(sorted(s.variables));
  });

  it('keeps the exported helpers: the derived getter and the resolver are functions', () => {
    expect(typeof getterOf(s)).toBe('function');
    expect(typeof exportOf(s, s.resolveExport)).toBe('function');
  });

  it('the slice file holds no hand-written getCSSVariables, no fieldVars, no `as never`, and keeps the ThemeSlice literal with a literal id and name (M7, M8)', () => {
    const src = read(s.sliceFile);
    expect(src).toMatch(/defineGroupedSlice\s*\(/);
    expect(src).not.toMatch(/\bfieldVars\s*:/);
    expect(src).not.toMatch(/\bgetCSSVariables\s*:\s*(?!\w+\.theme)/);
    expect(src).not.toMatch(/\bas never\b/);
    expect(src).toMatch(new RegExp(`export const ${s.themeExport}\\b`));
    expect(src).toMatch(new RegExp(`id:\\s*'${s.id}'`));
    expect(src).toContain(`name: '${s.displayName}'`);
  });
});

/** The text of the call that starts at the first `(` after `marker`, balanced. */
function callAfter(src: string, marker: string): string {
  const at = src.indexOf(marker);
  if (at < 0) return '';
  const open = src.indexOf('(', at);
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    if (src[i] === '(') depth++;
    else if (src[i] === ')' && --depth === 0) return src.slice(open, i + 1);
  }
  return src.slice(open);
}
/** The text from `marker` to the next top-level `export` (the declaration and the helpers it owns). */
function regionAfter(src: string, marker: string): string {
  const at = src.indexOf(marker);
  if (at < 0) return '';
  const next = src.indexOf('\nexport ', at + marker.length);
  return src.slice(at, next < 0 ? undefined : next);
}

describe.each(FAMILIES)('$id: the group is the source and the getter is derived (M7)', (s) => {
  it('the group is built without the getter: its statement does not name it', () => {
    const src = read(s.sliceFile);
    const statement = callAfter(src, `export const ${s.groupExport}`);
    expect(statement.length, `${s.groupExport} must be declared as \`export const ${s.groupExport} = <builder>(...)\``).toBeGreaterThan(0);
    expect(statement).not.toContain(s.getterExport);
  });

  it('the getter reads the group or the grouped slice', () => {
    const src = read(s.sliceFile);
    const region = regionAfter(src, `export function ${s.getterExport}`) || regionAfter(src, `export const ${s.getterExport}`);
    expect(region.length, `${s.getterExport} must be declared and exported`).toBeGreaterThan(0);
    expect(region.includes(s.groupExport) || region.includes(s.groupedExport), `${s.getterExport} derives from ${s.groupExport} or ${s.groupedExport}`).toBe(true);
  });

  it('getter(mode) is the group emission of the normalized mode, for every mode, every bad mode and none (derived: M20)', () => {
    const grp = groupOf(s);
    const get = getterOf(s);
    for (const mode of [...s.modes, ...BAD_MODES[s.id]]) expect(get(mode), `${String(mode)}`).toEqual(grp.emit(grp.normalize(mode)));
    expect(get(), 'no argument').toEqual(grp.emit(defaultValueOf(s)));
    expectSame(get(), frozenMode(s, 'md'), 'getter() is the frozen md');
  });

  it('the grouped slice and the registered slice emit the same as the getter for every mode', () => {
    const g = groupedOf(s);
    for (const mode of s.modes) {
      const state = { [GROUP_NAME]: s.tiered ? { base: mode } : mode };
      expect(g.emit(state as never), mode).toEqual(getterOf(s)(mode));
      expectSame(sliceEmit(s, s.tiered ? { base: mode } : mode), frozenMode(s, mode), `slice ${mode}`);
    }
  });
});

// ------------------------------------------------------------------------------------------------ the group laws
describe.each(FAMILIES)('$id: the group laws', (s) => {
  const grp = groupOf(s);
  const valid = s.tiered ? sectionArb(s.modes) : fc.constantFrom(...s.modes);
  const extraJunk = s.tiered
    ? fc.oneof(
      fc.constantFrom(...BAD_MODES[s.id], ...s.modes),
      fc.record({ base: fc.oneof(fc.constantFrom(...BAD_MODES[s.id], ...s.modes), fc.string()), sm: fc.constantFrom(...BAD_MODES[s.id], ...s.modes), xl: fc.constantFrom(...s.modes), xxl: fc.constantFrom('lg') }, { requiredKeys: [] }),
    )
    : fc.constantFrom(...BAD_MODES[s.id], { base: 'lg' }, ['md']);
  if (grp) checkGroup(`${s.id}.mode`, grp as never, valid, extraJunk);

  it('the group exists (the laws above ran on it)', () => {
    expect(grp, `${s.groupExport}`).toBeDefined();
  });

  // shadow may or may not be a chain (D3): only the three sections are pinned plain
  it.runIf(s.tiered)('a section is a plain group: no chain, so no shift on it (M16)', () => {
    expect(grp.chain).toBeUndefined();
    const g = groupedOf(s);
    expect(() => g.apply(g.defaultState as never, { [GROUP_NAME]: shift(1) } as never)).toThrow();
    expect(sliceOf(s.id).patchSchema!(z).safeParse({ [GROUP_NAME]: shift(1) }).success).toBe(false);
  });

  it('owns the variables, and every valid mode emits the frozen values of it (M1, M2, M3, M4)', () => {
    for (const mode of s.modes) {
      const value = s.tiered ? { base: mode } : mode;
      const emitted = grp.emit(value);
      expect(sorted(Object.keys(emitted)), mode).toEqual(sorted(s.variables));
      expectSame(emitted, frozenMode(s, mode), `${s.id}.mode=${mode}`);
    }
  });

  it('support: a section over the viewport W for the three spacing families, none for shadow', () => {
    expect([...grp.support]).toEqual(s.tiered ? ['W'] : []);
  });
});

describe.each(FAMILIES.filter((f) => f.tiered))('$id: the section is read by the families\' rule (M5)', (s) => {
  const grp = groupOf(s);

  it('normalize is the section rule: a plain mode string is a base with no tier, off-ladder is md, a tier equal to the one below is dropped, anything else is the default', () => {
    expect(grp.normalize('xl')).toEqual({ base: 'xl' });
    expect(grp.normalize('none')).toEqual({ base: 'none' });
    expect(grp.normalize('spacious')).toEqual({ base: 'md' });
    expect(grp.normalize({ base: 'lg', sm: 'lg', md: 'xs', lg: 'xs' })).toEqual({ base: 'lg', md: 'xs' });
    expect(grp.normalize({ base: 'xs', md: 'spacious' })).toEqual({ base: 'xs', md: 'md' });
    expect(grp.normalize({ base: 'xl', md: 'lg', extra: 1, xxl: 'sm' })).toEqual({ base: 'xl', md: 'lg' });
    expect(grp.normalize({ sm: 'lg' })).toEqual({ base: 'md', sm: 'lg' });
    for (const bad of [null, undefined, 7, true, [], ['xl'], () => 1]) expect(grp.normalize(bad), String(bad)).toEqual({ base: 'md' });
  });

  it('normalize agrees with the independent section oracle for every kind of input', async () => {
    await fc.assert(
      fc.property(
        fc.oneof(
          fc.anything(),
          fc.constantFrom(...BAD_MODES[s.id], ...s.modes),
          fc.record({ base: fc.constantFrom(...BAD_MODES[s.id], ...s.modes), sm: fc.constantFrom(...BAD_MODES[s.id], ...s.modes), md: fc.constantFrom(...s.modes), lg: fc.constantFrom(...s.modes), xl: fc.constantFrom(...BAD_MODES[s.id], ...s.modes) }, { requiredKeys: [] }),
        ),
        (input) => { expect(grp.normalize(input)).toEqual(normalizeOracle(s.modes, input)); },
      ),
      cfg,
    );
  });

  it('the strict schema takes normal-form sections only (M15)', () => {
    const schema = grp.schema(z);
    for (const ok of [{ base: 'md' }, { base: 'none' }, { base: 'xs', md: 'lg' }, { base: 'none', sm: 'sm', lg: 'xl' }, { base: 'xs', sm: 'sm', md: 'md', lg: 'lg', xl: 'xl' }]) {
      expect(schema.safeParse(ok).success, JSON.stringify(ok)).toBe(true);
    }
    for (const bad of ['md', { base: 'md', sm: 'md' }, { base: 'md', sm: 'xs', md: 'xs' }, {}, { sm: 'lg' }, { base: 'spacious' }, { base: 'md', md: 'spacious' }, { base: 'md', extra: 1 }, { base: 'md', xxl: 'lg' }, null, 7, []]) {
      expect(schema.safeParse(bad).success, JSON.stringify(bad)).toBe(false);
    }
  });

  it('emitAt reads the tier at e.W: the mode in force is the widest tier at or below the point (M6)', async () => {
    await fc.assert(
      fc.property(sectionArb(s.modes), (section) => {
        for (const w of FACTOR_POINTS.W) {
          const e = { W: w, R: 'no-preference', F: 'none' };
          expectSame(grp.emitAt(section, e), frozenMode(s, modeAt(section, w)), `${JSON.stringify(section)} at ${w}`);
        }
        expect(grp.emit(section), 'emit is the base point').toEqual(grp.emitAt(section, { W: 'base', R: 'no-preference', F: 'none' }));
        expectSame(grp.emit(section), frozenMode(s, section.base), 'emit is the base mode');
      }),
      cfg,
    );
  });

  it('emitAt is monotone in the viewport: a point with no tier of its own is the tier below it', () => {
    const section = { base: 'xs', md: 'xl' } as Section;
    const at = (w: string) => grp.emitAt(section, { W: w, R: 'no-preference', F: 'none' });
    expect(at('base')).toEqual(at('sm'));
    expect(at('md')).not.toEqual(at('sm'));
    expect(at('md')).toEqual(at('lg'));
    expect(at('lg')).toEqual(at('xl'));
  });
});

describe('shadow: a bare depth step (no tiers)', () => {
  const grp = groupOf(SHADOW_SPEC);

  it('normalize: the four steps stand, anything else (a step off the ladder, a section, a non-string) is md (D6)', () => {
    for (const mode of SHADOW_SPEC.modes) expect(grp.normalize(mode), mode).toBe(mode);
    for (const bad of [...BAD_MODES.shadow, { base: 'lg' }, ['lg'], undefined, true]) expect(grp.normalize(bad), String(bad)).toBe('md');
  });

  it('the strict schema takes the four steps only (M15)', () => {
    const schema = grp.schema(z);
    for (const ok of SHADOW_SPEC.modes) expect(schema.safeParse(ok).success, ok).toBe(true);
    for (const bad of ['xs', 'xl', '', 'MD', 7, null, { base: 'md' }, ['md'], undefined]) expect(schema.safeParse(bad).success, String(bad)).toBe(false);
  });

  it('emitAt is emit at every point of every factor (constant)', () => {
    for (const mode of SHADOW_SPEC.modes) {
      for (const w of FACTOR_POINTS.W) expect(grp.emitAt(mode, { W: w, R: 'reduce', F: 'active' }), `${mode} ${w}`).toEqual(grp.emit(mode));
    }
  });

  it('none writes the keyword for the three, a step writes one layer each of three scale expressions (M3)', () => {
    expect(grp.emit('none')).toEqual({ '--ai-shadow-sm': 'none', '--ai-shadow-md': 'none', '--ai-shadow-lg': 'none' });
    for (const step of ['sm', 'md', 'lg']) {
      for (const [name, value] of Object.entries(grp.emit(step))) {
        expect(value, `${step} ${name}`).toContain(`var(--ai-scale-${step})`);
        expect(value).toMatch(/^0 calc\(.*\) calc\(.*\) rgba\(0, 0, 0, /);
      }
    }
  });
});

// ------------------------------------------------------------------------------------------------ the slice
describe.each(FAMILIES)('$id: the registered slice is a grouped slice over `mode`', (s) => {
  const slice = () => sliceOf(s.id);
  const modeValue = (mode: string) => (s.tiered ? { base: mode } : mode);

  it('a state emits the frozen values of its mode, and a bare mode string is the same as the section of it (M10)', () => {
    for (const mode of s.modes) {
      expectSame(slice().getCSSVariables({ [GROUP_NAME]: modeValue(mode) } as never) as Record<string, string>, frozenMode(s, mode), `state ${mode}`);
      expectSame(slice().getCSSVariables({ [GROUP_NAME]: mode } as never) as Record<string, string>, frozenMode(s, mode), `bare string ${mode}`);
    }
    expectSame(defaultEmitted(s), frozenMode(s, 'md'), 'default');
  });

  it('a corrupted state never throws and is the default emission (the registry contract)', () => {
    for (const bad of [{ [GROUP_NAME]: '__invalid_enum_value__' }, { [GROUP_NAME]: undefined }, { [GROUP_NAME]: null }, {}, { padding: 'xl' }, { [GROUP_NAME]: 7 }]) {
      expect(() => slice().getCSSVariables(bad as never), JSON.stringify(bad)).not.toThrow();
      expectSame(slice().getCSSVariables(bad as never) as Record<string, string>, frozenMode(s, 'md'), JSON.stringify(bad));
    }
  });

  it('set: only the family variables, equal to the frozen values, whatever the theme holds; no patch is the identity', () => {
    for (const mode of s.modes) {
      for (const themed of [s.modes[0], 'md', s.modes[s.modes.length - 1]]) {
        const vars = slice().sparseVariables!({ [GROUP_NAME]: setTo(modeValue(mode)) } as never, { sliceStates: { [s.id]: { [GROUP_NAME]: modeValue(themed) } } } as unknown as ThemeSliceContext);
        expectSame(vars as Record<string, string>, frozenMode(s, mode), `set ${mode} over ${themed}`);
      }
    }
    expect(slice().sparseVariables!({} as never, { sliceStates: { [s.id]: DEFAULTS_9B(s) } } as unknown as ThemeSliceContext)).toEqual({});
  });

  it('set moves compile to a constant of the normalized value, and reset clears it', () => {
    const g = groupedOf(s);
    for (const mode of s.modes) {
      expect(g.compile([g.moves.set(GROUP_NAME, modeValue(mode) as never)]), mode).toEqual({ [GROUP_NAME]: setTo(modeValue(mode)) });
      expect(g.compile([g.moves.set(GROUP_NAME, modeValue(mode) as never), g.moves.reset(GROUP_NAME)])).toEqual({});
    }
    const bad = g.compile([g.moves.set(GROUP_NAME, 'spacious' as never)]);
    expect(bad, 'a set of a mode of no kind is a set of the default').toEqual({ [GROUP_NAME]: setTo(s.tiered ? { base: 'md' } : 'md') });
  });

  it('the strict patch schema takes a patch of the group and refuses a bare mode, a state, an unknown key and a flat key (M19)', () => {
    const schema = slice().patchSchema!(z);
    for (const mode of s.modes) expect(schema.safeParse({ [GROUP_NAME]: setTo(modeValue(mode)) }).success, mode).toBe(true);
    expect(schema.safeParse({}).success, 'the identity').toBe(true);
    for (const bad of ['xl', { [GROUP_NAME]: modeValue('xl') }, { [GROUP_NAME]: 'xl' }, { [s.id]: 'xl' }, { [GROUP_NAME]: setTo('spacious') }, { other: setTo('md') }, null]) {
      expect(schema.safeParse(bad).success, JSON.stringify(bad)).toBe(false);
    }
  });

  it('a saved theme holding the old flat state `sliceStates.<id>: "xl"` is rejected by the strict patch schema (M19)', () => {
    expect(isThemeSnapshotLike({ schemaVersion: 1, sliceStates: { [s.id]: 'xl' } })).toBe(false);
    expect(isThemeSnapshotLike({ schemaVersion: 1, sliceStates: {} })).toBe(true);
  });
});

describe.each(FAMILIES.filter((f) => f.tiered))('$id: the slice writes the @media blocks of its sections (M14)', (s) => {
  it.each(TIER_CASES.map((t) => [t.key, t.value] as const))('%s: the slice\'s media blocks are the frozen ones, and its base rule the frozen base', (k, value) => {
    const slice = sliceOf(s.id);
    const state = { [GROUP_NAME]: value };
    const f = FROZEN[s.id].tiers![k];
    expectSame(slice.getCSSVariables(state as never, ctx()) as Record<string, string>, f.vars, `${s.id} ${k} base`);
    const blocks = slice.mediaBlocks!(state as never, ctx());
    expect(blocks.map((b) => [b.factor, b.point, b.query]), `${s.id} ${k}`).toEqual(f.blocks.map((b) => [b.factor, b.point, b.query]));
    blocks.forEach((b, i) => expectSame(b.vars as Record<string, string>, f.blocks[i].vars, `${s.id} ${k} block ${b.point}`));
  });
});

describe('shadow: its slice has no media block', () => {
  it('a state of any depth writes no @media block', () => {
    const slice = sliceOf('shadow');
    for (const mode of SHADOW_SPEC.modes) expect(slice.mediaBlocks?.({ [GROUP_NAME]: mode } as never, ctx()) ?? [], mode).toEqual([]);
  });
});

// ------------------------------------------------------------------------------------------------ parameter-driven
describe('the four stay parameter-driven: the live value is the theme parameter, not a slice state (M11)', () => {
  const wrapper = ({ children }: { children: ReactNode }) => <ThemeProvider>{children}</ThemeProvider>;
  const expectRoot = (s: FamilySpec, want: Record<string, string>, label: string) => {
    for (const v of s.variables) expect(canon(rootVar(v)), `${label} ${v}`).toBe(canon(want[v]));
  };

  it('PARAMETER_DRIVEN_SLICE_IDS is exactly the four, and the registry still holds all four slices', () => {
    expect([...PARAMETER_DRIVEN_SLICE_IDS].sort()).toEqual(['margin', 'padding', 'radius', 'shadow']);
    ensureThemeSlicesRegistered();
    const ids = globalThemeSliceRegistry.getAll().map((x) => x.id);
    for (const s of FAMILIES) expect(ids, s.id).toContain(s.id);
  });

  it('the provider holds none of the four in `sliceStates`, and an initial patch for them is ignored', () => {
    const { result } = renderHook(() => useTheme(), { wrapper });
    for (const s of FAMILIES) expect(Object.keys(result.current.sliceStates), s.id).not.toContain(s.id);
    const states = initialSliceStatesFor({ padding: { [GROUP_NAME]: setTo({ base: 'xs' }) }, shadow: { [GROUP_NAME]: setTo('none') } } as never) as Record<string, unknown>;
    for (const s of FAMILIES) expect(states[s.id], s.id).toBeUndefined();
  });

  it('the default theme writes the frozen md of each family at :root', () => {
    renderHook(() => useTheme(), { wrapper });
    for (const s of FAMILIES) expectRoot(s, frozenMode(s, 'md'), `${s.id} default`);
  });

  it('initial parameters (a section, a bare mode, none, a depth) are written at :root as the frozen values', () => {
    render(
      <ThemeProvider initialParameters={{ paddingMode: { base: 'xs', md: 'lg' }, marginMode: 'xl', cornerRadiusMode: 'none', shadowMode: 'lg' } as never}>
        <div>x</div>
      </ThemeProvider>,
    );
    expectRoot(PADDING_SPEC, FROZEN.padding.tiers!['one tier'].vars, 'padding section base');
    expectRoot(MARGIN_SPEC, frozenMode(MARGIN_SPEC, 'xl'), 'margin xl');
    expectRoot(RADIUS_SPEC, frozenMode(RADIUS_SPEC, 'none'), 'radius none');
    expectRoot(SHADOW_SPEC, frozenMode(SHADOW_SPEC, 'lg'), 'shadow lg');
  });

  it('the setters rewrite the family at :root: setPaddingMode, setMarginMode, setCornerRadiusMode, setShadowMode', () => {
    const { result } = renderHook(() => useTheme(), { wrapper });
    act(() => { result.current.setPaddingMode('xl'); result.current.setMarginMode('xs'); result.current.setCornerRadiusMode('lg'); result.current.setShadowMode('sm'); });
    expectRoot(PADDING_SPEC, frozenMode(PADDING_SPEC, 'xl'), 'padding xl');
    expectRoot(MARGIN_SPEC, frozenMode(MARGIN_SPEC, 'xs'), 'margin xs');
    expectRoot(RADIUS_SPEC, frozenMode(RADIUS_SPEC, 'lg'), 'radius lg');
    expectRoot(SHADOW_SPEC, frozenMode(SHADOW_SPEC, 'sm'), 'shadow sm');
    act(() => result.current.setShadowMode('none'));
    expectRoot(SHADOW_SPEC, frozenMode(SHADOW_SPEC, 'none'), 'shadow none');
    for (const s of FAMILIES) expect(Object.keys(result.current.sliceStates), s.id).not.toContain(s.id);
  });

  it('the server CSS writes the frozen values of every mode in the root rule, and the section\'s blocks after it (pinned in the structure, true today)', () => {
    for (const s of FAMILIES) {
      for (const mode of s.modes) {
        const rootCss = computeServerThemeCSS({ [s.param]: mode } as never).rootVariablesCSS;
        for (const v of s.variables) expect(rootCss, `${s.id} ${mode} ${v}`).toContain(`${v}: ${frozenMode(s, mode)[v]};`);
      }
    }
    const css = computeServerThemeCSS({ paddingMode: { base: 'xs', md: 'lg' } } as never).rootVariablesCSS;
    const f = FROZEN.padding.tiers!['one tier'];
    expect(css).toContain(`--ai-padding-md: ${f.vars['--ai-padding-md']};`);
    expect(css).toContain(`@media ${f.blocks[0].query}`);
    expect(css).toContain(`--ai-padding-md: ${f.blocks[0].vars['--ai-padding-md']};`);
  });

  it('a saved theme keeps the parameters unchanged: a section, a bare mode and a depth are accepted (pinned in the structure, true today)', () => {
    expect(isThemeSnapshotLike({ schemaVersion: 1, parameters: { paddingMode: { base: 'xs', md: 'lg' }, marginMode: 'xl', cornerRadiusMode: 'none', shadowMode: 'sm' } })).toBe(true);
  });
});

// ------------------------------------------------------------------------------------------------ call sites that read the getters
describe('the call sites of the getters see the same values (pinned in the structure, true today)', () => {
  it('paletteToCSSVariables writes the three derived getters\' variables for every mode (harmonies.ts:557-559)', () => {
    const palette = generateHarmonyPalette(defaultParameters);
    for (const mode of PADDING_SPEC.modes) {
      const vars = paletteToCSSVariables(palette, mode as never, mode as never, mode as never, false);
      expectSame(Object.fromEntries(PADDING_SPEC.variables.map((v) => [v, vars[v]])), frozenMode(PADDING_SPEC, mode), `padding ${mode}`);
      expectSame(Object.fromEntries(MARGIN_SPEC.variables.map((v) => [v, vars[v]])), frozenMode(MARGIN_SPEC, mode), `margin ${mode}`);
      expectSame(Object.fromEntries(RADIUS_SPEC.variables.map((v) => [v, vars[v]])), frozenMode(RADIUS_SPEC, mode), `radius ${mode}`);
    }
  });

  it('resolveLgPaddingSides is the lg padding variable split into its block and inline sides (M18)', () => {
    for (const mode of PADDING_SPEC.modes) {
      const { block, inline } = resolveLgPaddingSides(mode as never);
      expect(`${block} ${inline}`, mode).toBe(frozenMode(PADDING_SPEC, mode)['--ai-padding-lg']);
    }
    expect(resolveLgPaddingSides('spacious' as never)).toEqual(resolveLgPaddingSides('md'));
  });

  it('resolveX(mode, size) is the mode\'s variable and resolveX() is the var() reference, for every mode and size', () => {
    const cases: Array<[FamilySpec, (m?: unknown, size?: string) => string, string[]]> = [
      [PADDING_SPEC, exportOf(PADDING_SPEC, 'resolvePadding') as never, ['xs', 'sm', 'md', 'lg', 'xl']],
      [MARGIN_SPEC, exportOf(MARGIN_SPEC, 'resolveMargin') as never, ['xs', 'sm', 'md', 'lg', 'xl', 'gap']],
      [RADIUS_SPEC, exportOf(RADIUS_SPEC, 'resolveRadius') as never, ['sm', 'md', 'lg', 'xl']],
      [SHADOW_SPEC, exportOf(SHADOW_SPEC, 'resolveShadow') as never, ['sm', 'md', 'lg']],
    ];
    for (const [s, resolve, sizes] of cases) {
      const prefix = s.variables[0].replace(/-[a-z]+$/, '');
      for (const size of sizes) {
        expect(resolve(undefined, size), `${s.id} ${size}`).toBe(`var(${prefix}-${size})`);
        for (const mode of s.modes) expect(canon(resolve(mode, size)), `${s.id} ${mode} ${size}`).toBe(canon(frozenMode(s, mode)[`${prefix}-${size}`]));
        expect(canon(resolve('spacious', size)), `${s.id} bad ${size}`).toBe(canon(frozenMode(s, 'md')[`${prefix}-${size}`]));
      }
    }
  });

  it('no mode of the four is named by a density shift (they are on no spacing axis)', () => {
    for (const s of FAMILIES) {
      const slice = sliceOf(s.id);
      expect(slice.spacingGroups ?? [], s.id).toEqual([]);
      expect(slice.spacingFields ?? [], s.id).toEqual([]);
    }
  });

  it('badKey is stable (the baseline keys of the bad modes)', () => {
    expect(badKey(7)).toBe('bad:number:7');
    expect(badKey(null)).toBe('bad:object:null');
  });
});
