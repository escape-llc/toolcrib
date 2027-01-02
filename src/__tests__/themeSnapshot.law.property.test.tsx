/**
 * LAWS.md T32 (issue #1080): theme snapshot capture/apply and download/read.
 *
 *  (1) write-then-read: downloadThemeSnapshot -> readThemeSnapshotFromFile gives
 *      back the same snapshot.
 *  (2) apply(capture(s)) = s.
 *  (3) applying `{ schemaVersion: 1 }` (the empty snapshot) changes nothing.
 *  (4) a partial snapshot touches only the parameters / slice fields it names.
 *
 * Sources outside the code:
 *  - Round-trip law: for a serializer/parser pair over a JSON-safe domain,
 *    parse(serialize(x)) = x. The reference for the serialization part is
 *    `JSON.parse(JSON.stringify(x))` (RFC 8259 data model), compared with
 *    deep equality against what the file path returned.
 *  - Identity law for capture/apply: a store restored from its own full dump
 *    equals the original; the empty patch is the identity; a patch changes
 *    exactly the keys it names (oracle: a plain object spread-merge written
 *    here, `{ ...before, ...patch }`, on the generated input).
 *
 * Generators come only from exported types and the public slice registry:
 * the shape of every slice's state is mirrored from its `defaultState` (leaf
 * type by leaf type), the ThemeParameters enums from the exported union types
 * (HarmonyMode, PaddingMode, MarginMode, CornerRadiusMode, ShadowMode).
 *
 * Excluded input classes (JSON cannot carry them; a question for the doc, see
 * the report): `undefined` values (dropped by JSON), NaN / +-Infinity (become
 * null), negative zero (becomes 0), lone surrogates in strings (not UTF-8),
 * and ResponsiveModeConfig objects for the three *Mode parameters (bare mode
 * strings only). Strings inside slice states are arbitrary text, not drawn
 * from that field's own union, because the slice shapes are mirrored, not read.
 *
 * Seed 20261204; run counts keep the file well under 10 s.
 */
import { describe, it, expect, vi } from 'vitest';
import * as fc from 'fast-check';
import { renderHook, act } from '@testing-library/react';
import type { ReactNode } from 'react';
import { ThemeProvider, useTheme } from '../theme/themeContext';
import type { ThemeProviderProps } from '../theme/themeContext';
import { captureThemeSnapshot, applyThemeSnapshot } from '../theme/themePersistence';
import type { ThemeSnapshot } from '../theme/themePersistence';
import { downloadThemeSnapshot, readThemeSnapshotFromFile } from '../theme/themeFileTransfer';
import { GROUP_ARBS, withoutUnits } from './testUtils/groupedSliceArbs';
import type { HarmonyMode } from '../theme/harmonies';
import type { PaddingMode } from '../theme/padding';
import type { MarginMode } from '../theme/margin';
import type { CornerRadiusMode } from '../theme/radius';
import type { ShadowMode } from '../theme/shadow';

fc.configureGlobal({ seed: 20261204 });

// ---------- generators ----------

const harmony: HarmonyMode[] = ['monochromatic', 'analogous', 'split-complementary', 'triadic', 'tetradic'];
const padding: PaddingMode[] = ['none', 'xs', 'sm', 'md', 'lg', 'xl'];
const margin: MarginMode[] = ['none', 'xs', 'sm', 'md', 'lg', 'xl'];
const radius: CornerRadiusMode[] = ['none', 'xs', 'sm', 'md', 'lg', 'xl'];
const shadow: ShadowMode[] = ['none', 'sm', 'md', 'lg'];

const dbl = (min: number, max: number) =>
  fc.double({ min, max, noNaN: true, noDefaultInfinity: true }).map((x) => (x === 0 ? 0 : x)); // no -0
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

/** Generator mirroring the shape of `d` with fresh JSON-safe leaves. */
function likeDefault(d: unknown): fc.Arbitrary<unknown> {
  if (typeof d === 'boolean') return fc.boolean();
  if (typeof d === 'number') return dbl(-1e6, 1e6);
  if (typeof d === 'string') return text;
  if (Array.isArray(d)) return fc.tuple(...d.map(likeDefault));
  if (d !== null && typeof d === 'object') {
    return fc.record(Object.fromEntries(Object.entries(d).map(([k, v]) => [k, likeDefault(v)])));
  }
  return fc.constant(d); // null (undefined is reported below)
}

function wrapper(props: Omit<ThemeProviderProps, 'children'>) {
  return ({ children }: { children: ReactNode }) => <ThemeProvider {...props}>{children}</ThemeProvider>;
}
function mount(props: Omit<ThemeProviderProps, 'children'> = {}) {
  return renderHook(() => useTheme(), { wrapper: wrapper(props) });
}

// Slice ids and default states come from the live context (public surface).
const defaults = mount();
const DEFAULT_SLICES = defaults.result.current.sliceStates as unknown as Record<string, Record<string, unknown>>;
const SLICE_IDS = Object.keys(DEFAULT_SLICES);
defaults.unmount();

const undefinedLeaves: string[] = [];
(function scan(v: unknown, path: string) {
  if (v === undefined) undefinedLeaves.push(path);
  else if (v && typeof v === 'object') for (const [k, c] of Object.entries(v)) scan(c, `${path}.${k}`);
})(DEFAULT_SLICES, 'sliceStates');

/** A valid arbitrary for one top-level field of a slice: a grouped slice's group has its own (its leaves are closed enums, #1307), else mirrored from the default. */
// A grouped slice's snapshot entry is a patch per group: here a constant (`asState` reads the value back).
const fieldArb = (id: string, k: string): fc.Arbitrary<unknown> =>
  GROUP_ARBS[id]?.[k]?.map((value) => ({ kind: 'const', value })) ?? likeDefault(DEFAULT_SLICES[id][k]);
/** What a snapshot entry for slice `id` leaves in the state: a grouped slice's constants are the values themselves. */
const asState = (id: string, patch: Record<string, unknown>): Record<string, unknown> =>
  GROUP_ARBS[id] ? Object.fromEntries(Object.entries(patch).map(([k, p]) => [k, (p as { value: unknown }).value])) : patch;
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
        Object.fromEntries(withoutUnits(id, Object.keys(DEFAULT_SLICES[id] ?? {})).map((k) => [k, fieldArb(id, k)])),
        { requiredKeys: [] },
      ),
    ]),
  ),
  { requiredKeys: [] },
);
const fullParams = fc.record(paramGens);
const partialParams = fc.record(paramGens, { requiredKeys: [] });

const arbitrarySnapshot: fc.Arbitrary<ThemeSnapshot> = fc.record(
  {
    schemaVersion: fc.constant(1 as const),
    name: text,
    savedAt: fc.date({ noInvalidDate: true }).map((d) => d.toISOString()),
    parameters: partialParams,
    sliceStates: partialSlices,
  },
  { requiredKeys: ['schemaVersion'] },
) as unknown as fc.Arbitrary<ThemeSnapshot>;

// ---------- helpers ----------

type Live = ReturnType<typeof mount>['result'];
const state = (r: Live) =>
  JSON.parse(JSON.stringify({ parameters: r.current.parameters, sliceStates: r.current.sliceStates }));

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

// ---------- laws ----------

describe('T32 theme snapshot laws (property, seed 20261204)', () => {
  it('generator sanity: default slice states contain no undefined leaves (JSON would drop them)', () => {
    expect(SLICE_IDS.length).toBeGreaterThan(10);
    expect(undefinedLeaves).toEqual([]);
  });

  it('(1) download then read returns the snapshot, equal to the JSON.parse(JSON.stringify) reference', async () => {
    await fc.assert(
      fc.asyncProperty(arbitrarySnapshot, async (snap) => {
        const back = await throughFile(snap);
        expect(back).toEqual(JSON.parse(JSON.stringify(snap)));
        expect(back).toEqual(snap);
      }),
      { numRuns: 100 },
    );
  });

  it('(1) a captured live snapshot survives download then read', async () => {
    await fc.assert(
      fc.asyncProperty(fullParams, fullSlices, async (parameters, sliceStates) => {
        const { result, unmount } = mount({
          initialParameters: parameters as never,
          initialSliceStates: sliceStates as never,
        });
        const snap = captureThemeSnapshot(result.current, 'law');
        const back = await throughFile(snap);
        unmount();
        expect(back).toEqual(snap);
      }),
      { numRuns: 25 },
    );
  });

  it('(2) apply(capture(s)) = s, onto a fresh provider and onto the same one after mutation', async () => {
    await fc.assert(
      fc.property(fullParams, fullSlices, partialParams, partialSlices, (parameters, sliceStates, junkP, junkS) => {
        const source = mount({ initialParameters: parameters as never, initialSliceStates: sliceStates as never });
        const snap = captureThemeSnapshot(source.result.current);
        const expected = state(source.result);

        const target = mount();
        act(() => applyThemeSnapshot(target.result.current, snap));
        expect(state(target.result)).toEqual(expected);

        // Same instance: scribble with an unrelated partial snapshot, then restore.
        act(() => applyThemeSnapshot(source.result.current, { schemaVersion: 1, parameters: junkP as never, sliceStates: junkS as never }));
        act(() => applyThemeSnapshot(source.result.current, snap));
        expect(state(source.result)).toEqual(expected);

        source.unmount();
        target.unmount();
      }),
      { numRuns: 25 },
    );
    // 50 provider mounts: 4 s locally under coverage, about 2.6x that on the CI coverage runner (#1332).
  }, 30_000);

  it('(3) applying the empty snapshot changes nothing', async () => {
    await fc.assert(
      fc.property(fullParams, fullSlices, (parameters, sliceStates) => {
        const t = mount({ initialParameters: parameters as never, initialSliceStates: sliceStates as never });
        const before = state(t.result);
        act(() => applyThemeSnapshot(t.result.current, { schemaVersion: 1 }));
        expect(state(t.result)).toEqual(before);
        act(() => applyThemeSnapshot(t.result.current, { schemaVersion: 1, parameters: {}, sliceStates: {} }));
        expect(state(t.result)).toEqual(before);
        t.unmount();
      }),
      { numRuns: 25 },
    );
  });

  it('(4) a partial snapshot changes exactly the parameters and slice fields it names', async () => {
    await fc.assert(
      fc.property(fullParams, fullSlices, partialParams, partialSlices, (parameters, sliceStates, pp, ps) => {
        const t = mount({ initialParameters: parameters as never, initialSliceStates: sliceStates as never });
        const before = state(t.result);

        // Oracle: spread-merge written here, one level deep per slice.
        const expected = JSON.parse(JSON.stringify(before));
        Object.assign(expected.parameters, pp);
        for (const [id, patch] of Object.entries(ps as Record<string, Record<string, unknown>>)) {
          Object.assign(expected.sliceStates[id], asState(id, patch));
        }

        act(() => applyThemeSnapshot(t.result.current, { schemaVersion: 1, parameters: pp as never, sliceStates: ps as never }));
        expect(state(t.result)).toEqual(JSON.parse(JSON.stringify(expected)));
        t.unmount();
      }),
      { numRuns: 25 },
    );
  });
});
