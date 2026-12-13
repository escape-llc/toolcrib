import { z, type ZodType } from 'zod';
import { defineChainGroup, defineGroup, type Group, type GroupValue, type GroupVars } from '../groupedSlice';
import type { Chain } from '../patchAlgebra';
import { isUnitGroup, UNIT, type UnitGroup } from './constGroup';

/**
 * Coupled fields as a coproduct of products (spike #1307): `Sigma(tag) prod(fields of the case)`.
 *
 * A sum group has a tag and, per tag value, a record of groups (the shared spacing, edge, step groups, constants).
 * Its value is the tag plus the fields of that case. The laws, checked in `groupSum.law.property.test.ts`:
 *  - `normalize` is per fiber: it reads the tag, then normalizes each field of THAT case with its own group;
 *    an unknown tag is the default value, whole;
 *  - the schema is a `z.discriminatedUnion` on the tag, one strict object per case;
 *  - the variable set is the union over the fibers, and every case emits the SAME set (`Agreement`, enforced
 *    in the types and checked at build), so switching cases never leaves a stale variable behind;
 *  - emission is total over the cases, and a unit field (a constant) is not part of the value.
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

export interface SumGroup<K extends string, C extends readonly SumCase[]> extends Group<SumValue<K, C>, SumVars<C> & string> {
  readonly tag: K;
  readonly cases: C;
}

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const varsOf = (c: SumCase): string[] => Object.values(c.fields).flatMap((g) => [...g.vars]).sort();

export function sumGroup<const K extends string, const C extends readonly [SumCase, ...SumCase[]]>(opts: {
  /** The name of the discriminating field. */
  tag: K;
  cases: C & Agreement<C>;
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

  const group = defineGroup<G, V>({
    vars: all as V[],
    defaultValue: defaultValue as G,
    // Total over the cases and over junk: the value is normalized (a no-op on a valid one) before it is read.
    emit: (value, ctx) => {
      const v = normalize(value) as Record<string, unknown>;
      const c = cases.find((x) => x.tag === v[tagKey]) as SumCase;
      const out: Record<string, string | null> = {};
      for (const [k, g] of Object.entries(c.fields)) Object.assign(out, g.emit(isUnitGroup(g) ? UNIT : v[k], ctx));
      return out as Record<V, string | null>;
    },
    normalize,
    schema: () =>
      z.discriminatedUnion(
        tagKey,
        cases.map((c) =>
          z.strictObject({
            [tagKey]: z.literal(c.tag as string | boolean),
            ...Object.fromEntries(valued(c).map(([k, g]) => [k, g.schema()])),
          }),
        ) as unknown as [z.ZodObject<any>, ...z.ZodObject<any>[]],
      ) as unknown as ZodType<G>,
  });
  return { ...group, tag: opts.tag, cases: opts.cases } as SumGroup<K, C>;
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
    defaultValue: group.defaultValue[key],
    emit: (value: G[K], ctx?: Parameters<typeof group.emit>[1]) => group.emit(wrap(value), ctx),
    normalize: (input: unknown) => group.normalize(wrap(input))[key],
    schema: () => (group.schema() as unknown as z.ZodObject<Record<string, ZodType>>).shape[key] as unknown as ZodType<G[K]>,
  };
  // A chain stays a chain: the leaf of a position is the position of the leaf.
  const c = group.chain as Chain<G> | undefined;
  const leafChain: Chain<G[K]> | undefined = c && { size: c.size, axis: c.axis, index: (v) => c.index(wrap(v)), at: (i) => c.at(i)[key] };
  return (leafChain ? defineChainGroup<G[K], V>(plain, leafChain) : defineGroup<G[K], V>(plain)) as unknown as Group<G[K], V, Ch>;
}
