import type { z } from 'zod';
import type { Zod } from '../patchAlgebra';
import { defineKindedGroup, type Group, type KindedVars, type VarKinds } from '../groupedSlice';

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

/**
 * A group whose value is one choice of a few named `options`, held in one `field`, each rendering every variable
 * the group owns. No order, so no shift: a patch is the identity or a constant. Anything that is not a listed
 * option normalizes to the default.
 */
export function choiceGroup<const F extends string, const O extends string, const K extends VarKinds>(opts: {
  /** The name of the value's one field. */
  field: F;
  vars: K;
  options: readonly [O, ...O[]];
  defaultOption: O;
  /** The variables of one option. */
  emit: (option: O) => KindedVars<K>;
}): Group<{ [P in F]: O }, keyof K & string, false, KindedVars<K>> {
  type G = { [P in F]: O };
  const options = opts.options as readonly string[];
  const pick = (input: unknown): O => {
    const v = isRecord(input) ? input[opts.field] : undefined;
    return typeof v === 'string' && options.includes(v) ? (v as O) : opts.defaultOption;
  };
  return defineKindedGroup({
    vars: opts.vars,
    control: { type: 'choice', field: opts.field, options },
    defaultValue: { [opts.field]: opts.defaultOption } as G,
    emit: (value: G) => opts.emit(pick(value)),
    normalize: (input) => ({ [opts.field]: pick(input) }) as G,
    schema: (z: Zod) => z.strictObject({ [opts.field]: z.enum(options as [string, ...string[]]) }) as unknown as z.ZodType<G>,
  });
}
