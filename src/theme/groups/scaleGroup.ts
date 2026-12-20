import type { z } from 'zod';
import { defineKindedGroup, type Group, type KindedVars } from '../groupedSlice';
import type { Css } from '../cssKinds';
import { stepChain, type Chain, type Zod } from '../patchAlgebra';
import { fieldStep, sizeTokens, SIZE3_STEPS, SIZE4_STEPS, SIZE5_STEPS, type ScaleDomain, type Size3, type Size4, type Size5, type SizeNone } from '../scale';

/**
 * One ladder step driving N length variables, each in any scale domain (`space`, `control`, `thickness`, ...). It is
 * `spacingGroup` generalised: the sites name their own domain, and the axis is `step`, so `densityShift` never moves
 * it (a control or thickness size is not spacing). `none` is a real zero and the LOWEST position of the chain.
 */
export interface Scale<S extends string = Size5 | SizeNone> {
  step: S;
}
/** The ladder a scale group walks: all five steps, the four without `xs`, or the three in the middle. */
export type ScaleLadder = 'size3' | 'size4' | 'size5';
type LadderStep<L extends ScaleLadder> = L extends 'size3' ? Size3 : L extends 'size4' ? Size4 : Size5;
/** The value of a scale group: a step of its ladder, plus `none` when the group opts in. */
export type ScaleValue<N extends boolean, L extends ScaleLadder = 'size5'> = Scale<N extends true ? LadderStep<L> | SizeNone : LadderStep<L>>;

/**
 * How one variable derives from the step: factors of the domain's unit (one per token), or, when a site is not a
 * pure ladder multiple, a function of the step. `none` is a bare `0` per token (or `0`, for a function).
 */
export type ScaleSite =
  | { readonly domain: Exclude<ScaleDomain, 'alpha'>; readonly factors: readonly number[] }
  | ((step: Size5) => Css<'length'>);

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

/** The owning slice names its variables, each site's domain and factors; the step, default and `none` are the group's. */
export function scaleGroup<const V extends string, const N extends boolean, const L extends ScaleLadder>(opts: {
  sites: { readonly [P in V]: ScaleSite };
  none: N;
  ladder: L;
  /** `none` is a legal default only when the group opts into `none`. */
  defaultStep: N extends true ? LadderStep<L> | SizeNone : LadderStep<L>;
}): Group<ScaleValue<N, L>, V, true, KindedVars<{ [P in V]: 'length' }>> {
  type G = ScaleValue<N, L>;
  const names = Object.keys(opts.sites) as V[];
  const ladder: readonly Size5[] = opts.ladder === 'size3' ? SIZE3_STEPS : opts.ladder === 'size4' ? SIZE4_STEPS : SIZE5_STEPS;
  const members = [...ladder, ...(opts.none ? ['none' as const] : [])] as [string, ...string[]];
  const coerce = (v: unknown) => fieldStep(v, ladder, opts.defaultStep as Size5 | SizeNone, { none: opts.none });
  const render = (site: ScaleSite, step: Size5 | SizeNone): Css<'length'> => {
    if (typeof site === 'function') return step === 'none' ? sizeTokens('space', step, [0]) : site(step);
    return sizeTokens(site.domain, step, site.factors);
  };
  const positions: string[] = [...(opts.none ? ['none' as const] : []), ...ladder];
  return defineKindedGroup(
    {
      vars: Object.fromEntries(names.map((n) => [n, 'length'])) as { [P in V]: 'length' },
      control: { type: 'step', field: 'step', values: positions },
      defaultValue: { step: opts.defaultStep } as G,
      emit: (value: G) => {
        const step = coerce(value.step);
        return Object.fromEntries(names.map((n) => [n, render(opts.sites[n], step)])) as { [P in V]: Css<'length'> };
      },
      normalize: (input): G => ({ step: coerce(isRecord(input) ? input.step : undefined) }) as G,
      schema: (z: Zod) => z.strictObject({ step: z.enum(members) }) as unknown as z.ZodType<G>,
    },
    // `none` is a size on the step axis, the lowest position of the chain (not a fixed point of a density shift).
    stepChain(positions, 'step') as unknown as Chain<G>,
  );
}
