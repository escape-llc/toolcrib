import type { z } from 'zod';
import { defineKindedGroup, type Group, type KindedVars } from '../groupedSlice';
import type { Css } from '../cssKinds';
import { stepChain, type Chain, type Zod } from '../patchAlgebra';
import { fieldStep, spaceTokens, SIZE3_STEPS, SIZE4_STEPS, SIZE5_STEPS, type Size3, type Size4, type Size5, type SizeNone } from '../scale';

/**
 * One ladder step driving N length variables. `none` is a real zero and only legal when the owning
 * slice opts in.
 */
export interface Spacing<S extends string = Size5 | SizeNone> {
  step: S;
}
/** The ladder a spacing group walks: all five steps, the four without `xs`, or the three in the middle. */
export type SpacingLadder = 'size3' | 'size4' | 'size5';
type LadderStep<L extends SpacingLadder> = L extends 'size3' ? Size3 : L extends 'size4' ? Size4 : Size5;
/** The value of a spacing group: a step of its ladder (Size5 by default), plus `none` when the group opts in. */
export type SpacingValue<N extends boolean, L extends SpacingLadder = 'size5'> = Spacing<N extends true ? LadderStep<L> | SizeNone : LadderStep<L>>;

/**
 * How one variable derives from the step: factors of `--ai-unit-space` (one per token), or, when a site is not a
 * pure ladder multiple, a function of the step. `none` is a bare `0` per token (or `0`, for a function). A
 * `{ factors, noneAs }` site is never zero: at `none` it renders at the step `noneAs`.
 */
export type SpacingSite =
  | readonly number[]
  | ((step: Size5) => Css<'length'>)
  | { readonly factors: readonly number[]; readonly noneAs: Size5 };

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

/** The owning slice names its variables and per-site factors; the step, default and `none` are the group's. */
export function spacingGroup<const V extends string, const N extends boolean, const L extends SpacingLadder = 'size5'>(opts: {
  sites: { readonly [P in V]: SpacingSite };
  none: N;
  /** @default 'size5' */
  ladder?: L;
  /** `none` is a legal default only when the group opts into `none`. */
  defaultStep: N extends true ? LadderStep<L> | SizeNone : LadderStep<L>;
}): Group<SpacingValue<N, L>, V, true, KindedVars<{ [P in V]: 'length' }>> {
  type G = SpacingValue<N, L>;
  const names = Object.keys(opts.sites) as V[];
  const ladder: readonly Size5[] = opts.ladder === 'size3' ? SIZE3_STEPS : opts.ladder === 'size4' ? SIZE4_STEPS : SIZE5_STEPS;
  const members = [...ladder, ...(opts.none ? ['none' as const] : [])] as [string, ...string[]];
  const coerce = (v: unknown) => fieldStep(v, ladder, opts.defaultStep as Size5 | SizeNone, { none: opts.none });
  const render = (site: SpacingSite, step: Size5 | SizeNone): Css<'length'> => {
    if (typeof site === 'function') return step === 'none' ? spaceTokens(step, [0]) : site(step);
    if ('noneAs' in site) return spaceTokens(step === 'none' ? site.noneAs : step, site.factors);
    return spaceTokens(step, site);
  };
  const positions: string[] = [...(opts.none ? ['none'] : []), ...ladder];
  const group = defineKindedGroup(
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
    // `none` is a real zero, and an adjoined fixed point: the value is `1 + C`, so a relative shift never creates or removes it.
    stepChain(positions, 'spacing', opts.none) as unknown as Chain<G>,
  );
  return group;
}
