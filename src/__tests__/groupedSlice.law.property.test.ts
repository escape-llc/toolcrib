/**
 * Spike #1307: the algebra of grouped slices, over the real Card and DataTable slices, fixed seed.
 *  - State is a product of sums; variables are a partition (type-level `AllDisjoint`, runtime registry test).
 *  - Overrides are a monoid acting on state (identity, associativity, action).
 *  - Emission is a homomorphism: emit(apply(s, p)) = emit(s) (+) sparse(p), with no default or theme state in sparse.
 *  - Normalization is an idempotent retraction.
 */
import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { z } from 'zod';
import { globalThemeSliceRegistry, type ThemeSliceContext } from '../theme/slice';
import { ensureThemeSlicesRegistered } from '../theme/registerThemeSlices';
import {
  defineGroup, defineGroupedSlice, assertNever,
  type AllDisjoint, type Disjoint, type GroupedSlice, type GroupDefs,
} from '../theme/groupedSlice';
import { cardGrouped, type CardSliceGroups } from '../components/Card/CardSlice';
import { tableGrouped, type TableSliceGroups } from '../components/DataTable/DataTableSlice';

const cfg = { seed: 20261214, numRuns: 200 } as const;

// ---- compile-time laws -----------------------------------------------------------------------------------------
const cardDisjoint: AllDisjoint<CardSliceGroups> = true;
const tableDisjoint: AllDisjoint<TableSliceGroups> = true;
const pair: Disjoint<'--a', '--b'> = true;
// @ts-expect-error '--a' is in both unions
const overlap: Disjoint<'--a' | '--b', '--b'> = true;

const numberSchema = () => z.number();
const overlapping = defineGroup({ vars: ['--x'], defaultValue: 0, emit: () => ({ '--x': '0' }), normalize: () => 0, schema: numberSchema });
const overlapping2 = defineGroup({ vars: ['--x', '--y'], defaultValue: 0, emit: () => ({ '--x': '0', '--y': '0' }), normalize: () => 0, schema: numberSchema });
// @ts-expect-error two groups own '--x'
defineGroupedSlice({ id: 'bad', name: 'bad', category: 'Containers', groups: { a: overlapping, b: overlapping2 } });
// @ts-expect-error emit must return every owned variable ('--y' missing)
defineGroup({ vars: ['--x', '--y'], defaultValue: 0, emit: () => ({ '--x': '0' }), normalize: () => 0, schema: numberSchema });
// Totality over a sum: a variant nobody handles is a compile error at `assertNever`.
type Sum = { k: 'a' } | { k: 'b' };
export const totalOverSum = (s: Sum) => {
  switch (s.k) {
    case 'a': return 1;
    case 'b': return 2;
    default: return assertNever(s);
  }
};
void [cardDisjoint, tableDisjoint, pair, overlap];

// ---- arbitraries -------------------------------------------------------------------------------------------------
const size5 = fc.constantFrom('xs', 'sm', 'md', 'lg', 'xl' as const);
const width = fc.constantFrom('none', 'hairline', 'xs', 'sm', 'md', 'lg', 'xl' as const);
const cardGroups = {
  spacing: fc.record({ padding: fc.constantFrom('none', 'xs', 'sm', 'md', 'lg', 'xl' as const) }),
  header: fc.oneof(
    fc.constant({ style: 'flush' as const }),
    fc.record({ style: fc.constantFrom('bordered' as const, 'subtle-bg' as const), width }),
  ),
};
const tableGroups = {
  density: fc.record({ step: size5 }),
  lines: fc.oneof(
    fc.constant({ style: 'none' as const }),
    fc.record({ style: fc.constantFrom('horizontal' as const, 'grid' as const), width }),
  ),
  stripes: fc.record({ on: fc.boolean() }),
};
const ctxArb = fc.constantFrom('border', 'surface', undefined).map((separation) => ({ separation }) as unknown as ThemeSliceContext);

interface Case<D extends GroupDefs> {
  name: string;
  slice: GroupedSlice<D>;
  arb: { [K in keyof D]: fc.Arbitrary<unknown> };
}
const CASES = [
  { name: 'card', slice: cardGrouped, arb: cardGroups },
  { name: 'table', slice: tableGrouped, arb: tableGroups },
] as unknown as Case<GroupDefs>[];

describe.each(CASES)('grouped slice laws: $name', ({ slice, arb }) => {
  const stateArb = fc.record(arb as Record<string, fc.Arbitrary<unknown>>) as fc.Arbitrary<never>;
  const patchArb = fc.record(arb as Record<string, fc.Arbitrary<unknown>>, { requiredKeys: [] }) as fc.Arbitrary<never>;

  it('patch monoid: identity, associativity', () => {
    fc.assert(fc.property(patchArb, patchArb, patchArb, (p, q, r) => {
      expect(slice.compose({}, p)).toEqual(p);
      expect(slice.compose(p, {})).toEqual(p);
      expect(slice.compose(slice.compose(p, q), r)).toEqual(slice.compose(p, slice.compose(q, r)));
    }), cfg);
  });

  it('action: apply(apply(s, p), q) = apply(s, p (+) q), and apply(s, {}) = s', () => {
    fc.assert(fc.property(stateArb, patchArb, patchArb, (s, p, q) => {
      expect(slice.apply(slice.apply(s, p), q)).toEqual(slice.apply(s, slice.compose(p, q)));
      expect(slice.apply(s, {})).toEqual(s);
    }), cfg);
  });

  it('emission homomorphism: emit(apply(s, p)) = emit(s) (+) sparse(p)  [the coupled-override law]', () => {
    fc.assert(fc.property(stateArb, patchArb, ctxArb, (s, p, ctx) => {
      expect(slice.emit(slice.apply(s, p), ctx)).toEqual({ ...slice.emit(s, ctx), ...slice.sparse(p, ctx) });
    }), cfg);
  });

  it('sparse needs no default: its keys are exactly the variables of the groups named', () => {
    fc.assert(fc.property(patchArb, (p) => {
      const owned = Object.keys(p as object).flatMap((g) => slice.groups[g].vars);
      expect(Object.keys(slice.sparse(p)).sort()).toEqual([...owned].sort());
    }), cfg);
  });

  it('emit is total: every owned variable of every group is present for every valid state', () => {
    fc.assert(fc.property(stateArb, ctxArb, (s, ctx) => {
      const all = Object.values(slice.groups).flatMap((g) => [...g.vars]).sort();
      expect(Object.keys(slice.emit(s, ctx)).sort()).toEqual(all);
    }), cfg);
  });

  it('normalize: identity on valid values, idempotent on anything, never throws', () => {
    fc.assert(fc.property(stateArb, (s) => {
      expect(slice.normalizeState(s)).toEqual(s);
      for (const g of Object.keys(slice.groups)) expect(slice.groups[g].normalize((s as Record<string, unknown>)[g])).toEqual((s as Record<string, unknown>)[g]);
    }), cfg);
    fc.assert(fc.property(fc.anything(), (x) => {
      const once = slice.normalizeState(x);
      expect(slice.normalizeState(once)).toEqual(once);
      const patch = slice.normalizePatch(x);
      expect(slice.normalizePatch(patch)).toEqual(patch);
    }), cfg);
  });
});

describe('DataTable lines: grid and horizontal differ; surface-mode stripes (T70)', () => {
  it('horizontal draws rows only, grid draws rows and columns, none draws neither', () => {
    const v = (lines: unknown) => tableGrouped.sparse({ lines } as never);
    expect(v({ style: 'horizontal', width: 'hairline' })['--ai-table-column-border']).toBe('none');
    expect(v({ style: 'horizontal', width: 'hairline' })['--ai-table-row-border']).toContain('solid');
    expect(v({ style: 'grid', width: 'hairline' })['--ai-table-column-border']).toContain('solid');
    expect(v({ style: 'none' })).toEqual({ '--ai-table-row-border': 'none', '--ai-table-column-border': 'none' });
  });

  it('in surface mode the stripe variable is only ever "transparent" (stripes off) or unset', () => {
    const ctx = { separation: 'surface' } as unknown as ThemeSliceContext;
    expect(tableGrouped.theme.getCSSVariables(tableGrouped.apply(tableGrouped.defaultState, { stripes: { on: true } }), ctx)['--ai-table-stripe-bg']).toBeUndefined();
    expect(tableGrouped.theme.getCSSVariables(tableGrouped.apply(tableGrouped.defaultState, { stripes: { on: false } }), ctx)['--ai-table-stripe-bg']).toBe('transparent');
  });
});

describe('registry partition: no CSS variable is owned by two groups', () => {
  const grouped = () => {
    ensureThemeSlicesRegistered();
    return globalThemeSliceRegistry.getAll().filter((s) => s.sparseVariables !== undefined);
  };

  it('the grouped slices include card and table', () => {
    expect(grouped().map((s) => s.id)).toEqual(expect.arrayContaining(['card', 'table']));
  });

  it('every variable has exactly one owning group across all grouped slices', () => {
    const owner = new Map<string, string>();
    for (const s of grouped()) {
      for (const [group, vars] of Object.entries(s.fieldVars ?? {})) {
        for (const name of vars as string[]) {
          expect(owner.get(name), `${name} owned by ${owner.get(name)} and ${s.id}.${group}`).toBeUndefined();
          owner.set(name, `${s.id}.${group}`);
        }
      }
    }
  });

  it('every variable a grouped slice emits has an owner', () => {
    for (const s of grouped()) {
      const owned = new Set(Object.values(s.fieldVars ?? {}).flat() as string[]);
      for (const name of Object.keys(s.getCSSVariables(s.defaultState))) expect(owned.has(name), `${s.id}: ${name}`).toBe(true);
    }
  });
});
