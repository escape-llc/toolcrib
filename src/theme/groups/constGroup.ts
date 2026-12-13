import { z } from 'zod';
import { defineGroup, type Group } from '../groupedSlice';
import type { Css, VarKind } from '../cssKinds';

/**
 * The terminal object of groups (spike #1307): a group whose value type is the unit type. It has exactly one
 * value, `UNIT`, so `normalize` is the constant map to it (every input has one map into the unit), `emit` is a
 * constant, the patch monoid on it is trivial (every patch equals the identity) and there is nothing for an
 * editor to control. A constant is the unit group plus a fixed assignment of values to the variables it owns;
 * a group with no variables at all is `unitGroup()`.
 */
export type Unit = Readonly<Record<string, never>>;
export const UNIT: Unit = Object.freeze({});

/** A group over `Unit`, marked so builders (`sumGroup`) can leave it out of the value they carry. */
export interface UnitGroup<V extends string> extends Group<Unit, V> {
  readonly unit: true;
}

/** `true` for a `UnitGroup`. */
export const isUnitGroup = (g: Group<any, string, boolean>): g is UnitGroup<string> => (g as { unit?: unknown }).unit === true;

/** A group that owns `values`' variables and writes exactly those values, whatever its state. */
export function constGroup<const T extends Readonly<Record<string, Css<VarKind>>>>(values: T): UnitGroup<keyof T & string> {
  type V = keyof T & string;
  const group = defineGroup<Unit, V>({
    vars: Object.keys(values) as V[],
    defaultValue: UNIT,
    emit: () => ({ ...values }) as Record<V, string | null>,
    normalize: () => UNIT,
    schema: () => z.strictObject({}) as unknown as z.ZodType<Unit>,
  });
  return { ...group, unit: true };
}

/** The groups of a slice an editor can show a control for: every one but the unit groups (a unit has no value to choose). */
export const editableGroupNames = (groups: Readonly<Record<string, Group<any, string, boolean>>>): string[] =>
  Object.keys(groups).filter((k) => !isUnitGroup(groups[k]));

/** The group with no value and no variable: the initial and terminal object at once (the empty product). */
export const unitGroup = (): UnitGroup<never> => constGroup({});
