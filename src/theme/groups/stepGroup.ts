import type { z } from 'zod';
import { defineKindedGroup, type Group, type KindedVars } from '../groupedSlice';
import type { Css, VarKind } from '../cssKinds';
import { stepChain, type Chain, type Zod } from '../patchAlgebra';
import { fieldStep, SIZE3_STEPS, SIZE5_STEPS, type Size3, type Size5, type SizeNone } from '../scale';

/**
 * The shared core of every "one ladder step drives one variable" group: a step of the Size3 or
 * Size5 ladder, optionally `none`, rendered to one CSS variable of a declared kind. Blur, shadow depth, overlay
 * darkness and nested recede are all instances; `blurGroup` and `shadowGroup` only fix the rendering.
 */
export interface Step<S extends string = Size5 | SizeNone> {
  step: S;
}

type Ladder = 'size3' | 'size5';
type LadderStep<L extends Ladder> = L extends 'size3' ? Size3 : Size5;
/** The value of a step group: the ladder's steps, plus `none` when the group opts in. */
export type StepValue<L extends Ladder, N extends boolean> = Step<N extends true ? LadderStep<L> | SizeNone : LadderStep<L>>;

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

export function stepGroup<const V extends string, const K extends VarKind, const L extends Ladder, const N extends boolean>(opts: {
  /** The one variable this group owns. */
  var: V;
  kind: K;
  ladder: L;
  /** Whether `none` is a legal step. */
  none: N;
  defaultStep: LadderStep<L>;
  /** The rendering of a step (never called with `none` unless the group opted in). */
  render: (step: LadderStep<L> | SizeNone) => Css<K>;
}): Group<StepValue<L, N>, V, true, KindedVars<{ [P in V]: K }>> {
  type G = StepValue<L, N>;
  const ladder: readonly Size5[] = opts.ladder === 'size3' ? SIZE3_STEPS : SIZE5_STEPS;
  const members = [...ladder, ...(opts.none ? ['none' as const] : [])] as [string, ...string[]];
  const coerce = (v: unknown) => fieldStep(v, ladder, opts.defaultStep as Size5, { none: opts.none }) as LadderStep<L> | SizeNone;
  // `none` is a real zero, below the smallest step.
  const positions: string[] = [...(opts.none ? ['none' as const] : []), ...ladder];
  const group = defineKindedGroup(
    {
      vars: { [opts.var]: opts.kind } as { [P in V]: K },
      control: { type: 'step', field: 'step', values: positions },
      defaultValue: { step: opts.defaultStep } as G,
      emit: (value: G) => ({ [opts.var]: opts.render(coerce(value.step)) }) as { [P in V]: Css<K> },
      normalize: (input): G => ({ step: coerce(isRecord(input) ? input.step : undefined) }) as G,
      schema: (z: Zod) => z.strictObject({ step: z.enum(members) }) as unknown as z.ZodType<G>,
    },
    stepChain(positions, 'step') as unknown as Chain<G>,
  );
  return group;
}
