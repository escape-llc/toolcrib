import type { z } from 'zod';
import { defineKindedGroup, type Group, type KindedVars } from '../groupedSlice';
import type { Css, VarKind } from '../cssKinds';
import type { Zod } from '../patchAlgebra';

/** The value of a number group: one finite number in `[min, max]`. */
export interface NumberValue {
  value: number;
}

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

/**
 * A clamped number driving one variable. No order the editor shifts along, so no chain: a patch is the identity or a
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
}): Group<NumberValue, V, false, KindedVars<{ [P in V]: K }>> {
  const { min, max } = opts;
  if (!Number.isFinite(min) || !Number.isFinite(max) || min > max) throw new Error(`numberGroup: the range [${min}, ${max}] is not valid`);
  if (!Number.isFinite(opts.default) || opts.default < min || opts.default > max) throw new Error(`numberGroup: the default ${opts.default} is outside [${min}, ${max}]`);
  // `+ 0` turns -0 into 0: negative zero is not a value.
  const coerce = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) + 0 : opts.default);
  return defineKindedGroup({
    vars: { [opts.var]: opts.kind } as { [P in V]: K },
    defaultValue: { value: opts.default },
    emit: (value: NumberValue) => ({ [opts.var]: opts.render(coerce(isRecord(value) ? value.value : undefined)) }) as { [P in V]: Css<K> },
    normalize: (input): NumberValue => ({ value: coerce(isRecord(input) ? input.value : undefined) }),
    schema: (z: Zod) => z.strictObject({ value: z.number().min(min).max(max) }) as unknown as z.ZodType<NumberValue>,
  });
}
