import type { Group } from '../groupedSlice';
import type { Css, VarKind } from '../cssKinds';
import { type Size5 } from '../scale';
import type { Step } from './stepGroup';

/**
 * A value that is off the ladder, as a map from the ladder. The Size5 steps are a chain
 * `xs < sm < md < lg < xl`; a site that is not a pure multiple of the unit (DataTable's row height: a base plus a
 * slope, so a row never collapses below its text) is `f` applied to the step, one more variable driven by the
 * SAME state, so it cannot disagree with its siblings about which step is chosen.
 *
 * `mapStep(group, { var, f })` is the functor action on a step group: the carrier, `normalize`, default and
 * schema are the group's own; the variables are the group's plus `var`; `emit` is the group's plus `f(step)`.
 * Laws (see `groupMapStep.law.property.test.ts`): `f` is order-preserving along the chain; `normalize` commutes
 * with the map (`emit . normalize` writes `f` of the normalized step); the map is a conservative extension
 * (restricted to the group's variables, `emit` is unchanged).
 */
export function mapStep<V extends string, const W extends string, const K extends VarKind, Ch extends boolean>(
  group: Group<Step<Size5>, V, Ch>,
  opts: {
    /** The one extra variable. */
    var: W;
    kind: K;
    /** The map from the chain; it must be order-preserving (a law the owning slice's test states). */
    f: (step: Size5) => Css<K>;
  },
): Group<Step<Size5>, V | W, Ch> {
  // The carrier is the group's own, so its order (if it is a chain, a `shift` patch still applies) is too.
  return {
    ...group,
    vars: [...group.vars, opts.var],
    kinds: { ...group.kinds, [opts.var]: opts.kind },
    emit: (value: Step<Size5>, ctx?: Parameters<typeof group.emit>[1]) =>
      ({ ...group.emit(value, ctx), [opts.var]: opts.f(group.normalize(value).step) }) as Record<V | W, string | null>,
  } as unknown as Group<Step<Size5>, V | W, Ch>;
}
