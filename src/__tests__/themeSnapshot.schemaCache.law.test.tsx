/**
 * LAWS.md T30 (issue #1416, step 0 contract clauses 2 and 3, as amended by the step 0b rulings).
 *
 * The snapshot schema is cached, so two things must hold for every entry point
 * (`isThemeSnapshotLike`, `describeThemeSnapshotError`, `applyThemeSnapshot`, `readThemeSnapshotFromFile`):
 *  - Clause 3: while the registry is unchanged, a validation after the first calls no slice's `patchSchema`
 *    again (the zero is exact).
 *  - Clause 2: the schema reflects what `getAll()` returns at call time. After a new id is registered, an id is
 *    replaced (to a stricter or a looser `patchSchema`), or a slice is removed through the private map, the
 *    next call validates against the registry as it now stands.
 * Expected values come from the contract: a slice whose `patchSchema` rejects a value makes a snapshot carrying
 * that value invalid (T30: "full schema" is every registered slice's schema); an unknown id is tolerated.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import type { ReactNode } from 'react';
import { ThemeProvider, useTheme } from '../theme/themeContext';
import { globalThemeSliceRegistry } from '../theme/slice';
import type { ThemeSlice } from '../theme/slice';
import { applyThemeSnapshot, describeThemeSnapshotError, isThemeSnapshotLike } from '../theme/themePersistence';
import type { ThemeSnapshot } from '../theme/themePersistence';
import { readThemeSnapshotFromFile } from '../theme/themeFileTransfer';
import { emittingSlice } from './testUtils/slicesBatch9c';

const wrapper = ({ children }: { children: ReactNode }) => <ThemeProvider>{children}</ThemeProvider>;

type Entry = { name: string; valid: (s: unknown) => Promise<boolean> };

function entries(): { list: Entry[]; unmount: () => void } {
  const t = renderHook(() => useTheme(), { wrapper });
  const list: Entry[] = [
    { name: 'isThemeSnapshotLike', valid: async (s) => isThemeSnapshotLike(s) },
    { name: 'describeThemeSnapshotError', valid: async (s) => describeThemeSnapshotError(s) === undefined },
    {
      name: 'applyThemeSnapshot',
      valid: async (s) => {
        try {
          act(() => applyThemeSnapshot(t.result.current, s as ThemeSnapshot));
          return true;
        } catch {
          return false;
        }
      },
    },
    {
      name: 'readThemeSnapshotFromFile',
      valid: async (s) => {
        try {
          await readThemeSnapshotFromFile(new File([JSON.stringify(s)], 't.json', { type: 'application/json' }));
          return true;
        } catch {
          return false;
        }
      },
    },
  ];
  return { list, unmount: t.unmount };
}

const snap = (sliceStates: Record<string, unknown>) => ({ schemaVersion: 1, sliceStates });

const registered = new Set<string>();
function put(id: string, accepts: boolean): ThemeSlice {
  const base = emittingSlice(id, {});
  const slice = { ...base, patchSchema: accepts ? base.patchSchema : (z: Parameters<ThemeSlice['patchSchema']>[0]) => z.never() } as ThemeSlice;
  globalThemeSliceRegistry.register(slice);
  registered.add(id);
  return slice;
}
function removeSlice(id: string) {
  (globalThemeSliceRegistry as unknown as { slices: Map<string, unknown> }).slices.delete(id);
  registered.delete(id);
}

afterEach(() => {
  for (const id of [...registered]) removeSlice(id);
  vi.restoreAllMocks();
});

describe('snapshot schema cache (#1416, T30)', () => {
  it('clause 3: with the registry unchanged, later validations call no slice patchSchema', async () => {
    const { list, unmount } = entries();
    const valid = snap({});
    for (const e of list) await e.valid(valid); // warm-up
    const spies = globalThemeSliceRegistry.getAll().map((s) => vi.spyOn(s, 'patchSchema'));
    expect(spies.length).toBeGreaterThan(30);
    for (let i = 0; i < 5; i++) for (const e of list) expect(await e.valid(valid), e.name).toBe(true);
    const calls = spies.reduce((n, s) => n + s.mock.calls.length, 0);
    expect(calls).toBe(0);
    unmount();
  });

  describe.each(['isThemeSnapshotLike', 'describeThemeSnapshotError', 'applyThemeSnapshot', 'readThemeSnapshotFromFile'])(
    'clause 2 via %s',
    (name) => {
      const run = async (fn: (valid: Entry['valid']) => Promise<void>) => {
        const { list, unmount } = entries();
        try {
          await fn(list.find((e) => e.name === name)!.valid);
        } finally {
          unmount();
        }
      };

      it('(a) a newly registered id is validated by its patchSchema', async () => {
        await run(async (valid) => {
          const s = snap({ 'cache-new': {} });
          expect(await valid(s)).toBe(true); // unknown id tolerated; also the warm-up
          put('cache-new', false);
          expect(await valid(s)).toBe(false);
        });
      });

      it('(b) replacing an id to a slice that rejects, and back to one that accepts, is reflected', async () => {
        await run(async (valid) => {
          const s = snap({ 'cache-swap': {} });
          put('cache-swap', true);
          expect(await valid(s)).toBe(true);
          put('cache-swap', false);
          expect(await valid(s)).toBe(false);
          put('cache-swap', true);
          expect(await valid(s)).toBe(true);
        });
      });

      it('(c) a slice removed through the private map is no longer validated', async () => {
        await run(async (valid) => {
          const s = snap({ 'cache-rm': {} });
          put('cache-rm', false);
          expect(await valid(s)).toBe(false);
          removeSlice('cache-rm');
          expect(await valid(s)).toBe(true);
        });
      });
    },
  );
});
