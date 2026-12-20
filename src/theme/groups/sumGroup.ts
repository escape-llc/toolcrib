import type { z, ZodType } from 'zod';
import { defineChainGroup, defineGroup, type Group, type GroupEmit, type GroupValue, type GroupVars } from '../groupedSlice';
import {
  deepEqual,
  isShiftLike,
  keep,
  patchOps,
  refuseShift,
  shift as shiftPatch,
  type Chain,
  type ChainPatch,
  type FiberPatch,
  type PatchedGroup,
  type SumPatch,
  type SumPatches,
  type Zod,
} from '../patchAlgebra';
import type { VarKind } from '../cssKinds';
import { isUnitGroup, UNIT, type UnitGroup } from './constGroup';

/**
 * Coupled fields as a coproduct of products:`Sigma(tag) prod(fields of the case)`.
 *
 * A sum group has a tag and, per tag value, a record of groups (the shared spacing, edge, step groups, constants).
 * Its value is the tag plus the fields of that case. The laws, checked in `groupSum.law.property.test.ts`:
 *  - `normalize` is per fiber: it reads the tag, then normalizes each field of THAT case with its own group;
 *    an unknown tag is the default value, whole;
 *  - the schema is a `z.discriminatedUnion` on the tag, one strict object per case;
 *  - the variable set is the union over the fibers, and every case emits the SAME set (`Agreement`, enforced
 *    in the types and checked at build), so switching cases never leaves a stale variable behind;
 *  - emission is total over the cases, and a unit field (a constant) is not part of the value;
 *  - a patch acts per fiber (`id | const v | fiberwise(p)`, `sumPatches` below), so the tag is invariant under every
 *    non-const patch and a shift of a field is clamped by that fiber's own chain.
 */

type Fields = Readonly<Record<string, Group<any, string, boolean>>>;
type Tag = string | boolean;

/** One fiber of the sum: the tag value it sits over and the groups that make up its value. */
export interface SumCase<T extends Tag = Tag, F extends Fields = Fields> {
  readonly tag: T;
  readonly fields: F;
}

type Simplify<T> = { [K in keyof T]: T[K] } & {};
/** The fields of a case that carry a value (a unit group carries none). */
type FieldValues<F extends Fields> = { [K in keyof F as F[K] extends UnitGroup<string> ? never : K]: GroupValue<F[K]> };
type CaseValue<K extends string, X> = X extends SumCase<infer T, infer F> ? Simplify<{ [P in K]: T } & FieldValues<F>> : never;

/** The value of a sum group: one variant per case. */
export type SumValue<K extends string, C extends readonly SumCase[]> = CaseValue<K, C[number]>;

type CaseVars<X> = X extends SumCase<any, infer F> ? GroupVars<F[keyof F]> : never;
/** The union over the fibers. */
export type SumVars<C extends readonly SumCase[]> = CaseVars<C[number]>;
type Missing<C extends readonly SumCase[]> = { [I in keyof C]: Exclude<SumVars<C>, CaseVars<C[I]>> }[number];
/** Compile error unless every case owns every variable of the sum. */
export type Agreement<C extends readonly SumCase[]> = [Missing<C>] extends [never] ? unknown : { 'a case omits variables the sum owns': Missing<C> };

type UnionToIntersection<U> = (U extends unknown ? (x: U) => void : never) extends (x: infer I) => void ? I : never;
type IsUnion<T> = [T] extends [UnionToIntersection<T>] ? false : true;
/** The record one case emits: its fields' emit records, merged. */
type CaseEmit<X> = X extends SumCase<any, infer F> ? UnionToIntersection<{ [P in keyof F]: GroupEmit<F[P]> }[keyof F]> : never;
/** What the cases emit for variable `V`, per case (a union over the fibers). */
type EmitAt<C extends readonly SumCase[], V extends string> = CaseEmit<C[number]> extends infer E ? (E extends unknown ? (V extends keyof E ? E[V] : never) : never) : never;
/** The kind tags in a union of emitted values (`never` for a value that erased its kind to `string`). */
type KindsOf<T> = T extends { readonly __kind: infer K } ? K : never;
/** What a sum emits: every variable at the kind its cases give it. */
export type SumEmit<C extends readonly SumCase[]> = { [V in SumVars<C> & string]: EmitAt<C, V> };
type KindClash<C extends readonly SumCase[]> = { [V in SumVars<C> & string]: IsUnion<KindsOf<Exclude<EmitAt<C, V>, null>>> extends true ? V : never }[SumVars<C> & string];
/** Compile error when two cases give one variable different kinds (a color in one case, a length in another). */
export type KindAgreement<C extends readonly SumCase[]> = [KindClash<C>] extends [never] ? unknown : { 'a variable has different kinds in different cases': KindClash<C> };

export interface SumGroup<K extends string, C extends readonly SumCase[]> extends Group<SumValue<K, C>, SumVars<C> & string, false, SumEmit<C>> {
  readonly tag: K;
  readonly cases: C;
  readonly patches: SumPatches<SumValue<K, C>>;
}

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const varsOf = (c: SumCase): string[] => Object.values(c.fields).flatMap((g) => [...g.vars]).sort();
const valuedFields = (c: SumCase) => Object.entries(c.fields).filter(([, g]) => !isUnitGroup(g));

/**
 * The patch algebra of a sum:`id | const v | fiberwise(p)`, where `p` maps each tag to a patch of that
 * fiber's product (a patch per field, each in that field's own algebra, so a shift is clamped by that fiber's chain).
 * A sum is not a chain (its fibers have chains of different lengths), so a bare shift does not exist; a shift acts per fiber.
 */
function sumPatches<G>(tagKey: string, cases: readonly SumCase[], normalize: (input: unknown) => G, schema: (z: Zod) => ZodType<G>): SumPatches<G> {
  type Row = Record<string, ChainPatch<unknown>>;
  const prepared = cases.map((c) => ({
    key: String(c.tag),
    fields: valuedFields(c).map(([name, g]) => ({ name, chain: g.chain as Chain<unknown> | undefined, ops: patchOps<unknown>(g as unknown as PatchedGroup<unknown>) })),
  }));
  const constant = (value: G): SumPatch<G> => ({ kind: 'const', value });
  /** Rebuilds the fibers from per-field patches, in canonical form: no id field, no empty fiber. */
  const build = (field: (key: string, name: string, ops: (typeof prepared)[number]['fields'][number]['ops']) => ChainPatch<unknown> | undefined): SumPatch<G> => {
    const fibers: Record<string, Row> = {};
    for (const c of prepared) {
      const row: Row = {};
      for (const f of c.fields) {
        const p = field(c.key, f.name, f.ops);
        if (p !== undefined && p.kind !== 'id') row[f.name] = p;
      }
      if (Object.keys(row).length > 0) fibers[c.key] = row;
    }
    return Object.keys(fibers).length > 0 ? ({ kind: 'fiber', fibers } satisfies FiberPatch) : keep;
  };
  const at = (p: FiberPatch, key: string, name: string): ChainPatch<unknown> | undefined => p.fibers[key]?.[name];

  // A sum is not a chain: a bare shift is not in its patch monoid (only a fiberwise shift of a chain field is).
  const noShift = (...ps: unknown[]) => { if (ps.some(isShiftLike)) refuseShift(); };
  const canon = (p: SumPatch<G>): SumPatch<G> => {
    noShift(p);
    if (p.kind === 'id') return p;
    if (p.kind === 'const') return constant(normalize(p.value));
    return build((key, name, ops) => {
      const x = at(p, key, name);
      return x === undefined ? undefined : ops.canon(x);
    });
  };
  const act = (value: G, p: SumPatch<G>): G => {
    noShift(p);
    if (p.kind === 'id') return value;
    if (p.kind === 'const') return p.value;
    const v = value as Record<string, unknown>;
    // the tag is read, never written: the patch of THAT fiber acts on THAT fiber's fields
    const c = prepared.find((x) => x.key === String(v[tagKey]));
    if (!c) return value;
    const out = { ...v };
    for (const f of c.fields) {
      const x = at(p, c.key, f.name);
      if (x !== undefined) out[f.name] = f.ops.act(v[f.name], x);
    }
    return out as G;
  };
  const then = (p: SumPatch<G>, q: SumPatch<G>): SumPatch<G> => {
    noShift(p, q);
    if (q.kind === 'id') return canon(p);
    if (q.kind === 'const') return canon(q);
    if (p.kind === 'id') return canon(q);
    if (p.kind === 'const') return canon(constant(act(normalize(p.value), q)));
    // fiberwise composition: (p ; q)_t = p_t ; q_t, field by field
    return build((key, name, ops) => ops.then(at(p, key, name) ?? keep, at(q, key, name) ?? keep));
  };
  const parse = (input: unknown): SumPatch<G> => {
    if (!isRecord(input)) return keep;
    noShift(input);
    if (input.kind === 'const' && 'value' in input) return canon(constant(normalize(input.value)));
    if (input.kind === 'fiber' && isRecord(input.fibers)) {
      const fibers = input.fibers;
      return build((key, name, ops) => {
        const fiber = fibers[key];
        return isRecord(fiber) && fiber[name] !== undefined ? ops.parse(fiber[name]) : undefined;
      });
    }
    return keep;
  };
  const patchSchema = (z: Zod): ZodType<SumPatch<G>> => {
    const constSchema = z.strictObject({ kind: z.literal('const'), value: schema(z) });
    const fiberSchema = z.strictObject({
      kind: z.literal('fiber'),
      fibers: z.strictObject(
        Object.fromEntries(prepared.map((c) => [c.key, z.strictObject(Object.fromEntries(c.fields.map((f) => [f.name, f.ops.schema(z).optional()]))).optional()])),
      ),
    });
    // Only the canonical form, and never `id` (an `id` group is an absent key).
    return z.discriminatedUnion('kind', [constSchema, fiberSchema]).refine((x) => deepEqual(canon(x as SumPatch<G>), x), 'a patch must be in normal form') as unknown as ZodType<SumPatch<G>>;
  };

  const chainFields = prepared.flatMap((c) => c.fields.flatMap((f) => (f.chain ? [{ field: f.name, axis: f.chain.axis }] : [])));
  const unique = chainFields.filter((a, i) => chainFields.findIndex((b) => b.field === a.field && b.axis === a.axis) === i);
  return {
    ops: { act, then, canon, parse, schema: patchSchema },
    // a fiber without `field` as a chain is left alone (id), so the fibers need not agree on which fields are chains
    shiftField: (field, by) => canon(build((key, name) => (name === field && prepared.find((c) => c.key === key)?.fields.find((f) => f.name === name)?.chain ? shiftPatch(by) : undefined))),
    chainFields: unique,
  };
}

export function sumGroup<const K extends string, const C extends readonly [SumCase, ...SumCase[]]>(opts: {
  /** The name of the discriminating field. */
  tag: K;
  cases: C & Agreement<C> & KindAgreement<C>;
  /** The tag of the case whose field defaults are the group's default value. */
  defaultTag: C[number]['tag'];
}): SumGroup<K, C> {
  type G = SumValue<K, C>;
  type V = SumVars<C> & string;
  const cases = opts.cases as readonly SumCase[];
  const tagKey: string = opts.tag;
  const defaultCase = cases.find((c) => c.tag === opts.defaultTag);
  if (!defaultCase) throw new Error(`sumGroup: no case has the default tag ${String(opts.defaultTag)}`);

  // The law the types state, checked again at build for a caller that cast its way past them.
  const all = varsOf(defaultCase);
  for (const c of cases) {
    if (JSON.stringify(varsOf(c)) !== JSON.stringify(all)) throw new Error(`sumGroup: case ${String(c.tag)} owns different variables than case ${String(defaultCase.tag)}`);
  }

  const valued = (c: SumCase) => Object.entries(c.fields).filter(([, g]) => !isUnitGroup(g));
  const defaultFor = (c: SumCase): Record<string, unknown> => ({ [tagKey]: c.tag, ...Object.fromEntries(valued(c).map(([k, g]) => [k, g.defaultValue])) });
  const defaultValue = defaultFor(defaultCase);

  const normalize = (input: unknown): G => {
    if (!isRecord(input)) return defaultValue as G;
    const c = cases.find((x) => x.tag === input[tagKey]);
    if (!c) return defaultValue as G;
    return { [tagKey]: c.tag, ...Object.fromEntries(valued(c).map(([k, g]) => [k, g.normalize(input[k])])) } as G;
  };

  // The cases agree on a variable's kind (`KindAgreement`); a constant that did not name it says `other`, which yields.
  const kinds: Record<string, VarKind> = {};
  for (const c of cases) {
    for (const g of Object.values(c.fields)) {
      for (const [v, k] of Object.entries<VarKind>(g.kinds)) if (k !== 'other' || !kinds[v]) kinds[v] = k;
    }
  }

  const group = defineGroup<G, V, SumEmit<C>>({
    vars: all as V[],
    kinds: kinds as Record<V, VarKind>,
    control: {
      type: 'sum',
      tag: tagKey,
      cases: cases.map((c) => ({ tag: c.tag, fields: Object.fromEntries(Object.entries(c.fields).map(([k, g]) => [k, g.control])) })),
    },
    defaultValue: defaultValue as G,
    // Total over the cases and over junk: the value is normalized (a no-op on a valid one) before it is read.
    emit: (value, ctx) => {
      const v = normalize(value) as Record<string, unknown>;
      const c = cases.find((x) => x.tag === v[tagKey]) as SumCase;
      const out: Record<string, string | null> = {};
      for (const [k, g] of Object.entries(c.fields)) Object.assign(out, g.emit(isUnitGroup(g) ? UNIT : v[k], ctx));
      return out as SumEmit<C>;
    },
    normalize,
    schema: (z: Zod) =>
      z.discriminatedUnion(
        tagKey,
        cases.map((c) =>
          z.strictObject({
            [tagKey]: z.literal(c.tag as string | boolean),
            ...Object.fromEntries(valued(c).map(([k, g]) => [k, g.schema(z)])),
          }),
        ) as unknown as [z.ZodObject<any>, ...z.ZodObject<any>[]],
      ) as unknown as ZodType<G>,
  });
  return { ...group, tag: opts.tag, cases: opts.cases, patches: sumPatches<G>(tagKey, cases, normalize, group.schema) } as SumGroup<K, C>;
}

/**
 * A single-field record group seen through that field: `Group<{ [key]: X }>` becomes `Group<X>`. The two carriers
 * are isomorphic, so every law of the original holds unchanged; it is what lets a sum case hold a shared group
 * (a `{ step }` spacing) as a bare field value (`margin: 'md'`).
 */
export function leafGroup<G extends Record<K, unknown>, V extends string, Ch extends boolean, const K extends string>(
  group: Group<G, V, Ch>,
  key: K,
): Group<G[K], V, Ch> {
  const wrap = (x: unknown) => ({ [key]: x }) as unknown as G;
  const plain = {
    vars: group.vars,
    kinds: group.kinds,
    control: 'field' in group.control ? { ...group.control, field: null } : group.control,
    defaultValue: group.defaultValue[key],
    emit: (value: G[K], ctx?: Parameters<typeof group.emit>[1]) => group.emit(wrap(value), ctx),
    normalize: (input: unknown) => group.normalize(wrap(input))[key],
    schema: (z: Zod) => (group.schema(z) as unknown as z.ZodObject<Record<string, ZodType>>).shape[key] as unknown as ZodType<G[K]>,
  };
  // A chain stays a chain: the leaf of a position is the position of the leaf.
  const c = group.chain as Chain<G> | undefined;
  const leafChain: Chain<G[K]> | undefined = c && { size: c.size, axis: c.axis, ...(c.point === undefined ? {} : { point: c.point }), index: (v) => c.index(wrap(v)), at: (i) => c.at(i)[key] };
  return (leafChain ? defineChainGroup<G[K], V>(plain, leafChain) : defineGroup<G[K], V>(plain)) as unknown as Group<G[K], V, Ch>;
}
