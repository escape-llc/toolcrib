import type { z } from 'zod';
import { defineKindedGroup, type Group, type KindedVars, type VarKinds } from '../groupedSlice';
import type { Css, VarKind } from '../cssKinds';
import type { Zod } from '../patchAlgebra';

/** The value of a number group: one finite number in `[min, max]`. */
export interface NumberValue {
  value: number;
}

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

/**
 * A clamped number driving one variable, or several (the `vars` form: a record of variable to kind, and `render`
 * returns the whole record). No order the editor shifts along, so no chain: a patch is the identity or a
 * constant, and a constant is clamped. A finite number is clamped to `[min, max]`; a non-finite number, a
 * non-number or a missing field is the default (never a bound). `render` is the one place a number gets its unit.
 */
export function numberGroup<const V extends string, const K extends VarKind>(opts: {
  /** The one variable this group owns. */
  var: V;
  kind: K;
  min: number;
  max: number;
  default: number;
  render: (n: number) => Css<K>;
}): Group<NumberValue, V, false, KindedVars<{ [P in V]: K }>>;
export function numberGroup<const K extends VarKinds>(opts: {
  /** The variables this group owns, each with its kind. */
  vars: K;
  min: number;
  max: number;
  default: number;
  render: (n: number) => KindedVars<K>;
}): Group<NumberValue, keyof K & string, false, KindedVars<K>>;
export function numberGroup(opts: {
  var?: string;
  kind?: VarKind;
  vars?: VarKinds;
  min: number;
  max: number;
  default: number;
  render: (n: number) => unknown;
}): Group<NumberValue, string, false, Record<string, string | null>> {
  const { min, max } = opts;
  const vars: VarKinds = opts.vars ?? { [opts.var as string]: opts.kind as VarKind };
  const renderAll = (n: number): Record<string, string | null> =>
    (opts.vars ? opts.render(n) : { [opts.var as string]: opts.render(n) }) as Record<string, string | null>;
  if (!Number.isFinite(min) || !Number.isFinite(max) || min > max) throw new Error(`numberGroup: the range [${min}, ${max}] is not valid`);
  if (!Number.isFinite(opts.default) || opts.default < min || opts.default > max) throw new Error(`numberGroup: the default ${opts.default} is outside [${min}, ${max}]`);
  // `+ 0` turns -0 into 0: negative zero is not a value.
  const coerce = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) + 0 : opts.default);
  return defineKindedGroup({
    vars,
    control: { type: 'number', field: 'value', min, max },
    defaultValue: { value: opts.default },
    emit: (value: NumberValue) => renderAll(coerce(isRecord(value) ? value.value : undefined)) as KindedVars<VarKinds>,
    normalize: (input): NumberValue => ({ value: coerce(isRecord(input) ? input.value : undefined) }),
    schema: (z: Zod) => z.strictObject({ value: z.number().min(min).max(max).refine((v) => !Object.is(v, -0), { message: 'negative zero is not a value' }) }) as unknown as z.ZodType<NumberValue>,
  });
}
