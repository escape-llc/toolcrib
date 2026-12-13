import type { Group } from '../groupedSlice';
import { resolveSize, type SizeNone } from '../scale';
import { stepGroup, type StepValue } from './stepGroup';

/** A backdrop-blur group's value: a Size3 step, or `none` for no blur. */
export type Blur = StepValue<'size3', true>;

/**
 * One backdrop-blur step on the Size3 ladder (or `none`) to one length variable, at the owning site's `factor`
 * of the blur unit. Modal and Drawer share it; they differ only in the variable and the factor.
 */
export function blurGroup<const V extends string>(opts: { var: V; factor: number; defaultStep?: Exclude<Blur['step'], SizeNone> }): Group<Blur, V, true> {
  return stepGroup({
    var: opts.var,
    kind: 'length',
    ladder: 'size3',
    none: true,
    defaultStep: opts.defaultStep ?? 'md',
    render: (step) => resolveSize('blur', step, opts.factor),
  });
}
