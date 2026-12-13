import { z } from 'zod';
import { defineKindedGroup, type Group, type KindedVars } from '../groupedSlice';
import type { Css } from '../cssKinds';
import { stepChain, type Chain } from '../patchAlgebra';
import { fieldStep, spaceTokens, SIZE5_STEPS, type Size5, type SizeNone } from '../scale';

/**
 * One ladder step driving N length variables. `none` is a real zero and only legal when the owning
 * slice opts in.
 */
export interface Spacing<S extends string = Size5 | SizeNone> {
  step: S;
}
/** The value of a spacing group: Size5, plus `none` when the group opts in. */
export type SpacingValue<N extends boolean> = Spacing<N extends true ? Size5 | SizeNone : Size5>;

/**
 * How one variable derives from the step: factors of `--ai-unit-space` (one per token), or, when a site is not a
 * pure ladder multiple, a function of the Size5 step. `none` is a bare `0` per token (or `0`, for a function).
 */
export type SpacingSite = readonly number[] | ((step: Size5) => Css<'length'>);

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

/** The owning slice names its variables and per-site factors; the step, default and `none` are the group's. */
export function spacingGroup<const V extends string, const N extends boolean>(opts: {
  sites: { readonly [P in V]: SpacingSite };
  none: N;
  /** `none` is a legal default only when the group opts into `none`. */
  defaultStep: N extends true ? Size5 | SizeNone : Size5;
}): Group<SpacingValue<N>, V, true, KindedVars<{ [P in V]: 'length' }>> {
  type G = SpacingValue<N>;
  const names = Object.keys(opts.sites) as V[];
  const members = [...SIZE5_STEPS, ...(opts.none ? ['none' as const] : [])] as [string, ...string[]];
  const coerce = (v: unknown) => fieldStep(v, SIZE5_STEPS, opts.defaultStep as Size5 | SizeNone, { none: opts.none });
  const group = defineKindedGroup(
    {
      vars: Object.fromEntries(names.map((n) => [n, 'length'])) as { [P in V]: 'length' },
      defaultValue: { step: opts.defaultStep } as G,
      emit: (value: G) => {
        const step = coerce(value.step);
        return Object.fromEntries(
          names.map((n) => {
            const site = opts.sites[n];
            return [n, typeof site === 'function' && step !== 'none' ? site(step) : spaceTokens(step, typeof site === 'function' ? [0] : site)];
          }),
        ) as { [P in V]: Css<'length'> };
      },
      normalize: (input): G => ({ step: coerce(isRecord(input) ? input.step : undefined) }) as G,
      schema: () => z.strictObject({ step: z.enum(members) }) as unknown as z.ZodType<G>,
    },
    // `none` is a real zero, and an adjoined fixed point: the value is `1 + C`, so a relative shift never creates or removes it.
    stepChain([...(opts.none ? ['none'] : []), ...SIZE5_STEPS], 'spacing', opts.none) as unknown as Chain<G>,
  );
  return group;
}
