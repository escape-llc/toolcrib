/**
 * LAWS.md T30 / T31 / T32 (issue #1125): a theme snapshot is validated by a zod
 * schema before anything reads or applies it; an invalid snapshot is rejected
 * whole and nothing is partly applied.
 *
 * Sources outside the code (all from issue #1125, not from the implementation):
 *  - Owner ruling 1: `-0` is not a valid snapshot value; `captureThemeSnapshot`
 *    normalizes a live `-0` to `0` so export then import still round-trips.
 *  - Owner ruling 2: one schema, used by `isThemeSnapshotLike`,
 *    `applyThemeSnapshot` and `readThemeSnapshotFromFile`.
 *  - Owner ruling 3: a snapshot may omit whole slice fields, but a nested object
 *    (or array) it names must be complete / the same length.
 *  - Owner ruling 4: no silent repair; an invalid snapshot is never defaulted.
 *  - Arbiter design: numbers finite and not -0; the five parameter enums checked
 *    against their unions; the three *Mode fields also take a ResponsiveModeConfig
 *    (`base` required, sm/md/lg/xl optional, each a valid mode); every slice leaf
 *    is typed from its `defaultState`; unknown slice ids / unknown fields are
 *    tolerated; apply throws an Error naming the failing path and changes nothing.
 *  - RFC 8259: JSON text can carry `-0` as the literal `-0`, while NaN/Infinity
 *    can only reach a file as `null`; the file cases write the literal by hand.
 *
 * The invalid inputs are derived mechanically: one leaf at a time is replaced
 * with each wrong value for its type (a reference mutation table written here),
 * starting from each live slice's `defaultState` (public registry via the
 * provider) and from a hand-written valid ThemeParameters object. This is an
 * exhaustive sweep over every leaf, not a random sample; the valid-side
 * properties use fast-check with seed 20261204.
 */
import { describe, it, expect, vi } from 'vitest';
import * as fc from 'fast-check';
import { renderHook, act } from '@testing-library/react';
import type { ReactNode } from 'react';
import { ThemeProvider, useTheme } from '../theme/themeContext';
import { globalThemeSliceRegistry } from '../theme/slice';
import { GROUP_ARBS, withoutUnits } from './testUtils/groupedSliceArbs';
import type { ThemeProviderProps } from '../theme/themeContext';
import {
  captureThemeSnapshot,
  applyThemeSnapshot,
  isThemeSnapshotLike,
} from '../theme/themePersistence';
import type { ThemeSnapshot } from '../theme/themePersistence';
import { downloadThemeSnapshot, readThemeSnapshotFromFile } from '../theme/themeFileTransfer';
import type { HarmonyMode } from '../theme/harmonies';
import type { PaddingMode } from '../theme/padding';
import type { MarginMode } from '../theme/margin';
import type { CornerRadiusMode } from '../theme/radius';
import type { ShadowMode } from '../theme/shadow';

fc.configureGlobal({ seed: 20261204 });

// ---------- harness (same conventions as themeSnapshot.law.property.test.tsx) ----------

function wrapper(props: Omit<ThemeProviderProps, 'children'>) {
  return ({ children }: { children: ReactNode }) => <ThemeProvider {...props}>{children}</ThemeProvider>;
}
function mount(props: Omit<ThemeProviderProps, 'children'> = {}) {
  return renderHook(() => useTheme(), { wrapper: wrapper(props) });
}
type Live = ReturnType<typeof mount>['result'];
const state = (r: Live) =>
  JSON.parse(JSON.stringify({ parameters: r.current.parameters, sliceStates: r.current.sliceStates }));

const defaults = mount();
const DEFAULT_SLICES = JSON.parse(JSON.stringify(defaults.result.current.sliceStates)) as Record<
  string,
  Record<string, unknown>
>;
const SLICE_IDS = Object.keys(DEFAULT_SLICES);
defaults.unmount();

/**
 * What a snapshot holds for each slice at the default state: a grouped slice persists as a patch (every group a
 * constant, #1307), any other slice as its state. The mutation sweeps start from this.
 */
const SNAPSHOT_DEFAULTS = Object.fromEntries(
  SLICE_IDS.map((id) => {
    const slice = globalThemeSliceRegistry.get(id);
    return [id, slice?.statePatch ? JSON.parse(JSON.stringify(slice.statePatch(slice.defaultState))) : DEFAULT_SLICES[id]];
  }),
) as Record<string, Record<string, unknown>>;

const harmony: HarmonyMode[] = ['monochromatic', 'analogous', 'split-complementary', 'triadic', 'tetradic'];
const padding: PaddingMode[] = ['none', 'xs', 'sm', 'md', 'lg', 'xl'];
const margin: MarginMode[] = ['none', 'xs', 'sm', 'md', 'lg', 'xl'];
const radius: CornerRadiusMode[] = ['none', 'xs', 'sm', 'md', 'lg', 'xl'];
const shadow: ShadowMode[] = ['none', 'sm', 'md', 'lg'];

const VALID_PARAMS = {
  baseColor: { h: 200, s: 50, v: 60 },
  harmonyMode: 'triadic',
  hueSpread: 30,
  darkenLightenFactor: 1.2,
  saturationFactor: 0.9,
  paddingMode: 'md',
  marginMode: 'md',
  cornerRadiusMode: 'md',
  shadowMode: 'md',
  isDarkMode: false,
  surfaceContrast: 'md',
} as Record<string, unknown>;
const ENUM_KEYS = ['harmonyMode', 'paddingMode', 'marginMode', 'cornerRadiusMode', 'shadowMode', 'surfaceContrast'];

async function throughFile(snapshot: ThemeSnapshot): Promise<ThemeSnapshot> {
  let blob: Blob | undefined;
  const create = vi.fn((b: Blob) => ((blob = b), 'blob:law'));
  const origCreate = URL.createObjectURL;
  const origRevoke = URL.revokeObjectURL;
  URL.createObjectURL = create as unknown as typeof URL.createObjectURL;
  URL.revokeObjectURL = (() => {}) as typeof URL.revokeObjectURL;
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  try {
    downloadThemeSnapshot(snapshot, 'law.json');
  } finally {
    click.mockRestore();
    URL.createObjectURL = origCreate;
    URL.revokeObjectURL = origRevoke;
  }
  if (!blob) throw new Error('downloadThemeSnapshot never produced a Blob');
  return readThemeSnapshotFromFile(new File([blob], 'law.json', { type: 'application/json' }));
}

/** JSON text for a snapshot, writing a real `-0` literal (JSON.stringify would print 0). */
function jsonText(snapshot: unknown): string {
  const text = JSON.stringify(snapshot, (_k, v) => (Object.is(v, -0) ? '__NEG0__' : v));
  return text.replace(/"__NEG0__"/g, '-0');
}
const fileOf = (snapshot: unknown) => new File([jsonText(snapshot)], 'bad.json', { type: 'application/json' });

// ---------- reference mutation table ----------

const DEL = Symbol('delete');
type Mutation = { path: (string | number)[]; del?: string; bad: unknown; label: string };

function badValues(d: unknown): unknown[] {
  if (typeof d === 'number') return [-0, null, NaN, Infinity, -Infinity, '1', true];
  if (typeof d === 'boolean') return [null, 'true', 0];
  if (typeof d === 'string') return [null, 5, true];
  if (Array.isArray(d)) {
    const out: unknown[] = [null, 'x', d.concat([d.length ? d[0] : 0])];
    if (d.length) out.push(d.slice(0, -1));
    return out;
  }
  if (d !== null && typeof d === 'object') return [null, 5];
  return [];
}

function walk(d: unknown, path: (string | number)[], out: Mutation[]) {
  if (path.length) for (const bad of badValues(d)) out.push({ path, bad, label: `${path.join('.')} = ${Object.is(bad, -0) ? '-0' : String(bad)}` });
  if (Array.isArray(d)) d.forEach((c, i) => walk(c, [...path, i], out));
  else if (d !== null && typeof d === 'object') {
    for (const [k, v] of Object.entries(d)) {
      if (path.length >= 1) out.push({ path, del: k, bad: DEL, label: `${path.join('.')} missing ${k}` });
      walk(v, [...path, k], out);
    }
  }
}

function setAt(root: Record<string, unknown>, m: Mutation): Record<string, unknown> {
  const clone = JSON.parse(JSON.stringify(root)) as Record<string, unknown>;
  let cur: any = clone;
  const path = m.path;
  if (m.del !== undefined) {
    for (const p of path) cur = cur[p];
    delete cur[m.del];
    return clone;
  }
  for (const p of path.slice(0, -1)) cur = cur[p];
  cur[path[path.length - 1]] = m.bad;
  return clone;
}

const nearestName = (m: Mutation): string => {
  const names = m.path.filter((p): p is string => typeof p === 'string');
  return names[names.length - 1];
};

type Bad = { label: string; name: string; snapshot: Record<string, unknown> };

function paramMutations(): Bad[] {
  const ms: Mutation[] = [];
  walk(VALID_PARAMS, [], ms);
  // Enum fields: strings outside the union are invalid too.
  for (const k of ENUM_KEYS) for (const bad of ['bogus', '']) ms.push({ path: [k], bad, label: `${k} = '${bad}'` });
  const out: Bad[] = [];
  for (const m of ms) {
    const mutated = setAt(VALID_PARAMS, m);
    const top = m.path[0] as string;
    // Decoy: a valid change elsewhere, so partial application would be visible.
    const decoyKey = top === 'hueSpread' ? 'saturationFactor' : 'hueSpread';
    out.push({
      label: `parameters.${m.label}`,
      name: nearestName(m),
      snapshot: {
        schemaVersion: 1,
        parameters: { [decoyKey]: 123.5, [top]: mutated[top] },
      },
    });
  }
  return out;
}

function sliceMutations(): Bad[] {
  const out: Bad[] = [];
  for (const id of SLICE_IDS) {
    const ms: Mutation[] = [];
    walk(SNAPSHOT_DEFAULTS[id], [], ms);
    for (const m of ms) {
      if (m.path.length === 0) continue;
      const mutated = setAt(SNAPSHOT_DEFAULTS[id], m);
      const top = m.path[0] as string;
      out.push({
        label: `sliceStates.${id}.${m.label}`,
        name: nearestName(m),
        snapshot: {
          schemaVersion: 1,
          parameters: { hueSpread: 123.5 },
          sliceStates: { [id]: { [top]: mutated[top] } },
        },
      });
    }
  }
  return out;
}

/**
 * The old flat shape of the two grouped slices (#1307): saved themes in it are rejected, not repaired.
 * Each is a snapshot an old export could contain; the decoy parameter makes partial application visible.
 */
function oldFlatShapes(): Bad[] {
  const flat: Array<[string, Record<string, unknown>]> = [
    ['card, every old field', { padding: 'md', headerStyle: 'bordered', headerBorderWidth: 'hairline' }],
    ['card, one old field', { headerStyle: 'flush' }],
    ['card, valid group plus an old field', { spacing: { padding: 'md' }, headerStyle: 'flush' }],
    ['table, every old field', { density: 'md', borderStyle: 'horizontal', borderWidth: 'hairline', stripedRows: true }],
    ['table, one old field', { borderStyle: 'grid' }],
    ['table, an old flat string where the density group now is', { density: 'xl' }],
    // #1308 step 5 (B2, T30): the six container slices.
    ['accordion, every old field', { headerPadding: 'md', borderWidth: 'hairline', itemGap: 'sm', variant: 'cards', panelAnimation: 'slide-fade' }],
    ['accordion, one old field', { variant: 'ghost' }],
    ['collapsible, the old padding', { padding: 'md' }],
    ['tab, every old field', { size: 'md', variant: 'pills', activeSubtheme: 'primary', activeBorderWidth: 'hairline', panelTransition: 'fade' }],
    ['tab, one old field', { panelTransition: 'none' }],
    ['stepper, every old field', { size: 'md', stepTransition: 'slide' }],
    ['stepper, an old flat string where the size group now is', { size: 'lg' }],
    ['appshell, the old density', { density: 'md' }],
    ['sidebar, the old item gap', { itemGap: 'sm' }],
  ];
  return flat.map(([what, patch]) => {
    const id = what.slice(0, what.indexOf(','));
    return {
      label: `old flat shape: ${what}`,
      name: id,
      snapshot: { schemaVersion: 1, parameters: { hueSpread: 123.5 }, sliceStates: { [id]: patch } },
    };
  });
}

const PARAM_BAD = paramMutations();
const SLICE_BAD = sliceMutations();

const responsiveBad: Bad[] = [];
for (const k of ['paddingMode', 'marginMode', 'cornerRadiusMode']) {
  const invalid: [string, unknown][] = [
    ['missing base', { md: 'md' }],
    ['bad base', { base: 'bogus' }],
    ['bad tier value', { base: 'md', sm: 'bogus' }],
    ['non-string tier', { base: 'md', xl: 3 }],
    ['null base', { base: null }],
  ];
  for (const [what, v] of invalid) {
    responsiveBad.push({
      label: `parameters.${k} responsive ${what}`,
      name: k,
      snapshot: { schemaVersion: 1, parameters: { hueSpread: 123.5, [k]: v } },
    });
  }
}

// ---------- the three entry points ----------

/** Every way the three entry points failed to reject `b` (empty when all three reject it correctly). */
async function problemsFor(b: Bad): Promise<string[]> {
  const problems: string[] = [];
  if (isThemeSnapshotLike(b.snapshot)) problems.push('isThemeSnapshotLike accepted it');
  const t = mount();
  const before = state(t.result);
  let thrown: unknown;
  try {
    act(() => applyThemeSnapshot(t.result.current, b.snapshot as unknown as ThemeSnapshot));
  } catch (e) {
    thrown = e;
  }
  const after = state(t.result);
  t.unmount();
  if (!(thrown instanceof Error)) problems.push('apply did not throw an Error');
  else if (!thrown.message.includes(b.name)) problems.push(`apply message lacks '${b.name}': ${thrown.message}`);
  if (JSON.stringify(after) !== JSON.stringify(before)) problems.push('apply changed provider state');
  const read = await readThemeSnapshotFromFile(fileOf(b.snapshot)).then(
    () => 'accepted',
    () => 'rejected',
  );
  if (read === 'accepted') problems.push('file read accepted it');
  return problems;
}

async function sweep(list: Bad[]) {
  const failures: string[] = [];
  for (const b of list) {
    const p = await problemsFor(b);
    if (p.length) failures.push(`${b.label}: ${p.join('; ')}`);
  }
  expect(failures, `${failures.length} of ${list.length} invalid snapshots were not rejected everywhere`).toEqual([]);
}

// ---------- generators for the valid side ----------

const dbl = (min: number, max: number) =>
  fc.double({ min, max, noNaN: true, noDefaultInfinity: true }).map((x) => (x === 0 ? 0 : x));
const text = fc.string({ unit: 'grapheme' });
const paramGens = {
  baseColor: fc.record({ h: dbl(0, 359.99), s: dbl(0, 100), v: dbl(0, 100) }),
  harmonyMode: fc.constantFrom(...harmony),
  hueSpread: dbl(0, 180),
  darkenLightenFactor: dbl(0.1, 3),
  saturationFactor: dbl(0, 2),
  paddingMode: fc.constantFrom(...padding),
  marginMode: fc.constantFrom(...margin),
  cornerRadiusMode: fc.constantFrom(...radius),
  shadowMode: fc.constantFrom(...shadow),
  isDarkMode: fc.boolean(),
  surfaceContrast: fc.constantFrom('sm' as const, 'md' as const, 'lg' as const),
};
// A grouped slice's leaves are closed enums, so a random string is not a valid leaf (#1307): its groups use testUtils/groupedSliceArbs.
const GROUPED_IDS = SLICE_IDS.filter((id) => globalThemeSliceRegistry.get(id)?.patchSchema);
/** A valid arbitrary for one top-level field of a slice: a group's own arbitrary for a grouped slice, else derived from the default. */
const fieldArb = (id: string, k: string): fc.Arbitrary<unknown> =>
  GROUP_ARBS[id]?.[k]?.map((value) => ({ kind: 'const', value })) ?? likeDefault(DEFAULT_SLICES[id][k]);
/** What a snapshot entry for slice `id` leaves in the state: a grouped slice's constants are the values themselves. */
const asState = (id: string, patch: Record<string, unknown>): Record<string, unknown> =>
  GROUP_ARBS[id] ? Object.fromEntries(Object.entries(patch).map(([k, p]) => [k, (p as { value: unknown }).value])) : patch;
function likeDefault(d: unknown): fc.Arbitrary<unknown> {
  if (typeof d === 'boolean') return fc.boolean();
  if (typeof d === 'number') return dbl(-1e6, 1e6);
  if (typeof d === 'string') return text;
  if (Array.isArray(d)) return fc.tuple(...d.map(likeDefault));
  if (d !== null && typeof d === 'object') {
    return fc.record(Object.fromEntries(Object.entries(d).map(([k, v]) => [k, likeDefault(v)])));
  }
  return fc.constant(d);
}
const fullSlices = fc.record(
  Object.fromEntries(
    SLICE_IDS.map((id) => [
      id,
      fc.record(Object.fromEntries(withoutUnits(id, Object.keys(DEFAULT_SLICES[id])).map((k) => [k, fieldArb(id, k)]))) as fc.Arbitrary<Record<string, unknown>>,
    ]),
  ),
);
const partialSlices = fc.record(
  Object.fromEntries(
    SLICE_IDS.map((id) => [
      id,
      fc.record(
        Object.fromEntries(withoutUnits(id, Object.keys(DEFAULT_SLICES[id])).map((k) => [k, fieldArb(id, k)])),
        { requiredKeys: [] },
      ),
    ]),
  ),
  { requiredKeys: [] },
);
const fullParams = fc.record(paramGens);
const partialParams = fc.record(paramGens, { requiredKeys: [] });
const arbitrarySnapshot = fc.record(
  {
    schemaVersion: fc.constant(1 as const),
    name: text,
    savedAt: fc.date({ noInvalidDate: true }).map((d) => d.toISOString()),
    parameters: partialParams,
    sliceStates: partialSlices,
  },
  { requiredKeys: ['schemaVersion'] },
) as unknown as fc.Arbitrary<ThemeSnapshot>;

/** Every number in `v` (deep) replaced by -0. */
function negZero(v: unknown): unknown {
  if (typeof v === 'number') return -0;
  if (Array.isArray(v)) return v.map(negZero);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, c]) => [k, negZero(c)]));
  return v;
}
function negZeroPaths(v: unknown, path = 'snapshot'): string[] {
  if (typeof v === 'number') return Object.is(v, -0) ? [path] : [];
  if (v && typeof v === 'object') return Object.entries(v).flatMap(([k, c]) => negZeroPaths(c, `${path}.${k}`));
  return [];
}

// ---------- laws ----------

// Every property here mounts a ThemeProvider per run. Since #1262 each mount and
// apply also re-parses the [data-ai-domain] stylesheet, about 2 ms in jsdom, so
// the 60-run property passed vitest's 5 s default on CI. That cost is jsdom's,
// not a browser's, and no expected value depends on it.
describe('T30/T31/T32 zod-validated snapshots (seed 20261204)', { timeout: 60_000 }, () => {
  it('sanity: the mutation sweeps are non-trivial', () => {
    expect(SLICE_IDS.length).toBeGreaterThan(10);
    expect(PARAM_BAD.length).toBeGreaterThan(40);
    expect(SLICE_BAD.length).toBeGreaterThan(200);
  });

  // (a)
  it('(a) -0 in any numeric parameter or slice leaf is rejected by isThemeSnapshotLike, apply and file read', async () => {
    const list = [...PARAM_BAD, ...SLICE_BAD].filter((b) => negZeroPaths(b.snapshot).length > 0);
    expect(list.length).toBeGreaterThan(10);
    await sweep(list);
  }, 120_000);

  it('(a) capture of a live provider holding -0 yields 0, then validates and round-trips', async () => {
    const src = mount({
      initialParameters: { ...VALID_PARAMS, hueSpread: -0, baseColor: { h: -0, s: -0, v: 10 } } as never,
      initialSliceStates: negZero(DEFAULT_SLICES) as never,
    });
    // Premise: the live state really holds a -0.
    expect(negZeroPaths({ p: src.result.current.parameters, s: src.result.current.sliceStates }).length).toBeGreaterThan(0);
    const snap = captureThemeSnapshot(src.result.current, 'neg');
    expect(negZeroPaths(snap), 'capture left -0 in the snapshot').toEqual([]);
    expect(Object.is(snap.parameters?.hueSpread, 0)).toBe(true);
    expect(Object.is(snap.parameters?.baseColor?.h, 0)).toBe(true);
    expect(isThemeSnapshotLike(snap)).toBe(true);

    const target = mount();
    act(() => applyThemeSnapshot(target.result.current, snap));
    expect(captureThemeSnapshot(target.result.current, 'neg').parameters).toEqual(snap.parameters);
    expect(captureThemeSnapshot(target.result.current, 'neg').sliceStates).toEqual(snap.sliceStates);
    const back = await throughFile(snap);
    expect(back).toEqual(snap);
    src.unmount();
    target.unmount();
  });

  // (b)
  it('(b) every wrong-typed / null / NaN / Infinity / bad-enum / incomplete / wrong-length parameter is rejected through all three entry points', async () => {
    await sweep(PARAM_BAD);
  }, 120_000);

  it('(b) every wrong-typed / null / NaN / Infinity / incomplete-nested / wrong-length slice leaf is rejected through all three entry points', async () => {
    await sweep(SLICE_BAD);
  }, 120_000);

  it('(b) the old flat shape of a grouped slice is rejected through all three entry points, atomically (#1307)', async () => {
    const list = oldFlatShapes();
    await sweep(list);
    const t = mount();
    const before = state(t.result);
    for (const b of list) {
      expect(() => act(() => applyThemeSnapshot(t.result.current, b.snapshot as unknown as ThemeSnapshot)), b.label).toThrow(Error);
      expect(state(t.result), b.label).toEqual(before);
    }
    t.unmount();
  }, 60_000);

  it('(b) every registered grouped slice has valid-value arbitraries here, and each generated group is accepted', async () => {
    expect(GROUPED_IDS.sort()).toEqual(['accordion', 'alertdialog', 'animation', 'appshell', 'avatar', 'breadcrumb', 'button', 'card', 'carousel', 'chart', 'collapsible', 'combobox', 'commandpalette', 'contextmenu', 'datepicker', 'drawer', 'dropdownmenu', 'fileUpload', 'gallery', 'hoverCard', 'input', 'kbd', 'label', 'livingColor', 'modal', 'popup', 'progress', 'radiogroup', 'rating', 'scrollArea', 'select', 'separator', 'sidebar', 'slider', 'stepper', 'tab', 'table', 'text', 'toast', 'toggle', 'togglecontrol', 'toolbar', 'tooltip', 'tree', 'typography', 'uigroup', 'viewer', 'viewport', 'vumeter']);
    for (const id of GROUPED_IDS) {
      expect(Object.keys(GROUP_ARBS[id]).sort(), id).toEqual(Object.keys(DEFAULT_SLICES[id]).sort());
    }
    // Every run holds one generated patch for every grouped slice, so each slice gets 100 of them. One snapshot
    // per run, not one per slice: the schema is cached (#1416), but a validation still parses every
    // slice's patch, so per-slice calls cost that times the number of slices. A snapshot
    // is rejected whole (T30), so it is accepted only when every slice's patch is.
    const patches = Object.fromEntries(
      GROUPED_IDS.map((id) => [
        id,
        fc.record(Object.fromEntries(withoutUnits(id, Object.keys(GROUP_ARBS[id])).map((k) => [k, fieldArb(id, k)])), { requiredKeys: [] }),
      ]),
    );
    await fc.assert(
      fc.property(fc.record(patches), (sliceStates) => {
        expect(isThemeSnapshotLike({ schemaVersion: 1, sliceStates }), JSON.stringify(sliceStates)).toBe(true);
      }),
      { numRuns: 100 },
    );
  });

  it('(b) a valid ResponsiveModeConfig is accepted for the three *Mode fields', async () => {
    for (const [k, cfg] of [
      ['paddingMode', { base: 'xs', sm: 'md', md: 'xl', lg: 'xs', xl: 'md' }],
      ['marginMode', { base: 'xl' }],
      ['cornerRadiusMode', { base: 'none', md: 'xl' }],
    ] as const) {
      const snap = { schemaVersion: 1, parameters: { [k]: cfg } } as unknown as ThemeSnapshot;
      expect(isThemeSnapshotLike(snap), k).toBe(true);
      const t = mount();
      expect(() => act(() => applyThemeSnapshot(t.result.current, snap)), k).not.toThrow();
      t.unmount();
      expect(await readThemeSnapshotFromFile(fileOf(snap))).toEqual(snap);
    }
  });

  it('(b) an invalid ResponsiveModeConfig is rejected through all three entry points', async () => {
    await sweep(responsiveBad);
  }, 60_000);

  it('(b) non-objects and a wrong schemaVersion are rejected by isThemeSnapshotLike', () => {
    for (const v of [null, undefined, 1, 'x', [], {}, { schemaVersion: 2 }, { schemaVersion: '1' }, { schemaVersion: 1, parameters: null }, { schemaVersion: 1, sliceStates: [] }]) {
      expect(isThemeSnapshotLike(v), JSON.stringify(v)).toBe(false);
    }
  });

  // (c)
  it('(c) rejected apply is atomic even when the same snapshot also names valid changes', async () => {
    // The decoy parameter and (for slice cases) nothing else valid is in the
    // snapshot, so any partial application shows as a changed hueSpread etc.
    const t = mount({ initialParameters: { ...VALID_PARAMS, hueSpread: 10, saturationFactor: 0.5 } as never });
    const before = state(t.result);
    let checked = 0;
    for (const b of [...PARAM_BAD, ...SLICE_BAD, ...responsiveBad, ...oldFlatShapes()]) {
      expect(() => act(() => applyThemeSnapshot(t.result.current, b.snapshot as unknown as ThemeSnapshot)), b.label).toThrow(Error);
      expect(state(t.result), `partial application for ${b.label}`).toEqual(before);
      checked++;
    }
    expect(checked).toBeGreaterThan(250);
    t.unmount();
  }, 120_000);

  it('(c) a snapshot with several valid slices and one bad leaf later in iteration order changes nothing', () => {
    const id = SLICE_IDS[SLICE_IDS.length - 1];
    const good = Object.fromEntries(SLICE_IDS.slice(0, -1).map((s) => [s, JSON.parse(JSON.stringify(SNAPSHOT_DEFAULTS[s]))]));
    const topKey = Object.keys(DEFAULT_SLICES[id]).find((k) => typeof DEFAULT_SLICES[id][k] === 'number');
    const bad = topKey ? { [topKey]: NaN } : { __none__: 1 };
    const t = mount();
    const before = state(t.result);
    const snap = {
      schemaVersion: 1,
      parameters: { isDarkMode: !t.result.current.parameters.isDarkMode, hueSpread: 111 },
      sliceStates: { ...good, [id]: bad },
    } as unknown as ThemeSnapshot;
    if (topKey) {
      expect(() => act(() => applyThemeSnapshot(t.result.current, snap))).toThrow(new RegExp(topKey));
      expect(state(t.result)).toEqual(before);
    }
    t.unmount();
  });

  // (d)
  it('(d) every snapshot the valid generator produces still passes isThemeSnapshotLike, applies, and round-trips through a file', async () => {
    await fc.assert(
      fc.asyncProperty(arbitrarySnapshot, async (snap) => {
        expect(isThemeSnapshotLike(snap)).toBe(true);
        const t = mount();
        act(() => applyThemeSnapshot(t.result.current, snap));
        t.unmount();
        expect(await throughFile(snap)).toEqual(snap);
      }),
      { numRuns: 60 },
    );
  });

  it('(d) captured live snapshots validate and apply(capture(s)) = s', async () => {
    await fc.assert(
      fc.property(fullParams, fullSlices, (parameters, sliceStates) => {
        const src = mount({ initialParameters: parameters as never, initialSliceStates: sliceStates as never });
        const snap = captureThemeSnapshot(src.result.current, 'x');
        expect(isThemeSnapshotLike(snap)).toBe(true);
        const t = mount();
        act(() => applyThemeSnapshot(t.result.current, snap));
        expect(state(t.result)).toEqual(state(src.result));
        src.unmount();
        t.unmount();
      }),
      { numRuns: 25 },
    );
  });

  it('(d) an unknown slice id is accepted, not rejected (every real slice is grouped now and rejects unknown fields: see the old flat shape case)', async () => {
    const id = SLICE_IDS[0];
    const snap = {
      schemaVersion: 1,
      sliceStates: { 'no-such-slice': { whatever: 1, nested: { a: [1, 2] } } },
    } as unknown as ThemeSnapshot;
    expect(isThemeSnapshotLike(snap)).toBe(true);
    const t = mount();
    const before = state(t.result);
    expect(() => act(() => applyThemeSnapshot(t.result.current, snap))).not.toThrow();
    const after = state(t.result);
    // Known fields are untouched. (Whether the unknown id/field is stored or
    // dropped is not asserted: the issue says "ignored" but does not say how.)
    for (const k of Object.keys(before.sliceStates[id])) expect(after.sliceStates[id][k]).toEqual(before.sliceStates[id][k]);
    t.unmount();
    expect(await readThemeSnapshotFromFile(fileOf(snap))).toEqual(snap);
  });

  // (e)
  it('(e) a partial snapshot that omits slice fields is accepted and changes exactly what it names', async () => {
    await fc.assert(
      fc.property(fullParams, fullSlices, partialParams, partialSlices, (parameters, sliceStates, pp, ps) => {
        const t = mount({ initialParameters: parameters as never, initialSliceStates: sliceStates as never });
        const before = state(t.result);
        const expected = JSON.parse(JSON.stringify(before));
        Object.assign(expected.parameters, pp);
        for (const [id, patch] of Object.entries(ps as Record<string, Record<string, unknown>>)) {
          Object.assign(expected.sliceStates[id], asState(id, patch));
        }
        const snap = { schemaVersion: 1, parameters: pp, sliceStates: ps } as unknown as ThemeSnapshot;
        expect(isThemeSnapshotLike(snap)).toBe(true);
        act(() => applyThemeSnapshot(t.result.current, snap));
        expect(state(t.result)).toEqual(JSON.parse(JSON.stringify(expected)));
        t.unmount();
      }),
      { numRuns: 25 },
    );
  });
});
