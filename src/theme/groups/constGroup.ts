import type { z } from 'zod';
import type { Zod } from '../patchAlgebra';
import { defineGroup, type Group } from '../groupedSlice';
import type { Css, VarKind } from '../cssKinds';

/**
 * The terminal object of groups: a group whose value type is the unit type. It has exactly one
 * value, `UNIT`, so `normalize` is the constant map to it (every input has one map into the unit), `emit` is a
 * constant, the patch monoid on it is trivial (every patch equals the identity) and there is nothing for an
 * editor to control. A constant is the unit group plus a fixed assignment of values to the variables it owns;
 * a group with no variables at all is `unitGroup()`.
 */
export type Unit = Readonly<Record<string, never>>;
export const UNIT: Unit = /* @__PURE__ */ Object.freeze({});

/** A group over `Unit`, marked so builders (`sumGroup`) can leave it out of the value they carry. */
export interface UnitGroup<V extends string, R = Record<V, string | null>> extends Group<Unit, V, false, R> {
  readonly unit: true;
}

/** `true` for a `UnitGroup`. */
export const isUnitGroup = (g: Group<any, string, boolean, any>): g is UnitGroup<string, any> => (g as { unit?: unknown }).unit === true;

type KindOf<C> = C extends Css<infer K> ? K : never;

/**
 * A group that owns `values`' variables and writes exactly those values, each at the kind the caller gave it. A kind
 * does not exist at run time, so `kinds` names it again: one kind for every variable, or one per variable; `other`
 * for a variable it leaves out.
 */
export function constGroup<const T extends Readonly<Record<string, Css<VarKind>>>>(
  values: T,
  kinds?: KindOf<T[keyof T]> | { readonly [P in keyof T]?: KindOf<T[P]> },
): UnitGroup<keyof T & string, { [P in keyof T]: T[P] }> {
  type V = keyof T & string;
  type R = { [P in keyof T]: T[P] };
  const vars = Object.keys(values) as V[];
  const group = defineGroup<Unit, V, R>({
    vars,
    kinds: Object.fromEntries(vars.map((v) => [v, (typeof kinds === 'string' ? kinds : (kinds as Partial<Record<V, VarKind>> | undefined)?.[v]) ?? 'other'])) as Record<V, VarKind>,
    control: { type: 'unit' },
    defaultValue: UNIT,
    emit: () => ({ ...values }) as R,
    normalize: () => UNIT,
    schema: (z: Zod) => z.strictObject({}) as unknown as z.ZodType<Unit>,
  });
  return { ...group, unit: true };
}

/** The groups of a slice an editor can show a control for: every one but the unit groups (a unit has no value to choose). */
export const editableGroupNames = (groups: Readonly<Record<string, Group<any, string, boolean, any>>>): string[] =>
  Object.keys(groups).filter((k) => !isUnitGroup(groups[k]));

/** The group with no value and no variable: the initial and terminal object at once (the empty product). */
export const unitGroup = (): UnitGroup<never, Record<never, never>> => constGroup({});
