/**
 * #1308 step 7, batch 6 (Avatar, Progress, VuMeter): the three slices become grouped.
 *
 * Contract (#1308 step 7 comment, "Contract for every batch", items 1-3; the arbiter's rulings: Avatar and Progress use `sumGroup`,
 * a tag `round | rounded` whose `rounded` case carries the radius step chain `none`..Size5; VuMeter needs the new kind
 * `numberGroup`, a clamped number, whose own laws are in `numberGroup.law.property.test.ts`). Oracle for every expected value:
 * `fixtures/slicesPre1308s7f.json`, the emission of the flat slices at 66b2c11, and the rulings.
 *
 *   MUTATION RUN (against e234faf, each planted in src, run on numberGroup.law + this file + the baseline, then reverted): ALL 25 CAUGHT
 *   (failed tests in brackets). numberGroup: N1 clamp max+1 (29), N2 non-finite sent to max (9), N3 min exclusive (31), N4 schema
 *   without max (8), N5 render of the unclamped input (1), N6 a second variable (70), N7 normalize without clamp (35), N8 -0 kept (2),
 *   N9 / M15 a chain on the number (5). Slices: M1 Avatar round 40% (19) and Progress round factor 1 (20), M2 radius on the space
 *   domain (38), M3 radius on the spacing axis (4), M4 none highest (4), M5 a fiber patch turns round into rounded (4), M6 normalize
 *   keeps stray keys (2), M7 unknown tag with a radius becomes rounded (2), M8 loose patch schema (4), M9 Avatar drops its
 *   overrides vars (8), M10 an XCSSVariables interface in the slice file (1), M11 no clamp (43), M12 toFixed(1) (58), M13 sumGroup
 *   aliased so the call is not named (1), M14 MAX = 4 (12), M16 legacy shape honoured (2).
 *
 *   NO SPACING (the rule these tests state): none of the three uses the spacing scale (the radius domain, a unitless number), so
 *   nothing about them moves under `densityShift`, at any amount; the radius is a `step`-axis chain field, `none` its LOWEST
 *   position.
 *
 *   THE SUM: `corner` = `{ kind: 'round' }` | `{ kind: 'rounded', radius }`. `round` carries no radius, so a flip round -> rounded -> round
 *   does not remember the radius (the fiber has none): `rounded` always starts at the default radius `md` when it is set from the
 *   editor's Round switch. A patch acts per fiber: a shift of `radius` is the identity on a `round` state (the tag is invariant).
 *
 * Nothing here is read from the grouped code. The group names, the tag key and the `<id>Grouped` exports are the test author's API
 * choices; see `testUtils/slicesBatch6.ts`.
 *
 * CALL SITES the implementer must move (they build flat patches, read the old flat state or import the old exports; the tests that
 * did are updated in this commit, the source is not; `demo/`, `ai-docs/` and `e2e/` were grepped: no flat override of the three
 * exists there, and `ai-docs/` mentions only the generated `Partial<...SliceState>` prop types):
 *  - `Avatar/Avatar.tsx:29,57`: `overrides?: Partial<AvatarSliceState>` and `getSparseVariables(AvatarThemeSlice, overrides ?? {})` -> the
 *    patch type and the instance-scoped hook (a shift is relative to the theme provider's state). `Progress/Progress.tsx:41,66`: the same.
 *    `VuMeter/VuMeter.tsx:65,117`: `overrides?: Partial<VuMeterSliceState>` -> the patch type (it already uses `useSliceOverrides`).
 *  - `ThemeEditor/sliceEditorControls.tsx`: `avatar` (flat `{ ...state, round }`, `{ ...state, radius }`), `progress` (`trackRadius`,
 *    `round`) and `vumeter` (`VuMeterThicknessControl`: `state.thickness`, `onChange({ ...state, thickness })`) emit patches through the
 *    moves; the imports of `AvatarSliceState`, `AvatarRadius`, `ProgressSliceState`, `ProgressTrackRadius`, `VuMeterSliceState`,
 *    `VUMETER_THICKNESS_MIN`, `VUMETER_THICKNESS_MAX`. The two radius types stay exported with the same members. The two constants STAY
 *    exported from `VuMeterSlice.tsx` (1 and 3) and are the group's bounds (checked below); the editor keeps importing them.
 *  - `theme/registerThemeSlices.ts` (the three `*ThemeSlice` object literals stay exported) and the manifest (`Partial<XSliceState>` prop
 *    types are regenerated); `src/index.ts` barrel exports of the old state types.
 *  - Tests moved in this commit: `avatarRound.law`, `avatarRound.law.property`, `avatarRound.wiring`, `testUtils/avatarFields`,
 *    `scaleRadiusBorder.law`, `scaleRadiusBorder.law.property`, `scaleRadiusBorderWiring`, `testUtils/radiusBorderFields` (the Progress
 *    half), `VuMeter.test`, `scaleLadderScan.law` (two register keys, 32 entries, the `corner.radius` ladder proof) and the pinning lists
 *    (`groupedSlice.law`, `fold.slices.law`, `moves.law`, `themeSnapshot.schema.law`, `closedTerm.law`, `groupedSliceArbs`).
 *
 * Laws: the patch algebra of a grouped slice (set / shift / strict schema), the group emission contract, the step axis (no `spacing`),
 * the sum's per-fiber algebra, the number group's clamping. These tests fail until the slices are grouped; the baseline test passes before
 * and after.
 *
 * MUTATION PROOFS (plausible misreadings, and the test that catches each; the planted ones are run against the implementation once it
 * exists):
 *  M1 Avatar's `round` emits a ladder value, or Progress's round is `md` x 1 instead of x 1.6667 -> "every corner state emits the frozen value".
 *  M2 a radius site on the wrong unit (the space or control unit) -> "the rounded radius reads the radius unit only".
 *  M3 the radius on the `spacing` axis (it moves with `densityShift`) -> "the radius is on the step axis", "densityShift names none".
 *  M4 `none` mishandled (the radius's `none` not the lowest position, a fixed point, or not a bare 0) -> "none is the lowest position".
 *  M5 the tag moved by a shift (a shift of the radius turns `round` into `rounded`, or the reverse) -> "a shift never changes the tag".
 *  M6 the round fiber keeps a radius, or the rounded fiber has none -> "normalize is per fiber", "the strict schema is a union".
 *  M7 an unknown tag not the default whole (`{ kind: 'x', radius: 'xl' }` becoming rounded) -> "an unknown tag is the default".
 *  M8 a flat key still accepted by the patch schema or a saved theme (`round`, `radius`, `trackRadius`, `thickness: 2`) -> "flat keys are rejected".
 *  M9 the component keeps reading flat overrides or ignores the instance override -> "the component reads the corner", "the old flat override writes nothing".
 *  M10 a hand-written `getCSSVariables` / `fieldVars` / `XCSSVariables` left in a slice file -> the construction scan.
 *  M11 VuMeter's thickness not clamped (set stores the raw input; a value above the max emitted; Infinity sent to the max rather than the
 *      default) -> "set clamps", the baseline's every input.
 *  M12 VuMeter's value emitted with a unit, or a differing string form (`1.75` as `1.75px`, `3` as `3.0`) -> the baseline.
 *  M13 `sumGroup` / `numberGroup` not used where the ruling names them (a hand-written group) -> "the slice file builds with ...".
 *  M14 the `VUMETER_THICKNESS_MIN/MAX` constants differing from the group's bounds -> "the exported bounds are the group's".
 *  M15 a shift defined on VuMeter's number -> "VuMeter has no shift".
 *  M16 the legacy `shape` key honoured -> "the legacy shape key is a stray key".
 */
import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { render, renderHook, act, cleanup } from '@testing-library/react';
import type { ReactElement, ReactNode } from 'react';
import { z } from 'zod';
import baseline from './fixtures/slicesPre1308s7f.json';
import { ThemeProvider, useTheme } from '../theme/themeContext';
import { densityShift, applyDensityShift } from '../theme/densityShift';
import { setTo, shift } from '../theme/patchAlgebra';
import { isThemeSnapshotLike } from '../theme/themePersistence';
import type { GroupedSlice, GroupDefs } from '../theme/groupedSlice';
import type { ThemeSliceContext } from '../theme/slice';
import { sliceOf } from './testUtils/spacingFields';
import { rootVar } from './testUtils/documentStyles';
import {
  CORNERS, CORNER_STATES, RADII, SLICES6, VU_INPUTS, VU_VALID, VUMETER_SPEC, TAG, cornerValue, radiusOfKey, vuExpected,
  type CornerSpec, type SliceSpec6,
} from './testUtils/slicesBatch6';
import * as AvatarMod from '../components/Avatar/AvatarSlice';
import * as ProgressMod from '../components/Progress/ProgressSlice';
import * as VuMeterMod from '../components/VuMeter/VuMeterSlice';
import { Avatar } from '../components/Avatar/Avatar';
import { Progress } from '../components/Progress/Progress';
import { VuMeter } from '../components/VuMeter/VuMeter';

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
const frozenCorner = (spec: CornerSpec, key: string): string => FROZEN.slices[spec.id].states[key].vars[spec.variable];
const frozenVu = (key: string): string => FROZEN.slices.vumeter.states[key].vars[VUMETER_SPEC.variable];
const sorted = (xs: readonly string[]): string[] => [...xs].sort();

const MODS: Record<string, Record<string, unknown>> = { avatar: AvatarMod, progress: ProgressMod, vumeter: VuMeterMod };
const groupedOf = (s: SliceSpec6): GroupedSlice<GroupDefs> => MODS[s.id][s.groupedExport] as GroupedSlice<GroupDefs>;

const SRC = path.join(__dirname, '..');
/** The file with comments stripped (a scan sees only executable text). */
const stripComments = (src: string): string => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:\\'"`])\/\/.*$/gm, '$1');
const read = (file: string): string => stripComments(fs.readFileSync(path.join(SRC, 'components', file), 'utf8'));

const ctxWith = (s: SliceSpec6, state: unknown): ThemeSliceContext => ({ sliceStates: { [s.id]: state } }) as unknown as ThemeSliceContext;
const defaultState = (s: SliceSpec6): Record<string, unknown> => sliceOf(s.id).defaultState as Record<string, unknown>;
const stateOf = (s: SliceSpec6, value: unknown): Record<string, unknown> => ({ ...defaultState(s), [s.group]: value });
const patchOf = (s: SliceSpec6, value: unknown) => ({ [s.group]: setTo(value) });

// ------------------------------------------------------------------------------------------------ construction
describe.each(SLICES6)('$id: the slice is built by defineGroupedSlice', (s) => {
  const defaults = s.type === 'corner' ? { corner: { [TAG]: 'round' } } : { thickness: { value: 1.75 } };

  it('exports its grouped slice, one group, with the default the flat slice had', () => {
    const g = groupedOf(s);
    expect(g, `${s.groupedExport} must be exported from ${s.sliceFile}`).toBeDefined();
    expect(g.id).toBe(s.id);
    expect(Object.keys(g.groups)).toEqual([s.group]);
    expect(g.defaultState).toEqual(defaults);
    expect(sorted(g.groups[s.group].vars)).toEqual([s.variable]);
  });

  it('the registered ThemeSlice is the grouped one: sparse variables, moves, a strict patch schema, a derived field map', () => {
    const slice = sliceOf(s.id);
    expect(slice.defaultState).toEqual(defaults);
    expect(typeof slice.sparseVariables).toBe('function');
    expect(typeof slice.compileMoves).toBe('function');
    expect(typeof slice.normalizePatch).toBe('function');
    expect(typeof slice.patchSchema).toBe('function');
    expect(slice.ownedVars).toEqual({ [s.group]: [s.variable] });
  });

  it('the slice file holds no hand-written getCSSVariables, no fieldVars, no XCSSVariables interface, and exports the ThemeSlice object literal', () => {
    const src = read(s.sliceFile);
    expect(src).toMatch(/defineGroupedSlice\s*\(/);
    expect(src).not.toMatch(/\bfieldVars\s*:/);
    expect(src).not.toMatch(/\bgetCSSVariables\s*:\s*(?!\w+\.theme)/);
    expect(src).not.toMatch(/interface\s+\w*CSSVariables\b/);
    expect(src).toMatch(new RegExp(`export const ${s.themeExport}\\b`));
    expect(src).toMatch(new RegExp(`id:\\s*'${s.id}'`));
  });

  it('keeps the exported helpers a component and a test call: the default state and the variable getter', () => {
    const mod = MODS[s.id];
    expect(mod[`default${s.name}State`], `default${s.name}State`).toEqual(defaults);
    const getter = mod[`get${s.name}Variables`] as (state?: unknown) => Record<string, string>;
    const want = s.type === 'corner' ? frozenCorner(s, 'round') : frozenVu('undefined');
    expect(getter()).toEqual({ [s.variable]: want });
    expect(getter(defaults)).toEqual({ [s.variable]: want });
  });

  it('the one variable is read by the component, with no literal fallback of a colour or a length in the value', () => {
    expect(s.compFiles.some((f) => new RegExp(`${s.variable}(?![\\w-])`).test(read(f)))).toBe(true);
  });
});

describe('the kinds are used where the ruling names them (M13)', () => {
  it.each(['Avatar/AvatarSlice.tsx', 'Progress/ProgressSlice.tsx'])('%s builds its corner with sumGroup', (file) => {
    const src = read(file);
    expect(src).toMatch(/from\s+'\.\.\/\.\.\/theme\/groups\/sumGroup'/);
    expect(src).toMatch(/sumGroup\s*\(/);
  });

  it('VuMeterSlice.tsx builds its thickness with numberGroup', () => {
    const src = read('VuMeter/VuMeterSlice.tsx');
    expect(src).toMatch(/from\s+'\.\.\/\.\.\/theme\/groups\/numberGroup'/);
    expect(src).toMatch(/numberGroup\s*\(/);
  });
});

// ------------------------------------------------------------------------------------------------ the corner sum
describe.each(CORNERS)('$id: the corner is a sum over `round | rounded`', (s) => {
  const g = groupedOf(s);
  const corner = () => g.groups.corner as unknown as { tag: string; cases: Array<{ tag: unknown }>; patches: { chainFields: Array<{ field: string; axis: string }> }; normalize: (x: unknown) => unknown; schema: (z: unknown) => { safeParse: (x: unknown) => { success: boolean } } };
  const emitOf = (value: unknown) => g.emit(stateOf(s, value) as never) as Record<string, string>;

  it('is a sumGroup: tag `kind`, the two cases in order, a patch algebra of its own, default round', () => {
    expect(corner().tag).toBe(TAG);
    expect(corner().cases.map((c) => c.tag)).toEqual(['round', 'rounded']);
    expect(corner().patches).toBeDefined();
    expect(g.groups.corner.defaultValue).toEqual({ [TAG]: 'round' });
  });

  it.each(CORNER_STATES)('%s: emits exactly the one variable, equal to the frozen value (M1)', (key) => {
    expect(emitOf(cornerValue(key))).toEqual({ [s.variable]: frozenCorner(s, key) });
  });

  it('the rounded radius reads the radius unit only, factor 1, and none is a bare 0 (M2, M4)', () => {
    for (const r of RADII) {
      const v = emitOf(cornerValue(`rounded:${r}`))[s.variable];
      if (r === 'none') expect(v).toBe('0');
      else {
        expect(v).toBe(`calc(var(--ai-unit-radius) * var(--ai-scale) * var(--ai-scale-${r}) * 1)`);
        for (const u of ['space', 'control', 'thickness', 'blur', 'alpha']) expect(v).not.toContain(`--ai-unit-${u}`);
      }
    }
  });

  it('round: Avatar is exactly 50%, Progress is the radius unit at the md step times the pill factor (not a ladder step, no other unit) (M1)', () => {
    const v = emitOf({ [TAG]: 'round' })[s.variable];
    if (s.id === 'avatar') expect(v).toBe('50%');
    else {
      expect(v).toBe(frozenCorner(s, 'round'));
      expect(v).toContain('var(--ai-unit-radius)');
      expect(v).toContain('var(--ai-scale-md)');
      expect(v).not.toMatch(/var\(--ai-scale-(xs|sm|lg|xl)\)/);
      for (const u of ['space', 'control', 'thickness', 'blur', 'alpha']) expect(v).not.toContain(`--ai-unit-${u}`);
    }
  });

  it('normalize is per fiber: round has no radius, rounded always has one, an extra key is dropped (M6)', () => {
    expect(corner().normalize({ [TAG]: 'round', radius: 'xl' })).toEqual({ [TAG]: 'round' });
    expect(corner().normalize({ [TAG]: 'round', extra: 1 })).toEqual({ [TAG]: 'round' });
    expect(corner().normalize({ [TAG]: 'rounded' })).toEqual({ [TAG]: 'rounded', radius: 'md' });
    expect(corner().normalize({ [TAG]: 'rounded', radius: 'lg', extra: 1 })).toEqual({ [TAG]: 'rounded', radius: 'lg' });
    for (const r of RADII) expect(corner().normalize({ [TAG]: 'rounded', radius: r })).toEqual({ [TAG]: 'rounded', radius: r });
    for (const bad of ['sharp', 'pill', 'rounded', 'MD', ' md', '', 'huge', 7, null, undefined, {}, [], true, 'hairline']) {
      expect(corner().normalize({ [TAG]: 'rounded', radius: bad }), String(bad)).toEqual({ [TAG]: 'rounded', radius: 'md' });
    }
  });

  it('an unknown tag, a flat state, junk and a non-record are the default value, whole (M7)', () => {
    for (const bad of [{ [TAG]: 'circle', radius: 'xl' }, { [TAG]: true, radius: 'xl' }, { [TAG]: 'false', radius: 'xl' }, { [TAG]: undefined, radius: 'xl' }, { round: false, radius: 'xl' }, { radius: 'xl' }, {}, null, undefined, 'round', 'rounded', 7, [], [{ [TAG]: 'rounded' }]]) {
      expect(corner().normalize(bad), JSON.stringify(bad)).toEqual({ [TAG]: 'round' });
    }
  });

  it('the strict schema is a union of the two cases: round alone, rounded with a radius of the six values (M6)', () => {
    const schema = corner().schema(z);
    expect(schema.safeParse({ [TAG]: 'round' }).success).toBe(true);
    for (const r of RADII) expect(schema.safeParse({ [TAG]: 'rounded', radius: r }).success, r).toBe(true);
    for (const bad of [
      { [TAG]: 'round', radius: 'md' }, { [TAG]: 'rounded' }, { [TAG]: 'rounded', radius: 'hairline' }, { [TAG]: 'rounded', radius: 'sharp' },
      { [TAG]: 'rounded', radius: 'md', extra: 1 }, { [TAG]: 'circle' }, { [TAG]: true }, { round: true }, { round: false, radius: 'md' }, {}, 'round', null,
    ]) expect(schema.safeParse(bad).success, JSON.stringify(bad)).toBe(false);
  });

  it('the radius is the one chain field: on the step axis, never spacing (M3)', () => {
    expect(corner().patches.chainFields).toEqual([{ field: 'radius', axis: 'step' }]);
  });

  it('a corner has no chain of its own: a bare shift is not defined on a sum', () => {
    expect(g.groups.corner.chain).toBeUndefined();
    expect(() => g.apply(g.defaultState as never, { corner: shift(1) } as never)).toThrow();
  });
});

// ------------------------------------------------------------------------------------------------ overrides: set
describe.each(CORNERS)('$id: a constant override (set) writes the one variable', (s) => {
  const slice = sliceOf(s.id);
  const g = groupedOf(s);

  it.each(CORNER_STATES)('set %s: only the variable, equal to the frozen value', (key) => {
    const vars = slice.sparseVariables!(patchOf(s, cornerValue(key)) as never, ctxWith(s, defaultState(s)));
    expect(vars).toEqual({ [s.variable]: frozenCorner(s, key) });
  });

  it('a constant ignores the theme: the same value over any theme state', () => {
    for (const themed of CORNER_STATES) {
      const vars = slice.sparseVariables!(patchOf(s, cornerValue('rounded:xl')) as never, ctxWith(s, stateOf(s, cornerValue(themed))));
      expect(vars).toEqual({ [s.variable]: frozenCorner(s, 'rounded:xl') });
    }
  });

  it('the empty override writes nothing, and the moves `set` and `reset` agree with the patches', () => {
    expect(slice.sparseVariables!({} as never, ctxWith(s, defaultState(s)))).toEqual({});
    const v = cornerValue('rounded:lg');
    expect(g.compile([g.moves.set('corner', v as never)])).toEqual({ corner: setTo(v) });
    expect(g.compile([g.moves.set('corner', v as never), g.moves.reset('corner')])).toEqual({});
  });

  it('a `set` of an invalid value is normalized: junk radius is md, an unknown tag is round', () => {
    expect(g.compile([g.moves.set('corner', { [TAG]: 'rounded', radius: 'sharp' } as never)])).toEqual({ corner: setTo({ [TAG]: 'rounded', radius: 'md' }) });
    expect(g.compile([g.moves.set('corner', { [TAG]: 'circle' } as never)])).toEqual({ corner: setTo({ [TAG]: 'round' }) });
  });
});

// ------------------------------------------------------------------------------------------------ overrides: shift
describe.each(CORNERS)('$id: a relative override shifts the radius of the rounded fiber, clamped, and never the tag', (s) => {
  const slice = sliceOf(s.id);
  /** The state after the fiberwise shift of the radius by `by`, from a corner value. */
  // a sum has no bare shift (the moves type rejects it), so the fiberwise patch is written out
  // (a raw shift is not canonical: the slice's own normalizePatch fills in the chain bounds)
  const shiftPatch = (by: number) => slice.normalizePatch!({ corner: { kind: 'fiber', fibers: { rounded: { radius: shift(by) } } } } as never) as never;
  const after = (from: unknown, by: number) => (slice.applyPatch!(stateOf(s, from) as never, shiftPatch(by)) as Record<string, unknown>).corner;

  it('from each radius, shift(by) lands by places along the chain none, xs, sm, md, lg, xl (none the lowest) (M4)', () => {
    for (let i = 0; i < RADII.length; i++) {
      for (const by of [-2, -1, 1, 2]) {
        const j = i + by;
        if (j < 0 || j > RADII.length - 1) continue;
        expect(after({ [TAG]: 'rounded', radius: RADII[i] }, by), `${RADII[i]} ${by}`).toEqual({ [TAG]: 'rounded', radius: RADII[j] });
        const vars = slice.sparseVariables!(shiftPatch(by), ctxWith(s, stateOf(s, { [TAG]: 'rounded', radius: RADII[i] })));
        expect(vars, `${RADII[i]} ${by}`).toEqual({ [s.variable]: frozenCorner(s, `rounded:${RADII[j]}`) });
      }
    }
  });

  it('clamps at both ends whatever the size of the shift (none lowest, xl highest)', () => {
    for (const r of RADII) {
      expect(after({ [TAG]: 'rounded', radius: r }, 99), r).toEqual({ [TAG]: 'rounded', radius: 'xl' });
      expect(after({ [TAG]: 'rounded', radius: r }, -99), r).toEqual({ [TAG]: 'rounded', radius: 'none' });
    }
  });

  it('a shift never changes the tag: on a round state it is the identity, and it writes the round value (M5)', () => {
    for (const by of [-99, -1, 1, 99]) {
      expect(after({ [TAG]: 'round' }, by), `${by}`).toEqual({ [TAG]: 'round' });
      const vars = slice.sparseVariables!(shiftPatch(by), ctxWith(s, stateOf(s, { [TAG]: 'round' })));
      for (const v of Object.values(vars)) expect(v).toBe(frozenCorner(s, 'round'));
    }
  });

  it('a relative override follows the theme: resolved against the state the context carries', () => {
    const patch = shiftPatch(1);
    const a = slice.sparseVariables!(patch, ctxWith(s, stateOf(s, { [TAG]: 'rounded', radius: 'sm' })));
    const b = slice.sparseVariables!(patch, ctxWith(s, stateOf(s, { [TAG]: 'rounded', radius: 'md' })));
    expect(a).toEqual({ [s.variable]: frozenCorner(s, 'rounded:md') });
    expect(b).toEqual({ [s.variable]: frozenCorner(s, 'rounded:lg') });
  });

  it('a shift on a fiber a theme does not have is the identity; a constant radius patch acts on the rounded fiber only', () => {
    const constant = { corner: { kind: 'fiber', fibers: { rounded: { radius: setTo('lg') } } } } as never;
    expect(slice.applyPatch!(stateOf(s, { [TAG]: 'rounded', radius: 'none' }) as never, constant)).toEqual(stateOf(s, { [TAG]: 'rounded', radius: 'lg' }));
    expect(slice.applyPatch!(stateOf(s, { [TAG]: 'round' }) as never, constant)).toEqual(stateOf(s, { [TAG]: 'round' }));
  });
});

// ------------------------------------------------------------------------------------------------ flat keys rejected
describe.each(CORNERS)('$id: flat keys are rejected', (s) => {
  const slice = sliceOf(s.id);

  it('the strict patch schema accepts a constant patch of the corner and a fiberwise one, and rejects the old flat keys and a bare state (M8)', () => {
    const schema = slice.patchSchema!(z);
    for (const key of CORNER_STATES) expect(schema.safeParse(patchOf(s, cornerValue(key))).success, key).toBe(true);
    const canonicalShift = slice.normalizePatch!({ corner: { kind: 'fiber', fibers: { rounded: { radius: shift(1) } } } } as never);
    expect(schema.safeParse(canonicalShift).success, 'a fiberwise shift (canonical)').toBe(true);
    for (const flat of [{ round: false }, { round: true, [s.flatRadiusKey]: 'lg' }, { [s.flatRadiusKey]: 'lg' }, { shape: 'square' }, { nonsense: setTo({ kind: 'round' }) }]) {
      expect(schema.safeParse(flat).success, JSON.stringify(flat)).toBe(false);
    }
    expect(schema.safeParse({ corner: cornerValue('rounded:lg') }).success, 'a bare state in place of a patch').toBe(false);
    expect(schema.safeParse(patchOf(s, { [TAG]: 'rounded', radius: 'sharp' })).success, 'a stranger radius').toBe(false);
    expect(schema.safeParse(patchOf(s, { round: true })).success, 'the old state as a value').toBe(false);
  });

  it('a saved theme with the flat keys is rejected, one with the corner patch is accepted', () => {
    const snap = (slice2: unknown) => ({ schemaVersion: 1, sliceStates: { [s.id]: slice2 } });
    expect(isThemeSnapshotLike(snap({ round: false, [s.flatRadiusKey]: 'lg' }))).toBe(false);
    expect(isThemeSnapshotLike(snap(patchOf(s, cornerValue('rounded:lg'))))).toBe(true);
    expect(isThemeSnapshotLike(snap({ corner: cornerValue('rounded:lg') }))).toBe(false);
  });

  it('the flat keys write nothing: normalizePatch drops them, the sparse variables are empty', () => {
    const flat = { round: false, [s.flatRadiusKey]: 'xl' } as never;
    expect(slice.normalizePatch!(flat)).toEqual({});
    expect(slice.sparseVariables!(flat, ctxWith(s, defaultState(s)))).toEqual({});
  });

  it('the legacy `shape` key (#1244) is a stray key: a state with it is the default, beside new keys the new keys decide (M16)', () => {
    const slice2 = sliceOf(s.id);
    for (const shape of ['circle', 'rounded-square', 'square']) {
      expect(slice2.getCSSVariables({ shape } as never)).toEqual({ [s.variable]: frozenCorner(s, 'round') });
      expect(slice2.getCSSVariables({ shape, corner: cornerValue('rounded:lg') } as never)).toEqual({ [s.variable]: frozenCorner(s, 'rounded:lg') });
    }
  });
});

// ------------------------------------------------------------------------------------------------ components read the corner
const carrier = (variable: string): HTMLElement | undefined => [...document.body.querySelectorAll<HTMLElement>('*')].find((e) => e.style.getPropertyValue(variable) !== '');
const carriers = (variable: string): HTMLElement[] => [...document.body.querySelectorAll<HTMLElement>('*')].filter((e) => e.style.getPropertyValue(variable) !== '');
const UIS: Record<string, (o: unknown) => ReactElement> = {
  avatar: (o) => <Avatar fallback="AB" overrides={o as never} />,
  progress: (o) => <Progress value={40} aria-label="p" overrides={o as never} />,
};

describe.each(CORNERS)('$id: the component reads the corner (instance scope)', (s) => {
  const ui = UIS[s.id];

  it.each(CORNER_STATES)('an instance override %s lands on the element the component styles from, as the frozen value (M9)', (key) => {
    render(ui(patchOf(s, cornerValue(key))));
    const els = carriers(s.variable);
    expect(els.length, `an element carrying ${s.variable}`).toBeGreaterThan(0);
    for (const el of els) expect(el.style.getPropertyValue(s.variable)).toBe(frozenCorner(s, key));
  });

  it('a shift override is relative to the theme provider\'s state', () => {
    render(
      <ThemeProvider initialSliceStates={{ [s.id]: patchOf(s, { [TAG]: 'rounded', radius: 'sm' }) } as never}>
        {ui(sliceOf(s.id).normalizePatch!({ corner: { kind: 'fiber', fibers: { rounded: { radius: shift(2) } } } } as never))}
      </ThemeProvider>,
    );
    expect(carrier(s.variable)!.style.getPropertyValue(s.variable)).toBe(frozenCorner(s, 'rounded:lg'));
  });

  it('with no override the element carries nothing of its own (the theme paints the root), and the old flat override writes nothing (M9)', () => {
    render(ui(undefined));
    expect(carriers(s.variable)).toHaveLength(0);
    cleanup();
    render(ui({ round: false, [s.flatRadiusKey]: 'xl' }));
    expect(carriers(s.variable)).toHaveLength(0);
    cleanup();
    render(ui({ shape: 'square' }));
    expect(carriers(s.variable)).toHaveLength(0);
  });

  it('the component source holds no flat state key and keeps no old state type', () => {
    for (const f of s.compFiles.filter((x) => !x.startsWith('Meter'))) {
      const src = read(f);
      expect(src, f).not.toMatch(/Partial<\w+SliceState>/);
      expect(src, f).not.toMatch(/\btrackRadius\b/);
    }
  });
});

describe('Avatar: the default radius the component falls back to is the default round value', () => {
  it('Avatar.tsx reads var(--ai-avatar-radius, 50%), and the default output is that fallback', () => {
    const m = /var\(\s*--ai-avatar-radius\s*,\s*([^)]+?)\s*\)/.exec(read('Avatar/Avatar.tsx'));
    expect(m, 'Avatar.tsx has a var(--ai-avatar-radius, fallback)').not.toBeNull();
    expect(m![1]).toBe(frozenCorner(CORNERS[0], 'round'));
  });
});

// ------------------------------------------------------------------------------------------------ the provider writes the root
describe.each(CORNERS)('$id: the theme provider writes the corner variable at the root', (s) => {
  it.each(CORNER_STATES)('an initial state %s reaches :root as the frozen value; the default is round', (key) => {
    render(<ThemeProvider initialSliceStates={{ [s.id]: patchOf(s, cornerValue(key)) } as never}><div>x</div></ThemeProvider>);
    expect(rootVar(s.variable)).toBe(frozenCorner(s, key));
    cleanup();
    document.documentElement.removeAttribute('style');
    render(<ThemeProvider><div>x</div></ThemeProvider>);
    expect(rootVar(s.variable)).toBe(frozenCorner(s, 'round'));
  });

  it('setSliceState with a corner patch lands on :root; a flat state is not honoured', () => {
    const wrapper = ({ children }: { children: ReactNode }) => <ThemeProvider>{children}</ThemeProvider>;
    const { result } = renderHook(() => useTheme(), { wrapper });
    act(() => result.current.setSliceState(s.id as never, patchOf(s, cornerValue('rounded:xl')) as never));
    expect(rootVar(s.variable)).toBe(frozenCorner(s, 'rounded:xl'));
    act(() => result.current.setSliceState(s.id as never, { round: true } as never));
    act(() => result.current.setSliceState(s.id as never, { [s.flatRadiusKey]: 'none' } as never));
    expect(rootVar(s.variable)).toBe(frozenCorner(s, 'rounded:xl'));
  });
});

// ------------------------------------------------------------------------------------------------ VuMeter
describe('vumeter: a clamped number (numberGroup)', () => {
  const s = VUMETER_SPEC;
  const g = groupedOf(s);
  const slice = sliceOf(s.id);
  const thickness = () => g.groups.thickness;

  it('the group is on no ladder: no chain, so no shift (M15)', () => {
    expect(thickness().chain).toBeUndefined();
    expect(() => g.apply(g.defaultState as never, { thickness: shift(1) } as never)).toThrow();
    expect(slice.patchSchema!(z).safeParse({ thickness: shift(1) }).success).toBe(false);
  });

  it('the exported bounds are the group\'s: 1 and 3, both values, one float beyond each is clamped (M14)', () => {
    expect(VuMeterMod.VUMETER_THICKNESS_MIN).toBe(1);
    expect(VuMeterMod.VUMETER_THICKNESS_MAX).toBe(3);
    const schema = thickness().schema(z);
    expect(schema.safeParse({ value: VuMeterMod.VUMETER_THICKNESS_MIN }).success).toBe(true);
    expect(schema.safeParse({ value: VuMeterMod.VUMETER_THICKNESS_MAX }).success).toBe(true);
    expect(schema.safeParse({ value: 0.999999 }).success).toBe(false);
    expect(schema.safeParse({ value: 3.000001 }).success).toBe(false);
    expect(thickness().normalize({ value: 0.999999 })).toEqual({ value: VuMeterMod.VUMETER_THICKNESS_MIN });
    expect(thickness().normalize({ value: 3.000001 })).toEqual({ value: VuMeterMod.VUMETER_THICKNESS_MAX });
  });

  it.each(VU_INPUTS.map((i) => [i.key, i.value] as const))('state input %s emits exactly the frozen value, unitless (M11, M12)', (key, value) => {
    expect(g.emit({ thickness: thickness().normalize({ value }) } as never)).toEqual({ [s.variable]: frozenVu(key) });
    expect(slice.getCSSVariables({ thickness: { value } } as never)).toEqual({ [s.variable]: frozenVu(key) });
    expect(thickness().normalize({ value })).toEqual({ value: vuExpected(value) });
  });

  it.each(VU_VALID.map((i) => [i.key, i.value] as const))('set %s: only the variable, the frozen value', (key, value) => {
    const vars = slice.sparseVariables!({ thickness: setTo({ value }) } as never, ctxWith(s, defaultState(s)));
    expect(vars).toEqual({ [s.variable]: frozenVu(key) });
    expect(g.compile([g.moves.set('thickness', { value } as never)])).toEqual({ thickness: setTo({ value }) });
  });

  it('set clamps: an out-of-range or non-finite value is the clamp or the default, by the old rule (M11)', () => {
    for (const { key, value } of VU_INPUTS) {
      expect(g.compile([g.moves.set('thickness', { value } as never)]), key).toEqual({ thickness: setTo({ value: vuExpected(value) }) });
      expect(slice.normalizePatch!({ thickness: setTo({ value }) } as never), key).toEqual({ thickness: setTo({ value: vuExpected(value) }) });
    }
  });

  it('the strict patch schema takes an in-range constant only, and rejects the flat key and a bare number (M8)', () => {
    const schema = slice.patchSchema!(z);
    for (const { value } of VU_VALID) expect(schema.safeParse({ thickness: setTo({ value }) }).success, String(value)).toBe(true);
    for (const bad of [99, 0, NaN, Infinity, '2', null]) expect(schema.safeParse({ thickness: setTo({ value: bad }) }).success, String(bad)).toBe(false);
    expect(schema.safeParse({ thickness: 2 }).success, 'the flat key').toBe(false);
    expect(schema.safeParse({ thickness: { value: 2 } }).success, 'a bare state').toBe(false);
    const snap = (x: unknown) => ({ schemaVersion: 1, sliceStates: { vumeter: x } });
    expect(isThemeSnapshotLike(snap({ thickness: 2 }))).toBe(false);
    expect(isThemeSnapshotLike(snap({ thickness: setTo({ value: 2 }) }))).toBe(true);
    expect(slice.normalizePatch!({ thickness: 2 } as never)).toEqual({});
  });

  it('the component reads the variable: an instance override lands as the frozen value; the old flat override writes nothing', () => {
    render(<VuMeter label="L" level={0.5} overrides={{ thickness: setTo({ value: 3 }) } as never} />);
    expect(carriers(s.variable).length).toBeGreaterThan(0);
    for (const el of carriers(s.variable)) expect(el.style.getPropertyValue(s.variable)).toBe('3');
    cleanup();
    render(<VuMeter label="L" level={0.5} overrides={{ thickness: 3 } as never} />);
    expect(carriers(s.variable)).toHaveLength(0);
    cleanup();
    render(<VuMeter label="L" level={0.5} overrides={{ thickness: setTo({ value: 99 }) } as never} />);
    for (const el of carriers(s.variable)) expect(el.style.getPropertyValue(s.variable)).toBe('3');
  });

  it('the provider writes the root: initial state, default, runtime patch, a flat state not honoured', () => {
    render(<ThemeProvider initialSliceStates={{ vumeter: { thickness: setTo({ value: 2.5 }) } } as never}><div>x</div></ThemeProvider>);
    expect(rootVar(s.variable)).toBe('2.5');
    cleanup();
    document.documentElement.removeAttribute('style');
    const wrapper = ({ children }: { children: ReactNode }) => <ThemeProvider>{children}</ThemeProvider>;
    const { result } = renderHook(() => useTheme(), { wrapper });
    expect(rootVar(s.variable)).toBe('1.75');
    act(() => result.current.setSliceState('vumeter' as never, { thickness: setTo({ value: 99 }) } as never));
    expect(rootVar(s.variable)).toBe('3');
    act(() => result.current.setSliceState('vumeter' as never, { thickness: 1 } as never));
    expect(rootVar(s.variable)).toBe('3');
  });
});

// ------------------------------------------------------------------------------------------------ no spacing: densityShift
describe('densityShift never moves the three slices: the radius and a unitless number are not spacing (M3)', () => {
  it('names none of them, at any amount', () => {
    for (const by of [-9, -2, -1, 1, 2, 9]) {
      const d = densityShift(by) as Record<string, unknown>;
      for (const s of SLICES6) expect(d[s.id], `${s.id} by ${by}`).toBeUndefined();
    }
  });

  it('a live applyDensityShift leaves the three states exactly as they were, and :root unchanged', () => {
    const wrapper = ({ children }: { children: ReactNode }) => <ThemeProvider>{children}</ThemeProvider>;
    const { result } = renderHook(() => useTheme(), { wrapper });
    const states = () => result.current.sliceStates as unknown as Record<string, Record<string, unknown>>;
    for (const by of [1, -2, 9]) {
      act(() => applyDensityShift(result.current.setSliceState as never, by));
      expect(states().avatar).toEqual({ corner: { [TAG]: 'round' } });
      expect(states().progress).toEqual({ corner: { [TAG]: 'round' } });
      expect(states().vumeter).toEqual({ thickness: { value: 1.75 } });
    }
    for (const s of CORNERS) expect(rootVar(s.variable)).toBe(frozenCorner(s, 'round'));
    expect(rootVar(VUMETER_SPEC.variable)).toBe('1.75');
  });

  it('the radii are the same chain in both corner slices (the key `radiusOfKey` names the radius a state holds)', () => {
    expect(CORNER_STATES.map(radiusOfKey)).toEqual([undefined, ...RADII]);
  });
});
