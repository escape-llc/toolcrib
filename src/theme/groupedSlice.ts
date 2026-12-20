import type { ZodType } from 'zod';
import type { ThemeSlice,ThemeSliceCategory, ThemeSliceContext } from './slice';
import type { Css, VarKind } from './cssKinds';
import type { Env, Factor } from './factors';
import { groupBlocks, type MediaBlock } from './sections';
import { keep, patchOps, setTo, shift as shiftPatch, type Chain, type ChainPatch, type FiberPatch, type Patch, type PatchedGroup, type PatchOps, type SumPatch, type SumPatches, type Zod } from './patchAlgebra';
import type { SumCase } from './groups/sumGroup';

/**
 * Grouped slices. A slice's state is a product of groups
 * (`SliceState = prod_g G_g`); each group `G_g` is a sum (a discriminated
 * union) or a single record, owns a closed union of CSS variable names
 * `V_g`, and emits ALL of them from its value alone. Groups are the unit of
 * override, so a partial override can never mix one field of the theme with a
 * default for a coupled sibling.
 *
 * A slice PATCH is a product of group patches (`patchAlgebra.ts`): each group's patch is the identity, a
 * constant, or (a chain group only) a clamped shift, all endomorphisms of the group's value. Every theme
 * operation is a list of `Move`s (the free monoid), interpreted by `run` into a patch.
 *
 * Laws (see src/__tests__/groupedSlice.law.property.test.ts and moves.law.property.test.ts):
 *  - the `V_g` of one slice are pairwise disjoint (type-checked, `AllDisjoint`);
 *  - `emit` is total over each sum (`assertNever`) and returns every `V_g`;
 *  - patches are a monoid under group-wise composition, acting on state;
 *  - emission is a homomorphism: `emit(apply(s, p)) = emit(s) (+) sparse(s, p)`;
 *  - `run(xs ++ ys) = run(ys) . run(xs)`, and `apply(s, compile(ms))` is the moves applied one by one;
 *  - `normalize` is an idempotent retraction onto valid values.
 */

/**
 * What an editor needs to draw one group, as plain data; it carries no text for people. A `field` is the key of the
 * group's value, or `null` when the value is the bare thing (`leafGroup`). `custom` means the group does not say.
 */
export type GroupControl =
  | { readonly type: 'choice'; readonly field: string | null; readonly options: readonly string[] }
  /** `values` are the chain positions, in chain order. */
  | { readonly type: 'step'; readonly field: string | null; readonly values: readonly string[] }
  | { readonly type: 'number'; readonly field: string | null; readonly min: number; readonly max: number }
  | { readonly type: 'edge'; readonly widths: readonly string[] }
  | { readonly type: 'sum'; readonly tag: string; readonly cases: readonly { readonly tag: string | boolean; readonly fields: Readonly<Record<string, GroupControl>> }[] }
  | { readonly type: 'tier'; readonly values: readonly string[] }
  | { readonly type: 'unit' }
  | { readonly type: 'custom' };

/** A group: owns the variables `V`, holds a value of type `G`. A `null` variable means "deliberately not written" (e.g. surface mode paints it from a level). */
export interface Group<G, V extends string, Ch extends boolean = false, R = Record<V, string | null>> {
  /** Runtime list of the variables this group owns; its element type IS `V`. */
  readonly vars: readonly V[];
  /** The kind of each variable; `other` where the group does not declare one. */
  readonly kinds: Readonly<Record<V, VarKind>>;
  /** The editor control the group describes. */
  readonly control: GroupControl;
  readonly defaultValue: G;
  /**
   * Total over `G`; the return type forces every owned variable to be present. `R` is that record: `Record<V, string | null>`
   * for a group that erases its kinds, and a record of `Css<K>` per variable for a builder that keeps them
   * (`constGroup`, `sumGroup`, `roleFillGroup`, `edgeGroup`, `defineKindedGroup`).
   */
  readonly emit: (value: G, ctx?: ThemeSliceContext) => R;
  /**
   * The factors of the environment (`factors.ts`) the group's themed value varies over: its support. Empty for a
   * constant group. `emit(value)` is `emitAt(value, e)` at the default point of `E`.
   */
  readonly support: readonly Factor[];
  /**
   * The group's variables at the point `e` of the environment; it reads only the factors of `support`, so with an
   * empty support it is `emit(value)` at every `e`. The emitter turns it into the root sheet's rules (`sections.ts`).
   */
  readonly emitAt: (value: G, e: Env, ctx?: ThemeSliceContext) => R;
  /** Idempotent retraction `unknown -> G`: the identity on a valid value, the default's data for anything else. Never throws. */
  readonly normalize: (input: unknown) => G;
  /**
   * Strict schema of a valid `G` (a persisted theme is checked against it; unknown keys are rejected, nothing is repaired).
   * A builder, not a value, so no zod call runs at import time (tree-shaking).
   */
  readonly schema: (z: Zod) => ZodType<G>;
  /** The order of a chain group (a step ladder); `undefined` for every other group. Only a chain group may carry a `shift` patch. */
  readonly chain: Ch extends true ? Chain<G> : undefined;
  /** Only a sum group (`sumGroup`): its patches act per fiber, so the tag is invariant. Absent for every other group. */
  readonly patches?: SumPatches<G>;
}

type GroupInput<G, V extends string, R extends Record<V, string | null> = Record<V, string | null>> = Omit<Group<G, V, false, R>, 'chain' | 'patches' | 'support' | 'emitAt' | 'kinds' | 'control'> &
  Partial<Pick<Group<G, V, false, R>, 'support' | 'emitAt' | 'kinds' | 'control'>>;

/** The defaults filled in: a group with no support is constant, so `emitAt` is `emit` at every point. */
function withSupport<G, V extends string, R extends Record<V, string | null>>(group: GroupInput<G, V, R>) {
  return {
    ...group,
    support: group.support ?? [],
    kinds: group.kinds ?? (Object.fromEntries(group.vars.map((v) => [v, 'other'])) as Record<V, VarKind>),
    control: group.control ?? ({ type: 'custom' } as const),
    emitAt: group.emitAt ?? ((value: G, _e: Env, ctx?: ThemeSliceContext) => group.emit(value, ctx)),
  };
}

/** Declares a group; `V` is inferred as the literal union of `vars`. */
export function defineGroup<G, const V extends string, R extends Record<V, string | null> = Record<V, string | null>>(group: GroupInput<G, V, R>): Group<G, V, false, R> {
  return { ...withSupport(group), chain: undefined };
}

/** Declares a chain group: its value is a position on `chain`, so patches may shift it. */
export function defineChainGroup<G, const V extends string, R extends Record<V, string | null> = Record<V, string | null>>(group: GroupInput<G, V, R>, chain: Chain<G>): Group<G, V, true, R> {
  return { ...withSupport(group), chain };
}

// ---- phantom kinds ---------------------------------------------------------------------------------

/** A group's variable declaration: each owned variable and its kind. */
export type VarKinds = Readonly<Record<string, VarKind>>;
/** What `emit` must return for a declaration: every variable, at its declared kind (or `null`, not written). */
export type KindedVars<K extends VarKinds> = { [V in keyof K]: Css<K[V]> | null };

interface KindedInput<G, K extends VarKinds> {
  readonly vars: K;
  /** The default is `custom`. */
  readonly control?: GroupControl;
  readonly defaultValue: G;
  readonly emit: (value: G, ctx?: ThemeSliceContext) => KindedVars<K>;
  readonly normalize: (input: unknown) => G;
  readonly schema: (z: Zod) => ZodType<G>;
  /** The factors the value varies over; empty (the default) for a constant group. */
  readonly support?: readonly Factor[];
  /** The variables at one point of the environment; the default is `emit` at every point. */
  readonly emitAt?: (value: G, e: Env, ctx?: ThemeSliceContext) => KindedVars<K>;
}

/**
 * `defineGroup` with the variables declared as `{ [var]: kind }`. `emit` is then typed so each variable gets a
 * value of its own kind: a color cannot be written to a length variable. Given a `chain`, the group is a chain group.
 */
export function defineKindedGroup<G, const K extends VarKinds>(group: KindedInput<G, K>): Group<G, keyof K & string, false, KindedVars<K>>;
export function defineKindedGroup<G, const K extends VarKinds>(group: KindedInput<G, K>, chain: Chain<G>): Group<G, keyof K & string, true, KindedVars<K>>;
export function defineKindedGroup<G, const K extends VarKinds>(group: KindedInput<G, K>, chain?: Chain<G>): Group<G, keyof K & string, boolean, KindedVars<K>> {
  const plain = {
    vars: Object.keys(group.vars) as (keyof K & string)[],
    kinds: group.vars as Record<keyof K & string, VarKind>,
    control: group.control,
    defaultValue: group.defaultValue,
    emit: group.emit,
    normalize: group.normalize,
    schema: group.schema,
    support: group.support,
    emitAt: group.emitAt,
  };
  return (chain ? defineChainGroup<G, keyof K & string, KindedVars<K>>(plain, chain) : defineGroup<G, keyof K & string, KindedVars<K>>(plain)) as Group<G, keyof K & string, boolean, KindedVars<K>>;
}

/** Exhaustiveness guard for a switch over a group's tag: a new variant nobody handles is a compile error. */
export function assertNever(x: never): never {
  throw new Error(`Unhandled group variant: ${JSON.stringify(x)}`);
}

export type GroupDefs = Record<string, Group<any, string, boolean, any>>;
export type GroupValue<T> = T extends Group<infer G, any, any, any> ? G : never;
export type GroupVars<T> = T extends Group<any, infer V, any, any> ? V : never;
/** What a group's `emit` returns: each owned variable at its kind, or `string` where the group erases it. */
export type GroupEmit<T> = T extends Group<any, any, any, infer R> ? R : never;
/** `true` for a chain group. */
export type IsChain<T> = T extends { readonly chain: Chain<any> } ? true : false;

/** The slice state: one value per group. */
export type SliceState<D extends GroupDefs> = { [K in keyof D]: GroupValue<D[K]> };
/** `true` for a sum group (it carries `patches`). */
export type IsSum<T> = T extends { readonly patches: SumPatches<any> } ? true : false;
type CaseChainFields<X> = X extends SumCase<any, infer F> ? { [P in keyof F & string]: IsChain<F[P]> extends true ? P : never }[keyof F & string] : never;
/** The names of the fields that are a chain in at least one fiber of a sum group; `never` for any other group. */
export type SumChainFields<T> = T extends { readonly cases: infer C extends readonly SumCase[] } ? CaseChainFields<C[number]> : never;
/** The names of the sum groups of `D` with a chain field in some fiber. */
export type SumShiftKeys<D extends GroupDefs> = { [K in keyof D & string]: [SumChainFields<D[K]>] extends [never] ? never : K }[keyof D & string];

/**
 * The patch of one group: the identity or a constant, plus a clamped shift for a chain group (and only for one),
 * or, for a sum group, a fiberwise patch (never a bare shift).
 */
export type GroupPatch<T> = IsSum<T> extends true ? SumPatch<GroupValue<T>> : IsChain<T> extends true ? ChainPatch<GroupValue<T>> : Patch<GroupValue<T>>;
/** An override: any subset of the groups, each an endomorphism of that group's value. */
export type SlicePatch<D extends GroupDefs> = { [K in keyof D]?: GroupPatch<D[K]> };
/** Every variable the slice owns. */
export type SliceVars<D extends GroupDefs> = { [K in keyof D]: GroupVars<D[K]> }[keyof D];
/** The names of the chain groups of `D`. */
export type ChainKeys<D extends GroupDefs> = { [K in keyof D & string]: IsChain<D[K]> extends true ? K : never }[keyof D & string];

/** One theme operation on one slice: the free monoid is `Move<D>[]`. `shift` exists for chain groups only. */
export type Move<D extends GroupDefs> =
  | { [K in keyof D & string]: { readonly kind: 'set'; readonly group: K; readonly value: GroupValue<D[K]> } }[keyof D & string]
  | { [K in ChainKeys<D>]: { readonly kind: 'shift'; readonly group: K; readonly by: number } }[ChainKeys<D>]
  | { [K in SumShiftKeys<D>]: { readonly kind: 'shift'; readonly group: K; readonly by: number; readonly field: SumChainFields<D[K]> } }[SumShiftKeys<D>]
  | { [K in keyof D & string]: { readonly kind: 'reset'; readonly group: K } }[keyof D & string]
  | { readonly kind: 'resetAll' };

/** The constructors of a slice's moves; `shift` only accepts a chain group's name, or a sum group's name with one of its chain fields. */
export interface MoveBuilders<D extends GroupDefs> {
  set<K extends keyof D & string>(group: K, value: GroupValue<D[K]>): Move<D>;
  shift<K extends ChainKeys<D>>(group: K, by: number): Move<D>;
  shift<K extends SumShiftKeys<D>>(group: K, by: number, field: SumChainFields<D[K]>): Move<D>;
  reset<K extends keyof D & string>(group: K): Move<D>;
  resetAll(): Move<D>;
}

/** `true` when `A` and `B` share no member. */
export type Disjoint<A extends string, B extends string> = [Extract<A, B>] extends [never] ? true : false;
type Overlap<D extends GroupDefs> = {
  [A in keyof D]: { [B in keyof D]: A extends B ? never : Extract<GroupVars<D[A]>, GroupVars<D[B]>> }[keyof D];
}[keyof D];
/** `true` when no variable is owned by two groups of `D`. */
export type AllDisjoint<D extends GroupDefs> = [Overlap<D>] extends [never] ? true : false;

/** Variable values; `null` is "not written". */
export type GroupedVars<D extends GroupDefs> = Record<SliceVars<D>, string | null>;

export interface GroupedSlice<D extends GroupDefs> {
  readonly id: string;
  readonly groups: D;
  readonly defaultState: SliceState<D>;
  /** `(x)_g emit_g(s_g)`: every owned variable, in one product. */
  emit(state: SliceState<D>, ctx?: ThemeSliceContext): GroupedVars<D>;
  /** Only the groups the patch names, each emitted from the patch resolved against `state` (a shift is relative to it). */
  sparse(state: SliceState<D>, patch: SlicePatch<D>, ctx?: ThemeSliceContext): Partial<GroupedVars<D>>;
  /** The action of a patch on a state. */
  apply(state: SliceState<D>, patch: SlicePatch<D>): SliceState<D>;
  /** Group-wise composition of patches, left first: identity `{}`, associative, canonical (an `id` group is an absent key). */
  compose(...patches: SlicePatch<D>[]): SlicePatch<D>;
  /** A partial STATE (an initial value) to a full valid state. */
  normalizeState(input: unknown): SliceState<D>;
  /** Untrusted input (a saved theme) to a canonical patch; never throws. */
  normalizePatch(input: unknown): SlicePatch<D>;
  /** The constant patch that sets every group to `state`'s value. */
  statePatch(state: SliceState<D>): SlicePatch<D>;
  readonly moves: MoveBuilders<D>;
  /** `run(moves)(patch)` folds the moves over a patch; `run(xs ++ ys) = run(ys) . run(xs)`. */
  run(moves: readonly Move<D>[]): (patch: SlicePatch<D>) => SlicePatch<D>;
  /** `run(moves)` from the identity. */
  compile(moves: readonly Move<D>[]): SlicePatch<D>;
  /** The moves applied to a state one by one; `reset` returns a group to the BASE state's value. Equals `apply(base, compile(moves))`. */
  applyMoves(base: SliceState<D>, moves: readonly Move<D>[]): SliceState<D>;
  /** The adapter that registers in `globalThemeSliceRegistry`. */
  readonly theme: ThemeSlice<SliceState<D>, Record<string, string>, SlicePatch<D>>;
}

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const dropNull = (vars: Record<string, string | null>): Record<string, string> => {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(vars)) if (v !== null) out[k] = v;
  return out;
};

type AnyPatch = ChainPatch<unknown> | FiberPatch;
type Untyped = Record<string, AnyPatch | undefined>;

/**
 * The way a theme slice is authored: a product of groups. Register its `.theme` in `globalThemeSliceRegistry`.
 * @barrelExport
 */
export function defineGroupedSlice<D extends GroupDefs>(def: {
  id: string;
  name: string;
  category: ThemeSliceCategory;
  /** Compile error when two groups own the same variable. */
  groups: D & ([Overlap<D>] extends [never] ? unknown : { 'variable owned by two groups': Overlap<D> });
}): GroupedSlice<D> {
  const groups = def.groups as D;
  const keys = Object.keys(groups) as (keyof D & string)[];
  const defaultState = Object.fromEntries(keys.map((k) => [k, groups[k].defaultValue])) as SliceState<D>;
  // A sum group brings its own fiberwise algebra; every other group has the one `patchOps` derives from its chain.
  const ops = Object.fromEntries(keys.map((k) => [k, groups[k].patches?.ops ?? patchOps(groups[k] as PatchedGroup<unknown>)])) as unknown as Record<string, PatchOps<unknown, AnyPatch>>;
  const chainKeys = keys.filter((k) => groups[k].chain !== undefined);
  const spacingFields = keys.flatMap((group) => (groups[group].patches?.chainFields ?? []).filter((f) => f.axis === 'spacing').map((f) => ({ group, field: f.field })));
  /** The patch one shift move denotes: a clamped shift, or, on a sum, the fiberwise shift of one field. */
  const shiftOf = (m: { group: string; by: number; field?: string }): AnyPatch =>
    m.field !== undefined ? (groups[m.group].patches?.shiftField(m.field, m.by) ?? keep) : shiftPatch(m.by);

  /** The named, non-identity groups of a patch. */
  const named = (patch: SlicePatch<D>) => keys.filter((k) => (patch as Untyped)[k] !== undefined && (patch as Untyped)[k]!.kind !== 'id');

  const emit: GroupedSlice<D>['emit'] = (state, ctx) =>
    Object.assign({}, ...keys.map((k) => groups[k].emit(state[k], ctx))) as GroupedVars<D>;
  const act = (value: unknown, k: string, p: AnyPatch) => ops[k].act(value, p);
  const sparse: GroupedSlice<D>['sparse'] = (state, patch, ctx) =>
    Object.assign({}, ...named(patch).map((k) => groups[k].emit(act(state[k], k, (patch as Untyped)[k]!), ctx))) as Partial<GroupedVars<D>>;
  const compose: GroupedSlice<D>['compose'] = (...patches) =>
    patches.reduce<Untyped>((acc, p) => {
      const out: Untyped = { ...acc };
      for (const k of keys) {
        const x = (p as Untyped)[k];
        if (x === undefined) continue;
        const r = ops[k].then(acc[k] ?? keep, x);
        if (r.kind === 'id') delete out[k];
        else out[k] = r;
      }
      return out;
    }, {}) as SlicePatch<D>;
  const apply: GroupedSlice<D>['apply'] = (state, patch) => {
    const out = { ...state } as Record<string, unknown>;
    for (const k of named(patch)) out[k] = act(state[k], k, (patch as Untyped)[k]!);
    return out as SliceState<D>;
  };
  const normalizePartialState = (input: unknown): Record<string, unknown> => {
    const out: Record<string, unknown> = {};
    if (isRecord(input)) for (const k of keys) if (input[k] !== undefined) out[k] = groups[k].normalize(input[k]);
    return out;
  };
  const normalizeState: GroupedSlice<D>['normalizeState'] = (input) => ({ ...defaultState, ...normalizePartialState(input) }) as SliceState<D>;
  const normalizePatch: GroupedSlice<D>['normalizePatch'] = (input) => {
    const out: Untyped = {};
    if (isRecord(input)) {
      for (const k of keys) {
        if (input[k] === undefined) continue;
        const p = ops[k].parse(input[k]);
        if (p.kind !== 'id') out[k] = p;
      }
    }
    return out as SlicePatch<D>;
  };
  // Canonical: a unit group's constant is the identity (an absent key), so the patch is in normal form.
  const statePatch: GroupedSlice<D>['statePatch'] = (state) =>
    Object.fromEntries(keys.map((k) => [k, ops[k].canon(setTo(state[k]))]).filter(([, p]) => (p as AnyPatch).kind !== 'id')) as SlicePatch<D>;

  // ---- moves: the free monoid, interpreted into patches ----
  const moves: MoveBuilders<D> = {
    set: (group, value) => ({ kind: 'set', group, value }) as Move<D>,
    shift: (group: string, by: number, field?: string) => (field === undefined ? { kind: 'shift', group, by } : { kind: 'shift', group, by, field }) as Move<D>,
    reset: (group) => ({ kind: 'reset', group }) as Move<D>,
    resetAll: () => ({ kind: 'resetAll' }) as Move<D>,
  };
  /** One move acting on a patch. `reset` is a projection (the group's patch becomes the identity), not a composition on the right. */
  const step = (patch: SlicePatch<D>, m: Move<D>): SlicePatch<D> => {
    if (m.kind === 'resetAll') return {} as SlicePatch<D>;
    const group = m.group as string;
    const out: Untyped = { ...(patch as Untyped) };
    if (m.kind === 'reset') delete out[group];
    else {
      const next = m.kind === 'set' ? ops[group].canon(setTo(groups[group].normalize(m.value))) : ops[group].then(out[group] ?? keep, shiftOf(m));
      if (next.kind === 'id') delete out[group];
      else out[group] = next;
    }
    return out as SlicePatch<D>;
  };
  const run: GroupedSlice<D>['run'] = (ms) => (patch) => ms.reduce(step, patch);
  const compile: GroupedSlice<D>['compile'] = (ms) => run(ms)({} as SlicePatch<D>);
  const applyMoves: GroupedSlice<D>['applyMoves'] = (base, ms) =>
    ms.reduce<SliceState<D>>((cur, m) => {
      if (m.kind === 'resetAll') return base;
      const group = m.group as string;
      if (m.kind === 'reset') return { ...cur, [group]: base[group] };
      if (m.kind === 'set') return { ...cur, [group]: groups[group].normalize(m.value) };
      return { ...cur, [group]: act((cur as Record<string, unknown>)[group], group, shiftOf(m)) };
    }, base);

  const theme: ThemeSlice<SliceState<D>, Record<string, string>, SlicePatch<D>> = {
    id: def.id,
    name: def.name,
    category: def.category,
    defaultState,
    // Normalized first: a stale or corrupted persisted state must never throw (the registry contract). The identity on a valid state.
    getCSSVariables: (state, ctx) => dropNull(emit(normalizeState(state), ctx)),
    ownedVars: Object.fromEntries(keys.map((k) => [k, [...groups[k].vars]])),
    // The rules of the groups that vary over a factor (their non-default points); empty for a slice of constant groups.
    mediaBlocks: (state, ctx): MediaBlock[] => {
      const s = normalizeState(state);
      return keys.filter((k) => groups[k].support.length > 0).flatMap((k) => groupBlocks(groups[k], s[k], ctx));
    },
    // A shift is relative to the theme: the state comes from the context a provider passes, else the slice's default.
    sparseVariables: (patch, ctx) => {
      const state = normalizeState(ctx?.sliceStates?.[def.id]);
      return dropNull(sparse(state, normalizePatch(patch), ctx) as Record<string, string | null>);
    },
    normalizePatch,
    // The state is the live one (already valid: it began as a default or the result of an earlier patch), so groups the patch does not name keep their identity.
    applyPatch: (state, patch) => apply(state, normalizePatch(patch)),
    statePatch,
    compileMoves: (ms) => compile(ms as Move<D>[]),
    spacingGroups: chainKeys.filter((k) => groups[k].chain!.axis === 'spacing'),
    spacingFields,
    // Strict: a key that is not a group name (an old flat field) is a rejection, and each present group must be a normal-form patch.
    patchSchema: (z) => z.strictObject(Object.fromEntries(keys.map((k) => [k, ops[k].schema(z).optional()]))),
  };

  return { id: def.id, groups, defaultState, emit, sparse, apply, compose, normalizeState, normalizePatch, statePatch, moves, run, compile, applyMoves, theme };
}
