import { z, type ZodType } from 'zod';
import type { ThemeSlice,ThemeSliceCategory, ThemeSliceContext } from './slice';

/**
 * Grouped slices (spike #1307). A slice's state is a product of groups
 * (`SliceState = prod_g G_g`); each group `G_g` is a sum (a discriminated
 * union) or a single record, owns a closed union of CSS variable names
 * `V_g`, and emits ALL of them from its value alone. Groups are the unit of
 * override, so a partial override can never mix one field of the theme with a
 * default for a coupled sibling.
 *
 * Laws (see src/__tests__/groupedSlice.law.property.test.ts):
 *  - the `V_g` of one slice are pairwise disjoint (type-checked, `AllDisjoint`);
 *  - `emit` is total over each sum (`assertNever`) and returns every `V_g`;
 *  - overrides are a monoid under right-biased per-group replacement, acting on state;
 *  - emission is a homomorphism: `emit(apply(s, p)) = emit(s) (+) sparse(p)`;
 *  - `normalize` is an idempotent retraction onto valid values.
 */

/** A group: owns the variables `V`, holds a value of type `G`. A `null` variable means "deliberately not written" (e.g. surface mode paints it from a level). */
export interface Group<G, V extends string> {
  /** Runtime list of the variables this group owns; its element type IS `V`. */
  readonly vars: readonly V[];
  readonly defaultValue: G;
  /** Total over `G`; the return type forces every owned variable to be present. */
  readonly emit: (value: G, ctx?: ThemeSliceContext) => Record<V, string | null>;
  /** Idempotent retraction `unknown -> G`: the identity on a valid value, the default's data for anything else. Never throws. */
  readonly normalize: (input: unknown) => G;
  /**
   * Strict schema of a valid `G` (a persisted theme is checked against it; unknown keys are rejected, nothing is repaired).
   * A builder, not a value, so no zod call runs at import time (tree-shaking).
   */
  readonly schema: () => ZodType<G>;
}

/** Declares a group; `V` is inferred as the literal union of `vars`. */
export function defineGroup<G, const V extends string>(group: Group<G, V>): Group<G, V> {
  return group;
}

// ---- phantom kinds (spike #1307) ---------------------------------------------------------------------------------

/** What a CSS variable holds. */
export type VarKind = 'length' | 'color' | 'border' | 'number' | 'other';
/** A CSS value tagged with its kind (a phantom: it costs nothing at runtime, `__kind` never exists). */
export type Css<K extends VarKind> = string & { readonly __kind: K };
/** The only places a plain string becomes a kinded value: one call at the point the value is built. */
export const css = {
  length: (s: string) => s as Css<'length'>,
  color: (s: string) => s as Css<'color'>,
  border: (s: string) => s as Css<'border'>,
  number: (s: string) => s as Css<'number'>,
  other: (s: string) => s as Css<'other'>,
};
/** A group's variable declaration: each owned variable and its kind. */
export type VarKinds = Readonly<Record<string, VarKind>>;
/** What `emit` must return for a declaration: every variable, at its declared kind (or `null`, not written). */
export type KindedVars<K extends VarKinds> = { [V in keyof K]: Css<K[V]> | null };

/**
 * `defineGroup` with the variables declared as `{ [var]: kind }`. `emit` is then typed so each variable gets a
 * value of its own kind: a color cannot be written to a length variable.
 */
export function defineKindedGroup<G, const K extends VarKinds>(group: {
  readonly vars: K;
  readonly defaultValue: G;
  readonly emit: (value: G, ctx?: ThemeSliceContext) => KindedVars<K>;
  readonly normalize: (input: unknown) => G;
  readonly schema: () => ZodType<G>;
}): Group<G, keyof K & string> {
  return defineGroup<G, keyof K & string>({
    vars: Object.keys(group.vars) as (keyof K & string)[],
    defaultValue: group.defaultValue,
    emit: group.emit as Group<G, keyof K & string>['emit'],
    normalize: group.normalize,
    schema: group.schema,
  });
}

/** Exhaustiveness guard for a switch over a group's tag: a new variant nobody handles is a compile error. */
export function assertNever(x: never): never {
  throw new Error(`Unhandled group variant: ${JSON.stringify(x)}`);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type GroupDefs = Record<string, Group<any, string>>;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type GroupValue<T> = T extends Group<infer G, any> ? G : never;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type GroupVars<T> = T extends Group<any, infer V> ? V : never;

/** The slice state: one value per group. */
export type SliceState<D extends GroupDefs> = { [K in keyof D]: GroupValue<D[K]> };
/** An override: any subset of the groups; a provided group replaces that group whole. */
export type SlicePatch<D extends GroupDefs> = Partial<SliceState<D>>;
/** Every variable the slice owns. */
export type SliceVars<D extends GroupDefs> = { [K in keyof D]: GroupVars<D[K]> }[keyof D];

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
  /** Only the groups named by `patch`; needs no default and no theme state. */
  sparse(patch: SlicePatch<D>, ctx?: ThemeSliceContext): Partial<GroupedVars<D>>;
  /** The action of a patch on a state (right-biased per-group replacement). */
  apply(state: SliceState<D>, patch: SlicePatch<D>): SliceState<D>;
  /** Monoid product of patches (identity `{}`, associative, right-biased). */
  compose(...patches: SlicePatch<D>[]): SlicePatch<D>;
  normalizeState(input: unknown): SliceState<D>;
  normalizePatch(input: unknown): SlicePatch<D>;
  /** The adapter that registers in `globalThemeSliceRegistry`. */
  readonly theme: ThemeSlice<SliceState<D>, Record<string, string>>;
}

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const dropNull = (vars: Record<string, string | null>): Record<string, string> => {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(vars)) if (v !== null) out[k] = v;
  return out;
};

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

  const provided = (patch: SlicePatch<D>) => keys.filter((k) => patch[k] !== undefined);

  const emit: GroupedSlice<D>['emit'] = (state, ctx) =>
    Object.assign({}, ...keys.map((k) => groups[k].emit(state[k], ctx))) as GroupedVars<D>;
  const sparse: GroupedSlice<D>['sparse'] = (patch, ctx) =>
    Object.assign({}, ...provided(patch).map((k) => groups[k].emit(patch[k], ctx))) as Partial<GroupedVars<D>>;
  const compose: GroupedSlice<D>['compose'] = (...patches) => {
    const out: Record<string, unknown> = {};
    for (const p of patches) for (const k of provided(p)) out[k] = p[k];
    return out as SlicePatch<D>;
  };
  const apply: GroupedSlice<D>['apply'] = (state, patch) => ({ ...state, ...compose(patch) });
  const normalizePatch: GroupedSlice<D>['normalizePatch'] = (input) => {
    const out: Record<string, unknown> = {};
    if (isRecord(input)) for (const k of keys) if (input[k] !== undefined) out[k] = groups[k].normalize(input[k]);
    return out as SlicePatch<D>;
  };
  const normalizeState: GroupedSlice<D>['normalizeState'] = (input) =>
    ({ ...defaultState, ...normalizePatch(input) }) as SliceState<D>;

  const theme: ThemeSlice<SliceState<D>, Record<string, string>> = {
    id: def.id,
    name: def.name,
    category: def.category,
    defaultState,
    // Normalized first: a stale or corrupted persisted state must never throw (the registry contract). The identity on a valid state.
    getCSSVariables: (state, ctx) => dropNull(emit(normalizeState(state), ctx)),
    fieldVars: Object.fromEntries(keys.map((k) => [k, [...groups[k].vars]])) as ThemeSlice<SliceState<D>>['fieldVars'],
    sparseVariables: (patch, ctx) => dropNull(sparse(patch, ctx) as Record<string, string | null>),
    normalizePatch,
    // Strict: a key that is not a group name (an old flat field) is a rejection, and each present group must parse.
    patchSchema: () => z.strictObject(Object.fromEntries(keys.map((k) => [k, groups[k].schema().optional()]))),
  };

  return { id: def.id, groups, defaultState, emit, sparse, apply, compose, normalizeState, normalizePatch, theme };
}
